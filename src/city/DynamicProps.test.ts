import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShockwaveToProps, createStreetProps, stepDynamicProps } from './DynamicProps';

test('dynamic street props scatter on player impact and shockwave then settle back on sidewalk', () => {
  const props = createStreetProps();
  assert.ok(props.length > 50);

  const target = props[0];
  const hitCount = applyShockwaveToProps(props, target.x + 0.8, target.y, target.z, 4, 9);
  assert.ok(hitCount >= 1);
  assert.equal(target.sleeping, false);

  for (let i = 0; i < 180; i++) {
    stepDynamicProps(props, { x: 500, y: 0, z: 500 }, { x: 0, y: 0, z: 0 }, [], 1 / 60);
  }
  assert.equal(target.y, target.baseY);
  assert.equal(target.sleeping, true);
});
