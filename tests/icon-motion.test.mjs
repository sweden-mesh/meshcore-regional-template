import test from 'node:test';
import assert from 'node:assert/strict';
import { HOVER_ACTIONS, HOVER_PAUSE_MS, IDLE_ACTIONS, IDLE_MS, mayMove, nextDelay, pickAction, settle } from '../assets/js/icon-motion-core.js';

test('the eye left alone moves once every 2 to 5 minutes; hovered every 3 to 6 seconds', () => {
  assert.equal(nextDelay(IDLE_MS, 0), 120000);
  assert.ok(nextDelay(IDLE_MS, 0.999999) < 300000 && nextDelay(IDLE_MS, 0.999999) >= 299999);
  assert.equal(HOVER_PAUSE_MS, 500);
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

// An animation as the browser has it: play() refuses to send an endless one backwards from its start.
const moving = (currentTime, iterations = Infinity) => {
  const did = [];
  return {
    did, currentTime, playbackRate: 1, finished: Promise.resolve(),
    effect: { getComputedTiming: () => ({ duration: 1000 }), updateTiming: (t) => { iterations = t.iterations; did.push(`rounds ${iterations}`); } },
    play() {
      if (this.playbackRate < 0 && !(this.currentTime > 0) && iterations === Infinity) throw new Error('InvalidStateError');
      did.push(`play ${this.playbackRate}`);
    },
    pause() { did.push('pause'); },
  };
};

test('let go, an icon comes to rest: from its start at once, else back or on, whichever is nearer', async () => {
  for (const [at, did] of [[0, ['pause']], [null, ['pause']], [3000, ['pause']], [300, ['play -2']], [2300, ['play -2']], [700, ['rounds 1', 'play 2']], [2700, ['rounds 3', 'play 2']]]) {
    const a = moving(at);
    await new Promise((done) => settle([a], done));
    assert.deepEqual(a.did, did, `from ${at} ms`);
  }
});

test('one icon at its start does not keep the others from coming to rest', async () => {
  const [still, other] = [moving(0), moving(300)];
  await new Promise((done) => settle([still, other], done));
  assert.deepEqual([still.did, other.did], [['pause'], ['play -2']]);
  let ended = 0;
  settle([], () => ended++);
  assert.equal(ended, 1, 'nothing moves: done at once');
});
