// CFG-31h: the owner's messages on the companion's queue. The reply to every command over the mesh arrives in the
// same queue as the owner's own messages, so the page may not start while messages wait there (operator
// 2026-12-22): it shows a blocker with "Try again" and "Drop the messages". Messages that arrive during the check
// are taken off to reach the replies (remote.js keeps them in `others`); the page holds them in this tab's memory
// only, never stored, sent or logged, and lists them at the end of the check.
//
// How the page tells that messages wait (the lou fork of MeshCore, MeshCore-observer at 92adc027,
// examples/companion_radio/MyMesh.cpp and src/helpers/WaitingMessages.h):
// - No frame gives the queue's length. The 83 push comes only when a message arrives (MyMesh.cpp:486, 611, 655),
//   not for one that waited before the page connected; onQueueSizeChanged only feeds the board's screen.
// - So the page asks for the next message (0A, MyMesh.cpp:1581-1596): 0A "no more" is an empty queue, anything
//   else is a message waiting.
// - On a lou companion that peek takes nothing: a message leaves the queue only when the app asks for the next one
//   (QueueHandover.appAsksNext), and APP_START resets the hand-over (MyMesh.cpp:1233, linkLost). The page sends
//   APP_START right before each peek, so its own peeks never count as "the next one", and the chat app, which also
//   starts with APP_START, gets the message again.
// - On upstream MeshCore the 0A takes the message off the radio at once. The page cannot tell the two apart, so
//   it keeps the message it peeked at in the held list too and shows it at the end, rather than lose it.
import { appStart, syncNext, parseFrame, RESP } from "./frames.js";

const QUEUE_ANSWER = [RESP.NO_MORE_MESSAGES, RESP.CONTACT_MSG, RESP.CHANNEL_MSG, RESP.CONTACT_MSG_V3, RESP.CHANNEL_MSG_V3, RESP.ERR];
const queueAnswer = (f) => f.length > 0 && QUEUE_ANSWER.includes(f[0]);
const startAnswer = (f) => f.length > 0 && (f[0] === RESP.SELF_INFO || f[0] === RESP.ERR);
export const DROP_MAX = 256;

// A parsed queue frame (frames.js parseFrame) as a held message, or null for anything else.
export function heldFrom(f) {
  if (f.kind === "message") return { kind: "contact", from: f.from, ts: f.ts, text: f.text };
  if (f.kind === "channelMessage") return { kind: "channel", channel: f.channel, ts: f.ts, text: f.text };
  return null;
}

const same = (a, b) => a.kind === b.kind && a.ts === b.ts && a.text === b.text && (a.from ?? a.channel) === (b.from ?? b.channel);

// Add `m` to `list` once (a message peeked at on a lou companion comes again later). Returns the list.
export function hold(list, m) {
  if (m && !list.some((x) => same(x, m))) list.push(m);
  return list;
}

// Each held message as { who, text } for the end of the check: a contact by its name in `names` (key prefix,
// 12 hex, to name) or the prefix's first 8 hex; a channel by its name in `channels` (index to name) or its number.
export function heldLines(list, t, names = {}, channels = {}) {
  return list.map((m) => ({
    who: m.kind === "contact" ? names[m.from] || m.from.slice(0, 8) : channels[m.channel] || t.heldChannel.replace("{n}", String(m.channel)),
    text: String(m.text).replace(/\0+$/, ""),
  }));
}

const lost = (e) => { if (e?.message === "disconnected") throw e; };

// Whether messages wait on the companion `link` (transport.js CompanionLink): { state: "empty" }, { state:
// "waiting", message } (the first one, to hold), or { state: "unreadable" }.
export async function peekQueue(link, { appName = "konfigkoll" } = {}) {
  try {
    await link.send(appStart(appName), { accept: startAnswer });
    const f = parseFrame(await link.send(syncNext(), { accept: queueAnswer }));
    if (f.kind === "noMoreMessages") return { state: "empty" };
    const message = heldFrom(f);
    return message ? { state: "waiting", message } : { state: "unreadable" };
  } catch (e) {
    lost(e);
    return { state: "unreadable" };
  }
}

// "Drop the messages": take every waiting message off the companion and throw it away, not shown, not held.
// APP_START first, so a lou companion's hand-over starts afresh and the last 0A removes the last message.
// { state: "empty" } once the queue is empty, else "unreadable".
export async function dropQueue(link, { appName = "konfigkoll", max = DROP_MAX } = {}) {
  try {
    await link.send(appStart(appName), { accept: startAnswer });
    for (let i = 0; i < max; i++) {
      const f = parseFrame(await link.send(syncNext(), { accept: queueAnswer }));
      if (f.kind === "noMoreMessages") return { state: "empty" };
      if (!heldFrom(f)) return { state: "unreadable" };
    }
  } catch (e) {
    lost(e);
  }
  return { state: "unreadable" };
}
