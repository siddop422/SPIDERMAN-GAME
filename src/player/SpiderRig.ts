import * as THREE from 'three';
import type { CityTextureSet } from '../city/ProceduralTextures';
import { SUIT_CATALOG, type SuitId } from '../game/Progression';

export type HeroAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'swing'
  | 'flip'
  | 'dive'
  | 'webdash'
  | 'wallrun'
  | 'wallcrawl'
  | 'zip'
  | 'perch'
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

export interface RigPoseInput {
  state: HeroAnimState;
  stridePhase: number;
  horizSpeed: number;
  verticalSpeed: number;
  swingHand: 'left' | 'right';
  flipProgress: number; // 0..1
  combatProgress: number; // 0..1
  breathTime: number;
  turnRate: number;
  landingFactor?: number; // 0..1 heavy landing crouch recovery
  trickVariant?: number; // 0..3 cycling aerial trick choreography
  swingVariant?: number; // alternates swing pose emphasis
  dt: number;
}

function createTeardropLensGeometry(
  scaleX: number,
  scaleY: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.42 * scaleX, -0.18 * scaleY);
  s.quadraticCurveTo(0.06 * scaleX, -0.34 * scaleY, 0.46 * scaleX, 0.26 * scaleY);
  s.quadraticCurveTo(0.16 * scaleX, 0.34 * scaleY, -0.24 * scaleX, 0.14 * scaleY);
  s.quadraticCurveTo(-0.46 * scaleX, -0.02 * scaleY, -0.42 * scaleX, -0.18 * scaleY);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.28,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

/**
 * Curves flat lens/rim geometry onto the front ellipsoid surface of the head mask
 * so eyes wrap flush around cheekbones and NEVER protrude past the head silhouette from behind.
 */
