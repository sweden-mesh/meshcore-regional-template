import test from 'node:test';
import assert from 'node:assert/strict';
import { HOVER_ACTIONS, HOVER_MS, IDLE_ACTIONS, IDLE_MS, mayMove, nextDelay, pickAction } from '../assets/js/icon-motion-core.js';

test('the eye left alone moves once every 2 to 5 minutes; hovered every 3 to 6 seconds', () => {
  assert.equal(nextDelay(IDLE_MS, 0), 120000);
  assert.ok(nextDelay(IDLE_MS, 0.999999) < 300000 && nextDelay(IDLE_MS, 0.999999) >= 299999);
  assert.equal(nextDelay(HOVER_MS, 0), 3000);
  assert.ok(nextDelay(HOVER_MS, 0.999999) < 6000);
  for (const r of [0.1, 0.5, 0.9]) {
    const d = nextDelay(IDLE_MS, r);
    assert.ok(d >= 120000 && d < 300000, String(d));
  }
});

test('left alone it blinks or glances aside; hovered it also looks around; never the same twice running', () => {
  assert.deepEqual([...IDLE_ACTIONS].sort(), ['blink', 'look-left', 'look-right']);
  assert.ok(HOVER_ACTIONS.includes('look-around') && HOVER_ACTIONS.includes('blink'));
  for (const r of [0, 0.3, 0.6, 0.999]) {
    assert.ok(IDLE_ACTIONS.includes(pickAction(IDLE_ACTIONS, r)));
    assert.notEqual(pickAction(HOVER_ACTIONS, r, 'blink'), 'blink');
  }
  assert.equal(pickAction(['blink'], 0.7, 'blink'), 'blink', 'one choice: that one');
});

test('nothing moves with the page motion off (reduced motion or the stop button) or the tab hidden', () => {
  assert.equal(mayMove('on', 'visible'), true);
  assert.equal(mayMove('off', 'visible'), false);
  assert.equal(mayMove(undefined, 'visible'), false, 'no motion state yet: still');
  assert.equal(mayMove('on', 'hidden'), false);
});
