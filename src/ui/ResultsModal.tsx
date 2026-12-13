import type { ChallengeCompletionSummary } from '../engine/Engine';
import type { MedalTier } from '../game/Progression';

interface ResultsModalProps {
  summary: ChallengeCompletionSummary;
  onPlayAgain: () => void;
  onNextStoryChapter: (chapterId: string) => void;
  onContinueFreeRoam: () => void;
  onOpenChallenges: () => void;
}

const MEDAL_BADGE: Record<MedalTier, { label: string; classes: string }> = {
  gold: {
    label: 'Gold Medal',
    classes: 'bg-amber-500/20 text-amber-300 border-amber-400/60',
  },
  silver: {
    label: 'Silver Medal',
    classes: 'bg-slate-300/15 text-slate-100 border-slate-300/50',
  },
  bronze: {
    label: 'Bronze Medal',
    classes: 'bg-orange-500/20 text-orange-300 border-orange-400/50',
  },
  none: {
    label: 'Course Cleared',
    classes: 'bg-slate-800 text-slate-300 border-slate-700',
  },
};

export function ResultsModal({
  summary,
  onPlayAgain,
  onNextStoryChapter,
  onContinueFreeRoam,
  onOpenChallenges,
}: ResultsModalProps) {
  const medal = summary.defeated
    ? {
        label: 'Overwhelmed',
        classes: 'bg-red-500/20 text-red-300 border-red-400/60',
      }
    : summary.storyCompletedAll && !summary.nextStoryChapterId
      ? {
          label: 'Apex Protocol Complete',
          classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60',
        }
      : MEDAL_BADGE[summary.medal];

  return (
    <div
      className="fixed inset-0 z-25 flex items-center justify-center bg-slate-950/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="results-title"
      data-testid="results-modal"
    >
      <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-700/80 p-6 shadow-2xl text-center">
        <span
          className={`inline-block px-3 py-1 rounded-md border text-xs font-bold uppercase tracking-wider ${medal.classes}`}
        >
          {medal.label}
        </span>

        <h2
          id="results-title"
          className="mt-3 font-display font-bold text-2xl sm:text-3xl text-white tracking-wide"
        >
          {summary.courseTitle}
        </h2>

        {!summary.defeated ? (
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-slate-950/70 border border-slate-800 p-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Clear Time
              </div>
              <div className="mt-0.5 font-display font-bold text-2xl text-white tabular-nums">
                {summary.clearSec.toFixed(2)}s
              </div>
              {summary.isNewBest && (
                <div className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">
                  New Personal Best
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Career Reward
              </div>
              <div className="mt-0.5 font-display font-bold text-2xl text-amber-300 tabular-nums">
                +{summary.xpEarned} XP
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-300">
            Watch for red Spider-Sense alerts and press Shift to dodge incoming slams and blaster fire.
          </p>
        )}

        {!summary.defeated && summary.clearComms && (
          <div className="mt-4 rounded-lg bg-slate-950/75 border border-sky-400/35 px-4 py-3 text-left">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              {summary.clearComms.callsign} · {summary.clearComms.speaker}
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-200 leading-snug">
              {summary.clearComms.text}
            </p>
          </div>
        )}

        {summary.newlyUnlockedSuits.length > 0 && (
          <div className="mt-4 rounded-lg bg-sky-950/50 border border-sky-500/40 px-4 py-3 text-left">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
              New Suit Unlocked
            </div>
            <div className="mt-1 text-sm font-semibold text-white">
              {summary.newlyUnlockedSuits.map((s) => s.name).join(', ')}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {!summary.defeated && summary.nextStoryChapterId && (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onNextStoryChapter(summary.nextStoryChapterId!);
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap"
            >
              Next: {summary.nextStoryChapterTitle}
            </button>
          )}

          <button
            type="button"
            data-start={summary.defeated || !summary.nextStoryChapterId ? 'true' : undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayAgain();
            }}
            className={`w-full py-2.5 px-4 rounded-lg font-display font-bold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              !summary.defeated && summary.nextStoryChapterId
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-sm'
                : 'bg-red-600 hover:bg-red-500 text-white'
            }`}
          >
            {summary.defeated
              ? 'Try Again'
              : summary.isStoryChapter
                ? 'Replay Chapter'
                : 'Run Course Again'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenChallenges();
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Story, Missions &amp; Suits
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onContinueFreeRoam();
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-slate-800/80 text-slate-300 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Continue Free Roam
          </button>
        </div>
      </div>
    </div>
  );
}
