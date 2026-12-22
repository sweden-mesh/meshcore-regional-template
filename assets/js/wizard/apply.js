// Send a command list through a SerialLink, one at a time, stopping at the
// first error. `reboot` is sent last and not waited for: the port drops.

import { isError } from "./serial.js";

// A setting the radio chip may not have (CONTENT-SV-38): `set radio.rxgain` answers "Error: unsupported" on a
// radio without boosted receive gain (1.17 and later), "unknown config" before 1.14.1 and up to 1.16 on such a
// radio. That is skipped, not an error: the rest of the list is still sent. So is `set owner.info`
// (CONTENT-SV-37), which firmware before 1.12 answers with "unknown config".
export const OPTIONAL = /^set (radio\.rxgain|owner\.info) /;

export async function applyCommands(link, commands, onProgress = () => {}) {
  const results = [];
  for (const [i, cmd] of commands.entries()) {
    onProgress({ index: i, total: commands.length, command: cmd, state: "sending" });
    if (cmd === "reboot") {
      link.send(cmd).catch(() => {}); // no reply expected
      results.push({ command: cmd, reply: "", ok: true });
      onProgress({ index: i, total: commands.length, command: cmd, state: "done", reply: "" });
      break;
    }
    let reply;
    try {
      reply = await link.send(cmd);
    } catch (err) {
      results.push({ command: cmd, ok: false, error: err.message });
      onProgress({ index: i, total: commands.length, command: cmd, state: "error", error: err.message });
      return { ok: false, results };
    }
    if (OPTIONAL.test(cmd) && isError(reply)) {
      results.push({ command: cmd, reply, ok: true, skipped: true });
      onProgress({ index: i, total: commands.length, command: cmd, state: "skipped", reply });
      continue;
    }
    const ok = !isError(reply);
    results.push({ command: cmd, reply, ok });
    onProgress({ index: i, total: commands.length, command: cmd, state: ok ? "done" : "error", reply });
    if (!ok) return { ok: false, results };
  }
  return { ok: true, results };
}
