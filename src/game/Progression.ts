export type SuitId =
  | 'classic'
  | 'stealth'
  | 'vanguard'
  | 'symbiote'
  | 'future2099'
  | 'scarlet';

export interface SuitDefinition {
  id: SuitId;
  name: string;
  tagline: string;
  gearLabel: string;
  unlockRequirementLabel: string;
  unlockXp: number;
  unlockTokens: number;
  unlockDrones: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  eyeHex: string;
  webHex: string;
  withWebbing: boolean;
}

export const SUIT_CATALOG: SuitDefinition[] = [
  {
    id: 'classic',
    name: 'Apex Classic',
    tagline: 'Balanced crimson weave & cobalt flex-armor',
    gearLabel: 'Twin Chrome Shooters · Classic Webbing',
    unlockRequirementLabel: 'Available Now',
    unlockXp: 0,
    unlockTokens: 0,
    unlockDrones: 0,
    primaryHex: '#dc2626',
    secondaryHex: '#1d4ed8',
    accentHex: '#0f172a',
    eyeHex: '#f8fafc',
    webHex: '#f8fafc',
    withWebbing: true,
  },
  {
    id: 'vanguard',
    name: 'Solar Vanguard',
    tagline: 'Iron-Spider scarlet armor with 4 articulated gold waldoes',
    gearLabel: '4 Articulated Gold Spider-Legs · Arc Pack',
    unlockRequirementLabel: 'Available Now',
    unlockXp: 0,
    unlockTokens: 0,
    unlockDrones: 0,
    primaryHex: '#b91c1c',
    secondaryHex: '#f59e0b',
    accentHex: '#fbbf24',
    eyeHex: '#fef08a',
    webHex: '#fef3c7',
    withWebbing: true,
  },
  {
    id: 'future2099',
    name: 'Future 2099',
    tagline: 'Midnight nanoweave with serrated forearm talon blades',
    gearLabel: 'Forearm Talon Fins · Neon Red Visor',
    unlockRequirementLabel: 'Available Now',
    unlockXp: 0,
    unlockTokens: 0,
    unlockDrones: 0,
    primaryHex: '#1e293b',
    secondaryHex: '#0f172a',
    accentHex: '#ef4444',
    eyeHex: '#f87171',
    webHex: '#fca5a5',
    withWebbing: false,
  },
  {
    id: 'scarlet',
    name: 'Scarlet Vigilante',
    tagline: 'Sleeveless crimson tactical vest, hood cowl & ankle pouches',
    gearLabel: 'Tactical Collar Hood · Utility Pouches',
    unlockRequirementLabel: 'Available Now',
    unlockXp: 0,
    unlockTokens: 0,
    unlockDrones: 0,
    primaryHex: '#e11d48',
    secondaryHex: '#0284c7',
    accentHex: '#1e293b',
    eyeHex: '#f8fafc',
    webHex: '#e0f2fe',
    withWebbing: false,
  },
  {
    id: 'stealth',
    name: 'Midnight Stealth',
    tagline: 'Matte tactical obsidian with glowing emerald optics & pods',
    gearLabel: 'Emerald Optic Bridge · Disruptor Gauntlets',
    unlockRequirementLabel: 'Available Now',
    unlockXp: 0,
    unlockTokens: 0,
    unlockDrones: 0,
    primaryHex: '#18181b',
    secondaryHex: '#09090b',
    accentHex: '#10b981',
    eyeHex: '#34d399',
    webHex: '#a7f3d0',
    withWebbing: false,
  },
  {
    id: 'symbiote',
    name: 'Eclipse Symbiote',
    tagline: 'Glossy bio-organic carbon suit with jagged white symbiote crest',
    gearLabel: 'Bio-Organic Tendrils · Stark White Crest',
    unlockRequirementLabel: 'Available Now',
    unlockXp: 0,
    unlockTokens: 0,
    unlockDrones: 0,
    primaryHex: '#09090b',
    secondaryHex: '#18181b',
    accentHex: '#f8fafc',
    eyeHex: '#ffffff',
    webHex: '#ffffff',
    withWebbing: false,
  },
];

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';

