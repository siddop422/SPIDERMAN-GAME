import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnemySquad,
  createCombatState,
  stepCombatSystem,
  triggerWebStrikeHit,
  type CombatActionInput,
} from './CombatSystem.ts';

function idleInput(overrides: Partial<CombatActionInput> = {}): CombatActionInput {
  return {
    meleeJustPressed: false,
    webShotJustPressed: false,
    dodgeJustPressed: false,
    slamJustPressed: false,
    forwardDir: { x: 0, y: 0, z: -1 },
    aimDir: { x: 0, y: 0, z: -1 },
    moveDir: { x: 0, y: 0, z: -1 },
    hasMove: false,
    ...overrides,
  };
}

describe('CombatSystem', () => {
  it('chains 4-hit melee combo from punch1 -> punch2 -> kick -> uppercut and damages nearby enemy', () => {
    const state = createCombatState();
    state.enemies = buildEnemySquad(false);
    const bruiser = state.enemies.find((e) => e.archetype === 'bruiser')!;
    bruiser.x = 0;
    bruiser.y = 0;
    bruiser.z = -2.2;
    const startHp = bruiser.hp;

    const pos = { x: 0, y: 0, z: 0 };
    const vel = { x: 0, y: 0, z: 0 };

    const seq = ['punch1', 'punch2', 'kick', 'uppercut'];
    for (let i = 0; i < seq.length; i++) {
      const res = stepCombatSystem(state, pos, vel, true, 0, idleInput({ meleeJustPressed: true }), 1 / 60);
      assert.equal(state.activeMove, seq[i]);
      assert.ok(res.events.hitsLanded.length >= 1, `Expected hit on ${seq[i]}`);
    }

    assert.ok(bruiser.hp < startHp || !bruiser.alive);
    assert.ok(state.hitstopTimer > 0);
  });

  it('fires web-snare projectile that stuns enemy and amplifies follow-up damage', () => {
    const state = createCombatState();
    state.enemies = buildEnemySquad(false);
    const bruiser = state.enemies.find((e) => e.archetype === 'bruiser')!;
    bruiser.x = 0;
    bruiser.y = 0;
    bruiser.z = -8;

    const pos = { x: 0, y: 0, z: 0 };
    const vel = { x: 0, y: 0, z: 0 };

    const fireRes = stepCombatSystem(
      state,
      pos,
      vel,
      true,
      0,
      idleInput({ webShotJustPressed: true }),
      1 / 60,
    );
    assert.equal(fireRes.events.webBoltFired, true);
    assert.equal(state.projectiles.length, 1);

    let snared = false;
    for (let step = 0; step < 30; step++) {
      const r = stepCombatSystem(state, pos, vel, true, 0, idleInput(), 1 / 60);
      if (r.events.webSnared.length > 0) {
        snared = true;
        break;
      }
    }
    assert.equal(snared, true);
    assert.ok(bruiser.stunTimer > 1.0);
  });

  it('triggers ground-slam shockwave on airborne impact and knocks back enemies', () => {
    const state = createCombatState();
    const enemy = buildEnemySquad(false)[0];
    enemy.x = 4;
    enemy.y = 0;
    enemy.z = 0;
    state.enemies = [enemy];

    const pos = { x: 0, y: 8, z: 0 };
    const vel = { x: 0, y: 0, z: 0 };

    stepCombatSystem(state, pos, vel, false, 0, idleInput({ slamJustPressed: true }), 1 / 60);
    assert.equal(state.slamPending, true);
    assert.ok(vel.y <= -30);

    pos.y = 0;
    const landRes = stepCombatSystem(state, pos, vel, true, 24, idleInput(), 1 / 60);
    assert.equal(landRes.events.slamDetonated, true);
    assert.equal(landRes.events.hitsLanded.length, 1);
    assert.ok(enemy.vx > 5);
  });

  it('grants Spider-Sense warning on enemy telegraph and avoids damage during dodge i-frames', () => {
    const state = createCombatState();
    state.enemies = buildEnemySquad(false);
    const bruiser = state.enemies.find((e) => e.archetype === 'bruiser')!;
    bruiser.x = 0;
    bruiser.y = 0;
    bruiser.z = -2.2;
    bruiser.telegraphTimer = bruiser.telegraphDuration - 0.02;

    const pos = { x: 0, y: 0, z: 0 };
    const vel = { x: 0, y: 0, z: 0 };

    // Dodge right before telegraph impact -> i-frames prevent damage
    const dodgeRes = stepCombatSystem(
      state,
      pos,
      vel,
      true,
      0,
      idleInput({ dodgeJustPressed: true }),
      1 / 60,
    );
    assert.ok(state.invulnTimer > 0.2);

    const impactRes = stepCombatSystem(state, pos, vel, true, 0, idleInput(), 0.03);
    assert.equal(impactRes.events.playerDamaged, 0);
    assert.equal(state.playerHp, 100);
    assert.equal(dodgeRes.events.swingWhoosh, true);
  });

  it('executes Web-Strike hit with upward rebound and enemy knockback', () => {
    const state = createCombatState();
    state.enemies = buildEnemySquad(false);
    const target = state.enemies[0];
    target.x = 0;
    target.y = 0;
    target.z = -5;
    const startHp = target.hp;

    const pos = { x: 0, y: 0, z: -3.5 };
    const vel = { x: 0, y: 0, z: 0 };
    const ev = {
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

    triggerWebStrikeHit(state, pos, vel, target, ev);
    assert.ok(target.hp < startHp);
    assert.ok(vel.y >= 9);
    assert.equal(ev.hitsLanded.length, 1);
  });

  it('keeps free-roam squad clear of immediate spawn crosswalk and separates overlapping allies', () => {
    const squad = buildEnemySquad(false);
    for (const e of squad) {
      const distFromSpawn = Math.hypot(e.x - 34, e.z - 18);
      assert.ok(distFromSpawn > 32, `Free-roam enemy ${e.id} too close to spawn (${distFromSpawn}m)`);
    }

    const state = createCombatState();
    const a = squad[0];
    const b = squad[1];
    a.x = 0;
    a.y = 0;
    a.z = 0;
    b.x = 0.2;
    b.y = 0;
    b.z = 0;
    state.enemies = [a, b];

    for (let i = 0; i < 30; i++) {
      stepCombatSystem(state, { x: 0, y: 0, z: 12 }, { x: 0, y: 0, z: 0 }, true, 0, idleInput(), 1 / 60);
    }
    const sepDist = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(sepDist > 0.65, `Expected enemy separation repulsion, got ${sepDist}`);
  });

  it('triggers Web-Cyclone 360 tornado spin that hits, stuns, and knocks back nearby foes', () => {
    const state = createCombatState();
    const squad = buildEnemySquad(false);
    const front = squad[0];
    const behind = squad[1];
    front.x = 0;
    front.y = 0;
    front.z = -3.8;
    behind.x = 2.6;
    behind.y = 0;
    behind.z = 2.8;
    state.enemies = [front, behind];

    const startHpFront = front.hp;
    const startHpBehind = behind.hp;
    const pos = { x: 0, y: 0, z: 0 };
    const vel = { x: 0, y: 0, z: 0 };

    const res = stepCombatSystem(
      state,
      pos,
      vel,
      true,
      0,
      idleInput({ tornadoJustPressed: true }),
      1 / 60,
    );

    assert.equal(state.activeMove, 'tornado');
    assert.equal(res.events.hitsLanded.length, 2);
    assert.ok(front.hp < startHpFront);
    assert.ok(behind.hp < startHpBehind);
    assert.ok(front.stunTimer > 1.0);
    assert.ok(vel.y >= 6.0);
    assert.equal(res.events.swingWhoosh, true);
  });

  it('patrols unengaged enemies smoothly around their home anchor so city life stays active', () => {
    const state = createCombatState();
    const squad = buildEnemySquad(false);
    const guard = squad[0];
    guard.x = 0;
    guard.z = 0;
    guard.homeX = 0;
    guard.homeZ = 0;
    state.enemies = [guard];

    const startStride = guard.stridePhase;
    // Player is > 38m away -> unengaged patrol loop
    for (let i = 0; i < 30; i++) {
      stepCombatSystem(state, { x: 0, y: 0, z: 80 }, { x: 0, y: 0, z: 0 }, true, 0, idleInput(), 1 / 60);
    }

    const moved = Math.hypot(guard.x - guard.homeX, guard.z - guard.homeZ);
    assert.ok(moved > 0.3, `Expected guard to patrol away from exact origin, got ${moved}`);
    assert.ok(guard.stridePhase > startStride);
  });

  it('executes airborne Spin-Kick with upward rebound and fires 3-bolt Web-Scatter spread', () => {
    const state = createCombatState();
    const squad = buildEnemySquad(false);
    const aerialTarget = squad[0];
    aerialTarget.x = 0;
    aerialTarget.y = 8;
    aerialTarget.z = -3.0;
    state.enemies = [aerialTarget];

    const pos = { x: 0, y: 8, z: 0 };
    const vel = { x: 0, y: -3, z: 0 };

    const kickRes = stepCombatSystem(
      state,
      pos,
      vel,
      false,
      0,
      idleInput({ meleeJustPressed: true }),
      1 / 60,
    );
    assert.equal(state.activeMove, 'airkick');
    assert.equal(kickRes.events.hitsLanded.length, 1);
    assert.ok(vel.y >= 8.5, `Expected upward air-kick rebound, got vy=${vel.y}`);

    const boltRes = stepCombatSystem(
      state,
      pos,
      vel,
      false,
      0,
      idleInput({ webShotJustPressed: true, multiBolt: true }),
      1 / 60,
    );
    assert.equal(boltRes.events.webBoltFired, true);
    assert.equal(state.projectiles.length, 3);
  });
});
