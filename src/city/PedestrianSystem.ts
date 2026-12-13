import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY_BLOCK_SIZE, CITY_GRID_RADIUS, CITY_PITCH } from './CityBuilder';
import type { SignalPhase, VehicleAgent } from './TrafficSystem';

export interface PedestrianAgent {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  yaw: number;
  speed: number;
  walkPhase: number;
  idleTime: number;
  evading: boolean;
  waitingAtCurb: boolean;
  hasBackpack: boolean;
  hasHat: boolean;
  hasPhone: boolean;
  shirtHex: number;
  homeBlockX: number;
  homeBlockZ: number;
}

const SIDEWALK_HALF = CITY_BLOCK_SIZE * 0.5 - 1.6; // ~21.4m

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function createPedestrians(count = 64): PedestrianAgent[] {
  const peds: PedestrianAgent[] = [];
  const shirts = [0x3b82f6, 0xef4444, 0xf59e0b, 0x10b981, 0xec4899, 0x6366f1, 0xf8fafc, 0x475569];

  for (let i = 0; i < count; i++) {
    const bx = ((i % 5) - 2) * CITY_PITCH;
    const bz = ((Math.floor(i / 5) % 5) - 2) * CITY_PITCH;
    const side = i % 4;
    const along = ((i * 19) % 36) - 18;

    let x = bx;
    let z = bz;
    let dirX = 1;
    let dirZ = 0;

    if (side === 0) {
      x = bx + along;
      z = bz + SIDEWALK_HALF;
      dirX = i % 2 === 0 ? 1 : -1;
      dirZ = 0;
    } else if (side === 1) {
      x = bx + along;
      z = bz - SIDEWALK_HALF;
      dirX = i % 2 === 0 ? -1 : 1;
      dirZ = 0;
    } else if (side === 2) {
      x = bx + SIDEWALK_HALF;
      z = bz + along;
      dirX = 0;
      dirZ = i % 2 === 0 ? 1 : -1;
    } else {
      x = bx - SIDEWALK_HALF;
      z = bz + along;
      dirX = 0;
      dirZ = i % 2 === 0 ? -1 : 1;
    }

    peds.push({
      x,
      z,
      dirX,
      dirZ,
      yaw: Math.atan2(dirX, dirZ),
      speed: 1.45 + (i % 4) * 0.22,
      walkPhase: i * 0.9,
      idleTime: i * 0.4,
      evading: false,
      waitingAtCurb: false,
      hasBackpack: i % 3 === 0,
      hasHat: i % 4 === 1,
      hasPhone: i % 5 === 2,
      shirtHex: shirts[i % shirts.length],
      homeBlockX: bx,
      homeBlockZ: bz,
    });
  }
  return peds;
}

