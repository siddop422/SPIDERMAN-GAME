import type { Vec3 } from '../physics/PhysicsWorld';

export interface RingGate {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  yaw: number;
  passed: boolean;
}

export interface DataCoreToken {
  id: string;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export type DronePolicy = 'patrol' | 'evade' | 'overwatch';

export interface PatrolDrone {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  homeX: number;
  homeY: number;
  homeZ: number;
  yaw: number;
  phase: number;
  policy: DronePolicy;
  telegraphTimer: number;
  alive: boolean;
  koTimer: number;
}

export interface UpdraftVent {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  cooldown: number;
  label: string;
}

export interface CityEventsStepResult {
  ringsPassedNow: number;
  tokensCollectedNow: string[];
  dronesHitNow: number;
  courseCompleted: boolean;
  updraftTriggered: boolean;
  boostImpulseForward: number;
  boostImpulseUp: number;
}

export interface ActiveChallengeState {
  courseId: string | null;
  kind: 'freeroam' | 'rings' | 'drones' | 'combat';
  elapsedSec: number;
  targetCount: number;
  completedCount: number;
  finished: boolean;
}

export function buildRingCourse(courseId: string): RingGate[] {
  if (courseId === 'story-ch1-signal') {
    const pts: Array<[number, number, number, number]> = [
      [34, 11, -24, 0],
      [34, 17, -64, 0],
      [34, 21, -104, 0],
      [20, 23, -138, 0.55],
      [-14, 20, -138, 1.4],
      [-34, 16, -98, Math.PI],
    ];
    return pts.map(([x, y, z, yaw], idx) => ({
      id: idx,
      x,
      y,
      z,
      radius: 5.8,
      yaw,
      passed: false,
    }));
  }

  if (courseId === 'story-ch2-relays') {
    const pts: Array<[number, number, number, number]> = [
      [34, 18, -32, 0],
      [34, 28, -82, 0],
      [22, 34, -126, 0.5],
      [-16, 36, -128, 1.35],
      [-34, 29, -86, Math.PI],
      [-34, 24, -30, Math.PI],
      [-20, 28, 18, Math.PI * 0.72],
      [14, 22, 22, -Math.PI * 0.5],
    ];
    return pts.map(([x, y, z, yaw], idx) => ({
      id: idx,
      x,
      y,
      z,
      radius: 5.6,
      yaw,
      passed: false,
    }));
  }

  if (courseId === 'skyline-loop') {
    const pts: Array<[number, number, number, number]> = [
      [34, 14, -40, 0],
      [34, 24, -95, 0],
      [18, 34, -148, 0.45],
      [-26, 36, -145, 1.35],
      [-34, 26, -85, Math.PI],
      [-34, 20, -25, Math.PI],
      [-34, 28, 34, Math.PI * 0.85],
      [0, 38, 42, -Math.PI * 0.5],
      [34, 30, 12, 0],
      [34, 18, -22, 0],
    ];
    return pts.map(([x, y, z, yaw], idx) => ({
      id: idx,
      x,
      y,
      z,
      radius: 5.5,
      yaw,
      passed: false,
    }));
  }

  // Default: 'canyon-sprint' along central avenue + canyon swoops
  const pts: Array<[number, number, number, number]> = [
    [34, 10, -28, 0],
    [34, 16, -68, 0],
    [34, 22, -108, 0],
    [34, 18, -148, 0],
    [16, 24, -170, Math.PI * 0.4],
    [-22, 22, -170, Math.PI * 0.5],
    [-34, 18, -125, Math.PI],
    [-34, 15, -72, Math.PI],
  ];
  return pts.map(([x, y, z, yaw], idx) => ({
    id: idx,
    x,
    y,
    z,
    radius: 5.8,
    yaw,
    passed: false,
  }));
}

export function buildDataCoreTokens(): DataCoreToken[] {
  // 18 curated aerial & rooftop landmarks across the 7x7 city grid
  const coords: Array<[number, number, number]> = [
    [34, 11, -34],
    [34, 18, -102],
    [0, 124.5, -68], // Supertower spire perch
    [-34, 15, -34],
    [-34, 22, -102],
    [0, 16, 0], // Central plaza center
    [68, 24, -68],
    [102, 18, -34],
    [-102, 18, -34],
    [34, 26, 34],
    [-34, 24, 34],
    [102, 26, 68],
    [-102, 26, 68],
    [0, 32, -136],
    [68, 34, -136],
    [-68, 34, -136],
    [136, 20, 0],
    [-136, 20, 0],
  ];
  return coords.map(([x, y, z], idx) => ({
    id: `core-${idx + 1}`,
    x,
    y,
    z,
    collected: false,
  }));
}

export function buildPatrolDrones(count: number, roamMode: boolean): PatrolDrone[] {
  const policies: DronePolicy[] = ['patrol', 'evade', 'overwatch'];
  const spots: Array<[number, number, number]> = roamMode
    ? [
        [34, 15, -48],
        [-34, 17, -64],
        [34, 22, 34],
        [-34, 20, 34],
        [102, 18, -34],
        [-102, 18, -34],
      ]
    : [
        [34, 14, -44],
        [34, 22, -96],
        [0, 26, -136],
        [-34, 20, -96],
        [-34, 16, -42],
        [0, 18, 12],
      ];

  const drones: PatrolDrone[] = [];
  for (let i = 0; i < Math.min(count, spots.length); i++) {
    const [hx, hy, hz] = spots[i];
    drones.push({
      id: i + 1,
      x: hx,
      y: hy,
      z: hz,
      vx: 0,
      vy: 0,
      vz: 0,
      homeX: hx,
      homeY: hy,
      homeZ: hz,
      yaw: i * 1.1,
      phase: i * 1.35,
      policy: policies[i % policies.length],
      telegraphTimer: 0,
      alive: true,
      koTimer: 0,
    });
  }
  return drones;
}

export function buildUpdraftVents(): UpdraftVent[] {
  const spots: Array<[number, number, number, string]> = [
    [0, 0.25, 18, 'Central Park South Vent'],
    [20.5, 0.25, -48, 'Apex Tower East Vent'],
    [-20.5, 0.25, -48, 'Apex Tower West Vent'],
    [20.5, 0.25, -88, 'Apex North East Vent'],
    [-20.5, 0.25, -88, 'Apex North West Vent'],
    [47.5, 0.25, -20, 'Midtown East Plaza Vent'],
    [-47.5, 0.25, -20, 'Midtown West Plaza Vent'],
    [0, 0.25, -115.5, 'North Corridor Vent'],
  ];
  return spots.map(([x, y, z, label], idx) => ({
    id: idx + 1,
    x,
    y,
    z,
    radius: 3.6,
    boostY: 32,
    cooldown: 0,
    label,
  }));
}

export function createFreeRoamChallengeState(): ActiveChallengeState {
  return {
    courseId: null,
    kind: 'freeroam',
    elapsedSec: 0,
    targetCount: 0,
    completedCount: 0,
    finished: false,
  };
}

export function findNearestDroneStrikeTarget(
  playerPos: Vec3,
  aimDir: Vec3,
  drones: PatrolDrone[],
  maxRange = 46,
): PatrolDrone | null {
  const len = Math.hypot(aimDir.x, aimDir.y, aimDir.z) || 1;
  const ax = aimDir.x / len;
  const ay = aimDir.y / len;
  const az = aimDir.z / len;

  let best: PatrolDrone | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < drones.length; i++) {
    const d = drones[i];
    if (!d.alive) continue;
    const dx = d.x - playerPos.x;
    const dy = d.y - (playerPos.y + 1.2);
    const dz = d.z - playerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxRange || dist < 1.5) continue;

