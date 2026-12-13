import type { CityBuildingFootprint } from '../city/CityBuilder';
import type { HudTelemetry } from '../engine/Engine';
import type { LightingMode } from '../engine/Environment';
import { getHeroRank, SUIT_CATALOG } from '../game/Progression';
import { HudMinimap } from './HudMinimap';

interface HudOverlayProps {
  telemetry: HudTelemetry;
  footprints: readonly CityBuildingFootprint[];
  controlsOpen: boolean;
  totalDataCores: number;
  onCycleLighting: () => void;
  onToggleMute: () => void;
  onToggleControls: () => void;
  onOpenChallenges: () => void;
  onOpenMap: () => void;
  onCycleSuit: () => void;
  onPause: () => void;
  onRestart: () => void;
}

const STATE_LABELS: Record<HudTelemetry['animState'], string> = {
  idle: 'Grounded',
  run: 'Sprinting',
  jump: 'Airborne',
  swing: 'Swinging',
  flip: 'Launch Flip',
  dive: 'Freefall Dive',
  wallrun: 'Wall-Run',
  wallcrawl: 'Wall-Crawl',
  zip: 'Web-Zip',
  webdash: 'Web-Dash',
  perch: 'Perched',
  punch1: 'Jab Strike',
  punch2: 'Cross Hook',
  kick: 'Spin Kick',
  airkick: 'Air Spin-Kick',
  uppercut: 'Uppercut',
  webshot: 'Web-Snare',
  slam: 'Ground Slam',
  tornado: 'Web-Cyclone',
  dodge: 'Spider Dodge',
  hurt: 'Staggered',
};

const LIGHTING_LABELS: Record<LightingMode, string> = {
  day: 'Day',
  sunset: 'Sunset',
  night: 'Night',
};

