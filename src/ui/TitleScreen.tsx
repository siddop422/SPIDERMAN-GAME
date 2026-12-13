import { getHeroRank, type CareerProfile } from '../game/Progression';
import { getStoryCampaignProgress } from '../game/StoryCampaign';

interface TitleScreenProps {
  career: CareerProfile;
  totalDataCores: number;
  onStart: () => void;
  onStartStory: () => void;
  onOpenChallenges: () => void;
}

export function TitleScreen({
  career,
  totalDataCores,
  onStart,
  onStartStory,
  onOpenChallenges,
}: TitleScreenProps) {
  const rank = getHeroRank(career.xp);
  const story = getStoryCampaignProgress(career.completedStoryChapterIds);

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-6 sm:p-10"
      aria-label="Title screen"
    >
      {/* Upper-left calm negative-space composition over sunlit sky */}
      <div className="max-w-xl pt-2 sm:pt-6">
        <svg
          viewBox="0 0 420 118"
          className="w-72 sm:w-96 h-auto drop-shadow-[0_4px_16px_rgba(15,23,42,0.55)]"
          role="img"
          aria-label="Apex Swing"
        >
          {/* Geometric web-line emblem */}
          <g stroke="#f8fafc" strokeWidth="2.5" fill="none" strokeLinecap="round">
            <path d="M18 86 L46 22 L74 86" stroke="#dc2626" strokeWidth="4" />
            <path d="M26 66 Q46 54 66 66" stroke="#f8fafc" strokeWidth="2" />
            <path d="M46 22 L46 92" stroke="#f8fafc" strokeWidth="1.8" opacity="0.85" />
            <circle cx="46" cy="22" r="4" fill="#dc2626" stroke="#f8fafc" strokeWidth="2" />
          </g>

          {/* Display Title Lockup */}
          <text
            x="92"
            y="60"
            fill="#f8fafc"
            stroke="#0f172a"
            strokeWidth="5"
            paintOrder="stroke fill"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="2"
          >
            APEX SWING
          </text>
          <text
            x="94"
            y="88"
            fill="#e2e8f0"
            stroke="#0f172a"
            strokeWidth="3"
            paintOrder="stroke fill"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="14"
            letterSpacing="3"
          >
            SKYLINE TRAVERSAL ENGINE
          </text>
        </svg>

        <div className="mt-3 inline-block px-2.5 py-1 rounded-md bg-slate-950/70 border border-slate-800/60 text-xs sm:text-sm font-semibold text-slate-100">
          Story {story.completedCount}/{story.totalCount} · Lv.{rank.level} {rank.title} ·{' '}
          {career.xp} XP · {career.collectedTokenIds.length}/{totalDataCores} Data Cores
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-display font-bold text-lg tracking-wide shadow-[0_6px_20px_rgba(15,23,42,0.45)] border border-red-400/40 transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Enter City</span>
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            data-testid="title-story-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartStory();
            }}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white font-display font-bold text-base tracking-wide shadow-[0_6px_20px_rgba(15,23,42,0.4)] border border-sky-300/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>
              {story.completedCount > 0 && story.nextChapter
                ? `Continue Story (Ch. ${story.nextChapter.chapterNumber})`
                : story.isComplete
                  ? 'Replay Story'
                  : 'Play Story Campaign'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenChallenges();
            }}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-100 font-display font-semibold text-base tracking-wide shadow-[0_6px_20px_rgba(15,23,42,0.4)] border border-slate-700/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Missions &amp; Suits</span>
          </button>
        </div>
      </div>

      {/* Flat borderless control hint in bottom safe margin */}
      <div className="self-start px-3 py-1 rounded-md bg-slate-950/72 border border-slate-800/60 text-xs sm:text-sm font-medium text-slate-100 tracking-wide">
        WASD Move · Space Jump · E / Click Swing · F / Right-Click Web-Strike &amp; Zip · J Strike · K Web-Bolt · G Air Slam · Esc Settings
      </div>
    </div>
  );
}
