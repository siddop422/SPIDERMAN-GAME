import * as THREE from 'three';

const SEGMENTS = 40;
const RADIAL = 8;
const MAX_CHAIN_LINKS = 64;
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _side = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _basisMat = new THREE.Matrix4();
const _linkY = new THREE.Vector3();
const _linkX = new THREE.Vector3();
const _linkZ = new THREE.Vector3();

/**
 * Renders a detailed braided twin-filament 3D web cable with interlocking chain links,
 * wrist-shooter muzzle flare during launch, whip-to-taut wave dynamics, and an ornate multi-ring
 * web-splat anchored at the target surface.
 */
export class WebLineRenderer {
  public readonly mesh: THREE.Mesh;
  public readonly filamentMesh: THREE.Mesh;
  public readonly chainLinksMesh: THREE.InstancedMesh;
  public readonly anchorGroup = new THREE.Group();
  public readonly wristFlareMesh: THREE.Mesh;

  private geometry: THREE.BufferGeometry;
  private filamentGeo: THREE.BufferGeometry;
  private chainGeo: THREE.TorusGeometry;
  private chainMat: THREE.MeshStandardMaterial;
  private anchorCoreGeo: THREE.SphereGeometry;
  private anchorRingGeo: THREE.TorusGeometry;
  private anchorSpokeGeo: THREE.CapsuleGeometry;
  private wristFlareGeo: THREE.OctahedronGeometry;
  private wristFlareMat: THREE.MeshBasicMaterial;
  private material: THREE.MeshStandardMaterial;
  private filamentMat: THREE.MeshBasicMaterial;

  private positions: Float32Array;
  private normals: Float32Array;
  private filPositions: Float32Array;
  private filNormals: Float32Array;

  constructor(scene: THREE.Scene) {
    const vertCount = (SEGMENTS + 1) * (RADIAL + 1);
    this.positions = new Float32Array(vertCount * 3);
    this.normals = new Float32Array(vertCount * 3);
    this.filPositions = new Float32Array(vertCount * 3);
    this.filNormals = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    for (let i = 0; i < SEGMENTS; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const a = i * (RADIAL + 1) + j;
        const b = (i + 1) * (RADIAL + 1) + j;
        const c = (i + 1) * (RADIAL + 1) + (j + 1);
        const d = i * (RADIAL + 1) + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    this.geometry.setIndex(indices);

    this.material = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.55,
      roughness: 0.24,
      metalness: 0.18,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.castShadow = false;

    // Secondary spiral tension filament wrapping around the main silk cable
    this.filamentGeo = new THREE.BufferGeometry();
    this.filamentGeo.setAttribute('position', new THREE.BufferAttribute(this.filPositions, 3));
    this.filamentGeo.setAttribute('normal', new THREE.BufferAttribute(this.filNormals, 3));
    this.filamentGeo.setIndex(indices);

    this.filamentMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
    });
    this.filamentMesh = new THREE.Mesh(this.filamentGeo, this.filamentMat);
    this.filamentMesh.frustumCulled = false;
    this.filamentMesh.visible = false;

