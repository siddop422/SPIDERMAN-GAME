import type { Vec3 } from '../physics/PhysicsWorld';

export type EnemyArchetype = 'bruiser' | 'striker' | 'gunner';

export interface CombatEnemy {
  id: number;
  archetype: EnemyArchetype;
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
  hp: number;
  maxHp: number;
  alive: boolean;
  koTimer: number;
  stunTimer: number;
  hitFlashTimer: number;
  dashTimer: number;
  attackCooldown: number;
  telegraphTimer: number; // > 0 when winding up attack
  telegraphDuration: number;
  flankSign: -1 | 1;
  stridePhase: number;
  aimDirX: number;
  aimDirZ: number;
}

export interface WebProjectile {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  active: boolean;
}

export type PlayerCombatMove =
  | 'none'
  | 'punch1'
  | 'punch2'
  | 'kick'
  | 'airkick'
  | 'uppercut'
  | 'webshot'
  | 'slam'
  | 'tornado'
  | 'dodge'
  | 'hurt';

export interface CombatState {
  playerHp: number;
  playerMaxHp: number;
  invulnTimer: number;
  outOfCombatTimer: number;
  hitstopTimer: number;
  activeMove: PlayerCombatMove;
  moveTimer: number;
  moveDuration: number;
  comboStep: number; // 0..3
  comboResetTimer: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  webShotCooldown: number;
  slamPending: boolean;
  spiderSenseActive: boolean;
  spiderSenseAngleRad: number;
  defeated: boolean;
  enemies: CombatEnemy[];
  projectiles: WebProjectile[];
  nextProjId: number;
}

