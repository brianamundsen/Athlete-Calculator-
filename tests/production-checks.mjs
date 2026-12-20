// Production checks over every built HTML page in _site.
// Catches: exposed template front matter, missing <title>, missing/duplicate canonical, missing shared navigation,
// and invalid JSON-LD. Run alone with `node tests/production-checks.mjs`.
import fs from 'fs';
import path from 'path';
const SKIP = new Set(['404.html', 'google', 'sitemap.html']); // verification/utility files
function pages(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? pages(p) : p.endsWith('.html') ? [p] : [];
  });
}
export function run() {
  let fails = 0;
  const all = pages('_site').filter(p => ![...SKIP].some(s => path.basename(p).startsWith(s)));
  for (const p of all) {
    const h = fs.readFileSync(p, 'utf8'), rel = path.relative('_site', p), probs = [];
    const head = h.slice(0, 400);
    if (!/^\s*<!DOCTYPE html>/i.test(h)) probs.push('does not start with <!DOCTYPE html>');
    if (/^\s*---\s*$/m.test(head) || /(^|\n)\s*(layout|permalink|title|description):\s/.test(h.split(/<body/i)[1] || '') && /(^|>)\s*layout:\s*[\w.]+\.njk/.test(h))
      probs.push('exposed front matter');
    if (/layout:\s*base\.njk/.test(h)) probs.push('exposed front matter (layout: base.njk)');
    const title = (h.match(/<title>([^<]*)<\/title>/i) || [])[1];
    if (!title || !title.trim()) probs.push('missing <title>');
    const canon = h.match(/<link[^>]+rel="canonical"[^>]*>/gi) || [];
    if (canon.length !== 1) probs.push(`${canon.length} canonical tags`);
    else if (!/href="https:\/\/athletecalculator\.com\//.test(canon[0])) probs.push('canonical not absolute https://athletecalculator.com');
    if (!/<meta[^>]+name="description"[^>]+content="[^"]+"/i.test(h)) probs.push('missing meta description');
    if (!/<nav\b/i.test(h)) probs.push('missing shared navigation');
    for (const [, b] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(b); } catch { probs.push('invalid JSON-LD'); }
    }
    if (probs.length) { fails++; console.log('FAIL', rel, '-', probs.join('; ')); }
  }
  console.log(`production checks: ${all.length} pages, ${fails} with problems`);
  return fails;
}
if (import.meta.url === `file://${process.argv[1]}`) process.exit(run() ? 1 : 0);
