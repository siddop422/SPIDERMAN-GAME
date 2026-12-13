import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_DT,
  MAX_FRAME_DT,
  MAX_SUBSTEPS,
  advanceTimestep,
  createTimestepState,
} from './FixedTimestep';

test('accumulates sub-frame deltas until a fixed step threshold is reached', () => {
  const state = createTimestepState();
  let calls = 0;

  const r1 = advanceTimestep(state, 0.008, () => {
    calls += 1;
  });
  assert.equal(calls, 0);
  assert.equal(r1.stepsExecuted, 0);
  assert.ok(r1.alpha > 0 && r1.alpha < 1);

  const r2 = advanceTimestep(state, 0.01, () => {
    calls += 1;
  });
  assert.equal(calls, 1);
  assert.equal(r2.stepsExecuted, 1);
  assert.equal(state.stepCount, 1);
  assert.ok(Math.abs(state.totalSimTime - FIXED_DT) < 1e-6);
});

test('clamps large frame spikes to MAX_FRAME_DT to prevent tunneling', () => {
  const state = createTimestepState();
  let calls = 0;

  const res = advanceTimestep(state, 2.5, () => {
    calls += 1;
  });

  assert.equal(res.clampedDt, MAX_FRAME_DT);
  assert.ok(calls <= MAX_SUBSTEPS);
  assert.equal(calls, Math.floor(MAX_FRAME_DT / FIXED_DT));
});

test('handles zero, negative, or NaN frame deltas safely', () => {
  const state = createTimestepState();
  let calls = 0;

  advanceTimestep(state, -0.5, () => {
    calls += 1;
  });
  advanceTimestep(state, Number.NaN, () => {
    calls += 1;
  });

  assert.equal(calls, 0);
  assert.equal(state.stepCount, 0);
});

test('passes per-frame stepIndex starting at 0 on every subsequent frame', () => {
  const state = createTimestepState();
  const seenPerFrame: number[][] = [];

  for (let frame = 0; frame < 4; frame++) {
    const indices: number[] = [];
    advanceTimestep(state, FIXED_DT * 2.1, (_dt, idx) => {
      indices.push(idx);
    });
    seenPerFrame.push(indices);
  }

  assert.deepEqual(seenPerFrame, [
    [0, 1],
    [0, 1],
    [0, 1],
    [0, 1],
  ]);
  assert.equal(state.stepCount, 8);
});

