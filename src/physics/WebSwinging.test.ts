import test from 'node:test';
import assert from 'node:assert/strict';
import { createBody, detectWallContact, type AabbCollider } from './PhysicsWorld';
import { buildColliderGrid } from './SpatialGrid';
import {
  createWallTraversalState,
  createWebSwingState,
  createWebZipState,
  findBestWebAnchor,
  findBestWebZipTarget,
  releaseWebSwing,
  stepPendulumSwing,
  stepWallTraversal,
  stepWebZip,
  triggerAirWebDash,
  triggerPointLaunch,
  triggerWallJump,
} from './WebSwinging';

test('findBestWebAnchor attaches to forward elevated skyscraper and ignores sky/low objects', () => {
  const buildings: AabbCollider[] = [
    { id: 'low-curb', minX: -5, maxX: 5, minY: 0, maxY: 2, minZ: -35, maxZ: -25 },
    { id: 'behind-tower', minX: -10, maxX: 10, minY: 0, maxY: 60, minZ: 30, maxZ: 45 },
    { id: 'target-tower', minX: 12, maxX: 28, minY: 0, maxY: 75, minZ: -42, maxZ: -26 },
  ];
  const grid = buildColliderGrid(buildings);

  const anchor = findBestWebAnchor(
    { x: 0, y: 12, z: 0 },
    { x: 0.3, y: 0.2, z: -0.9 },
    grid,
  );

  assert.ok(anchor !== null);
  assert.equal(anchor.buildingId, 'target-tower');
  assert.ok(anchor.y > 16);
});

test('stepPendulumSwing constrains distance to ropeLength and builds forward arc speed', () => {
  const body = createBody(0, 26, 0);
  body.grounded = false;
  body.velocity = { x: 0, y: -2, z: -12 };

  const swing = createWebSwingState();
  swing.active = true;
  swing.anchor = { x: 8, y: 48, z: -22 };
  swing.ropeLength = Math.hypot(
    body.position.x - swing.anchor.x,
    body.position.y + 1.3 - swing.anchor.y,
    body.position.z - swing.anchor.z,
  );

  for (let i = 0; i < 45; i++) {
    stepPendulumSwing(body, swing, { x: 0, y: 0, z: -1 }, 1 / 60);
  }

  const distAfter = Math.hypot(
    body.position.x - swing.anchor.x,
    body.position.y + 1.3 - swing.anchor.y,
    body.position.z - swing.anchor.z,
  );
  assert.ok(distAfter <= swing.ropeLength + 0.15);
  assert.ok(Math.hypot(body.velocity.x, body.velocity.z) > 12);

  releaseWebSwing(body, swing, { x: 0, y: 0, z: -1 });
  assert.equal(swing.active, false);
  assert.ok(body.velocity.y >= 12.5);
});

test('Web-Zip targets rooftop ledge, pulls player smoothly, and Point-Launch bursts upward', () => {
  const buildings: AabbCollider[] = [
    { id: 'roof-1', minX: -8, maxX: 8, minY: 0, maxY: 32, minZ: -38, maxZ: -22 },
  ];
  const grid = buildColliderGrid(buildings);

  const body = createBody(0, 12, 0);
  body.grounded = false;

  const target = findBestWebZipTarget(
    body.position,
    { x: 0, y: 0.6, z: -0.8 },
    grid,
  );
  assert.ok(target !== null);
  assert.equal(target.buildingId, 'roof-1');

  const zip = createWebZipState();
  zip.active = true;
  zip.target = { x: target.x, y: target.y, z: target.z };
  zip.buildingId = target.buildingId;

  let arrived = false;
  for (let i = 0; i < 50 && !arrived; i++) {
    arrived = stepWebZip(body, zip, 1 / 60);
  }

  assert.equal(arrived, true);
  assert.equal(body.grounded, true);
  assert.ok(body.position.y >= 32);

  triggerPointLaunch(body, { x: 0, y: 0, z: -1 });
  assert.equal(body.grounded, false);
  assert.ok(body.velocity.y >= 17);
  assert.ok(body.velocity.z <= -25);
});

