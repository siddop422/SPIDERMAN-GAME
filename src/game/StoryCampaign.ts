import type { ChallengeCourse } from './Progression';

export interface StoryRadioLine {
  speaker: string;
  callsign: string;
  text: string;
}

export interface StoryChapter extends ChallengeCourse {
  chapterNumber: number;
  actTitle: string;
  briefing: string;
  recommendedSuitId?: string;
  introComms: StoryRadioLine;
  midpointComms: StoryRadioLine;
  clearComms: StoryRadioLine;
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'story-ch1-signal',
    chapterNumber: 1,
    actTitle: 'Act I · Blackout Grid',
    kind: 'rings',
    title: 'Ch. 1: Signal in the Skyline',
    subtitle: 'Swing through 6 hijacked relay beacons along Midtown Avenue',
    briefing:
      'Rogue transmitters have tapped into the Horizon fiber grid. Swing across Midtown Avenue to triangulate the broadcast source before blackout hits.',
    recommendedSuitId: 'classic',
    goldSec: 20,
    silverSec: 30,
    bronzeSec: 44,
    xpReward: 260,
    introComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Midtown relays are spiking red. Hit every beacon ring along the canyon to lock their signal!',
    },
    midpointComms: {
      speaker: 'Spider',
      callsign: 'APEX-1',
      text: 'Signal lock is climbing—two more relay hops and we have their rooftop frequency!',
    },
    clearComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Triangulation complete! They routed the main uplink to the upper skybridges.',
    },
  },
  {
    id: 'story-ch2-relays',
    chapterNumber: 2,
    actTitle: 'Act I · High Altitude',
    kind: 'rings',
    title: 'Ch. 2: Rooftop Relay Breach',
    subtitle: 'Chain high-altitude swings & web-zips across 8 tower relays',
    briefing:
      'The signal jumped to high-rise crowns and glass skybridges. Launch off rooftops and dive-swing between towers to sever the encrypted chain.',
    recommendedSuitId: 'scarlet',
    goldSec: 28,
    silverSec: 40,
    bronzeSec: 56,
    xpReward: 320,
    introComms: {
      speaker: 'Spider',
      callsign: 'APEX-1',
      text: 'Climbing into the upper canyon. Time to put these web-zips and dive launches to work.',
    },
    midpointComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Half the tower nodes are offline! Watch the crosswinds over the skybridges.',
    },
    clearComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Relays severed—wait, automated Hornet drones just scrambled from the Horizon deck!',
    },
  },
  {
    id: 'story-ch3-hornets',
    chapterNumber: 3,
    actTitle: 'Act II · Airspace Siege',
    kind: 'drones',
    title: 'Ch. 3: Hornet Swarm Intercept',
    subtitle: 'Web-strike and dismantle 6 rogue patrol drones over downtown',
    briefing:
      'Six weaponized Hornet drones are locking down downtown airspace. Lock on with F or Right-Click mid-swing to smash them out of the sky.',
    recommendedSuitId: 'stealth',
    goldSec: 28,
    silverSec: 42,
    bronzeSec: 60,
    xpReward: 360,
    introComms: {
      speaker: 'Spider',
      callsign: 'APEX-1',
      text: 'Hornet swarm sighted above Midtown! Time to clip their wings before they sweep the avenues.',
    },
    midpointComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Three Hornets down! Stay airborne—the remaining units are switching to evasive maneuvers.',
    },
    clearComms: {
      speaker: 'Spider',
      callsign: 'APEX-1',
      text: 'Skies are clear! Hold on—armored ground squads just stormed Central Plaza!',
    },
  },
  {
    id: 'story-ch4-ambush',
    chapterNumber: 4,
    actTitle: 'Act II · Plaza Defense',
    kind: 'combat',
    title: 'Ch. 4: Central Plaza Ambush',
    subtitle: 'Defeat 6 Vanguard Enforcers occupying Central Park Plaza',
    briefing:
      'Heavily armed Cyber-Enforcers seized the Central Plaza fountain courtyard. Use Web-Snare (K), Cyclone (T), and Shift dodges to reclaim the plaza.',
    recommendedSuitId: 'future2099',
    goldSec: 36,
    silverSec: 54,
    bronzeSec: 78,
    xpReward: 400,
    introComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Civilians evacuated from Central Plaza. Watch for red Spider-Sense plasma warnings!',
    },
    midpointComms: {
      speaker: 'Spider',
      callsign: 'APEX-1',
      text: 'Half the Vanguard squad is webbed up—keeping the combo pressure on!',
    },
    clearComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Central Plaza is secure! Their elite strike force just rallied beneath Apex Supertower.',
    },
  },
  {
    id: 'story-ch5-showdown',
    chapterNumber: 5,
    actTitle: 'Act III · Finale',
    kind: 'combat',
    title: 'Ch. 5: Apex Tower Showdown',
    subtitle: 'Clear the 10-unit Crimson Strike Force beneath the Supertower Spire',
    briefing:
      'The final Vanguard battalion stands between Midtown and total blackout. Bring your full arsenal—Ground Slams, Web-Strikes, and Cyclone combos—to win the city back.',
    recommendedSuitId: 'vanguard',
    goldSec: 46,
    silverSec: 68,
    bronzeSec: 95,
    xpReward: 550,
    introComms: {
      speaker: 'Spider',
      callsign: 'APEX-1',
      text: 'End of the line for the Vanguard! All suits primed—let’s take back Apex Tower!',
    },
    midpointComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'Five hostiles left! The horizon grid is stabilizing—finish the sweep!',
    },
    clearComms: {
      speaker: 'Oracle-7',
      callsign: 'DISPATCH',
      text: 'All hostiles neutralized! Midtown power grid restored—the city is safe thanks to you, Spider!',
    },
  },
];

export function getNextStoryChapter(currentChapterId: string): StoryChapter | null {
  const idx = STORY_CHAPTERS.findIndex((c) => c.id === currentChapterId);
  if (idx < 0 || idx + 1 >= STORY_CHAPTERS.length) return null;
  return STORY_CHAPTERS[idx + 1];
}

export function getStoryCampaignProgress(completedChapterIds: readonly string[]): {
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
  nextChapter: StoryChapter | null;
} {
  const completedSet = new Set(completedChapterIds);
  const completedCount = STORY_CHAPTERS.filter((c) => completedSet.has(c.id)).length;
  const nextChapter = STORY_CHAPTERS.find((c) => !completedSet.has(c.id)) ?? null;
  return {
    completedCount,
    totalCount: STORY_CHAPTERS.length,
    isComplete: completedCount >= STORY_CHAPTERS.length,
    nextChapter,
  };
}