export interface CombatStepEvents {
  hitsLanded: Array<{ x: number; y: number; z: number; damage: number; ko: boolean; heavy: boolean }>;
  webSnared: Array<{ x: number; y: number; z: number }>;
  slamDetonated: boolean;
  playerDamaged: number;
  perfectDodge: boolean;
  enemiesDefeatedCount: number;
  swingWhoosh: boolean;
  webBoltFired: boolean;
  defeatedNow: boolean;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function createCombatState(): CombatState {
  return {
    playerHp: 100,
    playerMaxHp: 100,
    invulnTimer: 0,
    outOfCombatTimer: 0,
    hitstopTimer: 0,
    activeMove: 'none',
    moveTimer: 0,
    moveDuration: 0.25,
    comboStep: 0,
    comboResetTimer: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    webShotCooldown: 0,
    slamPending: false,
    spiderSenseActive: false,
    spiderSenseAngleRad: 0,
    defeated: false,
    enemies: [],
    projectiles: [],
    nextProjId: 1,
  };
}

export function buildEnemySquad(challengeMode: boolean): CombatEnemy[] {
  const specs: Array<[EnemyArchetype, number, number, number]> = challengeMode
    ? [
        ['striker', 31, 0.24, -6],
        ['bruiser', 37, 0.24, -12],
        ['gunner', 24, 0.24, -18],
        ['striker', 4, 0.24, -6],
        ['bruiser', -4, 0.24, 6],
        ['gunner', 12, 0.24, 12],
        ['striker', -12, 0.24, -10],
        ['bruiser', 34, 0.24, -36],
      ]
    : [
        // Central Park Plaza & North Midtown patrol squads (keeps starting spawn avenue calm)
        ['striker', 6, 0.24, -10],
        ['bruiser', -10, 0.24, 6],
        ['gunner', -14, 0.24, -12],
        ['striker', 30, 0.24, -56],
        ['bruiser', 38, 0.24, -62],
        ['gunner', 24, 0.24, -66],
      ];

  return specs.map(([archetype, x, y, z], idx) => {
    const maxHp = archetype === 'bruiser' ? 110 : archetype === 'striker' ? 65 : 55;
    return {
      id: idx + 1,
      archetype,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      homeX: x,
      homeY: y,
      homeZ: z,
      yaw: 0,
      hp: maxHp,
      maxHp,
      alive: true,
      koTimer: 0,
      stunTimer: 0,
      hitFlashTimer: 0,
      dashTimer: 0,
      attackCooldown: 1.2 + (idx % 3) * 0.45,
      telegraphTimer: 0,
      telegraphDuration: archetype === 'bruiser' ? 0.58 : archetype === 'striker' ? 0.44 : 0.65,
      flankSign: idx % 2 === 0 ? 1 : -1,
      stridePhase: idx * 0.9,
      aimDirX: 0,
      aimDirZ: 1,
    };
  });
}

export function buildStoryEnemySquad(chapterId: string): CombatEnemy[] {
  const specs: Array<[EnemyArchetype, number, number, number]> =
    chapterId === 'story-ch5-showdown'
      ? [
          ['striker', 28, 0.24, -46],
          ['bruiser', 34, 0.24, -52],
          ['gunner', 40, 0.24, -48],
          ['striker', 26, 0.24, -64],
          ['bruiser', 36, 0.24, -70],
          ['gunner', 14, 0.24, -68],
          ['striker', -14, 0.24, -68],
          ['bruiser', 0, 0.24, -36],
          ['gunner', 8, 0.24, -32],
          ['bruiser', 34, 0.24, -22],
        ]
      : [
          ['striker', 12, 0.24, -8],
          ['bruiser', 0, 0.24, -14],
          ['gunner', -12, 0.24, -10],
          ['striker', -10, 0.24, 12],
          ['bruiser', 10, 0.24, 12],
          ['gunner', 24, 0.24, 2],
        ];

  return specs.map(([archetype, x, y, z], idx) => {
    const maxHp = archetype === 'bruiser' ? 115 : archetype === 'striker' ? 68 : 58;
    return {
      id: idx + 1,
      archetype,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      homeX: x,
      homeY: y,
      homeZ: z,
      yaw: 0,
      hp: maxHp,
      maxHp,
      alive: true,
      koTimer: 0,
      stunTimer: 0,
      hitFlashTimer: 0,
      dashTimer: 0,
      attackCooldown: 1.0 + (idx % 3) * 0.4,
      telegraphTimer: 0,
      telegraphDuration: archetype === 'bruiser' ? 0.58 : archetype === 'striker' ? 0.44 : 0.65,
      flankSign: idx % 2 === 0 ? 1 : -1,
      stridePhase: idx * 0.9,
      aimDirX: 0,
      aimDirZ: 1,
    };
  });
}

export function findCombatTargetInCone(
  playerPos: Vec3,
  aimDir: Vec3,
  enemies: readonly CombatEnemy[],
  maxRange = 36,
  minAlign = 0.45,
): CombatEnemy | null {
  const len = Math.hypot(aimDir.x, aimDir.y, aimDir.z) || 1;
  const ax = aimDir.x / len;
  const ay = aimDir.y / len;
  const az = aimDir.z / len;

  let best: CombatEnemy | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    const dx = e.x - playerPos.x;
    const dy = e.y + 1.1 - (playerPos.y + 1.1);
    const dz = e.z - playerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxRange || dist < 0.8) continue;

    const align = (dx * ax + dy * ay + dz * az) / dist;
    if (align < minAlign) continue;

    const score = align * 2.4 + (1 - dist / maxRange) * 1.1;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function findNearestMeleeEnemy(
  playerPos: Vec3,
  enemies: readonly CombatEnemy[],
  maxRange = 5.4,
): CombatEnemy | null {
  let best: CombatEnemy | null = null;
  let bestDist = maxRange;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    const dist = Math.hypot(e.x - playerPos.x, e.y - playerPos.y, e.z - playerPos.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = e;
    }
  }
  return best;
}

function damageEnemy(
  e: CombatEnemy,
  amount: number,
  knockX: number,
  knockY: number,
  knockZ: number,
  events: CombatStepEvents,
  heavy = false,
): boolean {
  const mult = e.stunTimer > 0 ? 1.35 : 1.0;
  const finalDmg = Math.round(amount * mult);
  e.hp = Math.max(0, e.hp - finalDmg);
  e.hitFlashTimer = 0.08;
  e.telegraphTimer = 0; // Interrupt attack telegraph on hit!
  e.dashTimer = 0;
  e.vx = knockX;
  e.vy = knockY;
  e.vz = knockZ;

  const ko = e.hp <= 0;
  if (ko) {
    e.alive = false;
    e.koTimer = 0.45;
    events.enemiesDefeatedCount += 1;
  }

  events.hitsLanded.push({
    x: e.x,
    y: e.y + 1.1,
    z: e.z,
    damage: finalDmg,
    ko,
    heavy: heavy || ko,
  });
  return ko;
}

