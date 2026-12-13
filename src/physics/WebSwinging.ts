import type { AabbCollider, KinematicBody, Vec3 } from './PhysicsWorld';
import type { SpatialHashGrid } from './SpatialGrid';

export interface WebAnchorCandidate {
  x: number;
  y: number;
  z: number;
  buildingId: string;
  isLedge: boolean;
  score: number;
}

export interface WebSwingState {
  active: boolean;
  anchor: Vec3;
  ropeLength: number;
  minRopeLength: number;
  castAge: number;
  handSide: 'left' | 'right';
}

export interface WebZipState {
  active: boolean;
  target: Vec3;
  buildingId: string;
  age: number;
  maxDuration: number;
  handSide: 'left' | 'right';
}

export interface WallTraversalState {
  active: boolean;
  crawling: boolean;
  nx: number;
  nz: number;
  collider: AabbCollider | null;
  vaultCooldown: number;
}

export function createWebSwingState(): WebSwingState {
  return {
    active: false,
    anchor: { x: 0, y: 0, z: 0 },
    ropeLength: 0,
    minRopeLength: 7.5,
    castAge: 0,
    handSide: 'right',
  };
}

export function createWebZipState(): WebZipState {
  return {
    active: false,
    target: { x: 0, y: 0, z: 0 },
    buildingId: '',
    age: 0,
    maxDuration: 0.72,
    handSide: 'right',
  };
}

export function createWallTraversalState(): WallTraversalState {
  return {
    active: false,
    crawling: false,
    nx: 0,
    nz: 1,
    collider: null,
    vaultCooldown: 0,
  };
}

/**
 * Finds the best forward/upward web-swing anchor on nearby buildings.
 * Never attaches to empty sky.
 */
export function findBestWebAnchor(
  playerPos: Vec3,
  forwardDir: Vec3,
  grid: SpatialHashGrid<AabbCollider>,
  scratch: AabbCollider[] = [],
  minRange = 11,
  maxRange = 68,
  steerBiasDir?: Vec3,
): WebAnchorCandidate | null {
  const candidates = grid.queryRadiusInto(playerPos.x, playerPos.z, maxRange, scratch);
  let best: WebAnchorCandidate | null = null;

  const fLen = Math.hypot(forwardDir.x, forwardDir.y, forwardDir.z) || 1;
  const fx = forwardDir.x / fLen;
  const fy = forwardDir.y / fLen;
  const fz = forwardDir.z / fLen;

  const bHorizLen = steerBiasDir ? Math.hypot(steerBiasDir.x, steerBiasDir.z) : 0;
  const hasBias = bHorizLen > 1e-3;
  const bx = hasBias && steerBiasDir ? steerBiasDir.x / bHorizLen : fx;
  const bz = hasBias && steerBiasDir ? steerBiasDir.z / bHorizLen : fz;

  for (let i = 0; i < candidates.length; i++) {
    const b = candidates[i];
    if (b.maxY < playerPos.y + 8.5) continue;

    const clampedX = Math.max(b.minX, Math.min(playerPos.x, b.maxX));
    const clampedZ = Math.max(b.minZ, Math.min(playerPos.z, b.maxZ));

    if (clampedX > b.minX && clampedX < b.maxX && clampedZ > b.minZ && clampedZ < b.maxZ) {
      continue;
    }

    const centerX = (b.minX + b.maxX) * 0.5;
    const centerZ = (b.minZ + b.maxZ) * 0.5;
    const faceX = clampedX + (centerX - clampedX) * 0.06;
    const faceZ = clampedZ + (centerZ - clampedZ) * 0.06;

    // Prefer sweeping high anchors (20m-28m above player) for long cinematic arcs
    const desiredGain = playerPos.y < 14 ? 25 : 21;
    const idealY = Math.min(
      b.maxY - 0.8,
      Math.max(playerPos.y + 14, Math.min(b.maxY - 0.8, playerPos.y + desiredGain)),
    );
    if (idealY <= playerPos.y + 7.5) continue;

    const dx = faceX - playerPos.x;
    const dy = idealY - (playerPos.y + 1.4);
    const dz = faceZ - playerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < minRange || dist > maxRange) continue;

    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;

    const forwardDot = nx * fx + ny * fy * 0.35 + nz * fz;
    const horizLen = Math.hypot(dx, dz) || 1;
    const steerDot = (dx / horizLen) * bx + (dz / horizLen) * bz;
    if (forwardDot < -0.15 || (forwardDot < 0.06 && (!hasBias || steerDot < 0.35))) {
      continue;
    }

    const elevAngle = Math.asin(Math.max(-1, Math.min(1, ny)));
    const elevScore = 1 - Math.abs(elevAngle - 0.62) / 0.95;
    const distScore = 1 - Math.abs(dist - 29) / 46;
    const biasBonus = hasBias ? steerDot * 1.95 : 0;
    const overheadPenalty = horizLen < 4.5 ? -0.8 : 0;
    const score = forwardDot * 2.3 + biasBonus + elevScore * 1.4 + distScore * 1.25 + overheadPenalty;

    if (!best || score > best.score) {
      best = {
        x: faceX,
        y: idealY,
        z: faceZ,
        buildingId: b.id,
        isLedge: false,
        score,
      };
    }
  }

  return best;
}

