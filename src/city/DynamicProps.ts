import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY_BLOCK_SIZE, CITY_GRID_RADIUS, CITY_PITCH } from './CityBuilder';
import type { VehicleAgent } from './TrafficSystem';

export type PropKind = 'trashbin' | 'bollard' | 'crate';

export interface DynamicProp {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angVelX: number;
  angVelZ: number;
  baseY: number;
  radius: number;
  sleeping: boolean;
}

export function createStreetProps(): DynamicProp[] {
  const props: DynamicProp[] = [];
  const edge = CITY_BLOCK_SIZE * 0.5 - 1.3; // outer sidewalk edge ~21.7m
  const baseY = 0.24;

  for (let gx = -CITY_GRID_RADIUS; gx <= CITY_GRID_RADIUS; gx++) {
    for (let gz = -CITY_GRID_RADIUS; gz <= CITY_GRID_RADIUS; gz++) {
      const cx = gx * CITY_PITCH;
      const cz = gz * CITY_PITCH;
      const seed = Math.abs(gx * 7 + gz * 13);

      // Corner bollards & sidewalk trash bins/crates
      const corners: Array<[number, number, PropKind]> = [
        [cx - edge, cz - edge + 4.5, 'trashbin'],
        [cx + edge, cz + edge - 4.5, seed % 2 === 0 ? 'crate' : 'trashbin'],
        [cx + edge, cz - edge + 2.2, 'bollard'],
        [cx - edge, cz + edge - 2.2, 'bollard'],
      ];

      // Add extra avenue-facing props along main hero avenue (x ~ 12..56)
      if (gx === 0 || gx === 1) {
        corners.push([
          cx + (gx === 0 ? edge : -edge),
          cz + ((gz % 2 === 0) ? -6 : 6),
          'trashbin',
        ]);
      }

      for (let i = 0; i < corners.length; i++) {
        const [px, pz, kind] = corners[i];
        props.push({
          kind,
          x: px,
          y: baseY,
          z: pz,
          vx: 0,
          vy: 0,
          vz: 0,
          rotX: 0,
          rotY: (seed + i) * 0.6,
          rotZ: 0,
          angVelX: 0,
          angVelZ: 0,
          baseY,
          radius: kind === 'crate' ? 0.55 : kind === 'trashbin' ? 0.42 : 0.25,
          sleeping: true,
        });
      }
    }
  }

  return props;
}

export function applyShockwaveToProps(
  props: DynamicProp[],
  originX: number,
  originY: number,
  originZ: number,
  radius: number,
  strength: number,
): number {
  let affected = 0;
  const rSq = radius * radius;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const dy = p.y - originY;
    if (Math.abs(dy) > 4.5) continue;

    const dx = p.x - originX;
    const dz = p.z - originZ;
    const dSq = dx * dx + dz * dz;
    if (dSq > rSq || dSq < 1e-4) continue;

    const dist = Math.sqrt(dSq);
    const falloff = 1 - dist / radius;
    const imp = strength * falloff;
    p.vx += (dx / dist) * imp;
    p.vz += (dz / dist) * imp;
    p.vy = Math.max(p.vy, 2.5 + imp * 0.55);
    p.angVelX += (dz / dist) * imp * 1.4;
    p.angVelZ -= (dx / dist) * imp * 1.4;
    p.sleeping = false;
    affected += 1;
  }
  return affected;
}

export function stepDynamicProps(
  props: DynamicProp[],
  playerPos: { x: number; y: number; z: number },
  playerVel: { x: number; y: number; z: number },
  vehicles: readonly VehicleAgent[],
  dt: number,
): boolean {
  let anyActive = false;
  const pSpeed = Math.hypot(playerVel.x, playerVel.z);

  for (let i = 0; i < props.length; i++) {
    const p = props[i];

    // 1. Player collision impulse
    if (playerPos.y < p.y + 1.6 && playerPos.y + 1.8 > p.y) {
      const dx = p.x - playerPos.x;
      const dz = p.z - playerPos.z;
      const hitRad = p.radius + 0.58;
      const dSq = dx * dx + dz * dz;
      if (dSq < hitRad * hitRad) {
        const dist = Math.sqrt(dSq) || 0.1;
        const nx = dx / dist;
        const nz = dz / dist;
        const kick = Math.max(5.5, pSpeed * 0.85);
        p.vx = nx * kick + playerVel.x * 0.35;
        p.vz = nz * kick + playerVel.z * 0.35;
        p.vy = Math.max(p.vy, 3.2 + kick * 0.28);
        p.angVelX += nz * kick * 1.3;
        p.angVelZ -= nx * kick * 1.3;
        p.sleeping = false;
      }
    }

    // 2. Vehicle near-pass bump (if a prop rolled onto street)
    if (!p.sleeping && p.y < 1.8) {
      for (let vIdx = 0; vIdx < vehicles.length; vIdx++) {
        const v = vehicles[vIdx];
        if (v.speed < 1.5) continue;
        const vx = v.axis === 'ns' ? v.laneCoord : v.posAlong;
        const vz = v.axis === 'ns' ? v.posAlong : v.laneCoord;
        const dx = p.x - vx;
        const dz = p.z - vz;
        if (dx * dx + dz * dz < 4.8) {
          const dist = Math.hypot(dx, dz) || 0.2;
          p.vx += (dx / dist) * v.speed * 0.8;
          p.vz += (dz / dist) * v.speed * 0.8;
          p.vy = Math.max(p.vy, 3.5);
          p.angVelX += 6;
        }
      }
    }

    if (p.sleeping) continue;
    anyActive = true;

    p.vy -= 24 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.rotX += p.angVelX * dt;
    p.rotZ += p.angVelZ * dt;

    // Ground bounce & friction
    const floorY = p.baseY;
    if (p.y <= floorY) {
      p.y = floorY;
      if (p.vy < -2.2) {
        p.vy = -p.vy * 0.38;
      } else {
        p.vy = 0;
      }
      const damp = Math.exp(-7.5 * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.angVelX *= damp;
      p.angVelZ *= damp;

      if (Math.hypot(p.vx, p.vz) < 0.08 && Math.abs(p.vy) < 0.08) {
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.angVelX = 0;
        p.angVelZ = 0;
        p.sleeping = true;
      }
    }
  }

  return anyActive;
}

function mergePropParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
    if (nonIndexed[i] !== parts[i]) nonIndexed[i].dispose();
  }
  return merged ?? new THREE.BoxGeometry(0.4, 0.4, 0.4);
}