function wrapLensToMask(
  geo: THREE.BufferGeometry,
  sideSign: -1 | 1,
  protrusion: number,
) {
  const pos = geo.attributes.position;
  const centerX = sideSign * 0.045;
  const centerY = 0.158;

  // Piecewise radius matching headGeo Lathe profile
  const headLatheRadius = (yVal: number): number => {
    const pts: Array<[number, number]> = [
      [0.0, 0.001],
      [0.026, 0.064],
      [0.082, 0.106],
      [0.145, 0.128],
      [0.21, 0.126],
      [0.262, 0.09],
      [0.28, 0.001],
    ];
    if (yVal <= pts[0][0]) return pts[0][1];
    for (let k = 0; k < pts.length - 1; k++) {
      const [y0, r0] = pts[k];
      const [y1, r1] = pts[k + 1];
      if (yVal <= y1) {
        const t = (yVal - y0) / (y1 - y0);
        return r0 + (r1 - r0) * t;
      }
    }
    return 0.001;
  };

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) * sideSign;
    const ly = pos.getY(i);
    const lz = pos.getZ(i);

    // Heroic brow cant upward toward temple
    const cantAngle = sideSign * 0.25;
    const cosC = Math.cos(cantAngle);
    const sinC = Math.sin(cantAngle);
    const rx = lx * cosC - ly * sinC;
    const ry = lx * sinC + ly * cosC;

    const wx = THREE.MathUtils.clamp(centerX + rx, -0.092, 0.092);
    const wy = THREE.MathUtils.clamp(centerY + ry, 0.088, 0.236);
    const rY = headLatheRadius(wy);
    const rxHead = rY * 0.9;
    const rzHead = rY * 1.08;
    const fracX = Math.min(0.92, Math.abs(wx) / Math.max(0.02, rxHead));
    const surfaceZ = rzHead * Math.sqrt(Math.max(0.04, 1 - fracX * fracX));
    // Project cleanly outward in front of mask surface (-Z) so lenses are bright & never buried
    const wz = -(surfaceZ + protrusion + Math.max(0, lz) * 0.35);

    pos.setXYZ(i, wx, wy, wz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

function createSpiderChestCrestGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.068);
  s.lineTo(0.028, 0.022);
  s.lineTo(0.02, -0.018);
  s.lineTo(0.03, -0.072);
  s.lineTo(0, -0.098);
  s.lineTo(-0.03, -0.072);
  s.lineTo(-0.02, -0.018);
  s.lineTo(-0.028, 0.022);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export class SpiderRig {
  public readonly root = new THREE.Group();
  public readonly pelvis = new THREE.Group();
  public readonly waist = new THREE.Group();
  public readonly chest = new THREE.Group();
  public readonly neck = new THREE.Group();
  public readonly head = new THREE.Group();

  public readonly leftShoulder = new THREE.Group();
  public readonly leftElbow = new THREE.Group();
  public readonly leftWrist = new THREE.Group();

  public readonly rightShoulder = new THREE.Group();
  public readonly rightElbow = new THREE.Group();
  public readonly rightWrist = new THREE.Group();

  public readonly leftHip = new THREE.Group();
  public readonly leftKnee = new THREE.Group();
  public readonly leftAnkle = new THREE.Group();

  public readonly rightHip = new THREE.Group();
  public readonly rightKnee = new THREE.Group();
  public readonly rightAnkle = new THREE.Group();

  private primaryMat: THREE.MeshPhysicalMaterial;
  private maskMat: THREE.MeshPhysicalMaterial;
  private secondaryMat: THREE.MeshPhysicalMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private cuffSteelMat: THREE.MeshStandardMaterial;
  private lensMat: THREE.MeshStandardMaterial;
  private gearGoldMat: THREE.MeshStandardMaterial;
  private gearGlowMat: THREE.MeshStandardMaterial;
  private strikeArcMesh: THREE.Mesh;
  private strikeArcMat: THREE.MeshBasicMaterial;

  // Suit-specific physical 3D hardware attachments
  private vanguardGearGroup = new THREE.Group();
  private waldoArms: Array<{ base: THREE.Group; lower: THREE.Group; sideX: number; upperY: number }> = [];
  private futureGearGroup = new THREE.Group();
  private futureForearmBlades: THREE.Mesh[] = [];
  private scarletGearGroup = new THREE.Group();
  private scarletThighPouches: THREE.Mesh[] = [];
  private stealthGearGroup = new THREE.Group();
  private symbioteGearGroup = new THREE.Group();

  private baseLensIntensity = 0.85;
  private textures: CityTextureSet;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(textures: CityTextureSet) {
    this.textures = textures;

    this.primaryMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.suitCrimsonMap,
      roughness: 0.42,
      metalness: 0.14,
      sheen: 0.45,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#ff8a8a'),
    });
    this.maskMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.suitMaskMap,
      roughness: 0.4,
      metalness: 0.14,
      sheen: 0.48,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#ff8a8a'),
    });
    this.secondaryMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.suitCobaltMap,
      roughness: 0.56,
      metalness: 0.12,
      sheen: 0.35,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#60a5fa'),
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.28,
      metalness: 0.55,
    });
    this.cuffSteelMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.22,
      metalness: 0.88,
    });
    this.lensMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f8fafc',
      emissiveIntensity: 0.85,
      roughness: 0.08,
      metalness: 0.15,
    });
    this.gearGoldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#b45309',
      emissiveIntensity: 0.22,
      roughness: 0.2,
      metalness: 0.9,
    });
    this.gearGlowMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.35,
      roughness: 0.15,
      metalness: 0.35,
    });
    const strikeArcGeo = new THREE.RingGeometry(0.68, 1.14, 24, 1, 0, Math.PI * 0.88);
    this.strikeArcMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.strikeArcMesh = new THREE.Mesh(strikeArcGeo, this.strikeArcMat);
    this.strikeArcMesh.visible = false;
    this.root.add(this.strikeArcMesh);

    this.disposables.push(
      this.primaryMat,
      this.maskMat,
      this.secondaryMat,
      this.accentMat,
      this.cuffSteelMat,
      this.lensMat,
      this.gearGoldMat,
      this.gearGlowMat,
      strikeArcGeo,
      this.strikeArcMat,
    );

    // Hierarchy root (athletic 1.82m hero, grounded cleanly at y = 0)
    this.pelvis.position.set(0, 0.94, 0);
    this.root.add(this.pelvis);

    // 1. Continuous Anatomical Pelvis + Flush Tapered Belt Trim
    const pelvisGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.068, -0.075),
        new THREE.Vector2(0.148, -0.028),
        new THREE.Vector2(0.158, 0.035),
        new THREE.Vector2(0.144, 0.105),
      ],
      20,
    );
    pelvisGeo.scale(1.12, 1, 0.8);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, this.secondaryMat);
    pelvisMesh.castShadow = true;
    this.pelvis.add(pelvisMesh);

    const beltGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.145, 0.062),
        new THREE.Vector2(0.152, 0.076),
        new THREE.Vector2(0.151, 0.095),
        new THREE.Vector2(0.144, 0.108),
      ],
      20,
    );
    beltGeo.scale(1.13, 1, 0.815);
    const beltMesh = new THREE.Mesh(beltGeo, this.primaryMat);

    const buckleGeo = new THREE.OctahedronGeometry(0.024, 0);
    buckleGeo.scale(1.3, 0.85, 0.38);
    const buckleMesh = new THREE.Mesh(buckleGeo, this.accentMat);
    buckleMesh.position.set(0, 0.086, -0.128);
    this.pelvis.add(beltMesh, buckleMesh);

    // Tactical web-fluid cartridge pouches wrapped evenly around waist belt
    const pouchGeo = new THREE.CapsuleGeometry(0.011, 0.026, 3, 6);
    const pouchAngles = [-0.75, -0.45, 0.45, 0.75, Math.PI - 0.52, Math.PI + 0.52];
    for (let i = 0; i < pouchAngles.length; i++) {
      const a = pouchAngles[i];
      const pouch = new THREE.Mesh(pouchGeo, this.cuffSteelMat);
      pouch.position.set(Math.sin(a) * 0.168, 0.084, -Math.cos(a) * 0.126);
      pouch.rotation.z = Math.sin(a) * 0.12;
      this.pelvis.add(pouch);
    }

    // 2. Continuous Sculpted Waist & V-Taper Chest (overlapping radii eliminate seams)
    this.waist.position.set(0, 0.09, 0);
    this.pelvis.add(this.waist);

    const absGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.14, -0.025),
        new THREE.Vector2(0.143, 0.04),
        new THREE.Vector2(0.154, 0.12),
        new THREE.Vector2(0.175, 0.2),
        new THREE.Vector2(0.184, 0.25),
      ],
      20,
    );
    absGeo.scale(1.12, 1, 0.8);
    const absMesh = new THREE.Mesh(absGeo, this.secondaryMat);
    absMesh.castShadow = true;
    this.waist.add(absMesh);

    // Flush crimson front chest-to-waist chevron stripe (strictly proud of absGeo)
    const absPanelGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.146, 0.0),
        new THREE.Vector2(0.16, 0.1),
        new THREE.Vector2(0.181, 0.21),
      ],
      14,
      Math.PI * 0.78,
      Math.PI * 0.44,
    );
    absPanelGeo.scale(1.132, 1, 0.822);
    const absPanelMesh = new THREE.Mesh(absPanelGeo, this.primaryMat);
    this.waist.add(absPanelMesh);

    this.chest.position.set(0, 0.22, 0);
    this.waist.add(this.chest);

    const chestGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.172, -0.02),
        new THREE.Vector2(0.208, 0.08),
        new THREE.Vector2(0.238, 0.19),
        new THREE.Vector2(0.226, 0.26),
        new THREE.Vector2(0.145, 0.3),
        new THREE.Vector2(0.078, 0.322),
      ],
      22,
    );
    chestGeo.scale(1.18, 1, 0.79);
    const chestMesh = new THREE.Mesh(chestGeo, this.primaryMat);
    chestMesh.castShadow = true;
    this.chest.add(chestMesh);

    // Side rib cobalt athletic inserts strictly along the ±X flanks under the arms (zero back z-fighting)
    const sideRibGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.183, 0.0),
        new THREE.Vector2(0.213, 0.08),
        new THREE.Vector2(0.235, 0.16),
      ],
      20,
      Math.PI * 0.41,
      Math.PI * 0.18,
    );
    sideRibGeo.scale(1.184, 1, 0.794);
    const leftRib = new THREE.Mesh(sideRibGeo, this.secondaryMat);
    const rightRib = new THREE.Mesh(sideRibGeo, this.secondaryMat);
    rightRib.rotation.y = Math.PI;
    this.chest.add(leftRib, rightRib);

    // Sculpted trapezius/collar seam ring, dorsal spine ridge & chest pectoral relief plates
    const collarTrimGeo = new THREE.TorusGeometry(0.095, 0.0085, 6, 20);
    collarTrimGeo.rotateX(Math.PI / 2);
    collarTrimGeo.scale(1.16, 1, 0.88);
    const collarTrim = new THREE.Mesh(collarTrimGeo, this.accentMat);
    collarTrim.position.set(0, 0.296, 0);

    const pecPlateGeo = new THREE.SphereGeometry(0.088, 12, 10);
    pecPlateGeo.scale(1.22, 0.72, 0.42);
    const leftPec = new THREE.Mesh(pecPlateGeo, this.primaryMat);
    leftPec.position.set(-0.082, 0.175, -0.145);
    leftPec.rotation.y = 0.24;
    const rightPec = new THREE.Mesh(pecPlateGeo, this.primaryMat);
    rightPec.position.set(0.082, 0.175, -0.145);
    rightPec.rotation.y = -0.24;

    const spineRidgeGeo = new THREE.CapsuleGeometry(0.012, 0.22, 4, 8);
    const spineRidge = new THREE.Mesh(spineRidgeGeo, this.accentMat);
    spineRidge.position.set(0, 0.14, 0.178);
    spineRidge.rotation.x = -0.14;
    this.chest.add(collarTrim, leftPec, rightPec, spineRidge);

    // Curved Flush Spider Emblem + Surface-Projected Legs on Front & Back
    const chestSurfaceZ = (xVal: number, yVal: number): number => {
      // Piecewise match to chestGeo Lathe profile scaled (1.18, 1, 0.79)
      let r = 0.235;
      if (yVal < 0.08) {
        const t = Math.max(0, (yVal + 0.02) / 0.1);
        r = 0.172 + (0.208 - 0.172) * t;
      } else if (yVal < 0.19) {
        const t = (yVal - 0.08) / 0.11;
        r = 0.208 + (0.238 - 0.208) * t;
      } else {
        const t = Math.min(1, (yVal - 0.19) / 0.07);
        r = 0.238 + (0.226 - 0.238) * t;
      }
      const rx = r * 1.18;
      const rz = r * 0.79;
      const frac = Math.min(0.92, Math.abs(xVal) / rx);
      return rz * Math.sqrt(Math.max(0.05, 1 - frac * frac));
    };

    const crestGeo = createSpiderChestCrestGeometry();
    const legSegGeo = new THREE.CapsuleGeometry(0.0058, 0.056, 4, 6);
    const addSpiderEmblem = (zSign: -1 | 1) => {
      const crestZ = zSign * (chestSurfaceZ(0, 0.172) + 0.006);
      const crest = new THREE.Mesh(crestGeo, this.accentMat);
      crest.position.set(0, 0.172, crestZ);
      if (zSign === 1) {
        crest.scale.set(1.15, 1.05, 1);
      }
      this.chest.add(crest);

      for (let s = -1; s <= 1; s += 2) {
        for (let l = 0; l < 4; l++) {
          const leg = new THREE.Mesh(legSegGeo, this.accentMat);
          const isUpper = l < 2;
          const yOff = isUpper ? 0.206 - l * 0.02 : 0.144 - (l - 2) * 0.026;
          const xOff = s * (0.046 + (l % 2) * 0.015);
          const zSurf = zSign * (chestSurfaceZ(xOff, yOff) + 0.004);
          leg.position.set(xOff, yOff, zSurf);
          leg.rotation.z = s * (isUpper ? -0.58 - l * 0.14 : 0.56 + (l - 2) * 0.16);
          leg.rotation.y = -zSign * s * 0.36;
          leg.rotation.x = zSign * (isUpper ? -0.1 : 0.16);
          this.chest.add(leg);
        }
      }
    };
    addSpiderEmblem(-1);
    addSpiderEmblem(1);

    // 3. Tapered Neck & Sculpted Mask Head with Curved Flush Lenses (ZERO side protrusion)
    this.neck.position.set(0, 0.305, 0);
    this.chest.add(this.neck);

    const neckGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.078, -0.012),
        new THREE.Vector2(0.068, 0.045),
        new THREE.Vector2(0.066, 0.122),
      ],
      16,
    );
    const neckMesh = new THREE.Mesh(neckGeo, this.primaryMat);
    this.neck.add(neckMesh);

    this.head.position.set(0, 0.082, 0);
    this.neck.add(this.head);

    const headGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.07, 0.026),
        new THREE.Vector2(0.106, 0.082),
        new THREE.Vector2(0.128, 0.145),
        new THREE.Vector2(0.126, 0.21),
        new THREE.Vector2(0.09, 0.262),
        new THREE.Vector2(0.001, 0.28),
      ],
      24,
    );
    headGeo.scale(0.9, 1.0, 1.08);
    const headMesh = new THREE.Mesh(headGeo, this.maskMat);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    const leftRimGeo = createTeardropLensGeometry(0.1, 0.098, 0.01);
    wrapLensToMask(leftRimGeo, -1, 0.004);
    const leftEyeGeo = createTeardropLensGeometry(0.076, 0.074, 0.01);
    wrapLensToMask(leftEyeGeo, -1, 0.009);

    const rightRimGeo = createTeardropLensGeometry(0.1, 0.098, 0.01);
    wrapLensToMask(rightRimGeo, 1, 0.004);
    const rightEyeGeo = createTeardropLensGeometry(0.076, 0.074, 0.01);
    wrapLensToMask(rightEyeGeo, 1, 0.009);

    const leftRim = new THREE.Mesh(leftRimGeo, this.accentMat);
    const leftEye = new THREE.Mesh(leftEyeGeo, this.lensMat);
    const rightRim = new THREE.Mesh(rightRimGeo, this.accentMat);
    const rightEye = new THREE.Mesh(rightEyeGeo, this.lensMat);
    this.head.add(leftRim, leftEye, rightRim, rightEye);

    // 4. Seamless Muscular Arms + Integrated Web-Shooter Gauntlet + Sculpted Hand
    const shoulderCapGeo = new THREE.SphereGeometry(0.064, 14, 12);
    shoulderCapGeo.scale(1.06, 1.15, 0.96);
    const upperArmGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.048, -0.27),
        new THREE.Vector2(0.059, -0.14),
        new THREE.Vector2(0.061, -0.02),
        new THREE.Vector2(0.055, 0.015),
      ],
      16,
    );
    const elbowCapGeo = new THREE.SphereGeometry(0.049, 12, 10);
    const forearmGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.036, -0.258),
        new THREE.Vector2(0.053, -0.11),
        new THREE.Vector2(0.049, 0.01),
      ],
      16,
    );
    // Flush tapered mechanical web-shooter gauntlet + twin silk canisters + dual nozzles
    const cuffGeo = new THREE.CylinderGeometry(0.044, 0.041, 0.04, 14);
    const nozzleGeo = new THREE.BoxGeometry(0.02, 0.026, 0.02);
    const canisterGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 0.036, 8);
    const palmGeo = new THREE.SphereGeometry(0.038, 10, 8);
    palmGeo.scale(0.84, 1.12, 0.66);
    const fingerRollGeo = new THREE.CapsuleGeometry(0.017, 0.034, 4, 8);
    fingerRollGeo.rotateZ(Math.PI / 2);
    const thumbGeo = new THREE.CapsuleGeometry(0.011, 0.026, 4, 6);

    const buildArm = (
      side: -1 | 1,
      shoulder: THREE.Group,
      elbow: THREE.Group,
      wrist: THREE.Group,
    ) => {
      shoulder.position.set(side * 0.232, 0.244, 0);
      this.chest.add(shoulder);

      const cap = new THREE.Mesh(shoulderCapGeo, this.primaryMat);
      const deltoidPad = new THREE.Mesh(nozzleGeo, this.accentMat);
      deltoidPad.scale.set(1.4, 1.2, 2.2);
      deltoidPad.position.set(side * 0.045, 0.012, 0);
      const upper = new THREE.Mesh(upperArmGeo, this.secondaryMat);
      upper.castShadow = true;
      shoulder.add(cap, deltoidPad, upper);

      elbow.position.set(0, -0.268, 0);
      shoulder.add(elbow);

      const elbowCap = new THREE.Mesh(elbowCapGeo, this.primaryMat);
      const forearm = new THREE.Mesh(forearmGeo, this.primaryMat);
      forearm.castShadow = true;
      const bracerStrip = new THREE.Mesh(nozzleGeo, this.accentMat);
      bracerStrip.scale.set(1.1, 4.5, 0.9);
      bracerStrip.position.set(side * 0.042, -0.13, 0.008);
      elbow.add(elbowCap, forearm, bracerStrip);

      // Future 2099 serrated forearm blade fin
      const talonBlade = new THREE.Mesh(nozzleGeo, this.accentMat);
      talonBlade.scale.set(0.45, 6.2, 2.3);
      talonBlade.position.set(side * 0.056, -0.13, 0.042);
      talonBlade.rotation.x = 0.22;
      talonBlade.visible = false;
      elbow.add(talonBlade);
      this.futureForearmBlades.push(talonBlade);

      wrist.position.set(0, -0.255, 0);
      elbow.add(wrist);

      const cuff = new THREE.Mesh(cuffGeo, this.cuffSteelMat);
      cuff.position.y = 0.026;
      const emitterPlate = new THREE.Mesh(nozzleGeo, this.accentMat);
      emitterPlate.position.set(0, 0.016, -0.041);
      const nozzleBarrel = new THREE.Mesh(canisterGeo, this.cuffSteelMat);
      nozzleBarrel.scale.set(0.58, 0.65, 0.58);
      nozzleBarrel.position.set(0, -0.004, -0.049);
      const emitterCore = new THREE.Mesh(canisterGeo, this.gearGlowMat);
      emitterCore.scale.set(0.75, 0.42, 0.75);
      emitterCore.position.set(0, 0.006, -0.045);
      const canisterL = new THREE.Mesh(canisterGeo, this.cuffSteelMat);
      canisterL.position.set(-0.023, 0.042, -0.036);
      canisterL.rotation.z = 0.14;
      const canisterR = new THREE.Mesh(canisterGeo, this.cuffSteelMat);
      canisterR.position.set(0.023, 0.042, -0.036);
      canisterR.rotation.z = -0.14;
      const palm = new THREE.Mesh(palmGeo, this.primaryMat);
      palm.position.set(0, -0.034, 0);
      const fingers = new THREE.Mesh(fingerRollGeo, this.primaryMat);
      fingers.position.set(0, -0.064, -0.012);
      const thumb = new THREE.Mesh(thumbGeo, this.primaryMat);
      thumb.position.set(-side * 0.026, -0.036, -0.018);
      thumb.rotation.z = side * 0.45;
      wrist.add(
        cuff,
        emitterPlate,
        nozzleBarrel,
        emitterCore,
        canisterL,
        canisterR,
        palm,
        fingers,
        thumb,
      );
    };

    buildArm(-1, this.leftShoulder, this.leftElbow, this.leftWrist);
    buildArm(1, this.rightShoulder, this.rightElbow, this.rightWrist);

    // 5. Seamless Muscular Legs + Kneecap Armor + Shin Guards + Sculpted Athletic Boots with Heel Spurs
    const hipCapGeo = new THREE.SphereGeometry(0.081, 14, 10);
    const thighGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.061, -0.415),
        new THREE.Vector2(0.086, -0.19),
        new THREE.Vector2(0.081, 0.02),
      ],
      16,
    );
    const kneeCapGeo = new THREE.SphereGeometry(0.062, 12, 10);
    const kneePlateGeo = new THREE.BoxGeometry(0.056, 0.062, 0.022);
    const shinGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.043, -0.415),
        new THREE.Vector2(0.068, -0.16),
        new THREE.Vector2(0.064, -0.03),
        new THREE.Vector2(0.061, 0.012),
      ],
      16,
    );
    const bootCuffGeo = new THREE.CylinderGeometry(0.064, 0.061, 0.024, 14);
    const footGeo = new THREE.CapsuleGeometry(0.045, 0.125, 6, 12);
    footGeo.rotateX(Math.PI / 2);
    footGeo.scale(1.04, 0.82, 1.0);
    footGeo.translate(0, -0.038, -0.046);
    const soleGeo = new THREE.BoxGeometry(0.088, 0.022, 0.205);

    const buildLeg = (
      side: -1 | 1,
      hip: THREE.Group,
      knee: THREE.Group,
      ankle: THREE.Group,
    ) => {
      hip.position.set(side * 0.098, -0.035, 0);
      this.pelvis.add(hip);

      const hipCap = new THREE.Mesh(hipCapGeo, this.secondaryMat);
      const thigh = new THREE.Mesh(thighGeo, this.secondaryMat);
      thigh.castShadow = true;
      hip.add(hipCap, thigh);

      // Scarlet Vigilante thigh utility holster pouch
      const thighPouch = new THREE.Mesh(kneePlateGeo, this.accentMat);
      thighPouch.scale.set(1.15, 1.9, 1.8);
      thighPouch.position.set(side * 0.075, -0.17, 0);
      thighPouch.visible = false;
      hip.add(thighPouch);
      this.scarletThighPouches.push(thighPouch);

      knee.position.set(0, -0.415, 0);
      hip.add(knee);

      const kneeCap = new THREE.Mesh(kneeCapGeo, this.primaryMat);
      const kneePlate = new THREE.Mesh(kneePlateGeo, this.accentMat);
      kneePlate.position.set(0, 0.006, -0.058);
      const shin = new THREE.Mesh(shinGeo, this.primaryMat);
      shin.castShadow = true;
      const shinRidge = new THREE.Mesh(kneePlateGeo, this.accentMat);
      shinRidge.scale.set(0.65, 3.2, 0.7);
      shinRidge.position.set(0, -0.17, -0.056);
      const bootCuff = new THREE.Mesh(bootCuffGeo, this.accentMat);
      bootCuff.position.set(0, -0.015, 0);
      knee.add(kneeCap, kneePlate, shin, shinRidge, bootCuff);

      ankle.position.set(0, -0.415, 0);
      knee.add(ankle);

      const boot = new THREE.Mesh(footGeo, this.primaryMat);
      boot.castShadow = true;
      const sole = new THREE.Mesh(soleGeo, this.accentMat);
      sole.position.set(0, -0.072, -0.046);
      const heelSpur = new THREE.Mesh(kneePlateGeo, this.cuffSteelMat);
      heelSpur.scale.set(0.7, 0.55, 0.9);
      heelSpur.position.set(0, -0.036, 0.046);
      ankle.add(boot, sole, heelSpur);
    };

    buildLeg(-1, this.leftHip, this.leftKnee, this.leftAnkle);
    buildLeg(1, this.rightHip, this.rightKnee, this.rightAnkle);

    // 6. Suit-Specific Physical 3D Attachments
    // A. Solar Vanguard (Iron-Spider): Dorsal reactor pack + 4 articulated gold waldoes
    const arcPackGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.06, 12);
    arcPackGeo.rotateX(Math.PI / 2);
    const arcCoreGeo = new THREE.OctahedronGeometry(0.045, 0);
    const waldoUpperGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.44, 8);
    waldoUpperGeo.translate(0, 0.22, 0);
    const waldoLowerGeo = new THREE.CylinderGeometry(0.009, 0.02, 0.52, 8);
    waldoLowerGeo.translate(0, 0.26, 0);

    const arcPack = new THREE.Mesh(arcPackGeo, this.gearGoldMat);
    arcPack.position.set(0, 0.175, 0.185);
    const arcCore = new THREE.Mesh(arcCoreGeo, this.gearGlowMat);
    arcCore.position.set(0, 0.175, 0.215);
    this.vanguardGearGroup.add(arcPack, arcCore);

    const waldoConfigs: Array<{ sideX: number; upperY: number }> = [
      { sideX: -1, upperY: 1 },
      { sideX: 1, upperY: 1 },
      { sideX: -1, upperY: -1 },
      { sideX: 1, upperY: -1 },
    ];
    for (let i = 0; i < waldoConfigs.length; i++) {
      const cfg = waldoConfigs[i];
      const base = new THREE.Group();
      base.position.set(cfg.sideX * 0.085, 0.195 + cfg.upperY * 0.045, 0.195);
      const upperMesh = new THREE.Mesh(waldoUpperGeo, this.gearGoldMat);
      const jointOrb = new THREE.Mesh(arcCoreGeo, this.gearGlowMat);
      jointOrb.scale.set(0.55, 0.55, 0.55);
      jointOrb.position.set(0, 0.44, 0);

      const lower = new THREE.Group();
      lower.position.set(0, 0.44, 0);
      const lowerMesh = new THREE.Mesh(waldoLowerGeo, this.gearGoldMat);
      const tipGlow = new THREE.Mesh(arcCoreGeo, this.gearGlowMat);
      tipGlow.scale.set(0.42, 0.72, 0.42);
      tipGlow.position.set(0, 0.53, 0);
      lower.add(lowerMesh, tipGlow);
      base.add(upperMesh, jointOrb, lower);
      this.vanguardGearGroup.add(base);
      this.waldoArms.push({ base, lower, sideX: cfg.sideX, upperY: cfg.upperY });
    }
    this.vanguardGearGroup.visible = false;
    this.chest.add(this.vanguardGearGroup);

    // B. Future 2099: Glowing chest energy shoulder fins + crest halo
    const fin2099Geo = new THREE.BoxGeometry(0.025, 0.16, 0.14);
    const finL = new THREE.Mesh(fin2099Geo, this.gearGlowMat);
    finL.position.set(-0.18, 0.29, 0.08);
    finL.rotation.set(0.25, 0, 0.35);
    const finR = new THREE.Mesh(fin2099Geo, this.gearGlowMat);
    finR.position.set(0.18, 0.29, 0.08);
    finR.rotation.set(0.25, 0, -0.35);
    this.futureGearGroup.add(finL, finR);
    this.futureGearGroup.visible = false;
    this.chest.add(this.futureGearGroup);

    // C. Scarlet Vigilante: Tactical Crimson Collar Cowl
    const hoodCollarGeo = new THREE.TorusGeometry(0.125, 0.036, 10, 22);
    hoodCollarGeo.rotateX(Math.PI / 2 + 0.18);
    const hoodCowl = new THREE.Mesh(hoodCollarGeo, this.primaryMat);
    hoodCowl.position.set(0, 0.31, 0.02);
    this.scarletGearGroup.add(hoodCowl);
    this.scarletGearGroup.visible = false;
    this.chest.add(this.scarletGearGroup);

    // D. Midnight Stealth: Glowing Emerald Optic Bridge on Head + Shoulder Nodes
    const visorBridgeGeo = new THREE.BoxGeometry(0.13, 0.022, 0.03);
    const visorBridge = new THREE.Mesh(visorBridgeGeo, this.gearGlowMat);
    visorBridge.position.set(0, 0.175, -0.138);
    this.stealthGearGroup.add(visorBridge);
    this.stealthGearGroup.visible = false;
    this.head.add(this.stealthGearGroup);

    // E. Eclipse Symbiote: White Shoulder-Wrap Bio-Tendrils
    const tendrilGeo = new THREE.CapsuleGeometry(0.016, 0.19, 4, 8);
    for (let s = -1; s <= 1; s += 2) {
      const tFront = new THREE.Mesh(tendrilGeo, this.lensMat);
      tFront.position.set(s * 0.135, 0.25, -0.14);
      tFront.rotation.set(0.32, 0, -s * 0.55);
      const tBack = new THREE.Mesh(tendrilGeo, this.lensMat);
      tBack.position.set(s * 0.135, 0.25, 0.14);
      tBack.rotation.set(-0.32, 0, -s * 0.55);
      this.symbioteGearGroup.add(tFront, tBack);
    }
    this.symbioteGearGroup.visible = false;
    this.chest.add(this.symbioteGearGroup);

    this.disposables.push(
      pelvisGeo,
      beltGeo,
      buckleGeo,
      pouchGeo,
      absGeo,
      absPanelGeo,
      chestGeo,
      sideRibGeo,
      collarTrimGeo,
      pecPlateGeo,
      spineRidgeGeo,
      crestGeo,
      legSegGeo,
      neckGeo,
      headGeo,
      leftRimGeo,
      leftEyeGeo,
      rightRimGeo,
      rightEyeGeo,
      shoulderCapGeo,
      upperArmGeo,
      elbowCapGeo,
      forearmGeo,
      cuffGeo,
      nozzleGeo,
      canisterGeo,
      palmGeo,
      fingerRollGeo,
      thumbGeo,
      hipCapGeo,
      thighGeo,
      kneeCapGeo,
      kneePlateGeo,
      shinGeo,
      bootCuffGeo,
      footGeo,
      soleGeo,
      arcPackGeo,
      arcCoreGeo,
      waldoUpperGeo,
      waldoLowerGeo,
      fin2099Geo,
      hoodCollarGeo,
      visorBridgeGeo,
      tendrilGeo,
    );
  }

  public applySuitTheme(suitId: SuitId) {
    const suit = SUIT_CATALOG.find((s) => s.id === suitId) ?? SUIT_CATALOG[0];

    // Toggle suit-specific 3D hardware attachments
    this.vanguardGearGroup.visible = suit.id === 'vanguard';
    this.futureGearGroup.visible = suit.id === 'future2099';
    for (const blade of this.futureForearmBlades) {
      blade.visible = suit.id === 'future2099';
    }
    this.scarletGearGroup.visible = suit.id === 'scarlet';
    for (const pouch of this.scarletThighPouches) {
      pouch.visible = suit.id === 'scarlet';
    }
    this.stealthGearGroup.visible = suit.id === 'stealth';
    this.symbioteGearGroup.visible = suit.id === 'symbiote';

    if (suit.id === 'classic') {
      this.primaryMat.map = this.textures.suitCrimsonMap;
      this.primaryMat.color.setHex(0xffffff);
      this.primaryMat.roughness = 0.4;
      this.primaryMat.metalness = 0.16;
      this.primaryMat.clearcoat = 0;
      this.primaryMat.sheenColor.set('#ff8a8a');

      this.maskMat.map = this.textures.suitMaskMap;
      this.maskMat.color.setHex(0xffffff);
      this.maskMat.roughness = 0.38;
      this.maskMat.metalness = 0.16;

      this.secondaryMat.map = this.textures.suitCobaltMap;
      this.secondaryMat.color.setHex(0xffffff);
      this.secondaryMat.roughness = 0.54;
      this.secondaryMat.metalness = 0.14;
      this.secondaryMat.sheenColor.set('#60a5fa');
    } else if (suit.id === 'vanguard') {
      this.primaryMat.map = this.textures.suitVanguardMap;
      this.primaryMat.color.setHex(0xffffff);
      this.primaryMat.roughness = 0.24;
      this.primaryMat.metalness = 0.65;
      this.primaryMat.clearcoat = 0.4;
      this.primaryMat.sheenColor.set('#fbbf24');

      this.maskMat.map = this.textures.suitMaskVanguardMap;
      this.maskMat.color.setHex(0xffffff);
      this.maskMat.roughness = 0.24;
      this.maskMat.metalness = 0.65;

      this.secondaryMat.map = null;
      this.secondaryMat.color.set('#f59e0b');
      this.secondaryMat.roughness = 0.2;
      this.secondaryMat.metalness = 0.88;
      this.secondaryMat.sheenColor.set('#fef08a');
    } else if (suit.id === 'future2099') {
      this.primaryMat.map = this.textures.suitFutureMap;
      this.primaryMat.color.setHex(0xffffff);
      this.primaryMat.roughness = 0.32;
      this.primaryMat.metalness = 0.45;
      this.primaryMat.clearcoat = 0.2;
      this.primaryMat.sheenColor.set('#ef4444');

      this.maskMat.map = this.textures.suitMaskFutureMap;
      this.maskMat.color.setHex(0xffffff);
      this.maskMat.roughness = 0.32;
      this.maskMat.metalness = 0.45;

      this.secondaryMat.map = this.textures.suitFutureMap;
      this.secondaryMat.color.set('#0f172a');
      this.secondaryMat.roughness = 0.38;
      this.secondaryMat.metalness = 0.35;
      this.secondaryMat.sheenColor.set('#ef4444');
    } else if (suit.id === 'stealth') {
      this.primaryMat.map = this.textures.suitStealthMap;
      this.primaryMat.color.setHex(0xffffff);
      this.primaryMat.roughness = 0.52;
      this.primaryMat.metalness = 0.28;
      this.primaryMat.clearcoat = 0;
      this.primaryMat.sheenColor.set('#10b981');

      this.maskMat.map = this.textures.suitStealthMap;
      this.maskMat.color.setHex(0xffffff);
      this.maskMat.roughness = 0.5;
      this.maskMat.metalness = 0.28;

      this.secondaryMat.map = null;
      this.secondaryMat.color.set('#09090b');
      this.secondaryMat.roughness = 0.56;
      this.secondaryMat.metalness = 0.22;
      this.secondaryMat.sheenColor.set('#10b981');
    } else if (suit.id === 'symbiote') {
      this.primaryMat.map = this.textures.suitSymbioteMap;
      this.primaryMat.color.setHex(0xffffff);
      this.primaryMat.roughness = 0.16;
      this.primaryMat.metalness = 0.24;
      this.primaryMat.clearcoat = 0.75;
      this.primaryMat.sheenColor.set('#ffffff');

      this.maskMat.map = this.textures.suitSymbioteMap;
      this.maskMat.color.setHex(0xffffff);
      this.maskMat.roughness = 0.16;
      this.maskMat.metalness = 0.24;

      this.secondaryMat.map = this.textures.suitSymbioteMap;
      this.secondaryMat.color.set('#18181b');
      this.secondaryMat.roughness = 0.18;
      this.secondaryMat.metalness = 0.22;
      this.secondaryMat.sheenColor.set('#f8fafc');
    } else {
      // Scarlet Vigilante
      this.primaryMat.map = this.textures.suitScarletMap;
      this.primaryMat.color.setHex(0xffffff);
      this.primaryMat.roughness = 0.46;
      this.primaryMat.metalness = 0.14;
      this.primaryMat.clearcoat = 0;
      this.primaryMat.sheenColor.set('#fb7185');

      this.maskMat.map = this.textures.suitMaskMap;
      this.maskMat.color.set('#e11d48');
      this.maskMat.roughness = 0.44;
      this.maskMat.metalness = 0.14;

      this.secondaryMat.map = this.textures.suitCobaltMap;
      this.secondaryMat.color.set('#0284c7');
      this.secondaryMat.roughness = 0.52;
      this.secondaryMat.metalness = 0.18;
      this.secondaryMat.sheenColor.set('#38bdf8');
    }

    this.primaryMat.needsUpdate = true;
    this.maskMat.needsUpdate = true;
    this.secondaryMat.needsUpdate = true;

    this.accentMat.color.set(suit.accentHex);
    this.accentMat.emissive.set(
      suit.id === 'stealth' ? '#10b981' : suit.id === 'future2099' ? '#dc2626' : '#000000',
    );
    this.accentMat.emissiveIntensity =
      suit.id === 'stealth' ? 0.78 : suit.id === 'future2099' ? 0.52 : 0;

    this.baseLensIntensity =
      suit.id === 'stealth' || suit.id === 'future2099' ? 1.45 : 0.88;
    this.lensMat.color.set(suit.eyeHex);
    this.lensMat.emissive.set(suit.eyeHex);
    this.lensMat.emissiveIntensity = this.baseLensIntensity;

    const glowHex =
      suit.id === 'stealth'
        ? '#10b981'
        : suit.id === 'future2099'
          ? '#ef4444'
          : suit.id === 'vanguard'
            ? '#38bdf8'
            : '#e2e8f0';
    this.gearGlowMat.color.set(glowHex);
    this.gearGlowMat.emissive.set(glowHex);

    this.cuffSteelMat.color.set(
      suit.id === 'vanguard' ? '#fbbf24' : suit.id === 'future2099' ? '#dc2626' : '#e2e8f0',
    );
  }

  public updatePose(p: RigPoseInput) {
    const isCombatSnap =
      p.state === 'punch1' ||
      p.state === 'punch2' ||
      p.state === 'kick' ||
      p.state === 'airkick' ||
      p.state === 'uppercut' ||
      p.state === 'webshot' ||
      p.state === 'slam' ||
      p.state === 'dodge' ||
      p.state === 'hurt';
    const k = Math.min(1, 1 - Math.exp(-(isCombatSnap ? 42 : 18) * p.dt));
    const lerp = THREE.MathUtils.lerp;

    let targetPelvisY = 0.94;
    let pelvisPitch = 0;
    let pelvisYaw = 0;
    let pelvisRoll = THREE.MathUtils.clamp(p.turnRate * 0.28, -0.45, 0.45);
    let chestPitch = 0;
    let chestYaw = 0;
    let headPitch = 0;
    let headYaw = 0;

    let lShX = 0.1;
    let lShZ = -0.18;
    let lElX = 0.25;
    let lWrX = 0;

    let rShX = 0.1;
    let rShZ = 0.18;
    let rElX = 0.25;
    let rWrX = 0;

    let lHipX = 0;
    let lKneeX = -0.08;
    let lAnkleX = 0;
    let rHipX = 0;
    let rKneeX = -0.08;
    let rAnkleX = 0;

    this.strikeArcMesh.visible = false;

    const focusBoost =
      p.state === 'dive' ||
      p.state === 'zip' ||
      p.state === 'webdash' ||
      p.state === 'tornado' ||
      p.state === 'uppercut'
        ? 0.44
        : isCombatSnap
          ? 0.26
          : 0;
    this.lensMat.emissiveIntensity = lerp(
      this.lensMat.emissiveIntensity,
      this.baseLensIntensity + focusBoost,
      k,
    );

    if (p.state === 'idle') {
      // Coiled agile superhero ready stance with subtle weight-shift breathing
      const breathe = Math.sin(p.breathTime * 2.3) * 0.025;
      const sway = Math.sin(p.breathTime * 1.15) * 0.04;
      targetPelvisY = 0.85 + breathe * 0.4;
      pelvisPitch = -0.14;
      pelvisYaw = sway;
      chestPitch = -0.18 - breathe;
      chestYaw = -sway * 0.6;
      headPitch = 0.28 + breathe * 0.5;
      headYaw = Math.sin(p.breathTime * 0.9) * 0.18;
      lShX = 0.56 + breathe * 1.2;
      lShZ = -0.34;
      lElX = 1.28;
      lWrX = 0.18;
      rShX = 0.72 + breathe * 1.2;
      rShZ = 0.34;
      rElX = 1.38;
      rWrX = 0.18;
      lHipX = 0.46;
      lKneeX = -0.78;
      lAnkleX = 0.26;
      rHipX = -0.22;
      rKneeX = -0.42;
      rAnkleX = 0.18;
    } else if (p.state === 'perch') {
      targetPelvisY = 0.54;
      const breathe = Math.sin(p.breathTime * 2.5) * 0.025;
      pelvisPitch = -0.42 - breathe;
      pelvisRoll = 0;
      chestPitch = -0.34;
      headPitch = 0.68;
      lHipX = 1.48;
      lKneeX = -2.12;
      lAnkleX = 0.55;
      rHipX = 1.32;
      rKneeX = -1.96;
      rAnkleX = 0.55;
      lShX = 1.02;
      lShZ = -0.36;
      lElX = 0.45;
      lWrX = -0.32;
      rShX = 0.92;
      rShZ = 0.36;
      rElX = 0.52;
      rWrX = -0.32;
    } else if (p.state === 'run') {
      const speedNorm = Math.min(1, p.horizSpeed / 15);
      const swing = Math.sin(p.stridePhase) * (0.98 + speedNorm * 0.52);
      const liftL = Math.max(0, Math.sin(p.stridePhase));
      const liftR = Math.max(0, -Math.sin(p.stridePhase));
      targetPelvisY = 0.87 - Math.abs(Math.cos(p.stridePhase)) * (0.055 + speedNorm * 0.025);
      pelvisPitch = -(0.24 + speedNorm * 0.28);
      pelvisYaw = -swing * 0.12;
      pelvisRoll += Math.sin(p.stridePhase) * 0.11;
      chestPitch = -(0.28 + speedNorm * 0.24);
      chestYaw = swing * 0.34;
      headPitch = 0.42 + speedNorm * 0.08;

      lHipX = swing * 1.18;
      lKneeX = -(0.22 + liftL * 1.18);
      lAnkleX = swing * 0.34 - liftL * 0.22;
      rHipX = -swing * 1.18;
      rKneeX = -(0.22 + liftR * 1.18);
      rAnkleX = -swing * 0.34 - liftR * 0.22;

      lShX = -swing * 1.34 + 0.24;
      lElX = 1.46;
      lShZ = -0.25;
      rShX = swing * 1.34 + 0.24;
      rElX = 1.46;
      rShZ = 0.25;
    } else if (p.state === 'wallrun') {
      const swing = Math.sin(p.stridePhase * 1.25);
      const liftL = Math.max(0, Math.sin(p.stridePhase * 1.25));
      const liftR = Math.max(0, -Math.sin(p.stridePhase * 1.25));
      targetPelvisY = 0.88;
      pelvisPitch = 0.24;
      pelvisRoll = 0;
      chestPitch = -0.2;
      chestYaw = swing * 0.25;
      headPitch = 0.32;

      lHipX = 0.68 + swing * 0.88;
      lKneeX = -(0.35 + liftL * 1.15);
      lAnkleX = swing * 0.28;
      rHipX = 0.68 - swing * 0.88;
      rKneeX = -(0.35 + liftR * 1.15);
      rAnkleX = -swing * 0.28;

      lShX = 1.28 - swing * 1.0;
      lShZ = -0.32;
      lElX = 1.18;
      rShX = 1.28 + swing * 1.0;
      rShZ = 0.32;
      rElX = 1.18;
    } else if (p.state === 'wallcrawl') {
      const activeMove = p.horizSpeed > 0.35 || Math.abs(p.verticalSpeed) > 0.35;
      const crawl = activeMove ? Math.sin(p.stridePhase * 1.05) * 0.62 : 0;
      targetPelvisY = 0.8;
      pelvisPitch = -0.14;
      pelvisRoll = activeMove ? Math.sin(p.stridePhase * 1.05) * 0.12 : 0;
      chestPitch = -0.22;
      chestYaw = -crawl * 0.3;
      headPitch = 0.36;

      lHipX = 1.15 + crawl;
      lKneeX = -(1.55 + Math.max(0, crawl) * 0.45);
      lAnkleX = 0.35;
      rHipX = 1.15 - crawl;
      rKneeX = -(1.55 + Math.max(0, -crawl) * 0.45);
      rAnkleX = 0.35;

      lShX = 1.88 - crawl * 0.95;
      lShZ = -0.74;
      lElX = 0.72 - Math.max(0, -crawl) * 0.4;
      rShX = 1.88 + crawl * 0.95;
      rShZ = 0.74;
      rElX = 0.72 - Math.max(0, crawl) * 0.4;
    } else if (p.state === 'jump') {
      const ascendBlend = THREE.MathUtils.clamp((p.verticalSpeed + 4) / 14, 0, 1);
      pelvisPitch = lerp(-0.34, -0.14, ascendBlend);
      chestPitch = lerp(-0.26, -0.18, ascendBlend);
      headPitch = lerp(0.45, 0.2, ascendBlend);
      lHipX = lerp(0.58, 1.06, ascendBlend);
      lKneeX = lerp(-0.92, -1.62, ascendBlend);
      lAnkleX = -0.45;
      rHipX = lerp(-0.22, -0.46, ascendBlend);
      rKneeX = lerp(-0.62, -0.42, ascendBlend);
      rAnkleX = -0.52;
      lShX = lerp(1.55, 2.34, ascendBlend);
      lShZ = lerp(-0.58, -0.34, ascendBlend);
      lElX = lerp(0.65, 0.32, ascendBlend);
      rShX = lerp(0.95, -0.58, ascendBlend);
      rShZ = lerp(0.56, 0.42, ascendBlend);
      rElX = 0.82;
    } else if (p.state === 'zip') {
      pelvisPitch = -0.78;
      chestPitch = -0.32;
      headPitch = 0.78;
      lHipX = -0.38;
      lKneeX = -1.12;
      lAnkleX = -0.55;
      rHipX = 0.22;
      rKneeX = -0.74;
      rAnkleX = -0.55;
      lShX = 2.68;
      lShZ = -0.12;
      lElX = 0.1;
      lWrX = -0.42;
      rShX = 2.68;
      rShZ = 0.12;
      rElX = 0.1;
      rWrX = -0.42;
    } else if (p.state === 'swing') {
      const arcPhase = THREE.MathUtils.clamp(p.verticalSpeed / 15, -1, 1);
      const speedNorm = Math.min(1, p.horizSpeed / 30);
      const altFlip = (p.swingVariant ?? 0) % 2 === 1;
      pelvisPitch = -(0.66 - arcPhase * 0.36);
      pelvisYaw = THREE.MathUtils.clamp(p.turnRate * 0.14, -0.24, 0.24);
      pelvisRoll = THREE.MathUtils.clamp(p.turnRate * 0.44, -0.62, 0.62);
      chestPitch = -(0.28 - arcPhase * 0.18);
      chestYaw = p.swingHand === 'right' ? -0.14 : 0.14;
      headPitch = 0.62 - arcPhase * 0.2;

      const kneeTuck = 1.24 + arcPhase * 0.56;
      const leadHip = 0.88 + arcPhase * 0.52 + speedNorm * 0.18;
      const leadKnee = -THREE.MathUtils.clamp(kneeTuck + 0.36, 0.55, 2.12);
      const trailHip = -0.12 + arcPhase * 0.44;
      const trailKnee = -THREE.MathUtils.clamp(kneeTuck - 0.52, 0.22, 1.38);

      lHipX = altFlip ? trailHip : leadHip;
      lKneeX = altFlip ? trailKnee : leadKnee;
      lAnkleX = -0.55;
      rHipX = altFlip ? leadHip : trailHip;
      rKneeX = altFlip ? leadKnee : trailKnee;
      rAnkleX = -0.48;

      if (p.swingHand === 'right') {
        rShX = 2.94;
        rShZ = 0.16;
        rElX = 0.06;
        rWrX = -0.35;
        lShX = -0.96 + arcPhase * 0.38;
        lShZ = -0.78;
        lElX = 0.72;
      } else {
        lShX = 2.94;
        lShZ = -0.16;
        lElX = 0.06;
        lWrX = -0.35;
        rShX = -0.96 + arcPhase * 0.38;
        rShZ = 0.78;
        rElX = 0.72;
      }
    } else if (p.state === 'flip') {
      const openOut = Math.max(0, (p.flipProgress - 0.74) / 0.26);
      const variant = (p.trickVariant ?? 0) % 4;
      if (variant === 0) {
        // Front somersault tuck
        pelvisPitch = -(p.flipProgress * Math.PI * 2 + 0.45);
        pelvisYaw = p.flipProgress * 0.45;
        pelvisRoll = 0.14;
      } else if (variant === 1) {
        // Corkscrew spiral twist
        pelvisPitch = -(p.flipProgress * Math.PI * 2 + 0.35);
        pelvisYaw = p.flipProgress * Math.PI * 2;
        pelvisRoll = 0.42;
      } else if (variant === 2) {
        // Spread-eagle layout backflip
        pelvisPitch = p.flipProgress * Math.PI * 2 - 0.3;
        pelvisYaw = 0;
        pelvisRoll = Math.sin(p.flipProgress * Math.PI) * 0.24;
      } else {
        // Web-spin horizontal tornado twist
        pelvisPitch = -0.75 * Math.sin(p.flipProgress * Math.PI);
        pelvisYaw = p.flipProgress * Math.PI * 4;
        pelvisRoll = 0.55;
      }

      const spreadLayout = variant === 2;
      chestPitch = lerp(spreadLayout ? 0.24 : -0.56, -0.18, openOut);
      headPitch = lerp(-0.28, 0.22, openOut);
      lHipX = lerp(spreadLayout ? -0.25 : 1.52, 0.62, openOut);
      lKneeX = lerp(spreadLayout ? -0.35 : -2.08, -0.92, openOut);
      lAnkleX = -0.52;
      rHipX = lerp(spreadLayout ? -0.25 : 1.52, 0.28, openOut);
      rKneeX = lerp(spreadLayout ? -0.35 : -2.08, -0.78, openOut);
      rAnkleX = -0.52;
      lShX = lerp(spreadLayout ? 0.25 : 0.95, 1.85, openOut);
      lShZ = lerp(spreadLayout ? -1.42 : -0.24, -0.68, openOut);
      lElX = lerp(spreadLayout ? 0.22 : 1.55, 0.45, openOut);
      rShX = lerp(spreadLayout ? 0.25 : 0.95, 1.85, openOut);
      rShZ = lerp(spreadLayout ? 1.42 : 0.24, 0.68, openOut);
      rElX = lerp(spreadLayout ? 0.22 : 1.55, 0.45, openOut);
    } else if (p.state === 'dive') {
      // Multi-stage progressive fall-to-bullet dive based on downward speed
      const diveStage = THREE.MathUtils.clamp((-p.verticalSpeed - 6) / 26, 0, 1);
      const flutter = Math.sin(p.breathTime * (16 + diveStage * 12)) * (0.045 + diveStage * 0.04);
      pelvisPitch = lerp(-0.62, -1.42, diveStage);
      pelvisRoll = Math.sin(p.breathTime * 4.5) * 0.08 * (1 - diveStage * 0.4);
      chestPitch = lerp(-0.22, -0.38, diveStage);
      headPitch = lerp(0.58, 1.04, diveStage);
      lHipX = lerp(0.35, -0.28, diveStage) + flutter * 0.55;
      lKneeX = lerp(-0.95, -0.24, diveStage);
      lAnkleX = -0.78;
      rHipX = lerp(-0.15, -0.28, diveStage) - flutter * 0.55;
      rKneeX = lerp(-0.72, -0.24, diveStage);
      rAnkleX = -0.78;
      lShX = lerp(-0.42, -1.24, diveStage) + flutter;
      lShZ = lerp(-1.15, -0.54, diveStage);
      lElX = lerp(0.42, 0.16, diveStage);
      lWrX = 0.28;
      rShX = lerp(-0.42, -1.24, diveStage) - flutter;
      rShZ = lerp(1.15, 0.54, diveStage);
      rElX = lerp(0.42, 0.16, diveStage);
      rWrX = 0.28;
    } else if (p.state === 'punch1') {
      const strike = Math.sin(Math.min(1, p.combatProgress * 1.15) * Math.PI);
      targetPelvisY = 0.84;
      pelvisPitch = -0.26;
      pelvisYaw = -0.44 * strike;
      chestPitch = -0.3;
      chestYaw = -0.62 * strike;
      headPitch = 0.34;
      lShX = 1.88 * strike + 0.32;
      lShZ = -0.14;
      lElX = 0.08;
      rShX = 0.75;
      rShZ = 0.4;
      rElX = 1.65;
      lHipX = 0.58;
      lKneeX = -0.78;
      rHipX = -0.44;
      rKneeX = -0.58;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 1.24, -0.22);
      this.strikeArcMesh.rotation.set(-Math.PI / 2, 0.18, 0.25 + p.combatProgress * 1.1);
      this.strikeArcMat.color.set('#fef08a');
      this.strikeArcMat.opacity = Math.max(0.35, strike * 0.92);
    } else if (p.state === 'punch2') {
      const strike = Math.sin(Math.min(1, p.combatProgress * 1.15) * Math.PI);
      targetPelvisY = 0.82;
      pelvisPitch = -0.3;
      pelvisYaw = 0.52 * strike;
      chestPitch = -0.34;
      chestYaw = 0.72 * strike;
      headPitch = 0.38;
      rShX = 1.94 * strike + 0.3;
      rShZ = 0.18;
      rElX = 0.08;
      lShX = 0.65;
      lShZ = -0.42;
      lElX = 1.65;
      lHipX = -0.44;
      lKneeX = -0.56;
      rHipX = 0.62;
      rKneeX = -0.82;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 1.24, -0.24);
      this.strikeArcMesh.rotation.set(-Math.PI / 2, -0.22, 1.35 - p.combatProgress * 1.2);
      this.strikeArcMat.color.set('#fbbf24');
      this.strikeArcMat.opacity = Math.max(0.35, strike * 0.92);
    } else if (p.state === 'webdash') {
      pelvisPitch = -0.92;
      chestPitch = -0.34;
      headPitch = 0.85;
      lHipX = 0.35;
      lKneeX = -1.25;
      lAnkleX = -0.58;
      rHipX = -0.38;
      rKneeX = -0.42;
      rAnkleX = -0.62;
      lShX = 2.15;
      lShZ = -0.22;
      lElX = 0.12;
      lWrX = -0.42;
      rShX = 2.15;
      rShZ = 0.22;
      rElX = 0.12;
      rWrX = -0.42;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 1.15, -0.45);
      this.strikeArcMesh.rotation.set(0, 0, Math.PI * 0.5);
      this.strikeArcMat.color.set('#38bdf8');
      this.strikeArcMat.opacity = 0.62;
    } else if (p.state === 'kick') {
      const snap = Math.sin(Math.min(1, p.combatProgress * 1.1) * Math.PI);
      targetPelvisY = 1.04 + snap * 0.2;
      pelvisPitch = 0.32 * snap;
      pelvisYaw = p.combatProgress * Math.PI * 2;
      pelvisRoll = 0.44 * snap;
      chestPitch = -0.16;
      headPitch = 0.2;
      rHipX = 1.88 * snap;
      rKneeX = -0.08;
      rAnkleX = -0.48;
      lHipX = -0.35;
      lKneeX = -0.55;
      lShX = 1.25;
      lShZ = -0.85;
      lElX = 0.75;
      rShX = -0.68;
      rShZ = 0.72;
      rElX = 0.65;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 1.12, -0.1);
      this.strikeArcMesh.rotation.set(-Math.PI / 2 + 0.2, 0, p.combatProgress * Math.PI * 2);
      this.strikeArcMat.color.set('#f97316');
      this.strikeArcMat.opacity = Math.max(0.4, snap * 0.95);
    } else if (p.state === 'airkick') {
      const snap = Math.sin(Math.min(1, p.combatProgress * 1.15) * Math.PI);
      targetPelvisY = 1.08;
      pelvisPitch = -0.36;
      pelvisYaw = p.combatProgress * Math.PI * 2.5;
      pelvisRoll = 0.56 * snap;
      chestPitch = -0.24;
      headPitch = 0.35;
      rHipX = 2.05 * snap + 0.25;
      rKneeX = -0.12;
      rAnkleX = -0.58;
      lHipX = 1.12;
      lKneeX = -1.68;
      lAnkleX = -0.35;
      lShX = 1.35;
      lShZ = -0.95;
      lElX = 0.35;
      rShX = -0.85;
      rShZ = 0.88;
      rElX = 0.45;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 1.18, -0.12);
      this.strikeArcMesh.rotation.set(-Math.PI / 2 + 0.35, 0, p.combatProgress * Math.PI * 3);
      this.strikeArcMat.color.set('#fbbf24');
      this.strikeArcMat.opacity = Math.max(0.48, snap * 0.98);
    } else if (p.state === 'uppercut') {
      const rise = Math.sin(Math.min(1, p.combatProgress * 1.1) * Math.PI);
      targetPelvisY = 1.06 + rise * 0.26;
      pelvisPitch = 0.26 * rise;
      pelvisYaw = 0.45 * rise;
      chestPitch = 0.22;
      chestYaw = 0.56 * rise;
      headPitch = 0.14;
      rShX = 2.85 * rise + 0.2;
      rShZ = 0.16;
      rElX = 0.42;
      lShX = -0.55;
      lShZ = -0.52;
      lElX = 1.1;
      lHipX = 0.95;
      lKneeX = -1.42;
      rHipX = -0.32;
      rKneeX = -0.48;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0.16, 1.4, -0.28);
      this.strikeArcMesh.rotation.set(0, Math.PI / 2, -0.6 + p.combatProgress * 1.8);
      this.strikeArcMat.color.set('#38bdf8');
      this.strikeArcMat.opacity = Math.max(0.4, rise * 0.95);
    } else if (p.state === 'webshot') {
      targetPelvisY = 0.86;
      pelvisPitch = -0.2;
      chestPitch = -0.18;
      chestYaw = 0.28;
      headPitch = 0.28;
      rShX = 1.72;
      rShZ = 0.08;
      rElX = 0.08;
      rWrX = -0.52;
      lShX = 1.48;
      lShZ = -0.22;
      lElX = 0.35;
      lWrX = -0.38;
      lHipX = 0.45;
      lKneeX = -0.68;
      rHipX = -0.32;
      rKneeX = -0.42;
    } else if (p.state === 'slam') {
      targetPelvisY = 0.52;
      pelvisPitch = -0.64;
      chestPitch = -0.3;
      headPitch = 0.76;
      lHipX = 1.45;
      lKneeX = -2.12;
      lAnkleX = 0.45;
      rHipX = 1.32;
      rKneeX = -1.98;
      rAnkleX = 0.45;
      rShX = 1.05;
      rShZ = 0.36;
      rElX = 0.2;
      lShX = -0.88;
      lShZ = -0.64;
      lElX = 0.65;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 0.35, 0);
      this.strikeArcMesh.rotation.set(-Math.PI / 2, 0, p.combatProgress * 3);
      this.strikeArcMat.color.set('#38bdf8');
      this.strikeArcMat.opacity = Math.max(0.3, 1 - p.combatProgress * 0.85);
    } else if (p.state === 'tornado') {
      const burst = Math.sin(Math.min(1, p.combatProgress * 1.1) * Math.PI);
      targetPelvisY = 1.05 + burst * 0.25;
      pelvisPitch = -0.22;
      pelvisYaw = p.combatProgress * Math.PI * 4;
      pelvisRoll = 0.28 * burst;
      chestPitch = -0.2;
      headPitch = 0.25;
      lHipX = 1.25 * burst;
      lKneeX = -0.28;
      rHipX = -0.95 * burst;
      rKneeX = -0.45;
      lShX = 1.48;
      lShZ = -1.15;
      lElX = 0.12;
      rShX = 1.48;
      rShZ = 1.15;
      rElX = 0.12;

      this.strikeArcMesh.visible = true;
      this.strikeArcMesh.position.set(0, 1.08, 0);
      this.strikeArcMesh.rotation.set(-Math.PI / 2, 0, p.combatProgress * Math.PI * 4);
      this.strikeArcMat.color.set('#22d3ee');
      this.strikeArcMat.opacity = Math.max(0.42, burst * 0.96);
    } else if (p.state === 'dodge') {
      targetPelvisY = 0.72;
      pelvisPitch = -0.64;
      pelvisRoll = p.combatProgress * Math.PI * 2;
      chestPitch = -0.34;
      headPitch = 0.56;
      lHipX = 1.25;
      lKneeX = -1.85;
      rHipX = 0.95;
      rKneeX = -1.55;
      lShX = -0.75;
      lShZ = -0.68;
      lElX = 0.85;
      rShX = 1.25;
      rShZ = 0.68;
      rElX = 0.75;
    } else if (p.state === 'hurt') {
      targetPelvisY = 0.84;
      pelvisPitch = 0.32;
      chestPitch = 0.36;
      headPitch = -0.28;
      lShX = -0.58;
      lShZ = -0.72;
      lElX = 0.65;
      rShX = -0.58;
      rShZ = 0.72;
      rElX = 0.65;
      lHipX = 0.36;
      lKneeX = -0.55;
      rHipX = -0.22;
      rKneeX = -0.48;
    }

    const landMix = Math.max(0, Math.min(1, p.landingFactor ?? 0));
    if (landMix > 0.02 && (p.state === 'idle' || p.state === 'run')) {
      targetPelvisY = lerp(targetPelvisY, 0.56, landMix);
      pelvisPitch = lerp(pelvisPitch, -0.52, landMix);
      chestPitch = lerp(chestPitch, -0.34, landMix);
      headPitch = lerp(headPitch, 0.62, landMix);
      lHipX = lerp(lHipX, 1.32, landMix);
      lKneeX = lerp(lKneeX, -1.92, landMix);
      lAnkleX = lerp(lAnkleX, 0.48, landMix);
      rHipX = lerp(rHipX, 0.88, landMix);
      rKneeX = lerp(rKneeX, -1.45, landMix);
      rAnkleX = lerp(rAnkleX, 0.38, landMix);
      rShX = lerp(rShX, 1.15, landMix);
      rShZ = lerp(rShZ, 0.25, landMix);
      rElX = lerp(rElX, 0.22, landMix);
      lShX = lerp(lShX, -0.75, landMix);
      lShZ = lerp(lShZ, -0.62, landMix);
      lElX = lerp(lElX, 0.72, landMix);
    }

    this.pelvis.position.y = lerp(this.pelvis.position.y, targetPelvisY, k);

    if (p.state === 'flip') {
      this.pelvis.rotation.x = pelvisPitch;
    } else {
      while (this.pelvis.rotation.x > Math.PI) this.pelvis.rotation.x -= Math.PI * 2;
      while (this.pelvis.rotation.x < -Math.PI) this.pelvis.rotation.x += Math.PI * 2;
      this.pelvis.rotation.x = lerp(this.pelvis.rotation.x, pelvisPitch, k);
    }

    if (p.state === 'kick' || p.state === 'airkick' || p.state === 'flip' || p.state === 'tornado') {
      this.pelvis.rotation.y = pelvisYaw;
    } else {
      while (this.pelvis.rotation.y > Math.PI) this.pelvis.rotation.y -= Math.PI * 2;
      while (this.pelvis.rotation.y < -Math.PI) this.pelvis.rotation.y += Math.PI * 2;
      this.pelvis.rotation.y = lerp(this.pelvis.rotation.y, pelvisYaw, k);
    }

    if (p.state === 'dodge') {
      this.pelvis.rotation.z = pelvisRoll;
    } else {
      while (this.pelvis.rotation.z > Math.PI) this.pelvis.rotation.z -= Math.PI * 2;
      while (this.pelvis.rotation.z < -Math.PI) this.pelvis.rotation.z += Math.PI * 2;
      this.pelvis.rotation.z = lerp(this.pelvis.rotation.z, pelvisRoll, k);
    }

    this.chest.rotation.x = lerp(this.chest.rotation.x, chestPitch, k);
    this.chest.rotation.y = lerp(this.chest.rotation.y, chestYaw, k);
    this.head.rotation.x = lerp(this.head.rotation.x, headPitch, k);
    this.head.rotation.y = lerp(this.head.rotation.y, headYaw, k);

    this.leftShoulder.rotation.x = lerp(this.leftShoulder.rotation.x, lShX, k);
    this.leftShoulder.rotation.z = lerp(this.leftShoulder.rotation.z, lShZ, k);
    this.leftElbow.rotation.x = lerp(this.leftElbow.rotation.x, lElX, k);
    this.leftWrist.rotation.x = lerp(this.leftWrist.rotation.x, lWrX, k);

    this.rightShoulder.rotation.x = lerp(this.rightShoulder.rotation.x, rShX, k);
    this.rightShoulder.rotation.z = lerp(this.rightShoulder.rotation.z, rShZ, k);
    this.rightElbow.rotation.x = lerp(this.rightElbow.rotation.x, rElX, k);
    this.rightWrist.rotation.x = lerp(this.rightWrist.rotation.x, rWrX, k);

    this.leftHip.rotation.x = lerp(this.leftHip.rotation.x, lHipX, k);
    this.leftKnee.rotation.x = lerp(this.leftKnee.rotation.x, lKneeX, k);
    this.leftAnkle.rotation.x = lerp(this.leftAnkle.rotation.x, lAnkleX, k);
    this.rightHip.rotation.x = lerp(this.rightHip.rotation.x, rHipX, k);
    this.rightKnee.rotation.x = lerp(this.rightKnee.rotation.x, rKneeX, k);
    this.rightAnkle.rotation.x = lerp(this.rightAnkle.rotation.x, rAnkleX, k);

    // Animate Solar Vanguard's 4 golden articulated Iron-Spider waldoes when active
    if (this.vanguardGearGroup.visible) {
      const spreadBoost =
        p.state === 'swing' || p.state === 'dive' || p.state === 'flip'
          ? 0.42
          : isCombatSnap
            ? 0.55
            : p.state === 'perch'
              ? 0.28
              : 0;
      for (let i = 0; i < this.waldoArms.length; i++) {
        const w = this.waldoArms[i];
        const idleWave = Math.sin(p.breathTime * 2.4 + i * 1.4) * 0.08;
        const targetBaseZ = -w.sideX * (0.58 + spreadBoost + (w.upperY > 0 ? 0.14 : 0.34) + idleWave);
        const targetBaseX = (w.upperY > 0 ? -0.35 : -0.72) + (isCombatSnap ? -0.45 : 0);
        const targetLowerZ = -w.sideX * (0.92 - spreadBoost * 0.35);
        w.base.rotation.z = lerp(w.base.rotation.z, targetBaseZ, k * 0.75);
        w.base.rotation.x = lerp(w.base.rotation.x, targetBaseX, k * 0.75);
        w.lower.rotation.z = lerp(w.lower.rotation.z, targetLowerZ, k * 0.75);
      }
    }
  }

  public getWristWorldPosition(side: 'left' | 'right', target: THREE.Vector3): THREE.Vector3 {
    const wrist = side === 'left' ? this.leftWrist : this.rightWrist;
    return wrist.getWorldPosition(target);
  }

  public dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