export interface ChallengeCourse {
  id: string;
  kind: 'rings' | 'drones' | 'combat';
  title: string;
  subtitle: string;
  goldSec: number;
  silverSec: number;
  bronzeSec: number;
  xpReward: number;
}

export const CHALLENGE_COURSES: ChallengeCourse[] = [
  {
    id: 'canyon-sprint',
    kind: 'rings',
    title: 'Midtown Canyon Rush',
    subtitle: 'Thread 8 aerial rings through the central skyscraper avenue',
    goldSec: 22,
    silverSec: 32,
    bronzeSec: 46,
    xpReward: 220,
  },
  {
    id: 'skyline-loop',
    kind: 'rings',
    title: 'Rooftop Apex Circuit',
    subtitle: 'Chain high-altitude swings & web-zips across 10 tower gates',
    goldSec: 30,
    silverSec: 42,
    bronzeSec: 58,
    xpReward: 320,
  },
  {
    id: 'drone-sweep',
    kind: 'drones',
    title: 'Skyline Drone Patrol',
    subtitle: 'Intercept and dismantle 6 rogue patrol drones over downtown',
    goldSec: 28,
    silverSec: 42,
    bronzeSec: 60,
    xpReward: 280,
  },
  {
    id: 'crime-wave',
    kind: 'combat',
    title: 'Downtown Crime Wave',
    subtitle: 'Neutralize 8 cyber-enforcers across Central Plaza & Midtown Avenue',
    goldSec: 40,
    silverSec: 60,
    bronzeSec: 85,
    xpReward: 340,
  },
];

export interface CareerProfile {
  xp: number;
  selectedSuit: SuitId;
  collectedTokenIds: string[];
  dronesDestroyed: number;
  bestSpeedKmh: number;
  bestCombo: number;
  bestAirtimeSec: number;
  challengeBestTimes: Record<string, number>;
  challengeMedals: Record<string, MedalTier>;
  completedStoryChapterIds: string[];
}

const STORAGE_KEY = 'apex_swing_career_v1';

export function createDefaultCareer(): CareerProfile {
  return {
    xp: 0,
    selectedSuit: 'classic',
    collectedTokenIds: [],
    dronesDestroyed: 0,
    bestSpeedKmh: 0,
    bestCombo: 0,
    bestAirtimeSec: 0,
    challengeBestTimes: {},
    challengeMedals: {},
    completedStoryChapterIds: [],
  };
}

export function loadCareerProfile(): CareerProfile {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultCareer();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultCareer();
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    return {
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? parsed.xp : 0,
      selectedSuit:
        parsed.selectedSuit && SUIT_CATALOG.some((s) => s.id === parsed.selectedSuit)
          ? parsed.selectedSuit
          : 'classic',
      collectedTokenIds: Array.isArray(parsed.collectedTokenIds)
        ? parsed.collectedTokenIds.filter((x): x is string => typeof x === 'string')
        : [],
      dronesDestroyed: typeof parsed.dronesDestroyed === 'number' ? parsed.dronesDestroyed : 0,
      bestSpeedKmh: typeof parsed.bestSpeedKmh === 'number' ? parsed.bestSpeedKmh : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
      bestAirtimeSec: typeof parsed.bestAirtimeSec === 'number' ? parsed.bestAirtimeSec : 0,
      challengeBestTimes:
        parsed.challengeBestTimes && typeof parsed.challengeBestTimes === 'object'
          ? parsed.challengeBestTimes
          : {},
      challengeMedals:
        parsed.challengeMedals && typeof parsed.challengeMedals === 'object'
          ? parsed.challengeMedals
          : {},
      completedStoryChapterIds: Array.isArray(parsed.completedStoryChapterIds)
        ? parsed.completedStoryChapterIds.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return createDefaultCareer();
  }
}

