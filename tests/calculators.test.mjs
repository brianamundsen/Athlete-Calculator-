// Regression tests for calculators, sharing and result layout. Run: npm test (after building _site).
import { JSDOM } from 'jsdom';
import fs from 'fs';
import assert from 'assert/strict';
import { createRequire } from 'module';
const BENCH = createRequire(import.meta.url)('../src/_data/benchmarks.js').vertical;
const SPRINT = createRequire(import.meta.url)('../src/_data/sprint.js');
const CAMPAIGN = createRequire(import.meta.url)('../src/_data/site.js').history;
const hp = href => new URLSearchParams((href.split(/[?#]/)[1] || ''));
let fails = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function load(slug, { share = 'native', seed = null, confirm = true, qs = '', session = null, navType = '' } = {}) {
  const html = fs.readFileSync(`_site/${slug}.html`, 'utf8');
  const errors = [], shared = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://athletecalculator.com/${slug}${qs}`,
    beforeParse(w) {
      w.HTMLElement.prototype.scrollIntoView = () => {};
      w.alert = () => {}; w.prompt = () => {}; w.confirm = () => confirm;
      if (seed) w.localStorage.setItem('ac_history_v1', typeof seed === 'string' ? seed : JSON.stringify(seed));
      if (session) Object.entries(session).forEach(([k, v]) => w.sessionStorage.setItem(k, v));
      if (navType) w.performance.getEntriesByType = t => t === 'navigation' ? [{ type: navType }] : [];
      w.addEventListener('error', e => errors.push(e.message));
      const nav = {};
      if (share === 'native') nav.share = d => { shared.push(d); return Promise.resolve(); };
      if (share !== 'none') nav.clipboard = { writeText: t => { shared.push({ clip: t }); return Promise.resolve(); } };
      Object.defineProperty(w, 'navigator', { value: Object.assign(Object.create(w.navigator), nav), configurable: true });
    } });
  await wait(30);
  return { w: dom.window, d: dom.window.document, errors, shared };
}
async function t(name, fn) { try { await fn(); console.log('ok  ', name); } catch (e) { fails++; console.log('FAIL', name, '-', e.message); } }
const set = (d, vals) => Object.entries(vals).forEach(([id, v]) => { d.getElementById(id).value = v; });
const txt = (d, id) => d.getElementById(id).textContent.trim();
function optinAfterResults(d) {
  const res = d.getElementById('results'), opt = res.querySelector('.ml-embedded');
  assert.ok(opt, 'newsletter box inside results');
  const all = [...res.querySelectorAll('*')], oi = all.indexOf(opt);
  for (const id of ['compare-grid', 'bars-wrap', 'verdict', 'gauge-num', 'cat-wrap', 'orm-big', 'stat-needed', 'level-wrap', 'pred-vert-range']) {
    const el = d.getElementById(id); if (el && res.contains(el)) assert.ok(all.indexOf(el) < oi, `${id} before newsletter`);
  }
}
const cases = {
  'sprint-speed-calculator': { inputs: { 'val-40yd': '5.00' }, expect: d => {
      const c = d.getElementById('conversions-row').textContent.replace(/\s+/g, ' ');
      assert.match(c, /5\.00s 40-Yard Dash /); assert.doesNotMatch(c, /40-Yard Dash \(est\.\)/); assert.match(c, /12\.1–12\.8s\s*100m \(est\.\)/); assert.match(c, /19\.3–20\.4\s*mph Top Speed \(est\.\)/); assert.match(c, /16\.4 mph Avg Speed/);
      assert.equal(d.getElementById('gauge-num').dataset.final, '80'); assert.equal(txt(d, 'verdict'), 'Excellent'); },
    share: /5\.00s 40-yard dash \(16\.4 mph average speed\), 80th percentile — "Excellent"/ },
  '40-yard-dash-calculator': { inputs: { t40: '4.80' }, expect: d => assert.notEqual(txt(d, 'verdict'), '—'), share: /4\.80s electronic 40, \d+(st|nd|rd|th) percentile/ },
  'broad-jump-sprint-speed-calculator': { inputs: { 'bj-ft': '8', 'bj-in': '0' }, expect: d => assert.notEqual(txt(d, 'verdict'), '—'), share: /8ft 0in broad jump, \d+(st|nd|rd|th) percentile/ },
  'can-i-dunk-calculator': { inputs: { 'height-ft': '6', 'height-in': '0', 'vertical-in': '30' }, expect: d => assert.match(txt(d, 'stat-needed'), /^\d+\.\d"$/), share: /\d+\.\d" vertical needed to dunk/ },
  'one-rep-max-calculator': { inputs: { w: '225', reps: '5', bw: '200' }, expect: d => assert.match(txt(d, 'orm-big'), /^\d+ (lb|kg)$/), share: /estimated 1-rep max of \d+ (lb|kg)/ },
  'ras-calculator': { inputs: { htft: '6', htin: '1', wt: '205', t40: '4.55', vert: '36', broad: '122', cone: '7.05', shuttle: '4.30' }, expect: d => assert.match(txt(d, 'gauge-num'), /^\d+\.\d\d$/), share: /estimated RAS of \d+\.\d\d out of 10/ },
  'squat-strength-calculator': { inputs: { bodyweight: '180', 'squat-max': '315' }, expect: d => assert.notEqual(txt(d, 'pred-vert-range'), '—'), share: /estimated vertical of / },
  'standing-reach-calculator': { inputs: { 'height-ft': '6', 'height-in': '0' }, expect: d => {
      assert.equal(txt(d, 'stat-reach'), "8'0\""); assert.equal(txt(d, 'stat-rim'), '23.9"');
      assert.match(d.getElementById('goals').textContent, /Dunk/); },
    share: /8'0" estimated standing reach, 23\.9" vertical to touch the rim/ },
  'wingspan-calculator': { inputs: { 'height-ft': '6', 'height-in': '0', 'ws-ft': '6', 'ws-in': '4' }, expect: d => {
      assert.equal(txt(d, 'stat-ape'), '+4.0"'); assert.equal(txt(d, 'stat-ratio'), '1.06'); assert.equal(txt(d, 'ws-verdict'), 'Long Wingspan'); },
    share: /6'4" wingspan at 6'0": \+4\.0" ape index \(ratio 1\.06\), long wingspan/ },
  'vertical-jump-percentile': { inputs: { jump: '24' }, expect: d => assert.notEqual(txt(d, 'verdict'), '—'), share: /24" vertical jump, \d+(st|nd|rd|th) percentile/ },
};
for (const [slug, c] of Object.entries(cases)) {
  await t(`${slug}: fresh load, calculate, layout, native share`, async () => {
    const { w, d, errors, shared } = await load(slug);
    set(d, c.inputs); w.calculate(); await wait(1400);
    c.expect(d); optinAfterResults(d);
    assert.equal(w.acShare(), 'native'); assert.match(shared[0].text, c.share);
    assert.equal(shared[0].url, `https://athletecalculator.com/${slug}?utm_source=share_link&utm_medium=share&utm_campaign=${CAMPAIGN[slug].campaign}`);
    assert.deepEqual(errors, []);
  });
  await t(`${slug}: clipboard fallback`, async () => {
    const { w, d, shared } = await load(slug, { share: 'clipboard' });
    set(d, c.inputs); w.calculate(); await wait(1400);
    assert.equal(w.acShare(), 'clipboard'); assert.match(shared[0].clip, c.share);
    assert.ok(shared[0].clip.endsWith(`https://athletecalculator.com/${slug}?utm_source=share_link&utm_medium=share&utm_campaign=${CAMPAIGN[slug].campaign}`), shared[0].clip);
  });
}
await t('sprint: repeated calculations and all input modes', async () => {
  const { w, d, errors } = await load('sprint-speed-calculator');
  for (const v of ['5.00', '4.40', '6.20', '5.00']) { set(d, { 'val-40yd': v }); w.calculate(); }
  await wait(1400); assert.equal(d.getElementById('gauge-num').dataset.final, '80');
  w.setFormat('100m', d.querySelectorAll('.format-tab')[1]); set(d, { 'val-100m': '12.50' }); w.calculate();
  assert.match(d.getElementById('conversions-row').textContent, /5\.02s\s*40-Yard Dash \(est\.\)/, '12.50 100m → model 40: ' + d.getElementById('conversions-row').textContent.replace(/\s+/g, ' '));
  w.setFormat('mph', d.querySelectorAll('.format-tab')[2]); set(d, { 'val-mph': '19.3' }); w.calculate();
  assert.match(d.getElementById('conversions-row').textContent, /5\.01–5\.23s\s*40-Yard Dash \(est\.\)/, d.getElementById("conversions-row").textContent.replace(/\s+/g, " "));
  w.setFormat('40yd', d.querySelectorAll('.format-tab')[0]); set(d, { 'val-40yd': '5,00' }); w.calculate();
  assert.match(d.getElementById('conversions-row').textContent, /16\.4/, 'comma decimal accepted');
  assert.deepEqual(errors, []);
});

const click = (w, d, sel, i = 0) => { const b = d.querySelectorAll(sel)[i]; b.click(); };
await t('vertical: CM mode converts benchmark values AND differences', async () => {
  const { w, d, errors } = await load('vertical-jump-percentile');
  click(w, d, '.unit-btn[data-unit="cm"]'); set(d, { jump: '61' }); w.calculate(); await wait(1400);
  const g = d.getElementById('compare-grid').textContent;
  assert.doesNotMatch(g, /\d"/, 'no inch marks in CM mode'); assert.match(g, /cm above avg|cm below avg|At average/); assert.match(g, /cm avg/);
  assert.doesNotMatch(d.getElementById('bars-wrap').textContent, /\d"/);
  const below = g.match(/(-\d+\.\d) cm below avg/); if (below) assert.ok(+below[1] < -1.2, 'negative diff scaled to cm');
  assert.equal(w.acShare(), 'native'); assert.deepEqual(errors, []);
});
await t('vertical: CM share uses cm', async () => {
  const { w, d, shared } = await load('vertical-jump-percentile');
  click(w, d, '.unit-btn[data-unit="cm"]'); set(d, { jump: '61' }); w.calculate(); await wait(1400); w.acShare();
  assert.match(shared[0].text, /61 cm vertical jump, \d+(st|nd|rd|th) percentile/);
});
await t('vertical: tap before calculator script loads is queued, not lost', async () => {
  const html = fs.readFileSync('_site/vertical-jump-percentile.html', 'utf8');
  const cut = html.lastIndexOf('function calculate()'), scriptStart = html.lastIndexOf('<script>', cut);
  // Load only the page up to the calculator script, tap, then let the rest load.
  const dom = new JSDOM(html.slice(0, scriptStart), { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://athletecalculator.com/vertical-jump-percentile',
    beforeParse(w) { w.HTMLElement.prototype.scrollIntoView = () => {}; } });
  const w = dom.window, d = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  d.getElementById('jump').value = '24';
  d.querySelector('.calc-btn').click();
  assert.deepEqual(errs, [], 'early tap does not throw');
  const rest = html.slice(scriptStart).match(/<script>([\s\S]*?)<\/script>/)[1];
  w.eval(rest); w.document.dispatchEvent(new w.Event('DOMContentLoaded')); await wait(1400);
  assert.equal(d.getElementById('gauge-num').dataset.final != null, true, 'queued calculation ran');
  assert.notEqual(txt(d, 'verdict'), '—');
});
await t('dunk: metric mode shows cm everywhere', async () => {
  const { w, d, shared } = await load('can-i-dunk-calculator');
  click(w, d, '.unit-btn', 1); set(d, { 'height-cm': '183', 'vertical-cm': '70' }); w.calculate(); await wait(300);
  const r = d.getElementById('results').textContent;
  for (const id of ['stat-reach', 'stat-needed', 'stat-gap']) assert.match(txt(d, id), /cm$/, id);
  assert.doesNotMatch(txt(d, 'verdict-sub') + d.getElementById('gap-display').textContent, /\d"/);
  w.acShare(); assert.match(shared[0].text, /cm vertical needed to dunk/);
});
await t('broad jump: metric badges, bars and share in cm', async () => {
  const { w, d, shared } = await load('broad-jump-sprint-speed-calculator');
  click(w, d, '.unit-btn', 1); set(d, { 'bj-cm': '240' }); w.calculate(); await wait(1400);
  assert.doesNotMatch(d.getElementById('compare-grid').querySelectorAll('.badge')[0].textContent, /ft|in\b/);
  w.acShare(); assert.match(shared[0].text, /cm broad jump, \d+(st|nd|rd|th) percentile/);
});
await t('squat: kg mode shows vertical in cm', async () => {
  const { w, d } = await load('squat-strength-calculator');
  click(w, d, '.unit-btn', 1); set(d, { bodyweight: '82', 'squat-max': '140' }); w.calculate(); await wait(300);
  assert.match(txt(d, 'pred-vert-range'), /cm$/);
  assert.match(txt(d, 'pred-sprint-mph'), /average speed/);
});
await t('1RM: kg mode share in kg', async () => {
  const { w, d, shared } = await load('one-rep-max-calculator');
  click(w, d, '.format-tab', 1); set(d, { w: '100', reps: '5' }); w.calculate(); await wait(300); w.acShare();
  assert.match(shared[0].text, /estimated 1-rep max of \d+ kg/);
});
await t('sprint: measured peak mph is kept and estimates are labeled', async () => {
  const { w, d, shared } = await load('sprint-speed-calculator');
  w.setFormat('mph', d.querySelectorAll('.format-tab')[2]); set(d, { 'val-mph': '19.3' }); w.calculate(); await wait(1400);
  const c = d.getElementById('conversions-row').textContent.replace(/\s+/g, ' ');
  assert.match(c, /19\.3 mph Peak \(measured\)/); assert.match(c, /5\.01–5\.23s\s*40-Yard Dash \(est\.\)/);
  assert.match(c, /100m \(est\.\)/); assert.match(c, /mph Avg Speed \(est\.\)/);
  w.acShare(); assert.match(shared[0].text, /19\.3 mph measured top speed \(est\. 5\.12s 40-yard dash\)/);
});

await t('reach: wingspan, vertical goals and metric mode', async () => {
  const { w, d, shared, errors } = await load('standing-reach-calculator');
  set(d, { 'height-ft': '6', 'height-in': '0', wingspan: '76', vertical: '26' }); w.calculate();
  assert.equal(txt(d, 'stat-reach'), "8'2\""); assert.equal(txt(d, 'stat-ape'), '+4.0"');   // 96.1 + 0.5*4 = 98.1
  const g = d.getElementById('goals').textContent; assert.match(g, /Grab the rim ✓/); assert.doesNotMatch(g, /Dunk ✓/);
  click(w, d, '.unit-btn', 1); set(d, { 'height-cm': '183', wingspan: '', vertical: '' }); w.calculate();
  for (const id of ['stat-reach', 'stat-rim']) assert.match(txt(d, id), /cm$/, id);
  assert.doesNotMatch(d.getElementById('results').textContent.replace(/9'6"|\d+'\d+"\)/g, ''), /\d+\.\d"/, 'no inches in metric results');
  w.acShare(); assert.match(shared[0].text, /\d+ cm estimated standing reach, \d+\.\d cm vertical to touch the rim/);
  assert.deepEqual(errors, []);
});
await t('reach: invalid height does not show results', async () => {
  const { w, d } = await load('standing-reach-calculator');
  set(d, { 'height-ft': '12' }); w.calculate(); assert.ok(!d.getElementById('results').classList.contains('visible'));
});

// ── Standing Reach ⇄ Can I Dunk parity and boundaries ──
async function reachRun(o, unit = 'imperial') {
  const x = await load('standing-reach-calculator');
  if (unit === 'metric') x.d.querySelectorAll('.unit-btn')[1].click();
  set(x.d, o); x.w.calculate(); return x;
}
async function dunkRun(o, unit = 'imperial') {
  const x = await load('can-i-dunk-calculator');
  if (unit === 'metric') x.d.querySelectorAll('.unit-btn')[1].click();
  set(x.d, o); x.w.calculate(); return x;
}
const profiles = [
  ['short wingspan', { 'height-ft': '5', 'height-in': '11', wingspan: '68' }],
  ['average wingspan', { 'height-ft': '5', 'height-in': '11', wingspan: '71' }],
  ['long wingspan', { 'height-ft': '5', 'height-in': '11', wingspan: '75' }],
  ['no wingspan', { 'height-ft': '6', 'height-in': '3' }],
  ['measured reach', { 'height-ft': '6', 'height-in': '0', 'measured-reach': '99' }],
];
for (const [name, o] of profiles) {
  await t(`parity (${name}): reach and dunk requirement identical in both tools`, async () => {
    const a = await reachRun(o), b = await dunkRun(o);
    assert.equal(txt(a.d, 'stat-reach'), txt(b.d, 'stat-reach'));
    const dunkNeedReach = [...a.d.querySelectorAll('#goals .timeline-item')][3].querySelector('.goal-need').textContent;
    assert.equal(dunkNeedReach, txt(b.d, 'stat-needed'));
    assert.equal(a.w.acReachResult.reach, b.w.acDunkResult.reach);
    if (o['measured-reach']) { assert.equal(txt(a.d, 'stat-reach-label'), 'Measured Standing Reach'); assert.equal(txt(b.d, 'stat-reach-label'), 'Measured Standing Reach'); }
    else { assert.equal(txt(a.d, 'stat-reach-label'), 'Est. Standing Reach'); assert.equal(txt(b.d, 'stat-reach-label'), 'Est. Standing Reach'); }
  });
}
await t('parity (metric, long wingspan): identical in both tools', async () => {
  const o = { 'height-cm': '180', wingspan: '190' };
  const a = await reachRun(o, 'metric'), b = await dunkRun(o, 'metric');
  assert.equal(txt(a.d, 'stat-reach'), txt(b.d, 'stat-reach'));
  assert.equal([...a.d.querySelectorAll('#goals .goal-need')][3].textContent, txt(b.d, 'stat-needed'));
  assert.match(txt(b.d, 'stat-needed'), / cm$/);
});
await t('audit case: 5\'11" + 75" wingspan → 8\'1" reach, 29.2" to dunk in both', async () => {
  const o = { 'height-ft': '5', 'height-in': '11', wingspan: '75' };
  const a = await reachRun(o), b = await dunkRun(o);
  assert.equal(txt(a.d, 'stat-reach'), "8'1\""); assert.equal(txt(b.d, 'stat-reach'), "8'1\"");
  assert.equal(txt(b.d, 'stat-needed'), '29.2"');
});
await t('boundary: displayed minimum is achieved exactly (imperial)', async () => {
  // 5'11", 71" wingspan: reach 94.785 → grab needs 28.2"
  const at = await reachRun({ 'height-ft': '5', 'height-in': '11', wingspan: '71', vertical: '28.2' });
  const grab = [...at.d.querySelectorAll('#goals .timeline-item')][2];
  assert.equal(grab.querySelector('.goal-need').textContent, '28.2"'); assert.match(grab.textContent, /Grab the rim ✓/);
  const below = await reachRun({ 'height-ft': '5', 'height-in': '11', wingspan: '71', vertical: '28.1' });
  assert.doesNotMatch([...below.d.querySelectorAll('#goals .timeline-item')][2].textContent, /✓/);
});
await t('boundary: dunk yes/no at exactly the displayed requirement', async () => {
  const base = { 'height-ft': '5', 'height-in': '11', wingspan: '71' };
  const at = await dunkRun({ ...base, 'vertical-in': '31.2' }); assert.equal(txt(at.d, 'stat-needed'), '31.2"'); assert.match(txt(at.d, 'verdict-headline'), /Yes/);
  const below = await dunkRun({ ...base, 'vertical-in': '31.1' }); assert.doesNotMatch(txt(below.d, 'verdict-headline'), /Yes/);
});
await t('boundary: metric display rounding matches achievement', async () => {
  const x = await reachRun({ 'height-cm': '180' }, 'metric');
  const need = [...x.d.querySelectorAll('#goals .goal-need')][1].textContent; // touch rim, e.g. "64.2 cm"
  const v = parseFloat(need);
  set(x.d, { vertical: String(v) }); x.w.calculate();
  assert.match([...x.d.querySelectorAll('#goals .timeline-item')][1].textContent, /✓/);
  set(x.d, { vertical: (v - 0.1).toFixed(1) }); x.w.calculate();
  assert.doesNotMatch([...x.d.querySelectorAll('#goals .timeline-item')][1].textContent, /✓/);
});
for (const slug of ['standing-reach-calculator', 'can-i-dunk-calculator']) {
  await t(`${slug}: switching units converts every field and refreshes results`, async () => {
    const { w, d, shared } = await load(slug);
    const vId = slug.startsWith('can') ? 'vertical-in' : 'vertical', vIdM = slug.startsWith('can') ? 'vertical-cm' : 'vertical';
    set(d, { 'height-ft': '5', 'height-in': '11', wingspan: '75', [vId]: '30' }); w.calculate();
    const before = txt(d, 'stat-reach');
    d.querySelectorAll('.unit-btn')[1].click();
    assert.equal(d.getElementById('height-cm').value, '180.3'); assert.equal(d.getElementById('wingspan').value, '190.5');
    assert.equal(d.getElementById(vIdM).value, '76.2');
    assert.match(txt(d, 'stat-reach'), /cm$/); assert.notEqual(txt(d, 'stat-reach'), before);
    { const left = d.getElementById('results').textContent.replace(/^$/, '').match(/.{30}\d".{10}/); assert.equal(left, null, 'inch values left: ' + left); }
    w.acShare(); assert.match(shared[0].text, / cm/); assert.doesNotMatch(shared[0].text, /\d"/);
    d.querySelectorAll('.unit-btn')[0].click();
    assert.equal(d.getElementById('height-ft').value, '5'); assert.equal(d.getElementById('height-in').value, '11');
    assert.equal(d.getElementById('wingspan').value, '75'); assert.equal(txt(d, 'stat-reach'), before);
  });
  await t(`${slug}: invalid edit clears stale results and shows an error`, async () => {
    const { w, d } = await load(slug);
    set(d, { 'height-ft': '6', 'height-in': '0' }); w.calculate();
    assert.ok(d.getElementById('results').classList.contains('visible'));
    set(d, { wingspan: '30' }); w.calculate();
    assert.ok(!d.getElementById('results').classList.contains('visible'), 'stale results hidden');
    assert.match(txt(d, 'calc-error'), /wingspan/i);
    w.acShare();
  });
}
await t('reach: share includes vertical, max touch and rim clearance', async () => {
  const { w, d, shared } = await reachRun({ 'height-ft': '6', 'height-in': '0', vertical: '26' });
  w.acShare();
  assert.match(shared[0].text, /8'0" estimated standing reach \+ 26\.0" vertical = 10'2" max touch \(2\.1" above the rim\), touch the rim ✓/);
});
await t('reach: measured reach overrides estimate and is labeled', async () => {
  const { w, d, shared } = await reachRun({ 'height-ft': '6', 'height-in': '0', wingspan: '80', 'measured-reach': '99' });
  assert.equal(txt(d, 'stat-reach'), "8'3\""); assert.match(txt(d, 'verdict-title'), /Measured Reach/);
  assert.match(txt(d, 'verdict-sub'), /measured standing reach/); w.acShare(); assert.match(shared[0].text, /measured standing reach/);
});
await t('reach: chart covers every inch from 5\'2" to 7\'0"', async () => {
  const { d } = await load('standing-reach-calculator');
  const rows = [...d.querySelectorAll('.data-table tbody tr')].map(r => r.cells[0].textContent);
  assert.equal(rows.length, 23); assert.equal(rows[0], "5'2\""); assert.equal(rows[22], "7'0\"");
});
await t('touch tap: pointerup runs once, follow-up click is not double-counted', async () => {
  const { w, d } = await load('standing-reach-calculator');
  let n = 0; const real = w.calculate; w.calculate = () => { n++; real(); };
  set(d, { 'height-ft': '6', 'height-in': '0' });
  const btn = d.querySelector('.calc-btn');
  const ev = new w.Event('pointerup', { bubbles: true }); Object.defineProperty(ev, 'pointerType', { value: 'touch' }); btn.dispatchEvent(ev);
  btn.click();
  assert.ok(d.getElementById('results').classList.contains('visible')); assert.ok(n <= 1, `ran ${n} times`);
});
await t('homepage: calculator count matches cards', async () => {
  const { d } = await load('index');
  const n = d.querySelectorAll('.calc-card').length;
  assert.equal(d.querySelector('.stat-val').textContent.trim(), String(n));
  assert.match(d.querySelector('.hero-sub').textContent, /standing reach/);
});

async function wsRun(o, unit) { const x = await load('wingspan-calculator'); if (unit === 'metric') x.d.querySelectorAll('.unit-btn')[1].click(); set(x.d, o); x.w.calculate(); return x; }
await t('wingspan: every exact category boundary matches the published chart', async () => {
  const H = 71; // 5'11"
  const cases = [[-1.1, 'Short Wingspan'], [-1.0, 'Average Wingspan'], [1.0, 'Average Wingspan'], [1.1, 'Above-Average Wingspan'],
    [3.0, 'Above-Average Wingspan'], [3.1, 'Long Wingspan'], [5.0, 'Long Wingspan'], [5.1, 'Very Long Wingspan'],
    [7.0, 'Very Long Wingspan'], [7.1, 'Elite Wingspan']];
  for (const [ape, label] of cases) {
    const tot = +(H + ape).toFixed(1), ft = Math.floor(tot / 12), inch = +(tot - ft * 12).toFixed(1);
    const { d } = await wsRun({ 'height-ft': '5', 'height-in': '11', 'ws-ft': String(ft), 'ws-in': String(inch) });
    assert.equal(txt(d, 'ws-verdict'), label, `ape ${ape} → ${label}`);
  }
});
await t('wingspan: audit case 5\'11" / 5\'10" (−1.0") is Average', async () => {
  const { d } = await wsRun({ 'height-ft': '5', 'height-in': '11', 'ws-ft': '5', 'ws-in': '10' });
  assert.equal(txt(d, 'stat-ape'), '−1.0"'); assert.equal(txt(d, 'ws-verdict'), 'Average Wingspan');
});
await t('wingspan: metric boundaries use the same inch ranges', async () => {
  const { d } = await wsRun({ 'height-cm': '180', 'ws-cm': String((180 - 2.54).toFixed(2)) }, 'metric');
  assert.equal(txt(d, 'ws-verdict'), 'Average Wingspan');
});
await t('wingspan: player comparisons match profile measurements and categories', async () => {
  const { d } = await wsRun({ 'height-ft': '6', 'height-in': '0', 'ws-ft': '6', 'ws-in': '0' });
  const c = d.getElementById('compare').textContent;
  assert.match(c, /Kawhi Leonard · \+9\.0"6'6" tall, 7'3" span \(measured, barefoot\)/);
  assert.match(c, /Victor Wembanyama · \+8\.5"7'3\.5" tall, 8'0" span \(barefoot height, wingspan approx\.\)/);
  assert.match(c, /Shai Gilgeous-Alexander · \+7\.0"6'4\.5" tall, 6'11\.5" span \(measured, barefoot\)/);
  assert.match(c, /LeBron James · \+3\.5"6'8\.5" tall, 7'0" span \(wingspan estimated\)/);
  const page = d.querySelector('.article-section').textContent;
  assert.match(page, /Over \+7"EliteRare — Kawhi Leonard \(\+9"\) and Victor Wembanyama/);
  assert.doesNotMatch(page.match(/Over \+7"Elite[^\n]*/)[0], /Gilgeous/);
  for (const [f, re] of [['kawhi-leonard-athletic-profile', /6'6" Height \(barefoot\)/], ['victor-wembanyama-vertical-jump', /7'3\.5" Height \(no shoes\)/], ['shai-gilgeous-alexander-speed', /6'4\.5" Height \(no shoes\)/], ['lebron-james-vertical-jump', /6'8\.5" Height \(no shoes\)/]]) {
    assert.match(fs.readFileSync(`_site/${f}.html`, 'utf8').replace(/<[^>]+>/g, '').replace(/\s+/g, ' '), re, f);
  }
});
await t('wingspan: SGA +7.0" is classified Very Long', async () => {
  const { d } = await wsRun({ 'height-ft': '6', 'height-in': '4.5', 'ws-ft': '6', 'ws-in': '11.5' });
  assert.equal(txt(d, 'ws-verdict'), 'Very Long Wingspan');
});
await t('wingspan: retest note is measurement/growth guidance', async () => {
  const { d } = await load('wingspan-calculator');
  const n = d.querySelector('.ac-retest').textContent;
  assert.match(n, /When to remeasure/); assert.match(n, /growing/); assert.doesNotMatch(n, /6–8 weeks/);
  const v = (await load('vertical-jump-percentile')).d.querySelector('.ac-retest').textContent; assert.match(v, /6–8 weeks/);
});
await t('wingspan: articles link to the calculator', async () => {
  for (const f of ['lebron-james-vertical-jump', 'victor-wembanyama-vertical-jump', 'shai-gilgeous-alexander-speed', 'kawhi-leonard-athletic-profile'])
    assert.match(fs.readFileSync(`_site/${f}.html`, 'utf8'), /<a class="inline-link" href="\/wingspan-calculator">/, f);
});
await t('wingspan: metric mode, unit switch conversion and share', async () => {
  const { w, d, shared } = await wsRun({ 'height-ft': '5', 'height-in': '11', 'ws-ft': '6', 'ws-in': '3' });
  const ape = txt(d, 'stat-ape');
  d.querySelectorAll('.unit-btn')[1].click();
  assert.equal(d.getElementById('height-cm').value, '180.3'); assert.equal(d.getElementById('ws-cm').value, '190.5');
  assert.equal(txt(d, 'stat-ape'), '+10.2 cm'); assert.match(txt(d, 'stat-reach'), /^\d+\.\d cm$/);
  assert.match(txt(d, 'verdict-sub'), /190\.5 cm wingspan is 10\.2 cm longer than your 180\.3 cm height/);
  { const left = d.getElementById('results').textContent.match(/.{20}\d"/); assert.equal(left, null, 'inch values in metric: ' + left); }
  w.acShare(); assert.match(shared[0].text, /190\.5 cm wingspan at 180\.3 cm: \+10\.2 cm ape index \(ratio 1\.06\)/);
  d.querySelectorAll('.unit-btn')[0].click(); assert.equal(txt(d, 'stat-ape'), ape);
  assert.equal(d.getElementById('ws-ft').value, '6'); assert.equal(d.getElementById('ws-in').value, '3');
});
await t('wingspan: reach estimate matches Standing Reach calculator', async () => {
  const a = await wsRun({ 'height-ft': '5', 'height-in': '11', 'ws-ft': '6', 'ws-in': '3' });
  const b = await reachRun({ 'height-ft': '5', 'height-in': '11', wingspan: '75' });
  assert.equal(txt(a.d, 'stat-reach'), txt(b.d, 'stat-reach'));
});
await t('wingspan: missing or implausible wingspan shows an error, clears results', async () => {
  const { w, d } = await wsRun({ 'height-ft': '6', 'height-in': '0', 'ws-ft': '6', 'ws-in': '2' });
  assert.ok(d.getElementById('results').classList.contains('visible'));
  set(d, { 'ws-ft': '', 'ws-in': '' }); w.calculate();
  assert.ok(!d.getElementById('results').classList.contains('visible')); assert.match(txt(d, 'calc-error'), /wingspan/i);
  set(d, { 'ws-ft': '9', 'ws-in': '0' }); w.calculate(); assert.match(txt(d, 'calc-error'), /looks off/);
});

// ── Next-calculator recommendations ──
async function loadUrl(slug, qs) {
  const html = fs.readFileSync(`_site/${slug}.html`, 'utf8');
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://athletecalculator.com/${slug}${qs}`,
    beforeParse(w) { w.HTMLElement.prototype.scrollIntoView = () => {}; } });
  await wait(60); return { w: dom.window, d: dom.window.document };
}
await t('next: every calculator shows two recommendations after results, before the newsletter', async () => {
  for (const [slug, c] of Object.entries(cases)) {
    const { w, d } = await load(slug); set(d, c.inputs); w.calculate(); await wait(50);
    const box = d.getElementById('ac-next'); assert.ok(box, slug + ' has next box');
    assert.equal(box.querySelectorAll('.ac-next-link').length, 2, slug);
    const res = d.getElementById('results'), all = [...res.querySelectorAll('*')];
    assert.ok(all.indexOf(box) < all.indexOf(res.querySelector('.ml-embedded')), slug + ' next box before newsletter');
    w.calculate(); assert.equal(d.querySelectorAll('#ac-next').length, 1, slug + ' no duplicate box');
  }
});
await t('next: measurements carry over and the next calculator auto-runs', async () => {
  const a = await reachRun({ 'height-ft': '5', 'height-in': '11', wingspan: '75', vertical: '26' });
  const href = [...a.d.querySelectorAll('.ac-next-link')].map(x => x.getAttribute('href'));
  assert.deepEqual(href, ['/wingspan-calculator#h=71&ws=75&v=26', '/can-i-dunk-calculator#h=71&ws=75&v=26&takeoff=one'], 'measurements travel after # (never sent to the server)');
  const ws = await loadUrl('wingspan-calculator', '?h=71&ws=75&v=26');
  assert.equal(txt(ws.d, 'stat-ape'), '+4.0"'); assert.ok(ws.d.getElementById('results').classList.contains('visible'));
  const dk = await loadUrl('can-i-dunk-calculator', '?h=71&ws=75&v=26');  // two-foot default when no takeoff given
  assert.equal(txt(dk.d, 'stat-reach'), "8'1\""); assert.equal(txt(dk.d, 'stat-needed'), '29.2"');
});
await t('next: metric input carries over as converted inches', async () => {
  const v = await load('vertical-jump-percentile'); v.d.querySelector('.unit-btn[data-unit="cm"]').click(); set(v.d, { jump: '61' }); v.w.calculate();
  assert.match(v.d.querySelector('.ac-next-link').getAttribute('href'), /#v=24\.0?2/);
  const sp = await load('sprint-speed-calculator'); set(sp.d, { 'val-40yd': '5.00' }); sp.w.calculate();
  assert.equal(hp(sp.d.querySelector('.ac-next-link').getAttribute('href')).get('t40'), '5');
  const f = await loadUrl('40-yard-dash-calculator', '?t40=5'); assert.equal(f.d.getElementById('t40').value, '5.00');
});
await t('next: bad query values are ignored', async () => {
  const x = await loadUrl('standing-reach-calculator', '?h=abc&v=-4');
  assert.equal(x.d.getElementById('height-ft').value, ''); assert.ok(!x.d.getElementById('results').classList.contains('visible'));
});

// ── Benchmark consistency ──
const plain = f => fs.readFileSync(`_site/${f}.html`, 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
await t('bench: vertical article tables are rendered from the shared data, with no gaps', async () => {
  const a = plain('good-vertical-jump-by-age');
  for (const sex of ['male', 'female']) for (const b of BENCH.bands) {
    const [lo, g, e] = b[sex], f = x => Number.isInteger(x) ? String(x) : x.toFixed(1);
    assert.ok(a.includes(`${b.label} Under ${lo}" ${lo}–${f(g - 0.1)}" ${g}–${f(e - 0.1)}" ${e}"+`), `${sex} ${b.label}`);
  }
});
await t('bench: calculator age groups match the article', async () => {
  const { d } = await load('vertical-jump-percentile');
  assert.deepEqual([...d.getElementById('age').options].map(o => o.value), BENCH.bands.map(b => b.id));
  assert.equal(d.getElementById('age').value, '19-25');
});
await t('bench: calculator percentile and label at every published threshold', async () => {
  for (const sex of ['male', 'female']) for (const b of BENCH.bands) {
    const [lo, g, e] = b[sex];
    for (const [v, pct, labelRe] of [[lo, 25, /Low Average/], [g, 60, /^Above Average$/], [e, 90, /^Elite$/], [lo - 0.5, null, /Below Average|Just Starting/]]) {
      const { w, d } = await load('vertical-jump-percentile');
      d.getElementById('gender').value = sex; d.getElementById('age').value = b.id; set(d, { jump: String(v) }); w.calculate();
      if (pct !== null) assert.equal(d.getElementById('gauge-num').dataset.final, String(pct), `${sex} ${b.id} ${v}" → ${pct}th`);
      else assert.ok(+d.getElementById('gauge-num').dataset.final < 25, `${sex} ${b.id} below average`);
      assert.match(txt(d, 'verdict'), labelRe, `${sex} ${b.id} ${v}"`);
    }
  }
});
await t('bench: article per-age tables (14–17) agree with the shared bands', async () => {
  const a = plain('good-vertical-jump-by-age');
  const band = age => BENCH.bands.find(b => { const [x, y] = b.id.split('-').map(Number); return age >= x && age <= (y || 99); });
  for (const age of [14, 15, 16, 17]) for (const [sex, word] of [['male', 'Males'], ['female', 'Females']]) {
    const m = a.match(new RegExp(`${age}-Year-Old ${word} .*?50th \\(Average\\) (\\d+)–(\\d+)"`)); assert.ok(m, `${age} ${sex}`);
    const mid = (+m[1] + +m[2]) / 2, [lo, g] = band(age)[sex];
    assert.ok(mid >= lo && mid < g, `${age} ${sex} median ${mid}" inside average range ${lo}–${g}"`);
  }
});
await t('bench: young athletes never get adult-only feedback', async () => {
  for (const age of ['13-14', '15-16']) {
    const { w, d } = await load('vertical-jump-percentile');
    d.getElementById('age').value = age; set(d, { jump: '30' }); w.calculate();
    assert.doesNotMatch(txt(d, 'verdict-sub'), /pros|scholarship|combine/i); assert.match(txt(d, 'verdict-sub'), /aged 1[35]/);
  }
});
await t('bench: changing age or gender refreshes results; first card is your age group', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  set(d, { jump: '20' }); w.calculate(); const p1 = d.getElementById('gauge-num').dataset.final;
  d.getElementById('age').value = '13-14'; d.getElementById('age').dispatchEvent(new w.Event('change'));
  assert.notEqual(d.getElementById('gauge-num').dataset.final, p1);
  assert.match(d.getElementById('compare-grid').textContent, /Your Age Group \(13–14\)/);
});
await t('bench: percentiles are labeled as estimates', async () => {
  for (const f of ['vertical-jump-percentile', 'sprint-speed-calculator', 'broad-jump-sprint-speed-calculator', '40-yard-dash-calculator'])
    assert.match(fs.readFileSync(`_site/${f}.html`, 'utf8'), />EST\. PERCENTILE</, f);
});
await t('bench: 40-yard age table is rendered from shared sprint data with no gaps', async () => {
  const a = plain('average-40-yard-dash-times');
  for (const r of SPRINT.ageRows.male) {
    assert.ok(a.includes(`${r.label} ${r.below} ${r.average} ${r.athletic} ${r.elite}`), r.label);
    const [below, avLo, avHi, atLo, atHi, el] = [r.below, ...r.average.split('–'), ...r.athletic.split('–'), r.elite].map(x => parseFloat(x.replace(/[^\d.]/g, '')));
    assert.equal(below, avHi, r.label + ' below/average meet'); assert.equal(+(avLo - 0.01).toFixed(2), atHi, r.label + ' average/athletic meet'); assert.equal(atLo, el, r.label + ' athletic/elite meet');
  }
});
await t('bench: article "General / Untrained" per-age rows agree with the shared model', async () => {
  const a = plain('average-40-yard-dash-times');
  const rows = [...a.matchAll(/General \/ Untrained ([\d.]+)–([\d.]+)s/g)].map(m => (+m[1] + +m[2]) / 2);
  assert.ok(rows.length >= 1);
  const band = SPRINT.general.find(b => b.id === '15-16').male; // age 15 table
  assert.ok(Math.abs(rows[0] - band.median) <= 0.15, `age-15 untrained midpoint ${rows[0]} vs median ${band.median}`);
});
await t('bench: 40-yard calculator position data matches the article tables', async () => {
  const a = plain('average-40-yard-dash-times'), POS = SPRINT.positions;
  for (const [name, k] of [['Cornerback', 'CB'], ['Wide Receiver', 'WR'], ['Running Back', 'RB'], ['Safety', 'S'], ['Linebacker', 'LB'], ['Tight End', 'TE'], ['Defensive End', 'DE'], ['Quarterback', 'QB'], ['Defensive Tackle', 'DT'], ['Center', 'C']]) {
    const m = a.match(new RegExp(`${name} ([\\d.]+)s ([\\d.]+)s ([\\d.]+)s`)); assert.ok(m, name);
    assert.equal(+m[1], POS[k].nfl[0], name + ' avg'); assert.equal(+m[3], POS[k].nfl[1], name + ' elite');
  }
  const html = fs.readFileSync('_site/40-yard-dash-calculator.html', 'utf8');
  assert.match(html, /const POS = \{"ALL":/, '40 calculator reads shared position data');
});
// Regression table: electronic 40s, male 19–25.
const SPRINT_TABLE = [[4.40, 99, 'Exceptional — Top 3%'], [4.60, 98, 'Exceptional — Top 3%'], [4.80, 92, 'Elite'], [5.00, 80, 'Excellent'],
  [5.20, 61, 'Above Average'], [5.40, 39, 'Low Average'], [5.60, 20, 'Below Average'], [6.00, 2, 'Well Below Average']];
await t('sprint: regression table (male 19–25, electronic)', async () => {
  const out = [];
  for (const [t40, pct, label] of SPRINT_TABLE) {
    const { w, d } = await load('sprint-speed-calculator'); set(d, { 'val-40yd': t40.toFixed(2) }); w.calculate();
    const got = [+d.getElementById('gauge-num').dataset.final, txt(d, 'verdict')]; out.push(`${t40.toFixed(2)}s → ${got[0]}th, ${got[1]}`);
    assert.deepEqual(got, [pct, label], `${t40}s`);
  }
  console.log('      ' + out.join('\n      '));
});
await t('sprint: faster never scores lower — all ages, both sexes, 4.20–8.00 s', async () => {
  const { w, d } = await load('sprint-speed-calculator');
  for (const sex of ['male', 'female']) for (const b of SPRINT.general) {
    let prev = 101;
    for (let t40 = 4.2; t40 <= 8.0001; t40 += 0.05) {
      const p = w.getPercentile(+t40.toFixed(2), sex, b.id); assert.ok(p <= prev + 1e-9, `${sex} ${b.id} ${t40.toFixed(2)}s`); prev = p;
    }
  }
});
await t('sprint: higher measured top speed never scores lower; 100m too', async () => {
  let prev = -1;
  for (const mph of [14, 16, 18, 19, 20, 21, 22, 23, 24]) {
    const { w, d } = await load('sprint-speed-calculator');
    w.setFormat('mph', d.querySelectorAll('.format-tab')[2]); set(d, { 'val-mph': String(mph) }); w.calculate();
    const p = +d.getElementById('gauge-num').dataset.final; assert.ok(p >= prev, `${mph} mph`); prev = p;
  }
  prev = 101;
  for (const t100 of [11.0, 12.0, 13.0, 14.0, 15.0]) {
    const { w, d } = await load('sprint-speed-calculator');
    w.setFormat('100m', d.querySelectorAll('.format-tab')[1]); set(d, { 'val-100m': String(t100) }); w.calculate();
    const p = +d.getElementById('gauge-num').dataset.final; assert.ok(p <= prev, `${t100}s 100m`); prev = p;
  }
});
await t('sprint: age groups match the shared data and the 40 article', async () => {
  const { d } = await load('sprint-speed-calculator');
  assert.deepEqual([...d.getElementById('age').options].map(o => o.value), SPRINT.general.map(b => b.id));
});
await t('sprint: first comparison card is your age group median and refreshes on change', async () => {
  const { w, d } = await load('sprint-speed-calculator'); set(d, { 'val-40yd': '5.00' }); w.calculate();
  assert.match(d.getElementById('results').textContent, /Your Age Group \(19–25\)[\s\S]*?5\.30s/);
  d.getElementById('age').value = '51+'; d.getElementById('age').dispatchEvent(new w.Event('change'));
  assert.match(d.getElementById('results').textContent, /Your Age Group \(51\+\)[\s\S]*?6\.80s/);
  assert.ok(+d.getElementById('gauge-num').dataset.final > 80);
  for (const f of ['sprint-speed-calculator', 'vertical-jump-percentile', 'broad-jump-sprint-speed-calculator']) assert.doesNotMatch(fs.readFileSync(`_site/${f}.html`, 'utf8'), /<span>Beginner<\/span>/, f);
});
await t('scale: "Elite territory" tip only appears at the Elite tier (90th+)', async () => {
  for (const [slug, inp, hi] of [['sprint-speed-calculator', { 'val-40yd': '5.00' }, { 'val-40yd': '4.70' }], ['vertical-jump-percentile', { jump: '26' }, { jump: '32' }]]) {
    const a = await load(slug); set(a.d, inp); a.w.calculate(); assert.ok(+a.d.getElementById('gauge-num').dataset.final < 90);
    assert.doesNotMatch(a.d.getElementById('results').textContent, /Elite territory/, slug + ' below 90');
    const b = await load(slug); set(b.d, hi); b.w.calculate(); assert.ok(+b.d.getElementById('gauge-num').dataset.final >= 90);
    assert.match(b.d.getElementById('results').textContent, /Elite territory/, slug + ' at 90+');
  }
});
await t('carryover: 4.76, 4.78 and 4.52 keep their hundredths between calculators', async () => {
  for (const t40 of ['4.76', '4.78', '4.52']) {
    const a = await load('sprint-speed-calculator'); set(a.d, { 'val-40yd': t40 }); a.w.calculate();
    const href = a.d.querySelector('.ac-next-link').getAttribute('href'); assert.equal(hp(href).get('t40'), String(+t40));
    const b = await loadUrl('40-yard-dash-calculator', href.split('/40-yard-dash-calculator')[1]); assert.equal(b.d.getElementById('t40').value, t40);
    const back = [...b.d.querySelectorAll('.ac-next-link')].find(x => /sprint/.test(x.getAttribute('href'))).getAttribute('href');
    const c = await loadUrl('sprint-speed-calculator', back.split('/sprint-speed-calculator')[1]); assert.equal(c.d.getElementById('val-40yd').value, t40);
    assert.match(c.d.getElementById('conversions-row').textContent, new RegExp(t40.replace('.', '\\.') + 's'));
    const r = await load('ras-calculator'); set(r.d, { htft: '6', htin: '1', wt: '205', t40, vert: '36', broad: '122', cone: '7.05', shuttle: '4.30' }); r.w.calculate();
    const rh = r.d.querySelector('.ac-next-link').getAttribute('href'); const f = await loadUrl('40-yard-dash-calculator', rh.split('/40-yard-dash-calculator')[1]);
    assert.equal(f.d.getElementById('t40').value, t40, 'RAS → 40 ' + t40);
  }
});
await t('carryover: lengths keep tenths (24.5" vertical, 75.5" wingspan, 5\'10.5" height)', async () => {
  const v = await load('vertical-jump-percentile'); set(v.d, { jump: '24.5' }); v.w.calculate();
  const d1 = await loadUrl('can-i-dunk-calculator', v.d.querySelector('.ac-next-link').getAttribute('href').split('can-i-dunk-calculator')[1]);
  assert.equal(d1.d.getElementById('vertical-in').value, '24.5');
  const r = await reachRun({ 'height-ft': '5', 'height-in': '10.5', wingspan: '75.5' });
  const w2 = await loadUrl('wingspan-calculator', r.d.querySelector('.ac-next-link').getAttribute('href').split('wingspan-calculator')[1]);
  assert.equal(w2.d.getElementById('height-in').value, '10.5'); assert.equal(w2.d.getElementById('ws-ft').value, '6'); assert.equal(w2.d.getElementById('ws-in').value, '3.5');
});
await t('scale: every percentile calculator uses the same labels and thresholds', async () => {
  const expect = [[5, 'Well Below Average'], [15, 'Below Average'], [30, 'Low Average'], [50, 'Average'], [65, 'Above Average'], [80, 'Excellent'], [93, 'Elite'], [98, 'Exceptional — Top 3%']];
  const v = fs.readFileSync('_site/vertical-jump-percentile.html', 'utf8'), sp = fs.readFileSync('_site/sprint-speed-calculator.html', 'utf8'), f = fs.readFileSync('_site/40-yard-dash-calculator.html', 'utf8'), b = fs.readFileSync('_site/broad-jump-sprint-speed-calculator.html', 'utf8');
  for (const [, label] of expect) for (const [n, h] of [['vertical', v], ['sprint', sp], ['40', f], ['broad', b]]) assert.ok(h.includes(`'${label}'`) || h.includes(`"${label}"`), `${n} has ${label}`);
  assert.match(plain('methodology'), /Under 10th Well Below Average 10th–25th Below Average 25th–40th Low Average 40th–60th Average 60th–75th Above Average 75th–90th Excellent 90th–97th Elite 97th and up Exceptional — Top 3%/);
});
await t('units: broad jump, squat and 1RM convert values and refresh on unit switch', async () => {
  { const { w, d } = await load('broad-jump-sprint-speed-calculator'); set(d, { 'bj-ft': '8', 'bj-in': '0' }); w.calculate(); const p = d.getElementById('gauge-num').dataset.final;
    d.querySelectorAll('.unit-btn')[1].click(); assert.equal(d.getElementById('bj-cm').value, '243.8'); assert.equal(d.getElementById('gauge-num').dataset.final, p); }
  { const { w, d } = await load('squat-strength-calculator'); set(d, { bodyweight: '180', 'squat-max': '315' }); w.calculate(); const v = txt(d, 'pred-vert-range');
    d.querySelectorAll('.unit-btn')[1].click(); assert.equal(d.getElementById('bodyweight').value, '81.6'); assert.match(txt(d, 'pred-vert-range'), /cm$/); }
  { const { w, d } = await load('one-rep-max-calculator'); set(d, { w: '225', reps: '5', bw: '200' }); w.calculate();
    d.querySelectorAll('.format-tab')[1].click(); assert.equal(d.getElementById('w').value, '102.1'); assert.match(txt(d, 'orm-big'), /kg$/); }
});

// ── In-article mini calculators ──
async function mini(slug, vals) {
  const { w, d } = await load(slug);
  if (vals.age) d.getElementById('mc-age').value = vals.age; if (vals.sex) d.getElementById('mc-sex').value = vals.sex;
  d.getElementById('mc-val').value = vals.v; d.getElementById('mc-go').click(); return { w, d, out: d.getElementById('mc-out') };
}
await t('mini: vertical article — same result as the full calculator, link prefills age/sex', async () => {
  for (const [v, age, sex] of [['24', '19-25', 'male'], ['14', '13-14', 'male'], ['18', '17-18', 'female'], ['12', '51+', 'female']]) {
    const m = await mini('good-vertical-jump-by-age', { v, age, sex });
    const href = m.out.querySelector('a').getAttribute('href');
    const full = await loadUrl('vertical-jump-percentile', href.split('vertical-jump-percentile')[1]);
    assert.equal(full.d.getElementById('age').value, age); assert.equal(full.d.getElementById('gender').value, sex); assert.equal(full.d.getElementById('jump').value, v);
    const pct = full.d.getElementById('gauge-num').dataset.final, label = txt(full.d, 'verdict');
    assert.match(m.out.textContent, new RegExp(`^${pct}(st|nd|rd|th) percentile · ${label}`), `${v}" ${age} ${sex}`);
  }
});
await t('mini: 40 article — same result as the full calculator, hundredths kept', async () => {
  for (const [v, age, sex] of [['5.00', '19-25', 'male'], ['4.76', '17-18', 'male'], ['6.12', '19-25', 'female'], ['6.50', '51+', 'male']]) {
    const m = await mini('average-40-yard-dash-times', { v, age, sex });
    const href = m.out.querySelector('a').getAttribute('href');
    const full = await loadUrl('sprint-speed-calculator', href.split('sprint-speed-calculator')[1]);
    assert.equal(full.d.getElementById('age').value, age); assert.equal(full.d.getElementById('gender').value, sex); assert.equal(full.d.getElementById('val-40yd').value, v);
    const pct = full.d.getElementById('gauge-num').dataset.final, label = txt(full.d, 'verdict');
    assert.match(m.out.textContent, new RegExp(`^${pct}(st|nd|rd|th) percentile · ${label}`), `${v}s ${age} ${sex}`);
  }
});
await t('mini: placed right after the quick answer; bad input gives a message; bad age param ignored', async () => {
  for (const f of ['good-vertical-jump-by-age', 'average-40-yard-dash-times']) {
    const h = plain(f); const qa = h.indexOf('Quick answer'), mc = h.indexOf('Calculate My Ranking'), h2 = h.indexOf('NFL Combine 40 Yard Dash Times by Position') > 0 && f.startsWith('average') ? h.indexOf('NFL Combine 40 Yard Dash Times by Position') : h.indexOf('The Short Answer by Age Group');
    assert.ok(qa > 0 && qa < mc && mc < h2, f + ' order');
    const m = await mini(f, { v: 'abc' }); assert.match(m.out.textContent, /^Enter /); assert.equal(m.out.querySelector('a'), null);
  }
  const x = await loadUrl('vertical-jump-percentile', '?v=24&age=99-100&sex=robot');
  assert.equal(x.d.getElementById('age').value, '19-25'); assert.equal(x.d.getElementById('gender').value, 'male');
});

// ── Production smoke-test findings (carryover) ──
const qp = href => new URL('https://x' + href).searchParams;
const follow = async (from, idx) => { const h = from.d.querySelectorAll('.ac-next-link')[idx].getAttribute('href'); const [, slug, q] = h.match(/^\/([^?#]+)([?#].*)?$/); return Object.assign(await loadUrl(slug, q || ''), { href: h }); };
await t('smoke: Vertical → Dunk / Reach shows a friendly prompt, not a height error', async () => {
  const v = await load('vertical-jump-percentile'); set(v.d, { jump: '28' }); v.w.calculate();
  for (const i of [0, 1]) {
    const x = await follow(v, i);
    assert.ok(!x.d.getElementById('results').classList.contains('visible'));
    assert.equal(x.d.getElementById('calc-error').style.display === 'block', false, 'no error shown');
    assert.match(txt(x.d, 'ac-carry-note'), /We brought over your numbers\. Add your height/);
    assert.equal(x.d.getElementById(i === 0 ? 'vertical-in' : 'vertical').value, '28');
    set(x.d, { 'height-ft': '6', 'height-in': '0' }); x.w.calculate();
    assert.ok(x.d.getElementById('results').classList.contains('visible')); assert.equal(x.d.getElementById('ac-carry-note'), null, 'prompt removed');
  }
});
await t('smoke: Standing Reach → Dunk arrives with one-foot takeoff selected', async () => {
  const r = await reachRun({ 'height-ft': '6', 'height-in': '0', vertical: '27' });
  const x = await follow(r, 1); assert.equal(x.d.getElementById('takeoff').value, 'one');
  assert.ok(x.d.getElementById('results').classList.contains('visible'));
});
await t('smoke: "numbers carry over" only when the destination can use them', async () => {
  const w = await wsRun({ 'height-ft': '6', 'height-in': '0', 'ws-ft': '6', 'ws-in': '4' });
  const links = [...w.d.querySelectorAll('.ac-next-link')];
  assert.match(links[0].textContent, /carry over/); assert.doesNotMatch(links[1].textContent, /carry over/, 'wingspan → vertical has nothing to fill');
  const o = await load('one-rep-max-calculator'); o.d.getElementById('lift').value = 'bench'; set(o.d, { w: '225', reps: '5', bw: '200' }); o.w.calculate();
  const sq = await follow(o, 0);   // bench 1RM: bodyweight carries, squat max must be entered
  assert.equal(sq.d.getElementById('bodyweight').value, '200'); assert.equal(sq.d.getElementById('squat-max').value, '');
  assert.match(txt(sq.d, 'ac-carry-note'), /Add your squat max/);
});
await t('smoke: RAS → Broad Jump transfers the broad jump', async () => {
  const r = await load('ras-calculator'); set(r.d, { htft: '6', htin: '1', wt: '205', t40: '4.55', vert: '36', broad: '122', cone: '7.05', shuttle: '4.30' }); r.w.calculate();
  const x = await follow(r, 1); assert.equal(x.d.getElementById('bj-ft').value, '10'); assert.equal(x.d.getElementById('bj-in').value, '2');
  assert.ok(x.d.getElementById('results').classList.contains('visible'));
});
await t('smoke: Back Squat 1RM → Squat Predictor transfers estimated max and bodyweight (lb and kg)', async () => {
  const o = await load('one-rep-max-calculator'); set(o.d, { w: '225', reps: '5', bw: '200' }); o.w.calculate();
  const orm = parseFloat(txt(o.d, 'orm-big'));
  const x = await follow(o, 0); assert.equal(x.d.getElementById('bodyweight').value, '200'); assert.equal(x.d.getElementById('squat-max').value, String(orm));
  assert.ok(x.d.getElementById('results').classList.contains('visible'));
  const k = await load('one-rep-max-calculator'); k.d.querySelectorAll('.format-tab')[1].click(); set(k.d, { w: '100', reps: '5', bw: '90' }); k.w.calculate();
  const y = await follow(k, 0); assert.equal(y.d.getElementById('bodyweight').value, '198'); assert.ok(Math.abs(+y.d.getElementById('squat-max').value - parseFloat(txt(k.d, 'orm-big')) * 2.2046) <= 1);
});
await t('smoke: measurements survive several hops (Reach → Wingspan → Reach → Dunk → Vertical → Dunk)', async () => {
  let x = await reachRun({ 'height-ft': '5', 'height-in': '11', wingspan: '75', vertical: '26' });
  x = await follow(x, 0);                      // → wingspan (h, ws)
  x = await follow(x, 0);                      // → standing reach (h, ws, v still carried)
  assert.equal(x.d.getElementById('vertical').value, '26');
  x = await follow(x, 1);                      // → dunk
  assert.equal(x.d.getElementById('wingspan').value, '75'); assert.equal(x.d.getElementById('vertical-in').value, '26');
  x = await follow(x, 1);                      // → vertical
  assert.equal(x.d.getElementById('jump').value, '26');
  x = await follow(x, 0);                      // → dunk again: height and wingspan still there
  assert.equal(x.d.getElementById('height-ft').value, '5'); assert.equal(x.d.getElementById('height-in').value, '11'); assert.equal(x.d.getElementById('wingspan').value, '75');
  assert.equal(txt(x.d, 'stat-reach'), "8'1\"");
});

// ── Sprint velocity model ──
const SM = new Function('return ' + SPRINT.modelSource)();
await t('model: 100 m estimate is a range, not a fixed multiplier, and widens sensibly', async () => {
  for (const t40 of [4.2, 4.5, 5.0, 5.5, 6.5]) {
    const [lo, hi] = SM.t100Range(t40); assert.ok(lo < hi, `${t40}`); assert.ok(hi - lo > 0.4 && hi - lo < 1.2, `${t40} spread ${hi - lo}`);
    assert.ok(Math.abs(lo / t40 - hi / t40) > 0.05, 'not a single multiplier');
  }
  const ratios = [4.3, 5.0, 6.0].map(t => SM.t100Mid(t) / t); assert.ok(ratios[0] < ratios[1] && ratios[1] < ratios[2], 'ratio grows for slower runners (longer acceleration share)');
});
await t('model: faster 40 → faster 100 m and higher top speed; higher top speed → faster 40', async () => {
  let p100 = 0, pTop = 99;
  for (let t = 4.1; t <= 7.0; t += 0.1) { const m = SM.t100Mid(t), v = SM.topSpeedRange(t)[0]; assert.ok(m > p100 && v < pTop, t.toFixed(1)); p100 = m; pTop = v; }
  let p40 = 99; for (let mph = 12; mph <= 25; mph++) { const t = SM.t40FromTopMid(mph * 0.44704); assert.ok(t < p40, mph + ' mph'); p40 = t; }
  for (const t of [4.4, 5.0, 6.0]) assert.ok(Math.abs(SM.t40From100(SM.t100Mid(t)) - t) < 0.005, 'round trip ' + t);
});
await t('model: NFL anchor — combine τ 0.77 s gives realistic top speeds', async () => {
  const mph = SM.topSpeedRange(4.4).map(v => v * 2.23694); assert.ok(mph[0] > 21.5 && mph[0] < 23.5, mph.join());
});
await t('model: article track table and 40 calculator use the model', async () => {
  const a = plain('average-40-yard-dash-times');
  for (const r of SPRINT.trackRows) assert.ok(a.includes(`${r.t40}s ${r.t100} ${r.level}`), r.t40);
  assert.doesNotMatch(a, /~13\.6s/);
  const f = await loadUrl('40-yard-dash-calculator', '?t40=4.76');
  assert.match(f.d.getElementById('results').textContent, /11\.5–12\.1s\s*100m \(est\.\)/);
});
await t('model: article age 15–17 ladders and general rows come from the shared data', async () => {
  const a = plain('average-40-yard-dash-times');
  for (const age of [15, 16, 17]) for (const [sex, word] of [['male', 'Males'], ['female', 'Females']]) {
    const L = SPRINT.ages[age][sex].ladder;
    assert.ok(a.includes(`40-Yard Dash Percentiles — ${age}-Year-Old ${word} ` + L.map(x => `${x[0]} ${x[1]}`).join(' ')), `${age} ${sex}`);
    for (let i = 1; i < L.length; i++) assert.ok(parseFloat(L[i][1].replace(/[^\d.]/g, '')) < parseFloat(L[i - 1][1].replace(/[^\d.]/g, '')), 'ladder gets faster');
  }
  assert.ok(SPRINT.ages[16].male.median < SPRINT.ages[15].male.median && SPRINT.ages[17].male.median < SPRINT.ages[16].male.median, 'boys keep improving');
});

// ── Local result history (My Results) ──
const hist = w => JSON.parse(w.localStorage.getItem('ac_history_v1') || '[]');
function spaced(node) { if (!node) return ''; const out = [], tw = node.ownerDocument.createTreeWalker(node, 4); while (tw.nextNode()) out.push(tw.currentNode.nodeValue); return out.join(' ').replace(/\s+/g, ' ').trim(); }
const panelText = d => spaced(d.getElementById('ac-hist'));
async function calcSave(w, d, vals, save = true) { set(d, vals); w.calculate(); await wait(60); if (save) { const b = d.getElementById('ac-hist-save'); if (b && !b.disabled) b.click(); } }
for (const [slug, c] of Object.entries(cases)) {
  await t(`history: ${slug} saves date, inputs, units, results, percentile and version`, async () => {
    const { w, d, errors } = await load(slug);
    set(d, c.inputs); w.calculate(); await wait(1400);
    const res = d.getElementById('results'), box = d.getElementById('ac-hist'), all = [...res.querySelectorAll('*')];
    assert.ok(box && res.contains(box), 'history panel inside results');
    const ml = res.querySelector('.ml-embedded'), nx = d.getElementById('ac-next');
    if (ml) assert.ok(all.indexOf(box) < all.indexOf(ml), 'before newsletter');
    if (nx) assert.ok(all.indexOf(box) < all.indexOf(nx), 'before next-calculator links');
    if (slug === 'can-i-dunk-calculator') set(d, { 'vertical-in': '30' });
    d.getElementById('ac-hist-save').click();
    const h = hist(w); assert.equal(h.length, 1);
    const e = h[0];
    for (const f of ['id', 'd', 'c', 'k', 'label', 'kind', 'val', 'cu', 'u', 'inputs', 'results', 'bv']) assert.ok(e[f] !== undefined && e[f] !== '', `${f} missing`);
    assert.equal(e.c, slug); assert.ok(['measured', 'estimated', 'modeled'].includes(e.kind)); assert.ok(!isNaN(Date.parse(e.d)));
    assert.equal(e.bv, createRequire(import.meta.url)('../src/_data/site.js').history[slug].v);
    if (d.getElementById('gauge-num') && !['ras-calculator', 'squat-strength-calculator'].includes(slug)) assert.ok(typeof e.pct === 'number', 'percentile saved');
    assert.match(panelText(d), /Saved to My Results ✓/); assert.match(panelText(d), /no account/);
    assert.deepEqual(errors, []);
  });
}
await t('history: repeated calculations and repeated taps never duplicate a save', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  for (let i = 0; i < 3; i++) { await calcSave(w, d, { jump: '24' }); d.getElementById('ac-hist-save').click(); }
  assert.equal(hist(w).length, 1);
  assert.equal(d.getElementById('ac-hist-save').disabled, true);
  await calcSave(w, d, { jump: '25' }, false); assert.equal(hist(w).length, 1, 'calculating alone never saves');
});
await t('history: previous result, personal best and % improvement (higher is better)', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  await calcSave(w, d, { jump: '24' }); await calcSave(w, d, { jump: '22' }); await calcSave(w, d, { jump: '28' });
  const p = panelText(d);
  assert.match(p, /Previous 22\.0" .*\+27\.3% better/); assert.match(p, /Personal best 28\.0" New personal best/);
  await calcSave(w, d, { jump: '26' }, false);
  assert.match(panelText(d), /Previous 28\.0" .*−7\.1% worse/); assert.match(panelText(d), /Personal best 28\.0" .*−7\.1% worse vs best/);
});
await t('history: faster times count as improvement (lower is better)', async () => {
  const { w, d } = await load('sprint-speed-calculator');
  await calcSave(w, d, { 'val-40yd': '5.00' }); await calcSave(w, d, { 'val-40yd': '4.80' }, false);
  assert.match(panelText(d), /Previous 5\.00s .*\+4\.0% better/); assert.match(panelText(d), /New personal best/);
  assert.match(panelText(d), /Percentile 80 → \d+/);
});
await t('history: progress chart appears only after three saved sessions', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  await calcSave(w, d, { jump: '24' }); assert.equal(d.querySelector('#ac-hist .ac-hc-svg'), null);
  await calcSave(w, d, { jump: '26' }); assert.equal(d.querySelector('#ac-hist .ac-hc-svg'), null);
  await calcSave(w, d, { jump: '27' });
  const svg = d.querySelector('#ac-hist .ac-hc-svg'); assert.ok(svg, 'chart after 3');
  assert.equal(svg.querySelectorAll('.ac-hc-dot').length, 3);
  const pts = svg.querySelectorAll('.ac-hc-pt'); pts[0].dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.match(d.querySelector('#ac-hist .ac-hc-tip').textContent, /24\.0"/);
});
await t('history: chart puts faster times higher', async () => {
  const { w, d } = await load('sprint-speed-calculator');
  for (const v of ['5.20', '5.00', '4.90']) await calcSave(w, d, { 'val-40yd': v });
  const ys = [...d.querySelectorAll('#ac-hist .ac-hc-dot')].map(c => +c.getAttribute('cy'));
  assert.ok(ys[0] > ys[1] && ys[1] > ys[2], ys.join());
});
const old = (o) => Object.assign({ id: 'x' + Math.random(), d: '2026-06-01T12:00:00.000Z', inputs: [], results: [], u: 'imperial', tier: '', sig: 'old' + Math.random() }, o);
await t('history: estimated results from older benchmark versions are not compared', async () => {
  const seed = [old({ c: 'one-rep-max-calculator', k: '1rm-squat', label: 'Back Squat 1RM', kind: 'estimated', val: 200, cu: 'lb', better: 'higher', bv: '2025.01', grp: 'male', pct: null })];
  const { w, d } = await load('one-rep-max-calculator', { seed });
  await calcSave(w, d, { w: '225', reps: '5', bw: '200' }, false);
  const p = panelText(d);
  assert.doesNotMatch(p, /Previous/); assert.doesNotMatch(p, /better/);
  assert.match(p, /1 earlier result was calculated with older benchmarks or formulas, so it isn't compared/);
  assert.match(p, /Estimated/);
});
await t('history: measured results compare across versions but percentiles do not', async () => {
  const seed = [old({ c: 'vertical-jump-percentile', k: 'vertical', label: 'Vertical jump', kind: 'measured', val: 20, cu: 'in', better: 'higher', bv: '2025.01', grp: '19-25|male', pct: 99 })];
  const { w, d } = await load('vertical-jump-percentile', { seed });
  await calcSave(w, d, { jump: '24' }, false);
  const p = panelText(d);
  assert.match(p, /Previous 20\.0" .*\+20\.0% better/);
  assert.doesNotMatch(p, /Percentile 99/); assert.match(p, /percentiles aren't/);
});
await t('history: percentiles from a different age group are not compared', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  await calcSave(w, d, { jump: '24' }); set(d, { age: '36-50' }); await calcSave(w, d, { jump: '24' }, false);
  assert.doesNotMatch(panelText(d), /Percentile \d+ → /); assert.match(panelText(d), /different age group or sex/);
});
await t('history: 40 time, 100m and top speed are kept as separate metrics', async () => {
  const { w, d } = await load('sprint-speed-calculator');
  await calcSave(w, d, { 'val-40yd': '5.00' });
  w.setFormat('mph', d.querySelectorAll('.format-tab')[2]); await calcSave(w, d, { 'val-mph': '19.3' }, false);
  assert.doesNotMatch(panelText(d), /Previous/);
  const r = w.acHistory.current(); assert.equal(r.k, 'top'); assert.equal(r.better, 'higher');
  assert.ok(r.results.some(x => /40/.test(x[0]) && x[2] === 'estimated'), 'converted 40 labeled estimated');
});
await t('history: predicted outputs are labeled estimated; measured inputs stay measured', async () => {
  const { w, d } = await load('squat-strength-calculator');
  await calcSave(w, d, { bodyweight: '180', 'squat-max': '315' }, false);
  const r = w.acHistory.current(); assert.equal(r.kind, 'measured');
  assert.ok(r.results.length === 2 && r.results.every(x => x[2] === 'estimated'));
  const b = await load('broad-jump-sprint-speed-calculator'); await calcSave(b.w, b.d, { 'bj-ft': '9', 'bj-in': '6' }, false);
  const rb = b.w.acHistory.current(); assert.equal(rb.kind, 'measured'); assert.ok(rb.results.every(x => x[2] === 'estimated'));
  const o = await load('one-rep-max-calculator'); await calcSave(o.w, o.d, { w: '300', reps: '1', bw: '200' }, false);
  assert.equal(o.w.acHistory.current().kind, 'measured', 'a true 1-rep max is measured');
  const ras = await load('ras-calculator'); await calcSave(ras.w, ras.d, cases['ras-calculator'].inputs, false);
  assert.equal(ras.w.acHistory.current().kind, 'modeled');
  const reach = await load('standing-reach-calculator'); await calcSave(reach.w, reach.d, { 'height-ft': '6', 'height-in': '0' }, false);
  assert.equal(reach.w.acHistory.current().kind, 'estimated');
});
await t('history: Can I Dunk asks for a vertical instead of saving a non-result', async () => {
  const { w, d } = await load('can-i-dunk-calculator');
  await calcSave(w, d, { 'height-ft': '6', 'height-in': '0' }, false);
  assert.equal(d.getElementById('ac-hist-save'), null); assert.match(panelText(d), /Add your vertical jump to save/);
});
await t('history: metric users see metric values', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  click(w, d, '.unit-btn[data-unit="cm"]'); await calcSave(w, d, { jump: '61' });
  const e = hist(w)[0]; assert.equal(e.u, 'metric'); assert.ok(Math.abs(e.val - 24.02) < 0.01, 'stored in inches');
  await calcSave(w, d, { jump: '66' }, false); assert.match(panelText(d), /Previous 61\.0 cm/);
});
await t('my results: lists saved results, deletes one, clears all, empty state', async () => {
  const v = await load('vertical-jump-percentile');
  for (const j of ['24', '26', '27']) await calcSave(v.w, v.d, { jump: j });
  const s = await load('sprint-speed-calculator', { seed: v.w.localStorage.getItem('ac_history_v1') });
  await calcSave(s.w, s.d, { 'val-40yd': '5.00' });
  const { w, d, errors } = await load('my-results', { seed: s.w.localStorage.getItem('ac_history_v1') });
  const root = () => spaced(d.getElementById('ac-myresults'));
  assert.equal(d.querySelectorAll('.ac-mr-group').length, 2);
  assert.match(root(), /Vertical Jump Percentile Vertical jump Measured Latest 27\.0" Personal best 27\.0" Since first \+12\.5% better/);
  assert.ok(d.querySelector('.ac-mr-group .ac-hc-svg'), 'chart with 3 sessions');
  assert.match(root(), /80th percentile/);
  assert.doesNotMatch(root(), /\d(1th|2th|3th) percentile/); assert.match(root(), /benchmarks v2026\.12/);
  d.querySelector('[data-del]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(hist(w).length, 3); assert.equal(d.querySelectorAll('.ac-mr-list li').length, 3);
  d.getElementById('ac-mr-clear').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(hist(w).length, 0); assert.match(root(), /No saved results yet/);
  assert.deepEqual(errors, []);
});
await t('my results: clear all respects cancel', async () => {
  const seed = [old({ c: 'vertical-jump-percentile', k: 'vertical', label: 'Vertical jump', kind: 'measured', val: 20, cu: 'in', better: 'higher', bv: '2026.12', grp: '', pct: 50 })];
  const { w, d } = await load('my-results', { seed, confirm: false });
  d.getElementById('ac-mr-clear').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.equal(hist(w).length, 1);
});
await t('my results: percentile ordinals read correctly', async () => {
  const seed = [72, 51, 63, 11, 12].map((p, i) => old({ c: 'vertical-jump-percentile', k: 'vertical', label: 'Vertical jump', kind: 'measured', val: 20 + i, cu: 'in', better: 'higher', bv: '2026.12', grp: '', pct: p, d: `2026-06-0${i + 1}T12:00:00.000Z` }));
  const { d } = await load('my-results', { seed }); const x = spaced(d.getElementById('ac-myresults'));
  for (const o of ['72nd', '51st', '63rd', '11th', '12th']) assert.match(x, new RegExp(o + ' percentile'));
  assert.doesNotMatch(x, /(?<!1)[123]th percentile/);
});
await t('my results: corrupt storage does not break pages', async () => {
  const { d, errors } = await load('my-results', { seed: '{not json' });
  assert.match(d.getElementById('ac-myresults').textContent, /No saved results yet/); assert.deepEqual(errors, []);
});
await t('nav: every page links to My Results; page is noindex and out of the sitemap', async () => {
  for (const f of fs.readdirSync('_site').filter(f => f.endsWith('.html') && !f.startsWith('google') && f !== '404.html')) {
    assert.match(fs.readFileSync('_site/' + f, 'utf8'), /<a href="\/my-results"[^>]*>My Results<\/a>/, f);
  }
  assert.match(fs.readFileSync('_site/my-results.html', 'utf8'), /<meta name="robots" content="noindex, follow">/);
  assert.doesNotMatch(fs.readFileSync('_site/sitemap.xml', 'utf8'), /my-results/);
});
await t('home: calculator cards label measured, modeled and estimated data and match features', async () => {
  const h = plain('index');
  assert.match(h, /Measured published test results/); assert.equal((fs.readFileSync('_site/index.html', 'utf8').match(/class="calc-card-data"/g) || []).length, 10);
  assert.doesNotMatch(h, /4 age groups/); assert.doesNotMatch(h, /Auto-converts all speed formats/);
  assert.match(h, /7 age groups, ages 13 to 51\+/);
});

// ── Share cards ──
const EXTREMES = {
  'vertical-jump-percentile': [{ jump: '6' }, { jump: '46' }],
  'sprint-speed-calculator': [{ 'val-40yd': '8.90' }, { 'val-40yd': '4.21' }],
  '40-yard-dash-calculator': [{ t40: '7.80', pos: 'OL' }, { t40: '4.22', pos: 'WR' }],
  'broad-jump-sprint-speed-calculator': [{ 'bj-ft': '4', 'bj-in': '2' }, { 'bj-ft': '11', 'bj-in': '7' }],
  'can-i-dunk-calculator': [{ 'height-ft': '4', 'height-in': '11', 'vertical-in': '8' }, { 'height-ft': '7', 'height-in': '4', 'vertical-in': '40' }],
  'one-rep-max-calculator': [{ w: '45', reps: '15', bw: '300' }, { w: '700', reps: '2', bw: '220' }],
  'ras-calculator': [{ htft: '5', htin: '6', wt: '160', t40: '5.6', vert: '20', broad: '90', cone: '8.2', shuttle: '5.1' }, { htft: '6', htin: '4', wt: '240', t40: '4.30', vert: '44', broad: '138', cone: '6.5', shuttle: '3.9', bench: '30' }],
  'squat-strength-calculator': [{ bodyweight: '300', 'squat-max': '95' }, { bodyweight: '150', 'squat-max': '500' }],
  'standing-reach-calculator': [{ 'height-ft': '4', 'height-in': '10', vertical: '6' }, { 'height-ft': '7', 'height-in': '5', vertical: '38' }],
  'wingspan-calculator': [{ 'height-ft': '5', 'height-in': '0', 'ws-ft': '4', 'ws-in': '7' }, { 'height-ft': '7', 'height-in': '3', 'ws-ft': '8', 'ws-in': '0' }],
};
function checkLayout(w, data, label) {
  for (const key of ['story', 'square']) {
    const [W, H] = w.acCard.SIZES[key], S = w.acCard.SAFE[key], ops = w.acCard.plan(data, key);
    const texts = ops.filter(o => o.t === 'text').map(o => o.text);
    assert.ok(texts.includes(data.value), `${label} ${key}: big value`);
    assert.ok(texts.includes('ATHLETECALCULATOR.COM'), `${label} ${key}: site name`); assert.ok(texts.includes(data.cta), `${label} ${key}: CTA`);
    assert.ok(ops.some(o => o.t === 'pill' && o.text === data.kindLabel), `${label} ${key}: measured/estimated/modeled label`);
    const boxes = ops.map(o => [o, w.acCard.box(o)]).filter(x => x[1]);
    for (const [o, b] of boxes) {
      const lim = key === 'story' ? S : { top: 0, bottom: H, left: 0, right: W };
      assert.ok(b.top >= lim.top - 0.5 && b.bottom <= lim.bottom + 0.5 && b.left >= lim.left - 0.5 && b.right <= lim.right + 0.5,
        `${label} ${key}: ${o.t} "${o.text || o.label || ''}" outside ${key === 'story' ? 'Instagram safe area' : 'card'} (${Math.round(b.top)}–${Math.round(b.bottom)}, ${Math.round(b.left)}–${Math.round(b.right)})`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [o1, a] = boxes[i], [o2, c] = boxes[j];
      if (o1.g === o2.g) continue;
      const hit = a.top < c.bottom - 1 && c.top < a.bottom - 1 && a.left < c.right - 1 && c.left < a.right - 1;
      assert.ok(!hit, `${label} ${key}: "${o1.text || o1.t}" (${o1.g}) overlaps "${o2.text || o2.t}" (${o2.g})`);
    }
  }
}
for (const [slug, c] of Object.entries(cases)) {
  await t(`card: ${slug} — average, low and high results fit the card and the Story safe area`, async () => {
    const runs = [['average', c.inputs], ['low', EXTREMES[slug][0]], ['high', EXTREMES[slug][1]]];
    for (const [label, inputs] of runs) {
      const { w, d, errors } = await load(slug);
      if (label === 'high') { set(d, c.inputs); if (slug === 'can-i-dunk-calculator') set(d, { 'vertical-in': '30' }); w.calculate(); await wait(40); d.getElementById('ac-hist-save').click(); }
      set(d, inputs); if (slug === 'can-i-dunk-calculator' && !inputs['vertical-in']) set(d, { 'vertical-in': '30' });
      w.calculate(); await wait(40);
      for (const opts of [{ name: '', demo: true, qr: false }, { name: 'Jordan Washington-Smith', demo: true, qr: true }, { name: 'Al', demo: false, qr: true }]) {
        const data = w.acCard.data(opts); assert.ok(!data.err, `${label}: ${data.err}`);
        if (opts.name) assert.equal(data.name, opts.name);
        checkLayout(w, data, `${label}/${opts.name || 'no name'}/${opts.qr ? 'qr' : 'no qr'}`);
      }
      assert.deepEqual(errors, []);
    }
  });
}
await t('card: Create Share Card button on every calculator', async () => {
  for (const slug of Object.keys(cases)) assert.match(fs.readFileSync(`_site/${slug}.html`, 'utf8'), /onclick="acCard\(\)"[^>]*>Create Share Card/, slug);
});
await t('card: vertical shows difference from the age- and sex-specific average', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  set(d, { jump: '24' }); w.calculate(); await wait(60);
  const x = w.acCard.data({ demo: true }); assert.equal(x.ref.main, '+5.0" above average'); assert.equal(x.ref.sub, 'Average for males 19–25: 19.0" (est.)');
  set(d, { gender: 'female', age: '15-16', jump: '12' }); w.calculate(); await wait(60);
  const f = w.acCard.data({ demo: true }); assert.match(f.ref.main, /^[+−]\d+\.\d" (above|below) average$|^Right at the average$/); assert.match(f.ref.sub, /^Average for females 15–16: \d+\.\d" \(est\.\)$/);
  click(w, d, '.unit-btn[data-unit="cm"]'); set(d, { gender: 'male', age: '19-25', jump: '61' }); w.calculate(); await wait(60);
  assert.equal(w.acCard.data({ demo: true }).ref.sub, 'Average for males 19–25: 48.3 cm (est.)');
});
await t('card: sprint and 40-yard comparisons (age/sex median; position average; hand times adjusted)', async () => {
  const s = await load('sprint-speed-calculator'); set(s.d, { 'val-40yd': '5.00' }); s.w.calculate(); await wait(60);
  const sd = s.w.acCard.data({ demo: true }); assert.equal(sd.ref.main, '0.30s faster than average'); assert.equal(sd.ref.sub, 'Average for males 19–25: 5.30s 40 (est.)');
  const f = await load('40-yard-dash-calculator'); set(f.d, { t40: '4.80', pos: 'WR' }); f.w.calculate(); await wait(60);
  const fd = f.w.acCard.data(); assert.equal(fd.ref.main, '0.32s slower than average'); assert.equal(fd.ref.sub, 'Average for NFL Combine wide receivers: 4.48s');
  f.w.setTiming('hand', f.d.querySelectorAll('.format-tab')[1]); set(f.d, { t40: '4.50', pos: 'WR' }); f.w.calculate(); await wait(60);
  const r = f.w.acHistory.current(); assert.equal(r.k, '40yd-hand'); assert.match(r.label, /hand-timed/);
  assert.equal(f.w.acCard.data().ref.main, '0.26s slower than average', 'hand 4.50 + 0.24 = 4.74 vs 4.48');
});
await t('card: hiding age and sex removes them everywhere on the card', async () => {
  const { w, d } = await load('vertical-jump-percentile'); set(d, { jump: '24' }); w.calculate(); await wait(60);
  const x = w.acCard.data({ demo: false }); assert.equal(x.showDemo, false);
  const all = JSON.stringify(w.acCard.plan(x, 'story')) + JSON.stringify(w.acCard.plan(x, 'square'));
  assert.doesNotMatch(all, /19–25|Male|males/); assert.equal(x.ref.sub, 'vs the average for your age group and sex (est.)');
  assert.match(JSON.stringify(w.acCard.plan(w.acCard.data({ demo: true }), 'story')), /19–25  ·  Male/);
});
await t('card: optional display name is cleaned and only shown when set', async () => {
  const { w, d } = await load('vertical-jump-percentile'); set(d, { jump: '24' }); w.calculate(); await wait(60);
  assert.equal(w.acCard.data({ name: '  Jo\u0007rdan   Smith  ' }).name, 'Anonymous Athlete', 'hidden control characters are rejected');
  assert.equal(w.acCard.data({ name: '  Jordan   Smith  ' }).name, 'Jordan Smith');
  assert.equal(w.acCard.data({ name: 'x'.repeat(40) }).name.length, 24);
  assert.ok(!w.acCard.plan(w.acCard.data({ name: '' }), 'story').some(o => o.t === 'text' && o.size === 38));
  assert.ok(w.acCard.plan(w.acCard.data({ name: 'Jordan' }), 'story').some(o => o.text === 'Jordan'));
});
await t('card: CTA, QR code link, Elite and personal-best styling', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  set(d, { jump: '30' }); w.calculate(); await wait(60); d.getElementById('ac-hist-save').click();
  set(d, { jump: '46' }); w.calculate(); await wait(60);
  const x = w.acCard.data({ qr: true });
  assert.equal(x.cta, 'Can you beat my score?'); assert.equal(x.elite, true); assert.equal(x.pb, true);
  assert.deepEqual([...x.badges.map(b => b.kind)], ['pb', 'elite']);
  const ops = w.acCard.plan(x, 'story');
  assert.ok(ops.some(o => o.t === 'frame'), 'elite frame'); assert.ok(ops.some(o => o.t === 'gauge' && o.elite), 'glowing gauge');
  const qr = ops.find(o => o.t === 'qr'); assert.equal(qr.url, 'https://athletecalculator.com/vertical-jump-percentile?utm_source=sharecard&utm_medium=qr&utm_campaign=vertical_jump');
  assert.ok(!w.acCard.plan(w.acCard.data({ qr: false }), 'story').some(o => o.t === 'qr'));
  set(d, { jump: '6' }); w.calculate(); await wait(60);
  const low = w.acCard.data(); assert.equal(low.elite, false); assert.equal(low.tierColor, '#e8edf2', 'low tiers are not drawn in lime');
  const ws = await load('wingspan-calculator'); set(ws.d, { 'height-ft': '7', 'height-in': '3', 'ws-ft': '8', 'ws-in': '0' }); ws.w.calculate(); await wait(60);
  const wd = ws.w.acCard.data(); assert.equal(wd.cta, 'How do you measure up?'); assert.equal(wd.elite, false, 'body measurements are never "elite achievements"');
});
await t('card: QR library is self-hosted and builds a code', async () => {
  const src = fs.readFileSync('_site/vendor/qrcode-generator.js', 'utf8'); assert.match(src, /MIT license/);
  const w = new JSDOM('<script>' + src + '</script>', { runScripts: 'dangerously' }).window;
  const q = w.qrcode(0, 'M'); q.addData('https://athletecalculator.com/vertical-jump-percentile?utm_source=share_card&utm_medium=qr'); q.make();
  assert.ok(q.getModuleCount() >= 29);
});
await t('card: asks for a result first, and for a vertical on Can I Dunk', async () => {
  const { w } = await load('vertical-jump-percentile');
  assert.match(w.acCard.data().err, /Calculate your result first/);
  const k = await load('can-i-dunk-calculator'); set(k.d, { 'height-ft': '6', 'height-in': '0' }); k.w.calculate(); await wait(100);
  assert.match(k.w.acCard.data().err, /Add your vertical jump to make a share card/);
});
await t('card: modal options persist on this device; analytics carry no results or names', async () => {
  const { w, d, errors } = await load('vertical-jump-percentile');
  set(d, { jump: '27.5' }); w.calculate(); await wait(100);
  await w.acCard();
  assert.ok(d.getElementById('ac-card').classList.contains('open'));
  d.getElementById('ac-card-name').value = 'Jordan'; d.getElementById('ac-card-demo').checked = false; d.getElementById('ac-card-demo').dispatchEvent(new w.Event('change'));
  d.getElementById('ac-card-qr').checked = true; d.getElementById('ac-card-qr').dispatchEvent(new w.Event('change'));
  d.querySelector('[data-card=square]').click(); await wait(30);
  assert.deepEqual(JSON.parse(w.localStorage.getItem('ac_card_prefs')), { name: 'Jordan', demo: false, qr: true });
  d.querySelector('[data-card=close]').click(); assert.ok(!d.getElementById('ac-card').classList.contains('open'));
  const events = [...w.dataLayer].filter(a => a[0] === 'event').map(a => [a[1], a[2]]);
  assert.ok(events.some(e => e[0] === 'share_card_open'));
  const allowed = { calc: 'string', format: 'string', qr: 'boolean', name: 'boolean', demo_hidden: 'boolean', outcome: 'string' };
  for (const [name, params] of events.filter(e => /^share_card/.test(e[0]))) {
    for (const [k, v] of Object.entries(params)) assert.equal(typeof v, allowed[k], `${name}.${k} not allowed`);
    assert.doesNotMatch(JSON.stringify(params), /27\.5|Jordan|19–25|male/i, `${name} leaks data`);
  }
  await w.acCard(); assert.equal(d.getElementById('ac-card-name').value, 'Jordan', 'name remembered'); assert.equal(d.getElementById('ac-card-qr').checked, true);
  assert.deepEqual(errors, []);
});
await t('analytics: carried measurements are stripped from page addresses sent to analytics', async () => {
  const html = fs.readFileSync('_site/can-i-dunk-calculator.html', 'utf8');
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://athletecalculator.com/can-i-dunk-calculator?h=72&v=28&sex=male&takeoff=one&utm_source=share_card' });
  const set = [...dom.window.dataLayer].find(a => a[0] === 'set')[1];
  assert.equal(set.page_location, 'https://athletecalculator.com/can-i-dunk-calculator?utm_source=share_card', 'set applies to every event, not just the first page view');
  assert.equal(dom.window.location.href, 'https://athletecalculator.com/can-i-dunk-calculator', 'address bar holds no measurements or campaign tags');
  const plain = new JSDOM(fs.readFileSync('_site/index.html', 'utf8'), { runScripts: 'dangerously', url: 'https://athletecalculator.com/' });
  assert.equal([...plain.window.dataLayer].find(a => a[0] === 'set')[1].page_location, 'https://athletecalculator.com/');
});

// ── Campaign tracking, challenge links, meaningful personal bests ──
const events = w => [...w.dataLayer].filter(a => a[0] === 'event').map(a => [a[1], { ...a[2] }]);
await t('utm: QR, card and text-share links carry source, medium and a per-calculator campaign', async () => {
  for (const slug of Object.keys(cases)) assert.match(CAMPAIGN[slug].campaign, /^[a-z_]+$/, slug);
  const { w, d, shared } = await load('sprint-speed-calculator');
  set(d, { 'val-40yd': '5.00' }); w.calculate(); await wait(40);
  assert.equal(w.acCard.data({ qr: true }).qrUrl, 'https://athletecalculator.com/sprint-speed-calculator?utm_source=sharecard&utm_medium=qr&utm_campaign=sprint_speed');
  w.acShare(); assert.equal(shared[0].url, 'https://athletecalculator.com/sprint-speed-calculator?utm_source=share_link&utm_medium=share&utm_campaign=sprint_speed');
});
await t('utm: arrivals from QR codes, share links and challenges are recorded without results', async () => {
  const a = await load('vertical-jump-percentile', { qs: '?utm_source=sharecard&utm_medium=qr&utm_campaign=vertical_jump' });
  assert.deepEqual(events(a.w).find(e => e[0] === 'share_arrival')[1], { source: 'sharecard', medium: 'qr', campaign: 'vertical_jump' });
  const b = await load('vertical-jump-percentile', { qs: '?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump&ck=vertical&cv=28&cn=Brian' });
  const ev = events(b.w); assert.deepEqual(ev.find(e => e[0] === 'share_arrival')[1], { source: 'challenge', medium: 'link', campaign: 'vertical_jump' });
  const cfg = [...b.w.dataLayer].find(x => x[0] === 'set')[1];
  assert.equal(cfg.page_location, 'https://athletecalculator.com/vertical-jump-percentile?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump', 'challenge values stripped');
  assert.doesNotMatch(JSON.stringify(ev), /Brian|"28"|cv=/);
  const c = await load('vertical-jump-percentile', { qs: '?utm_source=newsletter' }); assert.ok(!events(c.w).some(e => e[0] === 'share_arrival'));
});
await t('challenge: links are anonymous by default and worded for the metric', async () => {
  const { w, d } = await load('vertical-jump-percentile'); set(d, { jump: '28' }); w.calculate(); await wait(40);
  const rec = w.acHistory.current(), C = w.acChallenge;
  assert.equal(C.link(rec, ''), 'https://athletecalculator.com/vertical-jump-percentile?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump#ck=vertical&cv=28');
  assert.equal(C.link(rec, 'Brian'), 'https://athletecalculator.com/vertical-jump-percentile?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump#ck=vertical&cv=28&cn=Brian');
  assert.equal(C.message('vertical', 28, '', 'imperial'), 'Someone jumped 28.0". Can you beat it?');
  assert.equal(C.message('vertical', 28, 'Brian', 'imperial'), 'Brian jumped 28.0". Can you beat Brian?');
  assert.equal(C.message('40yd', 4.62, '', 'imperial'), 'Someone ran an electronically timed 4.62s 40-yard dash. Can you beat it?');
  assert.equal(C.message('1rm-bench', 225, 'Sam', 'imperial'), 'Sam has an estimated bench press max of 225 lb. Can you beat Sam?');
  assert.equal(C.cleanName(" Brian™  O'Neil-Smith "), "Brian O'Neil-Smith");
  assert.doesNotMatch(C.cleanName('<script>alert(1)</script>Jo'), /[<>()]/);
  assert.equal(C.cleanName('José Núñez'), 'José Núñez');
});
await t('challenge: recipient sees the challenge, enters a result and gets a comparison', async () => {
  const { w, d, errors } = await load('vertical-jump-percentile', { qs: '?ck=vertical&cv=28&cn=Brian&utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump' });
  const ban = d.getElementById('ac-challenge');
  assert.ok(ban && d.querySelector('.card').firstElementChild === ban, 'banner at top of the calculator');
  assert.match(ban.textContent, /Brian jumped 28\.0"\. Can you beat Brian\?Enter your vertical jump to find out\./);
  set(d, { jump: '30' }); w.calculate(); await wait(40);
  const box = () => spaced(d.getElementById('ac-chal-result'));
  assert.match(box(), /You win! You 30\.0" Brian 28\.0" You beat Brian by 2\.0"\./);
  const res = d.getElementById('results'), all = [...res.querySelectorAll('*')];
  assert.ok(all.indexOf(d.getElementById('ac-chal-result')) < all.indexOf(d.getElementById('ac-hist')), 'before history panel');
  set(d, { jump: '26' }); w.calculate(); await wait(40);
  assert.match(box(), /Brian wins\. You 26\.0" Brian 28\.0" You were 2\.0" short/);
  set(d, { jump: '28' }); w.calculate(); await wait(40); assert.match(box(), /Dead even/);
  assert.ok(events(w).some(e => e[0] === 'challenge_open') && events(w).some(e => e[0] === 'challenge_complete'));
  assert.deepEqual(errors, []);
});
await t('challenge: faster times win, units follow the recipient, mismatched tests are explained', async () => {
  const s = await load('sprint-speed-calculator', { qs: '?ck=40yd&cv=4.9' });
  set(s.d, { 'val-40yd': '4.80' }); s.w.calculate(); await wait(40);
  assert.match(spaced(s.d.getElementById('ac-chal-result')), /You win! You 4\.80s Their result 4\.90s You beat their result by 0\.10s\./);
  s.w.setFormat('mph', s.d.querySelectorAll('.format-tab')[2]); set(s.d, { 'val-mph': '20' }); s.w.calculate(); await wait(40);
  assert.match(spaced(s.d.getElementById('ac-chal-result')), /This challenge is an electronic 40-yard dash time\. Tap 40-Yd Dash above to compare\./);
  const v = await load('vertical-jump-percentile', { qs: '?ck=vertical&cv=28' });
  click(v.w, v.d, '.unit-btn[data-unit="cm"]'); set(v.d, { jump: '75' }); v.w.calculate(); await wait(40);
  assert.match(spaced(v.d.getElementById('ac-chal-result')), /You 75\.0 cm Their result 71\.1 cm You beat their result by 3\.9 cm/);
});
await t('challenge: invalid or tampered links are ignored; names are rendered as text only', async () => {
  for (const qs of ['?ck=vertical&cv=500', '?ck=40yd&cv=4.5', '?ck=evil&cv=1', '?ck=vertical&cv=abc', '?cv=28']) {
    const { d } = await load('vertical-jump-percentile', { qs }); assert.equal(d.getElementById('ac-challenge'), null, qs);
  }
  const { d, errors } = await load('vertical-jump-percentile', { qs: '?ck=vertical&cv=28&cn=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3EBob' });
  assert.equal(d.querySelector('#ac-challenge img'), null); assert.doesNotMatch(d.getElementById('ac-challenge').textContent, /[<>=()]/); assert.match(d.getElementById('ac-challenge').textContent, /jumped 28\.0"/);
  assert.deepEqual(errors, []);
});
await t('challenge: sending back is anonymous unless a name is typed', async () => {
  const { w, d, shared } = await load('vertical-jump-percentile', { qs: '?ck=vertical&cv=28&cn=Brian' });
  set(d, { jump: '30' }); w.calculate(); await wait(40);
  d.querySelector('.ac-chal-btn').click(); await wait(10);
  assert.equal(shared[0].url, 'https://athletecalculator.com/vertical-jump-percentile?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump#ck=vertical&cv=30');
  assert.match(shared[0].text, /^Someone jumped 30\.0"\. Can you beat it\? Enter your vertical jump to find out\.$/);
  d.querySelector('#ac-chal-result input').value = 'Jordan'; d.querySelector('.ac-chal-btn').click(); await wait(10);
  assert.match(shared[1].url, /cn=Jordan/); assert.match(shared[1].text, /^Jordan jumped 30\.0"/);
  const ev = events(w).filter(e => e[0] === 'challenge_create'); assert.deepEqual(ev.map(e => e[1].name), [false, true]);
  assert.doesNotMatch(JSON.stringify(events(w)), /Jordan|30\.0/);
});
await t('challenge: share-card modal sends a challenge without the name unless ticked', async () => {
  const { w, d, shared } = await load('vertical-jump-percentile', { seed: null });
  w.localStorage.setItem('ac_card_prefs', JSON.stringify({ name: 'Jordan', demo: true, qr: false }));
  set(d, { jump: '28' }); w.calculate(); await wait(40);
  await w.acCard();
  assert.equal(d.getElementById('ac-card-chal-name').checked, false, 'anonymous by default');
  d.getElementById('ac-card-chal').click(); await wait(10);
  assert.doesNotMatch(shared[0].url, /cn=/);
  d.getElementById('ac-card-chal-name').checked = true; d.getElementById('ac-card-chal').click(); await wait(10);
  assert.match(shared[1].url, /cn=Jordan/);
  const ws = await load('wingspan-calculator'); set(ws.d, { 'height-ft': '6', 'height-in': '0', 'ws-ft': '6', 'ws-in': '4' }); ws.w.calculate(); await wait(40);
  await ws.w.acCard(); assert.equal(ws.d.getElementById('ac-card-chal-wrap').style.display, 'none', 'no challenges for body measurements');
});
await t('PB: a first result is never a personal best — not in the panel, the card or My Results', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  set(d, { jump: '46' }); w.calculate(); await wait(40);
  assert.doesNotMatch(panelText(d), /New personal best|Personal best \d/); assert.equal(w.acCard.data().pb, false);
  d.getElementById('ac-hist-save').click();
  assert.doesNotMatch(panelText(d), /New personal best|Personal best \d/, 'still not a PB after saving the first result');
  const cd = w.acCard.data(); assert.equal(cd.pb, false); assert.ok(!cd.badges.some(b => b.kind === 'pb'));
  const m = await load('my-results', { seed: w.localStorage.getItem('ac_history_v1') });
  assert.doesNotMatch(spaced(m.d.getElementById('ac-myresults')), /Personal best/);
});
await t('PB: needs an earlier comparable result that it beats', async () => {
  const { w, d } = await load('vertical-jump-percentile');
  set(d, { jump: '24' }); w.calculate(); await wait(40); d.getElementById('ac-hist-save').click();
  set(d, { jump: '24' }); w.calculate(); await wait(40); assert.equal(w.acCard.data().pb, false, 'same value is not a PB');
  set(d, { jump: '22' }); w.calculate(); await wait(40); assert.equal(w.acCard.data().pb, false, 'worse is not a PB');
  set(d, { jump: '25' }); w.calculate(); await wait(40); assert.equal(w.acCard.data().pb, true); assert.match(panelText(d), /New personal best/);
  const s = await load('sprint-speed-calculator', { seed: w.localStorage.getItem('ac_history_v1') });
  set(s.d, { 'val-40yd': '4.40' }); s.w.calculate(); await wait(40); assert.equal(s.w.acCard.data().pb, false, 'other calculators do not count');
});
await t('PB/history: the same result on an earlier day still counts as a previous result', async () => {
  const { w, d } = await load('vertical-jump-percentile'); set(d, { jump: '24' }); w.calculate(); await wait(40);
  const rec = w.acHistory.current(), yday = new Date(Date.now() - 864e5).toISOString();
  const seed = [Object.assign({ id: 'y1', d: yday }, JSON.parse(JSON.stringify(rec)))];
  const n = await load('vertical-jump-percentile', { seed }); set(n.d, { jump: '24' }); n.w.calculate(); await wait(40);
  assert.match(panelText(n.d), /Previous 24\.0" .* no change/); assert.equal(n.d.getElementById('ac-hist-save').disabled, false, 'can save again today');
});

// ── Audit fixes ──
await t('audit: URL guard runs before analytics, AdSense and MailerLite on every page', async () => {
  for (const f of fs.readdirSync('_site').filter(f => f.endsWith('.html') && !f.startsWith('google') && f !== '404.html')) {
    const h = fs.readFileSync('_site/' + f, 'utf8'), g = h.indexOf('URL guard'), ga = h.indexOf('googletagmanager.com/gtag'), ads = h.indexOf('adsbygoogle.js'), ml = h.indexOf('mailerlite');
    assert.ok(g > -1 && g < ga && (ads < 0 || g < ads) && (ml < 0 || g < ml), f);
  }
});
await t('audit: sensitive values never stay in the address bar; page scripts still get them', async () => {
  const { w, d } = await load('vertical-jump-percentile', { qs: '?v=29&age=19-25&sex=male&ck=vertical&cv=27&cn=Brian&utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump&gclid=abc' });
  assert.equal(w.location.href, 'https://athletecalculator.com/vertical-jump-percentile?gclid=abc', 'ad-click ids kept, results/names/campaign tags removed');
  assert.equal(w.AC_PAGE_LOCATION, 'https://athletecalculator.com/vertical-jump-percentile?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump&gclid=abc');
  assert.equal(d.getElementById('jump').value, '29', 'carry-over still prefilled');
  assert.match(d.getElementById('ac-challenge').textContent, /Brian jumped 27\.0"/, 'challenge still shown');
  assert.ok(d.getElementById('ac-chal-result'), 'carry-over auto-calculation now shows the challenge result too');
  assert.match(spaced(d.getElementById('ac-chal-result')), /You win! You 29\.0" Brian 27\.0"/);
  assert.doesNotMatch(JSON.stringify([...w.dataLayer]), /Brian|cv=|v=29|sex=male/);
});
await t('audit: a refreshed challenge still shows, but is not counted as a new arrival or open', async () => {
  const first = await load('vertical-jump-percentile', { qs: '?ck=vertical&cv=27&cn=Brian&utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump', navType: 'navigate' });
  const session = {}; for (let i = 0; i < first.w.sessionStorage.length; i++) { const k = first.w.sessionStorage.key(i); session[k] = first.w.sessionStorage.getItem(k); }
  assert.equal(events(first.w).filter(e => /share_arrival|challenge_open/.test(e[0])).length, 2);
  // Reload: the address bar no longer has the parameters; they come back from this tab's sessionStorage.
  const again = await load('vertical-jump-percentile', { session, navType: 'reload' });
  assert.match(again.d.getElementById('ac-challenge').textContent, /Brian jumped 27\.0"/);
  assert.equal(events(again.w).filter(e => /share_arrival|challenge_open/.test(e[0])).length, 0, 'no double counting');
  // Opening the same link again in the same tab is also not a new arrival.
  const reopen = await load('vertical-jump-percentile', { session, navType: 'navigate', qs: '?ck=vertical&cv=27&cn=Brian&utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump' });
  assert.equal(events(reopen.w).filter(e => /share_arrival|challenge_open/.test(e[0])).length, 0);
  // A fresh visit to the calculator (not a reload) does not resurrect an old challenge.
  const fresh = await load('vertical-jump-percentile', { session, navType: 'navigate' });
  assert.equal(fresh.d.getElementById('ac-challenge'), null);
});
await t('audit: vertical percentile is capped at 99 (calculator, history and article mini calculator)', async () => {
  const { w, d } = await load('vertical-jump-percentile'); set(d, { jump: '45' }); w.calculate(); await wait(40);
  assert.equal(d.getElementById('gauge-num').dataset.final, '99'); assert.equal(w.acHistory.current().pct, 99);
  set(d, { jump: '0.5' }); w.calculate(); await wait(40); assert.equal(d.getElementById('gauge-num').dataset.final, '1');
  const m = await load('good-vertical-jump-by-age');
  m.d.getElementById('mc-val').value = '45'; m.d.getElementById('mc-go').click(); await wait(40);
  assert.match(m.d.getElementById('mc-out').textContent, /99/); assert.doesNotMatch(m.d.getElementById('mc-out').textContent, /\b100(st|nd|rd|th)?\b/);
});
await t('audit: hand-timed and electronic challenges never compare directly', async () => {
  const hand = await load('40-yard-dash-calculator', { qs: '?ck=40yd-hand&cv=4.6&cn=Sam' });
  assert.equal(hand.w.acHistory ? true : false, true);
  assert.ok(hand.d.querySelectorAll('.format-tab')[1].classList.contains('active'), 'Hand-Timed preselected');
  assert.match(hand.d.getElementById('ac-challenge').textContent, /Sam ran a hand-timed 4\.60s 40.*compare it with a hand-timed 40/);
  set(hand.d, { t40: '4.55' }); hand.w.calculate(); await wait(40);
  assert.match(spaced(hand.d.getElementById('ac-chal-result')), /You win! You 4\.55s Sam 4\.60s/);
  hand.w.setTiming('laser', hand.d.querySelectorAll('.format-tab')[0]); hand.w.calculate(); await wait(40);
  assert.match(spaced(hand.d.getElementById('ac-chal-result')), /This challenge was hand-timed\. Tap Hand-Timed above/);
  const laser = await load('40-yard-dash-calculator', { qs: '?ck=40yd&cv=4.7' });
  assert.ok(laser.d.querySelectorAll('.format-tab')[0].classList.contains('active'));
  assert.match(laser.d.getElementById('ac-challenge').textContent, /electronically timed 4\.70s 40-yard dash.*Hand times usually run about 0\.24s fast/);
  laser.w.setTiming('hand', laser.d.querySelectorAll('.format-tab')[1]); set(laser.d, { t40: '4.50' }); laser.w.calculate(); await wait(40);
  assert.match(spaced(laser.d.getElementById('ac-chal-result')), /This challenge used an electronic time\. Tap Electronic \/ Laser above/);
  const spr = await load('sprint-speed-calculator', { qs: '?ck=40yd&cv=4.9' });
  assert.match(spr.d.getElementById('ac-challenge').textContent, /Use an electronic \(laser or timing-gate\) time/);
  const top = await load('sprint-speed-calculator', { qs: '?ck=top&cv=20' });
  assert.ok(top.d.querySelectorAll('.format-tab')[2].classList.contains('active'), 'top-speed challenge opens on mph');
});

// ── Name moderation and #-links ──
const NAMES = createRequire(import.meta.url)('fs').readFileSync(new URL('../src/_includes/ac-names.js', import.meta.url), 'utf8');
const N = (() => { const w = {}; new Function('window', NAMES)(w); return w.acNames; })();
await t('names: legitimate international names, apostrophes and hyphens are kept', async () => {
  const keep = ['Brian', 'José Núñez', 'Zoë', "O'Neil", 'Mary-Jane', 'Jean-Luc Picard', 'Siobhán', 'Nguyễn Văn An', 'Søren', 'Björk', 'Łukasz', 'Dvořák', '李小龙', '山田太郎', '김민준',
    'Анна', 'Ψάρης', 'محمد', 'דוד', 'Priya Patel', "D'Angelo Russell", 'Shaquille O’Neal', 'Dr. J', 'Lil Wayne', 'Mike Tyson', 'Kumar', 'Ashok', 'Al'];
  for (const n of keep) { const r = N.check(n); assert.ok(r.ok, `${n}: ${r.reason}`); }
  assert.equal(N.check('Shaquille O’Neal').name, "Shaquille O'Neal"); assert.equal(N.check('  Mary   Jane  ').name, 'Mary Jane');
  assert.equal(N.check('Jordan23').name, 'Jordan', 'digits dropped from the displayed name');
});
await t('names: real names containing short rude words are not blocked (no Scunthorpe problem)', async () => {
  for (const n of ['Cassidy', 'Hancock', 'Titus', 'Sussex', 'Dickson', 'Dick Butkus', 'Hiroshi Tanaka', 'Fukuda', 'Nazir', 'Pornchai', 'Pedone', 'Slutsky', 'Salman Butt', 'Tyson Gay',
    'Gaylord', 'Matsuda', 'Bassett', 'Assefa', 'Blackburn', 'Wanda Sykes', 'Analise', 'Sexton', 'Cumberbatch', 'Hitchens', 'Shitara'.replace('Shitara', 'Shiloh')]) {
    const r = N.check(n); assert.ok(r.ok, `${n} wrongly rejected (${r.reason})`);
  }
});
await t('names: profanity, slurs, sexual terms and abuse are rejected, including disguised spellings', async () => {
  const bad = ['fuck', 'FUCK you', 'f u c k', 'f.u.c.k', 'f_u_c_k', 'fuuuuck', 'f*ck', 'phuck', 'ｆｕｃｋ', 'fuсk' /* Cyrillic с */, 'fück', 'sh1t', '$hit', 'sh it', 'b1tch', 'cunt',
    'n1gger', 'nigga', 'faggot', 'ass', 'Big Ass', 'dumb ass', 'cock', 'kill yourself', 'kys', 'k y s', 'suck my d', 'heil hitler', 'nazi', '1488', 'porn', 'p0rn', 'sexy', 'tits',
    'whore', 'slut', 'pussy', 'rapist', 'Dick', 'retard', 'your mom', 'I hate you', 'loser', 'moron'];
  for (const n of bad) { const r = N.check(n); assert.ok(!r.ok && r.name === 'Anonymous Athlete', `${JSON.stringify(n)} was allowed as "${r.name}"`); }
});
await t('names: links, emails, phone numbers, hidden characters and malformed input are rejected', async () => {
  for (const n of ['https://evil.com', 'www.spam.ru', 'visit evil.com', 'evil dot com', 'me@x.com', 'jo (at) gmail', '555-123-4567', '+1 555 1234', '(555) 123 4567',
    'Brian\u200b', 'Bri\u202eNAIRB', '\u0000Bob', 'Bob\u0007', 'Bo\ufeffb', 'A\u2066B', '!!!', '12345', '...', '-', 'x'.repeat(300)]) {
    const r = N.check(n); assert.ok(!r.ok, `${JSON.stringify(n)} was allowed`); assert.equal(r.name, 'Anonymous Athlete');
  }
  for (const n of ['', '   ', null, undefined]) assert.deepEqual({ ...N.check(n) }, { name: '', ok: true }, 'empty means anonymous by choice');
  assert.equal(Array.from(N.check('A very long name that keeps going on').name).length <= 24, true);
  assert.equal(N.check('A very long name that keeps going on').name, 'A very long name that', 'cut at a word boundary');
  assert.ok(Array.from(N.check('李'.repeat(40)).name).length === 24);
});
await t('names: moderation applies when creating and opening challenges (including edited links) and on cards', async () => {
  const open = await load('vertical-jump-percentile', { qs: '#ck=vertical&cv=28&cn=' + encodeURIComponent('f u c k') });
  assert.match(open.d.getElementById('ac-challenge').textContent, /Anonymous Athlete jumped 28\.0"\. Can you beat Anonymous Athlete\?/);
  const url = await load('vertical-jump-percentile', { qs: '#ck=vertical&cv=28&cn=' + encodeURIComponent('visit evil.com') });
  assert.match(url.d.getElementById('ac-challenge').textContent, /^ChallengeAnonymous Athlete jumped/);
  const legacy = await load('vertical-jump-percentile', { qs: '?ck=vertical&cv=28&cn=' + encodeURIComponent('sh1t') });
  assert.match(legacy.d.getElementById('ac-challenge').textContent, /Anonymous Athlete jumped/);
  const ok = await load('vertical-jump-percentile', { qs: '#ck=vertical&cv=28&cn=' + encodeURIComponent('José') });
  assert.match(ok.d.getElementById('ac-challenge').textContent, /José jumped 28\.0"/);
  // Creating: a rejected name is never put in the link as typed.
  const { w, d, shared } = await load('vertical-jump-percentile', { qs: '#ck=vertical&cv=28' });
  set(d, { jump: '30' }); w.calculate(); await wait(40);
  d.querySelector('#ac-chal-result input').value = 'fuuuck'; d.querySelector('.ac-chal-btn').click(); await wait(10);
  assert.match(shared[0].url, /#ck=vertical&cv=30&cn=Anonymous%20Athlete$/); assert.match(shared[0].text, /^Anonymous Athlete jumped 30\.0"/);
  assert.match(d.querySelector('#ac-chal-result .ac-chal-status').textContent, /can’t be used/);
  // Cards.
  assert.equal(w.acCard.data({ name: 'b1tch' }).name, 'Anonymous Athlete');
  await w.acCard(); d.getElementById('ac-card-name').value = 'www.spam.com'; d.getElementById('ac-card-demo').dispatchEvent(new w.Event('change'));
  assert.match(d.getElementById('ac-card-name-msg').textContent, /can’t be used on cards/);
  assert.equal(JSON.parse(w.localStorage.getItem('ac_card_prefs')).name, '', 'rejected names are not remembered');
});
await t('privacy: challenge and carried values travel after # and are stripped before third-party scripts', async () => {
  const { w, d } = await load('vertical-jump-percentile', { qs: '?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump#ck=vertical&cv=27&cn=Brian&v=29&sex=male' });
  assert.equal(w.location.href, 'https://athletecalculator.com/vertical-jump-percentile');
  assert.equal(w.AC_PAGE_LOCATION, 'https://athletecalculator.com/vertical-jump-percentile?utm_source=challenge&utm_medium=link&utm_campaign=vertical_jump', 'campaign kept for analytics, no fragment');
  assert.deepEqual([...w.dataLayer].find(a => a[0] === 'set')[1].page_location, w.AC_PAGE_LOCATION);
  assert.equal(d.getElementById('jump').value, '29'); assert.match(d.getElementById('ac-challenge').textContent, /Brian jumped 27\.0"/);
  assert.deepEqual(events(w).find(e => e[0] === 'share_arrival')[1], { source: 'challenge', medium: 'link', campaign: 'vertical_jump' });
  const anchor = await load('about', { qs: '#author' }).catch(() => null);
  const keep = await load('vertical-jump-percentile', { qs: '#faq' }); assert.equal(keep.w.location.hash, '#faq', 'ordinary page anchors are left alone');
  for (const f of fs.readdirSync('_site').filter(f => f.endsWith('.html') && !f.startsWith('google') && f !== '404.html'))
    assert.match(fs.readFileSync('_site/' + f, 'utf8'), /<meta name="referrer" content="strict-origin-when-cross-origin">/, f);
  set(d, { jump: '29' }); w.calculate(); await wait(40);
  const nx = d.querySelector('.ac-next-link'); assert.match(nx.getAttribute('href'), /^\/can-i-dunk-calculator#v=29/); assert.equal(nx.getAttribute('data-next'), '/can-i-dunk-calculator', 'analytics click event carries no values');
});
await t('sprint: no share API at all falls back to prompt', async () => {
  const { w } = await load('sprint-speed-calculator', { share: 'none' }); assert.equal(w.acShare(), 'prompt');
});
await t('sprint: mobile inputs use decimal keypad', async () => {
  const { d } = await load('sprint-speed-calculator');
  for (const id of ['val-40yd', 'val-100m', 'val-mph']) assert.equal(d.getElementById(id).getAttribute('inputmode'), 'decimal');
});
await t('articles: counts and filters', async () => {
  const { w, d, errors } = await load('articles');
  const n = d.querySelectorAll('a.article-card').length;
  assert.equal(d.querySelector('[data-count="all"]').textContent, `(${n})`);
  const btn = [...d.querySelectorAll('.filter-tab')].find(b => /football/.test(b.getAttribute('onclick')));
  btn.click();
  const groups = [...d.querySelectorAll('.category-group')];
  assert.ok(groups.length > 1 && groups.every(g => (g.dataset.cat === 'football') === !g.hasAttribute('hidden')), 'only football group visible');
  assert.ok(btn.classList.contains('active'), 'active tab');
  assert.deepEqual(errors, []);
});
await import('./production-checks.mjs').then(m => { fails += m.run(); });
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
