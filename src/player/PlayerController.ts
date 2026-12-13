import * as THREE from 'three';
import type { CityTextureSet } from '../city/ProceduralTextures';
import { applyShockwaveToProps, type DynamicProp } from '../city/DynamicProps';
import { resolvePlayerVehicleCollisions, type VehicleAgent } from '../city/TrafficSystem';
import type { ParticlePool } from '../engine/ParticlePool';
import {
  createComboState,
  registerTraversalTrick,
  stepComboState,
  type ComboState,
} from '../physics/ComboTracker';
import {
  createBody,
  detectWallContact,
  resolveHorizontalCollisions,
  resolveVerticalCollisions,
  stepKinematicBody,
  type AabbCollider,
  type KinematicBody,
} from '../physics/PhysicsWorld';
import type { SpatialHashGrid } from '../physics/SpatialGrid';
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
  type WallTraversalState,
  type WebAnchorCandidate,
  type WebSwingState,
  type WebZipState,
} from '../physics/WebSwinging';
import {
  findNearestDroneStrikeTarget,
  type PatrolDrone,
} from '../game/CityEvents';
import {
  createCombatState,
  findCombatTargetInCone,
  findNearestMeleeEnemy,
  stepCombatSystem,
  triggerWebStrikeHit,
  type CombatEnemy,
  type CombatState,
  type CombatStepEvents,
} from '../game/CombatSystem';
import { SUIT_CATALOG, type SuitId } from '../game/Progression';
import type { InputSnapshot } from './InputManager';
import { SpiderRig, type HeroAnimState } from './SpiderRig';
import { WebLineRenderer } from './WebLineRenderer';

const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _wristPos = new THREE.Vector3();
const _wristPos2 = new THREE.Vector3();
const _anchorVec = new THREE.Vector3();
const _projVec = new THREE.Vector3();

export interface ReticleTarget {
  visible: boolean;
  locked: boolean;
  isLedge: boolean;
  isDrone: boolean;
  isEnemy: boolean;
  xPct: number;
  yPct: number;
}