export function stepPedestrians(
  peds: PedestrianAgent[],
  vehicles: readonly VehicleAgent[],
  playerPos: { x: number; y: number; z: number },
  playerSpeedKmh: number,
  signal: SignalPhase,
  dt: number,
): void {
  const maxCoord = (CITY_GRID_RADIUS + 0.5) * CITY_PITCH;

  for (let i = 0; i < peds.length; i++) {
    const p = peds[i];
    p.evading = false;
    p.waitingAtCurb = false;
    p.idleTime += dt;

    let moveSpeed = p.speed;

    // 1. Hero proximity evasion (fast web-slinger landing or low swoop)
    if (playerPos.y < 6.5) {
      const dx = p.x - playerPos.x;
      const dz = p.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 49 && (playerSpeedKmh > 25 || distSq < 12)) {
        const dist = Math.sqrt(distSq) || 1;
        p.dirX = dx / dist;
        p.dirZ = dz / dist;
        moveSpeed = 4.35;
        p.evading = true;
      }
    }

    // 2. Vehicle hazard evasion (step clear of close vehicles)
    if (!p.evading) {
      for (let vIdx = 0; vIdx < vehicles.length; vIdx++) {
        const v = vehicles[vIdx];
        const vx = v.axis === 'ns' ? v.laneCoord : v.posAlong;
        const vz = v.axis === 'ns' ? v.posAlong : v.laneCoord;
        const dx = p.x - vx;
        const dz = p.z - vz;
        if (dx * dx + dz * dz < 24) {
          const dist = Math.hypot(dx, dz) || 1;
          p.dirX = dx / dist;
          p.dirZ = dz / dist;
          moveSpeed = 3.9;
          p.evading = true;
          break;
        }
      }
    }

    // 3. Sidewalk navigation, curb signal waiting, and crosswalk crossing
    const nextX = p.x + p.dirX * moveSpeed * dt;
    const nextZ = p.z + p.dirZ * moveSpeed * dt;

    if (!p.evading) {
      const relX = nextX - p.homeBlockX;
      const relZ = nextZ - p.homeBlockZ;

      if (Math.abs(relX) > SIDEWALK_HALF && Math.abs(p.dirX) > 0.5) {
        const wantsCross = i % 3 === 0;
        const ewGreen = signal.ewGreen && !signal.amber;
        if (wantsCross && !ewGreen) {
          // Wait politely on sidewalk curb looking across street until EW green
          p.waitingAtCurb = true;
          moveSpeed = 0;
        } else if (wantsCross && ewGreen) {
          p.homeBlockX += Math.sign(relX) * CITY_PITCH;
        } else {
          p.dirX = 0;
          p.dirZ = relZ >= 0 ? -1 : 1;
        }
      } else if (Math.abs(relZ) > SIDEWALK_HALF && Math.abs(p.dirZ) > 0.5) {
        const wantsCross = i % 3 === 0;
        const nsGreen = signal.nsGreen && !signal.amber;
        if (wantsCross && !nsGreen) {
          p.waitingAtCurb = true;
          moveSpeed = 0;
        } else if (wantsCross && nsGreen) {
          p.homeBlockZ += Math.sign(relZ) * CITY_PITCH;
        } else {
          p.dirZ = 0;
          p.dirX = relX >= 0 ? -1 : 1;
        }
      }
    }

    if (moveSpeed > 0) {
      p.x = Math.max(-maxCoord, Math.min(maxCoord, p.x + p.dirX * moveSpeed * dt));
      p.z = Math.max(-maxCoord, Math.min(maxCoord, p.z + p.dirZ * moveSpeed * dt));
      p.walkPhase += moveSpeed * dt * 3.6;
    }

    // Smooth yaw turn toward travel/look direction
    const targetYaw = Math.atan2(p.dirX, p.dirZ);
    const diff = shortestAngleDiff(p.yaw, targetYaw);
    p.yaw += diff * (1 - Math.exp(-10 * Math.max(dt, 0)));
  }
}

function mergePedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
    if (nonIndexed[i] !== parts[i]) nonIndexed[i].dispose();
  }
  return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

/**
 * Renders articulated multi-part citizen NPCs (head, hair/baseball cap, sunglasses visor,
 * tailored collar/scarf, torso, backpack, 2-joint upper/lower arms with hands, 2-joint
 * thighs/calves with sculpted shoes) via InstancedMesh.
 */
