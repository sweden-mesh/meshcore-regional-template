#!/usr/bin/env node
// The firmware comparison's explanations (firmware-table.html, compare-tips.js), in both languages, at 390
// and 1440 px, light and dark: every mark with an asterisk opens its text and no other mark has one. The text
// opens for a pointer, a finger, the keyboard and without script, lies beside its mark inside the screen, one
// at a time, and closes with Escape, a tap elsewhere or when the pointer has left both. Texts hold 4.5:1.
// The same again as a browser without CSS anchor positioning (Firefox), where the script places the text; at
// 390 px also without the browser's own closing on a tap elsewhere (iOS 17 to 18.2).
// Needs Puppeteer and Chrome: PUPPETEER=<path to puppeteer> CHROME=/usr/bin/google-chrome
//   node scripts/check-compare-browser.mjs [built site dir]
// Default: exampleNational/public (both languages), as scripts/check.sh leaves it.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.argv[2] ? resolve(process.argv[2]) + "/" : fileURLToPath(new URL("../exampleNational/public/", import.meta.url));
const mod = await import(process.env.PUPPETEER || "puppeteer");
const puppeteer = mod.default || mod;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let oldBrowser = false, noDismiss = false;
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream" });
  let body = readFileSync(f);
  // A property no browser knows: the @supports block around it then falls away, as in Firefox. The hash in
  // the page's integrity attribute no longer fits the style sheet, so it goes too.
  if (oldBrowser && f.endsWith(".css")) body = body.toString().replaceAll("position-area", "position-nowhere");
  if (oldBrowser && f.endsWith(".html")) body = body.toString().replace(/ integrity=("[^"]*"|[^ >]+)/g, "");
  if (noDismiss && f.endsWith(".html")) body = body.toString().replace(/ popover(?==| role)/g, " popover=manual");
  res.end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// Beside every answer, text and link, under the page's bar: a tap there only closes what is open.
const tapBeside = async (page) => {
  const at = await page.evaluate(() => {
    for (let y = 80; y < innerHeight; y += 10) for (let x = 5; x < innerWidth; x += 10) {
      const e = document.elementFromPoint(x, y);
      if (e && !e.closest("a, button, summary, header, .fw-tip")) return [x, y];
    }
  });
  if (!at) throw new Error("nowhere to tap beside the answers");
  await page.touchscreen.tap(...at);
};
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : `: ${detail}`}`); };

// The open texts, and what is wrong with where the one of `id` lies.
const state = (id) => {
  const open = [...document.querySelectorAll(".fw-tip:popover-open")].map((t) => t.id);
  if (!id || !open.includes(id)) return { open, wrong: id ? "not open" : "" };
  const t = document.getElementById(id).getBoundingClientRect(), m = document.querySelector(`[popovertarget="${id}"]`).getBoundingClientRect();
  const w = document.documentElement.clientWidth, h = innerHeight, wrong = [];
  if (t.left < 0 || t.right > w || t.top < 0 || t.bottom > h) wrong.push(`outside the screen (${[t.left, t.top, t.right, t.bottom].map(Math.round)} of ${w}x${h})`);
  const gap = Math.max(t.top - m.bottom, m.top - t.bottom);
  if (gap < 0 || gap > 12) wrong.push(`${Math.round(gap)} px from its mark`);
  if (t.right < m.left || t.left > m.right) wrong.push("not over or under its mark");
  return { open, wrong: wrong.join(", ") };
};
// Every text's contrast against what it stands on, the lowest of them.
const contrast = () => {
  const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  const behind = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] === 255) return c.slice(0, 3); } return [255, 255, 255]; };
  const all = [...document.querySelectorAll(".fw-compare thead th, .fw-compare thead span, .fw-mark, .fw-star, .fw-tip")].map((e) => {
    const [a, b] = [lum(rgb(getComputedStyle(e).color).slice(0, 3)), lum(behind(e))].sort((x, y) => y - x);
    return [(a + .05) / (b + .05), e.className || e.tagName];
  });
  return all.sort((x, y) => x[0] - y[0])[0];
};

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: process.getuid?.() === 0 || process.env.CI ? ["--no-sandbox", "--disable-dev-shm-usage"] : ["--disable-dev-shm-usage"] });
try {
  for (oldBrowser of [false, true]) for (const [lang, url] of [["sv", "/guider/jamfor-firmware/"], ["en", "/en/guides/compare-firmware/"]]) for (const width of [1440, 390]) {
    const what = `${lang} ${width} px${oldBrowser ? ", no anchor positioning" : ""}`;
    const page = await browser.newPage();
    const touch = width < 500;
    noDismiss = oldBrowser && touch;
    if (oldBrowser) await page.evaluateOnNewDocument(() => { const s = CSS.supports.bind(CSS); CSS.supports = (p, v) => (p === "position-area" ? false : v === undefined ? s(p) : s(p, v)); });
    // iOS does not give a tapped button the focus either, so no blur closes the text.
    if (noDismiss) await page.evaluateOnNewDocument(() => addEventListener("mousedown", (e) => e.preventDefault(), true));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width, height: 800, hasTouch: touch, isMobile: touch });
    await page.goto(base + url, { waitUntil: "load" });
    const ids = await page.$$eval(".fw-mark[popovertarget]", (l) => l.map((b) => b.getAttribute("popovertarget")));
    check(`${what}: texts and asterisks belong together`, await page.evaluate(() => {
      const marks = [...document.querySelectorAll(".fw-compare td .fw-mark")];
      return marks.length > 60 && document.querySelectorAll(".fw-tip:popover-open").length === 0
        && marks.every((m) => !!m.querySelector(".fw-star") === m.matches("button") && m.parentElement.innerText.replace("*", "").trim() === m.innerText.replace("*", "").trim())
        && [...document.querySelectorAll(".fw-tip")].every((t) => t.textContent.trim().length > 3) && !document.querySelector(".fw-tip a")
        && [...document.querySelectorAll("button.fw-mark")].every((m) => m.getAttribute("aria-describedby") === m.getAttribute("popovertarget"));
    }));
    const first = ids[0];
    // Every text, by finger or by pointer.
    const wrong = [];
    for (const id of ids) {
      const b = await page.$(`[popovertarget="${id}"]`);
      await b.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
      await frames(page);
      // The text before it may lie over this mark: a person then taps beside it first.
      if (touch && await b.evaluate((e) => {
        const m = e.getBoundingClientRect();
        return [...document.querySelectorAll(".fw-tip:popover-open")].some((o) => { const t = o.getBoundingClientRect(); return t.left < m.right && t.right > m.left && t.top < m.bottom && t.bottom > m.top; });
      })) await tapBeside(page);
      if (touch) await b.tap(); else await b.hover();
      await frames(page);
      const s = await page.evaluate(state, id);
      if (s.wrong || s.open.length !== 1) wrong.push(`${id} ${s.wrong || `${s.open.length} open`}`);
    }
    check(`${what}: all ${ids.length} texts open one at a time, beside their mark, inside the screen`, ids.length > 30 && !wrong.length, wrong.slice(0, 4).join("; "));
    const open = async () => (await page.evaluate(state)).open.length;
    if (touch) {
      await tapBeside(page); await wait(60);
      check(`${what}: a tap elsewhere closes it`, (await open()) === 0);
      const over = await page.evaluate(async () => {
        const w = document.querySelector(".fw-compare").closest(".table-wrap"), out = [];
        for (const x of [40, 110, 180]) {
          w.scrollTo({ left: x, behavior: "instant" });
          for (const th of document.querySelectorAll(".fw-compare tbody tr:not(.fw-group) > th")) {
            th.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
            const r = th.getBoundingClientRect();
            for (let px = r.left + 4; px < r.right - 2; px += 12) if (document.elementFromPoint(px, r.top + 20)?.closest(".fw-mark")) { out.push(th.innerText); break; }
          }
        }
        return out;
      });
      check(`${what}: no answer slides over a row's name`, !over.length, over.slice(0, 2).join("; "));
      check(`${what}: no link hides in the table's caption`, await page.evaluate(() => !document.querySelector(".fw-compare caption a")));
      check(`${what}: the page itself does not scroll sideways`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    } else {
      const id = ids[4], b = await page.$(`[popovertarget="${id}"]`);
      await b.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" })); await wait(40);
      await b.hover(); await wait(60);
      const t = await page.$eval(`#${id}`, (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await page.mouse.move(...t, { steps: 4 }); await wait(300);
      check(`${what}: it stays while the pointer is on it`, (await open()) === 1);
      await page.mouse.move(5, 400); await wait(300);
      check(`${what}: it closes when the pointer has left`, (await open()) === 0);
      await b.hover(); await wait(60); await b.click(); await wait(60);
      check(`${what}: a click on an open one leaves it open`, (await open()) === 1);
      await page.keyboard.press("Escape"); await wait(60);
      check(`${what}: Escape closes it`, (await open()) === 0);
      await page.mouse.move(5, 400);
      await page.focus(".table-wrap"); await page.keyboard.press("Tab"); await wait(80);
      const s = await page.evaluate(state, first);
      check(`${what}: Tab opens the first`, !s.wrong && s.open.length === 1, s.wrong);
      check(`${what}: a screen reader hears that it is open`, (await page.accessibility.snapshot({ interestingOnly: false, root: await page.$(`[popovertarget="${first}"]`) }))?.expanded === true);
      await page.evaluate(() => scrollBy({ top: 40, behavior: "instant" })); await wait(80);
      check(`${what}: it follows its mark when the page scrolls`, !(await page.evaluate(state, first)).wrong, (await page.evaluate(state, first)).wrong);
      await page.keyboard.press("Tab"); await wait(80);
      const n = await page.evaluate(state);
      check(`${what}: the next Tab moves on to the next`, n.open.length === 1 && n.open[0] !== first, n.open.join());
      await page.focus(`[popovertarget="${first}"]`); await wait(80);
      await page.keyboard.down("Shift"); await page.keyboard.press("Tab"); await page.keyboard.up("Shift"); await wait(80);
      check(`${what}: it closes when the focus leaves the table's answers`, (await open()) === 0);
    }
    for (const scheme of ["light", "dark"]) {
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]); await wait(400);
      const [c, where] = await page.evaluate(contrast);
      check(`${what}, ${scheme}: every text at least 4.5:1`, c >= 4.5, `${c.toFixed(2)} ${where}`);
    }
    check(`${what}: no script errors`, !errors.length, errors.join("; "));
    await page.close();
  }
  oldBrowser = noDismiss = false;
  const page = await browser.newPage();
  await page.setJavaScriptEnabled(false);
  await page.setViewport({ width: 390, height: 800, hasTouch: true, isMobile: true });
  await page.goto(`${base}/guider/jamfor-firmware/`, { waitUntil: "load" });
  await page.setJavaScriptEnabled(true); // for the check only: the page has loaded without its scripts
  const b = await page.$('[popovertarget="fw-internet-lou"]');
  await b.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" })); await wait(60);
  await b.tap(); await wait(60);
  const s = await page.evaluate(state, "fw-internet-lou");
  check("without script a tap opens the text", !s.wrong, s.wrong);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