export interface PlayerAudioEvents {
  thwip: boolean;
  zip: boolean;
  release: boolean;
  jump: boolean;
  footstep: boolean;
  wallstep: boolean;
  landImpact: number;
  meleeWhoosh: boolean;
  combatHit: { heavy: boolean; ko: boolean } | null;
  groundSlam: boolean;
  spiderSenseWarn: boolean;
  playerHurt: boolean;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 15, 28, 0.58)');
  grad.addColorStop(0.6, 'rgba(10, 15, 28, 0.24)');
  grad.addColorStop(1, 'rgba(10, 15, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PlayerController {
  public readonly meshGroup = new THREE.Group();
  public readonly body: KinematicBody;
  public readonly swing: WebSwingState;
  public readonly zip: WebZipState;
  public readonly wall: WallTraversalState;
  public readonly combo: ComboState;
  public readonly combat: CombatState;
  public yaw = 0;
  public turnRate = 0;
  public speedKmh = 0;
  public lastCarveInput = 0;
  public animState: HeroAnimState = 'idle';
  public bestSwingCandidate: WebAnchorCandidate | null = null;
  public bestZipCandidate: WebAnchorCandidate | null = null;
  public bestDroneTarget: PatrolDrone | null = null;
  public bestEnemyTarget: CombatEnemy | null = null;
  public fallImpact = 0;
  public fallIntensity = 0;
  public speedIntensity = 0;

  public readonly audioEvents: PlayerAudioEvents = {
    thwip: false,
    zip: false,
    release: false,
    jump: false,
    footstep: false,
    wallstep: false,
    landImpact: 0,
    meleeWhoosh: false,
    combatHit: null,
    groundSlam: false,
    spiderSenseWarn: false,
    playerHurt: false,
  };

  private rig: SpiderRig;
  private webRendererPrimary: WebLineRenderer;
  private webRendererSecondary: WebLineRenderer;
  private contactShadow: THREE.Mesh;
  private particlePool: ParticlePool | null;
  private nearbyScratch: AabbCollider[] = [];
  private anchorScratch: AabbCollider[] = [];
  private zipScratch: AabbCollider[] = [];
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private stridePhase = 0;
  private lastStepIndex = 0;
  private flipTimer = 0;
  private flipDuration = 0.56;
  private trickVariant = 0;
  private swingVariant = 0;
  private breathTime = 0;
  private squashY = 1;
  private wasGrounded = true;
  private wasOnWall = false;
  private wasSpiderSense = false;
  private hasJumpedOrSwung = false;
  private landingTimer = 0;
  private windEmitAccum = 0;
  private webConsumedThisHold = false;
  private pendingWebStrikeEnemy: CombatEnemy | null = null;
  public airDashCharges = 2;
  private airDashAnimTimer = 0;
  private airDashGuardTimer = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    scene: THREE.Scene,
    textures: CityTextureSet,
    particlePool: ParticlePool | null = null,
  ) {
    this.particlePool = particlePool;
    // Spawn on grand open North-South avenue canyon (x = 34) facing -Z
    this.body = createBody(34, 0, 18);
    this.swing = createWebSwingState();
    this.zip = createWebZipState();
    this.wall = createWallTraversalState();
    this.combo = createComboState();
    this.combat = createCombatState();
    this.meshGroup.position.set(this.body.position.x, this.body.position.y, this.body.position.z);

    this.rig = new SpiderRig(textures);
    this.meshGroup.add(this.rig.root);

    this.webRendererPrimary = new WebLineRenderer(scene);
    this.webRendererSecondary = new WebLineRenderer(scene);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(0.7, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.02;
    this.meshGroup.add(this.contactShadow);
    this.disposables.push(shadowTex, shadowGeo, shadowMat);

    scene.add(this.meshGroup);
  }

  public applySuitTheme(suitId: SuitId) {
    this.rig.applySuitTheme(suitId);
    const suit = SUIT_CATALOG.find((s) => s.id === suitId) ?? SUIT_CATALOG[0];
    this.webRendererPrimary.setColor(suit.webHex);
    this.webRendererSecondary.setColor(suit.webHex);
  }

  public applyBoostImpulse(forwardMag: number, upMag: number) {
    const yawRad = this.yaw;
    const fx = -Math.sin(yawRad);
    const fz = -Math.cos(yawRad);
    this.body.velocity.x += fx * forwardMag;
    this.body.velocity.z += fz * forwardMag;
    this.body.velocity.y = Math.max(this.body.velocity.y + upMag * 0.55, upMag);
    this.body.grounded = false;
  }

  public clearAudioEvents() {
    this.audioEvents.thwip = false;
    this.audioEvents.zip = false;
    this.audioEvents.release = false;
    this.audioEvents.jump = false;
    this.audioEvents.footstep = false;
    this.audioEvents.wallstep = false;
    this.audioEvents.landImpact = 0;
    this.audioEvents.meleeWhoosh = false;
    this.audioEvents.combatHit = null;
    this.audioEvents.groundSlam = false;
    this.audioEvents.spiderSenseWarn = false;
    this.audioEvents.playerHurt = false;
  }

  public reset(preserveEnemies = false) {
    this.body.position = { x: 34, y: 0, z: 18 };
    this.body.prevPosition = { ...this.body.position };
    this.body.velocity = { x: 0, y: 0, z: 0 };
    this.body.grounded = true;
    this.body.onLedgeEdge = false;
    this.swing.active = false;
    this.zip.active = false;
    this.wall.active = false;
    this.wall.vaultCooldown = 0;
    this.combo.comboCount = 0;
    this.combo.airtimeSec = 0;
    this.combo.chainWindowTimer = 0;
    this.combo.lastActionLabel = '';
    const prevEnemies = preserveEnemies ? this.combat.enemies : [];
    const freshCombat = createCombatState();
    Object.assign(this.combat, freshCombat);
    this.combat.enemies = prevEnemies;
    this.pendingWebStrikeEnemy = null;
    this.yaw = 0;
    this.turnRate = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.stridePhase = 0;
    this.lastStepIndex = 0;
    this.flipTimer = 0;
    this.trickVariant = 0;
    this.swingVariant = 0;
    this.fallImpact = 0;
    this.fallIntensity = 0;
    this.speedIntensity = 0;
    this.squashY = 1;
    this.wasGrounded = true;
    this.wasOnWall = false;
    this.wasSpiderSense = false;
    this.hasJumpedOrSwung = false;
    this.landingTimer = 0;
    this.webConsumedThisHold = false;
    this.airDashCharges = 2;
    this.airDashAnimTimer = 0;
    this.airDashGuardTimer = 0;
    this.animState = 'idle';
    this.clearAudioEvents();
    this.syncVisual(1, 1 / 60);
  }

  private smoothTurnToYaw(targetYaw: number, lambda: number, dt: number) {
    let diff = targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const step = diff * (1 - Math.exp(-lambda * dt));
    this.yaw += step;
    this.turnRate = dt > 1e-4 ? step / dt : 0;
  }

  public fixedStep(
    dt: number,
    input: InputSnapshot,
    cameraYaw: number,
    cameraPitch: number,
    colliderGrid: SpatialHashGrid<AabbCollider>,
    vehicles: readonly VehicleAgent[] = [],
    dynamicProps: DynamicProp[] = [],
    drones: PatrolDrone[] = [],
  ): CombatStepEvents {
    this.breathTime += dt;
    this.fallImpact = 0;
    this.lastCarveInput = input.moveRight;
    this.turnRate *= Math.exp(-10 * dt);
    if (this.landingTimer > 0) {
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    }
    if (this.flipTimer > 0) {
      this.flipTimer = Math.max(0, this.flipTimer - dt);
    }
    if (this.airDashAnimTimer > 0) {
      this.airDashAnimTimer = Math.max(0, this.airDashAnimTimer - dt);
    }
    if (this.airDashGuardTimer > 0) {
      this.airDashGuardTimer = Math.max(0, this.airDashGuardTimer - dt);
    }
    if (this.wall.vaultCooldown > 0) {
      this.wall.vaultCooldown = Math.max(0, this.wall.vaultCooldown - dt);
    }

    _forwardVec.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    _rightVec.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    _camForward.set(
      -Math.sin(cameraYaw) * Math.cos(cameraPitch),
      Math.sin(cameraPitch) * 0.55 + 0.35,
      -Math.cos(cameraYaw) * Math.cos(cameraPitch),
    );

    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_forwardVec, input.moveForward)
      .addScaledVector(_rightVec, input.moveRight);

    const hasMove = _moveDir.lengthSq() > 1e-4;
    if (hasMove) _moveDir.normalize();

    const nearbyColliders = colliderGrid.queryRadiusInto(
      this.body.position.x,
      this.body.position.z,
      18,
      this.nearbyScratch,
    );

    const aimDir = {
      x: -Math.sin(cameraYaw) * Math.cos(cameraPitch),
      y: Math.sin(cameraPitch) + 0.08,
      z: -Math.cos(cameraYaw) * Math.cos(cameraPitch),
    };

    const swingAnchorBias = {
      x: _forwardVec.x * 0.6 + (hasMove ? _moveDir.x * 0.95 : 0),
      y: 0,
      z: _forwardVec.z * 0.6 + (hasMove ? _moveDir.z * 0.95 : 0),
    };

    this.bestSwingCandidate = findBestWebAnchor(
      this.body.position,
      { x: _camForward.x, y: _camForward.y, z: _camForward.z },
      colliderGrid,
      this.anchorScratch,
      11,
      68,
      swingAnchorBias,
    );

    this.bestZipCandidate = findBestWebZipTarget(
      this.body.position,
      {
        x: aimDir.x,
        y: aimDir.y + 0.07,
        z: aimDir.z,
      },
      colliderGrid,
      this.zipScratch,
    );

    this.bestDroneTarget = findNearestDroneStrikeTarget(
      this.body.position,
      aimDir,
      drones,
      46,
    );

    this.bestEnemyTarget = findCombatTargetInCone(
      this.body.position,
      aimDir,
      this.combat.enemies,
      36,
      0.42,
    );

    const preStepVy = this.body.velocity.y;
    const nearbyMelee = findNearestMeleeEnemy(this.body.position, this.combat.enemies, 6.2);

    // Context-smart Left-Click: if grounded & melee enemy nearby (and not looking steeply up), punch!
    const leftClickIsCombatPunch =
      input.leftMouseJustPressed &&
      this.body.grounded &&
      nearbyMelee !== null &&
      cameraPitch < 0.32;

    const meleeTriggered = input.meleeJustPressed || leftClickIsCombatPunch;
    const webJustPressed = leftClickIsCombatPunch ? false : input.webJustPressed;

    // Context-smart Shift Dodge: dodge roll on combat threat, standing tap, lateral/back tap, or Alt/B
    const nearCombatThreat =
      this.combat.spiderSenseActive ||
      findNearestMeleeEnemy(this.body.position, this.combat.enemies, 18) !== null;
    const dodgeTriggered =
      input.dodgeForcedPressed ||
      (input.dodgeJustPressed &&
        (nearCombatThreat || (this.body.grounded && (!hasMove || input.moveForward <= 0))));

    // 1. Web-Zip / Drone Strike / Enemy Web-Strike (F or quick Right-Click)
    const zipTarget = this.bestEnemyTarget
      ? {
          x: this.bestEnemyTarget.x,
          y: this.bestEnemyTarget.y + 0.95,
          z: this.bestEnemyTarget.z,
          buildingId: `enemy-${this.bestEnemyTarget.id}`,
          isDrone: false,
          enemy: this.bestEnemyTarget,
        }
      : this.bestDroneTarget
        ? {
            x: this.bestDroneTarget.x,
            y: this.bestDroneTarget.y,
            z: this.bestDroneTarget.z,
            buildingId: `drone-${this.bestDroneTarget.id}`,
            isDrone: true,
            enemy: null,
          }
        : this.bestZipCandidate
          ? {
              x: this.bestZipCandidate.x,
              y: this.bestZipCandidate.y,
              z: this.bestZipCandidate.z,
              buildingId: this.bestZipCandidate.buildingId,
              isDrone: false,
              enemy: null,
            }
          : null;

    const fallbackForwardZip =
      !zipTarget && this.bestSwingCandidate
        ? {
            x: this.bestSwingCandidate.x,
            y: Math.min(this.bestSwingCandidate.y, this.body.position.y + 18),
            z: this.bestSwingCandidate.z,
            buildingId: this.bestSwingCandidate.buildingId,
            isDrone: false,
            enemy: null,
          }
        : null;
    const activeZipTarget = zipTarget ?? fallbackForwardZip;

    if (input.zipJustPressed && !this.zip.active && activeZipTarget) {
      this.swing.active = false;
      this.wall.active = false;
      this.combat.slamPending = false;
      this.zip.active = true;
      this.zip.target.x = activeZipTarget.x;
      this.zip.target.y = activeZipTarget.y;
      this.zip.target.z = activeZipTarget.z;
      this.zip.buildingId = activeZipTarget.buildingId;
      this.zip.age = 0;
      this.zip.handSide = 'right';
      this.pendingWebStrikeEnemy = activeZipTarget.enemy;
      this.hasJumpedOrSwung = true;
      this.flipTimer = 0;
      this.audioEvents.zip = true;
      registerTraversalTrick(
        this.combo,
        activeZipTarget.enemy ? 'Web-Strike' : activeZipTarget.isDrone ? 'Drone Strike' : 'Web-Zip',
      );
      this.particlePool?.emitWebBurst(
        this.zip.target.x,
        this.zip.target.y,
        this.zip.target.z,
      );
    }

    // 2. Point-Launch out of Web-Zip with Space
    if (this.zip.active && input.jumpJustPressed) {
      this.zip.active = false;
      this.pendingWebStrikeEnemy = null;
      triggerPointLaunch(this.body, { x: _forwardVec.x, y: 0, z: _forwardVec.z });
      this.trickVariant = (this.trickVariant + 1) % 4;
      this.flipTimer = this.flipDuration;
      this.squashY = 1.24;
      this.audioEvents.release = true;
      registerTraversalTrick(this.combo, 'Point-Launch');
      this.particlePool?.emitWebBurst(
        this.body.position.x,
        this.body.position.y + 1.1,
        this.body.position.z,
      );
    }

    if (!input.webHeld) {
      this.webConsumedThisHold = false;
    }

    // 3. Web-Swing shoot (E or Left-Click)
    const swingRequested =
      !leftClickIsCombatPunch &&
      (webJustPressed || (input.webHeld && !this.webConsumedThisHold));
    let startedSwingThisStep = false;
    if (
      swingRequested &&
      !this.swing.active &&
      !this.zip.active &&
      this.bestSwingCandidate
    ) {
      this.webConsumedThisHold = true;
      startedSwingThisStep = true;
      this.wall.active = false;
      this.combat.slamPending = false;
      this.swing.active = true;
      this.swing.anchor = {
        x: this.bestSwingCandidate.x,
        y: this.bestSwingCandidate.y,
        z: this.bestSwingCandidate.z,
      };
      const dist = Math.hypot(
        this.body.position.x - this.swing.anchor.x,
        this.body.position.y + 1.3 - this.swing.anchor.y,
        this.body.position.z - this.swing.anchor.z,
      );
      this.swing.ropeLength = Math.max(11, Math.min(dist * 0.94, 48));
      this.swing.castAge = 0;

      const sideDot =
        (this.swing.anchor.x - this.body.position.x) * _rightVec.x +
        (this.swing.anchor.z - this.body.position.z) * _rightVec.z;
      this.swing.handSide = sideDot >= 0 ? 'right' : 'left';

      const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
      if (horizSpeed < 16) {
        this.body.velocity.x += _forwardVec.x * (this.body.grounded ? 10.5 : 7.0);
        this.body.velocity.z += _forwardVec.z * (this.body.grounded ? 10.5 : 7.0);
      }
      if (!this.body.grounded && this.body.velocity.y < -6) {
        const diveTransfer = Math.min(12, Math.abs(this.body.velocity.y) * 0.42);
        this.body.velocity.x += _forwardVec.x * diveTransfer;
        this.body.velocity.z += _forwardVec.z * diveTransfer;
      }
      if (this.body.grounded) {
        // Strong upward leap off street level so ground swings clear vehicles & crosswalks cleanly
        this.body.velocity.y = Math.max(this.body.velocity.y, 11.8);
        this.body.position.y += 0.12;
        this.body.grounded = false;
      }
      this.hasJumpedOrSwung = true;
      this.flipTimer = 0;
      this.swingVariant = (this.swingVariant + 1) % 2;
      this.audioEvents.thwip = true;
      registerTraversalTrick(this.combo, 'Web-Swing');
      this.particlePool?.emitWebBurst(
        this.swing.anchor.x,
        this.swing.anchor.y,
        this.swing.anchor.z,
      );
    }

    // 4. Web-Swing release
    if (
      this.swing.active &&
      !startedSwingThisStep &&
      (input.webJustReleased || (!input.webHeld && !leftClickIsCombatPunch) || input.jumpJustPressed)
    ) {
      const validLaunch =
        this.swing.castAge > 0.14 || this.body.position.y > 2.2 || input.jumpJustPressed;
      if (validLaunch) {
        const exitDir = hasMove
          ? { x: _moveDir.x * 0.72 + _forwardVec.x * 0.28, y: 0, z: _moveDir.z * 0.72 + _forwardVec.z * 0.28 }
          : { x: _forwardVec.x, y: 0, z: _forwardVec.z };
        releaseWebSwing(this.body, this.swing, exitDir);
        this.trickVariant = (this.trickVariant + 1) % 4;
        this.flipTimer = this.flipDuration;
        this.airDashCharges = 2;
        this.airDashGuardTimer = 0.03;
        this.audioEvents.release = true;
        registerTraversalTrick(this.combo, 'Swing Launch');
      } else {
        this.swing.active = false;
        this.body.velocity.y = Math.min(this.body.velocity.y, 4.5);
      }
    }

    // 5. Acrobatic Trick Flip (Q — air trick or grounded vault flip)
    if (
      input.trickJustPressed &&
      !this.swing.active &&
      !this.zip.active &&
      !this.wall.active &&
      this.flipTimer <= 0.05
    ) {
      if (this.body.grounded) {
        this.body.velocity.y = 11.6;
        this.body.velocity.x += _forwardVec.x * 5.5;
        this.body.velocity.z += _forwardVec.z * 5.5;
        this.body.grounded = false;
        this.hasJumpedOrSwung = true;
        this.squashY = 1.18;
      }
      this.trickVariant = (this.trickVariant + 1) % 4;
      this.flipTimer = this.flipDuration;
      registerTraversalTrick(this.combo, 'Air Trick');
      this.audioEvents.release = true;
    }

    // 5b. Street-Level Spring-Hop Ground Slam (G while grounded)
    if (
      this.body.grounded &&
      input.slamJustPressed &&
      !this.combat.slamPending &&
      !this.swing.active &&
      !this.zip.active &&
      !this.wall.active &&
      this.combat.dodgeTimer <= 0
    ) {
      this.body.position.y += 0.16;
      this.body.velocity.y = 10.6;
      this.body.velocity.x += _forwardVec.x * 4.5;
      this.body.velocity.z += _forwardVec.z * 4.5;
      this.body.grounded = false;
      this.hasJumpedOrSwung = true;
      this.combat.slamPending = true;
      this.combat.activeMove = 'slam';
      this.combat.moveDuration = 0.5;
      this.combat.moveTimer = 0.5;
      this.audioEvents.jump = true;
    }

    let webStrikeEvents: CombatStepEvents | null = null;

    // 6. Integrate active traversal state
    if (this.zip.active) {
      if (this.pendingWebStrikeEnemy && this.pendingWebStrikeEnemy.alive) {
        this.zip.target.x = this.pendingWebStrikeEnemy.x;
        this.zip.target.y = this.pendingWebStrikeEnemy.y + 0.95;
        this.zip.target.z = this.pendingWebStrikeEnemy.z;
      }
      const arrived = stepWebZip(this.body, this.zip, dt, 50);
      const dx = this.zip.target.x - this.body.position.x;
      const dz = this.zip.target.z - this.body.position.z;
      if (Math.hypot(dx, dz) > 0.2) {
        this.smoothTurnToYaw(Math.atan2(-dx, -dz), 18, dt);
      }
      if (arrived) {
        if (this.pendingWebStrikeEnemy && this.pendingWebStrikeEnemy.alive) {
          webStrikeEvents = {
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
          triggerWebStrikeHit(
            this.combat,
            this.body.position,
            this.body.velocity,
            this.pendingWebStrikeEnemy,
            webStrikeEvents,
          );
          this.body.grounded = false;
          this.squashY = 1.18;
          this.audioEvents.combatHit = { heavy: true, ko: webStrikeEvents.enemiesDefeatedCount > 0 };
          this.particlePool?.emitHitSparks(
            this.pendingWebStrikeEnemy.x,
            this.pendingWebStrikeEnemy.y + 1.1,
            this.pendingWebStrikeEnemy.z,
            0xf97316,
            14,
          );
          this.pendingWebStrikeEnemy = null;
        } else {
          this.squashY = 0.76;
          this.landingTimer = 0.24;
          this.audioEvents.landImpact = Math.max(this.audioEvents.landImpact, 6);
          this.particlePool?.emitLandingDust(
            this.body.position.x,
            this.body.position.y,
            this.body.position.z,
            1.0,
          );
        }
      }
    } else if (this.swing.active) {
      this.body.prevPosition.x = this.body.position.x;
      this.body.prevPosition.y = this.body.position.y;
      this.body.prevPosition.z = this.body.position.z;

      stepPendulumSwing(
        this.body,
        this.swing,
        hasMove
          ? { x: _moveDir.x, y: 0, z: _moveDir.z }
          : { x: _forwardVec.x, y: 0, z: _forwardVec.z },
        dt,
        -30,
        input.sprintHeld,
      );
      if (this.swing.active) {
        resolveHorizontalCollisions(this.body, nearbyColliders);
        resolveVerticalCollisions(this.body, nearbyColliders);
        resolvePlayerVehicleCollisions(this.body, vehicles);
      }

      const vh = Math.hypot(this.body.velocity.x, this.body.velocity.z);
      if (vh > 0.8) {
        this.smoothTurnToYaw(Math.atan2(-this.body.velocity.x, -this.body.velocity.z), 12, dt);
      }
    } else if (this.wall.active) {
      if (input.jumpJustPressed) {
        triggerWallJump(this.body, this.wall, {
          x: _forwardVec.x,
          y: 0,
          z: _forwardVec.z,
        });
        this.trickVariant = (this.trickVariant + 1) % 4;
        this.flipTimer = this.flipDuration;
        this.squashY = 1.2;
        this.hasJumpedOrSwung = true;
        this.audioEvents.jump = true;
        registerTraversalTrick(this.combo, 'Wall-Jump');
        this.particlePool?.emitWebBurst(
          this.body.position.x,
          this.body.position.y + 0.9,
          this.body.position.z,
        );
      } else {
        const wallStatus = stepWallTraversal(
          this.body,
          this.wall,
          input.moveForward,
          input.moveRight,
          {
            x: _forwardVec.x,
            y: Math.sin(cameraPitch),
            z: _forwardVec.z,
          },
          { x: _rightVec.x, y: 0, z: _rightVec.z },
          input.sprintHeld,
          dt,
        );
        if (wallStatus === 'vault') {
          this.flipTimer = this.flipDuration * 0.72;
          this.squashY = 1.16;
          this.audioEvents.jump = true;
          registerTraversalTrick(this.combo, 'Rooftop Vault');
        } else if (wallStatus === 'active') {
          this.smoothTurnToYaw(Math.atan2(this.wall.nx, this.wall.nz), 16, dt);
        }
      }
    } else {
      if (this.body.grounded) {
        this.coyoteTimer = 0.16;
        this.hasJumpedOrSwung = false;
        this.airDashCharges = 2;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (input.jumpJustPressed) {
        this.jumpBufferTimer = 0.12;
      } else {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      if (hasMove && this.combat.dodgeTimer <= 0) {
        const targetSpeed = this.body.grounded ? (input.sprintHeld ? 18.5 : 11.8) : 29;
        const accel = this.body.grounded ? 82 : 26;
        this.body.velocity.x += _moveDir.x * accel * dt;
        this.body.velocity.z += _moveDir.z * accel * dt;

        const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
        if (this.body.grounded && horizSpeed > targetSpeed) {
          const scale = targetSpeed / horizSpeed;
          this.body.velocity.x *= scale;
          this.body.velocity.z *= scale;
        }

        this.smoothTurnToYaw(Math.atan2(-_moveDir.x, -_moveDir.z), 14, dt);
      }

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        if (this.body.onLedgeEdge && (hasMove || input.sprintHeld)) {
          triggerPointLaunch(
            this.body,
            hasMove
              ? { x: _moveDir.x, y: 0, z: _moveDir.z }
              : { x: _forwardVec.x, y: 0, z: _forwardVec.z },
          );
          this.trickVariant = (this.trickVariant + 1) % 4;
          this.flipTimer = this.flipDuration;
          registerTraversalTrick(this.combo, 'Point-Launch');
          this.particlePool?.emitLandingDust(
            this.body.position.x,
            this.body.position.y,
            this.body.position.z,
            0.9,
          );
        } else {
          this.body.velocity.y = 14.8;
          this.body.grounded = false;
        }
        this.hasJumpedOrSwung = true;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.airDashGuardTimer = 0.03;
        this.squashY = 1.2;
        this.audioEvents.jump = true;
      } else if (
        input.jumpJustPressed &&
        !this.body.grounded &&
        this.coyoteTimer <= 0 &&
        this.airDashGuardTimer <= 0 &&
        this.airDashCharges > 0
      ) {
        const dashDir = hasMove
          ? { x: _moveDir.x, y: 0, z: _moveDir.z }
          : { x: _forwardVec.x, y: 0, z: _forwardVec.z };
        triggerAirWebDash(this.body, dashDir);
        this.airDashCharges -= 1;
        this.airDashAnimTimer = 0.34;
        this.airDashGuardTimer = 0.14;
        this.flipTimer = 0;
        this.hasJumpedOrSwung = true;
        this.squashY = 1.22;
        this.smoothTurnToYaw(Math.atan2(-dashDir.x, -dashDir.z), 28, dt);
        this.audioEvents.thwip = true;
        this.audioEvents.release = true;
        registerTraversalTrick(this.combo, 'Air Web-Dash');
        this.particlePool?.emitWebBurst(
          this.body.position.x,
          this.body.position.y + 1.15,
          this.body.position.z,
        );
      }

      if (input.jumpJustReleased && this.body.velocity.y > 3.5 && this.airDashAnimTimer <= 0) {
        this.body.velocity.y *= 0.48;
      }

      if (!this.body.grounded && input.diveHeld && this.body.velocity.y < 3) {
        this.body.velocity.y = Math.max(-44, this.body.velocity.y - 24 * dt);
        if (hasMove) {
          this.body.velocity.x += _moveDir.x * 14 * dt;
          this.body.velocity.z += _moveDir.z * 14 * dt;
        }
      }

      stepKinematicBody(this.body, dt, nearbyColliders);
      resolvePlayerVehicleCollisions(this.body, vehicles);

      // Attach onto any building facade in mid-air OR by running directly into wall from sidewalk
      if (this.wall.vaultCooldown <= 0) {
        const contact = detectWallContact(this.body, nearbyColliders, 0.85);
        if (contact.hit && contact.collider && contact.collider.isBuilding) {
          const pushDot = hasMove
            ? _moveDir.x * contact.nx + _moveDir.z * contact.nz
            : 0;
          const velDot = this.body.velocity.x * contact.nx + this.body.velocity.z * contact.nz;
          const airAttach = !this.body.grounded && this.body.position.y > 0.3 && (pushDot < -0.18 || velDot < -1.8);
          const groundAttach = this.body.grounded && hasMove && pushDot < -0.42;
          if (airAttach || groundAttach) {
            this.body.position.y = Math.max(this.body.position.y, 0.45);
            this.body.grounded = false;
            this.wall.active = true;
            this.wall.nx = contact.nx;
            this.wall.nz = contact.nz;
            this.wall.collider = contact.collider;
            this.wall.crawling = !input.sprintHeld;
            this.flipTimer = 0;
            this.hasJumpedOrSwung = false;
            if (!this.wasOnWall) {
              registerTraversalTrick(this.combo, input.sprintHeld ? 'Wall-Run' : 'Wall-Climb');
            }
          }
        }
      }
    }

    this.wasOnWall = this.wall.active;

    // Landing squash, shockwave dust, & reactive street props scatter
    let justLandedImpact = 0;
    if (!this.wasGrounded && this.body.grounded) {
      const impact = Math.abs(preStepVy);
      justLandedImpact = impact;
      this.fallImpact = impact;
      this.squashY = Math.max(0.68, 0.85 - Math.min(0.18, impact * 0.007));
      this.flipTimer = 0;
      this.hasJumpedOrSwung = false;
      if (impact > 10.5) {
        this.landingTimer = 0.36;
      }
      if (impact > 4.2) {
        this.audioEvents.landImpact = Math.max(this.audioEvents.landImpact, impact);
        const strength = Math.min(1.85, 0.65 + impact * 0.038);
        this.particlePool?.emitLandingDust(
          this.body.position.x,
          this.body.position.y,
          this.body.position.z,
          strength,
        );
        if (impact > 22) {
          this.particlePool?.emitGroundSlamRing(
            this.body.position.x,
            this.body.position.y,
            this.body.position.z,
          );
        }
        if (impact > 9 && dynamicProps.length > 0) {
          applyShockwaveToProps(
            dynamicProps,
            this.body.position.x,
            this.body.position.y,
            this.body.position.z,
            5.5,
            Math.min(11, impact * 0.45),
          );
        }
      }
    }
    this.wasGrounded = this.body.grounded;

    // 7. Combat System Update (Melee combo, Web-Snare, Ground Slam, Web-Cyclone, Dodge, Enemies)
    const canCombatAction = !this.swing.active && !this.zip.active && !this.wall.active;
    const calmIdleDodge = dodgeTriggered && !hasMove && !nearCombatThreat;
    const combatRes = stepCombatSystem(
      this.combat,
      this.body.position,
      this.body.velocity,
      this.body.grounded,
      justLandedImpact,
      {
        meleeJustPressed: canCombatAction && meleeTriggered,
        webShotJustPressed: canCombatAction && input.webShotJustPressed,
        multiBolt: !this.body.grounded || input.sprintHeld,
        dodgeJustPressed: canCombatAction && dodgeTriggered,
        slamJustPressed: canCombatAction && input.slamJustPressed,
        tornadoJustPressed: canCombatAction && input.tornadoJustPressed,
        forwardDir: { x: _forwardVec.x, y: 0, z: _forwardVec.z },
        aimDir,
        moveDir: calmIdleDodge
          ? { x: _forwardVec.x, y: 0, z: _forwardVec.z }
          : { x: _moveDir.x, y: 0, z: _moveDir.z },
        hasMove: calmIdleDodge ? true : hasMove,
      },
      dt,
    );

    if (combatRes.desiredTurnYaw !== null) {
      this.smoothTurnToYaw(combatRes.desiredTurnYaw, 28, dt);
    }

    const ev = combatRes.events;
    if (webStrikeEvents) {
      ev.hitsLanded.push(...webStrikeEvents.hitsLanded);
      ev.enemiesDefeatedCount += webStrikeEvents.enemiesDefeatedCount;
    }

    if (ev.swingWhoosh) this.audioEvents.meleeWhoosh = true;
    if (ev.webBoltFired) this.audioEvents.thwip = true;
    if (ev.playerDamaged > 0) {
      this.audioEvents.playerHurt = true;
      this.squashY = 0.84;
    }
    if (this.combat.spiderSenseActive && !this.wasSpiderSense) {
      this.audioEvents.spiderSenseWarn = true;
    }
    this.wasSpiderSense = this.combat.spiderSenseActive;

    for (let i = 0; i < ev.hitsLanded.length; i++) {
      const h = ev.hitsLanded[i];
      this.audioEvents.combatHit = { heavy: h.heavy, ko: h.ko };
      this.particlePool?.emitHitSparks(h.x, h.y, h.z, h.ko ? 0xf97316 : 0xfbbf24, h.ko ? 14 : 9);
      registerTraversalTrick(this.combo, h.ko ? 'Finisher KO!' : 'Combo Strike');
    }

    for (let i = 0; i < ev.webSnared.length; i++) {
      const w = ev.webSnared[i];
      this.particlePool?.emitWebBurst(w.x, w.y, w.z);
      registerTraversalTrick(this.combo, 'Web-Snare');
    }

    if (ev.perfectDodge) {
      registerTraversalTrick(this.combo, 'Perfect Dodge!');
      this.particlePool?.emitWebBurst(
        this.body.position.x,
        this.body.position.y + 1.0,
        this.body.position.z,
      );
    }

    if (ev.slamDetonated) {
      this.audioEvents.groundSlam = true;
      this.squashY = 0.66;
      this.particlePool?.emitGroundSlamRing(
        this.body.position.x,
        this.body.position.y,
        this.body.position.z,
      );
      if (dynamicProps.length > 0) {
        applyShockwaveToProps(
          dynamicProps,
          this.body.position.x,
          this.body.position.y,
          this.body.position.z,
          8.5,
          12,
        );
      }
      registerTraversalTrick(this.combo, 'Ground Slam!');
    }

    stepComboState(this.combo, this.body.grounded, this.wall.active, dt);

    const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
    const displaySpeedMs = this.body.grounded
      ? horizSpeed < 0.22
        ? 0
        : horizSpeed
      : Math.hypot(this.body.velocity.x, this.body.velocity.y, this.body.velocity.z);
    this.speedKmh = Math.round(displaySpeedMs * 3.6);
    this.speedIntensity = THREE.MathUtils.clamp((this.speedKmh - 52) / 88, 0, 1);
    this.fallIntensity =
      !this.body.grounded &&
      !this.swing.active &&
      !this.zip.active &&
      !this.wall.active &&
      this.body.velocity.y < -10
        ? THREE.MathUtils.clamp((-this.body.velocity.y - 10) / 30, 0, 1)
        : 0;

    if (!this.body.grounded && (this.speedKmh >= 48 || this.fallIntensity > 0.2)) {
      const intense = this.fallIntensity > 0.35 || this.speedKmh >= 105;
      const emitPeriod = intense ? 0.018 : 0.036;
      this.windEmitAccum += dt;
      if (this.windEmitAccum >= emitPeriod) {
        this.windEmitAccum = 0;
        this.particlePool?.emitWindStreak(
          this.body.position.x,
          this.body.position.y,
          this.body.position.z,
          this.body.velocity.x,
          this.body.velocity.y,
          this.body.velocity.z,
          intense,
        );
        if (this.fallIntensity > 0.45) {
          this.particlePool?.emitWindStreak(
            this.body.position.x,
            this.body.position.y + 0.6,
            this.body.position.z,
            this.body.velocity.x,
            this.body.velocity.y,
            this.body.velocity.z,
            true,
          );
        }
      }
    }

    if (this.wall.active) {
      const wallSpeed = Math.hypot(horizSpeed, this.body.velocity.y);
      if (wallSpeed > 0.4) {
        this.stridePhase += wallSpeed * dt * 1.35;
        const stepIdx = Math.floor(this.stridePhase / Math.PI);
        if (stepIdx !== this.lastStepIndex) {
          this.lastStepIndex = stepIdx;
          this.audioEvents.wallstep = true;
        }
      }
    } else if (this.body.grounded && horizSpeed > 0.8 && this.combat.activeMove === 'none') {
      this.stridePhase += horizSpeed * dt * 1.15;
      const stepIdx = Math.floor(this.stridePhase / Math.PI);
      if (stepIdx !== this.lastStepIndex) {
        this.lastStepIndex = stepIdx;
        this.audioEvents.footstep = true;
      }
    }

    const steppingOffCurb =
      !this.body.grounded &&
      !this.hasJumpedOrSwung &&
      this.body.velocity.y <= 0.5 &&
      this.body.position.y <= 0.44;

    if (this.combat.activeMove !== 'none') {
      this.animState = this.combat.activeMove;
    } else if (this.zip.active) {
      this.animState = 'zip';
    } else if (this.swing.active) {
      this.animState = 'swing';
    } else if (this.wall.active) {
      this.animState = this.wall.crawling ? 'wallcrawl' : 'wallrun';
    } else if (!this.body.grounded && !steppingOffCurb) {
      if (this.airDashAnimTimer > 0) {
        this.animState = 'webdash';
      } else if (this.flipTimer > 0) {
        this.animState = 'flip';
      } else if (this.body.velocity.y < -12 || (input.diveHeld && this.body.velocity.y < -4)) {
        this.animState = 'dive';
      } else {
        this.animState = 'jump';
      }
    } else if (horizSpeed > 0.7) {
      this.animState = 'run';
    } else if (this.body.onLedgeEdge) {
      this.animState = 'perch';
    } else {
      this.animState = 'idle';
    }

    return ev;
  }

  public syncVisual(alpha: number, realDt = 1 / 60) {
    const ix = THREE.MathUtils.lerp(this.body.prevPosition.x, this.body.position.x, alpha);
    const iy = THREE.MathUtils.lerp(this.body.prevPosition.y, this.body.position.y, alpha);
    const iz = THREE.MathUtils.lerp(this.body.prevPosition.z, this.body.position.z, alpha);

    this.meshGroup.position.set(ix, iy, iz);
    this.rig.root.rotation.y = this.yaw;

    const targetPitch = this.wall.active ? (this.wall.crawling ? -0.35 : -0.18) : 0;
    this.rig.root.rotation.x = THREE.MathUtils.damp(this.rig.root.rotation.x, targetPitch, 14, realDt);

    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 12, realDt);
    const invXZ = 1 / Math.sqrt(this.squashY);
    this.rig.root.scale.set(invXZ, this.squashY, invXZ);

    const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
    const flipProgress = 1 - this.flipTimer / this.flipDuration;
    const combatProgress =
      this.combat.moveDuration > 0 ? 1 - this.combat.moveTimer / this.combat.moveDuration : 0;

    this.rig.updatePose({
      state: this.animState,
      stridePhase: this.stridePhase,
      horizSpeed,
      verticalSpeed: this.body.velocity.y,
      swingHand: this.swing.handSide,
      flipProgress,
      combatProgress,
      breathTime: this.breathTime,
      turnRate: this.turnRate,
      landingFactor: this.landingTimer / 0.36,
      trickVariant: this.trickVariant,
      swingVariant: this.swingVariant,
      dt: realDt,
    });

    this.meshGroup.updateMatrixWorld(true);

    // Update 3D web strands (single side-matched strand on swing, dual strands on Web-Zip)
    if (this.swing.active) {
      this.rig.getWristWorldPosition(this.swing.handSide, _wristPos);
      _anchorVec.set(this.swing.anchor.x, this.swing.anchor.y, this.swing.anchor.z);
      this.webRendererPrimary.update(true, _wristPos, _anchorVec, this.swing.castAge);
      this.webRendererSecondary.update(false, _wristPos2, _anchorVec, 0);
    } else if (this.zip.active) {
      this.rig.getWristWorldPosition('right', _wristPos);
      this.rig.getWristWorldPosition('left', _wristPos2);
      _anchorVec.set(this.zip.target.x, this.zip.target.y, this.zip.target.z);
      this.webRendererPrimary.update(true, _wristPos, _anchorVec, this.zip.age);
      this.webRendererSecondary.update(true, _wristPos2, _anchorVec, this.zip.age);
    } else {
      this.webRendererPrimary.update(false, _wristPos, _anchorVec, 0);
      this.webRendererSecondary.update(false, _wristPos2, _anchorVec, 0);
    }

    const groundDist = Math.max(0, iy);
    const shadowMat = this.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = this.wall.active ? 0 : Math.max(0.08, 0.72 - groundDist * 0.06);
  }

  public projectReticle(camera: THREE.Camera): ReticleTarget {
    let target: { x: number; y: number; z: number } | null = null;
    let locked = false;
    let isLedge = false;
    let isDrone = false;
    let isEnemy = false;

    if (this.swing.active) {
      target = this.swing.anchor;
      locked = true;
    } else if (this.zip.active) {
      target = this.zip.target;
      locked = true;
      isEnemy = this.zip.buildingId.startsWith('enemy-');
      isDrone = this.zip.buildingId.startsWith('drone-');
      isLedge = !isEnemy && !isDrone;
    } else if (this.bestEnemyTarget) {
      target = {
        x: this.bestEnemyTarget.x,
        y: this.bestEnemyTarget.y + 1.15,
        z: this.bestEnemyTarget.z,
      };
      isEnemy = true;
    } else if (this.bestDroneTarget) {
      target = this.bestDroneTarget;
      isDrone = true;
    } else if (this.bestSwingCandidate) {
      target = this.bestSwingCandidate;
    } else if (this.bestZipCandidate) {
      target = this.bestZipCandidate;
      isLedge = true;
    }

    if (!target) {
      return {
        visible: false,
        locked: false,
        isLedge: false,
        isDrone: false,
        isEnemy: false,
        xPct: 50,
        yPct: 50,
      };
    }
    _projVec.set(target.x, target.y, target.z).project(camera);
    if (_projVec.z < -1 || _projVec.z > 1) {
      return {
        visible: false,
        locked: false,
        isLedge: false,
        isDrone: false,
        isEnemy: false,
        xPct: 50,
        yPct: 50,
      };
    }
    const rawX = (_projVec.x * 0.5 + 0.5) * 100;
    const rawY = (-_projVec.y * 0.5 + 0.5) * 100;
    const xPct = Math.max(5, Math.min(95, rawX));
    const yPct = Math.max(10, Math.min(93, rawY));
    return {
      visible: true,
      locked,
      isLedge,
      isDrone,
      isEnemy,
      xPct,
      yPct,
    };
  }

  public dispose() {
    this.rig.dispose();
    this.webRendererPrimary.dispose();
    this.webRendererSecondary.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
