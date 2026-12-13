import * as THREE from 'three';
import type { DataCoreToken, PatrolDrone, RingGate, UpdraftVent } from './CityEvents';

const _dummy = new THREE.Object3D();

export class CityEventsRenderer {
  private group = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  // Ring gates (current active + upcoming preview + passed fade)
  private activeRingMesh: THREE.Mesh;
  private nextRingMesh: THREE.Mesh;
  private beaconMesh: THREE.Mesh;

  // Data Core tokens (18 instanced spinning cores + outer orbital halos)
  private tokenCoreMesh: THREE.InstancedMesh;
  private tokenHaloMesh: THREE.InstancedMesh;

  // Thermal Updraft Turbines (base housings, spinning blades, rising wind rings, thermal glow shafts)
  private ventBaseMesh: THREE.InstancedMesh;
  private ventBladeMesh: THREE.InstancedMesh;
  private ventWindRingMesh: THREE.InstancedMesh;
  private ventGlowMesh: THREE.InstancedMesh;

  // Multi-part composite Patrol Drones (up to 8 pooled 3D groups)
  private droneGroups: Array<{
    root: THREE.Group;
    rotors: THREE.Mesh[];
    eyeMat: THREE.MeshStandardMaterial;
    ringMat: THREE.MeshBasicMaterial;
  }> = [];

  private animClock = 0;

