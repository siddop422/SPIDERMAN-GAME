import type { AabbCollider } from './PhysicsWorld';

export interface SpatialItem {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class SpatialHashGrid<T extends SpatialItem> {
  private cellSize: number;
  private cells = new Map<string, T[]>();
  private stampMap = new WeakMap<object, number>();
  private stampCounter = 1;

  constructor(cellSize = 36) {
    this.cellSize = cellSize;
  }

  private key(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public insert(item: T): void {
    const minCx = Math.floor(item.minX / this.cellSize);
    const maxCx = Math.floor(item.maxX / this.cellSize);
    const minCz = Math.floor(item.minZ / this.cellSize);
    const maxCz = Math.floor(item.maxZ / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const k = this.key(cx, cz);
        let bucket = this.cells.get(k);
        if (!bucket) {
          bucket = [];
          this.cells.set(k, bucket);
        }
        bucket.push(item);
      }
    }
  }

  /**
   * Zero-allocation spatial query into a caller-owned array.
   */
  public queryBoxInto(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    out: T[],
  ): T[] {
    out.length = 0;
    const minCx = Math.floor(minX / this.cellSize);
    const maxCx = Math.floor(maxX / this.cellSize);
    const minCz = Math.floor(minZ / this.cellSize);
    const maxCz = Math.floor(maxZ / this.cellSize);

    const stamp = ++this.stampCounter;

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.cells.get(this.key(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (this.stampMap.get(item) !== stamp) {
            this.stampMap.set(item, stamp);
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  public queryRadiusInto(x: number, z: number, radius: number, out: T[]): T[] {
    return this.queryBoxInto(x - radius, x + radius, z - radius, z + radius, out);
  }

  public queryBox(minX: number, maxX: number, minZ: number, maxZ: number): T[] {
    return this.queryBoxInto(minX, maxX, minZ, maxZ, []);
  }

  public queryRadius(x: number, z: number, radius: number): T[] {
    return this.queryRadiusInto(x, z, radius, []);
  }

  /**
   * Analytic ray-vs-AABB sweep through only the spatial cells touched by the ray.
   * Replaces expensive Three.js InstancedMesh triangle raycasts for camera pull-in.
   */
  public raycastClosestHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    collidersScratch: AabbCollider[],
  ): number {
    const endX = ox + dx * maxDist;
    const endY = oy + dy * maxDist;
    const endZ = oz + dz * maxDist;

    const minX = Math.min(ox, endX) - 1;
    const maxX = Math.max(ox, endX) + 1;
    const minZ = Math.min(oz, endZ) - 1;
    const maxZ = Math.max(oz, endZ) + 1;

    this.queryBoxInto(minX, maxX, minZ, maxZ, collidersScratch as unknown as T[]);

    let closest = maxDist;
    const invDx = Math.abs(dx) > 1e-8 ? 1 / dx : 1e8;
    const invDy = Math.abs(dy) > 1e-8 ? 1 / dy : 1e8;
    const invDz = Math.abs(dz) > 1e-8 ? 1 / dz : 1e8;

    const minYBound = Math.min(oy, endY);
    const maxYBound = Math.max(oy, endY);

    for (let i = 0; i < collidersScratch.length; i++) {
      const b = collidersScratch[i];
      if (b.maxY < minYBound || b.minY > maxYBound) continue;

      const t1 = (b.minX - ox) * invDx;
      const t2 = (b.maxX - ox) * invDx;
      const t3 = (b.minY - oy) * invDy;
      const t4 = (b.maxY - oy) * invDy;
      const t5 = (b.minZ - oz) * invDz;
      const t6 = (b.maxZ - oz) * invDz;

      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

      if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < closest) {
        closest = tmin;
      }
    }

    return closest;
  }
}

export function buildColliderGrid(colliders: readonly AabbCollider[]): SpatialHashGrid<AabbCollider> {
  const grid = new SpatialHashGrid<AabbCollider>(36);
  for (let i = 0; i < colliders.length; i++) {
    grid.insert(colliders[i]);
  }
  return grid;
}