/**
 * Finds the best rooftop ledge, spire, or perch point in the camera aim cone for Web-Zip.
 */
export function findBestWebZipTarget(
  playerPos: Vec3,
  aimDir: Vec3,
  grid: SpatialHashGrid<AabbCollider>,
  scratch: AabbCollider[] = [],
  minRange = 7,
  maxRange = 74,
): WebAnchorCandidate | null {
  const candidates = grid.queryRadiusInto(playerPos.x, playerPos.z, maxRange, scratch);
  let best: WebAnchorCandidate | null = null;

  const len = Math.hypot(aimDir.x, aimDir.y, aimDir.z) || 1;
  const ax = aimDir.x / len;
  const ay = aimDir.y / len;
  const az = aimDir.z / len;

  for (let i = 0; i < candidates.length; i++) {
    const b = candidates[i];
    if (b.maxY < 3.5) continue;

    const clampedX = Math.max(b.minX, Math.min(playerPos.x, b.maxX));
    const clampedZ = Math.max(b.minZ, Math.min(playerPos.z, b.maxZ));

    // Aim at rooftop cornice rim slightly inward so landing lands solidly on roof
    const centerX = (b.minX + b.maxX) * 0.5;
    const centerZ = (b.minZ + b.maxZ) * 0.5;
    const edgeX = clampedX + Math.sign(centerX - clampedX || 0) * 0.9;
    const edgeZ = clampedZ + Math.sign(centerZ - clampedZ || 0) * 0.9;
    const targetY = b.maxY + 0.15;

    const dx = edgeX - playerPos.x;
    const dy = targetY - (playerPos.y + 1.4);
    const dz = edgeZ - playerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < minRange || dist > maxRange) continue;

    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;

    const alignDot = nx * ax + ny * ay + nz * az;
    if (alignDot < 0.36) continue;

    const score = alignDot * 3.0 + (1 - dist / maxRange) * 0.7;
    if (!best || score > best.score) {
      best = {
        x: edgeX,
        y: targetY,
        z: edgeZ,
        buildingId: b.id,
        isLedge: true,
        score,
      };
    }
  }

  return best;
}

/**
 * Integrates one fixed step of pendulum web-swinging constraint physics
 * with slack-to-taut cast, descent/ascent gravity scaling, street-skim cushion,
 * active rotational velocity steering, and carve acceleration.
 */