export interface CombatActionInput {
  meleeJustPressed: boolean;
  webShotJustPressed: boolean;
  multiBolt?: boolean;
  dodgeJustPressed: boolean;
  slamJustPressed: boolean;
  tornadoJustPressed?: boolean;
  forwardDir: Vec3;
  aimDir: Vec3;
  moveDir: Vec3;
  hasMove: boolean;
}

export function triggerWebStrikeHit(
  state: CombatState,
  playerPos: Vec3,
  playerVel: Vec3,
  enemy: CombatEnemy,
  events: CombatStepEvents,
): void {
  const dx = enemy.x - playerPos.x;
  const dz = enemy.z - playerPos.z;
  const dist = Math.hypot(dx, dz) || 1;
  const nx = dx / dist;
  const nz = dz / dist;

  damageEnemy(enemy, 32, nx * 10, 6.5, nz * 10, events, true);
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
  state.activeMove = 'kick';
  state.moveDuration = 0.26;
  state.moveTimer = 0.26;

  playerVel.x = -nx * 4.5;
  playerVel.y = 9.5;
  playerVel.z = -nz * 4.5;
  if (events.enemiesDefeatedCount > 0) {
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 12);
  }
}

export function stepCombatSystem(
  state: CombatState,
  playerPos: Vec3,
  playerVel: Vec3,
  playerGrounded: boolean,
  justLandedImpact: number,
  input: CombatActionInput,
  dt: number,
): { events: CombatStepEvents; desiredTurnYaw: number | null } {
  const events: CombatStepEvents = {
    hitsLanded: [],
    webSnared: [],
    slamDetonated: false,
    playerDamaged: 0,
    perfectDodge: false,
    enemiesDefeatedCount: 0,
    swingWhoosh: false,
    webBoltFired: false,
    defeatedNow: false,
  };
  let desiredTurnYaw: number | null = null;

  if (state.defeated) {
    return { events, desiredTurnYaw };
  }

  // Timers
  state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  state.dodgeTimer = Math.max(0, state.dodgeTimer - dt);
  state.dodgeCooldown = Math.max(0, state.dodgeCooldown - dt);
  state.webShotCooldown = Math.max(0, state.webShotCooldown - dt);
  state.comboResetTimer = Math.max(0, state.comboResetTimer - dt);
  state.outOfCombatTimer += dt;

  if (state.comboResetTimer <= 0) {
    state.comboStep = 0;
  }

  if (state.moveTimer > 0) {
    state.moveTimer = Math.max(0, state.moveTimer - dt);
    if (state.moveTimer === 0) {
      state.activeMove = 'none';
    }
  }

  // Gentle passive recovery when out of combat for > 5s
  if (state.outOfCombatTimer > 5.0 && state.playerHp < state.playerMaxHp) {
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 3.5 * dt);
  }

  // 1. Player Dodge Roll (Shift tap)
  if (input.dodgeJustPressed && state.dodgeCooldown <= 0) {
    state.dodgeTimer = 0.38;
    state.dodgeCooldown = 0.52;
    state.invulnTimer = Math.max(state.invulnTimer, 0.38);
    state.activeMove = 'dodge';
    state.moveDuration = 0.38;
    state.moveTimer = 0.38;
    state.slamPending = false;

    const dx = input.hasMove ? input.moveDir.x : -input.forwardDir.x;
    const dz = input.hasMove ? input.moveDir.z : -input.forwardDir.z;
    const dLen = Math.hypot(dx, dz) || 1;
    playerVel.x = (dx / dLen) * 19;
    playerVel.z = (dz / dLen) * 19;
    if (!playerGrounded) {
      playerVel.y = Math.max(playerVel.y, 4.5);
    }
    desiredTurnYaw = Math.atan2(-(dx / dLen), -(dz / dLen));
    events.swingWhoosh = true;

    if (state.spiderSenseActive) {
      events.perfectDodge = true;
    }
  }

  // 2. Player Air Ground Slam initiation & landing detonation
  if (!playerGrounded && input.slamJustPressed && !state.slamPending) {
    state.slamPending = true;
    state.activeMove = 'slam';
    state.moveDuration = 0.5;
    state.moveTimer = 0.5;
    playerVel.y = Math.min(playerVel.y, -34);
    events.swingWhoosh = true;
  }

  if (state.slamPending && playerGrounded) {
    state.slamPending = false;
    events.slamDetonated = true;
    state.activeMove = 'slam';
    state.moveDuration = 0.4;
    state.moveTimer = 0.4;

    const slamRadius = 8.5;
    let hitAny = false;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.alive) continue;
      const dx = e.x - playerPos.x;
      const dy = e.y - playerPos.y;
      const dz = e.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= slamRadius) {
        const inv = 1 / Math.max(0.4, Math.hypot(dx, dz));
        damageEnemy(e, 38, dx * inv * 12, 10.5, dz * inv * 12, events, true);
        hitAny = true;
      }
    }
    if (hitAny || justLandedImpact > 4) {
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.06);
    }
  }

  // 3. Player 4-Hit Melee Combo / Airborne Spin-Kick (J or tap Left-Click)
  if (input.meleeJustPressed && state.dodgeTimer <= 0 && !state.slamPending) {
    if (!playerGrounded) {
      state.activeMove = 'airkick';
      state.moveDuration = 0.4;
      state.moveTimer = 0.4;
      state.comboResetTimer = 1.15;
      events.swingWhoosh = true;

      const nearest = findNearestMeleeEnemy(playerPos, state.enemies, 6.2);
      let lungeX = input.hasMove ? input.moveDir.x : input.forwardDir.x;
      let lungeZ = input.hasMove ? input.moveDir.z : input.forwardDir.z;
      if (nearest) {
        const dx = nearest.x - playerPos.x;
        const dz = nearest.z - playerPos.z;
        const d = Math.hypot(dx, dz) || 1;
        lungeX = dx / d;
        lungeZ = dz / d;
        desiredTurnYaw = Math.atan2(-lungeX, -lungeZ);
      }
      playerVel.x = lungeX * 14.5;
      playerVel.z = lungeZ * 14.5;
      playerVel.y = Math.max(playerVel.y, 4.8);

      let airHitAny = false;
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        if (!e.alive) continue;
        const dx = e.x - playerPos.x;
        const dy = e.y - playerPos.y;
        const dz = e.z - playerPos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist <= 4.3) {
          const inv = 1 / Math.max(0.3, Math.hypot(dx, dz));
          damageEnemy(e, 30, dx * inv * 11, 8.5, dz * inv * 11, events, true);
          airHitAny = true;
        }
      }
      if (airHitAny) {
        playerVel.y = 9.2;
        state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
      }
    } else {
      const step = state.comboStep % 4;
      const moves: PlayerCombatMove[] = ['punch1', 'punch2', 'kick', 'uppercut'];
      const damages = [20, 22, 26, 34];
      const durations = [0.28, 0.3, 0.36, 0.42];

      state.activeMove = moves[step];
      state.moveDuration = durations[step];
      state.moveTimer = durations[step];
      state.comboStep = (step + 1) % 4;
      state.comboResetTimer = 1.15;
      events.swingWhoosh = true;

      const nearest = findNearestMeleeEnemy(playerPos, state.enemies, 5.6);
      let lungeX = input.forwardDir.x;
      let lungeZ = input.forwardDir.z;
      if (nearest) {
        const dx = nearest.x - playerPos.x;
        const dz = nearest.z - playerPos.z;
        const d = Math.hypot(dx, dz) || 1;
        lungeX = dx / d;
        lungeZ = dz / d;
        desiredTurnYaw = Math.atan2(-lungeX, -lungeZ);

        const stepDist = Math.max(0, Math.min(2.6, d - 1.35));
        playerPos.x += lungeX * stepDist;
        playerPos.z += lungeZ * stepDist;
      }

      playerVel.x = lungeX * 7.5;
      playerVel.z = lungeZ * 7.5;
      if (step === 3) {
        playerVel.y = 8.5; // Uppercut launch
      }

      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        if (!e.alive) continue;
        const dx = e.x - playerPos.x;
        const dy = e.y - playerPos.y;
        const dz = e.z - playerPos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist <= 3.6) {
          const inv = 1 / Math.max(0.3, Math.hypot(dx, dz));
          const knockHoriz = step === 2 ? 10 : step === 3 ? 6.5 : 4.2;
          const knockUp = step === 3 ? 11.5 : step === 2 ? 5.5 : 2.2;
          damageEnemy(
            e,
            damages[step],
            dx * inv * knockHoriz,
            knockUp,
            dz * inv * knockHoriz,
            events,
            step >= 2,
          );
          state.hitstopTimer = Math.max(state.hitstopTimer, step >= 2 ? 0.052 : 0.036);
        }
      }
    }
  }

  // 4. Player Web-Shooter Snare Bolt / Split Web-Scatter Burst (K or Shift+K)
  if (input.webShotJustPressed && state.webShotCooldown <= 0) {
    state.webShotCooldown = 0.28;
    state.activeMove = 'webshot';
    state.moveDuration = 0.28;
    state.moveTimer = 0.28;
    events.webBoltFired = true;

    const locked = findCombatTargetInCone(playerPos, input.aimDir, state.enemies, 38, 0.55);
    let vx = input.aimDir.x;
    let vy = input.aimDir.y;
    let vz = input.aimDir.z;
    if (locked) {
      vx = locked.x - playerPos.x;
      vy = locked.y + 1.15 - (playerPos.y + 1.3);
      vz = locked.z - playerPos.z;
      desiredTurnYaw = Math.atan2(-vx, -vz);
    }
    const vLen = Math.hypot(vx, vy, vz) || 1;
    const baseX = vx / vLen;
    const baseY = vy / vLen;
    const baseZ = vz / vLen;
    const speed = 42;
    const spreadAngles = input.multiBolt ? [0, -0.15, 0.15] : [0];
    for (let sIdx = 0; sIdx < spreadAngles.length; sIdx++) {
      const ang = spreadAngles[sIdx];
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dirX = baseX * ca - baseZ * sa;
      const dirZ = baseX * sa + baseZ * ca;
      state.projectiles.push({
        id: state.nextProjId++,
        fromPlayer: true,
        x: playerPos.x + dirX * 0.85,
        y: playerPos.y + 1.3,
        z: playerPos.z + dirZ * 0.85,
        vx: dirX * speed,
        vy: baseY * speed,
        vz: dirZ * speed,
        age: 0,
        maxAge: 1.0,
        active: true,
      });
    }
  }

  // 4b. Player Web-Cyclone 360° Tornado Spin (T)
  if (input.tornadoJustPressed && state.dodgeTimer <= 0 && !state.slamPending) {
    state.activeMove = 'tornado';
    state.moveDuration = 0.44;
    state.moveTimer = 0.44;
    events.swingWhoosh = true;

    const lungeX = input.hasMove ? input.moveDir.x : input.forwardDir.x;
    const lungeZ = input.hasMove ? input.moveDir.z : input.forwardDir.z;
    playerVel.x = lungeX * 9.5;
    playerVel.z = lungeZ * 9.5;
    if (playerGrounded) {
      playerVel.y = 6.2;
    }

    const cycloneRadius = 5.6;
    let hitCount = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.alive) continue;
      const dx = e.x - playerPos.x;
      const dy = e.y - playerPos.y;
      const dz = e.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= cycloneRadius) {
        const inv = 1 / Math.max(0.35, Math.hypot(dx, dz));
        e.stunTimer = Math.max(e.stunTimer, 1.25);
        damageEnemy(e, 28, dx * inv * 11, 7.5, dz * inv * 11, events, true);
        hitCount += 1;
      }
    }
    if (hitCount > 0) {
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
    }
  }

  if (events.enemiesDefeatedCount > 0) {
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + events.enemiesDefeatedCount * 12);
  }

  // 5. Step Projectiles (Player Web-Snare & Enemy Plasma Bolts)
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    if (p.age >= p.maxAge || p.y < 0.1) {
      state.projectiles.splice(i, 1);
      continue;
    }

    if (p.fromPlayer) {
      let consumed = false;
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (!e.alive) continue;
        const dSq =
          (p.x - e.x) * (p.x - e.x) +
          (p.y - (e.y + 1.05)) * (p.y - (e.y + 1.05)) +
          (p.z - e.z) * (p.z - e.z);
        if (dSq <= 1.35 * 1.35) {
          e.stunTimer = 2.6;
          damageEnemy(e, 10, p.vx * 0.08, 1.5, p.vz * 0.08, events, false);
          events.webSnared.push({ x: e.x, y: e.y + 1.0, z: e.z });
          consumed = true;
          break;
        }
      }
      if (consumed) {
        state.projectiles.splice(i, 1);
      }
    } else {
      const dSq =
        (p.x - playerPos.x) * (p.x - playerPos.x) +
        (p.y - (playerPos.y + 1.05)) * (p.y - (playerPos.y + 1.05)) +
        (p.z - playerPos.z) * (p.z - playerPos.z);
      if (dSq <= 0.95 * 0.95) {
        state.projectiles.splice(i, 1);
        if (state.invulnTimer <= 0) {
          applyDamageToPlayer(state, 15, p.vx, p.vz, playerVel, events, 0);
        } else if (state.dodgeTimer > 0) {
          events.perfectDodge = true;
        }
      }
    }
  }

  // 6. Step Enemies (3 distinct AI policies + boids separation + velocity-led aim + smooth dash)
  let activeTelegraphs = 0;
  for (let i = 0; i < state.enemies.length; i++) {
    if (state.enemies[i].alive && state.enemies[i].telegraphTimer > 0) {
      activeTelegraphs += 1;
    }
  }

  let dangerSense = false;
  let nearestThreatAngle = 0;
  let nearestThreatDist = Infinity;

  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);

    // KO topple physics
    if (!e.alive) {
      if (e.koTimer > 0) {
        e.koTimer = Math.max(0, e.koTimer - dt);
        e.vy -= 26 * dt;
        e.x += e.vx * dt;
        e.y = Math.max(e.homeY, e.y + e.vy * dt);
        e.z += e.vz * dt;
      }
      continue;
    }

    // Knockback / Juggle physics
    if (e.y > e.homeY + 0.02 || e.vy > 0.1) {
      e.vy -= 26 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.z += e.vz * dt;
      e.vx *= Math.exp(-3.5 * dt);
      e.vz *= Math.exp(-3.5 * dt);
      if (e.y <= e.homeY) {
        e.y = e.homeY;
        e.vy = 0;
      }
    }

    // Striker smooth forward lunge dash integration
    if (e.dashTimer > 0) {
      e.dashTimer = Math.max(0, e.dashTimer - dt);
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      e.vx *= Math.exp(-6 * dt);
      e.vz *= Math.exp(-6 * dt);
      e.stridePhase += Math.hypot(e.vx, e.vz) * dt * 2.2;
      const dAfter = Math.hypot(playerPos.x - e.x, playerPos.z - e.z);
      if (dAfter <= 2.35 && Math.abs(playerPos.y - e.y) < 2.2 && state.invulnTimer <= 0) {
        applyDamageToPlayer(state, 14, e.vx, e.vz, playerVel, events, 0);
        e.dashTimer = 0;
      }
      continue;
    }

    // Web-snare stun state
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.telegraphTimer = 0;
      continue;
    }

    e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    const toPlayerX = playerPos.x - e.x;
    const toPlayerZ = playerPos.z - e.z;
    const horizDist = Math.hypot(toPlayerX, toPlayerZ) || 0.001;
    const dirX = toPlayerX / horizDist;
    const dirZ = toPlayerZ / horizDist;
    const verticalGap = Math.abs(playerPos.y - e.y);

    e.aimDirX = dirX;
    e.aimDirZ = dirZ;
    const targetYaw = Math.atan2(dirX, dirZ);
    e.yaw += shortestAngleDiff(e.yaw, targetYaw) * (1 - Math.exp(-10 * dt));

    // Soft boids separation from nearby alive allies so bots never overlap
    let sepX = 0;
    let sepZ = 0;
    for (let j = 0; j < state.enemies.length; j++) {
      if (i === j || !state.enemies[j].alive) continue;
      const other = state.enemies[j];
      const dx = e.x - other.x;
      const dz = e.z - other.z;
      const dSq = dx * dx + dz * dz;
      const minSep = 2.1;
      if (dSq > 1e-4 && dSq < minSep * minSep) {
        const d = Math.sqrt(dSq);
        const push = (minSep - d) / minSep;
        sepX += (dx / d) * push * 2.4;
        sepZ += (dz / d) * push * 2.4;
      }
    }

    // Engage within 38m
    if (horizDist <= 38) {
      if (e.telegraphTimer > 0) {
        e.telegraphTimer += dt;
        dangerSense = true;
        if (horizDist < nearestThreatDist) {
          nearestThreatDist = horizDist;
          nearestThreatAngle = Math.atan2(e.x - playerPos.x, -(e.z - playerPos.z));
        }

        if (e.telegraphTimer >= e.telegraphDuration) {
          e.telegraphTimer = 0;
          e.attackCooldown = e.archetype === 'gunner' ? 2.4 : e.archetype === 'bruiser' ? 2.2 : 1.7;

          if (e.archetype === 'gunner') {
            // Velocity-led plasma bolt shot
            const leadSec = Math.min(0.45, horizDist / 22) * 0.55;
            const aimX = toPlayerX + playerVel.x * leadSec;
            const aimY = playerPos.y + 1.05 - (e.y + 1.25);
            const aimZ = toPlayerZ + playerVel.z * leadSec;
            const len = Math.hypot(aimX, aimY, aimZ) || 1;
            const bSpd = 22;
            state.projectiles.push({
              id: state.nextProjId++,
              fromPlayer: false,
              x: e.x + dirX * 0.85,
              y: e.y + 1.25,
              z: e.z + dirZ * 0.85,
              vx: (aimX / len) * bSpd,
              vy: (aimY / len) * bSpd,
              vz: (aimZ / len) * bSpd,
              age: 0,
              maxAge: 1.8,
              active: true,
            });
          } else if (e.archetype === 'striker') {
            // Smooth high-speed dash slash lunge
            e.dashTimer = 0.22;
            e.vx = dirX * 15.5;
            e.vz = dirZ * 15.5;
          } else {
            // Bruiser heavy radial ground slam
            if (horizDist <= 3.3 && verticalGap < 2.4 && state.invulnTimer <= 0) {
              applyDamageToPlayer(state, 22, dirX * 13, dirZ * 13, playerVel, events, 4.4);
            }
          }
        }
        continue;
      }

      if (e.y <= e.homeY + 0.05) {
        let moveX = 0;
        let moveZ = 0;
        let speed = 0;

        if (e.archetype === 'bruiser') {
          if (horizDist > 2.2) {
            moveX = dirX;
            moveZ = dirZ;
            speed = 4.2;
          }
          if (horizDist <= 2.9 && verticalGap < 2.5 && e.attackCooldown <= 0 && activeTelegraphs < 2) {
            e.telegraphTimer = 0.01;
            activeTelegraphs += 1;
          }
        } else if (e.archetype === 'striker') {
          const tanX = -dirZ * e.flankSign;
          const tanZ = dirX * e.flankSign;
          if (horizDist > 4.6) {
            moveX = dirX * 0.8 + tanX * 0.45;
            moveZ = dirZ * 0.8 + tanZ * 0.45;
            speed = 6.6;
          } else if (horizDist > 2.4) {
            moveX = tanX;
            moveZ = tanZ;
            speed = 5.6;
          }
          if (horizDist <= 4.3 && verticalGap < 2.5 && e.attackCooldown <= 0 && activeTelegraphs < 2) {
            e.telegraphTimer = 0.01;
            activeTelegraphs += 1;
          }
        } else {
          if (horizDist < 9.5) {
            moveX = -dirX * 0.85 - dirZ * 0.45 * e.flankSign;
            moveZ = -dirZ * 0.85 + dirX * 0.45 * e.flankSign;
            speed = 4.9;
          } else if (horizDist > 20) {
            moveX = dirX;
            moveZ = dirZ;
            speed = 4.5;
          } else {
            // Burst strafe between shots
            moveX = -dirZ * e.flankSign;
            moveZ = dirX * e.flankSign;
            speed = 2.6;
          }
          if (horizDist <= 24 && e.attackCooldown <= 0 && activeTelegraphs < 2) {
            e.telegraphTimer = 0.01;
            activeTelegraphs += 1;
          }
        }

        const combX = moveX + sepX;
        const combZ = moveZ + sepZ;
        const mLen = Math.hypot(combX, combZ);
        if (mLen > 0.01 && (speed > 0 || Math.hypot(sepX, sepZ) > 0.15)) {
          const effSpeed = speed > 0 ? speed : 2.2;
          const step = effSpeed * dt;
          e.x += (combX / mLen) * step;
          e.z += (combZ / mLen) * step;
          e.stridePhase += step * 2.35;
        }
      }
    } else if (e.y <= e.homeY + 0.05) {
      // Unengaged squad patrol loop around home anchor so guards walk & animate naturally
      const patrolRate = e.archetype === 'striker' ? 0.55 : 0.34;
      const patrolAngle = e.stridePhase * 0.35 + e.id * 1.3;
      const patrolRadius = e.archetype === 'gunner' ? 2.4 : 3.6;
      const targetX = e.homeX + Math.cos(patrolAngle) * patrolRadius;
      const targetZ = e.homeZ + Math.sin(patrolAngle) * patrolRadius;
      const pdx = targetX - e.x;
      const pdz = targetZ - e.z;
      const pDist = Math.hypot(pdx, pdz);
      const patrolStep = (1.9 + patrolRate) * dt;
      if (pDist > 0.05) {
        const moveAmt = Math.min(patrolStep, pDist);
        e.x += (pdx / pDist) * moveAmt + sepX * dt;
        e.z += (pdz / pDist) * moveAmt + sepZ * dt;
        const walkYaw = Math.atan2(pdx, pdz);
        e.yaw += shortestAngleDiff(e.yaw, walkYaw) * (1 - Math.exp(-6 * dt));
      }
      e.stridePhase += patrolStep * 2.15;
    }
  }

  // Incoming enemy projectiles trigger Spider-Sense
  for (let i = 0; i < state.projectiles.length; i++) {
    const p = state.projectiles[i];
    if (p.fromPlayer) continue;
    const dist = Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
    if (dist < 16) {
      dangerSense = true;
      if (dist < nearestThreatDist) {
        nearestThreatDist = dist;
        nearestThreatAngle = Math.atan2(p.x - playerPos.x, -(p.z - playerPos.z));
      }
    }
  }

  state.spiderSenseActive = dangerSense;
  state.spiderSenseAngleRad = nearestThreatAngle;

  return { events, desiredTurnYaw };
}

function applyDamageToPlayer(
  state: CombatState,
  damage: number,
  knockX: number,
  knockZ: number,
  playerVel: Vec3,
  events: CombatStepEvents,
  upLift = 0,
) {
  state.playerHp = Math.max(0, state.playerHp - damage);
  state.invulnTimer = 0.6;
  state.outOfCombatTimer = 0;
  state.activeMove = 'hurt';
  state.moveDuration = 0.24;
  state.moveTimer = 0.24;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.045);

  const kLen = Math.hypot(knockX, knockZ) || 1;
  playerVel.x = (knockX / kLen) * 7.5;
  if (upLift > 0) {
    playerVel.y = Math.max(playerVel.y, upLift);
  }
  playerVel.z = (knockZ / kLen) * 7.5;

  events.playerDamaged += damage;
  if (state.playerHp <= 0) {
    state.defeated = true;
    events.defeatedNow = true;
  }
}
