import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/SoundEngine';
import { buildDetailedCity, type CityBuildingFootprint, type CityEnvironment } from '../city/CityBuilder';
import { DynamicPropsRenderer, stepDynamicProps } from '../city/DynamicProps';
import { PedestrianRenderer, stepPedestrians } from '../city/PedestrianSystem';
import { createCityTextureSet, type CityTextureSet } from '../city/ProceduralTextures';
import { stepTrafficAgents, TrafficRenderer } from '../city/TrafficSystem';
import { CameraController } from '../camera/CameraController';
import {
  buildDataCoreTokens,
  buildPatrolDrones,
  buildRingCourse,
  buildUpdraftVents,
  createFreeRoamChallengeState,
  stepCityEvents,
  type ActiveChallengeState,
  type DataCoreToken,
  type PatrolDrone,
  type RingGate,
  type UpdraftVent,
} from '../game/CityEvents';
import { CityEventsRenderer } from '../game/CityEventsRenderer';
import { CombatRenderer } from '../game/CombatRenderer';
import {
  buildEnemySquad,
  buildStoryEnemySquad,
  type CombatStepEvents,
} from '../game/CombatSystem';
import {
  CHALLENGE_COURSES,
  getUnlockedSuitIds,
  loadCareerProfile,
  recordChallengeCompletion,
  saveCareerProfile,
  type CareerProfile,
  type MedalTier,
  type SuitDefinition,
  type SuitId,
} from '../game/Progression';
import {
  getNextStoryChapter,
  getStoryCampaignProgress,
  STORY_CHAPTERS,
  type StoryChapter,
  type StoryRadioLine,
} from '../game/StoryCampaign';
import { InputManager } from '../player/InputManager';
import { PlayerController, type ReticleTarget } from '../player/PlayerController';
import type { HeroAnimState } from '../player/SpiderRig';
import {
  createAtmosphericEnvironment,
  type EnvironmentRig,
  type LightingMode,
} from './Environment';
import {
  advanceTimestep,
  createTimestepState,
  FIXED_DT,
  type TimestepState,
} from './FixedTimestep';
import { ParticlePool } from './ParticlePool';

export type GameModeState = 'title' | 'playing' | 'paused' | 'gameover';

export interface ChallengeCompletionSummary {
  courseId: string;
  courseTitle: string;
  clearSec: number;
  medal: MedalTier;
  isNewBest: boolean;
  xpEarned: number;
  newlyUnlockedSuits: SuitDefinition[];
  defeated?: boolean;
  isStoryChapter?: boolean;
  storyCompletedAll?: boolean;
  nextStoryChapterId?: string | null;
  nextStoryChapterTitle?: string | null;
  clearComms?: StoryRadioLine | null;
}

export interface MinimapSnapshot {
  player: { x: number; z: number; yaw: number; camYaw: number };
  cores: Array<{ x: number; z: number }>;
  enemies: Array<{ x: number; z: number; isBoss: boolean }>;
  drones: Array<{ x: number; z: number }>;
  vents: Array<{ x: number; z: number }>;
  traffic: Array<{ x: number; z: number }>;
  objective: { x: number; z: number } | null;
  waypoint: { x: number; z: number } | null;
}

export interface HudTelemetry {
  speedKmh: number;
  altitudeM: number;
  grounded: boolean;
  animState: HeroAnimState;
  swinging: boolean;
  airDashCharges: number;
  fallIntensity: number;
  speedIntensity: number;
  comboCount: number;
  bestCombo: number;
  airtimeSec: number;
  lastActionLabel: string;
  playerHp: number;
  playerMaxHp: number;
  spiderSenseActive: boolean;
  lightingMode: LightingMode;
  muted: boolean;
  reticle: ReticleTarget;
  fps: number;
  career: CareerProfile;
  challenge: {
    active: boolean;
    courseId: string | null;
    title: string;
    kind: 'freeroam' | 'rings' | 'drones' | 'combat';
    elapsedSec: number;
    completedCount: number;
    targetCount: number;
    objectiveBearingDeg: number;
    objectiveDistanceM: number;
  };
  waypoint: {
    active: boolean;
    bearingDeg: number;
    distanceM: number;
    label: string;
  };
  minimap: MinimapSnapshot;
  eventBanner: string;
  storyComms: (StoryRadioLine & { actTitle?: string }) | null;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private envRig: EnvironmentRig;
  private envMapTexture: THREE.Texture;
  private textures: CityTextureSet;
  private city: CityEnvironment;
  private dynamicProps: DynamicPropsRenderer;
  private eventsRenderer: CityEventsRenderer;
  private combatRenderer: CombatRenderer;
  private particlePool: ParticlePool;
  private traffic: TrafficRenderer;
  private pedestrians: PedestrianRenderer;
  private player: PlayerController;
  private cameraCtrl: CameraController;
  private input: InputManager;
  private sound: SoundEngine;
  private timestepState: TimestepState;

