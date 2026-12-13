import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CombatEnemy, WebProjectile } from './CombatSystem';

interface EnemyVisualRig {
  root: THREE.Group;
  upperBody: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  shieldPlate: THREE.Group;
  jetPack: THREE.Mesh;
  rifle: THREE.Group;
  wristBlade: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  webWrap: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  laserBeam: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpFillMat: THREE.MeshBasicMaterial;
}

const _dummy = new THREE.Object3D();

function mergeEnemyParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
    if (nonIndexed[i] !== parts[i]) nonIndexed[i].dispose();
  }
  return merged ?? new THREE.BoxGeometry(0.2, 0.2, 0.2);
}

/**
 * Renders Cyber-Armored Enforcer Exo-Troopers with Lathe-contoured armor,
 * V-visor helmets + dual antenna crests, thruster packs, Bruiser hex riot shields,
 * Striker wrist plasma blades, Gunner multi-barrel rail-carbines, telegraphs, and HP bars.
 */
export class CombatRenderer {
  private group = new THREE.Group();
  private enemyRigs: EnemyVisualRig[] = [];
  private projMesh: THREE.InstancedMesh;
  private disposables: Array<{ dispose: () => void }> = [];
  private clock = 0;

  constructor(scene: THREE.Scene, maxEnemies = 10, maxProjectiles = 32) {
    // Sculpted Lathe armored torso + waist harness
    const torsoCore = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.16, -0.34),
        new THREE.Vector2(0.2, -0.1),
        new THREE.Vector2(0.3, 0.14),
        new THREE.Vector2(0.28, 0.29),
        new THREE.Vector2(0.14, 0.36),
      ],
      14,
    );
    torsoCore.scale(1.18, 1, 0.76);
    const beltRing = new THREE.CylinderGeometry(0.21, 0.22, 0.11, 12);
    beltRing.scale(1.16, 1, 0.8);
    beltRing.translate(0, -0.27, 0);
    const torsoGeo = mergeEnemyParts([torsoCore, beltRing]);

    // Beveled pectoral armor + spine ribs
    const pecL = new THREE.BoxGeometry(0.21, 0.26, 0.13);
    pecL.rotateY(0.18);
    pecL.translate(-0.11, 0.1, 0.18);
    const pecR = new THREE.BoxGeometry(0.21, 0.26, 0.13);
    pecR.rotateY(-0.18);
    pecR.translate(0.11, 0.1, 0.18);
    const collarBar = new THREE.BoxGeometry(0.38, 0.08, 0.24);
    collarBar.translate(0, 0.28, 0.02);
    const chestPlateGeo = mergeEnemyParts([pecL, pecR, collarBar]);

    const coreGeo = new THREE.OctahedronGeometry(0.095, 1);

    // Sculpted multi-tiered angular shoulder pauldrons
    const pauldronBase = new THREE.CylinderGeometry(0.14, 0.18, 0.17, 8);
    pauldronBase.rotateZ(0.22);
    const pauldronFin = new THREE.BoxGeometry(0.16, 0.06, 0.24);
    pauldronFin.rotateZ(0.32);
    pauldronFin.translate(0.03, 0.09, 0);
    const pauldronGeo = mergeEnemyParts([pauldronBase, pauldronFin]);

    // Cyber-armored V-visor helmet + jaw guard + dual fin crest
    const cranium = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.09, -0.15),
        new THREE.Vector2(0.145, -0.04),
        new THREE.Vector2(0.165, 0.06),
        new THREE.Vector2(0.14, 0.15),
        new THREE.Vector2(0.001, 0.19),
      ],
      14,
    );
    cranium.scale(0.95, 1.0, 1.12);
    const jawGuard = new THREE.BoxGeometry(0.2, 0.11, 0.16);
    jawGuard.translate(0, -0.075, 0.095);
    const headGeo = mergeEnemyParts([cranium, jawGuard]);

    const crestMain = new THREE.BoxGeometry(0.045, 0.13, 0.26);
    crestMain.rotateX(-0.18);
    crestMain.translate(0, 0.18, -0.02);
    const crestAntenna = new THREE.CylinderGeometry(0.01, 0.016, 0.18, 6);
    crestAntenna.rotateX(-0.25);
    crestAntenna.translate(0.11, 0.19, -0.08);
    const crestGeo = mergeEnemyParts([crestMain, crestAntenna]);

    // Sleek angled V-shaped wrap visor
    const visorL = new THREE.BoxGeometry(0.14, 0.068, 0.09);
    visorL.rotateY(0.32);
    visorL.rotateZ(-0.12);
    visorL.translate(-0.058, 0.02, 0.145);
    const visorR = new THREE.BoxGeometry(0.14, 0.068, 0.09);
    visorR.rotateY(-0.32);
    visorR.rotateZ(0.12);
    visorR.translate(0.058, 0.02, 0.145);
    const visorGeo = mergeEnemyParts([visorL, visorR]);

    // Tapered muscular armor limbs + sculpted gauntlet forearms & exo-boots
    const upperArmGeo = new THREE.CylinderGeometry(0.085, 0.068, 0.28, 8);
    upperArmGeo.translate(0, -0.14, 0);
    const elbowCapGeo = new THREE.SphereGeometry(0.072, 8, 6);
    const forearmShaft = new THREE.CylinderGeometry(0.074, 0.058, 0.26, 8);
    forearmShaft.translate(0, -0.13, 0);
    const gauntletPlate = new THREE.BoxGeometry(0.095, 0.18, 0.05);
    gauntletPlate.translate(0, -0.15, 0.055);
    const handFist = new THREE.SphereGeometry(0.056, 7, 6);
    handFist.translate(0, -0.28, 0);
    const forearmGeo = mergeEnemyParts([forearmShaft, gauntletPlate, handFist]);

    const thighGeo = new THREE.CylinderGeometry(0.11, 0.084, 0.38, 8);
    thighGeo.translate(0, -0.19, 0);
    const kneeShield = new THREE.BoxGeometry(0.11, 0.12, 0.07);
    kneeShield.translate(0, 0.01, 0.065);
    const kneeCapBase = new THREE.SphereGeometry(0.082, 8, 6);
    const kneeCapGeo = mergeEnemyParts([kneeCapBase, kneeShield]);

    const shinShaft = new THREE.CylinderGeometry(0.086, 0.062, 0.36, 8);
    shinShaft.translate(0, -0.18, 0);
    const greaveGuard = new THREE.BoxGeometry(0.11, 0.25, 0.06);
    greaveGuard.translate(0, -0.18, 0.06);
    const shinGeo = mergeEnemyParts([shinShaft, greaveGuard]);

    const bootHeel = new THREE.BoxGeometry(0.15, 0.11, 0.14);
    bootHeel.translate(0, 0, -0.02);
    const bootToe = new THREE.BoxGeometry(0.16, 0.09, 0.19);
    bootToe.rotateX(0.08);
    bootToe.translate(0, -0.01, 0.11);
    const bootAnkle = new THREE.CylinderGeometry(0.072, 0.084, 0.1, 8);
    bootAnkle.translate(0, 0.07, -0.01);
    const bootGeo = mergeEnemyParts([bootHeel, bootToe, bootAnkle]);

    // Aero Dual-Nozzle Thruster Pack
    const packChassis = new THREE.BoxGeometry(0.32, 0.34, 0.16);
    const thrusterL = new THREE.CylinderGeometry(0.052, 0.078, 0.18, 8);
    thrusterL.rotateX(0.18);
    thrusterL.translate(-0.095, -0.18, -0.04);
    const thrusterR = new THREE.CylinderGeometry(0.052, 0.078, 0.18, 8);
    thrusterR.rotateX(0.18);
    thrusterR.translate(0.095, -0.18, -0.04);
    const packGeo = mergeEnemyParts([packChassis, thrusterL, thrusterR]);

    // Bruiser Hexagonal Riot Shield (metallic rim frame + translucent glowing energy shield core)
    const shieldFrameGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.07, 6);
    shieldFrameGeo.rotateZ(Math.PI / 2);
    shieldFrameGeo.scale(1, 1.38, 0.92);
    const shieldCoreGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.085, 6);
    shieldCoreGeo.rotateZ(Math.PI / 2);
    shieldCoreGeo.scale(1, 1.34, 0.88);

    // Striker Dual Wrist Plasma Blade
    const bladeA = new THREE.BoxGeometry(0.025, 0.42, 0.08);
    bladeA.rotateX(0.25);
    bladeA.translate(0.03, -0.34, 0.16);
    const bladeB = new THREE.BoxGeometry(0.025, 0.36, 0.07);
    bladeB.rotateX(0.25);
    bladeB.translate(-0.03, -0.31, 0.14);
    const wristBladeGeo = mergeEnemyParts([bladeA, bladeB]);

    // Gunner Multi-Barrel Rail-Carbine + Optic Sight
    const carbineBody = new THREE.BoxGeometry(0.09, 0.13, 0.56);
    const upperBarrel = new THREE.CylinderGeometry(0.022, 0.022, 0.52, 6);
    upperBarrel.rotateX(Math.PI / 2);
    upperBarrel.translate(0, 0.03, 0.24);
    const lowerBarrel = new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6);
    lowerBarrel.rotateX(Math.PI / 2);
    lowerBarrel.translate(0, -0.025, 0.2);
    const scope = new THREE.CylinderGeometry(0.024, 0.024, 0.16, 6);
    scope.rotateX(Math.PI / 2);
    scope.translate(0, 0.095, 0.05);
    const rifleGeo = mergeEnemyParts([carbineBody, upperBarrel, lowerBarrel, scope]);
    const rifleMuzzleGeo = new THREE.SphereGeometry(0.038, 6, 6);

    const webWrapGeo = new THREE.TorusGeometry(0.48, 0.065, 6, 16);
    const telegraphGeo = new THREE.RingGeometry(1.1, 2.75, 28);
    const laserGeo = new THREE.CylinderGeometry(0.038, 0.038, 1, 6);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, 0.5);

    const hpBgGeo = new THREE.PlaneGeometry(0.95, 0.11);
    const hpFillGeo = new THREE.PlaneGeometry(0.91, 0.075);

    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.36,
      metalness: 0.78,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.85,
    });
    const energyShieldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.76,
      roughness: 0.15,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#22d3ee',
      emissiveIntensity: 1.55,
      roughness: 0.15,
    });
    const webMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.5,
      roughness: 0.35,
    });
    const laserMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.85,
    });
    const hpBgMat = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      side: THREE.DoubleSide,
    });

    this.disposables.push(
      torsoGeo,
      chestPlateGeo,
      coreGeo,
      pauldronGeo,
      headGeo,
      crestGeo,
      visorGeo,
      upperArmGeo,
      elbowCapGeo,
      forearmGeo,
      thighGeo,
      kneeCapGeo,
      shinGeo,
      bootGeo,
      packGeo,
      shieldFrameGeo,
      shieldCoreGeo,
      wristBladeGeo,
      rifleGeo,
      rifleMuzzleGeo,
      webWrapGeo,
      telegraphGeo,
      laserGeo,
      hpBgGeo,
      hpFillGeo,
      darkMetalMat,
      steelMat,
      energyShieldMat,
      bladeMat,
      webMat,
      laserMat,
      hpBgMat,
    );

    for (let i = 0; i < maxEnemies; i++) {
      const root = new THREE.Group();
      root.visible = false;

      const torsoMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.35,
        metalness: 0.62,
      });
      const visorMat = new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#f97316',
        emissiveIntensity: 1.75,
      });
      const telegraphMat = new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const hpFillMat = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        side: THREE.DoubleSide,
      });
      this.disposables.push(torsoMat, visorMat, telegraphMat, hpFillMat);

      const upperBody = new THREE.Group();
      upperBody.position.set(0, 0.82, 0);
      root.add(upperBody);

      const torso = new THREE.Mesh(torsoGeo, torsoMat);
      torso.position.y = 0.34;
      torso.castShadow = true;
      const chestPlate = new THREE.Mesh(chestPlateGeo, darkMetalMat);
      chestPlate.position.set(0, 0.34, 0);
      const core = new THREE.Mesh(coreGeo, visorMat);
      core.position.set(0, 0.42, 0.25);
      upperBody.add(torso, chestPlate, core);

      const lPauldron = new THREE.Mesh(pauldronGeo, torsoMat);
      lPauldron.position.set(-0.39, 0.62, 0);
      const rPauldron = new THREE.Mesh(pauldronGeo, torsoMat);
      rPauldron.position.set(0.39, 0.62, 0);
      rPauldron.scale.x = -1;
      upperBody.add(lPauldron, rPauldron);

      const jetPack = new THREE.Mesh(packGeo, darkMetalMat);
      jetPack.position.set(0, 0.36, -0.22);
      upperBody.add(jetPack);

      const head = new THREE.Mesh(headGeo, darkMetalMat);
      head.position.set(0, 0.88, 0);
      head.castShadow = true;
      const visor = new THREE.Mesh(visorGeo, visorMat);
      const crest = new THREE.Mesh(crestGeo, torsoMat);
      head.add(visor, crest);
      upperBody.add(head);

      // Articulated 2-joint Left Arm + Bruiser Hex Riot Energy Shield
      const leftArm = new THREE.Group();
      leftArm.position.set(-0.39, 0.58, 0);
      const lUpperMesh = new THREE.Mesh(upperArmGeo, darkMetalMat);
      const leftForearm = new THREE.Group();
      leftForearm.position.set(0, -0.28, 0);
      const lElbow = new THREE.Mesh(elbowCapGeo, steelMat);
      const lForearmMesh = new THREE.Mesh(forearmGeo, torsoMat);

      const shieldPlate = new THREE.Group();
      shieldPlate.position.set(-0.1, -0.14, 0.08);
      const shieldFrameMesh = new THREE.Mesh(shieldFrameGeo, darkMetalMat);
      const shieldCoreMesh = new THREE.Mesh(shieldCoreGeo, energyShieldMat);
      shieldPlate.add(shieldFrameMesh, shieldCoreMesh);

      leftForearm.add(lElbow, lForearmMesh, shieldPlate);
      leftArm.add(lUpperMesh, leftForearm);

      // Articulated 2-joint Right Arm + Gunner Rail-Carbine / Striker Twin Wrist Blades
      const rightArm = new THREE.Group();
      rightArm.position.set(0.39, 0.58, 0);
      const rUpperMesh = new THREE.Mesh(upperArmGeo, darkMetalMat);
      const rightForearm = new THREE.Group();
      rightForearm.position.set(0, -0.28, 0);
      const rElbow = new THREE.Mesh(elbowCapGeo, steelMat);
      const rForearmMesh = new THREE.Mesh(forearmGeo, torsoMat);

      const rifle = new THREE.Group();
      rifle.position.set(0, -0.22, 0.16);
      const rifleBodyMesh = new THREE.Mesh(rifleGeo, darkMetalMat);
      const rifleOptic = new THREE.Mesh(rifleMuzzleGeo, visorMat);
      rifleOptic.position.set(0, 0.095, 0.14);
      const rifleTip = new THREE.Mesh(rifleMuzzleGeo, visorMat);
      rifleTip.position.set(0, 0.03, 0.51);
      rifle.add(rifleBodyMesh, rifleOptic, rifleTip);

      const wristBlade = new THREE.Mesh(wristBladeGeo, bladeMat);
      rightForearm.add(rElbow, rForearmMesh, rifle, wristBlade);
      rightArm.add(rUpperMesh, rightForearm);

      upperBody.add(leftArm, rightArm);

      // Articulated 2-joint Legs (thigh + knee shield + greave + sculpted exo-boot)
      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.16, 0.78, 0);
      const lThigh = new THREE.Mesh(thighGeo, darkMetalMat);
      const leftKnee = new THREE.Group();
      leftKnee.position.set(0, -0.38, 0);
      const lKneeCap = new THREE.Mesh(kneeCapGeo, steelMat);
      const lShin = new THREE.Mesh(shinGeo, darkMetalMat);
      const lBoot = new THREE.Mesh(bootGeo, torsoMat);
      lBoot.position.set(0, -0.35, 0.02);
      leftKnee.add(lKneeCap, lShin, lBoot);
      leftLeg.add(lThigh, leftKnee);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.16, 0.78, 0);
      const rThigh = new THREE.Mesh(thighGeo, darkMetalMat);
      const rightKnee = new THREE.Group();
      rightKnee.position.set(0, -0.38, 0);
      const rKneeCap = new THREE.Mesh(kneeCapGeo, steelMat);
      const rShin = new THREE.Mesh(shinGeo, darkMetalMat);
      const rBoot = new THREE.Mesh(bootGeo, torsoMat);
      rBoot.position.set(0, -0.35, 0.02);
      rightKnee.add(rKneeCap, rShin, rBoot);
      rightLeg.add(rThigh, rightKnee);

      root.add(leftLeg, rightLeg);

      const webWrap = new THREE.Mesh(webWrapGeo, webMat);
      webWrap.position.y = 1.12;
      webWrap.rotation.x = Math.PI * 0.36;
      webWrap.visible = false;
      root.add(webWrap);

      const telegraphRing = new THREE.Mesh(telegraphGeo, telegraphMat);
      telegraphRing.rotation.x = -Math.PI / 2;
      telegraphRing.position.y = 0.06;
      telegraphRing.visible = false;
      root.add(telegraphRing);

      const laserBeam = new THREE.Mesh(laserGeo, laserMat);
      laserBeam.position.set(0, 1.25, 0.4);
      laserBeam.visible = false;
      root.add(laserBeam);

      const hpBarBg = new THREE.Mesh(hpBgGeo, hpBgMat);
      hpBarBg.position.set(0, 2.22, 0);
      const hpBarFill = new THREE.Mesh(hpFillGeo, hpFillMat);
      hpBarFill.position.set(0, 2.22, 0.01);
      root.add(hpBarBg, hpBarFill);

      this.group.add(root);
      this.enemyRigs.push({
        root,
        upperBody,
        leftArm,
        leftForearm,
        rightArm,
        rightForearm,
        leftLeg,
        leftKnee,
        rightLeg,
        rightKnee,
        shieldPlate,
        jetPack,
        rifle,
        wristBlade,
        torsoMat,
        visorMat,
        webWrap,
        telegraphRing,
        telegraphMat,
        laserBeam,
        hpBarBg,
        hpBarFill,
        hpFillMat,
      });
    }

    const projGeo = new THREE.SphereGeometry(0.18, 8, 6);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projMesh = new THREE.InstancedMesh(projGeo, projMat, maxProjectiles);
    this.projMesh.frustumCulled = false;
    this.projMesh.count = 0;
    this.group.add(this.projMesh);
    this.disposables.push(projGeo, projMat);

    scene.add(this.group);
  }

  public sync(
    enemies: readonly CombatEnemy[],
    projectiles: readonly WebProjectile[],
    cameraPos: THREE.Vector3,
    dt: number,
  ) {
    this.clock += dt;

    for (let i = 0; i < this.enemyRigs.length; i++) {
      const rig = this.enemyRigs[i];
      if (i >= enemies.length) {
        rig.root.visible = false;
        continue;
      }

      const e = enemies[i];
      if (!e.alive && e.koTimer <= 0) {
        rig.root.visible = false;
        continue;
      }

      rig.root.visible = true;
      rig.root.position.set(e.x, e.y, e.z);

      rig.shieldPlate.visible = e.archetype === 'bruiser';
      rig.rifle.visible = e.archetype === 'gunner';
      rig.wristBlade.visible = e.archetype === 'striker';
      rig.jetPack.visible = e.archetype !== 'bruiser';

      const scale = e.archetype === 'bruiser' ? 1.26 : e.archetype === 'striker' ? 0.96 : 1.02;
      rig.root.scale.set(
        e.archetype === 'bruiser' ? 1.35 : scale,
        scale,
        e.archetype === 'bruiser' ? 1.3 : scale,
      );

      if (e.alive) {
        const hitTilt = e.hitFlashTimer > 0 ? -0.36 : 0;
        const wriggle = e.stunTimer > 0 ? Math.sin(this.clock * 16 + i) * 0.09 : 0;
        const dashLean = e.dashTimer > 0 ? 0.34 : 0;
        const combatLean = e.telegraphTimer > 0 ? (e.archetype === 'bruiser' ? -0.18 : 0.22) : 0.08;
        rig.root.rotation.set(hitTilt + combatLean + dashLean, e.yaw, wriggle, 'YXZ');
      } else {
        const koRatio = 1 - e.koTimer / 0.45;
        rig.root.rotation.set(-koRatio * 1.65, e.yaw + koRatio * 3.8, koRatio * 0.65, 'YXZ');
      }

      if (e.hitFlashTimer > 0) {
        rig.torsoMat.color.set('#ffffff');
        rig.torsoMat.emissive.set('#fde68a');
        rig.torsoMat.emissiveIntensity = 1.8;
      } else if (e.archetype === 'bruiser') {
        rig.torsoMat.color.set('#b91c1c');
        rig.torsoMat.emissive.set('#000000');
        rig.torsoMat.emissiveIntensity = 0;
        rig.visorMat.color.set('#fbbf24');
        rig.visorMat.emissive.set('#fbbf24');
      } else if (e.archetype === 'striker') {
        rig.torsoMat.color.set('#0284c7');
        rig.torsoMat.emissive.set('#000000');
        rig.torsoMat.emissiveIntensity = 0;
        rig.visorMat.color.set('#38bdf8');
        rig.visorMat.emissive.set('#38bdf8');
      } else {
        rig.torsoMat.color.set('#475569');
        rig.torsoMat.emissive.set('#000000');
        rig.torsoMat.emissiveIntensity = 0;
        rig.visorMat.color.set('#f43f5e');
        rig.visorMat.emissive.set('#f43f5e');
      }

      // Articulated 2-joint knee, elbow & dynamic upper-torso twist animation
      const walkSwing = e.alive && e.stunTimer <= 0 ? Math.sin(e.stridePhase) * 0.72 : 0;
      rig.upperBody.rotation.y = e.telegraphTimer > 0
        ? (e.archetype === 'striker' ? -0.42 : 0)
        : walkSwing * 0.22;

      if (e.hitFlashTimer > 0) {
        rig.leftLeg.rotation.x = 0.42;
        rig.leftKnee.rotation.x = 0.35;
        rig.rightLeg.rotation.x = -0.34;
        rig.rightKnee.rotation.x = 0.45;
        rig.leftArm.rotation.set(-0.9, 0, -0.95);
        rig.leftForearm.rotation.x = -0.7;
        rig.rightArm.rotation.set(-0.9, 0, 0.95);
        rig.rightForearm.rotation.x = -0.7;
        rig.webWrap.visible = e.stunTimer > 0;
      } else if (e.stunTimer > 0) {
        rig.leftLeg.rotation.x = 0.15;
        rig.leftKnee.rotation.x = 0.35;
        rig.rightLeg.rotation.x = -0.15;
        rig.rightKnee.rotation.x = 0.35;
        rig.leftArm.rotation.set(-0.35, 0, -0.45);
        rig.leftForearm.rotation.x = -0.95;
        rig.rightArm.rotation.set(-0.35, 0, 0.45);
        rig.rightForearm.rotation.x = -0.95;
        rig.webWrap.visible = true;
        rig.webWrap.rotation.z = this.clock * 3.4;
      } else if (e.telegraphTimer > 0) {
        const t = Math.min(1, e.telegraphTimer / e.telegraphDuration);
        rig.leftLeg.rotation.x = -0.32;
        rig.leftKnee.rotation.x = 0.52;
        rig.rightLeg.rotation.x = 0.32;
        rig.rightKnee.rotation.x = 0.25;
        if (e.archetype === 'bruiser') {
          rig.leftArm.rotation.set(-2.55 * t, 0, -0.28);
          rig.leftForearm.rotation.x = -0.45;
          rig.rightArm.rotation.set(-2.55 * t, 0, 0.28);
          rig.rightForearm.rotation.x = -0.45;
        } else if (e.archetype === 'striker') {
          rig.leftArm.rotation.set(0.75, 0, -0.35);
          rig.leftForearm.rotation.x = -0.8;
          rig.rightArm.rotation.set(-2.05 * t, 0, 0.72 * t);
          rig.rightForearm.rotation.x = -0.35;
        } else {
          rig.leftArm.rotation.set(-1.05, 0.35, 0);
          rig.leftForearm.rotation.x = -0.85;
          rig.rightArm.rotation.set(-1.45, 0, 0);
          rig.rightForearm.rotation.x = -0.25;
        }
        rig.webWrap.visible = false;
      } else if (e.dashTimer > 0) {
        rig.leftLeg.rotation.x = 0.85;
        rig.leftKnee.rotation.x = 0.45;
        rig.rightLeg.rotation.x = -0.75;
        rig.rightKnee.rotation.x = 0.9;
        rig.leftArm.rotation.set(0.9, 0, -0.4);
        rig.leftForearm.rotation.x = -0.6;
        rig.rightArm.rotation.set(-1.35, 0, 0.15);
        rig.rightForearm.rotation.x = -0.2;
        rig.webWrap.visible = false;
      } else {
        const combatBounce = Math.sin(this.clock * 4.5 + i) * 0.12;
        rig.leftLeg.rotation.x = walkSwing;
        rig.leftKnee.rotation.x = Math.max(0.12, -walkSwing * 0.72 + 0.28);
        rig.rightLeg.rotation.x = -walkSwing;
        rig.rightKnee.rotation.x = Math.max(0.12, walkSwing * 0.72 + 0.28);

        rig.leftArm.rotation.set(-walkSwing * 0.8 + combatBounce, 0, -0.24);
        rig.leftForearm.rotation.x = e.archetype === 'bruiser' ? -0.95 : -0.65;
        rig.rightArm.rotation.set(
          e.archetype === 'gunner' ? -1.15 : walkSwing * 0.8 - combatBounce,
          0,
          0.24,
        );
        rig.rightForearm.rotation.x = e.archetype === 'gunner' ? -0.45 : -0.65;
        rig.webWrap.visible = false;
      }

      if (e.alive && e.telegraphTimer > 0) {
        const t = Math.min(1, e.telegraphTimer / e.telegraphDuration);
        if (e.archetype === 'gunner') {
          rig.laserBeam.visible = true;
          rig.laserBeam.scale.set(1, 1, 22);
          rig.telegraphRing.visible = false;
        } else {
          rig.laserBeam.visible = false;
          rig.telegraphRing.visible = true;
          rig.telegraphMat.opacity = 0.28 + t * 0.58;
          const rScale = 0.65 + t * 0.48;
          rig.telegraphRing.scale.set(rScale, rScale, 1);
        }
      } else {
        rig.telegraphRing.visible = false;
        rig.laserBeam.visible = false;
      }

      const showHp = e.alive && (e.hp < e.maxHp || e.stunTimer > 0 || e.telegraphTimer > 0);
      rig.hpBarBg.visible = showHp;
      rig.hpBarFill.visible = showHp;
      if (showHp) {
        rig.hpBarBg.lookAt(cameraPos);
        rig.hpBarFill.lookAt(cameraPos);
        const pct = Math.max(0.02, e.hp / e.maxHp);
        rig.hpBarFill.scale.x = pct;
        rig.hpFillMat.color.set(e.stunTimer > 0 ? '#38bdf8' : '#ef4444');
      }
    }

    const count = Math.min(projectiles.length, this.projMesh.instanceMatrix.count);
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const p = projectiles[i];
      _dummy.position.set(p.x, p.y, p.z);
      const s = p.fromPlayer ? 1.25 : 1.55;
      _dummy.scale.set(s, s, s * 1.4);
      _dummy.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      _dummy.updateMatrix();
      this.projMesh.setMatrixAt(i, _dummy.matrix);
      col.setHex(p.fromPlayer ? 0xf8fafc : 0xf43f5e);
      this.projMesh.setColorAt(i, col);
    }
    this.projMesh.count = count;
    this.projMesh.instanceMatrix.needsUpdate = true;
    if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;
  }

  public dispose() {
    this.group.parent?.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}
