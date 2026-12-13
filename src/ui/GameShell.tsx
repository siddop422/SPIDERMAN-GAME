import { useCallback, useEffect, useRef, useState } from 'react';
import type { CityBuildingFootprint } from '../city/CityBuilder';
import {
  GameEngine,
  type ChallengeCompletionSummary,
  type GameModeState,
  type HudTelemetry,
} from '../engine/Engine';
import { buildDataCoreTokens } from '../game/CityEvents';
import { loadCareerProfile, type SuitId } from '../game/Progression';
import { getStoryCampaignProgress, STORY_CHAPTERS } from '../game/StoryCampaign';
import { ChallengeHubModal } from './ChallengeHubModal';
import { CityMapModal } from './CityMapModal';
import { HudOverlay } from './HudOverlay';
import { PauseModal } from './PauseModal';
import { ResultsModal } from './ResultsModal';
import { TitleScreen } from './TitleScreen';

const TOTAL_DATA_CORES = buildDataCoreTokens().length;

function getInitialMode(): GameModeState {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'title';
}

export function GameShell() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [mode, setMode] = useState<GameModeState>(getInitialMode);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [challengesOpen, setChallengesOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [footprints, setFootprints] = useState<CityBuildingFootprint[]>([]);
  const [challengeResult, setChallengeResult] =
    useState<ChallengeCompletionSummary | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [telemetry, setTelemetry] = useState<HudTelemetry>(() => ({
    speedKmh: 0,
    altitudeM: 0,
    grounded: true,
    animState: 'idle',
    swinging: false,
    airDashCharges: 2,
    fallIntensity: 0,
    speedIntensity: 0,
    comboCount: 0,
    bestCombo: 0,
    airtimeSec: 0,
    lastActionLabel: '',
    playerHp: 100,
    playerMaxHp: 100,
    spiderSenseActive: false,
    lightingMode: 'day',
    muted: false,
    reticle: {
      visible: false,
      locked: false,
      isLedge: false,
      isDrone: false,
      isEnemy: false,
      xPct: 50,
      yPct: 50,
    },
    fps: 60,
    career: loadCareerProfile(),
    challenge: {
      active: false,
      courseId: null,
      title: 'Free Roam',
      kind: 'freeroam',
      elapsedSec: 0,
      completedCount: 0,
      targetCount: 0,
      objectiveBearingDeg: 0,
      objectiveDistanceM: 0,
    },
    waypoint: {
      active: false,
      bearingDeg: 0,
      distanceM: 0,
      label: '',
    },
    minimap: {
      player: { x: 34, z: 18, yaw: 0, camYaw: 0 },
      cores: [],
      enemies: [],
      drones: [],
      vents: [],
      traffic: [],
      objective: null,
      waypoint: null,
    },
    eventBanner: '',
    storyComms: null,
  }));

  const modeRef = useRef(mode);
  modeRef.current = mode;
  const challengesOpenRef = useRef(challengesOpen);
  challengesOpenRef.current = challengesOpen;
  const mapOpenRef = useRef(mapOpen);
  mapOpenRef.current = mapOpen;

  const updateMode = useCallback((next: GameModeState) => {
    modeRef.current = next;
    document.body.dataset.state = next;
    setMode(next);
    engineRef.current?.setMode(next);
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (mapOpenRef.current) {
      setMapOpen(false);
      mapOpenRef.current = false;
      if (modeRef.current === 'playing') {
        engineRef.current?.setMode('playing');
      }
      return;
    }
    if (challengesOpenRef.current) {
      setChallengesOpen(false);
      challengesOpenRef.current = false;
      if (modeRef.current === 'playing') {
        engineRef.current?.setMode('playing');
      }
      return;
    }
    if (modeRef.current === 'playing') {
      updateMode('paused');
    } else if (modeRef.current === 'paused') {
      updateMode('playing');
    }
  }, [updateMode]);

  const handleMapToggle = useCallback(() => {
    if (challengesOpenRef.current) return;
    setMapOpen((prev) => {
      const next = !prev;
      mapOpenRef.current = next;
      if (modeRef.current === 'playing') {
        engineRef.current?.setMode(next ? 'paused' : 'playing');
      }
      return next;
    });
  }, []);

  const handleControlsToggle = useCallback(() => {
    setControlsOpen((prev) => !prev);
  }, []);

  const handleChallengesToggle = useCallback(() => {
    setMapOpen(false);
    mapOpenRef.current = false;
    setChallengesOpen((prev) => {
      const next = !prev;
      challengesOpenRef.current = next;
      if (modeRef.current === 'playing') {
        engineRef.current?.setMode(next ? 'paused' : 'playing');
      }
      return next;
    });
  }, []);

  const handleChallengeComplete = useCallback(
    (summary: ChallengeCompletionSummary) => {
      setChallengeResult(summary);
      setChallengesOpen(false);
      challengesOpenRef.current = false;
      updateMode('gameover');
    },
    [updateMode],
  );

  const handleStart = useCallback(() => {
    setChallengeResult(null);
    setChallengesOpen(false);
    updateMode('playing');
  }, [updateMode]);

  const handleRestart = useCallback(() => {
    setChallengeResult(null);
    setChallengesOpen(false);
    engineRef.current?.restartGame();
    updateMode('playing');
  }, [updateMode]);

  const handleStartChallenge = useCallback(
    (courseId: string) => {
      setChallengeResult(null);
      setChallengesOpen(false);
      challengesOpenRef.current = false;
      engineRef.current?.startChallenge(courseId);
      updateMode('playing');
    },
    [updateMode],
  );

  const handleStartStory = useCallback(() => {
    const progress = getStoryCampaignProgress(telemetry.career.completedStoryChapterIds);
    const targetChapter = progress.nextChapter ?? STORY_CHAPTERS[0];
    handleStartChallenge(targetChapter.id);
  }, [telemetry.career.completedStoryChapterIds, handleStartChallenge]);

  const handleReturnFreeRoam = useCallback(() => {
    setChallengeResult(null);
    setChallengesOpen(false);
    challengesOpenRef.current = false;
    engineRef.current?.returnToFreeRoam();
    updateMode('playing');
  }, [updateMode]);

  const handleSelectSuit = useCallback((suitId: SuitId) => {
    engineRef.current?.selectSuit(suitId);
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToFreeRoam();
    engineRef.current?.restartGame();
    setChallengeResult(null);
    setChallengesOpen(false);
    setControlsOpen(false);
    updateMode('title');
  }, [updateMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialMode = modeRef.current;
    document.body.dataset.state = initialMode;

    const engine = new GameEngine(container, {
      onPauseToggle: () => handlePauseToggle(),
      onMapToggle: () => handleMapToggle(),
      onControlsToggle: () => handleControlsToggle(),
      onChallengesToggle: () => handleChallengesToggle(),
      onChallengeComplete: (summary) => handleChallengeComplete(summary),
      onTelemetry: (data) => setTelemetry(data),
      onContextLostChange: (lost) => setContextLost(lost),
    });
    engine.setMode(initialMode);
    setFootprints(engine.getBuildingFootprints());
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [
    handlePauseToggle,
    handleMapToggle,
    handleControlsToggle,
    handleChallengesToggle,
    handleChallengeComplete,
  ]);

  useEffect(() => {
    if (mode !== 'title' || challengesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, challengesOpen, handleStart]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-slate-300">
              WebGL rendering was interrupted by the browser. Reload the page if it does not recover automatically.
            </p>
          </div>
        </div>
      )}

      {mode === 'title' && !challengesOpen && (
        <TitleScreen
          career={telemetry.career}
          totalDataCores={TOTAL_DATA_CORES}
          onStart={handleStart}
          onStartStory={handleStartStory}
          onOpenChallenges={() => setChallengesOpen(true)}
        />
      )}

      {mode === 'playing' && !challengesOpen && !mapOpen && (
        <HudOverlay
          telemetry={telemetry}
          footprints={footprints}
          controlsOpen={controlsOpen}
          totalDataCores={TOTAL_DATA_CORES}
          onCycleLighting={() => engineRef.current?.cycleLightingMode()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleControls={handleControlsToggle}
          onOpenChallenges={handleChallengesToggle}
          onOpenMap={handleMapToggle}
          onCycleSuit={() => engineRef.current?.cycleUnlockedSuit()}
          onPause={() => updateMode('paused')}
          onRestart={handleRestart}
        />
      )}

      {mode === 'paused' && !challengesOpen && !mapOpen && (
        <PauseModal
          bestCombo={telemetry.bestCombo}
          career={telemetry.career}
          lightingMode={telemetry.lightingMode}
          muted={telemetry.muted}
          onSetLighting={(lighting) => engineRef.current?.setLightingMode(lighting)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onResume={() => updateMode('playing')}
          onRestart={handleRestart}
          onOpenChallenges={() => setChallengesOpen(true)}
          onSelectSuit={handleSelectSuit}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {mode === 'gameover' && challengeResult && !challengesOpen && (
        <ResultsModal
          summary={challengeResult}
          onPlayAgain={handleRestart}
          onNextStoryChapter={handleStartChallenge}
          onContinueFreeRoam={handleReturnFreeRoam}
          onOpenChallenges={() => setChallengesOpen(true)}
        />
      )}

      {challengesOpen && (
        <ChallengeHubModal
          career={telemetry.career}
          activeCourseId={telemetry.challenge.courseId}
          totalDataCores={TOTAL_DATA_CORES}
          onStartChallenge={handleStartChallenge}
          onReturnFreeRoam={handleReturnFreeRoam}
          onSelectSuit={handleSelectSuit}
          onClose={handleChallengesToggle}
        />
      )}

      {mapOpen && !challengesOpen && (
        <CityMapModal
          telemetry={telemetry}
          footprints={footprints}
          onSetWaypoint={(pos) => engineRef.current?.setCustomWaypoint(pos)}
          onFastTravel={(x, y, z, label) => engineRef.current?.fastTravelTo(x, y, z, label)}
          onClose={handleMapToggle}
        />
      )}
    </main>
  );
}
