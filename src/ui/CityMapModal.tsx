import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CITY_LANDMARKS,
  type CityBuildingFootprint,
} from '../city/CityBuilder';
import type { HudTelemetry } from '../engine/Engine';

interface CityMapModalProps {
  telemetry: HudTelemetry;
  footprints: readonly CityBuildingFootprint[];
  onSetWaypoint: (pos: { x: number; z: number; label?: string } | null) => void;
  onFastTravel: (x: number, y: number, z: number, label: string) => void;
  onClose: () => void;
}

type LayerKey = 'cores' | 'enemies' | 'drones' | 'vents' | 'traffic';

const MAP_HALF_SPAN_M = 252;
const MAP_SPAN_M = MAP_HALF_SPAN_M * 2;
const CANVAS_PX = 560;

function inferSectorLabel(x: number, z: number): string {
  for (let i = 0; i < CITY_LANDMARKS.length; i++) {
    const lm = CITY_LANDMARKS[i];
    if (Math.hypot(x - lm.x, z - lm.z) <= 28) {
      return `Near ${lm.name}`;
    }
  }
  const ns = z < -40 ? 'North' : z > 40 ? 'South' : 'Central';
  const ew = x < -40 ? 'West' : x > 40 ? 'East' : 'Midtown';
  return `${ns} ${ew} (${Math.round(x)}, ${Math.round(z)})`;
}

