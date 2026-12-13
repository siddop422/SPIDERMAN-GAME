import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KinematicBody } from '../physics/PhysicsWorld';
import { CITY_AVENUE_WIDTH, CITY_GRID_RADIUS, CITY_PITCH } from './CityBuilder';

export type VehicleType = 'sedan' | 'taxi' | 'suv' | 'truck';

export interface VehicleAgent {
  id: number;
  type: VehicleType;
  axis: 'ns' | 'ew';
  dir: 1 | -1;
  laneCoord: number; // fixed x for ns, fixed z for ew
  posAlong: number; // z for ns, x for ew
  yaw: number;
  steerAngle: number;
  rollAngle: number;
  speed: number;
  maxSpeed: number;
  length: number;
  width: number;
  height: number;
  braking: boolean;
  turningAmber: boolean;
  turnSignalSide: -1 | 0 | 1;
  colorHex: number;
}

export interface SignalPhase {
  nsGreen: boolean;
  ewGreen: boolean;
  amber: boolean;
}

const CITY_RING_EXTENT = CITY_GRID_RADIUS * CITY_PITCH + CITY_PITCH * 0.5; // 238m outer ring avenue center
const INTERSECTION_HALF = CITY_AVENUE_WIDTH * 0.5; // 11m

export function targetYawForAxisDir(axis: 'ns' | 'ew', dir: 1 | -1): number {
  return axis === 'ns' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function getTrafficSignalPhase(simTime: number): SignalPhase {
  const cycle = simTime % 12;
  if (cycle < 4.8) return { nsGreen: true, ewGreen: false, amber: false };
  if (cycle < 6.0) return { nsGreen: true, ewGreen: false, amber: true };
  if (cycle < 10.8) return { nsGreen: false, ewGreen: true, amber: false };
  return { nsGreen: false, ewGreen: true, amber: true };
}

export function createTrafficVehicles(count = 48): VehicleAgent[] {
  const vehicles: VehicleAgent[] = [];
  const laneOffsets: number[] = [];
  for (let i = -CITY_GRID_RADIUS - 1; i <= CITY_GRID_RADIUS; i++) {
    laneOffsets.push(i * CITY_PITCH + CITY_PITCH * 0.5);
  }

  const sedanColors = [0x1d4ed8, 0xb91c1c, 0x475569, 0x0f766e, 0xe2e8f0, 0x334155];
  const specs: Record<VehicleType, { len: number; wid: number; h: number; spd: number }> = {
    sedan: { len: 4.35, wid: 1.88, h: 1.48, spd: 13.5 },
    taxi: { len: 4.35, wid: 1.88, h: 1.54, spd: 14.5 },
    suv: { len: 4.85, wid: 2.02, h: 1.82, spd: 12.2 },
    truck: { len: 7.5, wid: 2.38, h: 2.98, spd: 10.2 },
  };

  for (let i = 0; i < count; i++) {
    const axis: 'ns' | 'ew' = i % 2 === 0 ? 'ns' : 'ew';
    const dir: 1 | -1 = Math.floor(i / 2) % 2 === 0 ? 1 : -1;
    const roadBase = laneOffsets[(i * 3) % laneOffsets.length];
    // Right-hand lane rule:
    const laneOffset = axis === 'ns' ? (dir === 1 ? -4.6 : 4.6) : dir === 1 ? 4.6 : -4.6;

    const r = i % 7;
    const type: VehicleType =
      r === 0 || r === 3 ? 'taxi' : r === 1 || r === 5 ? 'sedan' : r === 2 ? 'suv' : 'truck';
    const spec = specs[type];
    const slotAlong = ((i * 73) % 416) - 208;

    vehicles.push({
      id: i,
      type,
      axis,
      dir,
      laneCoord: roadBase + laneOffset,
      posAlong: slotAlong,
      yaw: targetYawForAxisDir(axis, dir),
      steerAngle: 0,
      rollAngle: 0,
      speed: spec.spd * 0.7,
      maxSpeed: spec.spd + (i % 3) * 0.8,
      length: spec.len,
      width: spec.wid,
      height: spec.h,
      braking: false,
      turningAmber: false,
      turnSignalSide: 0,
      colorHex:
        type === 'taxi'
          ? 0xfacc15
          : type === 'truck'
            ? 0x3b82f6
            : sedanColors[i % sedanColors.length],
    });
  }

  // Guarantee a yellow taxi, red sedan, & box truck cleanly spaced along hero avenue (x = 34)
  if (vehicles.length >= 2) {
    vehicles[1].axis = 'ns';
    vehicles[1].dir = -1;
    vehicles[1].type = 'taxi';
    vehicles[1].colorHex = 0xfacc15;
    vehicles[1].laneCoord = 34 + 4.6;
    vehicles[1].posAlong = -16;
    vehicles[1].yaw = targetYawForAxisDir('ns', -1);
    vehicles[1].length = specs.taxi.len;
    vehicles[1].width = specs.taxi.wid;
    vehicles[1].height = specs.taxi.h;
  }
  if (vehicles.length >= 4) {
    vehicles[3].axis = 'ns';
    vehicles[3].dir = 1;
    vehicles[3].type = 'sedan';
    vehicles[3].colorHex = 0xb91c1c;
    vehicles[3].laneCoord = 34 - 4.6;
    vehicles[3].posAlong = -52;
    vehicles[3].yaw = targetYawForAxisDir('ns', 1);
    vehicles[3].length = specs.sedan.len;
    vehicles[3].width = specs.sedan.wid;
    vehicles[3].height = specs.sedan.h;
  }
  if (vehicles.length >= 6) {
    vehicles[5].axis = 'ns';
    vehicles[5].dir = -1;
    vehicles[5].type = 'truck';
    vehicles[5].colorHex = 0x2563eb;
    vehicles[5].laneCoord = 34 + 4.6;
    vehicles[5].posAlong = -78;
    vehicles[5].yaw = targetYawForAxisDir('ns', -1);
    vehicles[5].length = specs.truck.len;
    vehicles[5].width = specs.truck.wid;
    vehicles[5].height = specs.truck.h;
  }

  // De-overlap any vehicles sharing the exact same lane & direction at spawn
  for (let i = 0; i < vehicles.length; i++) {
    const a = vehicles[i];
    for (let j = 0; j < i; j++) {
      const b = vehicles[j];
      if (a.axis !== b.axis || a.dir !== b.dir) continue;
      if (Math.abs(a.laneCoord - b.laneCoord) > 1.6) continue;
      const minSep = (a.length + b.length) * 0.5 + 8.0;
      if (Math.abs(a.posAlong - b.posAlong) < minSep) {
        a.posAlong -= a.dir * (minSep + 4.0);
        if (a.posAlong < -215) a.posAlong += 420;
        if (a.posAlong > 215) a.posAlong -= 420;
      }
    }
  }

  return vehicles;
}

/**
 * Steps all traffic agents with smooth intersection/perimeter turning, lane spacing,
 * red-light stopping at crosswalks, suspension roll, front-wheel steering, and player yielding.
 */
export function stepTrafficAgents(
  vehicles: VehicleAgent[],
  simTime: number,
  dt: number,
  playerPos: { x: number; y: number; z: number },
): SignalPhase {
  const signal = getTrafficSignalPhase(simTime);

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    let targetSpeed = v.maxSpeed;
    v.braking = false;

    const vx = v.axis === 'ns' ? v.laneCoord : v.posAlong;
    const vz = v.axis === 'ns' ? v.posAlong : v.laneCoord;

    // 1. Check ahead for red/amber traffic signal before entering next intersection
    const canGo = v.axis === 'ns' ? signal.nsGreen && !signal.amber : signal.ewGreen && !signal.amber;
    if (!canGo) {
      const pitch = CITY_PITCH;
      const offsetPos = v.posAlong - pitch * 0.5;
      const cellIdx =
        v.dir === 1 ? Math.ceil(offsetPos / pitch) : Math.floor(offsetPos / pitch);
      const nextInterCenter = cellIdx * pitch + pitch * 0.5;
      const stopLine = nextInterCenter - v.dir * (INTERSECTION_HALF + 2.5 + v.length * 0.5);
      const distToStop = (stopLine - v.posAlong) * v.dir;

      if (distToStop >= -0.6 && distToStop < 23) {
        targetSpeed =
          distToStop < 1.6 ? 0 : Math.min(targetSpeed, (distToStop - 1.4) * 1.25);
        v.braking = true;
      }
    }

    // 2. Check leading vehicle in the same lane & avoid entering occupied intersections
    for (let j = 0; j < vehicles.length; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.axis === v.axis && other.dir === v.dir) {
        if (Math.abs(other.laneCoord - v.laneCoord) > 1.6) continue;
        const gap = (other.posAlong - v.posAlong) * v.dir - (v.length * 0.5 + other.length * 0.5);
        if (gap > -(v.length * 0.6) && gap < 15.5) {
          if (gap < 3.6) {
            targetSpeed = 0;
          } else {
            targetSpeed = Math.min(targetSpeed, other.speed * (gap / 10));
          }
          v.braking = true;
        }
      } else if (other.axis !== v.axis) {
        // Cross-traffic yield if perpendicular vehicle is currently clearing the intersection box ahead
        const ox = other.axis === 'ns' ? other.laneCoord : other.posAlong;
        const oz = other.axis === 'ns' ? other.posAlong : other.laneCoord;
        const fwdDist = v.axis === 'ns' ? (oz - vz) * v.dir : (ox - vx) * v.dir;
        const latDist = Math.abs(v.axis === 'ns' ? ox - vx : oz - vz);
        if (fwdDist > 0 && fwdDist < v.length * 0.5 + 8.5 && latDist < other.length * 0.5 + v.width * 0.8) {
          targetSpeed = 0;
          v.braking = true;
        }
      }
    }

    // 3. Yield if hero stands directly in front on street level
    if (playerPos.y < 2.2) {
      const dx = playerPos.x - vx;
      const dz = playerPos.z - vz;
      const fwdDist = v.axis === 'ns' ? dz * v.dir : dx * v.dir;
      const latDist = Math.abs(v.axis === 'ns' ? dx : dz);
      if (latDist < v.width * 0.78 + 0.9 && fwdDist > 0 && fwdDist < v.length * 0.5 + 7.2) {
        targetSpeed = 0;
        v.braking = true;
      }
    }

    // Slow gently approaching perimeter turn so corners feel natural & signal turn blinker
    const approachingRingCorner = v.posAlong * v.dir > CITY_RING_EXTENT - 16;
    if (approachingRingCorner) {
      targetSpeed = Math.min(targetSpeed, 8.0);
    }

    // Smooth acceleration / braking
    const accel = targetSpeed < v.speed ? 18 : 7.2;
    if (v.speed < targetSpeed) {
      v.speed = Math.min(targetSpeed, v.speed + accel * dt);
    } else {
      v.speed = Math.max(targetSpeed, v.speed - accel * dt);
    }

    v.posAlong += v.dir * v.speed * dt;

    // 4. Turn onto the outer perimeter ring avenue at CITY_RING_EXTENT
    if (v.posAlong * v.dir >= CITY_RING_EXTENT) {
      const oldLaneOffset =
        v.axis === 'ns' ? (v.dir === 1 ? -4.6 : 4.6) : v.dir === 1 ? 4.6 : -4.6;
      const roadBase = Math.max(
        -CITY_RING_EXTENT,
        Math.min(
          CITY_RING_EXTENT,
          Math.round((v.laneCoord - oldLaneOffset - 34) / CITY_PITCH) * CITY_PITCH + 34,
        ),
      );

      const newAxis: 'ns' | 'ew' = v.axis === 'ns' ? 'ew' : 'ns';
      let newDir: 1 | -1;
      if (roadBase <= -CITY_RING_EXTENT + 1) {
        newDir = 1;
      } else if (roadBase >= CITY_RING_EXTENT - 1) {
        newDir = -1;
      } else {
        newDir = v.axis === 'ns' ? (v.dir === 1 ? -1 : 1) : v.dir === 1 ? 1 : -1;
      }

      const newRoadBase = CITY_RING_EXTENT * v.dir;
      const newLaneOffset =
        newAxis === 'ns' ? (newDir === 1 ? -4.6 : 4.6) : newDir === 1 ? 4.6 : -4.6;

      v.axis = newAxis;
      v.dir = newDir;
      v.laneCoord = newRoadBase + newLaneOffset;
      v.posAlong = roadBase + newDir * 2.5;
      v.speed = Math.min(v.speed, 8.0);
    }

    // Smoothly interpolate visual heading yaw, front-wheel steer angle & cornering roll
    const desiredYaw = targetYawForAxisDir(v.axis, v.dir);
    const yawDiff = shortestAngleDiff(v.yaw, desiredYaw);
    const yawStep = yawDiff * (1 - Math.exp(-8.5 * Math.max(dt, 0)));
    v.yaw += yawStep;

    const targetSteer = Math.max(-0.46, Math.min(0.46, yawDiff * 0.95));
    const steerSmooth = 1 - Math.exp(-14 * Math.max(dt, 0));
    v.steerAngle += (targetSteer - v.steerAngle) * steerSmooth;
    v.rollAngle += (Math.max(-0.08, Math.min(0.08, -yawDiff * v.speed * 0.012)) - v.rollAngle) * steerSmooth;

    const blinking = Math.floor(simTime * 3.4) % 2 === 0;
    const isTurning = approachingRingCorner || Math.abs(yawDiff) > 0.08;
    v.turningAmber = isTurning && blinking;
    v.turnSignalSide = isTurning ? (yawDiff >= 0 ? 1 : -1) : 0;
  }

  return signal;
}