    const align = (dx * ax + dy * ay + dz * az) / dist;
    if (align < 0.48) continue;

    const score = align * 2.5 + (1 - dist / maxRange);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

export function stepCityEvents(
  challenge: ActiveChallengeState,
  rings: RingGate[],
  tokens: DataCoreToken[],
  drones: PatrolDrone[],
  playerPos: Vec3,
  playerSpeedMs: number,
  isAirAttacking: boolean,
  dt: number,
  collectedIdSet: Set<string>,
  updrafts: UpdraftVent[] = [],
): CityEventsStepResult {
  const result: CityEventsStepResult = {
    ringsPassedNow: 0,
    tokensCollectedNow: [],
    dronesHitNow: 0,
    courseCompleted: false,
    updraftTriggered: false,
    boostImpulseForward: 0,
    boostImpulseUp: 0,
  };

  if (challenge.kind !== 'freeroam' && !challenge.finished) {
    challenge.elapsedSec += dt;
  }

  // 1. Sequential Ring Gate check (active ring is next unpassed gate)
  if (challenge.kind === 'rings' && !challenge.finished) {
    const nextRing = rings.find((r) => !r.passed);
    if (nextRing) {
      const dx = playerPos.x - nextRing.x;
      const dy = playerPos.y + 1.0 - nextRing.y;
      const dz = playerPos.z - nextRing.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= nextRing.radius + 1.1) {
        nextRing.passed = true;
        result.ringsPassedNow = 1;
        result.boostImpulseForward = 7.5;
        result.boostImpulseUp = 4.2;
        challenge.completedCount += 1;
        if (challenge.completedCount >= challenge.targetCount) {
          challenge.finished = true;
          result.courseCompleted = true;
        }
      }
    }
  }

