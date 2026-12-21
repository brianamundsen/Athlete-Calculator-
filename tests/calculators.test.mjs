// Regression tests for calculators, sharing and result layout. Run: npm test (after building _site).
import { JSDOM } from 'jsdom';
import fs from 'fs';
import assert from 'assert/strict';
let fails = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function load(slug, { share = 'native' } = {}) {
  const html = fs.readFileSync(`_site/${slug}.html`, 'utf8');
  const errors = [], shared = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://athletecalculator.com/${slug}`,
    beforeParse(w) {
      w.HTMLElement.prototype.scrollIntoView = () => {};
      w.alert = () => {}; w.prompt = () => {};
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
      assert.match(c, /5\.00s 40-Yard Dash /); assert.doesNotMatch(c, /40-Yard Dash \(est\.\)/); assert.match(c, /12\.50s 100m \(est\.\)/); assert.match(c, /16\.4 mph Avg Speed/);
      assert.equal(d.getElementById('gauge-num').dataset.final, '50'); assert.equal(txt(d, 'verdict'), 'Average'); },
    share: /5\.00s 40-yard dash \(16\.4 mph average speed\), 50th percentile — "Average"/ },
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
  'vertical-jump-percentile': { inputs: { jump: '24' }, expect: d => assert.notEqual(txt(d, 'verdict'), '—'), share: /24" vertical jump, \d+(st|nd|rd|th) percentile/ },
};
for (const [slug, c] of Object.entries(cases)) {
  await t(`${slug}: fresh load, calculate, layout, native share`, async () => {
    const { w, d, errors, shared } = await load(slug);
    set(d, c.inputs); w.calculate(); await wait(1400);
    c.expect(d); optinAfterResults(d);
    assert.equal(w.acShare(), 'native'); assert.match(shared[0].text, c.share);
    assert.equal(shared[0].url, `https://athletecalculator.com/${slug}`);
    assert.deepEqual(errors, []);
  });
  await t(`${slug}: clipboard fallback`, async () => {
    const { w, d, shared } = await load(slug, { share: 'clipboard' });
    set(d, c.inputs); w.calculate(); await wait(1400);
    assert.equal(w.acShare(), 'clipboard'); assert.match(shared[0].clip, c.share);
    assert.match(shared[0].clip, new RegExp(`https://athletecalculator.com/${slug}$`));
  });
}
await t('sprint: repeated calculations and all input modes', async () => {
  const { w, d, errors } = await load('sprint-speed-calculator');
  for (const v of ['5.00', '4.40', '6.20', '5.00']) { set(d, { 'val-40yd': v }); w.calculate(); }
  await wait(1400); assert.equal(d.getElementById('gauge-num').dataset.final, '50');
  w.setFormat('100m', d.querySelectorAll('.format-tab')[1]); set(d, { 'val-100m': '12.50' }); w.calculate();
  assert.match(d.getElementById('conversions-row').textContent, /5\.00s/);
  w.setFormat('mph', d.querySelectorAll('.format-tab')[2]); set(d, { 'val-mph': '19.3' }); w.calculate();
  assert.match(d.getElementById('conversions-row').textContent, /4\.99s/, 'top speed 19.3 mph -> 4.99s 40 (avg speed = 85% of top)');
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
  assert.match(c, /19\.3 mph Peak \(measured\)/); assert.match(c, /4\.99s 40-Yard Dash \(est\.\)/);
  assert.match(c, /100m \(est\.\)/); assert.match(c, /mph Avg Speed \(est\.\)/);
  w.acShare(); assert.match(shared[0].text, /19\.3 mph measured top speed \(est\. 4\.99s 40-yard dash\)/);
});

await t('reach: wingspan, vertical goals and metric mode', async () => {
  const { w, d, shared, errors } = await load('standing-reach-calculator');
  set(d, { 'height-ft': '6', 'height-in': '0', wingspan: '76', vertical: '26' }); w.calculate();
  assert.equal(txt(d, 'stat-reach'), "8'2\""); assert.equal(txt(d, 'stat-ape'), '+4.0"');   // 96.1 + 0.5*4 = 98.1
  const g = d.getElementById('goals').textContent; assert.match(g, /Grab the rim ✓/); assert.doesNotMatch(g, /Dunk ✓/);
  click(w, d, '.unit-btn', 1); set(d, { 'height-cm': '183', wingspan: '', vertical: '' }); w.calculate();
  for (const id of ['stat-reach', 'stat-rim']) assert.match(txt(d, id), /cm$/, id);
  assert.doesNotMatch(d.getElementById('results').textContent.replace(/9'6"|\d+'\d+"\)/g, ''), /\d+\.\d"/, 'no inches in metric results');
  w.acShare(); assert.match(shared[0].text, /\d+ cm estimated standing reach, \d+ cm vertical to touch the rim/);
  assert.deepEqual(errors, []);
});
await t('reach: invalid height does not show results', async () => {
  const { w, d } = await load('standing-reach-calculator');
  set(d, { 'height-ft': '12' }); w.calculate(); assert.ok(!d.getElementById('results').classList.contains('visible'));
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