test('wall-running climbs vertically, vaults onto roof, and supports wall-jump', () => {
  const tower: AabbCollider = {
    id: 'wall-tower',
    minX: -8,
    maxX: 8,
    minY: 0,
    maxY: 20,
    minZ: -24,
    maxZ: -8,
  };

  const body = createBody(0, 10, -7.45);
  body.grounded = false;

  const contact = detectWallContact(body, [tower]);
  assert.equal(contact.hit, true);
  assert.ok(contact.nz > 0.9);

  const wall = createWallTraversalState();
  wall.active = true;
  wall.nx = contact.nx;
  wall.nz = contact.nz;
  wall.collider = contact.collider;

  // Climb upward
  const state1 = stepWallTraversal(
    body,
    wall,
    1,
    0,
    { x: 0, y: 0.2, z: -1 },
    { x: 1, y: 0, z: 0 },
    true,
    0.1,
  );
  assert.equal(state1, 'active');
  assert.ok(body.position.y > 10.5);

  // Wall-jump kicks away along wall normal
  triggerWallJump(body, wall, { x: 0, y: 0, z: -1 });
  assert.equal(wall.active, false);
  assert.ok(body.velocity.z > 4);
  assert.ok(body.velocity.y > 14);

  // Ledge vault near top
  body.position = { x: 0, y: 19.6, z: -7.55 };
  wall.active = true;
  wall.collider = tower;
  wall.nx = 0;
  wall.nz = 1;
  const vaultState = stepWallTraversal(
    body,
    wall,
    1,
    0,
    { x: 0, y: 0, z: -1 },
    { x: 1, y: 0, z: 0 },
    true,
    1 / 60,
  );
  assert.equal(vaultState, 'vault');
  assert.ok(body.position.y >= tower.maxY);
});

test('SpatialHashGrid analytic raycast detects building wall distance without allocations', () => {
  const tower: AabbCollider = {
    id: 'ray-tower',
    minX: -5,
    maxX: 5,
    minY: 0,
    maxY: 40,
    minZ: -20,
    maxZ: -10,
  };
  const grid = buildColliderGrid([tower]);
  const scratch: AabbCollider[] = [];
  const hitDist = grid.raycastClosestHit(0, 10, 0, 0, 0, -1, 30, scratch);
  assert.ok(Math.abs(hitDist - 10) < 1e-4);

  const missDist = grid.raycastClosestHit(0, 50, 0, 0, 0, -1, 30, scratch);
  assert.equal(missDist, 30);
});

test('stepPendulumSwing reels in for street clearance and lands cleanly if stalled at road level', () => {
  const body = createBody(34, 0, 18);
  body.grounded = false;
  body.velocity = { x: 0, y: -1, z: -2 };

  const swing = createWebSwingState();
  swing.active = true;
  swing.anchor = { x: 34, y: 24, z: -6 };
  swing.ropeLength = 35;

  for (let i = 0; i < 35; i++) {
    stepPendulumSwing(body, swing, { x: 0, y: 0, z: 0 }, 1 / 60);
  }
  // Rope length reels inward so pendulum clears the pavement cleanly
  assert.ok(swing.ropeLength < 25);
  assert.ok(body.position.y > 0.3);

  // If anchor & rope allow touching y=0 while moving slowly, swing exits cleanly onto road
  const stallBody = createBody(34, 0.02, 0);
  stallBody.grounded = false;
  stallBody.velocity = { x: 0, y: -1, z: 0 };
  const lowSwing = createWebSwingState();
  lowSwing.active = true;
  lowSwing.anchor = { x: 34, y: 12, z: 0 };
  lowSwing.ropeLength = 12;
  lowSwing.castAge = 0.3;
  stepPendulumSwing(stallBody, lowSwing, { x: 0, y: 0, z: 0 }, 1 / 60);
  assert.equal(lowSwing.active, false);
  assert.equal(stallBody.grounded, true);
  assert.equal(stallBody.position.y, 0);
});