/**
 * Resolves solid collisions between the player and moving vehicles (allows standing/jumping on car/bus roofs
 * and pushes laterally at street level without vertical hop glitches).
 */
export function resolvePlayerVehicleCollisions(
  body: KinematicBody,
  vehicles: readonly VehicleAgent[],
): void {
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const vx = v.axis === 'ns' ? v.laneCoord : v.posAlong;
    const vz = v.axis === 'ns' ? v.posAlong : v.laneCoord;
    const halfX = (v.axis === 'ns' ? v.width : v.length) * 0.5;
    const halfZ = (v.axis === 'ns' ? v.length : v.width) * 0.5;

    const minX = vx - halfX;
    const maxX = vx + halfX;
    const minZ = vz - halfZ;
    const maxZ = vz + halfZ;

    if (
      body.position.x + body.radius > minX &&
      body.position.x - body.radius < maxX &&
      body.position.z + body.radius > minZ &&
      body.position.z - body.radius < maxZ
    ) {
      // Landing on vehicle roof
      if (body.prevPosition.y >= v.height - 0.3 && body.position.y <= v.height + 0.08 && body.velocity.y <= 0.5) {
        body.position.y = v.height;
        body.velocity.y = 0;
        body.grounded = true;
        continue;
      }

      // Smooth side push-out at street level without lifting Y
      if (body.position.y < v.height - 0.25) {
        const closestX = Math.max(minX, Math.min(body.position.x, maxX));
        const closestZ = Math.max(minZ, Math.min(body.position.z, maxZ));
        const dx = body.position.x - closestX;
        const dz = body.position.z - closestZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 1e-4 && dist < body.radius) {
          const nx = dx / dist;
          const nz = dz / dist;
          const push = body.radius - dist;
          body.position.x += nx * push;
          body.position.z += nz * push;
          const vn = body.velocity.x * nx + body.velocity.z * nz;
          if (vn < 0) {
            body.velocity.x -= vn * nx;
            body.velocity.z -= vn * nz;
          }
        }
      }
    }
  }
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
    if (nonIndexed[i] !== parts[i]) nonIndexed[i].dispose();
  }
  return merged ?? new THREE.BoxGeometry(0.2, 0.2, 0.2);
}