export function stepPendulumSwing(
  body: KinematicBody,
  swing: WebSwingState,
  steerDir: Vec3,
  dt: number,
  baseGravity = -30,
  pumpActive = false,
): void {
  if (!swing.active) return;

  swing.castAge += dt;

  // Gravity scaling: punchy downward swoop acceleration, buoyant upward climb
  const gravityScale = body.velocity.y < -1 ? 1.32 : body.velocity.y > 2.5 ? 0.74 : 1.0;
  body.velocity.y += baseGravity * gravityScale * dt;

  // Responsive rotational velocity redirection + tangential swing carve toward desired steer direction
  const steerLen = Math.hypot(steerDir.x, steerDir.z);
  if (steerLen > 1e-4) {
    const sx = steerDir.x / steerLen;
    const sz = steerDir.z / steerLen;

    const hSpd = Math.hypot(body.velocity.x, body.velocity.z);
    if (hSpd > 1.5) {
      const vxDir = body.velocity.x / hSpd;
      const vzDir = body.velocity.z / hSpd;
      const dot = Math.max(-1, Math.min(1, vxDir * sx + vzDir * sz));
      const angle = Math.acos(dot);
      if (angle > 0.008) {
        const cross = vxDir * sz - vzDir * sx;
        const turnSign = cross >= 0 ? 1 : -1;
        const maxTurn = (pumpActive ? 3.25 : 2.75) * dt;
        const delta = Math.min(angle, maxTurn) * turnSign;
        const c = Math.cos(delta);
        const s = Math.sin(delta);
        const rotX = vxDir * c - vzDir * s;
        const rotZ = vxDir * s + vzDir * c;
        body.velocity.x = rotX * hSpd;
        body.velocity.z = rotZ * hSpd;
      }
    }

    const carveAccel = pumpActive ? 39 : 35;
    body.velocity.x += sx * carveAccel * dt;
    body.velocity.z += sz * carveAccel * dt;
  }

  // Smooth street-skim reel-in so pendulum bottom clears pavement cleanly instead of scraping at y=0.2m
  const groundBottomClearance = 3.2;
  const maxSafeRopeForClearance = Math.max(swing.minRopeLength, swing.anchor.y - groundBottomClearance);
  if (swing.ropeLength > maxSafeRopeForClearance) {
    swing.ropeLength = Math.max(maxSafeRopeForClearance, swing.ropeLength - 22 * dt);
  } else if (body.position.y < 3.8 && swing.ropeLength > swing.minRopeLength) {
    swing.ropeLength = Math.max(swing.minRopeLength, swing.ropeLength - 11.5 * dt);
    if (body.velocity.y < -1.8 && body.position.y < 2.8) {
      body.velocity.y += (2.8 - body.position.y) * 34 * dt;
    }
  } else if (swing.ropeLength > 19) {
    swing.ropeLength = Math.max(19, swing.ropeLength - (pumpActive ? 3.8 : 2.4) * dt);
  }

  const nextX = body.position.x + body.velocity.x * dt;
  const nextY = body.position.y + 1.3 + body.velocity.y * dt;
  const nextZ = body.position.z + body.velocity.z * dt;

  const rx = nextX - swing.anchor.x;
  const ry = nextY - swing.anchor.y;
  const rz = nextZ - swing.anchor.z;
  const dist = Math.hypot(rx, ry, rz);

  // Allow 0.045s slack-to-taut transition so cast feels crisp rather than jarring
  const tautBlend = Math.min(1, swing.castAge / 0.045);

  if (dist > swing.ropeLength && dist > 1e-5) {
    const nx = rx / dist;
    const ny = ry / dist;
    const nz = rz / dist;

    const targetX = swing.anchor.x + nx * swing.ropeLength;
    const targetY = Math.max(0.0, swing.anchor.y + ny * swing.ropeLength - 1.3);
    const targetZ = swing.anchor.z + nz * swing.ropeLength;

    body.position.x += (targetX - body.position.x) * tautBlend + body.velocity.x * dt * (1 - tautBlend);
    body.position.y += (targetY - body.position.y) * tautBlend + body.velocity.y * dt * (1 - tautBlend);
    body.position.z += (targetZ - body.position.z) * tautBlend + body.velocity.z * dt * (1 - tautBlend);

    const radialVel = body.velocity.x * nx + body.velocity.y * ny + body.velocity.z * nz;
    if (radialVel > 0) {
      // Convert downward radial arrest at bottom of dive into extra forward arc impulse
      const diveCarry = body.velocity.y < -4 && ny < -0.45 ? Math.min(12, Math.abs(radialVel) * 0.28) : 0;
      body.velocity.x -= radialVel * nx * tautBlend;
      body.velocity.y -= radialVel * ny * tautBlend;
      body.velocity.z -= radialVel * nz * tautBlend;
      if (diveCarry > 0) {
        const hSpd = Math.hypot(body.velocity.x, body.velocity.z);
        if (hSpd > 0.5) {
          body.velocity.x += (body.velocity.x / hSpd) * diveCarry;
          body.velocity.z += (body.velocity.z / hSpd) * diveCarry;
        }
      }
    }

    // Arc-bottom tangential momentum surge (with extra Shift sprint-pump whip)
    if (ny < -0.28) {
      const speed = Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z);
      const maxArcSpeed = pumpActive ? 60 : 54;
      if (speed > 2 && speed < maxArcSpeed) {
        const boost = 1 + (pumpActive ? 0.82 : 0.62) * dt;
        body.velocity.x *= boost;
        body.velocity.y *= boost;
        body.velocity.z *= boost;
      }
    }
  } else {
    body.position.x = nextX;
    body.position.y = Math.max(0.0, nextY - 1.3);
    body.position.z = nextZ;
  }

  // If player stalls right onto the street after initial cast, land cleanly rather than hovering at y=0.15m
  const horizSpeed = Math.hypot(body.velocity.x, body.velocity.z);
  if (swing.castAge > 0.28 && body.position.y <= 0.05 && horizSpeed < 6.5 && body.velocity.y <= 0.2) {
    body.position.y = 0;
    body.velocity.y = 0;
    body.grounded = true;
    swing.active = false;
  }
}

