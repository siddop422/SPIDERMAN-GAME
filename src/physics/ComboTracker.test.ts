import test from 'node:test';
import assert from 'node:assert/strict';
import { createComboState, registerTraversalTrick, stepComboState } from './ComboTracker';

test('combo chain increments on tricks, persists through air/wall, and resets after ground timeout', () => {
  const combo = createComboState();

  registerTraversalTrick(combo, 'Web-Swing');
  assert.equal(combo.comboCount, 1);

  // Airborne accumulates airtime without dropping combo
  for (let i = 0; i < 60; i++) {
    stepComboState(combo, false, false, 1 / 60);
  }
  assert.ok(combo.airtimeSec > 0.95);
  assert.equal(combo.comboCount, 1);

  registerTraversalTrick(combo, 'Point-Launch');
  assert.equal(combo.comboCount, 2);
  assert.equal(combo.bestCombo, 2);

  // Landing resets airtime and starts chain window countdown
  stepComboState(combo, true, false, 0.5);
  assert.equal(combo.airtimeSec, 0);
  assert.equal(combo.comboCount, 2);

  // After > 2.6s grounded without another traversal move, combo resets while bestCombo remains
  for (let i = 0; i < 200; i++) {
    stepComboState(combo, true, false, 1 / 60);
  }
  assert.equal(combo.comboCount, 0);
  assert.equal(combo.bestCombo, 2);
});
