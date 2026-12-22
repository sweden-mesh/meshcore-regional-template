// CFG-30: the config check lets the repeater's port go after `ms` without a command, so a terminal or a
// flasher can reach the device while the page stays open; the next command opens the same port again.
// A tab left open for hours once kept a bench board from everything else.
export function releaseWhenIdle(link, ms, onRelease = () => {}, timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) }) {
  let timer = null, released = false;
  const close = link.close.bind(link), send = link._send.bind(link);
  const arm = () => {
    timers.clear(timer);
    timer = timers.set(async () => {
      if (link.busy) return arm();
      released = true;
      await close();
      onRelease();
    }, ms);
  };
  link._send = async (command, extract) => {
    timers.clear(timer);
    if (released) { await link.open(); released = false; }
    try { return await send(command, extract); } finally { arm(); }
  };
  link.close = async () => { timers.clear(timer); return close(); };
  // CFG-29c: the port goes on under another link (a companion found late on it): this one's wait ends.
  link.stopIdle = () => timers.clear(timer);
  arm();
  return link;
}
