import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHALLENGE_COURSES,
  createDefaultCareer,
  getHeroRank,
  gradeChallengeMedal,
  isSuitUnlocked,
  recordChallengeCompletion,
  SUIT_CATALOG,
} from './Progression';
import {
  getNextStoryChapter,
  getStoryCampaignProgress,
  STORY_CHAPTERS,
} from './StoryCampaign';

test('all 6 suits are unlocked immediately and accessible from start', () => {
  const career = createDefaultCareer();
  assert.equal(SUIT_CATALOG.length, 6);
  for (const suit of SUIT_CATALOG) {
    assert.equal(isSuitUnlocked(suit, career), true);
  }
});

test('challenge completion grades medals accurately and updates best time and XP', () => {
  const course = CHALLENGE_COURSES[0]; // gold <= 22s, silver <= 32s
  let career = createDefaultCareer();

  const run1 = recordChallengeCompletion(career, course, 29.5);
  assert.equal(run1.medal, 'silver');
  assert.equal(run1.isNewBest, true);
  assert.ok(run1.xpEarned > 220);

  career = run1.updated;
  const run2 = recordChallengeCompletion(career, course, 19.4);
  assert.equal(run2.medal, 'gold');
  assert.equal(run2.isNewBest, true);
  assert.equal(run2.updated.challengeMedals[course.id], 'gold');
  assert.equal(run2.updated.challengeBestTimes[course.id], 19.4);
  assert.ok(getHeroRank(run2.updated.xp).level >= 2);
});

test('story campaign progression tracks chapters sequentially to finale completion', () => {
  let career = createDefaultCareer();
  const initialProgress = getStoryCampaignProgress(career.completedStoryChapterIds);
  assert.equal(initialProgress.completedCount, 0);
  assert.equal(initialProgress.totalCount, STORY_CHAPTERS.length);
  assert.equal(initialProgress.isComplete, false);
  assert.equal(initialProgress.nextChapter?.id, STORY_CHAPTERS[0].id);

  for (let i = 0; i < STORY_CHAPTERS.length; i++) {
    const ch = STORY_CHAPTERS[i];
    const res = recordChallengeCompletion(career, ch, ch.goldSec - 2, true);
    career = res.updated;
    assert.ok(career.completedStoryChapterIds.includes(ch.id));
    const next = getNextStoryChapter(ch.id);
    if (i < STORY_CHAPTERS.length - 1) {
      assert.equal(next?.id, STORY_CHAPTERS[i + 1].id);
    } else {
      assert.equal(next, null);
    }
  }

  const finalProgress = getStoryCampaignProgress(career.completedStoryChapterIds);
  assert.equal(finalProgress.completedCount, STORY_CHAPTERS.length);
  assert.equal(finalProgress.isComplete, true);
  assert.equal(finalProgress.nextChapter, null);
});

test('medal grading distinguishes gold, silver, and bronze thresholds', () => {
  const course = CHALLENGE_COURSES[1];
  assert.equal(gradeChallengeMedal(course, 25), 'gold');
  assert.equal(gradeChallengeMedal(course, 36), 'silver');
  assert.equal(gradeChallengeMedal(course, 55), 'bronze');
});