export class PedestrianRenderer {
  public readonly pedestrians: PedestrianAgent[];
  private group = new THREE.Group();
  private torsoMesh: THREE.InstancedMesh;
  private collarMesh: THREE.InstancedMesh;
  private pelvisMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private visorMesh: THREE.InstancedMesh;
  private hairMesh: THREE.InstancedMesh;
  private hatMesh: THREE.InstancedMesh;
  private bagMesh: THREE.InstancedMesh;
  private phoneMesh: THREE.InstancedMesh;
  private upperArmMesh: THREE.InstancedMesh;
  private forearmMesh: THREE.InstancedMesh;
  private thighMesh: THREE.InstancedMesh;
  private calfMesh: THREE.InstancedMesh;
  private shoeMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene, count = 64) {
    this.pedestrians = createPedestrians(count);

    // Sculpted V-taper torso + hip pelvis block + jacket collar/scarf
    const torsoGeo = new THREE.CylinderGeometry(0.195, 0.16, 0.52, 8);
    torsoGeo.scale(1.16, 1, 0.72);
    const torsoMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.7,
      metalness: 0.06,
    });
    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, count);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.frustumCulled = false;

    const collarGeo = new THREE.CylinderGeometry(0.125, 0.17, 0.1, 8);
    collarGeo.scale(1.14, 1, 0.86);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.collarMesh = new THREE.InstancedMesh(collarGeo, collarMat, count);
    this.collarMesh.frustumCulled = false;

    const pelvisGeo = new THREE.CylinderGeometry(0.165, 0.145, 0.18, 8);
    pelvisGeo.scale(1.12, 1, 0.78);
    const legMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.04,
    });
    this.pelvisMesh = new THREE.InstancedMesh(pelvisGeo, legMat, count);
    this.pelvisMesh.frustumCulled = false;

    const headGeo = new THREE.SphereGeometry(0.145, 10, 8);
    headGeo.scale(0.94, 1.06, 0.98);
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.02,
    });
    this.headMesh = new THREE.InstancedMesh(headGeo, skinMat, count);
    this.headMesh.frustumCulled = false;

    // Sleek dark sunglasses / facial visor accent
    const visorGeo = new THREE.BoxGeometry(0.19, 0.048, 0.065);
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.15,
      metalness: 0.75,
    });
    this.visorMesh = new THREE.InstancedMesh(visorGeo, visorMat, count);
    this.visorMesh.frustumCulled = false;

    const hairGeo = new THREE.SphereGeometry(0.153, 8, 6);
    hairGeo.scale(1.0, 0.74, 1.04);
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.04,
    });
    this.hairMesh = new THREE.InstancedMesh(hairGeo, hairMat, count);
    this.hairMesh.frustumCulled = false;

    // Merged Baseball Cap (crown + forward curved visor brim)
    const capCrown = new THREE.CylinderGeometry(0.14, 0.162, 0.1, 10);
    const capBrim = new THREE.BoxGeometry(0.21, 0.024, 0.14);
    capBrim.translate(0, -0.032, 0.13);
    const hatGeo = mergePedParts([capCrown, capBrim]);
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08,
    });
    const hatCount = this.pedestrians.filter((p) => p.hasHat).length;
    this.hatMesh = new THREE.InstancedMesh(hatGeo, hatMat, Math.max(1, hatCount));
    this.hatMesh.frustumCulled = false;

    const bagGeo = new THREE.BoxGeometry(0.24, 0.34, 0.14);
    const bagMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.15,
    });
    const bagCount = this.pedestrians.filter((p) => p.hasBackpack).length;
    this.bagMesh = new THREE.InstancedMesh(bagGeo, bagMat, Math.max(1, bagCount));
    this.bagMesh.frustumCulled = false;

    const phoneGeo = new THREE.BoxGeometry(0.068, 0.125, 0.016);
    const phoneMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    const phoneCount = this.pedestrians.filter((p) => p.hasPhone).length;
    this.phoneMesh = new THREE.InstancedMesh(phoneGeo, phoneMat, Math.max(1, phoneCount));
    this.phoneMesh.frustumCulled = false;

    // 2-segment arms (upper arm + merged forearm & hand sphere)
    const upperArmGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.28, 7);
    upperArmGeo.translate(0, -0.14, 0);
    this.upperArmMesh = new THREE.InstancedMesh(upperArmGeo, torsoMat, count * 2);
    this.upperArmMesh.frustumCulled = false;

    const forearmCyl = new THREE.CylinderGeometry(0.046, 0.036, 0.25, 7);
    forearmCyl.translate(0, -0.125, 0);
    const handSphere = new THREE.SphereGeometry(0.045, 7, 6);
    handSphere.translate(0, -0.265, 0.01);
    const forearmGeo = mergePedParts([forearmCyl, handSphere]);
    this.forearmMesh = new THREE.InstancedMesh(forearmGeo, skinMat, count * 2);
    this.forearmMesh.frustumCulled = false;

    // 2-segment legs (thigh + calf + sculpted sole/toe shoes)
    const thighGeo = new THREE.CylinderGeometry(0.076, 0.062, 0.36, 7);
    thighGeo.translate(0, -0.18, 0);
    this.thighMesh = new THREE.InstancedMesh(thighGeo, legMat, count * 2);
    this.thighMesh.frustumCulled = false;

    const calfGeo = new THREE.CylinderGeometry(0.06, 0.046, 0.35, 7);
    calfGeo.translate(0, -0.175, 0);
    this.calfMesh = new THREE.InstancedMesh(calfGeo, legMat, count * 2);
    this.calfMesh.frustumCulled = false;

    const shoeHeel = new THREE.BoxGeometry(0.11, 0.08, 0.16);
    const shoeToe = new THREE.CylinderGeometry(0.054, 0.056, 0.07, 8);
    shoeToe.translate(0, -0.005, 0.08);
    const shoeGeo = mergePedParts([shoeHeel, shoeToe]);
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.12,
    });
    this.shoeMesh = new THREE.InstancedMesh(shoeGeo, shoeMat, count * 2);
    this.shoeMesh.frustumCulled = false;

    const skinTones = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
    const hairTones = [0x1c1917, 0x451a03, 0x92400e, 0xd97706, 0x334155, 0x1e3a8a];
    const pantTones = [0x1e293b, 0x334155, 0x1e3a8a, 0x475569, 0x3f3f46];
    const collarTones = [0xf8fafc, 0x0f172a, 0xe11d48, 0xf59e0b, 0x0284c7];
    const hatTones = [0xdc2626, 0x2563eb, 0xf59e0b, 0x0f172a];
    const shoeTones = [0xf8fafc, 0x1e293b, 0x78350f, 0x334155];

    let hatIdx = 0;
    for (let i = 0; i < count; i++) {
      const shirtHex = this.pedestrians[i].shirtHex;
      this.color.setHex(shirtHex);
      this.torsoMesh.setColorAt(i, this.color);
      this.upperArmMesh.setColorAt(i * 2, this.color);
      this.upperArmMesh.setColorAt(i * 2 + 1, this.color);

      this.color.setHex(collarTones[(i * 5) % collarTones.length]);
      this.collarMesh.setColorAt(i, this.color);

      this.color.setHex(skinTones[i % skinTones.length]);
      this.headMesh.setColorAt(i, this.color);
      this.forearmMesh.setColorAt(i * 2, this.color);
      this.forearmMesh.setColorAt(i * 2 + 1, this.color);

      this.color.setHex(hairTones[(i * 3) % hairTones.length]);
      this.hairMesh.setColorAt(i, this.color);

      if (this.pedestrians[i].hasHat) {
        this.color.setHex(hatTones[hatIdx % hatTones.length]);
        this.hatMesh.setColorAt(hatIdx++, this.color);
      }

      this.color.setHex(pantTones[(i * 2) % pantTones.length]);
      this.pelvisMesh.setColorAt(i, this.color);
      this.thighMesh.setColorAt(i * 2, this.color);
      this.thighMesh.setColorAt(i * 2 + 1, this.color);
      this.calfMesh.setColorAt(i * 2, this.color);
      this.calfMesh.setColorAt(i * 2 + 1, this.color);

      this.color.setHex(shoeTones[i % shoeTones.length]);
      this.shoeMesh.setColorAt(i * 2, this.color);
      this.shoeMesh.setColorAt(i * 2 + 1, this.color);
    }

    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.collarMesh.instanceColor) this.collarMesh.instanceColor.needsUpdate = true;
    if (this.pelvisMesh.instanceColor) this.pelvisMesh.instanceColor.needsUpdate = true;
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;
    if (this.hairMesh.instanceColor) this.hairMesh.instanceColor.needsUpdate = true;
    if (this.hatMesh.instanceColor) this.hatMesh.instanceColor.needsUpdate = true;
    if (this.upperArmMesh.instanceColor) this.upperArmMesh.instanceColor.needsUpdate = true;
    if (this.forearmMesh.instanceColor) this.forearmMesh.instanceColor.needsUpdate = true;
    if (this.thighMesh.instanceColor) this.thighMesh.instanceColor.needsUpdate = true;
    if (this.calfMesh.instanceColor) this.calfMesh.instanceColor.needsUpdate = true;
    if (this.shoeMesh.instanceColor) this.shoeMesh.instanceColor.needsUpdate = true;

    this.group.add(
      this.torsoMesh,
      this.collarMesh,
      this.pelvisMesh,
      this.headMesh,
      this.visorMesh,
      this.hairMesh,
      this.hatMesh,
      this.bagMesh,
      this.phoneMesh,
      this.upperArmMesh,
      this.forearmMesh,
      this.thighMesh,
      this.calfMesh,
      this.shoeMesh,
    );
    scene.add(this.group);

    this.disposables.push(
      torsoGeo,
      torsoMat,
      collarGeo,
      collarMat,
      pelvisGeo,
      legMat,
      headGeo,
      skinMat,
      visorGeo,
      visorMat,
      hairGeo,
      hairMat,
      hatGeo,
      hatMat,
      bagGeo,
      bagMat,
      phoneGeo,
      phoneMat,
      upperArmGeo,
      forearmGeo,
      thighGeo,
      calfGeo,
      shoeGeo,
      shoeMat,
    );
  }

  public syncInstances() {
    const d = this.dummy;
    let bagIdx = 0;
    let hatIdx = 0;
    let phoneIdx = 0;

    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const yaw = p.yaw;
      const baseY = 0.24;
      const isIdle = p.waitingAtCurb && !p.evading;
      const strideAmp = p.evading ? 0.88 : isIdle ? 0.0 : 0.56;
      const stride = Math.sin(p.walkPhase) * strideAmp;
      const bob = isIdle
        ? Math.sin(p.idleTime * 2.4) * 0.012
        : Math.abs(Math.sin(p.walkPhase)) * (p.evading ? 0.08 : 0.04);
      const lean = p.evading ? 0.24 : isIdle ? 0.0 : 0.06;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      // Pelvis + Torso + Optional Backpack
      d.position.set(p.x, baseY + 0.78 + bob * 0.6, p.z);
      d.rotation.set(lean * 0.4, yaw, 0, 'YXZ');
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.pelvisMesh.setMatrixAt(i, d.matrix);

      d.position.set(p.x, baseY + 1.09 + bob, p.z);
      d.rotation.set(lean, yaw, 0, 'YXZ');
      d.updateMatrix();
      this.torsoMesh.setMatrixAt(i, d.matrix);

      d.position.set(p.x + sinY * 0.03, baseY + 1.35 + bob, p.z + cosY * 0.03);
      d.rotation.set(lean, yaw, 0, 'YXZ');
      d.updateMatrix();
      this.collarMesh.setMatrixAt(i, d.matrix);

      if (p.hasBackpack) {
        const backOff = -0.17;
        d.position.set(p.x + sinY * backOff, baseY + 1.12 + bob, p.z + cosY * backOff);
        d.rotation.set(lean, yaw, 0, 'YXZ');
        d.updateMatrix();
        this.bagMesh.setMatrixAt(bagIdx++, d.matrix);
      }

      // Head + Visor/Sunglasses + Hair/Hat (looks left & right calmly when waiting at crosswalk!)
      const headLookYaw = isIdle ? yaw + Math.sin(p.idleTime * 1.6) * 0.35 : yaw;
      const headY = baseY + 1.51 + bob;
      const headZOff = Math.sin(lean) * 0.24;
      d.position.set(p.x + sinY * headZOff, headY, p.z + cosY * headZOff);
      d.rotation.set(lean * 0.4, headLookYaw, 0, 'YXZ');
      d.updateMatrix();
      this.headMesh.setMatrixAt(i, d.matrix);

      const hCos = Math.cos(headLookYaw);
      const hSin = Math.sin(headLookYaw);
      d.position.set(
        p.x + sinY * headZOff + hSin * 0.118,
        headY + 0.025,
        p.z + cosY * headZOff + hCos * 0.118,
      );
      d.rotation.set(lean * 0.4, headLookYaw, 0, 'YXZ');
      d.updateMatrix();
      this.visorMesh.setMatrixAt(i, d.matrix);

      d.position.set(
        p.x + sinY * headZOff - hSin * 0.02,
        headY + 0.072,
        p.z + cosY * headZOff - hCos * 0.02,
      );
      d.rotation.set(lean * 0.4, headLookYaw, 0, 'YXZ');
      d.updateMatrix();
      this.hairMesh.setMatrixAt(i, d.matrix);

      if (p.hasHat) {
        d.position.set(p.x + sinY * headZOff, headY + 0.145, p.z + cosY * headZOff);
        d.rotation.set(lean * 0.4 - 0.08, headLookYaw, 0, 'YXZ');
        d.updateMatrix();
        this.hatMesh.setMatrixAt(hatIdx++, d.matrix);
      }

      // 2-Segment Articulated Arms (upper arm + bent elbow forearm)
      const shoulderOff = 0.255;
      const shoulderY = baseY + 1.3 + bob;
      const armLenUpper = 0.26;
      const armSides: Array<{ sign: -1 | 1; phaseSign: number; slot: number }> = [
        { sign: -1, phaseSign: -1, slot: i * 2 },
        { sign: 1, phaseSign: 1, slot: i * 2 + 1 },
      ];

      for (let a = 0; a < armSides.length; a++) {
        const { sign, phaseSign, slot } = armSides[a];
        const sx = p.x + sign * cosY * shoulderOff;
        const sz = p.z - sign * sinY * shoulderOff;
        let shPitch = stride * 0.82 * phaseSign;
        let shRoll = sign * 0.09;
        let elBend = isIdle ? -0.18 : -0.35 - Math.max(0, -shPitch) * 0.35;

        if (p.evading) {
          const wave = Math.sin(p.walkPhase * 1.45) * 0.35 * phaseSign;
          shPitch = -2.35 + wave;
          shRoll = sign * 0.34;
          elBend = -0.52;
        } else if (p.hasPhone && sign === 1) {
          // Right hand holds illuminated smartphone near chest while commuting
          shPitch = -0.45;
          shRoll = -0.14;
          elBend = -1.15;
        }

        d.position.set(sx, shoulderY, sz);
        d.rotation.set(shPitch, yaw, shRoll, 'YXZ');
        d.updateMatrix();
        this.upperArmMesh.setMatrixAt(slot, d.matrix);

        // Elbow world position along rotated upper arm (0, -armLenUpper, 0)
        const elbowY = shoulderY - Math.cos(shPitch) * armLenUpper;
        const elbowHoriz = -Math.sin(shPitch) * armLenUpper;
        const ex = sx + sinY * elbowHoriz + sign * cosY * Math.sin(Math.abs(shRoll)) * 0.05;
        const ez = sz + cosY * elbowHoriz - sign * sinY * Math.sin(Math.abs(shRoll)) * 0.05;

        d.position.set(ex, elbowY, ez);
        d.rotation.set(shPitch + elBend, yaw, shRoll * 0.5, 'YXZ');
        d.updateMatrix();
        this.forearmMesh.setMatrixAt(slot, d.matrix);

        if (p.hasPhone && sign === 1) {
          const handPitch = shPitch + elBend;
          const handY = elbowY - Math.cos(handPitch) * 0.25;
          const handHoriz = -Math.sin(handPitch) * 0.25;
          d.position.set(ex + sinY * handHoriz, handY + 0.04, ez + cosY * handHoriz);
          d.rotation.set(-0.55, yaw, 0, 'YXZ');
          d.updateMatrix();
          this.phoneMesh.setMatrixAt(phoneIdx++, d.matrix);
        }
      }

      // 2-Segment Articulated Legs (thigh + knee-bent calf + shoe)
      const hipOff = 0.105;
      const hipY = baseY + 0.71 + bob * 0.4;
      const thighLen = 0.34;
      const calfLen = 0.33;
      const legSides: Array<{ sign: -1 | 1; phaseSign: number; slot: number }> = [
        { sign: -1, phaseSign: 1, slot: i * 2 },
        { sign: 1, phaseSign: -1, slot: i * 2 + 1 },
      ];

      for (let l = 0; l < legSides.length; l++) {
        const { sign, phaseSign, slot } = legSides[l];
        const hx = p.x + sign * cosY * hipOff;
        const hz = p.z - sign * sinY * hipOff;

        const legSwing = stride * phaseSign;
        const thighPitch = legSwing;
        const kneeFlex = isIdle ? 0.04 : Math.max(0.08, -legSwing * 0.72 + 0.25);
        const calfPitch = thighPitch + kneeFlex;

        d.position.set(hx, hipY, hz);
        d.rotation.set(thighPitch, yaw, 0, 'YXZ');
        d.updateMatrix();
        this.thighMesh.setMatrixAt(slot, d.matrix);

        const kneeY = hipY - Math.cos(thighPitch) * thighLen;
        const kneeHoriz = -Math.sin(thighPitch) * thighLen;
        const kx = hx + sinY * kneeHoriz;
        const kz = hz + cosY * kneeHoriz;

        d.position.set(kx, kneeY, kz);
        d.rotation.set(calfPitch, yaw, 0, 'YXZ');
        d.updateMatrix();
        this.calfMesh.setMatrixAt(slot, d.matrix);

        const ankleY = kneeY - Math.cos(calfPitch) * calfLen;
        const ankleHoriz = -Math.sin(calfPitch) * calfLen;
        const ax = kx + sinY * (ankleHoriz + 0.03);
        const az = kz + cosY * (ankleHoriz + 0.03);

        d.position.set(ax, Math.max(baseY + 0.042, ankleY), az);
        d.rotation.set(calfPitch * 0.35, yaw, 0, 'YXZ');
        d.updateMatrix();
        this.shoeMesh.setMatrixAt(slot, d.matrix);
      }
    }

    this.bagMesh.count = bagIdx;
    this.hatMesh.count = hatIdx;
    this.phoneMesh.count = phoneIdx;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.collarMesh.instanceMatrix.needsUpdate = true;
    this.pelvisMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.visorMesh.instanceMatrix.needsUpdate = true;
    this.hairMesh.instanceMatrix.needsUpdate = true;
    this.hatMesh.instanceMatrix.needsUpdate = true;
    this.bagMesh.instanceMatrix.needsUpdate = true;
    this.phoneMesh.instanceMatrix.needsUpdate = true;
    this.upperArmMesh.instanceMatrix.needsUpdate = true;
    this.forearmMesh.instanceMatrix.needsUpdate = true;
    this.thighMesh.instanceMatrix.needsUpdate = true;
    this.calfMesh.instanceMatrix.needsUpdate = true;
    this.shoeMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