test('wall-climb always ascends with W regardless of camera look pitch and exits cleanly on sidewalk with S', () => {
  const tower: AabbCollider = {
    id: 'pitch-tower',
    minX: -8,
    maxX: 8,
    minY: 0,
    maxY: 40,
    minZ: -24,
    maxZ: -8,
    isBuilding: true,
  };
  const body = createBody(0, 4, -7.45);
  body.grounded = false;
  const wall = createWallTraversalState();
  wall.active = true;
  wall.nx = 0;
  wall.nz = 1;
  wall.collider = tower;

  // Looking steeply UP toward roof (camForward.y = +0.85, pitch negative) while holding W (moveForward = 1)
  const upState = stepWallTraversal(
    body,
    wall,
    1,
    0,
    { x: 0, y: 0.85, z: -0.52 },
    { x: 1, y: 0, z: 0 },
    false,
    0.1,
  );
  assert.equal(upState, 'active');
  assert.ok(body.position.y > 4.5, `Expected upward climb even looking up, got y=${body.position.y}`);

  // Holding S near ground cleanly exits onto sidewalk
  body.position.y = 0.5;
  const downState = stepWallTraversal(
    body,
    wall,
    -1,
    0,
    { x: 0, y: 0, z: -1 },
    { x: 1, y: 0, z: 0 },
    false,
    0.1,
  );
  assert.equal(downState, 'detached');
  assert.equal(wall.active, false);
});

test('stepPendulumSwing converts downward dive speed into forward arc velocity and supports sprint-pump', () => {
  const body = createBody(0, 26, 0);
  body.grounded = false;
  body.velocity = { x: 0, y: -22, z: -8 };

  const swing = createWebSwingState();
  swing.active = true;
  swing.anchor = { x: 0, y: 46, z: -10 };
  swing.ropeLength = 22.3;
  swing.castAge = 0.08;

  for (let i = 0; i < 24; i++) {
    stepPendulumSwing(body, swing, { x: 0, y: 0, z: -1 }, 1 / 60, -30, true);
  }

  const hSpeed = Math.hypot(body.velocity.x, body.velocity.z);
  assert.ok(hSpeed > 15, `Expected dive conversion & sprint pump to accelerate forward, got ${hSpeed}`);

  releaseWebSwing(body, swing, { x: 0, y: 0, z: -1 });
  assert.ok(body.velocity.y >= 14.2);
});

test('findBestWebAnchor respects steerBiasDir and stepPendulumSwing redirects momentum cleanly', () => {
  const leftTower: AabbCollider = {
    id: 'left-tower',
    minX: -28,
    maxX: -14,
    minY: 0,
    maxY: 60,
    minZ: -38,
    maxZ: -22,
  };
  const rightTower: AabbCollider = {
    id: 'right-tower',
    minX: 14,
    maxX: 28,
    minY: 0,
    maxY: 60,
    minZ: -38,
    maxZ: -22,
  };
  const grid = buildColliderGrid([leftTower, rightTower]);

  const biasedRight = findBestWebAnchor(
    { x: 0, y: 12, z: 0 },
    { x: 0, y: 0.2, z: -0.98 },
    grid,
    [],
    11,
    68,
    { x: 1, y: 0, z: 0 },
  );
  assert.ok(biasedRight !== null);
  assert.equal(biasedRight.buildingId, 'right-tower');

  const body = createBody(0, 22, 0);
  body.grounded = false;
  body.velocity = { x: 0, y: 0, z: -22 };
  const swing = createWebSwingState();
  swing.active = true;
  swing.anchor = { x: 14, y: 46, z: -18 };
  swing.ropeLength = 30;
  for (let i = 0; i < 30; i++) {
    stepPendulumSwing(body, swing, { x: 1, y: 0, z: 0 }, 1 / 60, -30, true);
  }
  assert.ok(body.velocity.x > 10, `Expected horizontal steering toward +X, got vx=${body.velocity.x}`);

  releaseWebSwing(body, swing, { x: 1, y: 0, z: 0 });
  assert.equal(swing.active, false);
  assert.ok(body.velocity.x > 12);
});

test('triggerAirWebDash launches hero forward and upward in mid-air', () => {
  const body = createBody(0, 14, 0);
  body.grounded = false;
  body.velocity = { x: 0, y: -8, z: -4 };

  triggerAirWebDash(body, { x: 1, y: 0, z: 0 });
  assert.equal(body.grounded, false);
  assert.ok(body.velocity.x >= 25, `Expected dash velocity along +X, got ${body.velocity.x}`);
  assert.ok(body.velocity.y >= 6.5, `Expected upward lift on dash, got ${body.velocity.y}`);
});

