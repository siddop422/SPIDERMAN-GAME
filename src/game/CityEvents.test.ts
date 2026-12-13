import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDataCoreTokens,
  buildPatrolDrones,
  buildRingCourse,
  buildUpdraftVents,
  createFreeRoamChallengeState,
  findNearestDroneStrikeTarget,
  stepCityEvents,
} from './CityEvents';

test('ring rush course sequences through rings, grants speed boost, and completes course', () => {
  const rings = buildRingCourse('canyon-sprint');
  const challenge = {
    ...createFreeRoamChallengeState(),
    courseId: 'canyon-sprint',
    kind: 'rings' as const,
    targetCount: rings.length,
  };
  const collected = new Set<string>();

  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    const step = stepCityEvents(
      challenge,
      rings,
      [],
      [],
      { x: r.x, y: r.y - 1.0, z: r.z },
      22,
      false,
      0.016,
      collected,
    );
    assert.equal(step.ringsPassedNow, 1);
    assert.ok(step.boostImpulseForward > 0);
    assert.equal(step.courseCompleted, i === rings.length - 1);
  }
  assert.equal(challenge.finished, true);
  assert.equal(challenge.completedCount, rings.length);
});

test('data cores collect once and patrol drones respond to strike and policies', () => {
  const tokens = buildDataCoreTokens();
  assert.equal(tokens.length, 18);

  const drones = buildPatrolDrones(6, false);
  const challenge = {
    ...createFreeRoamChallengeState(),
    courseId: 'drone-sweep',
    kind: 'drones' as const,
    targetCount: drones.length,
  };
  const collected = new Set<string>();

  // First token pickup
  const t0 = tokens[0];
  const s1 = stepCityEvents(
    challenge,
    [],
    tokens,
    drones,
    { x: t0.x, y: t0.y - 1.0, z: t0.z },
    18,
    false,
    0.016,
    collected,
  );
  assert.deepEqual(s1.tokensCollectedNow, [t0.id]);

  // Drone strike targeting finds forward drone and strike knocks it out
  const target = findNearestDroneStrikeTarget(
    { x: drones[0].x, y: drones[0].y - 1.2, z: drones[0].z + 15 },
    { x: 0, y: 0, z: -1 },
    drones,
    40,
  );
  assert.ok(target !== null);

  const s2 = stepCityEvents(
    challenge,
    [],
    tokens,
    drones,
    { x: drones[0].x, y: drones[0].y - 1.0, z: drones[0].z },
    26,
    true,
    0.016,
    collected,
  );
  assert.equal(s2.dronesHitNow, 1);
  assert.equal(drones[0].alive, false);
});

test('thermal updraft turbines trigger vertical sky-launch boost and respect cooldown', () => {
  const updrafts = buildUpdraftVents();
  assert.ok(updrafts.length >= 6);
  const v = updrafts[0];
  const challenge = createFreeRoamChallengeState();
  const collected = new Set<string>();

  const first = stepCityEvents(
    challenge,
    [],
    [],
    [],
    { x: v.x, y: v.y + 1.0, z: v.z },
    10,
    false,
    0.016,
    collected,
    updrafts,
  );
  assert.equal(first.updraftTriggered, true);
  assert.ok(first.boostImpulseUp >= 28);
  assert.ok(v.cooldown > 0.5);

  const second = stepCityEvents(
    challenge,
    [],
    [],
    [],
    { x: v.x, y: v.y + 1.0, z: v.z },
    10,
    false,
    0.016,
    collected,
    updrafts,
  );
  assert.equal(second.updraftTriggered, false);
});

