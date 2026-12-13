import * as THREE from 'three';
import type { AabbCollider } from '../physics/PhysicsWorld';
import type { SpatialHashGrid } from '../physics/SpatialGrid';

const _desiredPos = new THREE.Vector3();
const _targetFocus = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  public yaw = 0;
  public pitch = 0.24;

  private currentPos = new THREE.Vector3(0, 8, 16);
  private currentLook = new THREE.Vector3(0, 4, -20);
  private flyoverTime = 0;
  private trauma = 0;
  private shakeClock = 0;
  private rayScratch: AabbCollider[] = [];
  private baseFov = 64;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.15, 780);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public addTrauma(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public applyLookDelta(dx: number, dy: number) {
    this.yaw -= dx * 0.0038;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0032, -0.45, 1.15);
  }

  public applyArrowOrbit(yawInput: number, pitchInput: number, dt: number) {
    if (yawInput === 0 && pitchInput === 0) return;
    this.yaw += yawInput * 2.35 * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch + pitchInput * 1.45 * dt, -0.45, 1.15);
  }

  public resetBehindPlayer(playerPos: THREE.Vector3, playerYaw: number) {
    this.yaw = playerYaw;
    this.pitch = 0.22;
    this.trauma = 0;
    const dist = 5.75;
    this.currentPos.set(
      playerPos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * dist,
      playerPos.y + 1.25 + Math.sin(this.pitch) * dist,
      playerPos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * dist,
    );
    this.currentLook.set(playerPos.x, playerPos.y + 1.18, playerPos.z - 4);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateTitleFlyover(dt: number) {
    this.flyoverTime += dt;
    const angle = 0.22 + this.flyoverTime * 0.08;
    const radius = 92;
    _desiredPos.set(
      34 + Math.sin(angle) * radius * 0.45,
      86 + Math.sin(this.flyoverTime * 0.28) * 5,
      10 + Math.cos(angle) * radius * 0.65,
    );
    _targetFocus.set(34, 42, -72);

    const k = 1 - Math.exp(-3.0 * dt);
    this.currentPos.lerp(_desiredPos, k);
    this.currentLook.lerp(_targetFocus, k);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    if (Math.abs(this.camera.fov - this.baseFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.baseFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  public updateChase(
    dt: number,
    playerPos: THREE.Vector3,
    playerVel: { x: number; y: number; z: number },
    isSwinging: boolean,
    isZipping: boolean,
    colliderGrid: SpatialHashGrid<AabbCollider>,
    carveInput = 0,
  ) {
    this.shakeClock += dt * 44;
    this.trauma = Math.max(0, this.trauma - dt * 2.4);

    if (isSwinging && Math.abs(carveInput) > 0.05) {
      this.yaw -= carveInput * 0.68 * dt;
    }

    const speed = Math.hypot(playerVel.x, playerVel.y, playerVel.z);
    const diveFactor =
      !isSwinging && !isZipping && playerVel.y < -10
        ? THREE.MathUtils.clamp((-playerVel.y - 10) / 28, 0, 1)
        : 0;
    const chaseDist =
      (isSwinging ? 6.4 : isZipping ? 5.2 : 5.6 + Math.min(1.5, speed * 0.03)) + diveFactor * 1.15;
    const horizontalDist = Math.cos(this.pitch) * chaseDist;
    const verticalOffset =
      Math.sin(this.pitch) * chaseDist -
      (isSwinging && playerVel.y < -3 ? 0.45 : 0) +
      diveFactor * 0.95;

    _targetFocus.set(
      playerPos.x + playerVel.x * 0.08,
      playerPos.y + 1.18 - diveFactor * 0.65,
      playerPos.z + playerVel.z * 0.08,
    );

    _desiredPos.set(
      _targetFocus.x + Math.sin(this.yaw) * horizontalDist,
      Math.max(0.78, _targetFocus.y + verticalOffset),
      _targetFocus.z + Math.cos(this.yaw) * horizontalDist,
    );

    // Analytic zero-GC AABB raycast pull-in from player focus toward desired camera position
    _rayOrigin.copy(_targetFocus);
    _rayDir.subVectors(_desiredPos, _rayOrigin);
    const totalDist = _rayDir.length();
    if (totalDist > 0.05) {
      _rayDir.divideScalar(totalDist);
      const hitDist = colliderGrid.raycastClosestHit(
        _rayOrigin.x,
        _rayOrigin.y,
        _rayOrigin.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        totalDist,
        this.rayScratch,
      );
      if (hitDist < totalDist) {
        const safeDist = Math.max(1.3, hitDist - 0.45);
        _desiredPos.copy(_rayOrigin).addScaledVector(_rayDir, safeDist);
      }
    }

    const posAlpha = 1 - Math.exp(-(isSwinging ? 11.5 : 13.5) * dt);
    const lookAlpha = 1 - Math.exp(-18 * dt);
    this.currentPos.lerp(_desiredPos, posAlpha);
    this.currentLook.lerp(_targetFocus, lookAlpha);

    this.camera.position.copy(this.currentPos);
    if (this.trauma > 0.005 || diveFactor > 0.2) {
      const amp = this.trauma * this.trauma * 0.16;
      const buffetAmp = diveFactor * 0.032;
      this.camera.position.x +=
        Math.sin(this.shakeClock * 1.1) * amp + Math.sin(this.shakeClock * 1.9) * buffetAmp;
      this.camera.position.y +=
        Math.cos(this.shakeClock * 1.37) * amp + Math.cos(this.shakeClock * 2.3) * buffetAmp;
    }
    this.camera.lookAt(this.currentLook);

    // Subtle lateral Dutch roll when carving left/right during swings
    const bankAmount = isSwinging ? Math.min(1, speed / 26) * 0.055 : 0.018;
    this.camera.rotateZ(-carveInput * bankAmount);

    // Dynamic FOV widening during high-speed swings, zips, and terminal-velocity dives
    const targetFov = THREE.MathUtils.clamp(
      this.baseFov +
        Math.max(0, speed - 6) * 0.48 +
        (isZipping ? 7 : 0) +
        diveFactor * 6.5,
      this.baseFov,
      88,
    );
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6.5, dt);
      this.camera.updateProjectionMatrix();
    }
  }
}