  constructor(scene: THREE.Scene, maxDrones = 8) {
    // 1. Ring Gates
    const activeGeo = new THREE.TorusGeometry(5.5, 0.34, 12, 36);
    const activeMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.45,
    });
    this.activeRingMesh = new THREE.Mesh(activeGeo, activeMat);
    this.activeRingMesh.visible = false;

    const nextGeo = new THREE.TorusGeometry(4.8, 0.2, 10, 28);
    const nextMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.7,
      roughness: 0.3,
    });
    this.nextRingMesh = new THREE.Mesh(nextGeo, nextMat);
    this.nextRingMesh.visible = false;

    const beaconGeo = new THREE.CylinderGeometry(0.18, 0.6, 85, 10, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.beaconMesh.visible = false;

    this.group.add(this.activeRingMesh, this.nextRingMesh, this.beaconMesh);
    this.disposables.push(activeGeo, activeMat, nextGeo, nextMat, beaconGeo, beaconMat);

    // 2. Data Core Tokens (composite crystal + outer ring)
    const coreGeo = new THREE.OctahedronGeometry(0.75, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.65,
    });
    const haloGeo = new THREE.TorusGeometry(1.15, 0.08, 8, 24);
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#a7f3d0',
      emissive: '#34d399',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.8,
    });

    this.tokenCoreMesh = new THREE.InstancedMesh(coreGeo, coreMat, 24);
    this.tokenHaloMesh = new THREE.InstancedMesh(haloGeo, haloMat, 24);
    this.tokenCoreMesh.frustumCulled = false;
    this.tokenHaloMesh.frustumCulled = false;
    this.group.add(this.tokenCoreMesh, this.tokenHaloMesh);
    this.disposables.push(coreGeo, coreMat, haloGeo, haloMat);

    // 2b. Thermal Sky-Launch Updraft Turbines
    const ventBaseGeo = new THREE.TorusGeometry(2.6, 0.26, 8, 24);
    ventBaseGeo.rotateX(Math.PI / 2);
    const ventBaseMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.78,
    });
    const ventBladeGeo = new THREE.BoxGeometry(4.4, 0.08, 0.48);
    const ventBladeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.85,
    });
    const ventWindGeo = new THREE.TorusGeometry(2.15, 0.08, 6, 24);
    ventWindGeo.rotateX(Math.PI / 2);
    const ventWindMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const ventGlowGeo = new THREE.CylinderGeometry(2.2, 2.5, 6.2, 16, 1, true);
    const ventGlowMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.ventBaseMesh = new THREE.InstancedMesh(ventBaseGeo, ventBaseMat, 12);
    this.ventBladeMesh = new THREE.InstancedMesh(ventBladeGeo, ventBladeMat, 12);
    this.ventWindRingMesh = new THREE.InstancedMesh(ventWindGeo, ventWindMat, 24);
    this.ventGlowMesh = new THREE.InstancedMesh(ventGlowGeo, ventGlowMat, 12);
    this.ventBaseMesh.frustumCulled = false;
    this.ventBladeMesh.frustumCulled = false;
    this.ventWindRingMesh.frustumCulled = false;
    this.ventGlowMesh.frustumCulled = false;
    this.group.add(
      this.ventBaseMesh,
      this.ventBladeMesh,
      this.ventWindRingMesh,
      this.ventGlowMesh,
    );
    this.disposables.push(
      ventBaseGeo,
      ventBaseMat,
      ventBladeGeo,
      ventBladeMat,
      ventWindGeo,
      ventWindMat,
      ventGlowGeo,
      ventGlowMat,
    );

    // 3. Sculpted Quad-Ducted Patrol Drones (Hull + Canopy + 4 Arms + 4 Shroud Ducts + Rotors + Tail Fins + Camera Gimbal)
    const hullGeo = new THREE.OctahedronGeometry(0.95, 1);
    hullGeo.scale(1.22, 0.56, 1.42);
    const canopyGeo = new THREE.BoxGeometry(0.75, 0.26, 0.92);
    const armGeo = new THREE.BoxGeometry(2.45, 0.11, 0.15);
    const shroudGeo = new THREE.TorusGeometry(0.46, 0.065, 8, 18);
    shroudGeo.rotateX(Math.PI / 2);
    const rotorGeo = new THREE.BoxGeometry(0.78, 0.04, 0.13);
    const tailFinGeo = new THREE.BoxGeometry(0.08, 0.42, 0.55);
    const gimbalPodGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.26, 10);
    const eyeGeo = new THREE.SphereGeometry(0.26, 10, 8);
    const bellyGlowGeo = new THREE.TorusGeometry(0.55, 0.055, 6, 18);
    bellyGlowGeo.rotateX(Math.PI / 2);
    const lockRingGeo = new THREE.RingGeometry(1.25, 1.48, 24);

    const hullMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.32,
      metalness: 0.82,
    });
    const armMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.42,
      metalness: 0.68,
    });
    const rotorMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.22,
      metalness: 0.88,
    });
    this.disposables.push(
      hullGeo,
      canopyGeo,
      armGeo,
      shroudGeo,
      rotorGeo,
      tailFinGeo,
      gimbalPodGeo,
      eyeGeo,
      bellyGlowGeo,
      lockRingGeo,
      hullMat,
      armMat,
      rotorMat,
    );

    const rotorOffsets: Array<[number, number]> = [
      [-0.88, -0.88],
      [0.88, -0.88],
      [-0.88, 0.88],
      [0.88, 0.88],
    ];

    for (let i = 0; i < maxDrones; i++) {
      const root = new THREE.Group();
      root.visible = false;

      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.castShadow = true;
      const canopy = new THREE.Mesh(canopyGeo, armMat);
      canopy.position.set(0, 0.34, 0.14);
      root.add(hull, canopy);

      const armA = new THREE.Mesh(armGeo, armMat);
      armA.rotation.y = Math.PI / 4;
      const armB = new THREE.Mesh(armGeo, armMat);
      armB.rotation.y = -Math.PI / 4;
      root.add(armA, armB);

      const finL = new THREE.Mesh(tailFinGeo, armMat);
      finL.position.set(-0.34, 0.18, -1.08);
      finL.rotation.z = 0.24;
      const finR = new THREE.Mesh(tailFinGeo, armMat);
      finR.position.set(0.34, 0.18, -1.08);
      finR.rotation.z = -0.24;
      root.add(finL, finR);

      const rotors: THREE.Mesh[] = [];
      for (const [rx, rz] of rotorOffsets) {
        const shroud = new THREE.Mesh(shroudGeo, armMat);
        shroud.position.set(rx, 0.12, rz);
        const rotor = new THREE.Mesh(rotorGeo, rotorMat);
        rotor.position.set(rx, 0.16, rz);
        root.add(shroud, rotor);
        rotors.push(rotor);
      }

      const eyeMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 1.5,
        roughness: 0.15,
      });
      const gimbalPod = new THREE.Mesh(gimbalPodGeo, armMat);
      gimbalPod.position.set(0, -0.28, 0.45);
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(0, -0.32, 0.68);
      const bellyRing = new THREE.Mesh(bellyGlowGeo, eyeMat);
      bellyRing.position.set(0, -0.28, 0);
      root.add(gimbalPod, eye, bellyRing);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const lockRing = new THREE.Mesh(lockRingGeo, ringMat);
      lockRing.rotation.x = -Math.PI / 2;
      lockRing.position.y = -0.45;
      root.add(lockRing);

      this.disposables.push(eyeMat, ringMat);
      this.group.add(root);
      this.droneGroups.push({ root, rotors, eyeMat, ringMat });
    }

    scene.add(this.group);
  }

  public sync(
    rings: RingGate[],
    tokens: DataCoreToken[],
    drones: PatrolDrone[],
    dt: number,
    updrafts: UpdraftVent[] = [],
  ) {
    this.animClock += dt;

    // Sync active & next ring
    let activeIdx = -1;
    for (let i = 0; i < rings.length; i++) {
      if (!rings[i].passed) {
        activeIdx = i;
        break;
      }
    }

    if (activeIdx >= 0) {
      const r = rings[activeIdx];
      this.activeRingMesh.visible = true;
      this.activeRingMesh.position.set(r.x, r.y, r.z);
      this.activeRingMesh.rotation.set(0, r.yaw, this.animClock * 0.8);
      const pulse = 1 + Math.sin(this.animClock * 4.5) * 0.04;
      this.activeRingMesh.scale.set(pulse, pulse, pulse);

      this.beaconMesh.visible = true;
      this.beaconMesh.position.set(r.x, r.y + 42, r.z);

      if (activeIdx + 1 < rings.length) {
        const nr = rings[activeIdx + 1];
        this.nextRingMesh.visible = true;
        this.nextRingMesh.position.set(nr.x, nr.y, nr.z);
        this.nextRingMesh.rotation.set(0, nr.yaw, -this.animClock * 0.5);
      } else {
        this.nextRingMesh.visible = false;
      }
    } else {
      this.activeRingMesh.visible = false;
      this.nextRingMesh.visible = false;
      this.beaconMesh.visible = false;
    }

    // Sync uncollected Data Core tokens
    let tCount = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.collected) continue;
      const bobY = t.y + Math.sin(this.animClock * 2.4 + i * 0.7) * 0.35;

      _dummy.position.set(t.x, bobY, t.z);
      _dummy.rotation.set(0.25, this.animClock * 1.8 + i, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.tokenCoreMesh.setMatrixAt(tCount, _dummy.matrix);

      _dummy.rotation.set(Math.PI * 0.35, this.animClock * -1.4 + i, 0.3);
      _dummy.updateMatrix();
      this.tokenHaloMesh.setMatrixAt(tCount, _dummy.matrix);
      tCount += 1;
    }
    this.tokenCoreMesh.count = tCount;
    this.tokenHaloMesh.count = tCount;
    this.tokenCoreMesh.instanceMatrix.needsUpdate = true;
    this.tokenHaloMesh.instanceMatrix.needsUpdate = true;

    // Sync Thermal Updraft Turbines
    const vCount = Math.min(12, updrafts.length);
    for (let i = 0; i < vCount; i++) {
      const v = updrafts[i];
      _dummy.position.set(v.x, v.y + 0.14, v.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.ventBaseMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(v.x, v.y + 0.12, v.z);
      _dummy.rotation.set(0, this.animClock * 7.5 + i, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.ventBladeMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(v.x, v.y + 3.2, v.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.ventGlowMesh.setMatrixAt(i, _dummy.matrix);

      for (let r = 0; r < 2; r++) {
        const phase = (this.animClock * 1.35 + i * 0.25 + r * 0.5) % 1;
        const ringScale = 0.8 + phase * 0.42;
        _dummy.position.set(v.x, v.y + 0.4 + phase * 5.8, v.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(ringScale, 1, ringScale);
        _dummy.updateMatrix();
        this.ventWindRingMesh.setMatrixAt(i * 2 + r, _dummy.matrix);
      }
    }
    this.ventBaseMesh.count = vCount;
    this.ventBladeMesh.count = vCount;
    this.ventGlowMesh.count = vCount;
    this.ventWindRingMesh.count = vCount * 2;
    this.ventBaseMesh.instanceMatrix.needsUpdate = true;
    this.ventBladeMesh.instanceMatrix.needsUpdate = true;
    this.ventGlowMesh.instanceMatrix.needsUpdate = true;
    this.ventWindRingMesh.instanceMatrix.needsUpdate = true;

    // Sync Patrol Drones
    for (let i = 0; i < this.droneGroups.length; i++) {
      const dg = this.droneGroups[i];
      if (i >= drones.length) {
        dg.root.visible = false;
        continue;
      }
      const d = drones[i];
      if (!d.alive && d.koTimer <= 0) {
        dg.root.visible = false;
        continue;
      }
      dg.root.visible = true;
      dg.root.position.set(d.x, d.y, d.z);
      dg.root.rotation.set(
        d.alive ? 0.12 : (0.65 - d.koTimer) * 5.2,
        d.yaw,
        d.alive ? 0 : (0.65 - d.koTimer) * 3.8,
      );
      for (let r = 0; r < dg.rotors.length; r++) {
        dg.rotors[r].rotation.y += dt * (d.alive ? 26 : 6) * (r % 2 === 0 ? 1 : -1);
      }
      dg.eyeMat.emissiveIntensity = d.alive ? 1.4 + d.telegraphTimer * 2.4 : 0.2;
      dg.ringMat.opacity = d.alive ? d.telegraphTimer * 0.65 : 0;
    }
  }

  public dispose() {
    this.group.parent?.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}
