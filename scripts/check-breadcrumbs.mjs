// Every ListItem in a built page's BreadcrumbList JSON-LD has a name and an item (SEO-SV-49).
// Usage: node scripts/check-breadcrumbs.mjs <public dir>...
import fs from 'node:fs';
import path from 'node:path';

const bad = [];
let lists = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.name.endsWith('.html')) continue;
    const html = fs.readFileSync(p, 'utf8');
    for (const m of html.matchAll(/<script type="?application\/ld\+json"?>(.*?)<\/script>/gs)) {
      for (const node of JSON.parse(m[1])['@graph'] || []) {
        if (node['@type'] !== 'BreadcrumbList') continue;
        lists++;
        for (const li of node.itemListElement || []) {
          if (!li.name || !li.item) bad.push(`${p}: ${JSON.stringify(li)}`);
        }
      }
    }
  }
};
for (const dir of process.argv.slice(2)) walk(dir);
if (lists === 0) { console.log('FAIL breadcrumbs: no BreadcrumbList found'); process.exit(1); }
if (bad.length) { console.log(`FAIL breadcrumbs: ${bad.length} ListItem(s) without name or item`); console.log(bad.join('\n')); process.exit(1); }
console.log(`ok   breadcrumbs: every ListItem in ${lists} BreadcrumbList(s) has name and item`);