export function CityMapModal({
  telemetry,
  footprints,
  onSetWaypoint,
  onFastTravel,
  onClose,
}: CityMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    cores: true,
    enemies: true,
    drones: true,
    vents: true,
    traffic: true,
  });

  const toggleLayer = (key: LayerKey) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const { minimap, waypoint } = telemetry;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetPx = Math.round(CANVAS_PX * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    const scale = CANVAS_PX / MAP_SPAN_M;
    const toX = (wx: number) => (wx + MAP_HALF_SPAN_M) * scale;
    const toY = (wz: number) => (wz + MAP_HALF_SPAN_M) * scale;

    // 1. Background urban base
    ctx.fillStyle = '#080e1c';
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);

    // 2. Avenue grid
    ctx.strokeStyle = '#18243b';
    ctx.lineWidth = 22 * scale;
    for (let g = -3; g <= 4; g++) {
      const roadCoord = g * 68 - 34;
      const rx = toX(roadCoord);
      const ry = toY(roadCoord);
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, CANVAS_PX);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(CANVAS_PX, ry);
      ctx.stroke();
    }

    // Perimeter parapet line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(toX(-249), toY(-249), 498 * scale, 498 * scale);

    // 3. Central Park Plaza & Fountain
    ctx.fillStyle = 'rgba(21, 128, 61, 0.45)';
    ctx.fillRect(toX(-23), toY(-23), 46 * scale, 46 * scale);
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(toX(-23), toY(-23), 46 * scale, 46 * scale);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.65)';
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), 6.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 4. Buildings shaded by height
    for (let i = 0; i < footprints.length; i++) {
      const b = footprints[i];
      const bx = toX(b.x - b.w * 0.5);
      const by = toY(b.z - b.d * 0.5);
      const bw = b.w * scale;
      const bh = b.d * scale;
      if (b.isSupertower) {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
      } else {
        const shade = Math.min(95, Math.round(35 + b.h * 0.55));
        ctx.fillStyle = `rgb(${shade}, ${shade + 14}, ${shade + 32})`;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 0.8;
      }
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
    }

    // 5. Landmark Pins
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < CITY_LANDMARKS.length; i++) {
      const lm = CITY_LANDMARKS[i];
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(8, 14, 28, 0.92)';
      ctx.lineWidth = 3.2;
      ctx.strokeText(lm.name, lx, ly - 8);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(lm.name, lx, ly - 8);
    }

    // 6. Optional Layers
    if (layers.vents) {
      ctx.strokeStyle = '#22d3ee';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < minimap.vents.length; i++) {
        const v = minimap.vents[i];
        const vx = toX(v.x);
        const vy = toY(v.z);
        ctx.beginPath();
        ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (layers.traffic) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.58)';
      for (let i = 0; i < minimap.traffic.length; i++) {
        const t = minimap.traffic[i];
        ctx.fillRect(toX(t.x) - 1.5, toY(t.z) - 1.5, 3, 3);
      }
    }

    if (layers.cores) {
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 1;
      for (let i = 0; i < minimap.cores.length; i++) {
        const c = minimap.cores[i];
        const cx = toX(c.x);
        const cy = toY(c.z);
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (layers.drones) {
      ctx.fillStyle = '#fb923c';
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 1;
      for (let i = 0; i < minimap.drones.length; i++) {
        const d = minimap.drones[i];
        const dx = toX(d.x);
        const dy = toY(d.z);
        ctx.beginPath();
        ctx.moveTo(dx, dy - 5);
        ctx.lineTo(dx + 5, dy);
        ctx.lineTo(dx, dy + 5);
        ctx.lineTo(dx - 5, dy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    if (layers.enemies) {
      for (let i = 0; i < minimap.enemies.length; i++) {
        const e = minimap.enemies[i];
        const ex = toX(e.x);
        const ey = toY(e.z);
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(ex, ey, e.isBoss ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (e.isBoss) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 7. Active Challenge Objective
    if (minimap.objective) {
      const ox = toX(minimap.objective.x);
      const oy = toY(minimap.objective.z);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ox, oy, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 8. Custom Waypoint Sky-Beacon + Route Line
    if (minimap.waypoint) {
      const hx = toX(minimap.player.x);
      const hy = toY(minimap.player.z);
      const wx = toX(minimap.waypoint.x);
      const wy = toY(minimap.waypoint.z);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wx, wy - 7.5);
      ctx.lineTo(wx + 7.5, wy);
      ctx.lineTo(wx, wy + 7.5);
      ctx.lineTo(wx - 7.5, wy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 9. Hero Camera Cone & Directional Chevron
    const px = toX(minimap.player.x);
    const py = toY(minimap.player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-minimap.player.camYaw);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-20, -42);
    ctx.lineTo(20, -42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-minimap.player.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [footprints, layers, minimap]);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const worldX = Math.max(-242, Math.min(242, nx * MAP_SPAN_M - MAP_HALF_SPAN_M));
      const worldZ = Math.max(-242, Math.min(242, ny * MAP_SPAN_M - MAP_HALF_SPAN_M));
      onSetWaypoint({
        x: Math.round(worldX),
        z: Math.round(worldZ),
        label: inferSectorLabel(worldX, worldZ),
      });
    },
    [onSetWaypoint],
  );

  const layerItems: Array<{ key: LayerKey; label: string; count: number; color: string }> = [
    { key: 'cores', label: 'Data Cores', count: minimap.cores.length, color: '#34d399' },
    { key: 'enemies', label: 'Hostiles', count: minimap.enemies.length, color: '#ef4444' },
    { key: 'drones', label: 'Drones', count: minimap.drones.length, color: '#fb923c' },
    { key: 'vents', label: 'Updrafts', count: minimap.vents.length, color: '#22d3ee' },
    { key: 'traffic', label: 'Traffic', count: minimap.traffic.length, color: '#facc15' },
  ];

  return (
    <div
      className="fixed inset-0 z-25 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tactical-map-title"
      data-testid="city-map-modal"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-xl bg-slate-900 border border-slate-700/80 p-4 sm:p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
              Manhattan Grid · 500m × 500m Live Tactical Radar
            </div>
            <h2
              id="tactical-map-title"
              className="mt-0.5 font-display font-bold text-2xl text-white tracking-wide"
            >
              Interactive City Map &amp; Air-Drop
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-testid="close-map-btn"
            className="py-2 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
          >
            Return to City [Tab / Esc]
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
          {/* Interactive Map Canvas */}
          <div className="flex flex-col gap-2">
            <div className="relative rounded-xl border border-slate-700/90 bg-slate-950 overflow-hidden shadow-inner">
              <canvas
                ref={canvasRef}
                data-testid="city-map-canvas"
                onClick={handleCanvasClick}
                className="block w-full aspect-square max-h-[66vh] mx-auto cursor-crosshair"
              />
              <div className="px-3 py-1.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>Click anywhere on grid to set 3D Sky-Beacon</span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  Hero: X {Math.round(minimap.player.x)}m · Z {Math.round(minimap.player.z)}m
                </span>
              </div>
            </div>
          </div>

          {/* Right Controls & Landmark Air-Drop */}
          <div className="flex flex-col gap-4">
            {/* Layer Filter Toggles */}
            <section className="rounded-lg bg-slate-950/70 border border-slate-800 p-3.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Radar Layers
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {layerItems.map((item) => {
                  const active = layers[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleLayer(item.key)}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-800 border-slate-600 text-slate-100'
                          : 'bg-slate-950/50 border-slate-800/70 text-slate-500'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{
                            backgroundColor: active ? item.color : '#475569',
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums ml-1">
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Waypoint Status */}
            <section className="rounded-lg bg-slate-950/70 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  Custom Waypoint Beacon
                </h3>
                {waypoint.active && (
                  <button
                    type="button"
                    data-testid="clear-waypoint-btn"
                    onClick={() => onSetWaypoint(null)}
                    className="text-[11px] font-semibold text-slate-300 hover:text-white underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              {waypoint.active ? (
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-white truncate">
                    {waypoint.label}
                  </span>
                  <span className="text-xs font-display font-bold text-cyan-300 tabular-nums shrink-0">
                    {waypoint.distanceM}m
                  </span>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-400">
                  Click any street, plaza, or tower on the map to project a cyan sky-beacon in the city.
                </p>
              )}
            </section>

            {/* Fast-Travel Air-Drop */}
            <section className="rounded-lg bg-slate-950/70 border border-slate-800 p-3.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                Fast-Travel Air-Drop
              </h3>
              <div className="flex flex-col gap-1.5">
                {CITY_LANDMARKS.map((lm) => {
                  const dist = Math.round(
                    Math.hypot(lm.x - minimap.player.x, lm.z - minimap.player.z),
                  );
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      data-testid={`airdrop-${lm.id}`}
                      onClick={() => {
                        onFastTravel(lm.x, lm.y, lm.z, lm.name);
                        onClose();
                      }}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-sky-400/70 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-display font-bold text-white truncate">
                          {lm.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {lm.tag} · Alt {lm.y}m
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-sky-300 tabular-nums shrink-0">
                        {dist}m · Drop
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
