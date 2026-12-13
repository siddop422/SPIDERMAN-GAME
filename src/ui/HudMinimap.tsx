import { useEffect, useRef } from 'react';
import type { CityBuildingFootprint } from '../city/CityBuilder';
import type { HudTelemetry } from '../engine/Engine';

interface HudMinimapProps {
  telemetry: HudTelemetry;
  footprints: readonly CityBuildingFootprint[];
  onOpenMap: () => void;
}

const RADAR_RADIUS_M = 165;
const CANVAS_SIZE = 148;

export function HudMinimap({ telemetry, footprints, onOpenMap }: HudMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { minimap, waypoint } = telemetry;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetPx = Math.round(CANVAS_SIZE * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    const half = CANVAS_SIZE * 0.5;
    const scale = half / RADAR_RADIUS_M;
    const px = minimap.player.x;
    const pz = minimap.player.z;

    const toCanvasX = (wx: number) => half + (wx - px) * scale;
    const toCanvasY = (wz: number) => half + (wz - pz) * scale;

    // 1. Base asphalt fill
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // 2. Street grid avenues (every 68m pitch, intersections at +/-34, +/-102, +/-170, +/-238)
    ctx.strokeStyle = '#182338';
    ctx.lineWidth = Math.max(2, 22 * scale);
    for (let g = -3; g <= 4; g++) {
      const roadCoord = g * 68 - 34;
      const rx = toCanvasX(roadCoord);
      if (rx >= -16 && rx <= CANVAS_SIZE + 16) {
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx, CANVAS_SIZE);
        ctx.stroke();
      }
      const rz = toCanvasY(roadCoord);
      if (rz >= -16 && rz <= CANVAS_SIZE + 16) {
        ctx.beginPath();
        ctx.moveTo(0, rz);
        ctx.lineTo(CANVAS_SIZE, rz);
        ctx.stroke();
      }
    }

    // 3. Central Park Plaza & Fountain
    const parkX = toCanvasX(-23);
    const parkY = toCanvasY(-23);
    const parkW = 46 * scale;
    ctx.fillStyle = 'rgba(22, 101, 52, 0.55)';
    ctx.fillRect(parkX, parkY, parkW, parkW);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.55)';
    ctx.beginPath();
    ctx.arc(toCanvasX(0), toCanvasY(0), Math.max(2.2, 6 * scale), 0, Math.PI * 2);
    ctx.fill();

    // 4. City building footprints
    for (let i = 0; i < footprints.length; i++) {
      const b = footprints[i];
      const bx = toCanvasX(b.x - b.w * 0.5);
      const bz = toCanvasY(b.z - b.d * 0.5);
      const bw = b.w * scale;
      const bh = b.d * scale;
      if (bx + bw < -4 || bx > CANVAS_SIZE + 4 || bz + bh < -4 || bz > CANVAS_SIZE + 4) {
        continue;
      }
      if (b.isSupertower) {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.65)';
        ctx.strokeStyle = '#fbbf24';
      } else {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.72)';
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      }
      ctx.lineWidth = 0.75;
      ctx.fillRect(bx, bz, bw, bh);
      ctx.strokeRect(bx, bz, bw, bh);
    }

    // 5. Thermal Updraft Turbines (cyan circles)
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < minimap.vents.length; i++) {
      const v = minimap.vents[i];
      const vx = toCanvasX(v.x);
      const vy = toCanvasY(v.z);
      if (vx < -6 || vx > CANVAS_SIZE + 6 || vy < -6 || vy > CANVAS_SIZE + 6) continue;
      ctx.beginPath();
      ctx.arc(vx, vy, 2.8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Traffic dashes (subtle warm amber)
    ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
    for (let i = 0; i < minimap.traffic.length; i++) {
      const t = minimap.traffic[i];
      const tx = toCanvasX(t.x);
      const ty = toCanvasY(t.z);
      if (tx < -4 || tx > CANVAS_SIZE + 4 || ty < -4 || ty > CANVAS_SIZE + 4) continue;
      ctx.fillRect(tx - 1, ty - 1, 2, 2);
    }

    // 7. Uncollected Data Cores (emerald dots)
    ctx.fillStyle = '#34d399';
    for (let i = 0; i < minimap.cores.length; i++) {
      const c = minimap.cores[i];
      const cx = toCanvasX(c.x);
      const cy = toCanvasY(c.z);
      if (cx < -4 || cx > CANVAS_SIZE + 4 || cy < -4 || cy > CANVAS_SIZE + 4) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Patrol Drones (orange diamonds)
    ctx.fillStyle = '#fb923c';
    for (let i = 0; i < minimap.drones.length; i++) {
      const d = minimap.drones[i];
      const dx = toCanvasX(d.x);
      const dy = toCanvasY(d.z);
      if (dx < -6 || dx > CANVAS_SIZE + 6 || dy < -6 || dy > CANVAS_SIZE + 6) continue;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 3);
      ctx.lineTo(dx + 3, dy);
      ctx.lineTo(dx, dy + 3);
      ctx.lineTo(dx - 3, dy);
      ctx.closePath();
      ctx.fill();
    }

    // 9. Enemies (red markers; bosses slightly larger with gold core)
    for (let i = 0; i < minimap.enemies.length; i++) {
      const e = minimap.enemies[i];
      const ex = toCanvasX(e.x);
      const ey = toCanvasY(e.z);
      if (ex < -6 || ex > CANVAS_SIZE + 6 || ey < -6 || ey > CANVAS_SIZE + 6) continue;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(ex, ey, e.isBoss ? 3.8 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (e.isBoss) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(ex, ey, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 10. Active Challenge Objective Ring
    if (minimap.objective) {
      const ox = toCanvasX(minimap.objective.x);
      const oy = toCanvasY(minimap.objective.z);
      const dx = ox - half;
      const dy = oy - half;
      const distPx = Math.hypot(dx, dy);
      const maxEdge = half - 8;
      const clampedX = distPx > maxEdge ? half + (dx / distPx) * maxEdge : ox;
      const clampedY = distPx > maxEdge ? half + (dy / distPx) * maxEdge : oy;

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(clampedX, clampedY, 4.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 11. Custom Waypoint Sky-Beacon
    if (minimap.waypoint) {
      const wx = toCanvasX(minimap.waypoint.x);
      const wy = toCanvasY(minimap.waypoint.z);
      const dx = wx - half;
      const dy = wy - half;
      const distPx = Math.hypot(dx, dy);
      const maxEdge = half - 8;
      const drawX = distPx > maxEdge ? half + (dx / distPx) * maxEdge : wx;
      const drawY = distPx > maxEdge ? half + (dy / distPx) * maxEdge : wy;

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.lineTo(drawX, drawY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(drawX, drawY - 4.5);
      ctx.lineTo(drawX + 4.5, drawY);
      ctx.lineTo(drawX, drawY + 4.5);
      ctx.lineTo(drawX - 4.5, drawY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 12. Camera FOV cone + Player Directional Chevron
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-minimap.player.camYaw);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-14, -28);
    ctx.lineTo(14, -28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-minimap.player.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // North indicator
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', half, 10);

    ctx.restore();
  }, [footprints, minimap]);

  return (
    <button
      type="button"
      tabIndex={-1}
      data-testid="hud-minimap-btn"
      aria-label="Open interactive tactical city map"
      title="Open Tactical City Map (Tab)"
      onClick={(e) => {
        e.currentTarget.blur();
        onOpenMap();
      }}
      className="absolute bottom-4 right-5 sm:bottom-5 sm:right-6 pointer-events-auto rounded-xl bg-slate-950/90 border border-slate-700/80 hover:border-sky-400/80 shadow-[0_8px_24px_rgba(0,0,0,0.5)] overflow-hidden transition-colors cursor-pointer group"
    >
      <canvas
        ref={canvasRef}
        className="block w-[124px] h-[124px] sm:w-[148px] sm:h-[148px]"
      />
      <div className="flex items-center justify-between px-2.5 py-1 bg-slate-950 border-t border-slate-800/90 text-[10px] font-display font-bold tracking-wider uppercase">
        <span className="text-slate-200 group-hover:text-sky-300 transition-colors">
          Map [Tab]
        </span>
        {waypoint.active ? (
          <span className="text-cyan-300 tabular-nums">{waypoint.distanceM}m</span>
        ) : (
          <span className="text-slate-400 tabular-nums">165m</span>
        )}
      </div>
    </button>
  );
}