export function releaseWebSwing(
  body: KinematicBody,
  swing: WebSwingState,
  steerDir: Vec3,
): void {
  if (!swing.active) return;
  swing.active = false;

  const hSpeed = Math.hypot(body.velocity.x, body.velocity.z);
  const fLen = Math.hypot(steerDir.x, steerDir.z) || 1;
  const fx = steerDir.x / fLen;
  const fz = steerDir.z / fLen;

  // Redirect 42% of existing horizontal momentum toward desired exit steer direction
  if (hSpeed > 1) {
    const curX = body.velocity.x / hSpeed;
    const curZ = body.velocity.z / hSpeed;
    const bx = curX * 0.58 + fx * 0.42;
    const bz = curZ * 0.58 + fz * 0.42;
    const bLen = Math.hypot(bx, bz) || 1;
    body.velocity.x = (bx / bLen) * hSpeed;
    body.velocity.z = (bz / bLen) * hSpeed;
  }

  const forwardBoost = Math.min(16, 6.2 + hSpeed * 0.28);
  body.velocity.x += fx * forwardBoost;
  body.velocity.z += fz * forwardBoost;
  body.velocity.y = Math.max(body.velocity.y * 1.18 + 7.4, 14.2);
  body.grounded = false;
}

/**
 * Executes a crisp directional Mid-Air Web-Dash burst with upward lift.
 */
export function triggerAirWebDash(
  body: KinematicBody,
  dashDir: Vec3,
): void {
  const dLen = Math.hypot(dashDir.x, dashDir.z) || 1;
  const dx = dashDir.x / dLen;
  const dz = dashDir.z / dLen;
  const curH = Math.hypot(body.velocity.x, body.velocity.z);
  const targetH = Math.min(42, Math.max(25, curH + 10.5));
  body.velocity.x = dx * targetH;
  body.velocity.z = dz * targetH;
  body.velocity.y = Math.max(8.8, body.velocity.y * 0.35 + 7.2);
  body.grounded = false;
}

/**
 * Steps high-speed Web-Zip pull toward a rooftop/ledge target.
 * Returns true if the player arrived at the target (ready to perch or point-launch).
 */
export function stepWebZip(
  body: KinematicBody,
  zip: WebZipState,
  dt: number,
  zipSpeed = 48,
): boolean {
  if (!zip.active) return false;
  zip.age += dt;
  body.prevPosition = { ...body.position };

  const dx = zip.target.x - body.position.x;
  const dy = zip.target.y - body.position.y;
  const dz = zip.target.z - body.position.z;
  const dist = Math.hypot(dx, dy, dz);

  if (dist < 1.35 || zip.age >= zip.maxDuration) {
    body.position.x = zip.target.x;
    body.position.y = zip.target.y;
    body.position.z = zip.target.z;
    body.velocity.x *= 0.35;
    body.velocity.y = 0;
    body.velocity.z *= 0.35;
    body.grounded = true;
    zip.active = false;
    return true;
  }

  const invD = 1 / dist;
  body.velocity.x = dx * invD * zipSpeed;
  body.velocity.y = dy * invD * zipSpeed;
  body.velocity.z = dz * invD * zipSpeed;

  body.position.x += body.velocity.x * dt;
  body.position.y += body.velocity.y * dt;
  body.position.z += body.velocity.z * dt;
  body.grounded = false;
  return false;
}

/**
 * Executes a Point-Launch burst out of a web-zip or rooftop perch.
 */
export function triggerPointLaunch(
  body: KinematicBody,
  forwardDir: Vec3,
): void {
  const fLen = Math.hypot(forwardDir.x, forwardDir.z) || 1;
  body.velocity.x = (forwardDir.x / fLen) * 26;
  body.velocity.z = (forwardDir.z / fLen) * 26;
  body.velocity.y = 17.5;
  body.grounded = false;
}