  // 2. Persistent Collectible Data Cores
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.collected || collectedIdSet.has(t.id)) {
      t.collected = true;
      continue;
    }
    const dx = playerPos.x - t.x;
    const dy = playerPos.y + 1.0 - t.y;
    const dz = playerPos.z - t.z;
    if (dx * dx + dy * dy + dz * dz <= 3.1 * 3.1) {
      t.collected = true;
      collectedIdSet.add(t.id);
      result.tokensCollectedNow.push(t.id);
    }
  }

  // 2b. Thermal Sky-Launch Updraft Vents
  for (let i = 0; i < updrafts.length; i++) {
    const v = updrafts[i];
    if (v.cooldown > 0) {
      v.cooldown = Math.max(0, v.cooldown - dt);
      continue;
    }
    const dx = playerPos.x - v.x;
    const dz = playerPos.z - v.z;
    const dy = playerPos.y - v.y;
    if (dx * dx + dz * dz <= v.radius * v.radius && dy >= -1.2 && dy <= 7.5) {
      v.cooldown = 1.4;
      result.updraftTriggered = true;
      result.boostImpulseForward = Math.max(result.boostImpulseForward, 4.5);
      result.boostImpulseUp = Math.max(result.boostImpulseUp, v.boostY);
    }
  }

  // 3. Patrol Drones (3 distinct policies + KO topple animation + player strike impact)
  for (let i = 0; i < drones.length; i++) {
    const d = drones[i];
    if (!d.alive) {
      if (d.koTimer > 0) {
        d.koTimer = Math.max(0, d.koTimer - dt);
        d.vy -= 22 * dt;
        d.x += d.vx * dt;
        d.y = Math.max(0.4, d.y + d.vy * dt);
        d.z += d.vz * dt;
      }
      continue;
    }

    d.phase += dt;
    let targetX = d.homeX;
    let targetY = d.homeY;
    let targetZ = d.homeZ;

    if (d.policy === 'patrol') {
      targetX = d.homeX + Math.sin(d.phase * 0.75) * 16;
      targetY = d.homeY + Math.sin(d.phase * 1.7) * 2.2;
      targetZ = d.homeZ + Math.cos(d.phase * 0.75) * 16;
    } else if (d.policy === 'evade') {
      const dx = d.x - playerPos.x;
      const dz = d.z - playerPos.z;
      const pDist = Math.hypot(dx, dz) || 1;
      if (pDist < 24) {
        targetX = d.homeX + (dx / pDist) * 14 + Math.cos(d.phase * 1.4) * 6;
        targetZ = d.homeZ + (dz / pDist) * 14 + Math.sin(d.phase * 1.4) * 6;
        targetY = d.homeY + 3.5;
      } else {
        targetX = d.homeX + Math.cos(d.phase * 1.05) * 12;
        targetZ = d.homeZ + Math.sin(d.phase * 0.52) * 12;
        targetY = d.homeY + Math.sin(d.phase * 2.1) * 1.8;
      }
    } else {
      // 'overwatch': orbits tight & locks scanner telegraph when player enters 28m
      targetX = d.homeX + Math.cos(d.phase * 0.55) * 7;
      targetZ = d.homeZ + Math.sin(d.phase * 0.55) * 7;
      targetY = d.homeY + Math.sin(d.phase * 1.3) * 1.4;
      const pDist = Math.hypot(playerPos.x - d.x, playerPos.y - d.y, playerPos.z - d.z);
      d.telegraphTimer = pDist < 28 ? Math.min(1, d.telegraphTimer + dt * 1.4) : Math.max(0, d.telegraphTimer - dt * 2);
    }

    const followK = 1 - Math.exp(-3.2 * dt);
    d.vx = (targetX - d.x) * 2.5;
    d.vz = (targetZ - d.z) * 2.5;
    d.x += (targetX - d.x) * followK;
    d.y += (targetY - d.y) * followK;
    d.z += (targetZ - d.z) * followK;
    if (Math.hypot(d.vx, d.vz) > 0.2) {
      d.yaw = Math.atan2(d.vx, d.vz);
    }

    // Strike check: fast swing/zip/air-strike collision destroys drone cleanly
    const hitDx = playerPos.x - d.x;
    const hitDy = playerPos.y + 1.0 - d.y;
    const hitDz = playerPos.z - d.z;
    const hitDistSq = hitDx * hitDx + hitDy * hitDy + hitDz * hitDz;
    const strikeRadius = isAirAttacking ? 3.8 : playerSpeedMs > 14 ? 3.2 : 2.3;

    if (hitDistSq <= strikeRadius * strikeRadius) {
      d.alive = false;
      d.koTimer = 0.65;
      d.vx = -hitDx * 5;
      d.vy = -6;
      d.vz = -hitDz * 5;
      result.dronesHitNow += 1;
      result.boostImpulseForward = 8;
      result.boostImpulseUp = 10.5;
      if (challenge.kind === 'drones' && !challenge.finished) {
        challenge.completedCount += 1;
        if (challenge.completedCount >= challenge.targetCount) {
          challenge.finished = true;
          result.courseCompleted = true;
        }
      }
    }
  }

  return result;
}
