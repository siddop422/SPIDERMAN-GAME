import { useState } from 'react';
import {
  CHALLENGE_COURSES,
  getHeroRank,
  isSuitUnlocked,
  SUIT_CATALOG,
  type CareerProfile,
  type MedalTier,
  type SuitId,
} from '../game/Progression';
import { getStoryCampaignProgress, STORY_CHAPTERS } from '../game/StoryCampaign';

interface ChallengeHubModalProps {
  career: CareerProfile;
  activeCourseId: string | null;
  totalDataCores: number;
  onStartChallenge: (courseId: string) => void;
  onReturnFreeRoam: () => void;
  onSelectSuit: (suitId: SuitId) => void;
  onClose: () => void;
}

const MEDAL_STYLES: Record<MedalTier, string> = {
  gold: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
  silver: 'bg-slate-300/15 text-slate-200 border-slate-300/40',
  bronze: 'bg-orange-500/20 text-orange-300 border-orange-400/45',
  none: 'bg-slate-800/80 text-slate-400 border-slate-700',
};

const MEDAL_LABELS: Record<MedalTier, string> = {
  gold: 'Gold',
  silver: 'Silver',
  bronze: 'Bronze',
  none: 'Unclaimed',
};

export function ChallengeHubModal({
  career,
  activeCourseId,
  totalDataCores,
  onStartChallenge,
  onReturnFreeRoam,
  onSelectSuit,
  onClose,
}: ChallengeHubModalProps) {
  const [missionTab, setMissionTab] = useState<'story' | 'arcade'>('story');
  const rank = getHeroRank(career.xp);
  const rankSpan = Math.max(1, rank.nextLevelXp - rank.prevLevelXp);
  const rankProgressPct = Math.min(
    100,
    Math.max(4, Math.round(((career.xp - rank.prevLevelXp) / rankProgressDenom(rankSpan)) * 100)),
  );
  const storyProgress = getStoryCampaignProgress(career.completedStoryChapterIds);
  const completedStorySet = new Set(career.completedStoryChapterIds);

  return (
    <div
      className="fixed inset-0 z-25 flex items-center justify-center bg-slate-950/78 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hub-title"
      data-testid="challenge-hub-modal"
    >
      <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-xl bg-slate-900 border border-slate-700/80 p-5 sm:p-6 shadow-2xl">
        {/* Header & Hero Career Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-widest text-red-400">
              Level {rank.level} · {rank.title} · Story {storyProgress.completedCount}/
              {storyProgress.totalCount}
            </div>
            <h2
              id="hub-title"
              className="mt-0.5 font-display font-bold text-2xl sm:text-3xl text-white tracking-wide"
            >
              Story Campaign, Missions &amp; Suit Armory
            </h2>
            <div className="mt-2 flex items-center gap-3">
              <div className="w-40 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-red-500 transition-all"
                  style={{ width: `${rankProgressPct}%` }}
                />
              </div>
              <span className="text-xs font-medium text-slate-300 tabular-nums">
                {career.xp} / {rank.nextLevelXp} XP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:grid grid-cols-3 gap-4 rounded-lg bg-slate-950/70 border border-slate-800 px-4 py-2 text-center">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Data Cores
                </div>
                <div className="font-display font-bold text-base text-sky-300 tabular-nums">
                  {career.collectedTokenIds.length}/{totalDataCores}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Drones KO
                </div>
                <div className="font-display font-bold text-base text-amber-300 tabular-nums">
                  {career.dronesDestroyed}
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

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
              className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Back (C)
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5">
          {/* Left: Story Campaign & Arcade Trials */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="inline-flex rounded-lg bg-slate-950/80 border border-slate-800 p-1">
                <button
                  type="button"
                  data-testid="tab-story-campaign"
                  onClick={() => setMissionTab('story')}
                  className={`px-3 py-1.5 rounded-md text-xs font-display font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    missionTab === 'story'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Story Campaign ({storyProgress.completedCount}/{storyProgress.totalCount})
                </button>
                <button
                  type="button"
                  data-testid="tab-arcade-trials"
                  onClick={() => setMissionTab('arcade')}
                  className={`px-3 py-1.5 rounded-md text-xs font-display font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    missionTab === 'arcade'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Arcade Trials
                </button>
              </div>

              {activeCourseId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnFreeRoam();
                  }}
                  className="text-xs font-semibold text-sky-300 hover:text-sky-200 underline cursor-pointer whitespace-nowrap"
                >
                  Exit to Free Roam
                </button>
              )}
            </div>

            {missionTab === 'story' ? (
              <div className="flex flex-col gap-3">
                <div className="rounded-lg border border-sky-500/35 bg-slate-950/75 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                      {storyProgress.isComplete
                        ? 'Apex Protocol Complete · All 5 Chapters Cleared'
                        : `Apex Protocol · ${storyProgress.completedCount} of ${storyProgress.totalCount} Chapters Cleared`}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {storyProgress.nextChapter
                        ? `Up Next: ${storyProgress.nextChapter.title}`
                        : 'Replay any story chapter for Gold speed medals and extra XP.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="launch-next-story"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onStartChallenge(
                        (storyProgress.nextChapter ?? STORY_CHAPTERS[0]).id,
                      );
                    }}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {storyProgress.nextChapter ? 'Continue Story' : 'Replay Ch. 1'}
                  </button>
                </div>

                {STORY_CHAPTERS.map((chapter) => {
                  const done = completedStorySet.has(chapter.id);
                  const medal = career.challengeMedals[chapter.id] ?? 'none';
                  const best = career.challengeBestTimes[chapter.id];
                  const isActive = activeCourseId === chapter.id;

                  return (
                    <div
                      key={chapter.id}
                      className={`rounded-lg border p-3.5 transition-colors ${
                        isActive
                          ? 'bg-slate-800/90 border-red-500/70'
                          : 'bg-slate-950/65 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                            {chapter.actTitle}
                            {done ? ' · Completed' : ''}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="font-display font-bold text-base text-white">
                              {chapter.title}
                            </span>
                            {medal !== 'none' && (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${MEDAL_STYLES[medal]}`}
                              >
                                {MEDAL_LABELS[medal]}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                            {chapter.briefing}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400 tabular-nums">
                            <span>Gold: &le;{chapter.goldSec}s</span>
                            <span>Reward: +{chapter.xpReward} XP</span>
                            {best !== undefined && (
                              <span className="text-emerald-300 font-semibold">
                                Best: {best.toFixed(1)}s
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`launch-${chapter.id}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onStartChallenge(chapter.id);
                          }}
                          className="shrink-0 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isActive ? 'Restart' : done ? 'Replay' : 'Play'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {CHALLENGE_COURSES.map((course) => {
                  const medal = career.challengeMedals[course.id] ?? 'none';
                  const best = career.challengeBestTimes[course.id];
                  const isActive = activeCourseId === course.id;

                  return (
                    <div
                      key={course.id}
                      className={`rounded-lg border p-4 transition-colors ${
                        isActive
                          ? 'bg-slate-800/90 border-red-500/70'
                          : 'bg-slate-950/65 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-base text-white">
                              {course.title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${MEDAL_STYLES[medal]}`}
                            >
                              {MEDAL_LABELS[medal]}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{course.subtitle}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-300 tabular-nums">
                            <span>Gold: &le;{course.goldSec}s</span>
                            <span>Reward: +{course.xpReward} XP</span>
                            {best !== undefined && (
                              <span className="text-emerald-300 font-semibold">
                                Best: {best.toFixed(1)}s
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onStartChallenge(course.id);
                          }}
                          className="shrink-0 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isActive ? 'Restart' : 'Launch'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display font-bold text-sm text-slate-100">
                      Open City Free-Roam Patrol
                    </div>
                    <p className="text-xs text-slate-400">
                      Hunt glowing cyan Data Cores across rooftops and strike patrolling drones.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onReturnFreeRoam();
                    }}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Free Roam
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Detailed Suit Armory (All 6 Suits Immediately Unlocked) */}
          <div>
            <h3 className="font-display font-bold text-base uppercase tracking-wider text-slate-200 mb-3">
              Suit Armory (All 6 Unlocked · Key V)
            </h3>
            <div className="flex flex-col gap-2.5">
              {SUIT_CATALOG.map((suit) => {
                const unlocked = isSuitUnlocked(suit, career);
                const equipped = career.selectedSuit === suit.id;

                return (
                  <div
                    key={suit.id}
                    className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                      equipped
                        ? 'bg-slate-800/90 border-sky-400/75'
                        : unlocked
                          ? 'bg-slate-950/65 border-slate-800'
                          : 'bg-slate-950/40 border-slate-800/60 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg border border-white/20 shrink-0 flex items-center justify-center"
                        style={{
                          background: `linear-gradient(135deg, ${suit.primaryHex} 55%, ${suit.secondaryHex} 55%)`,
                        }}
                        aria-hidden="true"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: suit.eyeHex }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-white truncate">
                          {suit.name}
                        </div>
                        <div className="text-[11px] font-medium text-sky-300/90 truncate">
                          {suit.gearLabel}
                        </div>
                        <div className="text-xs text-slate-400 truncate">{suit.tagline}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectSuit(suit.id);
                      }}
                      className={`shrink-0 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        equipped
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40 cursor-default'
                          : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 cursor-pointer'
                      }`}
                    >
                      {equipped ? 'Equipped' : 'Equip'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function rankProgressDenom(val: number): number {
  return val > 0 ? val : 1;
}
