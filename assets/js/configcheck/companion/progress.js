// CFG-37: the steps of one session over the mesh, for the progress bar: the login, then one step per command the
// session plans to send (the read's real plan, Read the rest's, or Mend's lines and read-backs). Nothing here sends
// or draws: GuardedLink's hooks and readOverMesh's plan move the steps, ui.js draws them.
//
// A step is { id, kind, cmd, key, label, state }: kind "login", "read" or "write"; state "waiting", "now", "done",
// "skipped" (it followed from another reading and was not sent) or "lost" (no answer, after the one retry of a
// read); `retried` once a read was asked a second time. `group` lets a part of the plan be replaced before it starts
// (Mend's read-back, whose exact list comes from readOverMesh only when it begins).
export const FINISHED = new Set(["done", "skipped", "lost"]);

export class MeshProgress {
  constructor() { this.steps = []; }

  add(group, items) {
    for (const x of items) this.steps.push({ group, kind: "read", state: "waiting", retried: false, ...x });
    return this;
  }

  // The group's steps that have not started, replaced by `items` in their place; the started ones are kept.
  replace(group, items) {
    const waiting = (s) => s.group === group && s.state === "waiting";
    const started = new Set(this.steps.filter((s) => s.group === group && !waiting(s)).map((s) => s.cmd));
    const fresh = items.filter((x) => !started.has(x.cmd)).map((x) => ({ group, kind: "read", state: "waiting", retried: false, ...x }));
    let at = this.steps.findIndex(waiting);
    if (at < 0) at = this.steps.findLastIndex((s) => s.group === group) + 1 || this.steps.length;
    this.steps = [...this.steps.slice(0, at), ...fresh, ...this.steps.slice(at).filter((s) => !waiting(s))];
    return this;
  }

  // The step a command moves: the one now running, else the first not yet finished.
  find(cmd) {
    return this.steps.find((s) => s.cmd === cmd && s.state === "now") || this.steps.find((s) => s.cmd === cmd && !FINISHED.has(s.state)) || null;
  }

  start(cmd) { const s = this.find(cmd); if (s) s.state = "now"; return s; }
  retry(cmd) { const s = this.find(cmd); if (s) { s.retried = true; s.state = "now"; } return s; }
  // `ok` false: no answer came (lost). A step the guard refused before sending stays waiting.
  reply(cmd, ok, { refused = false } = {}) {
    const s = this.find(cmd);
    if (!s) return null;
    if (refused) { if (s.state === "now") s.state = "waiting"; return s; }
    s.state = ok ? "done" : "lost";
    return s;
  }
  skip(cmd) { const s = this.find(cmd); if (s && s.state === "waiting") s.state = "skipped"; return s; }

  get total() { return this.steps.length; }
  get finished() { return this.steps.filter((s) => FINISHED.has(s.state)).length; }
  get commands() { return this.steps.filter((s) => s.kind !== "login"); }
  get current() { return this.steps.find((s) => s.state === "now") || null; }
  // 1-based among the commands (the login not counted), for "Reading N of M".
  get index() { const c = this.current; return c && c.kind !== "login" ? this.commands.indexOf(c) + 1 : 0; }
  get retried() { return this.steps.filter((s) => s.retried && s.state === "done").length; }
  get lost() { return this.steps.filter((s) => s.state === "lost").length; }
}