export function HudOverlay({
  telemetry,
  footprints,
  controlsOpen,
  totalDataCores,
  onCycleLighting,
  onToggleMute,
  onToggleControls,
  onOpenChallenges,
  onOpenMap,
  onCycleSuit,
  onPause,
  onRestart,
}: HudOverlayProps) {
  const { reticle, career, challenge, waypoint } = telemetry;
  const showCombo = telemetry.comboCount > 0 || telemetry.airtimeSec >= 0.4;
  const rank = getHeroRank(career.xp);
  const currentSuit =
    SUIT_CATALOG.find((s) => s.id === career.selectedSuit) ?? SUIT_CATALOG[0];

  const hpPct = Math.max(0, Math.min(100, (telemetry.playerHp / telemetry.playerMaxHp) * 100));
  const socketCount = 5;
  const hpPerSocket = 100 / socketCount;
  const windLevel = Math.max(telemetry.fallIntensity, telemetry.speedIntensity * 0.72);
  const showWindOverlay = windLevel > 0.08;

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none select-none"
      data-testid="hud-root"
      data-anim={telemetry.animState}
      data-grounded={String(telemetry.grounded)}
    >
      {/* Cinematic Freefall & High-Speed Edge Wind Lines (outer border only, center clear) */}
      {showWindOverlay && (
        <div
          className="fixed inset-0 pointer-events-none overflow-hidden"
          style={{ opacity: Math.min(0.88, windLevel * 0.9) }}
          aria-hidden="true"
        >
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 50%, transparent 56%, rgba(15, 23, 42, ${(
                0.28 +
                telemetry.fallIntensity * 0.28
              ).toFixed(2)}) 100%)`,
            }}
          />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
            {Array.from({ length: 28 }).map((_, idx) => {
              const ang = (idx / 28) * Math.PI * 2;
              const innerR = 40 + (idx % 3) * 3.5 - windLevel * 6;
              const outerR = 72;
              const x1 = 50 + Math.cos(ang) * innerR;
              const y1 = 50 + Math.sin(ang) * innerR;
              const x2 = 50 + Math.cos(ang) * outerR;
              const y2 = 50 + Math.sin(ang) * outerR;
              return (
                <line
                  key={idx}
                  x1={x1.toFixed(1)}
                  y1={y1.toFixed(1)}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  stroke={telemetry.fallIntensity > 0.35 ? '#bae6fd' : '#f8fafc'}
                  strokeWidth={idx % 2 === 0 ? '0.28' : '0.16'}
                  strokeOpacity={idx % 3 === 0 ? '0.68' : '0.42'}
                />
              );
            })}
          </svg>
        </div>
      )}

      {/* Top responsive HUD header: wraps cleanly on narrow preview windows with zero overlap */}
      <div className="absolute top-3 inset-x-3 sm:top-5 sm:inset-x-6 flex flex-wrap items-start justify-between gap-2">
        {/* Top-left compact telemetry & 5-socket vitality cluster */}
        <div className="flex flex-col gap-1.5 max-w-full">
          <div className="flex items-baseline gap-2.5 sm:gap-4 px-2.5 py-1.5 sm:px-4 sm:py-2.5 rounded-lg bg-slate-950/78 border border-slate-700/60 shadow-[0_4px_16px_rgba(0,0,0,0.35)]">
            <div>
              <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Vitality
              </div>
              <div className="mt-0.5 sm:mt-1 flex items-center gap-0.5 sm:gap-1" aria-label={`Health ${telemetry.playerHp}`}>
                {Array.from({ length: socketCount }).map((_, idx) => {
                  const start = idx * hpPerSocket;
                  const fill = Math.max(0, Math.min(1, (hpPct - start) / hpPerSocket));
                  return (
                    <span
                      key={idx}
                      className={`w-2.5 sm:w-4 h-2 sm:h-2.5 rounded-sm border transition-colors ${
                        fill >= 0.8
                          ? 'bg-emerald-400 border-emerald-200/70'
                          : fill > 0.1
                            ? 'bg-amber-400 border-amber-200/70'
                            : 'bg-slate-800/90 border-slate-600/60'
                      }`}
                    />
                  );
                })}
                <span className="ml-1 font-display font-bold text-[11px] sm:text-xs text-slate-200 tabular-nums">
                  {telemetry.playerHp}
                </span>
              </div>
            </div>

            <div className="h-6 sm:h-7 w-px bg-slate-700/70 self-center" aria-hidden="true" />

            <div>
              <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Speed
              </div>
              <div className="flex items-baseline gap-1 sm:gap-1.5">
                <span className="font-display font-bold text-lg sm:text-3xl text-white tabular-nums leading-none">
                  {Math.round(telemetry.speedKmh)}
                </span>
                <span className="text-[10px] sm:text-xs font-medium text-slate-300">km/h</span>
              </div>
            </div>

            <div className="h-6 sm:h-7 w-px bg-slate-700/70 self-center" aria-hidden="true" />

            <div>
              <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Alt
              </div>
              <div className="flex items-baseline gap-0.5 sm:gap-1">
                <span className="font-display font-bold text-lg sm:text-3xl text-white tabular-nums leading-none">
                  {Math.round(telemetry.altitudeM)}
                </span>
                <span className="text-[10px] sm:text-xs font-medium text-slate-300">m</span>
              </div>
            </div>

            <div className="hidden sm:block h-7 w-px bg-slate-700/70 self-center" aria-hidden="true" />

            <div className="hidden sm:block">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <span>Action</span>
                <span className="flex items-center gap-0.5" title="Air Web-Dash Charges (Space in Air)">
                  {[0, 1].map((idx) => (
                    <span
                      key={idx}
                      className={`w-2 h-1.5 rounded-xs border ${
                        idx < telemetry.airDashCharges
                          ? 'bg-cyan-400 border-cyan-200/80'
                          : 'bg-slate-800 border-slate-600/60'
                      }`}
                    />
                  ))}
                </span>
              </div>
              <div className="font-display font-semibold text-sm text-slate-100 whitespace-nowrap">
                {STATE_LABELS[telemetry.animState]}
              </div>
            </div>

            <div className="hidden md:block h-7 w-px bg-slate-700/70 self-center" aria-hidden="true" />

            <div className="hidden md:block">
              <div className="text-[11px] font-semibold tracking-wider text-sky-300 uppercase">
                Lv.{rank.level} · Cores
              </div>
              <div className="font-display font-bold text-sm text-white tabular-nums">
                {career.collectedTokenIds.length}/{totalDataCores}
              </div>
            </div>
          </div>

          {/* Stacked dynamic Combo & Airtime badge */}
          {showCombo && (
            <div className="self-start inline-flex items-baseline gap-2.5 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-lg bg-slate-950/82 border border-amber-400/45 shadow-lg">
              <span className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                {telemetry.lastActionLabel || 'Airtime'}
              </span>
              {telemetry.comboCount > 0 && (
                <span className="font-display font-bold text-base sm:text-lg text-amber-400 tabular-nums leading-none">
                  x{telemetry.comboCount}
                </span>
              )}
              {telemetry.airtimeSec >= 0.4 && (
                <span className="text-xs font-medium text-slate-200 tabular-nums">
                  {telemetry.airtimeSec.toFixed(1)}s
                </span>
              )}
            </div>
          )}

          {/* Story Campaign Live Radio Comms */}
          {telemetry.storyComms && (
            <div
              className="self-start max-w-xs sm:max-w-sm rounded-lg bg-slate-950/88 border border-sky-400/45 px-3.5 py-2.5 shadow-xl"
              data-testid="story-comms-hud"
            >
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                <span>{telemetry.storyComms.callsign}</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">{telemetry.storyComms.speaker}</span>
              </div>
              <p className="mt-1 text-xs sm:text-sm font-medium text-slate-100 leading-snug">
                {telemetry.storyComms.text}
              </p>
            </div>
          )}
        </div>

        {/* Top-right compact utility actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto ml-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Open city challenges and suit armory"
            title="Challenges & Suits (C)"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenChallenges();
            }}
            className="h-8 sm:h-10 px-2 sm:px-3 flex items-center gap-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 border border-red-400/50 text-white text-[11px] sm:text-xs font-display font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Missions</span>
            <span className="hidden sm:inline opacity-75">[C]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`Active suit: ${currentSuit.name}`}
            title="Cycle Unlocked Suit (V)"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleSuit();
            }}
            className="hidden sm:flex h-10 px-3 items-center gap-2 rounded-lg bg-slate-950/78 hover:bg-slate-900 border border-slate-700/60 text-slate-100 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
          >
            <span
              className="w-2.5 h-2.5 rounded-sm border border-white/30"
              style={{ backgroundColor: currentSuit.primaryHex }}
              aria-hidden="true"
            />
            <span>Suit [V]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`Lighting mode: ${LIGHTING_LABELS[telemetry.lightingMode]}`}
            title="Switch Day / Sunset / Night (L)"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleLighting();
            }}
            className="h-8 sm:h-10 px-2 sm:px-3 flex items-center gap-1.5 sm:gap-2 rounded-lg bg-slate-950/78 hover:bg-slate-900 border border-slate-700/60 text-slate-100 text-[11px] sm:text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" fill="none" stroke="currentColor" strokeWidth="2">
              {telemetry.lightingMode === 'night' ? (
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
                </>
              )}
            </svg>
            <span className="hidden xs:inline sm:inline">{LIGHTING_LABELS[telemetry.lightingMode]}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={telemetry.muted ? 'Unmute audio' : 'Mute audio'}
            title="Toggle Sound (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-slate-950/78 hover:bg-slate-900 border border-slate-700/60 text-slate-100 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
              {telemetry.muted ? (
                <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
              ) : (
                <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" strokeLinecap="round" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Toggle controls guide"
            aria-expanded={controlsOpen}
            title="Controls Guide (H)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleControls();
            }}
            className={`w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              controlsOpen
                ? 'bg-red-600 border-red-400 text-white'
                : 'bg-slate-950/78 hover:bg-slate-900 border-slate-700/60 text-slate-100'
            }`}
          >
            ?
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Reset position"
            title="Reset position (R)"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-slate-950/78 hover:bg-slate-900 border border-slate-700/60 text-slate-100 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            title="Pause (Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-slate-950/78 hover:bg-slate-900 border border-slate-700/60 text-slate-100 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Spider-Sense Dodge Warning Indicator */}
      {telemetry.spiderSenseActive && (
        <div
          className="fixed top-28 sm:top-20 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-md bg-red-600/90 border border-amber-300/80 text-white text-xs font-display font-bold tracking-wider uppercase shadow-lg"
          aria-live="polite"
        >
          <span>Spider-Sense · Dodge [Shift]</span>
        </div>
      )}

      {/* Active Challenge Objective & Directional Compass (safely below top bar on mobile) */}
      {challenge.active && (
        <div
          className="absolute top-28 sm:top-20 lg:top-5 left-1/2 -translate-x-1/2 flex items-center gap-3 sm:gap-4 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-slate-950/84 border border-sky-400/50 shadow-[0_4px_18px_rgba(0,0,0,0.45)]"
          data-testid="challenge-hud"
        >
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300 whitespace-nowrap">
              {challenge.title}
            </div>
            <div className="flex items-baseline gap-3">
              <span className="font-display font-bold text-base sm:text-lg text-white tabular-nums">
                {challenge.completedCount}/{challenge.targetCount}
              </span>
              <span className="text-xs font-semibold text-slate-300 tabular-nums">
                {challenge.elapsedSec.toFixed(1)}s
              </span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-700/70" aria-hidden="true" />

          <div className="flex items-center gap-2">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 text-amber-300 transition-transform duration-75"
              style={{ transform: `rotate(${challenge.objectiveBearingDeg}deg)` }}
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2L18 19L12 15.5L6 19L12 2Z" />
            </svg>
            <span className="font-display font-bold text-sm text-amber-200 tabular-nums">
              {Math.round(challenge.objectiveDistanceM)}m
            </span>
          </div>
        </div>
      )}

      {/* Custom Waypoint Sky-Beacon Directional Compass */}
      {waypoint.active && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-3 py-1 rounded-md bg-slate-950/84 border border-cyan-400/55 shadow-lg ${
            challenge.active ? 'top-44 sm:top-32 lg:top-20' : 'top-28 sm:top-6'
          }`}
          data-testid="waypoint-compass-hud"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 text-cyan-300 transition-transform duration-75"
            style={{ transform: `rotate(${waypoint.bearingDeg}deg)` }}
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 2L18 19L12 15.5L6 19L12 2Z" />
          </svg>
          <span className="text-xs font-semibold text-cyan-100 whitespace-nowrap max-w-44 truncate">
            {waypoint.label}
          </span>
          <span className="font-display font-bold text-xs text-cyan-300 tabular-nums">
            {waypoint.distanceM}m
          </span>
        </div>
      )}

      {/* Transient Event Toast Banner */}
      {telemetry.eventBanner && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-md bg-slate-950/88 border border-amber-400/55 text-xs sm:text-sm font-display font-bold tracking-wide text-amber-200 shadow-lg whitespace-nowrap ${
            challenge.active && waypoint.active
              ? 'top-52 sm:top-40 lg:top-29'
              : challenge.active || waypoint.active
                ? 'top-44 sm:top-32 lg:top-20'
                : 'top-28 sm:top-6'
          }`}
        >
          {telemetry.eventBanner}
        </div>
      )}

      {/* Toggleable Controls Guide Panel */}
      {controlsOpen && (
        <div
          className="absolute top-24 sm:top-20 right-3 sm:right-6 w-80 sm:w-88 rounded-xl bg-slate-950/92 border border-slate-700/75 p-4 shadow-2xl pointer-events-auto"
          role="region"
          aria-label="Controls guide"
        >
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="font-display font-bold text-sm text-white tracking-wide">
              Traversal &amp; Combat Controls
            </h3>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleControls();
              }}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close (H)
            </button>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
            <dt className="font-semibold text-slate-200">WASD</dt>
            <dd className="text-slate-400">Move / Steer Web-Swing / Wall-Run</dd>
            <dt className="font-semibold text-slate-200">Arrow Keys / Mouse</dt>
            <dd className="text-slate-400">Rotate &amp; Tilt Camera</dd>
            <dt className="font-semibold text-slate-200">E / Left-Click</dt>
            <dd className="text-slate-400">Hold to Web-Swing (or Punch close)</dd>
            <dt className="font-semibold text-slate-200">Space (Air)</dt>
            <dd className="text-slate-400">Jump / Air Web-Dash (2 Charges)</dd>
            <dt className="font-semibold text-slate-200">F / Right-Click</dt>
            <dd className="text-slate-400">Web-Strike Enemy / Web-Zip Ledge</dd>
            <dt className="font-semibold text-slate-200">J / Z</dt>
            <dd className="text-slate-400">4-Hit Combo / Airborne Spin-Kick</dd>
            <dt className="font-semibold text-slate-200">K / Shift+K</dt>
            <dd className="text-slate-400">Web-Snare Bolt / 3-Way Scatter Web</dd>
            <dt className="font-semibold text-slate-200">G / T / Tab</dt>
            <dd className="text-slate-400">Ground-Slam / Cyclone / City Map</dd>
          </dl>
        </div>
      )}

      {/* World-projected Web / Enemy / Drone Target Reticle */}
      {reticle.visible && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `${reticle.xPct}%`, top: `${reticle.yPct}%` }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 36" className="w-8 h-8 drop-shadow-[0_1px_4px_rgba(15,23,42,0.85)]">
            {reticle.isEnemy || reticle.isDrone ? (
              <>
                <polygon
                  points="18,4 32,18 18,32 4,18"
                  fill="none"
                  stroke={reticle.isEnemy ? '#ef4444' : '#f97316'}
                  strokeWidth="2.4"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="3"
                  fill={reticle.isEnemy ? '#ef4444' : '#f97316'}
                />
              </>
            ) : reticle.isLedge ? (
              <>
                <rect
                  x="9"
                  y="9"
                  width="18"
                  height="18"
                  rx="2"
                  transform="rotate(45 18 18)"
                  fill="none"
                  stroke={reticle.locked ? '#38bdf8' : '#f8fafc'}
                  strokeWidth="2.2"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="2.8"
                  fill={reticle.locked ? '#38bdf8' : '#f8fafc'}
                />
              </>
            ) : (
              <>
                <circle
                  cx="18"
                  cy="18"
                  r="11"
                  fill="none"
                  stroke={reticle.locked ? '#ef4444' : '#f8fafc'}
                  strokeWidth="2.2"
                  strokeDasharray={reticle.locked ? 'none' : '5 3'}
                />
                <circle
                  cx="18"
                  cy="18"
                  r="2.8"
                  fill={reticle.locked ? '#ef4444' : '#f8fafc'}
                />
              </>
            )}
          </svg>
        </div>
      )}

      {/* Subtle center aim dot */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4 opacity-55">
          <circle cx="12" cy="12" r="2" fill="#f8fafc" stroke="#0f172a" strokeWidth="1" />
        </svg>
      </div>

      {/* Flat bottom-left control reminder (bounded clear of bottom-right minimap) */}
      <div className="absolute bottom-4 left-5 sm:bottom-5 sm:left-6 max-w-[calc(100vw-11rem)] sm:max-w-[calc(100vw-13.5rem)] px-2.5 py-1 rounded-md bg-slate-950/75 border border-slate-800/70 text-[11px] sm:text-xs font-medium text-slate-100 truncate">
        WASD Move/Steer · Space Jump/Air-Dash · E Swing · F Zip · J Strike/Air-Kick · Shift+K Scatter · Tab Map
      </div>

      <HudMinimap telemetry={telemetry} footprints={footprints} onOpenMap={onOpenMap} />
    </div>
  );
}
