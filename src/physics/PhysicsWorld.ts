export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AabbCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isBuilding?: boolean;
  isPerchable?: boolean;
}

export interface WallContact {
  hit: boolean;
  nx: number;
  nz: number;
  collider: AabbCollider | null;
  distance: number;
}

export interface KinematicBody {
  position: Vec3;
  prevPosition: Vec3;
  velocity: Vec3;
  radius: number;
  height: number;
  grounded: boolean;
  onLedgeEdge: boolean;
  groundY: number;
}

export const GRAVITY = -28;
export const WORLD_HALF_EXTENT = 248;

export function createBody(x = 0, y = 0, z = 0): KinematicBody {
  return {
    position: { x, y, z },
    prevPosition: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 0.45,
    height: 1.8,
    grounded: true,
    onLedgeEdge: false,
    groundY: 0,
  };
}

/**
 * Pure fixed-step physics integration with ground plane + AABB solid collision.
 */
export function stepKinematicBody(
  body: KinematicBody,
  dt: number,
  colliders: readonly AabbCollider[],
  gravity = GRAVITY,
  applyDrag = true,
): void {
  body.prevPosition.x = body.position.x;
  body.prevPosition.y = body.position.y;
  body.prevPosition.z = body.position.z;

  body.velocity.y += gravity * dt;

  if (applyDrag) {
    const drag = body.grounded ? 10.5 : 0.45;
    const dampFactor = Math.exp(-drag * dt);
    body.velocity.x *= dampFactor;
    body.velocity.z *= dampFactor;
    if (body.grounded && Math.hypot(body.velocity.x, body.velocity.z) < 0.06) {
      body.velocity.x = 0;
      body.velocity.z = 0;
    }
  }

  // Sub-step fast horizontal motion to avoid edge tunneling
  const horizStepDist = Math.hypot(body.velocity.x * dt, body.velocity.z * dt);
  const substeps = horizStepDist > 0.35 ? Math.min(4, Math.ceil(horizStepDist / 0.35)) : 1;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    body.position.x += body.velocity.x * subDt;
    body.position.z += body.velocity.z * subDt;

    body.position.x = Math.max(-WORLD_HALF_EXTENT, Math.min(WORLD_HALF_EXTENT, body.position.x));
    body.position.z = Math.max(-WORLD_HALF_EXTENT, Math.min(WORLD_HALF_EXTENT, body.position.z));

    resolveHorizontalCollisions(body, colliders);
  }

  body.position.y += body.velocity.y * dt;
  resolveVerticalCollisions(body, colliders);
}

export function resolveHorizontalCollisions(
  body: KinematicBody,
  colliders: readonly AabbCollider[],
): void {
  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    // Skip if player vertical span does not overlap box vertical span
    if (body.position.y + body.height <= box.minY + 0.08 || body.position.y >= box.maxY - 0.14) {
      continue;
    }

    const closestX = Math.max(box.minX, Math.min(body.position.x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(body.position.z, box.maxZ));
    const dx = body.position.x - closestX;
    const dz = body.position.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < body.radius * body.radius) {
      // Gentle step-up tolerance only when body overlaps sidewalk/curb edge within vertical support span
      const stepOverlap = body.radius * 0.8;
      if (box.maxY - body.position.y <= 0.32 && body.velocity.y >= -4 && distSq <= stepOverlap * stepOverlap) {
        body.position.y = box.maxY;
        body.velocity.y = Math.max(0, body.velocity.y);
        body.grounded = true;
        continue;
      }

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const overlap = body.radius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        body.position.x += nx * overlap;
        body.position.z += nz * overlap;
        const vn = body.velocity.x * nx + body.velocity.z * nz;
        if (vn < 0) {
          body.velocity.x -= vn * nx;
          body.velocity.z -= vn * nz;
        }
      } else {
        const penLeft = Math.abs(body.position.x - box.minX);
        const penRight = Math.abs(box.maxX - body.position.x);
        const penFront = Math.abs(body.position.z - box.minZ);
        const penBack = Math.abs(box.maxZ - body.position.z);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);
        if (minPen === penLeft) {
          body.position.x = box.minX - body.radius;
          if (body.velocity.x > 0) body.velocity.x = 0;
        } else if (minPen === penRight) {
          body.position.x = box.maxX + body.radius;
          if (body.velocity.x < 0) body.velocity.x = 0;
        } else if (minPen === penFront) {
          body.position.z = box.minZ - body.radius;
          if (body.velocity.z > 0) body.velocity.z = 0;
        } else {
          body.position.z = box.maxZ + body.radius;
          if (body.velocity.z < 0) body.velocity.z = 0;
        }
      }
    }
  }
}

export function resolveVerticalCollisions(
  body: KinematicBody,
  colliders: readonly AabbCollider[],
): void {
  body.grounded = false;
  body.onLedgeEdge = false;
  body.groundY = 0;

  if (body.position.y <= 0) {
    body.position.y = 0;
    if (body.velocity.y < 0) body.velocity.y = 0;
    body.grounded = true;
    body.groundY = 0;
  }

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (
      body.position.x + body.radius * 0.85 > box.minX &&
      body.position.x - body.radius * 0.85 < box.maxX &&
      body.position.z + body.radius * 0.85 > box.minZ &&
      body.position.z - body.radius * 0.85 < box.maxZ
    ) {
      // Swept vertical landing check (prevents tunneling during steep dive)
      const sweptTop = Math.max(body.prevPosition.y, body.position.y);
      if (
        sweptTop >= box.maxY - 0.35 &&
        body.position.y <= box.maxY + 0.03 &&
        body.velocity.y <= 0.5
      ) {
        if (box.maxY >= body.groundY) {
          body.position.y = box.maxY;
          body.velocity.y = 0;
          body.grounded = true;
          body.groundY = box.maxY;

          // Detect if perched near the outer edge of an elevated rooftop/prop
          if (box.maxY > 2.5) {
            const edgeMargin = 1.25;
            const nearEdge =
              body.position.x - box.minX < edgeMargin ||
              box.maxX - body.position.x < edgeMargin ||
              body.position.z - box.minZ < edgeMargin ||
              box.maxZ - body.position.z < edgeMargin;
            body.onLedgeEdge = nearEdge;
          }
        }
      }
    }
  }
}

/**
 * Finds the nearest vertical building wall within contact range for wall-running / crawling.
 */
export function detectWallContact(
  body: KinematicBody,
  colliders: readonly AabbCollider[],
  probeDist = 0.8,
): WallContact {
  let bestDist = probeDist;
  let bestNx = 0;
  let bestNz = 0;
  let bestCollider: AabbCollider | null = null;

  const checkY = body.position.y + 0.85;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (box.maxY - box.minY < 3.5) continue;
    if (checkY < box.minY + 0.25 || body.position.y > box.maxY - 0.25) continue;

    const closestX = Math.max(box.minX, Math.min(body.position.x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(body.position.z, box.maxZ));
    const dx = body.position.x - closestX;
    const dz = body.position.z - closestZ;
    const dist = Math.hypot(dx, dz);

    if (dist > 1e-4 && dist < bestDist) {
      bestDist = dist;
      bestNx = dx / dist;
      bestNz = dz / dist;
      bestCollider = box;
    }
  }

  return {
    hit: bestCollider !== null,
    nx: bestNx,
    nz: bestNz,
    collider: bestCollider,
    distance: bestDist,
  };
}