  private career: CareerProfile;
  private collectedIdSet: Set<string>;
  private activeChallenge: ActiveChallengeState = createFreeRoamChallengeState();
  private rings: RingGate[] = [];
  private tokens: DataCoreToken[] = [];
  private drones: PatrolDrone[] = [];
  private updrafts: UpdraftVent[] = buildUpdraftVents();
  private customWaypoint: { x: number; z: number; label: string } | null = null;
  private eventBanner = '';
  private eventBannerTimer = 0;
  private activeStoryChapter: StoryChapter | null = null;
  private storyComms: (StoryRadioLine & { actTitle?: string }) | null = null;
  private storyCommsTimer = 0;
  private midpointCommsShown = false;
  private droneRespawnTimer = 0;
  private squadRespawnTimer = 0;

  private isSoftwareGl: boolean;
  private mode: GameModeState = 'title';
  private lightingMode: LightingMode = 'day';
  private frameId = 0;
  private lastTimestamp = 0;
  private simTime = 0;
  private hudEmitAccum = 0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private currentFps = 60;
  private wasPlayerGrounded = true;
  private disposed = false;

  private resizeObserver: ResizeObserver;
  private onTelemetry: (data: HudTelemetry) => void;
  private onChallengeComplete: (summary: ChallengeCompletionSummary) => void;
  private onContextLostChange: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onPauseToggle: () => void;
      onMapToggle?: () => void;
      onControlsToggle: () => void;
      onChallengesToggle: () => void;
      onChallengeComplete: (summary: ChallengeCompletionSummary) => void;
      onTelemetry: (data: HudTelemetry) => void;
      onContextLostChange: (lost: boolean) => void;
    },
  ) {
    this.container = container;
    this.onTelemetry = callbacks.onTelemetry;
    this.onChallengeComplete = callbacks.onChallengeComplete;
    this.onContextLostChange = callbacks.onContextLostChange;

    this.career = loadCareerProfile();
    this.collectedIdSet = new Set(this.career.collectedTokenIds);
    this.tokens = buildDataCoreTokens();
    for (let i = 0; i < this.tokens.length; i++) {
      this.tokens[i].collected = this.collectedIdSet.has(this.tokens[i].id);
    }
    this.drones = buildPatrolDrones(6, true);

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMapTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMapTexture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.envRig = createAtmosphericEnvironment(this.scene, this.isSoftwareGl);

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createCityTextureSet(maxAnisotropy);
    this.city = buildDetailedCity(this.textures);
    this.scene.add(this.city.group);

    this.dynamicProps = new DynamicPropsRenderer(this.scene);
    this.eventsRenderer = new CityEventsRenderer(this.scene, 8);
    this.combatRenderer = new CombatRenderer(this.scene, 10, 32);
    this.particlePool = new ParticlePool(this.scene);
    this.traffic = new TrafficRenderer(this.scene, 64);
    this.pedestrians = new PedestrianRenderer(this.scene, 92);
    this.traffic.syncInstances();
    this.pedestrians.syncInstances();

    this.sound = new SoundEngine();
    this.player = new PlayerController(this.scene, this.textures, this.particlePool);
    this.player.combat.enemies = buildEnemySquad(false);
    this.player.applySuitTheme(this.career.selectedSuit);

    this.cameraCtrl = new CameraController(width / height);
    this.cameraCtrl.resetBehindPlayer(this.player.meshGroup.position, this.player.yaw);
    this.input = new InputManager(this.renderer.domElement, {
      onPauseToggle: callbacks.onPauseToggle,
      onMapToggle: callbacks.onMapToggle,
      onLightingCycle: () => this.cycleLightingMode(),
      onMuteToggle: () => this.toggleMute(),
      onControlsToggle: callbacks.onControlsToggle,
      onChallengesToggle: callbacks.onChallengesToggle,
      onSuitCycle: () => this.cycleUnlockedSuit(),
      onRestart: () => this.restartGame(),
    });
    this.timestepState = createTimestepState();

    this.eventsRenderer.sync(this.rings, this.tokens, this.drones, 0, this.updrafts);
    this.combatRenderer.sync(
      this.player.combat.enemies,
      this.player.combat.projectiles,
      this.cameraCtrl.camera.position,
      0,
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraCtrl.camera);
    }

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleResize);

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private showBanner(msg: string, duration = 2.6) {
    this.eventBanner = msg;
    this.eventBannerTimer = duration;
  }

  private showStoryComms(line: StoryRadioLine, actTitle?: string, duration = 5.4) {
    this.storyComms = { ...line, actTitle };
    this.storyCommsTimer = duration;
  }

  public getCareer(): CareerProfile {
    return this.career;
  }

  public getBuildingFootprints(): CityBuildingFootprint[] {
    return this.city.buildingFootprints;
  }

  public setCustomWaypoint(pos: { x: number; z: number; label?: string } | null) {
    if (!pos) {
      this.customWaypoint = null;
      this.city.setWaypointBeacon(null);
      this.showBanner('Waypoint Cleared', 1.6);
    } else {
      const label = pos.label ?? `Sector (${Math.round(pos.x)}, ${Math.round(pos.z)})`;
      this.customWaypoint = { x: pos.x, z: pos.z, label };
      this.city.setWaypointBeacon({ x: pos.x, z: pos.z });
      this.showBanner(`Waypoint Set: ${label}`, 2.1);
    }
    this.emitTelemetry(true);
  }

  public fastTravelTo(x: number, y: number, z: number, label: string) {
    this.player.swing.active = false;
    this.player.zip.active = false;
    this.player.wall.active = false;
    this.player.combat.slamPending = false;
    this.player.body.position = { x, y, z };
    this.player.body.prevPosition = { x, y, z };
    this.player.body.velocity = { x: 0, y: 2.5, z: -7 };
    this.player.body.grounded = false;
    this.player.airDashCharges = 2;
    this.player.animState = 'dive';
    this.player.syncVisual(1, 1 / 60);
    this.cameraCtrl.resetBehindPlayer(this.player.meshGroup.position, this.player.yaw);
    this.input.clearAllInputs();
    this.sound.playReleaseWhoosh();
    this.particlePool.emitWebBurst(x, y + 0.8, z);
    this.showBanner(`Air-Drop: ${label}`, 2.3);
    this.emitTelemetry(true);
  }

  public selectSuit(suitId: SuitId) {
    const unlocked = getUnlockedSuitIds(this.career);
    if (!unlocked.includes(suitId)) return;
    this.career = { ...this.career, selectedSuit: suitId };
    saveCareerProfile(this.career);
    this.player.applySuitTheme(suitId);
    this.emitTelemetry(true);
  }

  public cycleUnlockedSuit() {
    const unlocked = getUnlockedSuitIds(this.career);
    if (unlocked.length <= 1) {
      this.showBanner('Unlock more suits with Data Cores & Challenges', 2.4);
      this.emitTelemetry(true);
      return;
    }
    const idx = unlocked.indexOf(this.career.selectedSuit);
    const next = unlocked[(idx + 1) % unlocked.length];
    this.selectSuit(next);
    this.showBanner(`Suit Equipped: ${next.toUpperCase()}`, 2.0);
  }

  public startChallenge(courseId: string) {
    const storyChapter = STORY_CHAPTERS.find((c) => c.id === courseId) ?? null;
    const course = storyChapter ?? CHALLENGE_COURSES.find((c) => c.id === courseId);
    if (!course) return;

    this.activeStoryChapter = storyChapter;
    this.midpointCommsShown = false;
    this.storyComms = null;
    this.storyCommsTimer = 0;

    this.player.reset(false);
    this.wasPlayerGrounded = true;
    this.input.clearAllInputs();

    if (course.kind === 'rings') {
      this.rings = buildRingCourse(course.id);
      this.drones = buildPatrolDrones(4, true);
      this.player.combat.enemies = buildEnemySquad(false);
      this.activeChallenge = {
        courseId: course.id,
        kind: 'rings',
        elapsedSec: 0,
        targetCount: this.rings.length,
        completedCount: 0,
        finished: false,
      };
      if (course.id === 'skyline-loop' || course.id === 'story-ch2-relays') {
        this.player.body.position = { x: 34, y: 16, z: -8 };
        this.player.body.prevPosition = { ...this.player.body.position };
        this.player.body.velocity = { x: 0, y: 5, z: -18 };
        this.player.body.grounded = false;
      }
    } else if (course.kind === 'drones') {
      this.rings = [];
      this.drones = buildPatrolDrones(6, false);
      this.player.combat.enemies = [];
      this.activeChallenge = {
        courseId: course.id,
        kind: 'drones',
        elapsedSec: 0,
        targetCount: this.drones.length,
        completedCount: 0,
        finished: false,
      };
    } else {
      this.rings = [];
      this.drones = [];
      const squad = storyChapter
        ? buildStoryEnemySquad(storyChapter.id)
        : buildEnemySquad(true);
      this.player.combat.enemies = squad;
      this.player.body.position =
        course.id === 'story-ch4-ambush'
          ? { x: 26, y: 0, z: 8 }
          : course.id === 'story-ch5-showdown'
            ? { x: 34, y: 0, z: -14 }
            : { x: 34, y: 0, z: 8 };
      this.player.body.prevPosition = { ...this.player.body.position };
      this.activeChallenge = {
        courseId: course.id,
        kind: 'combat',
        elapsedSec: 0,
        targetCount: squad.length,
        completedCount: 0,
        finished: false,
      };
    }

    this.cameraCtrl.resetBehindPlayer(this.player.meshGroup.position, this.player.yaw);
    this.eventsRenderer.sync(this.rings, this.tokens, this.drones, 0, this.updrafts);
    this.combatRenderer.sync(
      this.player.combat.enemies,
      this.player.combat.projectiles,
      this.cameraCtrl.camera.position,
      0,
    );
    if (storyChapter) {
      this.showStoryComms(storyChapter.introComms, storyChapter.actTitle, 5.6);
      this.showBanner(storyChapter.title, 2.6);
    } else {
      this.showBanner(`${course.title} Started`, 2.4);
    }
    this.emitTelemetry(true);
  }

  public returnToFreeRoam() {
    this.activeStoryChapter = null;
    this.storyComms = null;
    this.storyCommsTimer = 0;
    this.midpointCommsShown = false;
    this.rings = [];
    this.drones = buildPatrolDrones(6, true);
    this.player.reset(false);
    this.player.combat.enemies = buildEnemySquad(false);
    this.activeChallenge = createFreeRoamChallengeState();
    this.eventsRenderer.sync(this.rings, this.tokens, this.drones, 0, this.updrafts);
    this.combatRenderer.sync(
      this.player.combat.enemies,
      this.player.combat.projectiles,
      this.cameraCtrl.camera.position,
      0,
    );
    this.emitTelemetry(true);
  }

  public setMode(nextMode: GameModeState) {
    const prev = this.mode;
    this.mode = nextMode;
    this.input.clearAllInputs();

    if (nextMode !== 'playing') {
      this.sound.silenceLoops();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      this.sound.unlock();
    }

    if (nextMode === 'playing' && prev === 'title') {
      this.cameraCtrl.resetBehindPlayer(this.player.meshGroup.position, this.player.yaw);
    }
    this.emitTelemetry(true);
  }

  public setLightingMode(mode: LightingMode) {
    this.lightingMode = mode;
    this.envRig.setLightingMode(mode);
    this.city.setLightingMood(mode);
    this.emitTelemetry(true);
  }

  public cycleLightingMode() {
    const order: LightingMode[] = ['day', 'sunset', 'night'];
    const idx = order.indexOf(this.lightingMode);
    this.setLightingMode(order[(idx + 1) % order.length]);
  }

  public toggleMute() {
    this.sound.setMuted(!this.sound.muted);
    this.emitTelemetry(true);
  }

  public restartGame() {
    if (this.activeChallenge.kind !== 'freeroam' && this.activeChallenge.courseId) {
      this.startChallenge(this.activeChallenge.courseId);
      return;
    }
    this.player.reset(false);
    this.player.combat.enemies = buildEnemySquad(false);
    this.wasPlayerGrounded = true;
    this.input.clearAllInputs();
    this.cameraCtrl.resetBehindPlayer(this.player.meshGroup.position, this.player.yaw);
    this.emitTelemetry(true);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.cameraCtrl.setAspect(width / height);
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.render(this.scene, this.cameraCtrl.camera);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostChange(true);
  };

  private handleContextRestored = () => {
    this.onContextLostChange(false);
  };

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepCityLife(dt: number, stepProps: boolean) {
    this.simTime += dt;
    const signal = stepTrafficAgents(
      this.traffic.vehicles,
      this.simTime,
      dt,
      this.player.body.position,
    );
    stepPedestrians(
      this.pedestrians.pedestrians,
      this.traffic.vehicles,
      this.player.body.position,
      this.player.speedKmh,
      signal,
      dt,
    );
    if (stepProps) {
      stepDynamicProps(
        this.dynamicProps.props,
        this.player.body.position,
        this.player.body.velocity,
        this.traffic.vehicles,
        dt,
      );
    }
    this.city.updateTrafficSignals(signal.nsGreen, signal.amber);
  }

  private flushPlayerAudio() {
    const ev = this.player.audioEvents;
    if (ev.thwip) this.sound.playWebThwip(false);
    if (ev.zip) this.sound.playWebThwip(true);
    if (ev.release) this.sound.playReleaseWhoosh();
    if (ev.jump) this.sound.playJump();
    if (ev.footstep) this.sound.playFootstep(false);
    if (ev.wallstep) this.sound.playFootstep(true);
    if (ev.landImpact > 0) this.sound.playLandingThud(ev.landImpact);
    if (ev.meleeWhoosh) this.sound.playMeleeWhoosh();
    if (ev.combatHit) this.sound.playCombatHit(ev.combatHit.heavy, ev.combatHit.ko);
    if (ev.groundSlam) this.sound.playGroundSlam();
    if (ev.spiderSenseWarn) this.sound.playSpiderSenseWarn();
    if (ev.playerHurt) this.sound.playPlayerHurt();
    this.player.clearAudioEvents();
  }

  private handleEventsStep(dt: number, combatEv: CombatStepEvents) {
    const playerSpeedMs = Math.hypot(
      this.player.body.velocity.x,
      this.player.body.velocity.y,
      this.player.body.velocity.z,
    );
    const isAirAttacking =
      this.player.zip.active ||
      this.player.animState === 'flip' ||
      this.player.animState === 'dive' ||
      this.player.animState === 'airkick' ||
      this.player.animState === 'webdash';

    const ev = stepCityEvents(
      this.activeChallenge,
      this.rings,
      this.tokens,
      this.drones,
      this.player.body.position,
      playerSpeedMs,
      isAirAttacking,
      dt,
      this.collectedIdSet,
      this.updrafts,
    );

    if (combatEv.hitsLanded.length > 0) {
      this.cameraCtrl.addTrauma(combatEv.hitsLanded.some((h) => h.heavy) ? 0.34 : 0.16);
    }
    if (combatEv.slamDetonated) {
      this.cameraCtrl.addTrauma(0.55);
    }
    if (combatEv.playerDamaged > 0) {
      this.cameraCtrl.addTrauma(0.45);
    }

    if (ev.updraftTriggered) {
      this.sound.playReleaseWhoosh();
      this.player.applyBoostImpulse(ev.boostImpulseForward, ev.boostImpulseUp);
      this.player.airDashCharges = 2;
      this.particlePool.emitWebBurst(
        this.player.body.position.x,
        this.player.body.position.y + 0.9,
        this.player.body.position.z,
      );
      this.cameraCtrl.addTrauma(0.22);
      if (!this.eventBanner) {
        this.showBanner('Thermal Updraft Launch!', 1.8);
      }
    }

    if (this.customWaypoint) {
      const wpDist = Math.hypot(
        this.customWaypoint.x - this.player.body.position.x,
        this.customWaypoint.z - this.player.body.position.z,
      );
      if (wpDist <= 9.5) {
        this.customWaypoint = null;
        this.city.setWaypointBeacon(null);
        this.sound.playTokenCollect();
        this.showBanner('Waypoint Reached!', 2.0);
      }
    }

    if (ev.ringsPassedNow > 0) {
      this.sound.playRingPass(this.activeChallenge.completedCount);
      this.player.applyBoostImpulse(ev.boostImpulseForward, ev.boostImpulseUp);
      this.particlePool.emitWebBurst(
        this.player.body.position.x,
        this.player.body.position.y + 1.1,
        this.player.body.position.z,
      );
      this.cameraCtrl.addTrauma(0.18);
    }

    let careerDirty = false;
    if (ev.tokensCollectedNow.length > 0) {
      this.sound.playTokenCollect();
      this.particlePool.emitWebBurst(
        this.player.body.position.x,
        this.player.body.position.y + 1.1,
        this.player.body.position.z,
      );
      this.career = {
        ...this.career,
        xp: this.career.xp + ev.tokensCollectedNow.length * 90,
        collectedTokenIds: Array.from(this.collectedIdSet),
      };
      careerDirty = true;
      this.showBanner(
        `Data Core Secured (${this.career.collectedTokenIds.length}/18) +90 XP`,
        2.6,
      );
    }

    if (ev.dronesHitNow > 0) {
      this.sound.playDroneStrike();
      this.player.zip.active = false;
      this.player.applyBoostImpulse(ev.boostImpulseForward, ev.boostImpulseUp);
      this.cameraCtrl.addTrauma(0.42);
      this.particlePool.emitLandingDust(
        this.player.body.position.x,
        this.player.body.position.y + 1.0,
        this.player.body.position.z,
        1.5,
      );
      this.career = {
        ...this.career,
        xp: this.career.xp + ev.dronesHitNow * 65,
        dronesDestroyed: this.career.dronesDestroyed + ev.dronesHitNow,
      };
      careerDirty = true;
      if (this.activeChallenge.kind === 'freeroam') {
        this.showBanner('Patrol Drone Dismantled +65 XP', 2.1);
      }
    }

    if (combatEv.enemiesDefeatedCount > 0) {
      this.career = {
        ...this.career,
        xp: this.career.xp + combatEv.enemiesDefeatedCount * 55,
      };
      careerDirty = true;

      if (this.activeChallenge.kind === 'combat' && !this.activeChallenge.finished) {
        this.activeChallenge.completedCount += combatEv.enemiesDefeatedCount;
        if (this.activeChallenge.completedCount >= this.activeChallenge.targetCount) {
          this.activeChallenge.finished = true;
          ev.courseCompleted = true;
        }
      } else if (this.activeChallenge.kind === 'freeroam') {
        this.showBanner(`Enforcer Neutralized +${combatEv.enemiesDefeatedCount * 55} XP`, 2.0);
      }
    }

    // Track persistent career personal bests
    if (this.player.speedKmh > this.career.bestSpeedKmh) {
      this.career = { ...this.career, bestSpeedKmh: this.player.speedKmh };
      careerDirty = true;
    }
    if (this.player.combo.bestCombo > this.career.bestCombo) {
      this.career = { ...this.career, bestCombo: this.player.combo.bestCombo };
      careerDirty = true;
    }
    if (this.player.combo.airtimeSec > this.career.bestAirtimeSec) {
      this.career = {
        ...this.career,
        bestAirtimeSec: Number(this.player.combo.airtimeSec.toFixed(1)),
      };
      careerDirty = true;
    }

    // Check Player Defeat
    if (combatEv.defeatedNow) {
      if (careerDirty) saveCareerProfile(this.career);
      this.onChallengeComplete({
        courseId: this.activeChallenge.courseId ?? 'freeroam',
        courseTitle: 'Downed in Action',
        clearSec: this.activeChallenge.elapsedSec,
        medal: 'none',
        isNewBest: false,
        xpEarned: 0,
        newlyUnlockedSuits: [],
        defeated: true,
      });
      return;
    }

    // Respawn free-roam patrol drones & skirmish squads periodically
    if (this.activeChallenge.kind === 'freeroam') {
      const aliveDrones = this.drones.filter((d) => d.alive).length;
      if (aliveDrones < 3) {
        this.droneRespawnTimer += dt;
        if (this.droneRespawnTimer >= 12) {
          this.droneRespawnTimer = 0;
          this.drones = buildPatrolDrones(6, true);
        }
      } else {
        this.droneRespawnTimer = 0;
      }

      const aliveEnemies = this.player.combat.enemies.filter((e) => e.alive).length;
      if (aliveEnemies === 0) {
        this.squadRespawnTimer += dt;
        if (this.squadRespawnTimer >= 14) {
          this.squadRespawnTimer = 0;
          this.player.combat.enemies = buildEnemySquad(false);
          this.showBanner('New City Skirmish Detected', 2.2);
        }
      } else {
        this.squadRespawnTimer = 0;
      }
    }

    // Midpoint Story Radio Comms cue
    if (
      this.activeStoryChapter &&
      !this.midpointCommsShown &&
      !this.activeChallenge.finished &&
      this.activeChallenge.completedCount >= Math.ceil(this.activeChallenge.targetCount * 0.5)
    ) {
      this.midpointCommsShown = true;
      this.showStoryComms(
        this.activeStoryChapter.midpointComms,
        this.activeStoryChapter.actTitle,
        5.0,
      );
    }

    if (ev.courseCompleted && this.activeChallenge.courseId) {
      const storyChapter =
        STORY_CHAPTERS.find((c) => c.id === this.activeChallenge.courseId) ?? null;
      const course =
        storyChapter ?? CHALLENGE_COURSES.find((c) => c.id === this.activeChallenge.courseId);
      if (course) {
        this.sound.playCourseComplete();
        const res = recordChallengeCompletion(
          this.career,
          course,
          this.activeChallenge.elapsedSec,
          Boolean(storyChapter),
        );
        this.career = res.updated;
        careerDirty = true;
        saveCareerProfile(this.career);
        const nextChapter = storyChapter ? getNextStoryChapter(storyChapter.id) : null;
        const campaignProgress = storyChapter
          ? getStoryCampaignProgress(this.career.completedStoryChapterIds)
          : null;
        this.onChallengeComplete({
          courseId: course.id,
          courseTitle: course.title,
          clearSec: this.activeChallenge.elapsedSec,
          medal: res.medal,
          isNewBest: res.isNewBest,
          xpEarned: res.xpEarned,
          newlyUnlockedSuits: res.newlyUnlockedSuits,
          isStoryChapter: Boolean(storyChapter),
          storyCompletedAll: campaignProgress?.isComplete ?? false,
          nextStoryChapterId: nextChapter?.id ?? null,
          nextStoryChapterTitle: nextChapter?.title ?? null,
          clearComms: storyChapter?.clearComms ?? null,
        });
        return;
      }
    }

    if (careerDirty) {
      saveCareerProfile(this.career);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const safeDt = Math.min(Math.max(rawDt, 0), 0.05);

    this.fpsSamples += 1;
    this.fpsTimer += Math.max(rawDt, 0.001);
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer = Math.max(0, this.eventBannerTimer - safeDt);
      if (this.eventBannerTimer === 0) this.eventBanner = '';
    }
    if (this.storyCommsTimer > 0) {
      this.storyCommsTimer = Math.max(0, this.storyCommsTimer - safeDt);
      if (this.storyCommsTimer === 0) this.storyComms = null;
    }

    if (this.mode === 'title') {
      const titleDt = safeDt || FIXED_DT;
      this.stepCityLife(titleDt, false);
      this.city.updateCityMotion(titleDt);
      this.traffic.syncInstances(titleDt);
      this.pedestrians.syncInstances();
      this.eventsRenderer.sync(this.rings, this.tokens, this.drones, titleDt, this.updrafts);
      this.combatRenderer.sync(
        this.player.combat.enemies,
        this.player.combat.projectiles,
        this.cameraCtrl.camera.position,
        titleDt,
      );
      this.cameraCtrl.updateTitleFlyover(titleDt);
      this.envRig.updateSunTarget(34, -35, titleDt);
    } else if (this.mode === 'playing') {
      const look = this.input.consumeLookDelta();
      this.cameraCtrl.applyLookDelta(look.lookDeltaX, look.lookDeltaY);
      const arrowLook = this.input.getArrowCameraLook();
      this.cameraCtrl.applyArrowOrbit(arrowLook.yawInput, arrowLook.pitchInput, safeDt || FIXED_DT);

      if (this.player.combat.hitstopTimer > 0) {
        this.player.combat.hitstopTimer = Math.max(0, this.player.combat.hitstopTimer - safeDt);
        this.flushPlayerAudio();
        this.particlePool.update(safeDt * 0.25);
        this.combatRenderer.sync(
          this.player.combat.enemies,
          this.player.combat.projectiles,
          this.cameraCtrl.camera.position,
          safeDt * 0.2,
        );
        this.cameraCtrl.updateChase(
          safeDt || FIXED_DT,
          this.player.meshGroup.position,
          this.player.body.velocity,
          this.player.swing.active,
          this.player.zip.active,
          this.city.colliderGrid,
          this.player.lastCarveInput,
        );
      } else {
        const { alpha } = advanceTimestep(this.timestepState, safeDt, (fixedDt, stepIndex) => {
          this.stepCityLife(fixedDt, true);
          const stepInput =
            stepIndex === 0
              ? this.input.consumeSnapshot(!this.player.body.grounded)
              : this.input.peekHeldSnapshot();
          const combatEv = this.player.fixedStep(
            fixedDt,
            stepInput,
            this.cameraCtrl.yaw,
            this.cameraCtrl.pitch,
            this.city.colliderGrid,
            this.traffic.vehicles,
            this.dynamicProps.props,
            this.drones,
          );
          this.handleEventsStep(fixedDt, combatEv);
          if (!this.wasPlayerGrounded && this.player.body.grounded) {
            if (this.player.fallImpact > 20) {
              this.cameraCtrl.addTrauma(0.52);
            } else if (this.player.speedKmh > 38) {
              this.cameraCtrl.addTrauma(0.32);
            }
          }
          this.wasPlayerGrounded = this.player.body.grounded;
        });

        this.flushPlayerAudio();
        this.sound.updateWind(
          this.player.speedKmh,
          this.player.swing.active || this.player.zip.active,
        );

        this.city.updateCityMotion(safeDt);
        this.traffic.syncInstances(safeDt);
        this.pedestrians.syncInstances();
        this.dynamicProps.syncInstances(false);
        this.eventsRenderer.sync(this.rings, this.tokens, this.drones, safeDt, this.updrafts);
        this.combatRenderer.sync(
          this.player.combat.enemies,
          this.player.combat.projectiles,
          this.cameraCtrl.camera.position,
          safeDt,
        );
        this.particlePool.update(safeDt);

        this.player.syncVisual(alpha, safeDt);
        this.cameraCtrl.updateChase(
          safeDt || FIXED_DT,
          this.player.meshGroup.position,
          this.player.body.velocity,
          this.player.swing.active,
          this.player.zip.active,
          this.city.colliderGrid,
          this.player.lastCarveInput,
        );
        this.envRig.updateSunTarget(
          this.player.meshGroup.position.x,
          this.player.meshGroup.position.z,
          safeDt,
        );
      }
    }

    this.renderer.render(this.scene, this.cameraCtrl.camera);

    if (this.mode === 'playing') {
      this.hudEmitAccum += safeDt;
      if (this.hudEmitAccum >= 0.08) {
        this.hudEmitAccum = 0;
        this.emitTelemetry(false);
      }
    }

    this.scheduleNextFrame();
  };

  private computeObjectiveCue(): {
    bearingDeg: number;
    distanceM: number;
    target: { x: number; z: number } | null;
  } {
    let targetX: number | null = null;
    let targetZ: number | null = null;

    if (this.activeChallenge.kind === 'rings') {
      const nextRing = this.rings.find((r) => !r.passed);
      if (nextRing) {
        targetX = nextRing.x;
        targetZ = nextRing.z;
      }
    } else if (this.activeChallenge.kind === 'drones') {
      let bestDist = Infinity;
      for (let i = 0; i < this.drones.length; i++) {
        const d = this.drones[i];
        if (!d.alive) continue;
        const dist = Math.hypot(
          d.x - this.player.body.position.x,
          d.z - this.player.body.position.z,
        );
        if (dist < bestDist) {
          bestDist = dist;
          targetX = d.x;
          targetZ = d.z;
        }
      }
    } else if (this.activeChallenge.kind === 'combat') {
      let bestDist = Infinity;
      for (let i = 0; i < this.player.combat.enemies.length; i++) {
        const e = this.player.combat.enemies[i];
        if (!e.alive) continue;
        const dist = Math.hypot(
          e.x - this.player.body.position.x,
          e.z - this.player.body.position.z,
        );
        if (dist < bestDist) {
          bestDist = dist;
          targetX = e.x;
          targetZ = e.z;
        }
      }
    }

    if (targetX === null || targetZ === null) {
      return { bearingDeg: 0, distanceM: 0, target: null };
    }

    const dx = targetX - this.player.body.position.x;
    const dz = targetZ - this.player.body.position.z;
    const distanceM = Math.round(Math.hypot(dx, dz));
    const worldAngle = Math.atan2(dx, -dz);
    let relRad = worldAngle + this.cameraCtrl.yaw;
    while (relRad > Math.PI) relRad -= Math.PI * 2;
    while (relRad < -Math.PI) relRad += Math.PI * 2;
    return {
      bearingDeg: Math.round((relRad * 180) / Math.PI),
      distanceM,
      target: { x: targetX, z: targetZ },
    };
  }

  private computeRelativeCue(targetX: number, targetZ: number): { bearingDeg: number; distanceM: number } {
    const dx = targetX - this.player.body.position.x;
    const dz = targetZ - this.player.body.position.z;
    const distanceM = Math.round(Math.hypot(dx, dz));
    const worldAngle = Math.atan2(dx, -dz);
    let relRad = worldAngle + this.cameraCtrl.yaw;
    while (relRad > Math.PI) relRad -= Math.PI * 2;
    while (relRad < -Math.PI) relRad += Math.PI * 2;
    return {
      bearingDeg: Math.round((relRad * 180) / Math.PI),
      distanceM,
    };
  }

  private emitTelemetry(force: boolean) {
    if (!force && this.mode !== 'playing') return;
    const course = this.activeChallenge.courseId
      ? (this.activeStoryChapter ??
        CHALLENGE_COURSES.find((c) => c.id === this.activeChallenge.courseId))
      : null;
    const cue = this.computeObjectiveCue();
    const wpCue = this.customWaypoint
      ? this.computeRelativeCue(this.customWaypoint.x, this.customWaypoint.z)
      : { bearingDeg: 0, distanceM: 0 };

    const cores: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < this.tokens.length; i++) {
      if (!this.tokens[i].collected) {
        cores.push({ x: this.tokens[i].x, z: this.tokens[i].z });
      }
    }
    const enemies: Array<{ x: number; z: number; isBoss: boolean }> = [];
    for (let i = 0; i < this.player.combat.enemies.length; i++) {
      const e = this.player.combat.enemies[i];
      if (e.alive) {
        enemies.push({ x: e.x, z: e.z, isBoss: e.archetype === 'bruiser' });
      }
    }
    const drones: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < this.drones.length; i++) {
      if (this.drones[i].alive) {
        drones.push({ x: this.drones[i].x, z: this.drones[i].z });
      }
    }
    const vents = this.updrafts.map((v) => ({ x: v.x, z: v.z }));
    const traffic = this.traffic.vehicles.map((v) => ({
      x: v.axis === 'ns' ? v.laneCoord : v.posAlong,
      z: v.axis === 'ns' ? v.posAlong : v.laneCoord,
    }));

    this.onTelemetry({
      speedKmh: this.player.speedKmh,
      altitudeM: Math.max(0, Math.round(this.player.body.position.y)),
      grounded: this.player.body.grounded,
      animState: this.player.animState,
      swinging: this.player.swing.active || this.player.zip.active,
      airDashCharges: this.player.airDashCharges,
      fallIntensity: this.player.fallIntensity,
      speedIntensity: this.player.speedIntensity,
      comboCount: this.player.combo.comboCount,
      bestCombo: this.player.combo.bestCombo,
      airtimeSec: this.player.combo.airtimeSec,
      lastActionLabel: this.player.combo.lastActionLabel,
      playerHp: Math.round(this.player.combat.playerHp),
      playerMaxHp: this.player.combat.playerMaxHp,
      spiderSenseActive: this.player.combat.spiderSenseActive,
      lightingMode: this.lightingMode,
      muted: this.sound.muted,
      reticle: this.player.projectReticle(this.cameraCtrl.camera),
      fps: this.currentFps,
      career: this.career,
      challenge: {
        active: this.activeChallenge.kind !== 'freeroam',
        courseId: this.activeChallenge.courseId,
        title: course?.title ?? 'Free Roam',
        kind: this.activeChallenge.kind,
        elapsedSec: this.activeChallenge.elapsedSec,
        completedCount: this.activeChallenge.completedCount,
        targetCount: this.activeChallenge.targetCount,
        objectiveBearingDeg: cue.bearingDeg,
        objectiveDistanceM: cue.distanceM,
      },
      waypoint: {
        active: Boolean(this.customWaypoint),
        bearingDeg: wpCue.bearingDeg,
        distanceM: wpCue.distanceM,
        label: this.customWaypoint?.label ?? '',
      },
      minimap: {
        player: {
          x: this.player.body.position.x,
          z: this.player.body.position.z,
          yaw: this.player.yaw,
          camYaw: this.cameraCtrl.yaw,
        },
        cores,
        enemies,
        drones,
        vents,
        traffic,
        objective: cue.target,
        waypoint: this.customWaypoint
          ? { x: this.customWaypoint.x, z: this.customWaypoint.z }
          : null,
      },
      eventBanner: this.eventBanner,
      storyComms: this.storyComms,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.sound.dispose();
    this.input.dispose();
    this.player.dispose();
    this.dynamicProps.dispose();
    this.eventsRenderer.dispose();
    this.combatRenderer.dispose();
    this.particlePool.dispose();
    this.traffic.dispose();
    this.pedestrians.dispose();
    this.city.dispose();
    this.textures.dispose();
    this.envRig.dispose();
    this.envMapTexture.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
