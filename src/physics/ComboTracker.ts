export interface ComboState {
  comboCount: number;
  airtimeSec: number;
  bestCombo: number;
  chainWindowTimer: number;
  lastActionLabel: string;
}

export function createComboState(): ComboState {
  return {
    comboCount: 0,
    airtimeSec: 0,
    bestCombo: 0,
    chainWindowTimer: 0,
    lastActionLabel: '',
  };
}

export function registerTraversalTrick(state: ComboState, label: string): void {
  state.comboCount += 1;
  state.chainWindowTimer = 2.6;
  state.lastActionLabel = label;
  if (state.comboCount > state.bestCombo) {
    state.bestCombo = state.comboCount;
  }
}

export function stepComboState(
  state: ComboState,
  grounded: boolean,
  onWall: boolean,
  dt: number,
): void {
  if (!grounded && !onWall) {
    state.airtimeSec += dt;
    state.chainWindowTimer = Math.max(state.chainWindowTimer, 1.5);
  } else {
    state.airtimeSec = 0;
    if (onWall) {
      // Wall-running keeps momentum chains alive longer
      state.chainWindowTimer = Math.max(state.chainWindowTimer, 1.2);
    } else if (state.chainWindowTimer > 0) {
      state.chainWindowTimer = Math.max(0, state.chainWindowTimer - dt);
      if (state.chainWindowTimer === 0) {
        state.comboCount = 0;
        state.lastActionLabel = '';
      }
    }
  }
}