export class DynamicPropsRenderer {
  public readonly props: DynamicProp[];
  private group = new THREE.Group();
  private binMesh: THREE.InstancedMesh;
  private bollardMesh: THREE.InstancedMesh;
  private crateMesh: THREE.InstancedMesh;
  private binIndices: number[] = [];
  private bollardIndices: number[] = [];
  private crateIndices: number[] = [];
  private dummy = new THREE.Object3D();
  private hadActiveLastFrame = true;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    this.props = createStreetProps();
    for (let i = 0; i < this.props.length; i++) {
      const k = this.props[i].kind;
      if (k === 'trashbin') this.binIndices.push(i);
      else if (k === 'bollard') this.bollardIndices.push(i);
      else this.crateIndices.push(i);
    }

    const binBase = new THREE.CylinderGeometry(0.28, 0.31, 0.08, 12);
    binBase.translate(0, 0.04, 0);
    const binBody = new THREE.CylinderGeometry(0.32, 0.27, 0.72, 12);
    binBody.translate(0, 0.44, 0);
    const binCollar = new THREE.CylinderGeometry(0.35, 0.35, 0.09, 12);
    binCollar.translate(0, 0.82, 0);
    const binDome = new THREE.SphereGeometry(0.31, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
    binDome.scale(1, 0.65, 1);
    binDome.translate(0, 0.86, 0);
    const binGeo = mergePropParts([binBase, binBody, binCollar, binDome]);
    const binMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.42,
      metalness: 0.68,
    });
    this.binMesh = new THREE.InstancedMesh(binGeo, binMat, Math.max(1, this.binIndices.length));
    this.binMesh.frustumCulled = false;

    const bollardBase = new THREE.CylinderGeometry(0.16, 0.18, 0.07, 10);
    bollardBase.translate(0, 0.035, 0);
    const bollardPost = new THREE.CylinderGeometry(0.105, 0.13, 0.72, 10);
    bollardPost.translate(0, 0.42, 0);
    const bollardBand = new THREE.CylinderGeometry(0.118, 0.118, 0.11, 10);
    bollardBand.translate(0, 0.62, 0);
    const bollardDome = new THREE.SphereGeometry(0.105, 10, 6);
    bollardDome.translate(0, 0.78, 0);
    const bollardGeo = mergePropParts([bollardBase, bollardPost, bollardBand, bollardDome]);
    const bollardMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.32,
      metalness: 0.34,
    });
    this.bollardMesh = new THREE.InstancedMesh(
      bollardGeo,
      bollardMat,
      Math.max(1, this.bollardIndices.length),
    );
    this.bollardMesh.frustumCulled = false;

    const crateBase = new THREE.BoxGeometry(0.78, 0.08, 0.66);
    crateBase.translate(0, 0.04, 0);
    const crateBody = new THREE.BoxGeometry(0.72, 0.62, 0.58);
    crateBody.translate(0, 0.38, 0);
    const crateLid = new THREE.BoxGeometry(0.8, 0.1, 0.68);
    crateLid.translate(0, 0.72, 0);
    const crateBrace = new THREE.BoxGeometry(0.76, 0.56, 0.08);
    crateBrace.translate(0, 0.38, 0);
    const crateGeo = mergePropParts([crateBase, crateBody, crateLid, crateBrace]);
    const crateMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.48,
      metalness: 0.28,
    });
    this.crateMesh = new THREE.InstancedMesh(
      crateGeo,
      crateMat,
      Math.max(1, this.crateIndices.length),
    );
    this.crateMesh.frustumCulled = false;

    this.group.add(this.binMesh, this.bollardMesh, this.crateMesh);
    scene.add(this.group);
    this.disposables.push(binGeo, binMat, bollardGeo, bollardMat, crateGeo, crateMat);
    this.syncInstances(true);
  }

  public syncInstances(force = false, knownActive?: boolean) {
    if (!force && knownActive !== undefined) {
      if (!knownActive && !this.hadActiveLastFrame) {
        return;
      }
      this.hadActiveLastFrame = knownActive;
    } else if (!force) {
      let dirty = false;
      for (let i = 0; i < this.props.length; i++) {
        if (!this.props[i].sleeping) {
          dirty = true;
          break;
        }
      }
      if (!dirty && !this.hadActiveLastFrame) return;
      this.hadActiveLastFrame = dirty;
    }

    const d = this.dummy;
    const updateBatch = (indices: number[], mesh: THREE.InstancedMesh) => {
      for (let i = 0; i < indices.length; i++) {
        const p = this.props[indices[i]];
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(p.rotX, p.rotY, p.rotZ);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    updateBatch(this.binIndices, this.binMesh);
    updateBatch(this.bollardIndices, this.bollardMesh);
    updateBatch(this.crateIndices, this.crateMesh);
  }

  public dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
