// The header icons' small movements (B-392, B-393; operator 2026-12-15), only while the page's motion
// is on (html[data-motion="on"]: the system's reduced-motion setting, or the header's stop button):
// - the eye (colour-blind button) blinks or glances aside at a random moment every 2-5 minutes, and
//   while hovered or focused moves again 500 ms after each movement ends;
// - the moon (dark mode) runs through its phases, the sun (light mode) sends out its rays and grows
//   new ones, and the wave (motion button) travels from left to right, while hovered or focused; the
//   sun also does one round at random;
// - the search button's magnifier zooms in on hover or focus, and once at random;
// - the menu's middle line goes crooked on hover: main.css alone.
// Let go, every icon goes back to rest at twice the speed, by the shorter way. Focus counts only when
// it is the keyboard's (:focus-visible): a click must not keep an icon moving.
// Every movement eases in and out (main.css, "Header icons in motion").
import { HOVER_ACTIONS, HOVER_PAUSE_MS, IDLE_ACTIONS, IDLE_MS, mayMove, nextDelay, pickAction } from "./icon-motion-core.js";

const root = document.documentElement;
const allowed = () => mayMove(root.dataset.motion, document.visibilityState);

// Held by the pointer or by keyboard focus: `on(held)` is called when that changes.
function holding(el, on) {
  let pointer = false, focus = false, was = false;
  const tell = () => { const now = pointer || focus; if (now !== was) { was = now; on(now); } };
  el.addEventListener("pointerenter", () => { pointer = true; tell(); });
  el.addEventListener("pointerleave", () => { pointer = false; tell(); });
  el.addEventListener("focusin", (e) => { focus = !!e.target.matches?.(":focus-visible"); tell(); });
  el.addEventListener("focusout", () => { focus = false; tell(); });
}

// Back to rest at twice the speed: each animation runs back to its start, or on to the end of the
// round it is in, whichever is nearer (both are the resting pose); then `done`.
function settle(anims, done) {
  if (!anims.length) return done();
  Promise.all(anims.map((a) => {
    const d = a.effect.getComputedTiming().duration, t = (a.currentTime ?? 0) % d;
    if (t < d / 2) { a.currentTime = t; a.playbackRate = -2; }
    else { a.effect.updateTiming({ iterations: Math.floor((a.currentTime ?? 0) / d) + 1 }); a.playbackRate = 2; }
    a.play();
    return a.finished;
  })).then(done, done);
}
// Held again while settling: carry on forward from where it is.
function resume(anims, iterations) {
  for (const a of anims) { a.effect.updateTiming({ iterations }); a.playbackRate = 1; a.play(); }
}

// The eye: one movement at a time, as data-act on its svg (main.css runs it, ending at rest).
const eye = document.querySelector(".cvd-toggle svg");
if (eye) {
  let last = null, hover = 0, held = false;
  const act = (actions) => {
    if (!allowed() || eye.dataset.act) return;
    last = pickAction(actions, Math.random(), last);
    eye.dataset.act = last;
  };
  const ended = () => {
    delete eye.dataset.act;
    clearTimeout(hover);
    if (held) hover = setTimeout(() => act(HOVER_ACTIONS), HOVER_PAUSE_MS);
  };
  eye.addEventListener("animationend", (e) => { if (e.animationName.startsWith("eye-")) ended(); });
  const idleNext = () => { setTimeout(() => { if (!held) act(IDLE_ACTIONS); idleNext(); }, nextDelay(IDLE_MS, Math.random())); };
  holding(eye.closest("button"), (now) => {
    held = now;
    clearTimeout(hover);
    const anims = eye.getAnimations({ subtree: true });
    if (now) { resume(anims, 1); act(HOVER_ACTIONS); }
    else settle(anims, () => { if (!held) delete eye.dataset.act; });
  });
  idleNext();
}

// One idle movement at a random moment every 2-5 minutes, while nothing holds the button.
const idleEvery = (run) => { setTimeout(() => { if (allowed()) run(); idleEvery(run); }, nextDelay(IDLE_MS, Math.random())); };

// The moon, the sun and the wave: .is-moving while held. Left alone, the sun (light mode) sends out
// its rays once at random, and stops at the end of that round.
const ROUNDS = new Set(["moon-phases", "sun-rays", "wave-run"]);
for (const [button, sun] of [[".theme-toggle", ".sun"], [".motion-toggle", null]]) {
  const el = document.querySelector(button);
  if (!el) continue;
  let held = false;
  const stop = () => el.classList.remove("is-moving");
  const rounds = () => el.getAnimations({ subtree: true }).filter((a) => ROUNDS.has(a.animationName));
  el.addEventListener("animationiteration", (e) => { if (!held && ROUNDS.has(e.animationName)) stop(); });
  holding(el, (now) => {
    held = now;
    if (now) { if (allowed()) { resume(rounds(), Infinity); el.classList.add("is-moving"); } }
    else settle(rounds(), () => { if (!held) stop(); });
  });
  const shown = sun && el.querySelector(sun);
  if (shown) idleEvery(() => { if (!held && getComputedStyle(shown).display !== "none") el.classList.add("is-moving"); });
}

// The search button: its magnifier zooms until the circle is 80 % of the button's height, centred
// in the button's square end (main.css runs it from --zx, --zy, --zs, --zo, set here from the layout
// at rest). On hover or focus, and once at random, held for a second.
const search = document.querySelector(".search-open");
const glass = search?.querySelector("svg");
const ring = glass?.querySelector("circle");
if (search && glass && ring) {
  // Where the icon sits at rest, read while it may be zoomed: the current transform (translate, then
  // scale about transform-origin) is undone arithmetically, so the zoom under way is never touched.
  const measure = () => {
    const z = getComputedStyle(glass), m = new DOMMatrix(z.transform === "none" ? undefined : z.transform);
    const [ox, oy] = z.transformOrigin.split(" ").map(parseFloat);
    const t = glass.getBoundingClientRect();
    const g = { left: t.left - ox * (1 - m.a) - m.e, top: t.top - oy * (1 - m.d) - m.f, width: t.width / m.a };
    const b = search.getBoundingClientRect();
    if (!b.height || !g.width) return;
    const unit = g.width / 24, r = ring.r.baseVal.value + 0.9;   // the circle and half its stroke
    const cx = ring.cx.baseVal.value * unit, cy = ring.cy.baseVal.value * unit;
    const side = Math.min(b.width, b.height);
    glass.style.setProperty("--zo", `${cx}px ${cy}px`);
    glass.style.setProperty("--zs", String((0.8 * b.height) / (2 * r * unit)));
    glass.style.setProperty("--zx", `${b.left + side / 2 - (g.left + cx)}px`);
    glass.style.setProperty("--zy", `${b.top + b.height / 2 - (g.top + cy)}px`);
  };
  search.addEventListener("pointerenter", measure);
  search.addEventListener("focusin", measure);
  addEventListener("resize", measure);
  let queued = false;   // the header slims down on scroll: measure again, once a frame at most
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; measure(); }); } }, { passive: true });
  measure();
  idleEvery(() => {
    if (search.matches(":hover, :focus-within") || !search.offsetParent) return;
    measure();
    search.classList.add("is-peeking");
    setTimeout(() => search.classList.remove("is-peeking"), 1500);
  });
}