export function saveCareerProfile(profile: CareerProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / private-browsing errors cleanly
  }
}

export function isSuitUnlocked(_suit: SuitDefinition, _profile: CareerProfile): boolean {
  // All detailed suits are accessible from the start in Settings, Armory, and [V] quick-switch
  return true;
}

export function getUnlockedSuitIds(profile: CareerProfile): SuitId[] {
  return SUIT_CATALOG.filter((s) => isSuitUnlocked(s, profile)).map((s) => s.id);
}

export function getHeroRank(xp: number): {
  title: string;
  level: number;
  nextLevelXp: number;
  prevLevelXp: number;
} {
  const tiers = [
    { level: 1, minXp: 0, title: 'Rookie Slinger' },
    { level: 2, minXp: 250, title: 'Avenue Runner' },
    { level: 3, minXp: 600, title: 'Skyline Acrobat' },
    { level: 4, minXp: 1100, title: 'Apex Sentinel' },
    { level: 5, minXp: 1800, title: 'City Legend' },
    { level: 6, minXp: 2800, title: 'Supreme Protector' },
  ];
  let current = tiers[0];
  let nextXp = tiers[1].minXp;
  for (let i = 0; i < tiers.length; i++) {
    if (xp >= tiers[i].minXp) {
      current = tiers[i];
      nextXp = i + 1 < tiers.length ? tiers[i + 1].minXp : tiers[i].minXp + 1200;
    }
  }
  return {
    title: current.title,
    level: current.level,
    nextLevelXp: nextXp,
    prevLevelXp: current.minXp,
  };
}

export function gradeChallengeMedal(course: ChallengeCourse, clearSec: number): MedalTier {
  if (clearSec <= course.goldSec) return 'gold';
  if (clearSec <= course.silverSec) return 'silver';
  if (clearSec <= course.bronzeSec) return 'bronze';
  return 'bronze';
}

export function medalRankScore(tier: MedalTier): number {
  if (tier === 'gold') return 3;
  if (tier === 'silver') return 2;
  if (tier === 'bronze') return 1;
  return 0;
}

export function recordChallengeCompletion(
  profile: CareerProfile,
  course: ChallengeCourse,
  clearSec: number,
  isStoryChapter = false,
): {
  updated: CareerProfile;
  medal: MedalTier;
  isNewBest: boolean;
  xpEarned: number;
  newlyUnlockedSuits: SuitDefinition[];
} {
  const beforeUnlocked = new Set(getUnlockedSuitIds(profile));
  const medal = gradeChallengeMedal(course, clearSec);
  const medalMultiplier = medal === 'gold' ? 1.5 : medal === 'silver' ? 1.2 : 1.0;
  const xpEarned = Math.round(course.xpReward * medalMultiplier);

  const prevBest = profile.challengeBestTimes[course.id];
  const isNewBest = prevBest === undefined || clearSec < prevBest;
  const prevMedal = profile.challengeMedals[course.id] ?? 'none';

  const nextStoryDone = isStoryChapter
    ? Array.from(new Set([...profile.completedStoryChapterIds, course.id]))
    : profile.completedStoryChapterIds;

  const updated: CareerProfile = {
    ...profile,
    xp: profile.xp + xpEarned,
    challengeBestTimes: {
      ...profile.challengeBestTimes,
      [course.id]: isNewBest ? Number(clearSec.toFixed(2)) : prevBest,
    },
    challengeMedals: {
      ...profile.challengeMedals,
      [course.id]:
        medalRankScore(medal) >= medalRankScore(prevMedal) ? medal : prevMedal,
    },
    completedStoryChapterIds: nextStoryDone,
  };

  const newlyUnlockedSuits = SUIT_CATALOG.filter(
    (s) => !beforeUnlocked.has(s.id) && isSuitUnlocked(s, updated),
  );

  return {
    updated,
    medal,
    isNewBest,
    xpEarned,
    newlyUnlockedSuits,
  };
}