    // Interlocking chain-link silk rings spaced along the cable
    this.chainGeo = new THREE.TorusGeometry(0.082, 0.026, 6, 12);
    this.chainGeo.scale(0.85, 1.52, 0.85);
    this.chainMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#cbd5e1',
      emissiveIntensity: 0.62,
      roughness: 0.18,
      metalness: 0.35,
    });
    this.chainLinksMesh = new THREE.InstancedMesh(this.chainGeo, this.chainMat, MAX_CHAIN_LINKS);
    this.chainLinksMesh.frustumCulled = false;
    this.chainLinksMesh.visible = false;

    // Multi-spoke ornate starburst + concentric web-splat ring at anchor
    this.anchorCoreGeo = new THREE.SphereGeometry(0.16, 10, 8);
    this.anchorRingGeo = new THREE.TorusGeometry(0.34, 0.022, 6, 18);
    this.anchorSpokeGeo = new THREE.CapsuleGeometry(0.022, 0.54, 3, 6);
    const core = new THREE.Mesh(this.anchorCoreGeo, this.material);
    const webRing = new THREE.Mesh(this.anchorRingGeo, this.chainMat);
    this.anchorGroup.add(core, webRing);
    for (let s = 0; s < 8; s++) {
      const spoke = new THREE.Mesh(this.anchorSpokeGeo, this.chainMat);
      const angle = (s / 8) * Math.PI * 2;
      spoke.rotation.z = angle;
      spoke.position.set(-Math.sin(angle) * 0.25, Math.cos(angle) * 0.25, 0);
      this.anchorGroup.add(spoke);
    }
    this.anchorGroup.visible = false;

    // Wrist launcher muzzle burst flash on initial shoot frame
    this.wristFlareGeo = new THREE.OctahedronGeometry(0.22, 0);
    this.wristFlareMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.wristFlareMesh = new THREE.Mesh(this.wristFlareGeo, this.wristFlareMat);
    this.wristFlareMesh.visible = false;

    scene.add(
      this.mesh,
      this.filamentMesh,
      this.chainLinksMesh,
      this.anchorGroup,
      this.wristFlareMesh,
    );
  }

  public setColor(hex: string) {
    this.material.color.set(hex);
    this.material.emissive.set(hex);
    this.chainMat.color.set(hex);
    this.chainMat.emissive.set(hex);
    this.filamentMat.color.set(hex);
    this.wristFlareMat.color.set(hex);
  }

  public update(active: boolean, wristPos: THREE.Vector3, anchorPos: THREE.Vector3, castAge: number) {
    if (!active) {
      this.mesh.visible = false;
      this.filamentMesh.visible = false;
      this.chainLinksMesh.visible = false;
      this.anchorGroup.visible = false;
      this.wristFlareMesh.visible = false;
      return;
    }

    _dir.subVectors(anchorPos, wristPos);
    const len = _dir.length();
    if (len < 0.05) {
      this.mesh.visible = false;
      this.filamentMesh.visible = false;
      this.chainLinksMesh.visible = false;
      this.anchorGroup.visible = false;
      this.wristFlareMesh.visible = false;
      return;
    }
    _dir.divideScalar(len);

    if (Math.abs(_dir.dot(_up)) > 0.95) {
      _side.set(1, 0, 0).cross(_dir).normalize();
    } else {
      _side.copy(_up).cross(_dir).normalize();
    }
    _binormal.crossVectors(_dir, _side).normalize();

    this.mesh.visible = true;
    this.filamentMesh.visible = true;
    this.chainLinksMesh.visible = true;
    this.anchorGroup.visible = true;
    this.anchorGroup.position.copy(anchorPos);

    // Orient anchor web-splat perpendicular to incoming web strand
    _basisMat.makeBasis(_side, _binormal, _dir);
    this.anchorGroup.quaternion.setFromRotationMatrix(_basisMat);

    const whipEnvelope = Math.max(0, 1 - castAge / 0.16);
    const whipAmp = whipEnvelope * whipEnvelope * Math.min(0.68, len * 0.026);
    const sagAmp = Math.max(0, 1 - castAge / 0.13) * Math.min(0.88, len * 0.032);

    const anchorScale = 0.9 + whipEnvelope * 1.05;
    this.anchorGroup.scale.set(anchorScale, anchorScale, anchorScale);

    // Brief wrist muzzle flare during initial 0.14s launch
    if (castAge < 0.14) {
      this.wristFlareMesh.visible = true;
      this.wristFlareMesh.position.copy(wristPos).addScaledVector(_dir, 0.18);
      const flareScale = (1 - castAge / 0.14) * 1.15;
      this.wristFlareMesh.scale.set(flareScale, flareScale, flareScale * 1.8);
      this.wristFlareMesh.quaternion.setFromRotationMatrix(_basisMat);
      this.wristFlareMat.opacity = (1 - castAge / 0.14) * 0.85;
    } else {
      this.wristFlareMesh.visible = false;
    }

    // 1. Update braided twin-strand cable mesh + spiral outer tension sheath
    let vIdx = 0;
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const arch = Math.sin(t * Math.PI);
      const wave =
        whipAmp > 0.001
          ? Math.sin(t * Math.PI * 3 - castAge * 46) * arch * whipAmp
          : 0;

      const baseRadius = 0.03 + 0.015 * (1 - arch) + whipEnvelope * 0.012;

      _pt
        .copy(wristPos)
        .addScaledVector(_dir, len * t)
        .addScaledVector(_side, wave);
      _pt.y -= arch * sagAmp;

      // Secondary filament spirals gracefully around main cable
      const spiralAngle = t * len * 1.75 - castAge * 14;
      const spiralOffset = 0.058 + whipEnvelope * 0.04;
      const filCenterX =
        _pt.x + (_side.x * Math.cos(spiralAngle) + _binormal.x * Math.sin(spiralAngle)) * spiralOffset;
      const filCenterY =
        _pt.y + (_side.y * Math.cos(spiralAngle) + _binormal.y * Math.sin(spiralAngle)) * spiralOffset;
      const filCenterZ =
        _pt.z + (_side.z * Math.cos(spiralAngle) + _binormal.z * Math.sin(spiralAngle)) * spiralOffset;

      for (let j = 0; j <= RADIAL; j++) {
        const theta = (j / RADIAL) * Math.PI * 2;
        const braid = 1 + 0.34 * Math.sin(theta * 2 + t * len * 4.5);
        const radius = baseRadius * braid;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const nx = _side.x * cosT + _binormal.x * sinT;
        const ny = _side.y * cosT + _binormal.y * sinT;
        const nz = _side.z * cosT + _binormal.z * sinT;

        this.positions[vIdx * 3] = _pt.x + nx * radius;
        this.positions[vIdx * 3 + 1] = _pt.y + ny * radius;
        this.positions[vIdx * 3 + 2] = _pt.z + nz * radius;

        this.normals[vIdx * 3] = nx;
        this.normals[vIdx * 3 + 1] = ny;
        this.normals[vIdx * 3 + 2] = nz;

        const filRadius = 0.016;
        this.filPositions[vIdx * 3] = filCenterX + nx * filRadius;
        this.filPositions[vIdx * 3 + 1] = filCenterY + ny * filRadius;
        this.filPositions[vIdx * 3 + 2] = filCenterZ + nz * filRadius;

        this.filNormals[vIdx * 3] = nx;
        this.filNormals[vIdx * 3 + 1] = ny;
        this.filNormals[vIdx * 3 + 2] = nz;

        vIdx += 1;
      }
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    this.filamentGeo.attributes.position.needsUpdate = true;
    this.filamentGeo.attributes.normal.needsUpdate = true;

    // 2. Update interlocking chain-link silk rings spaced every ~0.8m along the active web
    const linkCount = Math.min(MAX_CHAIN_LINKS, Math.max(6, Math.floor(len / 0.8)));
    this.chainLinksMesh.count = linkCount;

    _linkY.copy(_dir);
    for (let k = 0; k < linkCount; k++) {
      const t = (k + 0.5) / linkCount;
      const arch = Math.sin(t * Math.PI);
      const wave =
        whipAmp > 0.001
          ? Math.sin(t * Math.PI * 3 - castAge * 46) * arch * whipAmp
          : 0;

      _pt
        .copy(wristPos)
        .addScaledVector(_dir, len * t)
        .addScaledVector(_side, wave);
      _pt.y -= arch * sagAmp;

      const twist = (k % 2 === 0 ? 0 : Math.PI * 0.5) + t * 0.4;
      const cTw = Math.cos(twist);
      const sTw = Math.sin(twist);
      _linkX.copy(_side).multiplyScalar(cTw).addScaledVector(_binormal, sTw);
      _linkZ.copy(_binormal).multiplyScalar(cTw).addScaledVector(_side, -sTw);
      _basisMat.makeBasis(_linkX, _linkY, _linkZ);

      _dummy.position.copy(_pt);
      _dummy.quaternion.setFromRotationMatrix(_basisMat);
      const linkScale = 0.94 + whipEnvelope * 0.25;
      _dummy.scale.set(linkScale, linkScale, linkScale);
      _dummy.updateMatrix();
      this.chainLinksMesh.setMatrixAt(k, _dummy.matrix);
    }
    this.chainLinksMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.filamentMesh.parent?.remove(this.filamentMesh);
    this.chainLinksMesh.parent?.remove(this.chainLinksMesh);
    this.anchorGroup.parent?.remove(this.anchorGroup);
    this.wristFlareMesh.parent?.remove(this.wristFlareMesh);
    this.geometry.dispose();
    this.filamentGeo.dispose();
    this.chainGeo.dispose();
    this.chainMat.dispose();
    this.anchorCoreGeo.dispose();
    this.anchorRingGeo.dispose();
    this.anchorSpokeGeo.dispose();
    this.wristFlareGeo.dispose();
    this.wristFlareMat.dispose();
    this.material.dispose();
    this.filamentMat.dispose();
  }
}
