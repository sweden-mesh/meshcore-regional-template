// The header icons' small movements (B-392, B-393; operator 2026-12-15), the part without a page:
// when the next one comes and which one it is. icon-motion.js does the rest.

// The eye on the colour-blind button, left alone: one movement at a random moment every 2-5 minutes.
export const IDLE_MS = Object.freeze([120000, 300000]);
// While a visitor holds the pointer on it (or it has keyboard focus): the next one 500 ms after the
// last ends (operator 2026-12-15).
export const HOVER_PAUSE_MS = 500;
// What the eye does. Left alone it blinks or glances to one side; hovered it also looks around.
export const IDLE_ACTIONS = Object.freeze(["blink", "look-left", "look-right"]);
export const HOVER_ACTIONS = Object.freeze(["blink", "look-left", "look-right", "look-around"]);

// A delay in [lo, hi) from a random number in [0, 1).
export function nextDelay([lo, hi], r) {
  return lo + Math.floor(r * (hi - lo));
}

// One action from the list for a random number in [0, 1); never the same twice in a row when there
// is a choice, so a hovered eye does not blink, blink, blink.
export function pickAction(actions, r, last = null) {
  const pool = actions.length > 1 ? actions.filter((a) => a !== last) : actions;
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))];
}

// Whether anything may move: the page's motion state is on (html[data-motion], which starts from the
// system's reduced-motion setting and the header's stop button) and the tab is in view.
export function mayMove(motion, visibility) {
  return motion === "on" && visibility === "visible";
}

// Back to rest at twice the speed: each animation runs back to its start, or on to the end of the
// round it is in, whichever is nearer (both are the resting pose); then `done`.
export function settle(anims, done) {
  if (!anims.length) return done();
  Promise.all(anims.map((a) => {
    const d = a.effect.getComputedTiming().duration, t = (a.currentTime ?? 0) % d;
    if (!t) { a.pause(); return null; } // at rest already; play() throws for an endless one sent backwards from there
    if (t < d / 2) { a.currentTime = t; a.playbackRate = -2; }
    else { a.effect.updateTiming({ iterations: Math.floor((a.currentTime ?? 0) / d) + 1 }); a.playbackRate = 2; }
    a.play();
    return a.finished;
  })).then(done, done);
}
