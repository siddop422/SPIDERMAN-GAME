import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AabbCollider } from '../physics/PhysicsWorld';
import { buildColliderGrid, type SpatialHashGrid } from '../physics/SpatialGrid';
import type { CityTextureSet } from './ProceduralTextures';

export interface CityBuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  isSupertower?: boolean;
}

export interface CityLandmark {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  tag: string;
}

export const CITY_LANDMARKS: CityLandmark[] = [
  { id: 'plaza', name: 'Central Park Plaza', x: 0, y: 18, z: 22, tag: 'Park & Fountain' },
  { id: 'apex', name: 'Apex Supertower', x: 34, y: 65, z: -68, tag: '122m Spire' },
  { id: 'midtown-north', name: 'Midtown North', x: 34, y: 42, z: -136, tag: 'High Canyon' },
  { id: 'midtown-east', name: 'Eastside Financial', x: 102, y: 38, z: -34, tag: 'Skyline District' },
  { id: 'harbor-west', name: 'West Harbor Blvd', x: -102, y: 34, z: 34, tag: 'Avenue Strip' },
];

export interface CityEnvironment {
  group: THREE.Group;
  colliders: AabbCollider[];
  colliderGrid: SpatialHashGrid<AabbCollider>;
  buildingFootprints: CityBuildingFootprint[];
  intersectionSignalCoords: Array<{ x: number; z: number }>;
  updateTrafficSignals: (nsGreen: boolean, amberPhase: boolean) => void;
  updateCityMotion: (dt: number) => void;
  setLightingMood: (mode: 'day' | 'sunset' | 'night') => void;
  setWaypointBeacon: (pos: { x: number; z: number } | null) => void;
  dispose: () => void;
}

interface BoxInstance {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color?: number;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mergeCityParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
    if (nonIndexed[i] !== parts[i]) nonIndexed[i].dispose();
  }
  return merged ?? new THREE.BoxGeometry(0.5, 0.5, 0.5);
}

function freezeStaticMesh(obj: THREE.Object3D): void {
  obj.matrixAutoUpdate = false;
  obj.updateMatrix();
}

function createInstancedBoxes(
  boxes: BoxInstance[],
  material: THREE.Material,
  castShadow: boolean,
  receiveShadow: boolean,
): { mesh: THREE.InstancedMesh; geo: THREE.BoxGeometry } {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, boxes.length));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let hasColors = false;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    if (b.color !== undefined) {
      hasColors = true;
      color.setHex(b.color);
      mesh.setColorAt(i, color);
    }
  }
  mesh.count = boxes.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (hasColors && mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.computeBoundingSphere();
  freezeStaticMesh(mesh);
  return { mesh, geo };
}

export const CITY_GRID_RADIUS = 3;
export const CITY_BLOCK_SIZE = 46;
export const CITY_AVENUE_WIDTH = 22;
export const CITY_PITCH = CITY_BLOCK_SIZE + CITY_AVENUE_WIDTH; // 68m

