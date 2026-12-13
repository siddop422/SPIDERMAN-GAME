import type { LightingMode } from '../engine/Environment';
import {
  getHeroRank,
  isSuitUnlocked,
  SUIT_CATALOG,
  type CareerProfile,
  type SuitId,
} from '../game/Progression';
import { getStoryCampaignProgress } from '../game/StoryCampaign';

interface PauseModalProps {
  bestCombo: number;
  career: CareerProfile;
  lightingMode: LightingMode;
  muted: boolean;
  onSetLighting: (mode: LightingMode) => void;
  onToggleMute: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenChallenges: () => void;
  onSelectSuit: (suitId: SuitId) => void;
  onReturnTitle: () => void;
}

const LIGHTING_OPTIONS: Array<{ id: LightingMode; label: string }> = [
  { id: 'day', label: 'Day' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
];

export function PauseModal({
  bestCombo,
  career,
  lightingMode,
  muted,
  onSetLighting,
  onToggleMute,
  onResume,
  onRestart,
  onOpenChallenges,
  onSelectSuit,
  onReturnTitle,
}: PauseModalProps) {
  const rank = getHeroRank(career.xp);
  const storyProgress = getStoryCampaignProgress(career.completedStoryChapterIds);

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      data-testid="pause-settings-modal"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-slate-900 border border-slate-700/80 p-5 sm:p-6 shadow-2xl">
        <div className="text-center">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-red-400">
            Lv.{rank.level} · {rank.title}
          </div>
          <h2
            id="pause-title"
            className="mt-0.5 font-display font-bold text-2xl text-white tracking-wide"
          >
            Settings &amp; Suit Wardrobe
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            E Swing · F Web-Strike/Zip · J Strike · K Web-Bolt · G Slam · Shift Dodge
          </p>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-950/65 border border-slate-800 p-3 text-center">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Story Campaign
            </div>
            <div className="font-display font-bold text-base text-emerald-300 tabular-nums">
              {storyProgress.completedCount}/{storyProgress.totalCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Best Chain
            </div>
            <div className="font-display font-bold text-base text-amber-300 tabular-nums">
              x{Math.max(bestCombo, career.bestCombo)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Peak Speed
            </div>
            <div className="font-display font-bold text-base text-white tabular-nums">
              {Math.round(career.bestSpeedKmh)} km/h
            </div>
          </div>
        </div>

        {/* City Lighting & Sound Settings */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-slate-950/65 border border-slate-800 p-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              City Lighting (Key L)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {LIGHTING_OPTIONS.map((opt) => {
                const active = lightingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetLighting(opt.id);
                    }}
                    className={`py-1.5 px-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Audio &amp; Effects (Key M)
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className={`w-full py-1.5 px-3 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                muted
                  ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              {muted ? 'Audio Muted · Click to Unmute' : 'Audio Enabled · Click to Mute'}
            </button>
          </div>
        </div>

        {/* All 6 Detailed Suits Accessible Directly in Settings */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Select Hero Suit (All Unlocked · Key V)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SUIT_CATALOG.map((suit) => {
              const unlocked = isSuitUnlocked(suit, career);
              const active = career.selectedSuit === suit.id;
              return (
                <button
                  key={suit.id}
                  type="button"
                  disabled={!unlocked}
                  data-testid={`settings-suit-${suit.id}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (unlocked) onSelectSuit(suit.id);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-slate-800 border-sky-400 text-white'
                      : unlocked
                        ? 'bg-slate-950/60 hover:bg-slate-800 border-slate-800 text-slate-200 cursor-pointer'
                        : 'bg-slate-950/30 border-slate-800/50 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-md border border-white/25 shrink-0 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${suit.primaryHex} 55%, ${suit.secondaryHex} 55%)`,
                    }}
                    aria-hidden="true"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: suit.eyeHex }}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold truncate">{suit.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{suit.gearLabel}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="sm:col-span-2 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap"
          >
            Resume
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenChallenges();
            }}
            className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Story &amp; Missions Hub
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Restart Mission / Position
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnTitle();
            }}
            className="sm:col-span-2 py-2 px-4 rounded-lg bg-transparent hover:bg-slate-800/80 text-slate-300 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
