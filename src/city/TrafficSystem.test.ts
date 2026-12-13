import test from 'node:test';
import assert from 'node:assert/strict';
import { createBody } from '../physics/PhysicsWorld';
import {
  createTrafficVehicles,
  getTrafficSignalPhase,
  resolvePlayerVehicleCollisions,
  stepTrafficAgents,
} from './TrafficSystem';
import { createPedestrians, stepPedestrians } from './PedestrianSystem';

test('traffic vehicles advance on green light and stop cleanly at red crosswalks or player', () => {
  const vehicles = createTrafficVehicles(12);
  // Put first NS vehicle approaching intersection at z = -34 (stop line ~ -47.5)
  const v = vehicles[0];
  v.axis = 'ns';
  v.dir = 1;
  v.posAlong = -60;
  v.speed = 12;

  // At t=7s..9.5s, NS is RED (EW is green)
  for (let i = 0; i < 150; i++) {
    stepTrafficAgents(vehicles, 7.0 + i * (1 / 60), 1 / 60, { x: 200, y: 0, z: 200 });
  }
  assert.equal(v.braking, true);
  assert.ok(v.speed < 0.5);

  // Player standing on top of vehicle roof lands cleanly
  const body = createBody(v.laneCoord, v.height + 0.04, v.posAlong);
  body.prevPosition.y = v.height + 0.35;
  body.velocity.y = -3;
  resolvePlayerVehicleCollisions(body, [v]);
  assert.equal(body.position.y, v.height);
  assert.equal(body.grounded, true);
});

test('pedestrians walk sidewalks and evade when fast player swoops nearby', () => {
  const peds = createPedestrians(8);
  const p = peds[0];
  const signal = getTrafficSignalPhase(1.0);

  stepPedestrians(
    peds,
    [],
    { x: p.x - 2, y: 1.0, z: p.z },
    45,
    signal,
    1 / 60,
  );

  assert.equal(p.evading, true);
  assert.ok(p.dirX > 0.5);
});

test('all traffic vehicles remain strictly inside paved city streets over 60 seconds', () => {
  const vehicles = createTrafficVehicles(48);
  for (let i = 0; i < 3600; i++) {
    stepTrafficAgents(vehicles, i * (1 / 60), 1 / 60, { x: 34, y: 0, z: 18 });
  }
  for (const v of vehicles) {
    const x = v.axis === 'ns' ? v.laneCoord : v.posAlong;
    const z = v.axis === 'ns' ? v.posAlong : v.laneCoord;
    assert.ok(Math.abs(x) <= 245, `Vehicle ${v.id} exited map in X: ${x}`);
    assert.ok(Math.abs(z) <= 245, `Vehicle ${v.id} exited map in Z: ${z}`);
  }
});

test('vehicles smoothly interpolate yaw and steer angle during perimeter ring turns', () => {
  const vehicles = createTrafficVehicles(2);
  const v = vehicles[0];
  v.axis = 'ns';
  v.dir = 1;
  v.laneCoord = 34 - 4.6;
  v.posAlong = 237.9;
  v.speed = 8;
  v.yaw = 0;

  for (let i = 0; i < 5; i++) {
    stepTrafficAgents(vehicles, 0.5 + i * (1 / 60), 1 / 60, { x: 200, y: 0, z: 200 });
  }
  assert.equal(v.axis, 'ew');
  // Smooth yaw turn should NOT snap instantly 90 degrees in 5 frames (~83ms)
  assert.ok(Math.abs(v.yaw) < 1.1, `Expected gradual yaw curve, got ${v.yaw}`);
  assert.ok(Math.abs(v.steerAngle) > 0.05, `Expected non-zero front wheel steering angle`);
});

test('pedestrians wait politely at red crosswalk curb before crossing', () => {
  const peds = createPedestrians(6);
  const p = peds[0]; // index 0 % 3 === 0 wants to cross
  p.homeBlockX = 0;
  p.homeBlockZ = 0;
  p.x = 21.38;
  p.z = 5;
  p.dirX = 1;
  p.dirZ = 0;

  // At t=2.0s, NS is green and EW is RED
  const signal = getTrafficSignalPhase(2.0);
  const startX = p.x;
  for (let i = 0; i < 20; i++) {
    stepPedestrians(peds, [], { x: 200, y: 0, z: 200 }, 0, signal, 1 / 60);
  }
  assert.equal(p.waitingAtCurb, true);
  assert.ok(Math.abs(p.x - startX) < 0.25);
});