/**
 * Renders sculpted multi-part 3D vehicles (painted body, painted roof/pillars + spoilers framing
 * tinted glass, bumpers/splitters/rocker skirts, side mirrors, steerable 6-spoke alloy wheels,
 * brake/turn lamps, and corrugated box-truck trailers) using InstancedMeshes for 60 FPS.
 */
export class TrafficRenderer {
  public readonly vehicles: VehicleAgent[];
  private group = new THREE.Group();
  private bodyMesh: THREE.InstancedMesh;
  private roofMesh: THREE.InstancedMesh;
  private glassMesh: THREE.InstancedMesh;
  private trimMesh: THREE.InstancedMesh;
  private exhaustMesh: THREE.InstancedMesh;
  private stripeMesh: THREE.InstancedMesh;
  private mirrorMesh: THREE.InstancedMesh;
  private fenderMesh: THREE.InstancedMesh;
  private plateMesh: THREE.InstancedMesh;
  private wheelMesh: THREE.InstancedMesh;
  private rimMesh: THREE.InstancedMesh;
  private headlightMesh: THREE.InstancedMesh;
  private taillightMesh: THREE.InstancedMesh;
  private blinkerMesh: THREE.InstancedMesh;
  private taxiSignMesh: THREE.InstancedMesh;
  private truckCargoMesh: THREE.InstancedMesh;
  private truckTrimMesh: THREE.InstancedMesh;
  private truckMarkerMesh: THREE.InstancedMesh;
  private wheelAngles: Float32Array;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene, count = 48) {
    this.vehicles = createTrafficVehicles(count);
    this.wheelAngles = new Float32Array(count);

    // 1. Sculpted sedan/SUV lower chassis with beveled fender beltline
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-0.5, 0.05);
    bodyShape.lineTo(0.49, 0.05);
    bodyShape.lineTo(0.5, 0.54);
    bodyShape.lineTo(0.45, 0.88);
    bodyShape.lineTo(0.18, 1.0);
    bodyShape.lineTo(-0.36, 1.0);
    bodyShape.lineTo(-0.48, 0.9);
    bodyShape.lineTo(-0.5, 0.42);
    bodyShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 4,
    });
    bodyGeo.translate(0, 0, -0.5);
    bodyGeo.rotateY(-Math.PI / 2);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.52,
    });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.frustumCulled = false;

    // 2. Painted Roof Cap + B/C Pillars + Aero Decklid/Deflector (4 per car)
    const roofGeo = new THREE.BoxGeometry(1, 1, 1);
    this.roofMesh = new THREE.InstancedMesh(roofGeo, bodyMat, count * 4);
    this.roofMesh.castShadow = true;
    this.roofMesh.frustumCulled = false;

    // 3. Tinted Glossy Automotive Windshield + Side/Rear Glass Greenhouse
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-0.5, 0);
    cabinShape.lineTo(0.5, 0);
    cabinShape.lineTo(0.24, 0.96);
    cabinShape.lineTo(0.16, 1.0);
    cabinShape.lineTo(-0.28, 1.0);
    cabinShape.lineTo(-0.5, 0.14);
    cabinShape.closePath();

    const glassGeo = new THREE.ExtrudeGeometry(cabinShape, {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 4,
    });
    glassGeo.translate(0, 0, -0.5);
    glassGeo.rotateY(-Math.PI / 2);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0b1526',
      roughness: 0.08,
      metalness: 0.88,
    });
    this.glassMesh = new THREE.InstancedMesh(glassGeo, glassMat, count);
    this.glassMesh.frustumCulled = false;

    // 4. Matte dark bumpers, radiator grilles, splitters, rocker skirts & spoilers (6 per car)
    const trimGeo = new THREE.BoxGeometry(1, 1, 1);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.62,
      metalness: 0.28,
    });
    this.trimMesh = new THREE.InstancedMesh(trimGeo, trimMat, count * 6);
    this.trimMesh.frustumCulled = false;

    // 4b. Twin chrome rear exhaust pipes + left/right accent side stripes / taxi trim
    const exhaustCyl = new THREE.CylinderGeometry(0.045, 0.052, 0.22, 8);
    exhaustCyl.rotateX(Math.PI / 2);
    const exhaustMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.18,
      metalness: 0.94,
    });
    this.exhaustMesh = new THREE.InstancedMesh(exhaustCyl, exhaustMat, count * 2);
    this.exhaustMesh.frustumCulled = false;

    const stripeGeo = new THREE.BoxGeometry(1, 1, 1);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.25,
    });
    this.stripeMesh = new THREE.InstancedMesh(stripeGeo, stripeMat, count * 2);
    this.stripeMesh.frustumCulled = false;

    // 5. Left & Right Door Side Mirrors + Sculpted Wheel-Arch Fender Flares + License Plates
    const mirrorGeo = new THREE.BoxGeometry(0.18, 0.11, 0.12);
    this.mirrorMesh = new THREE.InstancedMesh(mirrorGeo, bodyMat, count * 2);
    this.mirrorMesh.frustumCulled = false;

    const fenderGeo = new THREE.TorusGeometry(0.41, 0.058, 6, 12, Math.PI);
    fenderGeo.rotateY(Math.PI / 2);
    this.fenderMesh = new THREE.InstancedMesh(fenderGeo, trimMat, count * 4);
    this.fenderMesh.frustumCulled = false;

    const plateGeo = new THREE.BoxGeometry(0.42, 0.14, 0.04);
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.35,
      metalness: 0.2,
    });
    this.plateMesh = new THREE.InstancedMesh(plateGeo, plateMat, count * 2);
    this.plateMesh.frustumCulled = false;

    // 6. Sculpted Rubber Tires (cylinder + beveled shoulder rings) + 6-Spoke Sport Alloy Rims
    const tireMain = new THREE.CylinderGeometry(0.355, 0.355, 0.25, 16);
    tireMain.rotateZ(Math.PI / 2);
    const tireOuterRing = new THREE.TorusGeometry(0.295, 0.048, 6, 16);
    tireOuterRing.rotateY(Math.PI / 2);
    tireOuterRing.translate(0.105, 0, 0);
    const tireInnerRing = new THREE.TorusGeometry(0.295, 0.048, 6, 16);
    tireInnerRing.rotateY(Math.PI / 2);
    tireInnerRing.translate(-0.105, 0, 0);
    const wheelGeo = mergeParts([tireMain, tireOuterRing, tireInnerRing]);
    const wheelMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.88,
      metalness: 0.08,
    });
    this.wheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, count * 4);
    this.wheelMesh.frustumCulled = false;

    const rimHub = new THREE.CylinderGeometry(0.085, 0.085, 0.285, 10);
    rimHub.rotateZ(Math.PI / 2);
    const rimOuterLip = new THREE.TorusGeometry(0.215, 0.025, 6, 14);
    rimOuterLip.rotateY(Math.PI / 2);
    rimOuterLip.translate(0.115, 0, 0);
    const rimInnerLip = new THREE.TorusGeometry(0.215, 0.025, 6, 14);
    rimInnerLip.rotateY(Math.PI / 2);
    rimInnerLip.translate(-0.115, 0, 0);
    const spokeA = new THREE.BoxGeometry(0.26, 0.43, 0.036);
    const spokeB = new THREE.BoxGeometry(0.26, 0.43, 0.036);
    spokeB.rotateX(Math.PI / 3);
    const spokeC = new THREE.BoxGeometry(0.26, 0.43, 0.036);
    spokeC.rotateX((Math.PI * 2) / 3);
    const rimGeo = mergeParts([rimHub, rimOuterLip, rimInnerLip, spokeA, spokeB, spokeC]);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.2,
      metalness: 0.92,
    });
    this.rimMesh = new THREE.InstancedMesh(rimGeo, rimMat, count * 4);
    this.rimMesh.frustumCulled = false;

    // 7. Front Headlamps, Rear Brake Lights, & Amber Corner Turn Signals
    const headGeo = new THREE.BoxGeometry(0.34, 0.14, 0.09);
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fef08a',
      emissiveIntensity: 1.7,
      roughness: 0.18,
    });
    this.headlightMesh = new THREE.InstancedMesh(headGeo, headMat, count * 2);
    this.headlightMesh.frustumCulled = false;

    const tailGeo = new THREE.BoxGeometry(0.36, 0.14, 0.09);
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: '#dc2626',
      emissiveIntensity: 1.45,
      roughness: 0.22,
    });
    this.taillightMesh = new THREE.InstancedMesh(tailGeo, tailMat, count * 2);
    this.taillightMesh.frustumCulled = false;

    const blinkGeo = new THREE.BoxGeometry(0.14, 0.11, 0.12);
    const blinkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: '#f59e0b',
      emissiveIntensity: 1.25,
      roughness: 0.25,
    });
    this.blinkerMesh = new THREE.InstancedMesh(blinkGeo, blinkMat, count * 2);
    this.blinkerMesh.frustumCulled = false;

    // 8. Sculpted Taxi Roof Medallion & Box Truck Cargo Container + Trim Rails + Clearance Markers
    const signBase = new THREE.BoxGeometry(0.76, 0.07, 0.34);
    signBase.translate(0, -0.06, 0);
    const signDome = new THREE.BoxGeometry(0.62, 0.18, 0.26);
    signDome.translate(0, 0.04, 0);
    const signGeo = mergeParts([signBase, signDome]);
    const signMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.35,
      roughness: 0.22,
    });
    const taxiCount = this.vehicles.filter((v) => v.type === 'taxi').length;
    this.taxiSignMesh = new THREE.InstancedMesh(signGeo, signMat, Math.max(1, taxiCount));
    this.taxiSignMesh.frustumCulled = false;

    const cargoGeo = new THREE.BoxGeometry(1, 1, 1);
    const cargoMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.42,
      metalness: 0.24,
    });
    const truckCount = this.vehicles.filter((v) => v.type === 'truck').length;
    this.truckCargoMesh = new THREE.InstancedMesh(cargoGeo, cargoMat, Math.max(1, truckCount));
    this.truckCargoMesh.castShadow = true;
    this.truckCargoMesh.receiveShadow = true;
    this.truckCargoMesh.frustumCulled = false;

    const truckTrimGeo = new THREE.BoxGeometry(1, 1, 1);
    const truckTrimMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.55,
    });
    this.truckTrimMesh = new THREE.InstancedMesh(
      truckTrimGeo,
      truckTrimMat,
      Math.max(1, truckCount * 7),
    );
    this.truckTrimMesh.frustumCulled = false;

    const markerGeo = new THREE.BoxGeometry(0.14, 0.08, 0.14);
    const markerMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.truckMarkerMesh = new THREE.InstancedMesh(markerGeo, markerMat, Math.max(1, truckCount * 4));
    this.truckMarkerMesh.frustumCulled = false;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      this.color.setHex(v.colorHex);
      this.bodyMesh.setColorAt(i, this.color);
      this.roofMesh.setColorAt(i * 4, this.color);
      this.roofMesh.setColorAt(i * 4 + 1, this.color);
      this.roofMesh.setColorAt(i * 4 + 2, this.color);
      this.roofMesh.setColorAt(i * 4 + 3, this.color);
      this.mirrorMesh.setColorAt(i * 2, this.color);
      this.mirrorMesh.setColorAt(i * 2 + 1, this.color);

      const stripeHex =
        v.type === 'taxi'
          ? 0x0f172a
          : v.type === 'truck'
            ? 0x2563eb
            : v.colorHex === 0xe2e8f0
              ? 0x1d4ed8
              : 0xf8fafc;
      this.color.setHex(stripeHex);
      this.stripeMesh.setColorAt(i * 2, this.color);
      this.stripeMesh.setColorAt(i * 2 + 1, this.color);
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.roofMesh.instanceColor) this.roofMesh.instanceColor.needsUpdate = true;
    if (this.mirrorMesh.instanceColor) this.mirrorMesh.instanceColor.needsUpdate = true;
    if (this.stripeMesh.instanceColor) this.stripeMesh.instanceColor.needsUpdate = true;

    this.group.add(
      this.bodyMesh,
      this.roofMesh,
      this.glassMesh,
      this.trimMesh,
      this.exhaustMesh,
      this.stripeMesh,
      this.mirrorMesh,
      this.fenderMesh,
      this.plateMesh,
      this.wheelMesh,
      this.rimMesh,
      this.headlightMesh,
      this.taillightMesh,
      this.blinkerMesh,
      this.taxiSignMesh,
      this.truckCargoMesh,
      this.truckTrimMesh,
      this.truckMarkerMesh,
    );
    scene.add(this.group);

    this.disposables.push(
      bodyGeo,
      bodyMat,
      roofGeo,
      glassGeo,
      glassMat,
      trimGeo,
      trimMat,
      exhaustCyl,
      exhaustMat,
      stripeGeo,
      stripeMat,
      mirrorGeo,
      fenderGeo,
      plateGeo,
      plateMat,
      wheelGeo,
      wheelMat,
      rimGeo,
      rimMat,
      headGeo,
      headMat,
      tailGeo,
      tailMat,
      blinkGeo,
      blinkMat,
      signGeo,
      signMat,
      cargoGeo,
      cargoMat,
      truckTrimGeo,
      truckTrimMat,
      markerGeo,
      markerMat,
    );
  }

  public syncInstances(dt = 0) {
    let taxiIdx = 0;
    let truckIdx = 0;
    let truckTrimIdx = 0;
    let truckMarkerIdx = 0;
    const d = this.dummy;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const vx = v.axis === 'ns' ? v.laneCoord : v.posAlong;
      const vz = v.axis === 'ns' ? v.posAlong : v.laneCoord;
      const rotY = v.yaw;
      const sinR = Math.sin(rotY);
      const cosR = Math.cos(rotY);

      this.wheelAngles[i] = (this.wheelAngles[i] + (v.speed * dt) / 0.36) % (Math.PI * 2);
      const wSpin = this.wheelAngles[i];
      const nosePitch = v.braking ? 0.036 : Math.max(-0.018, -v.speed * 0.001);
      const bodyRoll = v.rollAngle;

      // Local-to-world transform: local +Z is vehicle forward
      const setWorld = (
        lx: number,
        ly: number,
        lz: number,
        sx: number,
        sy: number,
        sz: number,
        localPitch = 0,
        localSteer = 0,
        localRoll = 0,
      ) => {
        d.position.set(vx + lx * cosR + lz * sinR, ly, vz - lx * sinR + lz * cosR);
        d.rotation.set(0, rotY + localSteer, 0);
        if (localRoll !== 0) d.rotateZ(localRoll);
        if (localPitch !== 0) d.rotateX(localPitch);
        d.scale.set(sx, sy, sz);
        d.updateMatrix();
      };

      if (v.type === 'truck') {
        // Cab-over lower hull, wrap windshield, painted cab roof & aerodynamic deflector
        setWorld(0, 0.38, 2.42, v.width * 0.96, 1.32, 2.28, nosePitch, 0, bodyRoll);
        this.bodyMesh.setMatrixAt(i, d.matrix);

        setWorld(0, 1.56, 2.38, v.width * 0.88, 0.82, 1.72, nosePitch, 0, bodyRoll);
        this.glassMesh.setMatrixAt(i, d.matrix);

        // Painted cab roof crown, left/right pillars, & angled aero wind deflector fairing
        setWorld(0, 2.41, 2.3, v.width * 0.9, 0.14, 1.72, nosePitch, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4, d.matrix);
        setWorld(-v.width * 0.43, 1.98, 2.15, 0.12, 0.78, 1.25, nosePitch, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4 + 1, d.matrix);
        setWorld(v.width * 0.43, 1.98, 2.15, 0.12, 0.78, 1.25, nosePitch, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4 + 2, d.matrix);
        setWorld(0, 2.66, 2.02, v.width * 0.86, 0.44, 1.2, nosePitch + 0.32, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4 + 3, d.matrix);

        // Large truck side mirrors
        setWorld(-v.width * 0.54, 1.72, 2.75, 0.9, 1.8, 1.1, nosePitch, 0, bodyRoll);
        this.mirrorMesh.setMatrixAt(i * 2, d.matrix);
        setWorld(v.width * 0.54, 1.72, 2.75, 0.9, 1.8, 1.1, nosePitch, 0, bodyRoll);
        this.mirrorMesh.setMatrixAt(i * 2 + 1, d.matrix);

        // Box cargo container + side rails + structural vertical ribs + rear shutter + mudguard
        setWorld(0, 1.75, -1.04, v.width, 2.38, 5.0, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckCargoMesh.setMatrixAt(truckIdx++, d.matrix);

        setWorld(-v.width * 0.49, 0.56, -0.95, 0.08, 0.16, 4.5, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);
        setWorld(v.width * 0.49, 0.56, -0.95, 0.08, 0.16, 4.5, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);
        setWorld(0, 2.86, -1.04, v.width * 1.01, 0.12, 5.04, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);
        setWorld(0, 1.65, -3.55, v.width * 0.86, 1.95, 0.08, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);
        setWorld(0, 0.46, -3.56, v.width * 0.96, 0.16, 0.24, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);
        setWorld(-v.width * 0.505, 1.76, -1.04, 0.04, 2.15, 0.16, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);
        setWorld(v.width * 0.505, 1.76, -1.04, 0.04, 2.15, 0.16, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckTrimMesh.setMatrixAt(truckTrimIdx++, d.matrix);

        // Cargo container side express stripes
        setWorld(-v.width * 0.504, 1.74, -1.04, 0.03, 0.34, 4.7, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.stripeMesh.setMatrixAt(i * 2, d.matrix);
        setWorld(v.width * 0.504, 1.74, -1.04, 0.03, 0.34, 4.7, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.stripeMesh.setMatrixAt(i * 2 + 1, d.matrix);

        // Glowing amber top corner clearance markers on cargo roof
        setWorld(-v.width * 0.46, 2.94, 1.38, 1, 1, 1, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckMarkerMesh.setMatrixAt(truckMarkerIdx++, d.matrix);
        setWorld(v.width * 0.46, 2.94, 1.38, 1, 1, 1, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckMarkerMesh.setMatrixAt(truckMarkerIdx++, d.matrix);
        setWorld(-v.width * 0.46, 2.94, -3.48, 1, 1, 1, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckMarkerMesh.setMatrixAt(truckMarkerIdx++, d.matrix);
        setWorld(v.width * 0.46, 2.94, -3.48, 1, 1, 1, nosePitch * 0.5, 0, bodyRoll * 0.75);
        this.truckMarkerMesh.setMatrixAt(truckMarkerIdx++, d.matrix);
      } else {
        const lowerH = v.height * 0.49;
        setWorld(0, 0.34, 0, v.width, lowerH, v.length, nosePitch, 0, bodyRoll);
        this.bodyMesh.setMatrixAt(i, d.matrix);

        const cabLen = v.type === 'suv' ? v.length * 0.66 : v.length * 0.54;
        const cabH = v.height * 0.45;
        const cabBaseY = 0.34 + lowerH * 0.92;
        setWorld(0, cabBaseY, -0.2, v.width * 0.84, cabH, cabLen, nosePitch, 0, bodyRoll);
        this.glassMesh.setMatrixAt(i, d.matrix);

        // Painted roof cap + C/B pillars + sculpted hood power bulge
        const roofW = v.width * 0.82;
        const roofLen = cabLen * 0.56;
        setWorld(0, cabBaseY + cabH * 0.95, -0.25, roofW, 0.09, roofLen, nosePitch, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4, d.matrix);

        setWorld(-v.width * 0.39, cabBaseY + cabH * 0.46, -0.24, 0.09, cabH * 0.9, cabLen * 0.36, nosePitch, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4 + 1, d.matrix);
        setWorld(v.width * 0.39, cabBaseY + cabH * 0.46, -0.24, 0.09, cabH * 0.9, cabLen * 0.36, nosePitch, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4 + 2, d.matrix);
        setWorld(0, cabBaseY - 0.02, v.length * 0.24, v.width * 0.48, 0.08, v.length * 0.32, nosePitch + 0.04, 0, bodyRoll);
        this.roofMesh.setMatrixAt(i * 4 + 3, d.matrix);

        // Side character trim / taxi beltline stripe
        setWorld(-v.width * 0.502, 0.72, -0.04, 0.03, 0.11, v.length * 0.64, nosePitch, 0, bodyRoll);
        this.stripeMesh.setMatrixAt(i * 2, d.matrix);
        setWorld(v.width * 0.502, 0.72, -0.04, 0.03, 0.11, v.length * 0.64, nosePitch, 0, bodyRoll);
        this.stripeMesh.setMatrixAt(i * 2 + 1, d.matrix);

        // Door wing mirrors
        setWorld(-v.width * 0.48, cabBaseY + 0.08, 0.42, 1, 1, 1, nosePitch, 0, bodyRoll);
        this.mirrorMesh.setMatrixAt(i * 2, d.matrix);
        setWorld(v.width * 0.48, cabBaseY + 0.08, 0.42, 1, 1, 1, nosePitch, 0, bodyRoll);
        this.mirrorMesh.setMatrixAt(i * 2 + 1, d.matrix);
      }

      // Twin chrome rear exhaust tips
      const exX = v.width * 0.28;
      const exZ = -v.length * 0.5 - 0.04;
      setWorld(-exX, 0.34, exZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.exhaustMesh.setMatrixAt(i * 2, d.matrix);
      setWorld(exX, 0.34, exZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.exhaustMesh.setMatrixAt(i * 2 + 1, d.matrix);

      // Front bumper/grille, rear bumper, side skirts, front splitter, and rear spoiler / roof rails (6 slots)
      const frontBumperZ = v.type === 'truck' ? v.length * 0.5 - 0.14 : v.length * 0.5 + 0.01;
      const frontBumperH = v.type === 'truck' ? 0.42 : 0.22;
      const frontBumperY = v.type === 'truck' ? 0.72 : 0.46;
      setWorld(0, frontBumperY, frontBumperZ, v.width * 0.88, frontBumperH, 0.18, nosePitch, 0, bodyRoll);
      this.trimMesh.setMatrixAt(i * 6, d.matrix);
      setWorld(0, 0.45, -v.length * 0.5 - 0.01, v.width * 0.93, 0.2, 0.14, nosePitch, 0, bodyRoll);
      this.trimMesh.setMatrixAt(i * 6 + 1, d.matrix);
      setWorld(-v.width * 0.49, 0.34, 0, 0.08, 0.11, v.length * 0.56, nosePitch, 0, bodyRoll);
      this.trimMesh.setMatrixAt(i * 6 + 2, d.matrix);
      setWorld(v.width * 0.49, 0.34, 0, 0.08, 0.11, v.length * 0.56, nosePitch, 0, bodyRoll);
      this.trimMesh.setMatrixAt(i * 6 + 3, d.matrix);
      setWorld(0, frontBumperY - 0.13, frontBumperZ + 0.04, v.width * 0.68, 0.08, 0.22, nosePitch, 0, bodyRoll);
      this.trimMesh.setMatrixAt(i * 6 + 4, d.matrix);

      if (v.type === 'suv') {
        setWorld(0, v.height + 0.03, -0.25, v.width * 0.74, 0.06, v.length * 0.44, nosePitch, 0, bodyRoll);
      } else if (v.type === 'truck') {
        setWorld(0, 0.42, v.length * 0.5 - 0.08, v.width * 0.54, 0.09, 0.24, nosePitch, 0, bodyRoll);
      } else {
        setWorld(0, v.height * 0.67, -v.length * 0.44, v.width * 0.82, 0.07, 0.22, nosePitch - 0.08, 0, bodyRoll);
      }
      this.trimMesh.setMatrixAt(i * 6 + 5, d.matrix);

      // 4 Spinning Tires + Steerable 6-Spoke Front Alloy Rims
      const wheelX = v.width * 0.48;
      const wheelZ = v.length * 0.32;
      const wheelPos: Array<[number, number]> = [
        [-wheelX, wheelZ],
        [wheelX, wheelZ],
        [-wheelX, -wheelZ],
        [wheelX, -wheelZ],
      ];
      for (let w = 0; w < 4; w++) {
        const wScale = v.type === 'truck' ? 1.16 : v.type === 'suv' ? 1.08 : 1;
        const steer = w < 2 ? v.steerAngle : 0;
        setWorld(wheelPos[w][0], 0.36 * wScale, wheelPos[w][1], wScale, wScale, wScale, wSpin, steer, 0);
        this.wheelMesh.setMatrixAt(i * 4 + w, d.matrix);
        this.rimMesh.setMatrixAt(i * 4 + w, d.matrix);

        // Sculpted wheel-arch fender flare over each wheel
        setWorld(wheelPos[w][0] * 1.03, 0.39 * wScale, wheelPos[w][1], wScale, wScale, wScale, nosePitch, 0, bodyRoll);
        this.fenderMesh.setMatrixAt(i * 4 + w, d.matrix);
      }

      // Front & rear license plates
      const plateFrontZ = v.type === 'truck' ? v.length * 0.5 - 0.04 : v.length * 0.5 + 0.1;
      const plateFrontY = v.type === 'truck' ? 0.5 : 0.44;
      setWorld(0, plateFrontY, plateFrontZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.plateMesh.setMatrixAt(i * 2, d.matrix);
      setWorld(0, 0.48, -v.length * 0.5 - 0.09, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.plateMesh.setMatrixAt(i * 2 + 1, d.matrix);

      // Headlights, Brake/Taillights, & Animated Corner Blinkers
      const lightX = v.width * 0.35;
      const lightY = v.type === 'truck' ? 0.72 : 0.64;
      const frontZ = v.length * 0.5 + 0.03;
      const rearZ = -v.length * 0.5 - 0.03;

      setWorld(-lightX, lightY, frontZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.headlightMesh.setMatrixAt(i * 2, d.matrix);
      setWorld(lightX, lightY, frontZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.headlightMesh.setMatrixAt(i * 2 + 1, d.matrix);

      setWorld(-lightX, lightY, rearZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.taillightMesh.setMatrixAt(i * 2, d.matrix);
      setWorld(lightX, lightY, rearZ, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.taillightMesh.setMatrixAt(i * 2 + 1, d.matrix);

      this.color.setHex(v.braking ? 0xff2222 : 0x7f1d1d);
      this.taillightMesh.setColorAt(i * 2, this.color);
      this.taillightMesh.setColorAt(i * 2 + 1, this.color);

      const blinkSideX = v.turnSignalSide !== 0 ? v.width * 0.45 * v.turnSignalSide : v.width * 0.45;
      setWorld(blinkSideX, lightY, frontZ - 0.04, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.blinkerMesh.setMatrixAt(i * 2, d.matrix);
      setWorld(blinkSideX, lightY, rearZ + 0.04, 1, 1, 1, nosePitch, 0, bodyRoll);
      this.blinkerMesh.setMatrixAt(i * 2 + 1, d.matrix);

      this.color.setHex(v.turningAmber ? 0xffb000 : 0x3f2c06);
      this.blinkerMesh.setColorAt(i * 2, this.color);
      this.blinkerMesh.setColorAt(i * 2 + 1, this.color);

      // Taxi Roof Sign
      if (v.type === 'taxi') {
        setWorld(0, v.height + 0.14, -0.22, 1, 1, 1, nosePitch, 0, bodyRoll);
        this.taxiSignMesh.setMatrixAt(taxiIdx++, d.matrix);
      }
    }

    this.taxiSignMesh.count = taxiIdx;
    this.truckCargoMesh.count = truckIdx;
    this.truckTrimMesh.count = truckTrimIdx;
    this.truckMarkerMesh.count = truckMarkerIdx;
    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.roofMesh.instanceMatrix.needsUpdate = true;
    this.glassMesh.instanceMatrix.needsUpdate = true;
    this.trimMesh.instanceMatrix.needsUpdate = true;
    this.exhaustMesh.instanceMatrix.needsUpdate = true;
    this.stripeMesh.instanceMatrix.needsUpdate = true;
    this.mirrorMesh.instanceMatrix.needsUpdate = true;
    this.fenderMesh.instanceMatrix.needsUpdate = true;
    this.plateMesh.instanceMatrix.needsUpdate = true;
    this.wheelMesh.instanceMatrix.needsUpdate = true;
    this.rimMesh.instanceMatrix.needsUpdate = true;
    this.headlightMesh.instanceMatrix.needsUpdate = true;
    this.taillightMesh.instanceMatrix.needsUpdate = true;
    this.blinkerMesh.instanceMatrix.needsUpdate = true;
    if (this.taillightMesh.instanceColor) this.taillightMesh.instanceColor.needsUpdate = true;
    if (this.blinkerMesh.instanceColor) this.blinkerMesh.instanceColor.needsUpdate = true;
    this.taxiSignMesh.instanceMatrix.needsUpdate = true;
    this.truckCargoMesh.instanceMatrix.needsUpdate = true;
    this.truckTrimMesh.instanceMatrix.needsUpdate = true;
    this.truckMarkerMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
