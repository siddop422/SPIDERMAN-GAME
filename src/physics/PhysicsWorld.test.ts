import test from 'node:test';
import assert from 'node:assert/strict';
import { createBody, stepKinematicBody, type AabbCollider } from './PhysicsWorld';

test('body falls under gravity and lands cleanly on ground y=0', () => {
  const body = createBody(0, 5, 0);
  body.grounded = false;

  for (let i = 0; i < 90; i++) {
    stepKinematicBody(body, 1 / 60, []);
  }

  assert.equal(body.position.y, 0);
  assert.equal(body.velocity.y, 0);
  assert.equal(body.grounded, true);
});

test('body lands on rooftop collider and resolves horizontal wall collisions', () => {
  const block: AabbCollider = {
    id: 'tower-1',
    minX: -4,
    maxX: 4,
    minY: 0,
    maxY: 10,
    minZ: -4,
    maxZ: 4,
  };

  // Test rooftop landing
  const topBody = createBody(0, 12, 0);
  topBody.grounded = false;
  for (let i = 0; i < 60; i++) {
    stepKinematicBody(topBody, 1 / 60, [block]);
  }
  assert.equal(topBody.position.y, 10);
  assert.equal(topBody.grounded, true);

  // Test horizontal collision against side wall
  const sideBody = createBody(-5, 0, 0);
  sideBody.velocity.x = 30;
  for (let i = 0; i < 30; i++) {
    stepKinematicBody(sideBody, 1 / 60, [block]);
  }
  assert.ok(sideBody.position.x <= block.minX - sideBody.radius + 1e-4);
});

test('stationary grounded body damps micro-velocity to exact 0 and remains grounded', () => {
  const body = createBody(34, 0, 18);
  body.velocity = { x: 0.04, y: 0, z: -0.03 };

  for (let i = 0; i < 30; i++) {
    stepKinematicBody(body, 1 / 60, []);
  }

  assert.equal(body.grounded, true);
  assert.equal(body.position.y, 0);
  assert.equal(body.velocity.x, 0);
  assert.equal(body.velocity.y, 0);
  assert.equal(body.velocity.z, 0);
});

test('body standing or walking on road near sidewalks stays at y=0 and grounded', () => {
  const sidewalks: AabbCollider[] = [
    { id: 'sw-left', minX: -23, maxX: 23, minY: 0, maxY: 0.24, minZ: -23, maxZ: 23 },
    { id: 'sw-right', minX: 45, maxX: 91, minY: 0, maxY: 0.24, minZ: -23, maxZ: 23 },
  ];
  const body = createBody(34, 0, 18);

  for (let i = 0; i < 120; i++) {
    stepKinematicBody(body, 1 / 60, sidewalks);
    assert.equal(body.position.y, 0);
    assert.equal(body.grounded, true);
    assert.equal(body.velocity.y, 0);
  }
});
