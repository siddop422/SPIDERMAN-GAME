export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
export const MAX_SUBSTEPS = 5;

export interface TimestepState {
  accumulator: number;
  totalSimTime: number;
  stepCount: number;
}

export function createTimestepState(): TimestepState {
  return {
    accumulator: 0,
    totalSimTime: 0,
    stepCount: 0,
  };
}

export interface TimestepResult {
  stepsExecuted: number;
  alpha: number;
  clampedDt: number;
}

/**
 * Advances a fixed-timestep accumulator with frame-delta clamping
 * and a spiral-of-death substep cap.
 */
export function advanceTimestep(
  state: TimestepState,
  rawDt: number,
  onFixedStep: (fixedDt: number, stepIndex: number) => void,
  fixedDt = FIXED_DT,
  maxFrameDt = MAX_FRAME_DT,
  maxSubsteps = MAX_SUBSTEPS,
): TimestepResult {
  const safeRawDt = Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0;
  const clampedDt = Math.min(safeRawDt, maxFrameDt);
  state.accumulator += clampedDt;

  let stepsExecuted = 0;
  while (state.accumulator >= fixedDt && stepsExecuted < maxSubsteps) {
    onFixedStep(fixedDt, stepsExecuted);
    state.accumulator -= fixedDt;
    state.totalSimTime += fixedDt;
    state.stepCount += 1;
    stepsExecuted += 1;
  }

  // If still above fixedDt after hitting maxSubsteps, trim excess to prevent spiral of death
  if (stepsExecuted >= maxSubsteps && state.accumulator >= fixedDt) {
    state.accumulator = state.accumulator % fixedDt;
  }

  const alpha = fixedDt > 0 ? Math.max(0, Math.min(1, state.accumulator / fixedDt)) : 0;
  return {
    stepsExecuted,
    alpha,
    clampedDt,
  };
}
