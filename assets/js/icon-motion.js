// The header icons' small movements (B-392, B-393; operator 2026-12-15), only while the page's motion
// is on (html[data-motion="on"]: the system's reduced-motion setting, or the header's stop button):
// - the eye (colour-blind button) blinks or glances aside at a random moment every 2-5 minutes, and
//   while hovered or focused blinks and looks around every 3-6 seconds;
// - the moon (dark-mode button) runs through its phases, and the wave (motion button) travels from
//   left to right, while hovered or focused; they finish the round they are in, so they never snap;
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

// The moon and the wave: .is-moving while held; let go, the round in progress ends at rest first.
for (const [button, icon] of [[".theme-toggle", ".moon"], [".motion-toggle", ".wave-run"]]) {
  const el = document.querySelector(button);
  const part = el?.querySelector(icon);
  if (!el || !part) continue;
  let held = false;
  const stop = () => el.classList.remove("is-moving");
  part.addEventListener("animationiteration", () => { if (!held) stop(); });
  holding(el, (now) => {
    held = now;
    if (now && allowed()) el.classList.add("is-moving");
    // Nothing running (the moon is hidden in light mode, or motion was stopped meanwhile): at once.
    else if (!now && !(part.getAnimations?.({ subtree: true }).length)) stop();
  });
}
