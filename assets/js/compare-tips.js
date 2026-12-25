// The firmware comparison's explanations (layouts/_shortcodes/firmware-table.html). Each is a native popover
// that a click, a tap or Enter opens and that Escape or a tap elsewhere closes, without this script. Here they
// also open for a pointer and for the keyboard's focus.
const LEAVE_MS = 150; // time to move the pointer from the mark onto its text

for (const mark of document.querySelectorAll(".fw-mark[popovertarget]")) {
  const tip = document.getElementById(mark.getAttribute("popovertarget"));
  if (!tip?.showPopover) continue; // no Popover API: menu.js loads the polyfill, and a tap opens it
  let timer;
  const isOpen = () => tip.matches(":popover-open");
  const show = () => {
    clearTimeout(timer);
    if (isOpen()) return;
    tip.showPopover({ source: mark });
    place();
  };
  const hide = () => {
    clearTimeout(timer);
    if (isOpen()) tip.hidePopover();
  };
  // Without CSS anchor positioning (main.css) the text is placed here: under the mark, or over it where
  // there is no room below, and inside the screen.
  const place = () => {
    if (CSS.supports("position-area", "block-end")) return;
    const m = mark.getBoundingClientRect(), { clientWidth: w, clientHeight: h } = document.documentElement;
    const left = Math.max(8, Math.min(m.left + m.width / 2 - tip.offsetWidth / 2, w - tip.offsetWidth - 8));
    const below = m.bottom + 6, top = below + tip.offsetHeight <= h ? below : m.top - tip.offsetHeight - 6;
    Object.assign(tip.style, { inset: "auto", margin: "0", left: `${left}px`, top: `${top}px` });
  };
  tip.addEventListener("toggle", (e) => { if (e.newState === "open") place(); });

  for (const el of [mark, tip]) {
    // A finger also sends pointerenter and pointerleave; only its tap counts.
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") el === mark ? show() : clearTimeout(timer); });
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!mark.matches(":focus-visible")) hide(); }, LEAVE_MS);
    });
  }
  mark.addEventListener("focus", () => { if (mark.matches(":focus-visible")) show(); });
  mark.addEventListener("blur", hide);
  // A tap elsewhere closes it on iOS 17 to 18.2 too, where the browser itself does not (WebKit 267688).
  addEventListener("pointerdown", (e) => { if (!mark.contains(e.target) && !tip.contains(e.target)) hide(); });
  // Placed by the script, it has to follow when the table or the page scrolls, as moving the focus may do.
  addEventListener("scroll", () => { if (isOpen()) place(); }, { capture: true, passive: true });
}