export function buildDetailedCity(textures: CityTextureSet): CityEnvironment {
  const group = new THREE.Group();
  const colliders: AabbCollider[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const rand = seededRand(42079);

  // 1. Base ground plane (urban asphalt sub-base)
  const groundGeo = new THREE.PlaneGeometry(820, 820);
  const groundMat = new THREE.MeshStandardMaterial({
    color: '#1b2028',
    roughness: 0.92,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  freezeStaticMesh(ground);
  group.add(ground);
  disposables.push(groundGeo, groundMat);

  // 2. Clean intersection asphalt pads
  const interGeo = new THREE.PlaneGeometry(CITY_AVENUE_WIDTH, CITY_AVENUE_WIDTH);
  const interMat = new THREE.MeshStandardMaterial({
    color: '#1f252e',
    roughness: 0.88,
    metalness: 0.06,
  });
  const interCount = (CITY_GRID_RADIUS * 2 + 2) * (CITY_GRID_RADIUS * 2 + 2);
  const interMesh = new THREE.InstancedMesh(interGeo, interMat, interCount);
  interMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const intersectionSignalCoords: Array<{ x: number; z: number }> = [];
  let interIdx = 0;
  for (let gx = -CITY_GRID_RADIUS - 1; gx <= CITY_GRID_RADIUS; gx++) {
    for (let gz = -CITY_GRID_RADIUS - 1; gz <= CITY_GRID_RADIUS; gz++) {
      const ix = gx * CITY_PITCH + CITY_PITCH * 0.5;
      const iz = gz * CITY_PITCH + CITY_PITCH * 0.5;
      intersectionSignalCoords.push({ x: ix, z: iz });
      dummy.position.set(ix, 0.018, iz);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      interMesh.setMatrixAt(interIdx++, dummy.matrix);
    }
  }
  interMesh.computeBoundingSphere();
  freezeStaticMesh(interMesh);
  group.add(interMesh);
  disposables.push(interGeo, interMat);

  // 3. Paved avenue segments between intersections
  const nsRoadTex = textures.asphaltMap.clone();
  nsRoadTex.needsUpdate = true;
  nsRoadTex.repeat.set(1, 2);
  const ewRoadTex = textures.asphaltMap.clone();
  ewRoadTex.needsUpdate = true;
  ewRoadTex.repeat.set(1, 2);
  disposables.push(nsRoadTex, ewRoadTex);

  const nsRoadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: nsRoadTex,
    roughness: 0.85,
    metalness: 0.08,
  });
  const ewRoadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ewRoadTex,
    roughness: 0.85,
    metalness: 0.08,
  });
  disposables.push(nsRoadMat, ewRoadMat);

  const roadSegGeo = new THREE.PlaneGeometry(CITY_AVENUE_WIDTH - 0.4, CITY_BLOCK_SIZE);
  const segPerDir = (CITY_GRID_RADIUS * 2 + 2) * (CITY_GRID_RADIUS * 2 + 1);
  const nsRoadMesh = new THREE.InstancedMesh(roadSegGeo, nsRoadMat, segPerDir);
  nsRoadMesh.receiveShadow = true;
  const ewRoadMesh = new THREE.InstancedMesh(roadSegGeo, ewRoadMat, segPerDir);
  ewRoadMesh.receiveShadow = true;

  let nsIdx = 0;
  let ewIdx = 0;
  for (let i = -CITY_GRID_RADIUS - 1; i <= CITY_GRID_RADIUS; i++) {
    const roadCoord = i * CITY_PITCH + CITY_PITCH * 0.5;
    for (let b = -CITY_GRID_RADIUS; b <= CITY_GRID_RADIUS; b++) {
      const blockCoord = b * CITY_PITCH;
      dummy.position.set(roadCoord, 0.02, blockCoord);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      nsRoadMesh.setMatrixAt(nsIdx++, dummy.matrix);

      dummy.position.set(blockCoord, 0.02, roadCoord);
      dummy.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      dummy.updateMatrix();
      ewRoadMesh.setMatrixAt(ewIdx++, dummy.matrix);
    }
  }
  nsRoadMesh.computeBoundingSphere();
  ewRoadMesh.computeBoundingSphere();
  freezeStaticMesh(nsRoadMesh);
  freezeStaticMesh(ewRoadMesh);
  group.add(nsRoadMesh, ewRoadMesh);
  disposables.push(roadSegGeo);

  // 4. Crosswalk zebra bars at every intersection
  const crosswalkBoxes: BoxInstance[] = [];
  for (let gx = -CITY_GRID_RADIUS; gx <= CITY_GRID_RADIUS + 1; gx++) {
    for (let gz = -CITY_GRID_RADIUS; gz <= CITY_GRID_RADIUS + 1; gz++) {
      const ix = (gx - 0.5) * CITY_PITCH;
      const iz = (gz - 0.5) * CITY_PITCH;
      for (let s = -3; s <= 3; s++) {
        crosswalkBoxes.push({ x: ix + s * 2.2, y: 0.032, z: iz - 11.2, w: 1.0, h: 0.015, d: 3.2 });
        crosswalkBoxes.push({ x: ix + s * 2.2, y: 0.032, z: iz + 11.2, w: 1.0, h: 0.015, d: 3.2 });
        crosswalkBoxes.push({ x: ix - 11.2, y: 0.032, z: iz + s * 2.2, w: 3.2, h: 0.015, d: 1.0 });
        crosswalkBoxes.push({ x: ix + 11.2, y: 0.032, z: iz + s * 2.2, w: 3.2, h: 0.015, d: 1.0 });
      }
    }
  }
  const crosswalkMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.72,
    metalness: 0.04,
  });
  const crosswalkBatch = createInstancedBoxes(crosswalkBoxes, crosswalkMat, false, true);
  group.add(crosswalkBatch.mesh);
  disposables.push(crosswalkMat, crosswalkBatch.geo);

  // 4b. City Perimeter Seawall / Expressway Parapet Framing (±250.5m)
  const perimeterLimit = CITY_GRID_RADIUS * CITY_PITCH + CITY_PITCH * 0.5 + CITY_AVENUE_WIDTH * 0.5; // 249m
  const perimeterSpan = perimeterLimit * 2 + 4;
  const parapetMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.78,
    metalness: 0.22,
  });
  const parapetBoxes: BoxInstance[] = [
    { x: 0, y: 0.75, z: -perimeterLimit - 1.2, w: perimeterSpan, h: 1.5, d: 2.4 },
    { x: 0, y: 0.75, z: perimeterLimit + 1.2, w: perimeterSpan, h: 1.5, d: 2.4 },
    { x: -perimeterLimit - 1.2, y: 0.75, z: 0, w: 2.4, h: 1.5, d: perimeterSpan },
    { x: perimeterLimit + 1.2, y: 0.75, z: 0, w: 2.4, h: 1.5, d: perimeterSpan },
  ];
  const parapetBatch = createInstancedBoxes(parapetBoxes, parapetMat, true, true);
  group.add(parapetBatch.mesh);
  disposables.push(parapetMat, parapetBatch.geo);

  const railReflectors: BoxInstance[] = [];
  for (let p = -238; p <= 238; p += 17) {
    railReflectors.push(
      { x: p, y: 1.55, z: -perimeterLimit - 0.8, w: 2.2, h: 0.14, d: 0.3, color: 0xf59e0b },
      { x: p, y: 1.55, z: perimeterLimit + 0.8, w: 2.2, h: 0.14, d: 0.3, color: 0xf59e0b },
      { x: -perimeterLimit - 0.8, y: 1.55, z: p, w: 0.3, h: 0.14, d: 2.2, color: 0xf59e0b },
      { x: perimeterLimit + 0.8, y: 1.55, z: p, w: 0.3, h: 0.14, d: 2.2, color: 0xf59e0b },
    );
  }
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: '#f59e0b',
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const reflectorBatch = createInstancedBoxes(railReflectors, reflectorMat, false, false);
  group.add(reflectorBatch.mesh);
  disposables.push(reflectorMat, reflectorBatch.geo);

  // Batched geometry collections
  const sidewalkBoxes: BoxInstance[] = [];
  const podiumBoxes: BoxInstance[] = [];
  const awningBoxes: BoxInstance[] = [];
  const pilasterBoxes: BoxInstance[] = [];
  const corniceBoxes: BoxInstance[] = [];
  const glassBlueShafts: BoxInstance[] = [];
  const glassGoldShafts: BoxInstance[] = [];
  const masonryShafts: BoxInstance[] = [];
  const buildingFootprints: CityBuildingFootprint[] = [];
  const acUnitBoxes: BoxInstance[] = [];
  const acFanCyls: Array<{ x: number; y: number; z: number; r: number }> = [];
  const waterTowerLocs: Array<{ x: number; y: number; z: number }> = [];
  const antennaLocs: Array<{ x: number; y: number; z: number; h: number }> = [];
  const helipadLocs: Array<{ x: number; y: number; z: number; r: number }> = [];
  const solarLocs: Array<{ x: number; y: number; z: number; w: number; d: number }> = [];
  const crownGlowBoxes: BoxInstance[] = [];
  const billboardLocs: Array<{ x: number; y: number; z: number; w: number; h: number; rotY: number; color: number }> = [];
  const lampLocs: Array<{ x: number; z: number; rotY: number }> = [];
  const hydrantLocs: Array<{ x: number; z: number }> = [];
  const shelterLocs: Array<{ x: number; z: number; rotY: number }> = [];
  const hedgeBoxes: BoxInstance[] = [];
  const treeLocs: Array<{ x: number; y: number; z: number; scale: number; tint: number }> = [];
  const benchLocs: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const treePalette = [0x2d6a4f, 0x40916c, 0x3a7d44, 0x52b788];

  let plazaCrestMesh: THREE.Mesh | null = null;
  let plazaWaterMat: THREE.MeshStandardMaterial | null = null;
  let fountainJetMesh: THREE.InstancedMesh | null = null;
  const fountainJetCount = 12;
  const fountainCenter = { x: 0, z: 0 };

  for (let bx = -CITY_GRID_RADIUS; bx <= CITY_GRID_RADIUS; bx++) {
    for (let bz = -CITY_GRID_RADIUS; bz <= CITY_GRID_RADIUS; bz++) {
      const cx = bx * CITY_PITCH;
      const cz = bz * CITY_PITCH;

      sidewalkBoxes.push({
        x: cx,
        y: 0.12,
        z: cz,
        w: CITY_BLOCK_SIZE,
        h: 0.24,
        d: CITY_BLOCK_SIZE,
      });
      colliders.push({
        id: `sidewalk-${bx}-${bz}`,
        minX: cx - CITY_BLOCK_SIZE / 2,
        maxX: cx + CITY_BLOCK_SIZE / 2,
        minY: 0,
        maxY: 0.24,
        minZ: cz - CITY_BLOCK_SIZE / 2,
        maxZ: cz + CITY_BLOCK_SIZE / 2,
      });

      const lampEdge = CITY_BLOCK_SIZE / 2 - 1.1;
      lampLocs.push(
        { x: cx - lampEdge, z: cz - 14, rotY: 0 },
        { x: cx + lampEdge, z: cz + 14, rotY: Math.PI },
        { x: cx - 14, z: cz + lampEdge, rotY: Math.PI / 2 },
        { x: cx + 14, z: cz - lampEdge, rotY: -Math.PI / 2 },
      );

      // Corner red fire hydrants on sidewalks
      hydrantLocs.push({
        x: cx + (bx % 2 === 0 ? lampEdge - 0.3 : -(lampEdge - 0.3)),
        z: cz + (bz % 2 === 0 ? -(lampEdge - 2.6) : lampEdge - 2.6),
      });

      // Glass bus-stop shelters along central corridors and downtown avenues
      if ((bx === 0 || bx === 1) && bz !== 0 && Math.abs(bz) <= 2) {
        const faceEast = bx === 0;
        shelterLocs.push({
          x: cx + (faceEast ? lampEdge - 0.9 : -(lampEdge - 0.9)),
          z: cz + 4.5,
          rotY: faceEast ? Math.PI / 2 : -Math.PI / 2,
        });
      }

      for (let t = -1; t <= 1; t += 2) {
        treeLocs.push({
          x: cx + t * 18.5,
          y: 0.24,
          z: cz + (rand() > 0.5 ? 20.5 : -20.5),
          scale: 0.85 + rand() * 0.35,
          tint: treePalette[Math.floor(rand() * treePalette.length)],
        });
      }

      if (bx === 0 && bz === 0) {
        const plazaPts = [
          [-16, -16],
          [16, -16],
          [-16, 16],
          [16, 16],
        ];
        for (const [px, pz] of plazaPts) {
          treeLocs.push({
            x: cx + px,
            y: 0.24,
            z: cz + pz,
            scale: 1.05 + rand() * 0.25,
            tint: treePalette[Math.floor(rand() * treePalette.length)],
          });
        }
        // Central Plaza perimeter planter hedges
        hedgeBoxes.push(
          { x: cx - 12, y: 0.24 + 0.45, z: cz + 17.5, w: 7.5, h: 0.9, d: 1.3, color: 0x2d6a4f },
          { x: cx + 12, y: 0.24 + 0.45, z: cz + 17.5, w: 7.5, h: 0.9, d: 1.3, color: 0x3a7d44 },
          { x: cx - 12, y: 0.24 + 0.45, z: cz - 17.5, w: 7.5, h: 0.9, d: 1.3, color: 0x3a7d44 },
          { x: cx + 12, y: 0.24 + 0.45, z: cz - 17.5, w: 7.5, h: 0.9, d: 1.3, color: 0x2d6a4f },
        );
        benchLocs.push(
          { x: cx - 10, y: 0.24, z: cz + 12, rotY: 0 },
          { x: cx + 10, y: 0.24, z: cz + 12, rotY: 0 },
          { x: cx - 10, y: 0.24, z: cz - 12, rotY: Math.PI },
          { x: cx + 10, y: 0.24, z: cz - 12, rotY: Math.PI },
        );

        // Central Plaza Landmark Monument & Fountain Pool (hollow carved basin rim + visible water)
        const basinMat = new THREE.MeshStandardMaterial({
          color: '#94a3b8',
          roughness: 0.72,
          metalness: 0.12,
        });
        const waterMat = new THREE.MeshStandardMaterial({
          color: '#0ea5e9',
          emissive: '#0284c7',
          emissiveIntensity: 0.55,
          roughness: 0.1,
          metalness: 0.55,
        });
        const spireMat = new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.32,
          metalness: 0.72,
        });
        const outerRimGeo = new THREE.LatheGeometry(
          [
            new THREE.Vector2(6.05, 0.0),
            new THREE.Vector2(6.05, 0.78),
            new THREE.Vector2(7.35, 0.78),
            new THREE.Vector2(7.55, 0.0),
          ],
          32,
        );
        const poolGeo = new THREE.CylinderGeometry(6.1, 6.1, 0.54, 32);
        const plinthGeo = new THREE.CylinderGeometry(2.1, 2.7, 1.45, 8);
        const spireGeo = new THREE.CylinderGeometry(0.32, 1.15, 7.5, 4);
        const crestBallGeo = new THREE.OctahedronGeometry(0.72, 0);

        const outerRim = new THREE.Mesh(outerRimGeo, basinMat);
        outerRim.position.set(cx, 0.24, cz);
        outerRim.receiveShadow = true;
        outerRim.castShadow = true;

        const waterPool = new THREE.Mesh(poolGeo, waterMat);
        waterPool.position.set(cx, 0.24 + 0.34, cz);

        const centerPlinth = new THREE.Mesh(plinthGeo, basinMat);
        centerPlinth.position.set(cx, 0.24 + 0.95, cz);
        centerPlinth.castShadow = true;

        const obelisk = new THREE.Mesh(spireGeo, spireMat);
        obelisk.position.set(cx, 0.24 + 5.2, cz);
        obelisk.rotation.y = Math.PI / 4;
        obelisk.castShadow = true;

        const crest = new THREE.Mesh(crestBallGeo, waterMat);
        crest.position.set(cx, 0.24 + 9.45, cz);
        plazaCrestMesh = crest;
        plazaWaterMat = waterMat;

        const jetGeo = new THREE.CylinderGeometry(0.11, 0.24, 1.0, 8);
        jetGeo.translate(0, 0.5, 0);
        const jetMat = new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          emissive: '#38bdf8',
          emissiveIntensity: 0.52,
          roughness: 0.14,
          transparent: true,
          opacity: 0.78,
        });
        fountainJetMesh = new THREE.InstancedMesh(jetGeo, jetMat, fountainJetCount);
        fountainCenter.x = cx;
        fountainCenter.z = cz;

        group.add(outerRim, waterPool, centerPlinth, obelisk, crest, fountainJetMesh);
        disposables.push(
          basinMat,
          waterMat,
          spireMat,
          outerRimGeo,
          poolGeo,
          plinthGeo,
          spireGeo,
          crestBallGeo,
          jetGeo,
          jetMat,
        );
        colliders.push({
          id: 'plaza-fountain-rim',
          minX: cx - 6.8,
          maxX: cx + 6.8,
          minY: 0.24,
          maxY: 1.0,
          minZ: cz - 6.8,
          maxZ: cz + 6.8,
          isPerchable: true,
        });
        colliders.push({
          id: 'plaza-monument-spire',
          minX: cx - 1.6,
          maxX: cx + 1.6,
          minY: 0.24,
          maxY: 9.8,
          minZ: cz - 1.6,
          maxZ: cz + 1.6,
          isPerchable: true,
        });
        continue;
      }

      const radialDist = Math.hypot(bx, bz);
      const isDowntown = radialDist <= 2.2;
      const plotOffsets = [
        [-10.5, -10.5],
        [10.5, -10.5],
        [-10.5, 10.5],
        [10.5, 10.5],
      ];

      const isFullBlockSupertower = bx === 0 && bz === -1;

      if (isFullBlockSupertower) {
        addBuildingPlot(cx, cz, 30, 30, 122, 0, true, `bldg-${bx}-${bz}-apex`);
      } else {
        for (let p = 0; p < plotOffsets.length; p++) {
          if (rand() < 0.14) {
            treeLocs.push({
              x: cx + plotOffsets[p][0],
              y: 0.24,
              z: cz + plotOffsets[p][1],
              scale: 1.1,
              tint: treePalette[Math.floor(rand() * treePalette.length)],
            });
            continue;
          }

          const px = cx + plotOffsets[p][0];
          const pz = cz + plotOffsets[p][1];
          const w = 14 + rand() * 4.5;
          const d = 14 + rand() * 4.5;
          const baseH = isDowntown ? 48 + rand() * 64 : 24 + rand() * 44;
          const styleIdx = Math.floor(rand() * 3);
          const hasHelipad = baseH > 72 && rand() > 0.55;

          addBuildingPlot(px, pz, w, d, baseH, styleIdx, hasHelipad, `bldg-${bx}-${bz}-${p}`);
        }
      }
    }
  }

  function addBuildingPlot(
    x: number,
    z: number,
    w: number,
    d: number,
    totalH: number,
    styleIdx: number,
    hasHelipad: boolean,
    id: string,
  ) {
    const baseGroundY = 0.24;
    const podiumH = Math.min(6.5, totalH * 0.15);
    const hasSetback = totalH > 42;
    const shaftH = hasSetback ? (totalH - podiumH) * 0.72 : totalH - podiumH;
    const tierH = hasSetback ? totalH - podiumH - shaftH : 0;

    buildingFootprints.push({
      x,
      z,
      w,
      d,
      h: totalH,
      isSupertower: id.endsWith('-apex'),
    });

    // 1. Storefront Ground-Floor Podium + Sculpted Fabric Entrance Awnings
    podiumBoxes.push({
      x,
      y: baseGroundY + podiumH / 2,
      z,
      w: w + 1.2,
      h: podiumH,
      d: d + 1.2,
    });
    corniceBoxes.push({
      x,
      y: baseGroundY + podiumH + 0.25,
      z,
      w: w + 1.6,
      h: 0.5,
      d: d + 1.6,
    });
    if (!id.endsWith('-apex')) {
      const awningColors = [0xb91c1c, 0x1d4ed8, 0x047857, 0x92400e];
      const aCol = awningColors[(Math.abs(Math.round(x + z)) + styleIdx) % awningColors.length];
      const awningY = baseGroundY + Math.min(3.5, podiumH * 0.62);
      awningBoxes.push(
        { x, y: awningY, z: z + d * 0.5 + 1.15, w: Math.min(7.5, w * 0.52), h: 0.28, d: 1.45, color: aCol },
        { x, y: awningY, z: z - d * 0.5 - 1.15, w: Math.min(7.5, w * 0.52), h: 0.28, d: 1.45, color: aCol },
      );
    }

    // 2. Main Shaft + Vertical Corner Pilasters for crisp 3D facade relief
    const targetList =
      styleIdx === 0 ? glassBlueShafts : styleIdx === 1 ? glassGoldShafts : masonryShafts;
    targetList.push({
      x,
      y: baseGroundY + podiumH + shaftH / 2,
      z,
      w,
      h: shaftH,
      d,
    });

    // 4 Corner structural columns along main shaft
    const colY = baseGroundY + podiumH + shaftH / 2;
    const colThick = 0.85;
    pilasterBoxes.push(
      { x: x - w / 2, y: colY, z: z - d / 2, w: colThick, h: shaftH, d: colThick },
      { x: x + w / 2, y: colY, z: z - d / 2, w: colThick, h: shaftH, d: colThick },
      { x: x - w / 2, y: colY, z: z + d / 2, w: colThick, h: shaftH, d: colThick },
      { x: x + w / 2, y: colY, z: z + d / 2, w: colThick, h: shaftH, d: colThick },
    );

    colliders.push({
      id: `${id}-main`,
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: 0,
      maxY: baseGroundY + podiumH + shaftH,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      isBuilding: true,
    });

    // 3. Stepped Upper Tier
    const roofW = hasSetback ? w * 0.74 : w;
    const roofD = hasSetback ? d * 0.74 : d;
    if (hasSetback && tierH > 2) {
      targetList.push({
        x,
        y: baseGroundY + podiumH + shaftH + tierH / 2,
        z,
        w: roofW,
        h: tierH,
        d: roofD,
      });
      // Mid-ledge cornice between main shaft and setback tier
      corniceBoxes.push({
        x,
        y: baseGroundY + podiumH + shaftH + 0.2,
        z,
        w: w + 0.5,
        h: 0.45,
        d: d + 0.5,
      });
      colliders.push({
        id: `${id}-tier`,
        minX: x - roofW / 2,
        maxX: x + roofW / 2,
        minY: baseGroundY + podiumH + shaftH,
        maxY: baseGroundY + totalH,
        minZ: z - roofD / 2,
        maxZ: z + roofD / 2,
        isBuilding: true,
      });
    }

    const roofY = baseGroundY + totalH;

    // 4. Rooftop Parapet Crown
    corniceBoxes.push({
      x,
      y: roofY + 0.35,
      z,
      w: roofW + 0.55,
      h: 0.7,
      d: roofD + 0.55,
    });

    // 5. Rooftop Structures
    if (hasHelipad && roofW >= 11 && roofD >= 11) {
      helipadLocs.push({
        x,
        y: roofY + 0.72,
        z,
        r: Math.min(roofW, roofD) * 0.36,
      });
    } else {
      const acW = 2.4;
      const acH = 1.4;
      const acX = x - roofW * 0.2;
      const acZ = z - roofD * 0.18;
      acUnitBoxes.push({ x: acX, y: roofY + 0.7 + acH / 2, z: acZ, w: acW, h: acH, d: 1.8 });
      acFanCyls.push({ x: acX, y: roofY + 0.7 + acH + 0.14, z: acZ, r: 0.58 });

      if (styleIdx === 2 || (totalH < 64 && rand() > 0.45)) {
        waterTowerLocs.push({
          x: x + roofW * 0.22,
          y: roofY + 0.7,
          z: z + roofD * 0.2,
        });
      }

      if (totalH > 68 && rand() > 0.35) {
        antennaLocs.push({
          x,
          y: roofY + 0.7,
          z,
          h: 10 + rand() * 14,
        });
      }

      if (styleIdx !== 2 && roofW >= 10 && rand() > 0.42) {
        solarLocs.push({
          x: x + roofW * 0.16,
          y: roofY + 0.7,
          z: z - roofD * 0.16,
          w: Math.min(4.8, roofW * 0.34),
          d: Math.min(3.4, roofD * 0.26),
        });
      }
    }

    // Illuminated architectural crown strip on taller towers
    if (totalH > 54) {
      const neonPalette = [0x38bdf8, 0xf59e0b, 0xf43f5e, 0x22d3ee];
      const glowCol = neonPalette[(Math.abs(Math.round(x + z)) + styleIdx) % neonPalette.length];
      crownGlowBoxes.push({
        x,
        y: roofY + 0.02,
        z,
        w: roofW + 0.32,
        h: 0.24,
        d: roofD + 0.32,
        color: glowCol,
      });
    }

    // Sleek illuminated storefront / tower billboards on select downtown towers
    if (totalH > 44 && rand() > 0.58) {
      const neonPalette = [0x0ea5e9, 0xef4444, 0xf59e0b, 0x10b981];
      const col = neonPalette[Math.floor(rand() * neonPalette.length)];
      const faceSide = Math.floor(rand() * 4);
      const rotY = faceSide * (Math.PI / 2);
      const offsetDist = (faceSide % 2 === 0 ? d : w) * 0.5 + 0.36;
      const bxOff = faceSide === 1 ? offsetDist : faceSide === 3 ? -offsetDist : 0;
      const bzOff = faceSide === 2 ? offsetDist : faceSide === 0 ? -offsetDist : 0;
      billboardLocs.push({
        x: x + bxOff,
        y: baseGroundY + podiumH + 3.2,
        z: z + bzOff,
        w: Math.min(8.4, (faceSide % 2 === 0 ? w : d) * 0.65),
        h: 2.6,
        rotY,
        color: col,
      });
    }
  }

  // Instantiate city batches
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalkMap,
    roughness: 0.86,
    metalness: 0.04,
  });
  const sidewalkBatch = createInstancedBoxes(sidewalkBoxes, sidewalkMat, false, true);
  group.add(sidewalkBatch.mesh);
  disposables.push(sidewalkMat, sidewalkBatch.geo);

  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.storefrontMap,
    emissive: '#fef3c7',
    emissiveMap: textures.storefrontMap,
    emissiveIntensity: 0.08,
    roughness: 0.72,
    metalness: 0.18,
  });
  const podiumBatch = createInstancedBoxes(podiumBoxes, podiumMat, true, true);
  group.add(podiumBatch.mesh);
  disposables.push(podiumMat, podiumBatch.geo);

  if (awningBoxes.length > 0) {
    const awningMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.08,
    });
    const awningBatch = createInstancedBoxes(awningBoxes, awningMat, true, true);
    group.add(awningBatch.mesh);
    disposables.push(awningMat, awningBatch.geo);
  }

  const pilasterMat = new THREE.MeshStandardMaterial({
    color: '#2c3646',
    roughness: 0.58,
    metalness: 0.32,
  });
  const pilasterBatch = createInstancedBoxes(pilasterBoxes, pilasterMat, false, true);
  group.add(pilasterBatch.mesh);
  disposables.push(pilasterMat, pilasterBatch.geo);

  const corniceMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.62,
    metalness: 0.24,
  });
  const corniceBatch = createInstancedBoxes(corniceBoxes, corniceMat, false, true);
  group.add(corniceBatch.mesh);
  disposables.push(corniceMat, corniceBatch.geo);

  const glassBlueMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.glassBlueMap,
    roughnessMap: textures.glassBlueRoughness,
    bumpMap: textures.glassBumpMap,
    emissive: '#dbeafe',
    emissiveMap: textures.glassBlueMap,
    emissiveIntensity: 0.08,
    bumpScale: 0.08,
    roughness: 1.0,
    metalness: 0.58,
  });
  const glassBlueBatch = createInstancedBoxes(glassBlueShafts, glassBlueMat, true, true);
  group.add(glassBlueBatch.mesh);
  disposables.push(glassBlueMat, glassBlueBatch.geo);

  const glassGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.glassGoldMap,
    roughnessMap: textures.glassBlueRoughness,
    bumpMap: textures.glassBumpMap,
    emissive: '#fef08a',
    emissiveMap: textures.glassGoldMap,
    emissiveIntensity: 0.1,
    bumpScale: 0.08,
    roughness: 1.0,
    metalness: 0.52,
  });
  const glassGoldBatch = createInstancedBoxes(glassGoldShafts, glassGoldMat, true, true);
  group.add(glassGoldBatch.mesh);
  disposables.push(glassGoldMat, glassGoldBatch.geo);

  const masonryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.masonryBrickMap,
    bumpMap: textures.masonryBumpMap,
    emissive: '#fde68a',
    emissiveMap: textures.masonryBrickMap,
    emissiveIntensity: 0.06,
    bumpScale: 0.12,
    roughness: 0.78,
    metalness: 0.08,
  });
  const masonryBatch = createInstancedBoxes(masonryShafts, masonryMat, true, true);
  group.add(masonryBatch.mesh);
  disposables.push(masonryMat, masonryBatch.geo);

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.35,
    metalness: 0.78,
  });
  const acBatch = createInstancedBoxes(acUnitBoxes, steelMat, false, true);
  group.add(acBatch.mesh);
  disposables.push(steelMat, acBatch.geo);

  let fanBladeMesh: THREE.InstancedMesh | null = null;
  if (acFanCyls.length > 0) {
    const fanGeo = new THREE.CylinderGeometry(1, 1, 0.28, 10);
    const fanMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.5,
      metalness: 0.6,
    });
    const fanMesh = new THREE.InstancedMesh(fanGeo, fanMat, acFanCyls.length);

    const bladeGeo = new THREE.BoxGeometry(1.75, 0.08, 0.26);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.35,
      metalness: 0.8,
    });
    fanBladeMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, acFanCyls.length);
    for (let i = 0; i < acFanCyls.length; i++) {
      const f = acFanCyls[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(f.r, 1, f.r);
      dummy.updateMatrix();
      fanMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(f.x, f.y + 0.16, f.z);
      dummy.rotation.set(0, i * 0.5, 0);
      dummy.scale.set(f.r, 1, f.r);
      dummy.updateMatrix();
      fanBladeMesh.setMatrixAt(i, dummy.matrix);
    }
    fanMesh.computeBoundingSphere();
    fanBladeMesh.computeBoundingSphere();
    group.add(fanMesh, fanBladeMesh);
    disposables.push(fanGeo, fanMat, bladeGeo, bladeMat);
  }

  // Water Towers
  if (waterTowerLocs.length > 0) {
    const legGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.2, 6);
    const tankGeo = new THREE.CylinderGeometry(1.35, 1.35, 2.4, 12);
    const roofCapGeo = new THREE.ConeGeometry(1.5, 1.1, 12);
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#8b5e3c',
      roughness: 0.85,
      metalness: 0.05,
    });
    const roofCapMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.55,
    });

    const legMesh = new THREE.InstancedMesh(legGeo, steelMat, waterTowerLocs.length * 4);
    const tankMesh = new THREE.InstancedMesh(tankGeo, woodMat, waterTowerLocs.length);
    const capMesh = new THREE.InstancedMesh(roofCapGeo, roofCapMat, waterTowerLocs.length);
    const legOffsets = [
      [-0.8, -0.8],
      [0.8, -0.8],
      [-0.8, 0.8],
      [0.8, 0.8],
    ];
    for (let i = 0; i < waterTowerLocs.length; i++) {
      const wt = waterTowerLocs[i];
      for (let l = 0; l < 4; l++) {
        dummy.position.set(wt.x + legOffsets[l][0], wt.y + 1.1, wt.z + legOffsets[l][1]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        legMesh.setMatrixAt(i * 4 + l, dummy.matrix);
      }
      dummy.position.set(wt.x, wt.y + 3.2, wt.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tankMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(wt.x, wt.y + 4.95, wt.z);
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);
    }
    legMesh.computeBoundingSphere();
    tankMesh.computeBoundingSphere();
    capMesh.computeBoundingSphere();
    freezeStaticMesh(legMesh);
    freezeStaticMesh(tankMesh);
    freezeStaticMesh(capMesh);
    group.add(legMesh, tankMesh, capMesh);
    disposables.push(legGeo, tankGeo, roofCapGeo, woodMat, roofCapMat);
  }

  // Rooftop Antennas & Aviation Beacons
  let beaconMatRef: THREE.MeshStandardMaterial | null = null;
  if (antennaLocs.length > 0) {
    const mastGeo = new THREE.CylinderGeometry(0.08, 0.35, 1, 8);
    const beaconGeo = new THREE.SphereGeometry(0.32, 8, 6);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.6,
      roughness: 0.25,
    });
    beaconMatRef = beaconMat;
    const mastMesh = new THREE.InstancedMesh(mastGeo, steelMat, antennaLocs.length);
    const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, antennaLocs.length);
    for (let i = 0; i < antennaLocs.length; i++) {
      const a = antennaLocs[i];
      dummy.position.set(a.x, a.y + a.h / 2, a.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, a.h, 1);
      dummy.updateMatrix();
      mastMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(a.x, a.y + a.h + 0.25, a.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beaconMesh.setMatrixAt(i, dummy.matrix);
    }
    mastMesh.computeBoundingSphere();
    beaconMesh.computeBoundingSphere();
    freezeStaticMesh(mastMesh);
    freezeStaticMesh(beaconMesh);
    group.add(mastMesh, beaconMesh);
    disposables.push(mastGeo, beaconGeo, beaconMat);
  }

  // Helipads
  if (helipadLocs.length > 0) {
    const padGeo = new THREE.CylinderGeometry(1, 1, 0.18, 20);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.helipadMap,
      roughness: 0.72,
      metalness: 0.08,
    });
    const padMesh = new THREE.InstancedMesh(padGeo, padMat, helipadLocs.length);
    padMesh.receiveShadow = true;
    for (let i = 0; i < helipadLocs.length; i++) {
      const h = helipadLocs[i];
      dummy.position.set(h.x, h.y + 0.09, h.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(h.r, 1, h.r);
      dummy.updateMatrix();
      padMesh.setMatrixAt(i, dummy.matrix);
    }
    padMesh.computeBoundingSphere();
    freezeStaticMesh(padMesh);
    group.add(padMesh);
    disposables.push(padGeo, padMat);
  }

  // Merged gooseneck streetlamp posts + illuminated heads
  let lampHeadMat: THREE.MeshStandardMaterial | null = null;
  if (lampLocs.length > 0) {
    const plinthPart = new THREE.CylinderGeometry(0.22, 0.28, 0.46, 8);
    plinthPart.translate(0, 0.23, 0);
    const polePart = new THREE.CylinderGeometry(0.075, 0.125, 5.2, 8);
    polePart.translate(0, 2.6, 0);
    const armPart = new THREE.BoxGeometry(0.84, 0.1, 0.11);
    armPart.rotateZ(-0.14);
    armPart.translate(0.38, 5.18, 0);
    const lampPostGeo = mergeCityParts([plinthPart, polePart, armPart]);

    const headGeo = new THREE.BoxGeometry(0.85, 0.14, 0.34);
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.38,
      metalness: 0.76,
    });
    lampHeadMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#fef3c7',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const headMat = lampHeadMat;

    const lampPostMesh = new THREE.InstancedMesh(lampPostGeo, poleMat, lampLocs.length);
    const headMesh = new THREE.InstancedMesh(headGeo, headMat, lampLocs.length);
    for (let i = 0; i < lampLocs.length; i++) {
      const l = lampLocs[i];
      dummy.rotation.set(0, l.rotY, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(l.x, 0.24, l.z);
      dummy.updateMatrix();
      lampPostMesh.setMatrixAt(i, dummy.matrix);

      const armOffX = Math.cos(l.rotY) * 0.65;
      const armOffZ = -Math.sin(l.rotY) * 0.65;
      dummy.position.set(l.x + armOffX, 0.24 + 5.12, l.z + armOffZ);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);
    }
    lampPostMesh.computeBoundingSphere();
    headMesh.computeBoundingSphere();
    freezeStaticMesh(lampPostMesh);
    freezeStaticMesh(headMesh);
    group.add(lampPostMesh, headMesh);
    disposables.push(lampPostGeo, headGeo, poleMat, headMat);
  }

  // Merged Red Fire Hydrants on sidewalk corners
  if (hydrantLocs.length > 0) {
    const barrel = new THREE.CylinderGeometry(0.14, 0.16, 0.62, 8);
    barrel.translate(0, 0.31, 0);
    const dome = new THREE.SphereGeometry(0.145, 8, 6);
    dome.translate(0, 0.62, 0);
    const nut = new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6);
    nut.translate(0, 0.76, 0);
    const nozzles = new THREE.CylinderGeometry(0.055, 0.055, 0.42, 6);
    nozzles.rotateZ(Math.PI / 2);
    nozzles.translate(0, 0.46, 0);
    const hydrantGeo = mergeCityParts([barrel, dome, nut, nozzles]);
    const hydrantMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.34,
      metalness: 0.38,
    });
    const hydrantMesh = new THREE.InstancedMesh(hydrantGeo, hydrantMat, hydrantLocs.length);
    for (let i = 0; i < hydrantLocs.length; i++) {
      const h = hydrantLocs[i];
      dummy.position.set(h.x, 0.24, h.z);
      dummy.rotation.set(0, (i * 0.9) % Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hydrantMesh.setMatrixAt(i, dummy.matrix);
    }
    hydrantMesh.computeBoundingSphere();
    freezeStaticMesh(hydrantMesh);
    group.add(hydrantMesh);
    disposables.push(hydrantGeo, hydrantMat);
  }

  // Glass Bus-Stop Shelters along major downtown avenues
  if (shelterLocs.length > 0) {
    const canopy = new THREE.BoxGeometry(3.4, 0.12, 1.55);
    canopy.translate(0, 2.55, 0);
    const postL = new THREE.CylinderGeometry(0.06, 0.07, 2.55, 6);
    postL.translate(-1.55, 1.275, -0.6);
    const postR = new THREE.CylinderGeometry(0.06, 0.07, 2.55, 6);
    postR.translate(1.55, 1.275, -0.6);
    const shelterBench = new THREE.BoxGeometry(2.2, 0.1, 0.42);
    shelterBench.translate(0, 0.52, -0.25);
    const shelterFrameGeo = mergeCityParts([canopy, postL, postR, shelterBench]);
    const shelterGlassGeo = new THREE.BoxGeometry(3.05, 2.15, 0.07);
    shelterGlassGeo.translate(0, 1.35, -0.6);

    const shelterFrameMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.32,
      metalness: 0.82,
    });
    const shelterGlassMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.78,
      transparent: true,
      opacity: 0.65,
    });
    const shelterFrameMesh = new THREE.InstancedMesh(shelterFrameGeo, shelterFrameMat, shelterLocs.length);
    const shelterGlassMesh = new THREE.InstancedMesh(shelterGlassGeo, shelterGlassMat, shelterLocs.length);
    for (let i = 0; i < shelterLocs.length; i++) {
      const s = shelterLocs[i];
      dummy.position.set(s.x, 0.24, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      shelterFrameMesh.setMatrixAt(i, dummy.matrix);
      shelterGlassMesh.setMatrixAt(i, dummy.matrix);
    }
    shelterFrameMesh.computeBoundingSphere();
    shelterGlassMesh.computeBoundingSphere();
    freezeStaticMesh(shelterFrameMesh);
    freezeStaticMesh(shelterGlassMesh);
    group.add(shelterFrameMesh, shelterGlassMesh);
    disposables.push(shelterFrameGeo, shelterGlassGeo, shelterFrameMat, shelterGlassMat);
  }

  // Rooftop Tilted Solar Panel Arrays
  if (solarLocs.length > 0) {
    const solarFrame = new THREE.BoxGeometry(1, 0.08, 1);
    const solarMat = new THREE.MeshStandardMaterial({
      color: '#0f294a',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.12,
      roughness: 0.16,
      metalness: 0.78,
    });
    const solarMesh = new THREE.InstancedMesh(solarFrame, solarMat, solarLocs.length);
    for (let i = 0; i < solarLocs.length; i++) {
      const s = solarLocs[i];
      dummy.position.set(s.x, s.y + 0.48, s.z);
      dummy.rotation.set(-0.34, 0, 0);
      dummy.scale.set(s.w, 1, s.d);
      dummy.updateMatrix();
      solarMesh.setMatrixAt(i, dummy.matrix);
    }
    solarMesh.computeBoundingSphere();
    freezeStaticMesh(solarMesh);
    group.add(solarMesh);
    disposables.push(solarFrame, solarMat);
  }

  // Central Plaza Planter Hedges
  if (hedgeBoxes.length > 0) {
    const hedgeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
    });
    const hedgeBatch = createInstancedBoxes(hedgeBoxes, hedgeMat, true, true);
    group.add(hedgeBatch.mesh);
    disposables.push(hedgeMat, hedgeBatch.geo);
  }

  // Distant Outer Skyline Horizon Ring outside ±249m seawall for deep panoramic vistas
  const outerSkylineBoxes: BoxInstance[] = [];
  const horizonTones = [0x1e293b, 0x263449, 0x334155, 0x1e3a5f];
  for (let i = 0; i < 44; i++) {
    const angle = (i / 44) * Math.PI * 2;
    const dist = 292 + (i % 4) * 20;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const tw = 22 + (i % 5) * 6;
    const td = 22 + ((i * 3) % 5) * 6;
    const th = 48 + ((i * 19) % 108);
    outerSkylineBoxes.push({
      x: tx,
      y: th * 0.5,
      z: tz,
      w: tw,
      h: th,
      d: td,
      color: horizonTones[i % horizonTones.length],
    });
  }
  const outerSkylineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.35,
  });
  const outerSkylineBatch = createInstancedBoxes(outerSkylineBoxes, outerSkylineMat, false, false);
  group.add(outerSkylineBatch.mesh);
  disposables.push(outerSkylineMat, outerSkylineBatch.geo);

  // Plaza park benches (3-part composite: legs + slatted seat + backrest)
  if (benchLocs.length > 0) {
    const seatGeo = new THREE.BoxGeometry(2.0, 0.14, 0.56);
    const backGeo = new THREE.BoxGeometry(2.0, 0.45, 0.1);
    const benchMat = new THREE.MeshStandardMaterial({
      color: '#7c4a2d',
      roughness: 0.78,
      metalness: 0.08,
    });
    const seatMesh = new THREE.InstancedMesh(seatGeo, benchMat, benchLocs.length);
    const backMesh = new THREE.InstancedMesh(backGeo, benchMat, benchLocs.length);
    for (let i = 0; i < benchLocs.length; i++) {
      const b = benchLocs[i];
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(b.x, b.y + 0.45, b.z);
      dummy.updateMatrix();
      seatMesh.setMatrixAt(i, dummy.matrix);

      const backOffZ = Math.cos(b.rotY) * 0.24;
      const backOffX = Math.sin(b.rotY) * 0.24;
      dummy.position.set(b.x + backOffX, b.y + 0.72, b.z + backOffZ);
      dummy.updateMatrix();
      backMesh.setMatrixAt(i, dummy.matrix);
    }
    seatMesh.computeBoundingSphere();
    backMesh.computeBoundingSphere();
    freezeStaticMesh(seatMesh);
    freezeStaticMesh(backMesh);
    group.add(seatMesh, backMesh);
    disposables.push(seatGeo, backGeo, benchMat);
  }

  // Sculpted Urban Trees (octagonal stone planter + soil bed + root-flared branched trunk + 5-cluster layered foliage)
  if (treeLocs.length > 0) {
    const curbOuter = new THREE.CylinderGeometry(1.12, 1.18, 0.36, 8);
    curbOuter.translate(0, 0.18, 0);
    const curbSoil = new THREE.CylinderGeometry(0.95, 0.95, 0.08, 8);
    curbSoil.translate(0, 0.35, 0);
    const planterGeo = mergeCityParts([curbOuter, curbSoil]);

    const mainTrunk = new THREE.CylinderGeometry(0.14, 0.24, 2.45, 8);
    mainTrunk.translate(0, 1.22, 0);
    const rootFlare = new THREE.CylinderGeometry(0.22, 0.36, 0.52, 8);
    rootFlare.translate(0, 0.26, 0);
    const branchA = new THREE.CylinderGeometry(0.06, 0.11, 1.35, 6);
    branchA.rotateZ(0.55);
    branchA.translate(-0.42, 2.38, 0.15);
    const branchB = new THREE.CylinderGeometry(0.06, 0.11, 1.28, 6);
    branchB.rotateZ(-0.52);
    branchB.rotateY(0.45);
    branchB.translate(0.4, 2.45, -0.14);
    const trunkGeo = mergeCityParts([mainTrunk, rootFlare, branchA, branchB]);

    const crownGeo = new THREE.DodecahedronGeometry(1.18, 1);
    const planterMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.84,
      metalness: 0.08,
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#5a3d2b',
      roughness: 0.9,
      metalness: 0.02,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.02,
    });

    const planterMesh = new THREE.InstancedMesh(planterGeo, planterMat, treeLocs.length);
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeLocs.length);
    const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeLocs.length * 5);
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;

    const tint = new THREE.Color();
    const lobeTint = new THREE.Color();
    const lobeOffsets: Array<[number, number, number, number, number]> = [
      [0, 3.85, 0, 1.05, 1.0],
      [-0.78, 3.18, 0.45, 0.78, 0.92],
      [0.76, 3.22, -0.42, 0.82, 1.08],
      [-0.36, 3.45, -0.68, 0.74, 0.96],
      [0.42, 3.42, 0.65, 0.72, 1.04],
    ];

    for (let i = 0; i < treeLocs.length; i++) {
      const t = treeLocs[i];
      const baseRot = (i * 0.7) % Math.PI;
      dummy.rotation.set(0, baseRot, 0);

      dummy.position.set(t.x, t.y, t.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      planterMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 0.16, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      tint.setHex(t.tint);
      const cosR = Math.cos(baseRot);
      const sinR = Math.sin(baseRot);
      for (let l = 0; l < 5; l++) {
        const [ox, oy, oz, ls, shade] = lobeOffsets[l];
        dummy.position.set(
          t.x + (ox * cosR - oz * sinR) * t.scale,
          t.y + oy * t.scale,
          t.z + (ox * sinR + oz * cosR) * t.scale,
        );
        dummy.rotation.set(l * 0.4, baseRot + l * 0.8, 0);
        dummy.scale.set(t.scale * ls, t.scale * ls * 0.88, t.scale * ls);
        dummy.updateMatrix();
        crownMesh.setMatrixAt(i * 5 + l, dummy.matrix);
        lobeTint.copy(tint).multiplyScalar(shade);
        crownMesh.setColorAt(i * 5 + l, lobeTint);
      }
    }
    planterMesh.computeBoundingSphere();
    trunkMesh.computeBoundingSphere();
    crownMesh.computeBoundingSphere();
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
    freezeStaticMesh(planterMesh);
    freezeStaticMesh(trunkMesh);
    freezeStaticMesh(crownMesh);
    group.add(planterMesh, trunkMesh, crownMesh);
    disposables.push(planterGeo, trunkGeo, crownGeo, planterMat, trunkMat, crownMat);
  }

  // Downtown Elevated Glass Skybridges anchored cleanly between real opposing towers across avenues
  const skybridgeSpecs: Array<{ x: number; y: number; z: number; w: number; d: number; id: string }> = [];
  const mainBuildings = colliders.filter(
    (c) => c.isBuilding && c.id.endsWith('-main') && c.maxY > 36 && Math.abs(c.minZ) < 120,
  );
  const avenueSeamXs = [34, -34];
  for (let sIdx = 0; sIdx < avenueSeamXs.length; sIdx++) {
    const seamX = avenueSeamXs[sIdx];
    let bestPair: { left: AabbCollider; right: AabbCollider; zMin: number; zMax: number } | null = null;
    for (let i = 0; i < mainBuildings.length; i++) {
      const a = mainBuildings[i];
      if (a.maxX >= seamX || seamX - a.maxX > 24) continue;
      for (let j = 0; j < mainBuildings.length; j++) {
        const b = mainBuildings[j];
        if (b.minX <= seamX || b.minX - seamX > 24) continue;
        const ovMinZ = Math.max(a.minZ, b.minZ);
        const ovMaxZ = Math.min(a.maxZ, b.maxZ);
        if (ovMaxZ - ovMinZ >= 6.0 && Math.min(a.maxY, b.maxY) > 34) {
          if (!bestPair || (ovMaxZ - ovMinZ) > (bestPair.zMax - bestPair.zMin)) {
            bestPair = { left: a, right: b, zMin: ovMinZ, zMax: ovMaxZ };
          }
        }
      }
    }
    if (bestPair) {
      const startX = bestPair.left.maxX - 1.4;
      const endX = bestPair.right.minX + 1.4;
      const bridgeY = Math.min(28, Math.min(bestPair.left.maxY, bestPair.right.maxY) - 8);
      skybridgeSpecs.push({
        x: (startX + endX) * 0.5,
        y: bridgeY,
        z: (bestPair.zMin + bestPair.zMax) * 0.5,
        w: endX - startX,
        d: 4.4,
        id: `skybridge-${sIdx}`,
      });
    }
  }
  const bridgeFrameMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.35,
    metalness: 0.75,
  });
  const bridgeGlassMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#0284c7',
    emissiveIntensity: 0.25,
    roughness: 0.12,
    metalness: 0.85,
  });
  for (const sb of skybridgeSpecs) {
    const deckGeo = new THREE.BoxGeometry(sb.w, 0.75, sb.d);
    const bodyGeo = new THREE.BoxGeometry(sb.w - 0.6, 2.8, sb.d - 0.5);
    const roofGeo = new THREE.BoxGeometry(sb.w, 0.45, sb.d + 0.3);

    const deck = new THREE.Mesh(deckGeo, bridgeFrameMat);
    deck.position.set(sb.x, sb.y, sb.z);
    deck.castShadow = true;
    deck.receiveShadow = true;

    const glassBody = new THREE.Mesh(bodyGeo, bridgeGlassMat);
    glassBody.position.set(sb.x, sb.y + 1.65, sb.z);

    const bridgeRoof = new THREE.Mesh(roofGeo, bridgeFrameMat);
    bridgeRoof.position.set(sb.x, sb.y + 3.25, sb.z);
    bridgeRoof.castShadow = true;
    bridgeRoof.receiveShadow = true;

    group.add(deck, glassBody, bridgeRoof);
    disposables.push(deckGeo, bodyGeo, roofGeo);
    colliders.push({
      id: sb.id,
      minX: sb.x - sb.w / 2,
      maxX: sb.x + sb.w / 2,
      minY: sb.y - 0.35,
      maxY: sb.y + 3.5,
      minZ: sb.z - sb.d / 2,
      maxZ: sb.z + sb.d / 2,
      isBuilding: true,
      isPerchable: true,
    });
  }
  disposables.push(bridgeFrameMat, bridgeGlassMat);

  // Illuminated Skyscraper Crowns & Podium Neon Billboards
  let crownGlowMat: THREE.MeshStandardMaterial | null = null;
  if (crownGlowBoxes.length > 0) {
    crownGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: '#38bdf8',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.4,
    });
    const crownBatch = createInstancedBoxes(crownGlowBoxes, crownGlowMat, false, false);
    group.add(crownBatch.mesh);
    disposables.push(crownGlowMat, crownBatch.geo);
  }

  let billboardFaceMat: THREE.MeshStandardMaterial | null = null;
  if (billboardLocs.length > 0) {
    const frameGeo = new THREE.BoxGeometry(1, 1, 0.24);
    const faceGeo = new THREE.BoxGeometry(0.92, 0.82, 0.28);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.35,
      metalness: 0.8,
    });
    billboardFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const frameMesh = new THREE.InstancedMesh(frameGeo, frameMat, billboardLocs.length);
    const faceMesh = new THREE.InstancedMesh(faceGeo, billboardFaceMat, billboardLocs.length);
    const col = new THREE.Color();
    for (let i = 0; i < billboardLocs.length; i++) {
      const b = billboardLocs[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.w, b.h, 1);
      dummy.updateMatrix();
      frameMesh.setMatrixAt(i, dummy.matrix);
      faceMesh.setMatrixAt(i, dummy.matrix);
      col.setHex(b.color);
      faceMesh.setColorAt(i, col);
    }
    frameMesh.computeBoundingSphere();
    faceMesh.computeBoundingSphere();
    if (faceMesh.instanceColor) faceMesh.instanceColor.needsUpdate = true;
    group.add(frameMesh, faceMesh);
    disposables.push(frameGeo, faceGeo, frameMat, billboardFaceMat);
  }

  // Intersection Traffic Signal Poles & Sleek Multi-Part Signal Heads
  const sigCount = intersectionSignalCoords.length;
  const sigPoleGeo = new THREE.CylinderGeometry(0.1, 0.14, 5.4, 6);
  const sigArmGeo = new THREE.BoxGeometry(3.4, 0.14, 0.14);
  const sigHousingGeo = new THREE.BoxGeometry(0.46, 1.05, 0.34);
  const sigLensGeo = new THREE.BoxGeometry(0.24, 0.24, 0.38);
  const sigPoleMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.45,
    metalness: 0.7,
  });
  const nsSigMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const ewSigMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const sigPoleMesh = new THREE.InstancedMesh(sigPoleGeo, sigPoleMat, sigCount * 2);
  const sigArmMesh = new THREE.InstancedMesh(sigArmGeo, sigPoleMat, sigCount * 2);
  const sigHousingMesh = new THREE.InstancedMesh(sigHousingGeo, sigPoleMat, sigCount * 2);
  const nsSigHeadMesh = new THREE.InstancedMesh(sigLensGeo, nsSigMat, sigCount);
  const ewSigHeadMesh = new THREE.InstancedMesh(sigLensGeo, ewSigMat, sigCount);

  for (let i = 0; i < sigCount; i++) {
    const { x, z } = intersectionSignalCoords[i];
    // Corner 1: N-S signal
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(x - 10.6, 2.7, z - 10.6);
    dummy.updateMatrix();
    sigPoleMesh.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(x - 9.0, 5.2, z - 10.6);
    dummy.updateMatrix();
    sigArmMesh.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(x - 7.6, 5.0, z - 10.6);
    dummy.updateMatrix();
    sigHousingMesh.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(x - 7.6, 4.78, z - 10.6);
    dummy.updateMatrix();
    nsSigHeadMesh.setMatrixAt(i, dummy.matrix);

    // Corner 2: E-W signal
    dummy.position.set(x + 10.6, 2.7, z + 10.6);
    dummy.updateMatrix();
    sigPoleMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
    dummy.rotation.set(0, Math.PI / 2, 0);
    dummy.position.set(x + 10.6, 5.2, z + 9.0);
    dummy.updateMatrix();
    sigArmMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
    dummy.position.set(x + 10.6, 5.0, z + 7.6);
    dummy.updateMatrix();
    sigHousingMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
    dummy.position.set(x + 10.6, 5.22, z + 7.6);
    dummy.updateMatrix();
    ewSigHeadMesh.setMatrixAt(i, dummy.matrix);
  }
  sigPoleMesh.computeBoundingSphere();
  sigArmMesh.computeBoundingSphere();
  sigHousingMesh.computeBoundingSphere();
  nsSigHeadMesh.computeBoundingSphere();
  ewSigHeadMesh.computeBoundingSphere();
  freezeStaticMesh(sigPoleMesh);
  freezeStaticMesh(sigArmMesh);
  freezeStaticMesh(sigHousingMesh);
  freezeStaticMesh(nsSigHeadMesh);
  freezeStaticMesh(ewSigHeadMesh);
  group.add(sigPoleMesh, sigArmMesh, sigHousingMesh, nsSigHeadMesh, ewSigHeadMesh);
  disposables.push(
    sigPoleGeo,
    sigArmGeo,
    sigHousingGeo,
    sigLensGeo,
    sigPoleMat,
    nsSigMat,
    ewSigMat,
  );

  // Soaring City Birds / Swifts circling downtown skyline canyons
  const birdBody = new THREE.BoxGeometry(0.14, 0.08, 0.44);
  const birdWingL = new THREE.BoxGeometry(0.56, 0.04, 0.22);
  birdWingL.rotateZ(0.26);
  birdWingL.translate(-0.28, 0.07, 0);
  const birdWingR = new THREE.BoxGeometry(0.56, 0.04, 0.22);
  birdWingR.rotateZ(-0.26);
  birdWingR.translate(0.28, 0.07, 0);
  const birdGeo = mergeCityParts([birdBody, birdWingL, birdWingR]);
  const birdMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.6,
    metalness: 0.1,
  });
  const birdFlocks = Array.from({ length: 24 }, (_, idx) => {
    const flockIdx = Math.floor(idx / 6);
    const centers = [
      { x: 0, z: 0, r: 22, y: 26 },
      { x: 34, z: -34, r: 28, y: 38 },
      { x: -34, z: -34, r: 24, y: 46 },
      { x: 34, z: 34, r: 26, y: 34 },
    ];
    const c = centers[flockIdx];
    return {
      cx: c.x,
      cz: c.z,
      radius: c.r + (idx % 6) * 2.1,
      baseY: c.y + (idx % 6) * 2.4,
      speed: (flockIdx % 2 === 0 ? 1 : -1) * (0.28 + (idx % 5) * 0.045),
      phase: idx * 0.85,
    };
  });
  const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, birdFlocks.length);
  birdMesh.frustumCulled = false;
  group.add(birdMesh);
  disposables.push(birdGeo, birdMat);

  // Sky Patrol & News Helicopters circling downtown skyline
  const heliOrbitSpecs = [
    { cx: 14, cz: -52, radius: 66, altitude: 68, speed: 0.24, phase: 0.4, bodyColor: '#1e3a8a', stripeColor: '#f59e0b' },
    { cx: -22, cz: -72, radius: 84, altitude: 82, speed: -0.19, phase: 2.3, bodyColor: '#0f172a', stripeColor: '#38bdf8' },
    { cx: 0, cz: 20, radius: 74, altitude: 74, speed: 0.21, phase: 4.1, bodyColor: '#7f1d1d', stripeColor: '#f8fafc' },
  ];
  const heliBodyGeo = new THREE.BoxGeometry(1.5, 1.35, 4.1);
  const heliCabGeo = new THREE.SphereGeometry(0.95, 10, 8);
  heliCabGeo.scale(0.84, 0.72, 1.35);
  const heliTailGeo = new THREE.BoxGeometry(0.32, 0.34, 4.2);
  const heliFinGeo = new THREE.BoxGeometry(0.14, 0.95, 0.55);
  const heliSkidGeo = new THREE.BoxGeometry(0.12, 0.1, 3.2);
  const heliRotorGeo = new THREE.BoxGeometry(6.2, 0.06, 0.26);
  const heliTailRotorGeo = new THREE.BoxGeometry(0.08, 1.05, 0.18);
  const heliStrobeGeo = new THREE.SphereGeometry(0.18, 6, 6);

  const heliCabMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#0284c7',
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.8,
  });
  const heliRotorMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.3,
    metalness: 0.85,
  });
  const heliStrobeMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const helicopters: Array<{
    root: THREE.Group;
    mainRotor: THREE.Group;
    tailRotor: THREE.Mesh;
    spec: (typeof heliOrbitSpecs)[number];
  }> = [];

  for (let i = 0; i < heliOrbitSpecs.length; i++) {
    const spec = heliOrbitSpecs[i];
    const hRoot = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: spec.bodyColor,
      roughness: 0.35,
      metalness: 0.65,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: spec.stripeColor,
      emissive: spec.stripeColor,
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.4,
    });

    const body = new THREE.Mesh(heliBodyGeo, hullMat);
    const cabin = new THREE.Mesh(heliCabGeo, heliCabMat);
    cabin.position.set(0, -0.05, 1.45);
    const tail = new THREE.Mesh(heliTailGeo, accentMat);
    tail.position.set(0, 0.22, -3.45);
    const fin = new THREE.Mesh(heliFinGeo, accentMat);
    fin.position.set(0, 0.62, -5.25);

    const skidL = new THREE.Mesh(heliSkidGeo, heliRotorMat);
    skidL.position.set(-0.78, -0.95, 0.2);
    const skidR = new THREE.Mesh(heliSkidGeo, heliRotorMat);
    skidR.position.set(0.78, -0.95, 0.2);

    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 0.92, 0.15);
    const bladeA = new THREE.Mesh(heliRotorGeo, heliRotorMat);
    const bladeB = new THREE.Mesh(heliRotorGeo, heliRotorMat);
    bladeB.rotation.y = Math.PI / 2;
    mainRotor.add(bladeA, bladeB);

    const tailRotor = new THREE.Mesh(heliTailRotorGeo, heliRotorMat);
    tailRotor.position.set(0.24, 0.6, -5.25);

    const strobe = new THREE.Mesh(heliStrobeGeo, heliStrobeMat);
    strobe.position.set(0, 1.15, -5.25);

    hRoot.add(body, cabin, tail, fin, skidL, skidR, mainRotor, tailRotor, strobe);
    group.add(hRoot);
    disposables.push(hullMat, accentMat);
    helicopters.push({ root: hRoot, mainRotor, tailRotor, spec });
  }
  disposables.push(
    heliBodyGeo,
    heliCabGeo,
    heliTailGeo,
    heliFinGeo,
    heliSkidGeo,
    heliRotorGeo,
    heliTailRotorGeo,
    heliStrobeGeo,
    heliCabMat,
    heliRotorMat,
    heliStrobeMat,
  );

  // Animated Rooftop & Street Grate Steam Plumes (lightweight pooled rising puffs)
  const steamSources: Array<{ x: number; y: number; z: number; spread: number }> = [];
  for (let i = 0; i < acFanCyls.length && steamSources.length < 18; i += 4) {
    const f = acFanCyls[i];
    steamSources.push({ x: f.x, y: f.y + 0.35, z: f.z, spread: 0.7 });
  }
  // Street-level steam grates along Midtown Canyon
  steamSources.push(
    { x: 24.5, y: 0.18, z: -26, spread: 0.55 },
    { x: 43.5, y: 0.18, z: -58, spread: 0.55 },
    { x: -24.5, y: 0.18, z: -42, spread: 0.55 },
    { x: 24.5, y: 0.18, z: 6, spread: 0.55 },
  );
  const puffsPerSource = 3;
  const steamGeo = new THREE.DodecahedronGeometry(0.65, 1);
  const steamMat = new THREE.MeshBasicMaterial({
    color: '#e2e8f0',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const steamMesh = new THREE.InstancedMesh(
    steamGeo,
    steamMat,
    Math.max(1, steamSources.length * puffsPerSource),
  );
  steamMesh.frustumCulled = false;
  group.add(steamMesh);
  disposables.push(steamGeo, steamMat);

  let lastSignalKey = '';
  const updateTrafficSignals = (nsGreen: boolean, amberPhase: boolean) => {
    const key = `${nsGreen}-${amberPhase}`;
    if (key === lastSignalKey) return;
    lastSignalKey = key;

    if (nsGreen) {
      const col = amberPhase ? '#f59e0b' : '#22c55e';
      nsSigMat.color.set(col);
      nsSigMat.emissive.set(col);
      ewSigMat.color.set('#ef4444');
      ewSigMat.emissive.set('#ef4444');
    } else {
      const col = amberPhase ? '#f59e0b' : '#22c55e';
      ewSigMat.color.set(col);
      ewSigMat.emissive.set(col);
      nsSigMat.color.set('#ef4444');
      nsSigMat.emissive.set('#ef4444');
    }
  };

  const setLightingMood = (mode: 'day' | 'sunset' | 'night') => {
    const winLevel = mode === 'night' ? 1.15 : mode === 'sunset' ? 0.48 : 0.08;
    podiumMat.emissiveIntensity = mode === 'night' ? 1.1 : mode === 'sunset' ? 0.45 : 0.08;
    glassBlueMat.emissiveIntensity = winLevel;
    glassGoldMat.emissiveIntensity = winLevel * 1.15;
    masonryMat.emissiveIntensity = winLevel * 0.78;
    if (lampHeadMat) {
      lampHeadMat.emissiveIntensity = mode === 'night' ? 2.6 : mode === 'sunset' ? 1.45 : 0.45;
    }
    if (crownGlowMat) {
      crownGlowMat.emissiveIntensity = mode === 'night' ? 1.9 : mode === 'sunset' ? 1.2 : 0.55;
    }
    if (billboardFaceMat) {
      billboardFaceMat.emissiveIntensity = mode === 'night' ? 1.65 : mode === 'sunset' ? 1.1 : 0.65;
    }
    steamMat.opacity = mode === 'night' ? 0.16 : 0.24;
  };

  // 3D Custom Waypoint Sky-Beacon (toggled from Tactical Map)
  const waypointGroup = new THREE.Group();
  waypointGroup.visible = false;
  const wpRingGeo = new THREE.TorusGeometry(2.2, 0.14, 8, 28);
  wpRingGeo.rotateX(Math.PI / 2);
  const wpRingMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.85,
  });
  const wpRingMesh = new THREE.Mesh(wpRingGeo, wpRingMat);
  wpRingMesh.position.y = 0.5;
  const wpBeamGeo = new THREE.CylinderGeometry(0.28, 0.75, 160, 12, 1, true);
  const wpBeamMat = new THREE.MeshBasicMaterial({
    color: '#06b6d4',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wpBeamMesh = new THREE.Mesh(wpBeamGeo, wpBeamMat);
  wpBeamMesh.position.y = 80;
  waypointGroup.add(wpRingMesh, wpBeamMesh);
  group.add(waypointGroup);
  disposables.push(wpRingGeo, wpRingMat, wpBeamGeo, wpBeamMat);

  const setWaypointBeacon = (pos: { x: number; z: number } | null) => {
    if (!pos) {
      waypointGroup.visible = false;
      return;
    }
    waypointGroup.visible = true;
    waypointGroup.position.set(pos.x, 0.25, pos.z);
  };

  let cityClock = 0;
  const updateCityMotion = (dt: number) => {
    cityClock += dt;
    if (waypointGroup.visible) {
      const s = 1 + Math.sin(cityClock * 4.5) * 0.14;
      wpRingMesh.scale.set(s, 1, s);
      wpBeamMesh.rotation.y += dt * 1.6;
    }
    if (plazaCrestMesh) {
      plazaCrestMesh.rotation.y += dt * 1.45;
      plazaCrestMesh.position.y = 0.24 + 9.45 + Math.sin(cityClock * 2.4) * 0.16;
    }
    if (plazaWaterMat) {
      plazaWaterMat.emissiveIntensity = 0.45 + Math.sin(cityClock * 3.0) * 0.14;
    }
    if (fountainJetMesh) {
      for (let i = 0; i < fountainJetCount; i++) {
        const ang = (i / fountainJetCount) * Math.PI * 2;
        const jx = fountainCenter.x + Math.cos(ang) * 4.2;
        const jz = fountainCenter.z + Math.sin(ang) * 4.2;
        const pulse = 1.9 + Math.sin(cityClock * 4.6 + i * 0.9) * 0.55;
        dummy.position.set(jx, 0.24 + 0.42, jz);
        dummy.rotation.set(0, -ang, 0.36);
        dummy.scale.set(1, pulse, 1);
        dummy.updateMatrix();
        fountainJetMesh.setMatrixAt(i, dummy.matrix);
      }
      fountainJetMesh.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < birdFlocks.length; i++) {
      const b = birdFlocks[i];
      const ang = b.phase + cityClock * b.speed;
      const bx = b.cx + Math.cos(ang) * b.radius;
      const bz = b.cz + Math.sin(ang) * b.radius;
      const by = b.baseY + Math.sin(cityClock * 1.8 + b.phase) * 1.8;
      const dirSign = b.speed >= 0 ? 1 : -1;
      const heading = Math.atan2(-Math.sin(ang) * dirSign, Math.cos(ang) * dirSign);
      const wingFlap = 0.72 + Math.sin(cityClock * 9.5 + b.phase * 3) * 0.32;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(Math.sin(cityClock * 2.5 + b.phase) * 0.1, heading, -0.26 * dirSign);
      dummy.scale.set(1, wingFlap, 1);
      dummy.updateMatrix();
      birdMesh.setMatrixAt(i, dummy.matrix);
    }
    birdMesh.instanceMatrix.needsUpdate = true;

    // Patrol Helicopters
    for (let i = 0; i < helicopters.length; i++) {
      const h = helicopters[i];
      const ang = h.spec.phase + cityClock * h.spec.speed;
      const hx = h.spec.cx + Math.cos(ang) * h.spec.radius;
      const hz = h.spec.cz + Math.sin(ang) * h.spec.radius;
      const hy = h.spec.altitude + Math.sin(cityClock * 1.1 + h.spec.phase) * 2.2;
      const dirSign = h.spec.speed >= 0 ? 1 : -1;
      const yaw = Math.atan2(-Math.sin(ang) * dirSign, Math.cos(ang) * dirSign);
      h.root.position.set(hx, hy, hz);
      h.root.rotation.set(0.14, yaw, -0.16 * dirSign);
      h.mainRotor.rotation.y += dt * 24;
      h.tailRotor.rotation.x += dt * 32;
    }
    heliStrobeMat.emissiveIntensity = (Math.sin(cityClock * 7.5) > 0.45 ? 3.2 : 0.25);

    // Steam Plumes
    let sIdx = 0;
    for (let i = 0; i < steamSources.length; i++) {
      const src = steamSources[i];
      for (let p = 0; p < puffsPerSource; p++) {
        const lifeT = ((cityClock * 0.38 + i * 0.19 + p / puffsPerSource) % 1 + 1) % 1;
        const riseY = src.y + lifeT * 5.2;
        const driftX = src.x + Math.sin(cityClock * 1.4 + i + p) * src.spread * lifeT;
        const driftZ = src.z + Math.cos(cityClock * 1.1 + i + p) * src.spread * lifeT;
        const sc = Math.sin(lifeT * Math.PI) * (0.75 + lifeT * 1.1);
        dummy.position.set(driftX, riseY, driftZ);
        dummy.rotation.set(lifeT * 2, lifeT * 1.5, 0);
        dummy.scale.set(sc, sc * 0.85, sc);
        dummy.updateMatrix();
        steamMesh.setMatrixAt(sIdx++, dummy.matrix);
      }
    }
    steamMesh.count = sIdx;
    steamMesh.instanceMatrix.needsUpdate = true;

    if (beaconMatRef) {
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(cityClock * 3.4), 3);
      beaconMatRef.emissiveIntensity = 0.45 + pulse * 2.1;
    }
    if (fanBladeMesh && acFanCyls.length > 0) {
      for (let i = 0; i < acFanCyls.length; i++) {
        const f = acFanCyls[i];
        dummy.position.set(f.x, f.y + 0.16, f.z);
        dummy.rotation.set(0, cityClock * (4.2 + (i % 3) * 1.1) + i * 0.5, 0);
        dummy.scale.set(f.r, 1, f.r);
        dummy.updateMatrix();
        fanBladeMesh.setMatrixAt(i, dummy.matrix);
      }
      fanBladeMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const colliderGrid = buildColliderGrid(colliders);

  return {
    group,
    colliders,
    colliderGrid,
    buildingFootprints,
    intersectionSignalCoords,
    updateTrafficSignals,
    updateCityMotion,
    setLightingMood,
    setWaypointBeacon,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