/**
 * Steps wall-running and wall-crawling along a building facade.
 * Returns 'vault' if reaching rooftop lip, 'detached' if stepping away, or 'active'.
 */
export function stepWallTraversal(
  body: KinematicBody,
  wall: WallTraversalState,
  moveForward: number,
  moveRight: number,
  camForward: Vec3,
  camRight: Vec3,
  sprinting: boolean,
  dt: number,
): 'active' | 'vault' | 'detached' {
  if (!wall.active || !wall.collider) return 'detached';

  body.prevPosition = { ...body.position };

  // Check if player climbed onto or above the rooftop lip -> smooth vault!
  if (body.position.y >= wall.collider.maxY - 0.55 && moveForward >= 0) {
    body.position.y = wall.collider.maxY + 0.05;
    body.position.x -= wall.nx * 1.15;
    body.position.z -= wall.nz * 1.15;
    body.velocity.x = -wall.nx * 9.5;
    body.velocity.z = -wall.nz * 9.5;
    body.velocity.y = 5.5;
    wall.active = false;
    wall.vaultCooldown = 0.25;
    return 'vault';
  }

  // Tangent vector along wall face
  const tx = -wall.nz;
  const tz = wall.nx;

  // Project player desired input onto wall plane (vertical climb + horizontal wall-run)
  const desiredX = camForward.x * moveForward + camRight.x * moveRight;
  const desiredZ = camForward.z * moveForward + camRight.z * moveRight;

  // Pushing into wall or holding forward climbs UP; pulling away or holding back descends/detaches
  const pushIntoWall = -(desiredX * wall.nx + desiredZ * wall.nz);
  const lateralAlongWall = desiredX * tx + desiredZ * tz;

  const hasInput = Math.abs(moveForward) > 0.05 || Math.abs(moveRight) > 0.05;
  wall.crawling = !hasInput || (!sprinting && Math.abs(lateralAlongWall) < 0.45);

  const speed = sprinting ? 17.5 : 9.4;
  let climbVy = 0;
  if (moveForward > 0.08 || pushIntoWall > 0.14) {
    // Climb upward smoothly (or slight arc lift when wall-running horizontally)
    climbVy = pushIntoWall > 0.14 ? speed : speed * 0.42;
  } else if (moveForward < -0.08 || pushIntoWall < -0.25) {
    climbVy = -speed * 0.72;
  }

  // Drop cleanly back onto sidewalk if descending at street level or pulling away from wall
  if (
    (body.position.y <= 0.34 && (moveForward < -0.08 || pushIntoWall < -0.25)) ||
    (pushIntoWall < -0.65 && Math.abs(lateralAlongWall) < 0.3)
  ) {
    body.position.x += wall.nx * 0.28;
    body.position.z += wall.nz * 0.28;
    wall.active = false;
    wall.vaultCooldown = 0.24;
    return 'detached';
  }

  body.velocity.x = tx * lateralAlongWall * speed;
  body.velocity.z = tz * lateralAlongWall * speed;
  body.velocity.y = climbVy;

  body.position.x += body.velocity.x * dt;
  body.position.y += body.velocity.y * dt;
  body.position.z += body.velocity.z * dt;

  // Keep player snapped softly against wall surface
  const box = wall.collider;
  if (
    body.position.x < box.minX - 1.4 ||
    body.position.x > box.maxX + 1.4 ||
    body.position.z < box.minZ - 1.4 ||
    body.position.z > box.maxZ + 1.4 ||
    body.position.y < 0.2
  ) {
    if (body.position.y < 0.2) body.position.y = 0.24;
    wall.active = false;
    return 'detached';
  }

  // Maintain contact offset outside face
  if (Math.abs(wall.nx) > Math.abs(wall.nz)) {
    body.position.x = wall.nx > 0 ? box.maxX + body.radius : box.minX - body.radius;
  } else {
    body.position.z = wall.nz > 0 ? box.maxZ + body.radius : box.minZ - body.radius;
  }

  body.grounded = false;
  return 'active';
}

export function triggerWallJump(
  body: KinematicBody,
  wall: WallTraversalState,
  camForward: Vec3,
): void {
  if (!wall.active) return;
  body.velocity.x = wall.nx * 14 + camForward.x * 9;
  body.velocity.z = wall.nz * 14 + camForward.z * 9;
  body.velocity.y = 15.5;
  wall.active = false;
  wall.vaultCooldown = 0.22;
  body.grounded = false;
}
