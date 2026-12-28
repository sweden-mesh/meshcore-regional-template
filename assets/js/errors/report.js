// Error reports to Sentry, built so that nothing a visitor typed or pasted can be in them.
//
// People paste settings, passwords and keys into the tools on these pages. A filter that looks for secrets misses
// some, so this works the other way round: a report is put together from values we already know, and nothing else.
//   the kind of error   one of KINDS
//   where in the code   one place: a script file this page has loaded, a line and a column
//   the page            the address the page was built with, never the one in the address bar
//   language            sv or en, from the build
// The error's text is never sent: JSON.parse, for one, quotes what it was given. Nor are function names, the query,
// the hash, console lines, clicks or cookies.

export const KINDS = ["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "URIError", "EvalError", "AggregateError"];
export const MAX_REPORTS = 3; // per page view: a fault in a loop must not send for ever
const MAX_NUMBER = 999_999;
const MAX_LINE = 2000; // a longer line in a stack is no place, and slow to look through

/** https://KEY@HOST/PROJECT → the address Sentry takes reports on, or null when it isn't one. */
export function endpoint(dsn) {
  const m = /^https:\/\/([0-9a-f]{32})@([a-z0-9.-]+\.sentry\.io)\/(\d+)$/.exec(dsn || "");
  return m && `https://${m[2]}/api/${m[3]}/envelope/?sentry_version=7&sentry_key=${m[1]}`;
}

/** Which of `urls` are scripts of our own: on `origin`, and with nothing after the file's name. */
export function ownScripts(urls, origin) {
  return new Set(urls.filter((u) => u.startsWith(`${origin}/`) && /^[^?#]+\.m?js$/.test(u)));
}

/** Chrome, Edge and Opera write the kind and the text above the places in a stack; Firefox and Safari only places. */
const TEXT_ON_TOP = new Error("x").stack.startsWith("Error");

/** The innermost place in our own files that a stack names, or null. Used only when the browser names none of our files
 *  itself: an unhandled rejection, or a fault in its own code (Chrome places one in JSON.parse on the page, line 1).
 *  A text can hold lines that look like places, so with the text on top the whole layout must be known: the kind and
 *  the text exactly as the error has them now, or a kind alone, and then nothing but places. What could still pass is
 *  digits after the full address of one of our own scripts, in a kind or a text that was changed after the error was
 *  made. Nothing on the site does that. */
export function placeInStack(error, files, textOnTop = TEXT_ON_TOP) {
  if (!(error instanceof Error) || typeof error.stack !== "string") return null;
  let lines = error.stack.split("\n");
  if (textOnTop) {
    const [first] = lines;
    const text = error.message;
    const kind = /^[\w$.]*/.exec(first)[0];
    const head = error.name && KINDS.includes(first) ? first : text ? `${kind}: ${text}` : kind;
    if (/\n/.test(error.name) || !error.stack.startsWith(`${head}\n`)) return null;
    lines = lines.slice(head.split("\n").length).filter(Boolean);
    if (!lines.every((l) => l.startsWith("    at "))) return null;
  }
  for (const line of lines) {
    const m = line.length <= MAX_LINE && /^(?:    at |[^@]*@).*?(https?:\/\/[^\s()]+):(\d{1,6}):(\d{1,6})\)?$/.exec(line);
    if (m && files.has(m[1])) return { file: m[1], line: Number(m[2]), column: Number(m[3]) };
  }
  return null;
}

/** The report for one error, or null when it isn't in one of our own files (an extension, a blocked request).
 *  `at`: the file, line and column from the browser's own error event. It holds no text, so it goes before the stack. */
export function report(error, { files, page, lang, release, id, now, at }) {
  const known = at && files.has(at.file) && at.line > 0 && at.line <= MAX_NUMBER && at.column <= MAX_NUMBER;
  const place = known ? at : placeInStack(error, files);
  if (!place) return null;
  const kind = KINDS.find((k) => k === error?.name) ?? "Error"; // the word from our own list, not the error's
  const path = new URL(place.file).pathname;
  return {
    event_id: id,
    timestamp: now / 1000,
    platform: "javascript",
    level: "error",
    release,
    request: { url: page },
    // or Sentry works out the visitor's address and town from the connection
    sdk: { name: "meshcore.site.errors", version: "1", settings: { infer_ip: "never" } },
    tags: { lang },
    // one issue in Sentry per kind and place, whatever the page
    fingerprint: [kind, path, String(place.line), String(place.column)],
    exception: {
      values: [{
        type: kind,
        value: `${path}:${place.line}:${place.column}`,
        stacktrace: { frames: [{ filename: path, abs_path: place.file, lineno: place.line, colno: place.column, in_app: true }] },
      }],
    },
  };
}

/** What is sent for a report: three lines of JSON. */
export function envelope(event) {
  return [{ event_id: event.event_id }, { type: "event" }, event].map((o) => JSON.stringify(o)).join("\n");
}

/** Listens on `win` and hands at most MAX_REPORTS different reports to `send`. A fault in here is never the page's. */
export function listen(win, settings, send) {
  const seen = new Set();
  const take = (error, at) => {
    try {
      if (seen.size >= MAX_REPORTS) return;
      const event = report(error, { ...settings(), at });
      const key = event && event.fingerprint.join(" ");
      if (!event || seen.has(key)) return;
      seen.add(key);
      send(envelope(event));
    } catch { /* a report that can't be made is not sent */ }
  };
  win.addEventListener("error", (e) => take(e.error, { file: e.filename, line: e.lineno, column: e.colno }));
  win.addEventListener("unhandledrejection", (e) => take(e.reason));
}
