// The header icons' small movements (B-392, B-393; operator 2026-12-15), only while the page's motion
// is on (html[data-motion="on"]: the system's reduced-motion setting, or the header's stop button):
// - the eye (colour-blind button) blinks or glances aside at a random moment every 2-5 minutes, and
//   while hovered or focused blinks and looks around every 3-6 seconds;
// - the moon (dark mode) runs through its phases, the sun (light mode) sends out its rays and grows
//   new ones, and the wave (motion button) travels from left to right, while hovered or focused; they
//   finish the round they are in, so they never snap; the sun also does one round at random;
// - the search button's magnifier zooms in on hover or focus, and once at random;
// - the menu's middle line goes crooked on hover: main.css alone.
// Every movement eases in and out (main.css, "Header icons in motion").
import { HOVER_ACTIONS, HOVER_MS, IDLE_ACTIONS, IDLE_MS, mayMove, nextDelay, pickAction } from "./icon-motion-core.js";

const root = document.documentElement;
const allowed = () => mayMove(root.dataset.motion, document.visibilityState);

// Held by the pointer or by keyboard focus: `on(held)` is called when that changes.
function holding(el, on) {
  let pointer = false, focus = false, was = false;
  const tell = () => { const now = pointer || focus; if (now !== was) { was = now; on(now); } };
  el.addEventListener("pointerenter", () => { pointer = true; tell(); });
  el.addEventListener("pointerleave", () => { pointer = false; tell(); });
  el.addEventListener("focusin", () => { focus = true; tell(); });
  el.addEventListener("focusout", () => { focus = false; tell(); });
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
  eye.addEventListener("animationend", (e) => { if (e.animationName.startsWith("eye-")) delete eye.dataset.act; });
  const idleNext = () => { setTimeout(() => { if (!held) act(IDLE_ACTIONS); idleNext(); }, nextDelay(IDLE_MS, Math.random())); };
  const hoverNext = () => { hover = setTimeout(() => { act(HOVER_ACTIONS); hoverNext(); }, nextDelay(HOVER_MS, Math.random())); };
  holding(eye.closest("button"), (now) => {
    held = now;
    clearTimeout(hover);
    if (now) { act(HOVER_ACTIONS); hoverNext(); }
  });
  idleNext();
}

// One idle movement at a random moment every 2-5 minutes, while nothing holds the button.
const idleEvery = (run) => { setTimeout(() => { if (allowed()) run(); idleEvery(run); }, nextDelay(IDLE_MS, Math.random())); };

// The moon, the sun and the wave: .is-moving while held; let go, the round in progress ends at rest.
// Left alone, the sun (light mode) sends out its rays once at random.
const ROUNDS = new Set(["moon-phases", "sun-rays", "wave-run"]);
for (const [button, sun] of [[".theme-toggle", ".sun"], [".motion-toggle", null]]) {
  const el = document.querySelector(button);
  if (!el) continue;
  let held = false;
  const stop = () => el.classList.remove("is-moving");
  el.addEventListener("animationiteration", (e) => { if (!held && ROUNDS.has(e.animationName)) stop(); });
  holding(el, (now) => {
    held = now;
    if (now && allowed()) el.classList.add("is-moving");
    // Nothing running (motion stopped meanwhile): at once.
    else if (!now && !el.getAnimations({ subtree: true }).length) stop();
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
  // `fresh`: about to zoom (hover, focus, a random peek): read the icon with its zoom taken off for
  // the moment, since the header may have changed since the last measure. Otherwise (scroll, resize)
  // only at rest, so a zoom under way is not restarted.
  const measure = (fresh) => {
    let g;
    if (fresh === true) {
      glass.style.transition = "none"; glass.style.transform = "none";
      g = glass.getBoundingClientRect();
      glass.style.transform = ""; void glass.getBoundingClientRect(); glass.style.transition = "";
    } else {
      if (getComputedStyle(glass).transform !== "none") return;
      g = glass.getBoundingClientRect();
    }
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
  search.addEventListener("pointerenter", () => measure(true));
  search.addEventListener("focusin", () => measure(true));
  addEventListener("resize", measure);
  let queued = false;   // the header slims down on scroll: measure again, once a frame at most
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; measure(); }); } }, { passive: true });
  measure();
  idleEvery(() => {
    if (search.matches(":hover, :focus-within") || !search.offsetParent) return;
    measure(true);
    search.classList.add("is-peeking");
    setTimeout(() => search.classList.remove("is-peeking"), 1500);
  });
}
