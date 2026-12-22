// CFG-29b: what is at the other end, a repeater's console or a companion.
//
// Over USB the page opens the port as it always did, sends the companion's APP_START frame and waits about
// 1.5 s for SELF_INFO. A companion answers it; a repeater's console only echoes the printable part and keeps
// it on its command line, so the page ends that line (one "\r", its reply waited out) before the console's
// `ver` read goes on as before. Over Bluetooth it is always a companion: a repeater has no Bluetooth console.
// A room server (later): its `ver` text, or SELF_INFO's type byte.
import { appStart, parseFrame } from "./companion/frames.js";
import { companionSerial } from "./transport.js";

export const PROBE_MS = 1500;
// The name the page gives itself in APP_START. Its length decides the frame's length byte, which a console
// sees as a character: 8 + 10 = 18 is no line end (13) and no erase (8).
export const APP_NAME = "konfigkoll";

const isSelfInfo = (frame) => parseFrame(frame).kind === "selfInfo";

// The decision, from what was seen: the road, and the frames that came back to APP_START (none: [] or null).
export function deviceKind({ road, frames }) {
  if (road === "bluetooth") return "companion";
  return (frames || []).some(isSelfInfo) ? "companion" : "repeater";
}

// Over USB, on an opened console link (transport.js consoleLink). Returns { kind, link, selfInfo }: for a
// companion a companion link on the same port, for a repeater the console link itself, its line cleared.
export async function detectUsb(console_, { probeMs = PROBE_MS, clearMs = 1500 } = {}) {
  const companion = companionSerial(console_);
  await companion.open();
  let frame = null;
  try { frame = await companion.send(appStart(APP_NAME), { accept: isSelfInfo, timeoutMs: probeMs }); } catch { /* no answer: a console */ }
  const kind = deviceKind({ road: "usb", frames: frame ? [frame] : [] });
  if (kind === "companion") return { kind, link: companion, selfInfo: parseFrame(frame), frame };
  console_.onBytes = null;
  // End the line the probe left on the console, and wait its reply out so it is not taken for `ver`'s.
  const timeoutMs = console_.timeoutMs;
  console_.timeoutMs = clearMs;
  try { await console_.send(""); } catch { /* a silent port: `ver` finds out */ } finally { console_.timeoutMs = timeoutMs; }
  return { kind, link: console_, selfInfo: null };
}

// CFG-29c: an ESP32-S3 companion on native USB (USB-Serial/JTAG, e.g. the Heltec V4) may restart when the
// port opens and answer only some 7 s later (mccontrol-web W-25b: 7.4 s on the operator's V4), so the first
// probe takes it for a repeater. When the console's `ver` then gets no answer either, the page asks APP_START
// again every `everyMs` for `withinMs` more, about 20 s from the open in all, as mccontrol-web waits. A
// repeater that answers `ver` never gets here. If the restart took the port away (the board left the USB bus),
// `reopen(link)` gives an opened console link on the same device again, or null.
// Returns what detectUsb returns: { kind, link, selfInfo, frame }.
export const AGAIN_MS = 12000;
export const AGAIN_EVERY_MS = 2000;
export async function probeAgain(console_, { withinMs = AGAIN_MS, everyMs = AGAIN_EVERY_MS, reopen = null, now = () => Date.now() } = {}) {
  let link = console_;
  let companion = companionSerial(link);
  await companion.open();
  const until = now() + withinMs;
  while (now() < until) {
    try {
      const frame = await companion.send(appStart(APP_NAME), { accept: isSelfInfo, timeoutMs: everyMs });
      return { kind: "companion", link: companion, selfInfo: parseFrame(frame), frame };
    } catch (e) {
      if (e?.message === "timeout") continue;
      // The write failed: the port is gone.
      const again = reopen ? await reopen(link) : null;
      if (!again) break;
      link = again;
      companion = companionSerial(link);
      await companion.open();
    }
  }
  link.onBytes = null;
  return { kind: "repeater", link, selfInfo: null, frame: null };
}
