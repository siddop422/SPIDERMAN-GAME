import * as THREE from 'three';

const POOL_SIZE = 160;
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  baseScale: number;
  stretchY: number;
  colorHex: number;
}

/**
 * Zero-GC pooled InstancedMesh particle ring buffer for landing shockwaves,
 * wall-jump bursts, web-zip sparks, and high-speed wind streaks.
 */
export class ParticlePool {
  private mesh: THREE.InstancedMesh;
  private geo: THREE.DodecahedronGeometry;
  private mat: THREE.MeshBasicMaterial;
  private slots: ParticleSlot[];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.geo = new THREE.DodecahedronGeometry(0.24, 0);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, POOL_SIZE);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.slots = new Array<ParticleSlot>(POOL_SIZE);
    for (let i = 0; i < POOL_SIZE; i++) {
      this.slots[i] = {
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.4,
        baseScale: 1,
        stretchY: 1,
        colorHex: 0xe2e8f0,
      };
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xe2e8f0);
      this.mesh.setColorAt(i, _color);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    baseScale: number,
    stretchY: number,
    colorHex: number,
  ) {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.life = life;
    slot.baseScale = baseScale;
    slot.stretchY = stretchY;
    slot.colorHex = colorHex;
  }

  public emitLandingDust(x: number, y: number, z: number, intensity = 1) {
    const count = Math.min(18, Math.max(6, Math.round(10 * intensity)));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
      const spd = (3.5 + (i % 4) * 1.4) * intensity;
      this.spawn(
        x + Math.cos(ang) * 0.35,
        y + 0.15,
        z + Math.sin(ang) * 0.35,
        Math.cos(ang) * spd,
        1.2 + (i % 3) * 0.8,
        Math.sin(ang) * spd,
        0.38 + (i % 3) * 0.08,
        0.85 * intensity,
        0.7,
        0xcbd5e1,
      );
    }
  }

  public emitWebBurst(x: number, y: number, z: number) {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.spawn(
        x,
        y,
        z,
        Math.cos(ang) * 4.5,
        (i % 2 === 0 ? 1 : -1) * 2.5,
        Math.sin(ang) * 4.5,
        0.26,
        0.55,
        1.0,
        0xf8fafc,
      );
    }
  }

  public emitHitSparks(x: number, y: number, z: number, colorHex = 0xfbbf24, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.35;
      const spd = 4.2 + (i % 4) * 1.9;
      this.spawn(
        x,
        y,
        z,
        Math.cos(ang) * spd,
        1.8 + (i % 3) * 1.7,
        Math.sin(ang) * spd,
        0.26 + (i % 2) * 0.08,
        0.52,
        1.3,
        colorHex,
      );
    }
  }

  public emitGroundSlamRing(x: number, y: number, z: number) {
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const spd = 9.5 + (i % 3) * 2.2;
      this.spawn(
        x + Math.cos(ang) * 0.8,
        y + 0.25,
        z + Math.sin(ang) * 0.8,
        Math.cos(ang) * spd,
        2.4 + (i % 2) * 1.4,
        Math.sin(ang) * spd,
        0.48,
        1.15,
        0.75,
        i % 2 === 0 ? 0xf8fafc : 0x38bdf8,
      );
    }
  }

  public emitWindStreak(
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    intense = false,
  ) {
    const spread = intense ? 0.85 : 0.55;
    const ox = ((this.cursor * 19) % 11 - 5) * spread;
    const oy = ((this.cursor * 13) % 7 - 3) * (intense ? 0.65 : 0.45) + 1.0;
    const oz = ((this.cursor * 23) % 11 - 5) * spread;
    this.spawn(
      px + ox,
      py + oy,
      pz + oz,
      -vx * (intense ? 0.22 : 0.18),
      -vy * (intense ? 0.22 : 0.18),
      -vz * (intense ? 0.22 : 0.18),
      intense ? 0.28 : 0.24,
      intense ? 0.44 : 0.32,
      intense ? 3.4 : 2.4,
      intense ? 0xf8fafc : 0xe0f2fe,
    );
  }

  public update(dt: number) {
    let anyChanged = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const s = this.slots[i];
      if (!s.active) continue;

      anyChanged = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= Math.exp(-3.5 * dt);
      s.vz *= Math.exp(-3.5 * dt);

      const t = s.age / s.life;
      const scale = s.baseScale * (1 - t * 0.85);
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.scale.set(scale, scale * s.stretchY, scale);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);

      _color.setHex(s.colorHex);
      this.mesh.setColorAt(i, _color);
    }

    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
