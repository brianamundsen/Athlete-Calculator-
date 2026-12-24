/* Local result history ("My Results"). Stored only in this browser (localStorage) — no account, no server.
   Each record keeps: date, calculator, inputs, units, results, percentile, what kind of number it is
   (measured / estimated / modeled) and the benchmark version in force when it was saved.
   Improvement is only computed between comparable records:
   - same calculator and same metric (e.g. 40 time vs 40 time, never 40 time vs 100m);
   - measured performances compare across benchmark versions (a 4.80 is a 4.80);
   - estimated or modeled numbers only compare within the same benchmark version;
   - percentiles only compare within the same benchmark version, age group and sex. */
(function () {
  var CFG = window.AC_HIST_CFG || {}, KEY = 'ac_history_v1', MAX = 1000, LB = 2.2046226218;
  var KIND = { measured: 'Measured', estimated: 'Estimated', modeled: 'Modeled' };
  var KIND_TIP = {
    measured: 'A result you tested yourself',
    estimated: 'Calculated from your inputs with a published formula or rule of thumb',
    modeled: 'Produced by a statistical model built on benchmark data'
  };

  function load() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function store(a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(-MAX))); return true; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lenFt(x) { var t = Math.round(x * 2) / 2, f = Math.floor(t / 12); return f + "'" + (t - f * 12) + '"'; }
  function fmt(v, cu, u) {
    if (v == null || !isFinite(v)) return '—';
    switch (cu) {
      case 'in': return u === 'metric' ? (v * 2.54).toFixed(1) + ' cm' : v.toFixed(1) + '"';
      case 'len': return u === 'metric' ? Math.round(v * 2.54) + ' cm' : lenFt(v);
      case 's': return v.toFixed(2) + 's';
      case 'mph': return v.toFixed(1) + ' mph';
      case 'lb': return u === 'metric' ? Math.round(v / LB) + ' kg' : Math.round(v) + ' lb';
      case 'x': return v.toFixed(2) + '× bodyweight';
      case 'score': return v.toFixed(2);
    }
    return String(v);
  }
  function ord(n) { n = Math.round(+n); var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function day(iso) { var d = new Date(iso); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dateLabel(iso, short) {
    var d = new Date(iso);
    return d.toLocaleDateString('en-US', short ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
  }

  /* ---------- reading the calculator page ---------- */
  function el(id) { return document.getElementById(id); }
  function txt(id) { var e = el(id); if (!e) return ''; var v = (e.dataset && e.dataset.final != null) ? e.dataset.final : e.textContent; v = String(v).trim(); return v === '—' ? '' : v; }
  function num(id) { var e = el(id); if (!e) return NaN; var v = String(e.value || '').trim().replace(',', '.'); return v === '' ? NaN : parseFloat(v); }
  function opt(id) { var e = el(id); if (!e || e.selectedIndex < 0) return ''; var o = e.options[e.selectedIndex]; return o ? o.text.trim() : ''; }
  function gauge() { var v = parseFloat(txt('gauge-num')); return isFinite(v) ? v : null; }
  // Unit toggles live in top-level `let` variables of each calculator page (currentUnit, or unit on the 1RM page).
  function pageUnit() { return typeof currentUnit !== 'undefined' ? currentUnit : null; }
  function ormUnit() { return typeof unit !== 'undefined' ? unit : null; }
  function convs(re) {
    var row = el('conversions-row'), out = [];
    if (!row) return out;
    [].forEach.call(row.children, function (c) {
      var v = c.querySelector('.conv-val'), l = c.querySelector('.conv-label');
      if (!v || !l) return;
      var lab = l.textContent.trim(), val = v.textContent.trim();
      if (!re.test(lab)) return;
      var kind = /est|predict/i.test(lab) ? 'estimated' : null;
      lab = lab.replace(/\s*\((est\.?|measured)\)\s*/i, '');
      if (/mph/i.test(lab) && !/mph/i.test(val)) { val += ' mph'; lab = lab.replace(/\s*mph\s*/i, ' ').trim(); lab = lab.charAt(0).toUpperCase() + lab.slice(1); }
      out.push([lab, val, kind]);
    });
    return out;
  }
  function I() { return window.acInputs ? window.acInputs() : {}; }
  // Comparison with a reference average (share cards). Only where the benchmark is documented in /methodology.
  function sexWord(id) { return id === 'female' ? 'females' : 'males'; }
  function refLine(diff, unitFmt, better, near) {
    if (Math.abs(diff) < near) return 'Right at the average';
    var good = better === 'lower' ? diff < 0 : diff > 0, mag = unitFmt(Math.abs(diff));
    if (better === 'lower') return mag + (good ? ' faster' : ' slower') + ' than average';
    return (diff > 0 ? '+' : '−') + mag + (good ? ' above' : ' below') + ' average';
  }
  // Page-level benchmark data (top-level const/let in each calculator's script).
  var PAGE = {
    AC_BENCH: function () { return typeof AC_BENCH !== 'undefined' ? AC_BENCH : null; },
    SPRINT: function () { return typeof SPRINT !== 'undefined' ? SPRINT : null; },
    POS: function () { return typeof POS !== 'undefined' ? POS : null; },
    timing: function () { return typeof timing !== 'undefined' ? timing : null; },
    HAND_ADJ: function () { return typeof HAND_ADJ !== 'undefined' ? HAND_ADJ : null; }
  };
  function benchVal(name) { try { return PAGE[name](); } catch (e) { return null; } }

  var EX = {
    'vertical-jump-percentile': function () {
      var q = I(); if (!(q.v > 0)) return null;
      var u = pageUnit() === 'cm' ? 'metric' : 'imperial', B = benchVal('AC_BENCH'), ref = null;
      if (B && B.norms[q.sex] && B.norms[q.sex][q.age]) {
        var avg = B.norms[q.sex][q.age][B.pcts.indexOf(50)];
        ref = { main: refLine(q.v - avg, function (x) { return fmt(x, 'in', u); }, 'higher', 0.25), avg: fmt(avg, 'in', u), who: sexWord(q.sex) + ' ' + opt('age'), demo: true, kind: 'estimated' };
      }
      return { k: 'vertical', label: 'Vertical jump', kind: 'measured', val: q.v, cu: 'in', better: 'higher', u: u,
        grp: q.age + '|' + q.sex, inputs: [['Age group', opt('age')], ['Sex', opt('gender')]], results: [], pct: gauge(), tier: txt('verdict'), ref: ref };
    },
    '40-yard-dash-calculator': function () {
      var t = num('t40'); if (!(t > 0)) return null;
      // Hand times are their own metric: they're ~0.24s faster than laser times and never compared with them.
      var hand = benchVal('timing') === 'hand', adj = benchVal('HAND_ADJ') || 0.24, e = hand ? t + adj : t;
      var inputs = [['Position', opt('pos')], ['Compared to', opt('level')]], w = num('wt');
      if (hand) inputs.push(['Timing', 'Hand-timed (+' + adj + 's for electronic)']);
      if (w > 0) inputs.push(['Bodyweight', Math.round(w) + ' lb']);
      var P = benchVal('POS'), pos = (el('pos') || {}).value, lvl = (el('level') || {}).value, ref = null;
      if (P && P[pos] && P[pos][lvl]) {
        var nm = pos === 'ALL' ? 'players' : P[pos].name.toLowerCase() + 's';
        ref = { main: refLine(e - P[pos][lvl][0], function (x) { return x.toFixed(2) + 's'; }, 'lower', 0.005), avg: P[pos][lvl][0].toFixed(2) + 's',
          who: (lvl === 'nfl' ? 'NFL Combine ' : 'high school varsity ') + nm, demo: false, kind: lvl === 'nfl' ? 'measured' : 'estimated' };
      }
      return { k: hand ? '40yd-hand' : '40yd', label: hand ? '40-yard dash (hand-timed)' : '40-yard dash', kind: 'measured', val: t, cu: 's', better: 'lower', u: 'imperial',
        grp: pos + '|' + lvl, inputs: inputs, results: convs(/est|mph|100m|speed score/i), pct: gauge(), tier: txt('verdict'), ref: ref };
    },
    'sprint-speed-calculator': function () {
      var s = window.acSprint; if (!s) return null;
      var m = s.format === 'mph' ? { k: 'top', label: 'Top speed', cu: 'mph', better: 'higher' }
        : s.format === '100m' ? { k: '100m', label: '100m', cu: 's', better: 'lower' }
        : { k: '40yd', label: '40-yard dash', cu: 's', better: 'lower' };
      var S = benchVal('SPRINT'), age = (el('age') || {}).value, sex = (el('gender') || {}).value, ref = null, band = S && S.filter(function (b) { return b.id === age; })[0];
      if (band && band[sex]) {
        ref = { main: refLine(s.t40 - band[sex].median, function (x) { return x.toFixed(2) + 's'; }, 'lower', 0.005) + (s.format === '40yd' ? '' : ' (40-yard est.)'),
          avg: band[sex].median.toFixed(2) + 's 40', who: sexWord(sex) + ' ' + opt('age'), demo: true, kind: 'estimated' };
      }
      return Object.assign(m, { kind: 'measured', val: s.raw, u: 'imperial', grp: age + '|' + sex,
        inputs: [['Age group', opt('age')], ['Sex', opt('gender')]], results: convs(/est|avg/i), pct: gauge(), tier: txt('verdict'), ref: ref });
    },
    'broad-jump-sprint-speed-calculator': function () {
      var q = I(); if (!(q.bj > 0)) return null;
      return { k: 'broad', label: 'Broad jump', kind: 'measured', val: q.bj, cu: 'len', better: 'higher', u: pageUnit() === 'metric' ? 'metric' : 'imperial',
        grp: q.age + '|' + q.sex, inputs: [['Age group', opt('age')], ['Sex', opt('gender')], ['Sport', opt('position')]], results: convs(/predict/i), pct: gauge(), tier: txt('verdict') };
    },
    'squat-strength-calculator': function () {
      var q = I(); if (!(q.sq > 0 && q.bw > 0)) return null;
      var u = pageUnit() === 'kg' ? 'metric' : 'imperial', type = (el('squat-type') || {}).value || 'back';
      var res = [], pv = txt('pred-vert'), ps = txt('pred-sprint');
      if (pv) res.push(['Predicted vertical', u === 'metric' ? txt('pred-vert-cm').replace(/^≈\s*/, '') || pv + '"' : pv + '"', 'estimated']);
      if (ps) res.push(['Predicted 40', ps + 's', 'estimated']);
      return { k: 'squat-' + type, label: opt('squat-type').replace(/\s*\(1RM\)/, '') + ' ÷ bodyweight', kind: 'measured', val: q.sq / q.bw, cu: 'x', better: 'higher', u: u,
        grp: q.sex, inputs: [['Squat 1RM', fmt(q.sq, 'lb', u)], ['Bodyweight', fmt(q.bw, 'lb', u)], ['Sex', opt('gender')]], results: res, pct: null, tier: txt('verdict') };
    },
    'one-rep-max-calculator': function () {
      var x = parseFloat(txt('orm-big')); if (!(x > 0)) return null;
      var u = ormUnit() === 'kg' ? 'metric' : 'imperial', k = u === 'metric' ? LB : 1, reps = num('reps'), w = num('w'), bw = num('bw');
      var inputs = [['Lift', opt('lift')], ['Set', fmt(w * k, 'lb', u) + ' × ' + reps + (reps === 1 ? ' rep' : ' reps')]];
      if (bw > 0) inputs.push(['Bodyweight', fmt(bw * k, 'lb', u)]);
      return { k: '1rm-' + ((el('lift') || {}).value || 'lift'), label: opt('lift') + ' 1RM', kind: reps === 1 ? 'measured' : 'estimated', val: x * k, cu: 'lb', better: 'higher', u: u,
        grp: (el('sex') || {}).value, inputs: inputs, results: [], pct: null, tier: txt('verdict') };
    },
    'ras-calculator': function () {
      var sc = gauge(); if (sc == null) return null;
      var q = I(), inputs = [['Position', opt('pos')]];
      if (q.h > 0) inputs.push(['Height', lenFt(q.h)]);
      [['wt', 'Weight', function (v) { return Math.round(v) + ' lb'; }], ['t40', '40', function (v) { return v.toFixed(2) + 's'; }], ['t10', '10-yd split', function (v) { return v.toFixed(2) + 's'; }],
       ['vert', 'Vertical', function (v) { return v + '"'; }], ['broad', 'Broad jump', lenFt], ['cone', '3-cone', function (v) { return v.toFixed(2) + 's'; }],
       ['shuttle', 'Shuttle', function (v) { return v.toFixed(2) + 's'; }], ['bench', 'Bench reps', String]].forEach(function (f) { var v = num(f[0]); if (v > 0) inputs.push([f[1], f[2](v)]); });
      return { k: 'ras', label: 'RAS (out of 10)', kind: 'modeled', val: sc, cu: 'score', better: 'higher', u: 'imperial', grp: (el('pos') || {}).value, inputs: inputs, results: [], pct: null, tier: txt('verdict') };
    },
    'can-i-dunk-calculator': function () {
      var r = window.acDunkResult; if (!r) return null;
      if (r.v == null) return { err: 'Add your vertical jump to save this result.' };
      var u = r.unit === 'metric' ? 'metric' : 'imperial', q = I(), touch = r.reach + r.v + (r.takeoffBonus || 0);
      var inputs = [['Height', fmt(q.h, 'len', u)]];
      if (q.ws > 0) inputs.push(['Wingspan', fmt(q.ws, 'len', u)]);
      inputs.push(['Takeoff', opt('takeoff').replace(/\s*\(.*\)/, '')]);
      return { k: 'vertical', label: 'Vertical jump', kind: 'measured', val: r.v, cu: 'in', better: 'higher', u: u, grp: '',
        inputs: inputs, results: [[r.measured ? 'Standing reach' : 'Standing reach (est.)', fmt(r.reach, 'len', u), r.measured ? 'measured' : 'estimated'],
          ['Max touch', fmt(touch, 'len', u), r.measured ? null : 'estimated'], ['Vertical needed to dunk', fmt(r.neededAdj, 'in', u), 'estimated']],
        pct: null, tier: r.canDunk ? 'Can dunk' : 'Not yet' };
    },
    'standing-reach-calculator': function () {
      var r = window.acReachResult; if (!r) return null;
      var u = r.unit === 'metric' ? 'metric' : 'imperial', q = I(), kind = r.measured ? 'measured' : 'estimated', inputs = [['Height', fmt(q.h, 'len', u)]];
      if (q.ws > 0) inputs.push(['Wingspan', fmt(q.ws, 'len', u)]);
      var reach = [r.measured ? 'Standing reach' : 'Standing reach (est.)', fmt(r.reach, 'len', u), kind];
      if (r.v != null) {
        inputs.push(['Vertical', fmt(r.v, 'in', u)]);
        return { k: 'touch', label: 'Max touch', kind: kind, val: r.touch, cu: 'len', better: 'higher', u: u, grp: '', inputs: inputs,
          results: [reach].concat(r.best ? [['Best goal reached', r.best, null]] : []), pct: null, tier: r.best || '' };
      }
      return { k: 'reach', label: 'Standing reach', kind: kind, val: r.reach, cu: 'len', better: null, u: u, grp: '', inputs: inputs,
        results: [['Vertical to touch the rim', fmt(r.rimNeed, 'in', u), 'estimated']], pct: null, tier: '' };
    },
    'wingspan-calculator': function () {
      var r = window.acWingResult; if (!r) return null;
      var u = r.unit === 'metric' ? 'metric' : 'imperial', a = r.ape;
      return { k: 'wingspan', label: 'Wingspan', kind: 'measured', val: r.ws, cu: 'len', better: null, u: u, grp: '',
        inputs: [['Height', fmt(r.h, 'len', u)]],
        results: [['Ape index', (a > 0.04 ? '+' : a < -0.04 ? '−' : '±') + fmt(Math.abs(a), 'in', u), null], ['Ratio', r.ratio.toFixed(2), null]], pct: null, tier: r.cat };
    }
  };

  function current(slug) {
    var f = EX[slug]; if (!f) return null;
    var r; try { r = f(); } catch (e) { return null; }
    if (!r || r.err) return r;
    r.c = slug; r.bv = (CFG[slug] || {}).v || '1';
    r.val = Math.round(r.val * 1000) / 1000;
    r.sig = [slug, r.k, r.val, r.kind, r.bv, r.u, r.grp, JSON.stringify(r.inputs), r.pct].join('|');
    return r;
  }

  /* ---------- comparison rules ---------- */
  function comparable(a, b) { return a.c === b.c && a.k === b.k && (a.kind === 'measured' && b.kind === 'measured' || a.bv === b.bv); }
  function isBetter(rec, a, b) { return rec.better === 'higher' ? a.val > b.val : a.val < b.val; }
  function change(rec, cur, prev) {
    if (!rec.better || !(prev.val > 0)) return null;
    var d = (cur.val - prev.val) / prev.val * 100;
    return rec.better === 'lower' ? -d : d;
  }
  function changeText(rec, cur, prev) {
    var c = change(rec, cur, prev);
    if (c == null) { var diff = cur.val - prev.val; return Math.abs(diff) < 0.05 ? 'no change' : (diff > 0 ? '+' : '−') + fmt(Math.abs(diff), rec.cu === 'len' ? 'in' : rec.cu, rec.u); }
    if (Math.abs(c) < 0.05) return 'no change';
    return (c > 0 ? '+' : '−') + Math.abs(c).toFixed(1) + '% ' + (c > 0 ? 'better' : 'worse');
  }
  function pctComparable(a, b) { return a.pct != null && b.pct != null && a.bv === b.bv && a.grp === b.grp; }
  // The saved copy of the result on screen (same numbers, saved today) is "this" result, not a previous one.
  // Personal bests and changes are only ever computed against earlier results, so a first result is never a PB.
  function isSelf(e, rec) { return e.sig === rec.sig && day(e.d) === day(new Date().toISOString()); }
  function series(all, rec) { return all.filter(function (e) { return comparable(e, rec); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }); }
  function best(list, rec) { var b = null; if (!rec.better) return null; list.forEach(function (e) { if (!b || isBetter(rec, e, b)) b = e; }); return b; }

  /* ---------- chart (one series, so no legend; points are tappable) ---------- */
  function chart(list, rec) {
    if (list.length < 3) return '';
    var W = 320, H = 150, L = 52, R = 12, T = 14, B = 26, vals = list.map(function (e) { return e.val; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.02 || 1;
    lo -= pad; hi += pad;
    var flip = rec.better === 'lower'; // faster times plot higher, so "up" always means better
    function x(i) { return L + (W - L - R) * (list.length === 1 ? 0.5 : i / (list.length - 1)); }
    function y(v) { var f = (v - lo) / (hi - lo); return T + (H - T - B) * (flip ? f : 1 - f); }
    var u = list[list.length - 1].u, pts = list.map(function (e, i) { return x(i).toFixed(1) + ',' + y(e.val).toFixed(1); }).join(' ');
    var top = flip ? lo + pad : hi - pad, bot = flip ? hi - pad : lo + pad;
    var s = '<svg class="ac-hc-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(rec.label) + ' over ' + list.length + ' sessions">';
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(top).toFixed(1) + '" y2="' + y(top).toFixed(1) + '" class="ac-hc-grid"/>';
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(bot).toFixed(1) + '" y2="' + y(bot).toFixed(1) + '" class="ac-hc-grid"/>';
    s += '<text x="' + (L - 6) + '" y="' + (y(top) + 4).toFixed(1) + '" class="ac-hc-ax" text-anchor="end">' + esc(fmt(top, rec.cu, u)) + '</text>';
    s += '<text x="' + (L - 6) + '" y="' + (y(bot) + 4).toFixed(1) + '" class="ac-hc-ax" text-anchor="end">' + esc(fmt(bot, rec.cu, u)) + '</text>';
    s += '<text x="' + L + '" y="' + (H - 6) + '" class="ac-hc-ax">' + esc(dateLabel(list[0].d, true)) + '</text>';
    s += '<text x="' + (W - R) + '" y="' + (H - 6) + '" class="ac-hc-ax" text-anchor="end">' + esc(dateLabel(list[list.length - 1].d, true)) + '</text>';
    s += '<polyline points="' + pts + '" class="ac-hc-line"/>';
    list.forEach(function (e, i) {
      var lab = dateLabel(e.d) + ': ' + fmt(e.val, rec.cu, u) + (e.pct != null ? ' · ' + ord(e.pct) + ' percentile' : '');
      s += '<g class="ac-hc-pt" tabindex="0" data-tip="' + esc(lab) + '"><circle cx="' + x(i).toFixed(1) + '" cy="' + y(e.val).toFixed(1) + '" r="13" class="ac-hc-hit"/>' +
        '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(e.val).toFixed(1) + '" r="4.5" class="ac-hc-dot"/><title>' + esc(lab) + '</title></g>';
    });
    s += '</svg>';
    var last = list[list.length - 1];
    return '<div class="ac-hc"><div class="ac-hc-head"><span>Progress · ' + list.length + ' sessions</span><span class="ac-hc-better">' + (rec.better ? '↑ better' : '') + '</span></div>' + s +
      '<div class="ac-hc-tip" aria-live="polite">Latest: ' + esc(dateLabel(last.d) + ' — ' + fmt(last.val, rec.cu, u)) + '</div></div>';
  }
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('.ac-hc-pt'); if (!g) return;
    var box = g.closest('.ac-hc'), tip = box && box.querySelector('.ac-hc-tip'); if (tip) tip.textContent = g.getAttribute('data-tip');
    [].forEach.call(box.querySelectorAll('.ac-hc-pt'), function (p) { p.classList.toggle('on', p === g); });
  });
  document.addEventListener('mouseover', function (e) {
    var g = e.target.closest && e.target.closest('.ac-hc-pt'); if (!g) return;
    var tip = g.closest('.ac-hc').querySelector('.ac-hc-tip'); if (tip) tip.textContent = g.getAttribute('data-tip');
  });

  function badge(kind) { return '<span class="ac-kind ac-kind--' + kind + '" title="' + esc(KIND_TIP[kind]) + '">' + KIND[kind] + '</span>'; }

  /* ---------- calculator page panel ---------- */
  var slug = (location.pathname.replace(/\.html$/, '').replace(/\/$/, '').split('/').pop()) || '';
  function panel(rec) {
    var res = el('results'); if (!res) return;
    var box = el('ac-hist');
    if (!box) {
      box = document.createElement('div'); box.id = 'ac-hist'; box.className = 'ac-hist';
      var nx = el('ac-next'), ml = res.querySelector('.ml-embedded'), wrap = ml ? ml.parentElement : null;
      if (nx && nx.parentElement === res) res.insertBefore(box, nx);
      else if (wrap && wrap.parentElement === res) res.insertBefore(box, wrap);
      else res.appendChild(box);
    }
    if (!rec) { box.style.display = 'none'; return; }
    box.style.display = '';
    var h = '<div class="ac-hist-top"><span class="ac-hist-title">My Results</span>' + (rec.err ? '' : badge(rec.kind)) + '</div>';
    if (rec.err) { box.innerHTML = h + '<p class="ac-hist-msg">' + esc(rec.err) + '</p>' + foot(); return; }
    var all = load(), list = series(all, rec), saved = all.some(function (e) { return e.sig === rec.sig && day(e.d) === day(new Date().toISOString()); });
    var others = list.filter(function (e) { return !isSelf(e, rec); }), prev = others[others.length - 1], pb = best(others, rec);
    h += '<button type="button" id="ac-hist-save" class="ac-hist-save"' + (saved ? ' disabled>Saved to My Results ✓' : '>Save to My Results') + '</button>';
    var rows = '';
    if (prev) {
      rows += '<div class="ac-hist-row"><span>Previous</span><strong>' + esc(fmt(prev.val, rec.cu, rec.u)) + '</strong><em>' + esc(dateLabel(prev.d)) + ' · ' + esc(changeText(rec, rec, prev)) + '</em></div>';
      if (pctComparable(rec, prev)) rows += '<div class="ac-hist-row"><span>Percentile</span><strong>' + Math.round(prev.pct) + ' → ' + Math.round(rec.pct) + '</strong><em>same benchmarks and age group</em></div>';
    }
    if (pb) {
      var newPb = isBetter(rec, rec, pb);
      rows += '<div class="ac-hist-row"><span>Personal best</span><strong>' + esc(fmt(newPb ? rec.val : pb.val, rec.cu, rec.u)) + '</strong><em>' + (newPb ? '<b class="ac-hist-pb">New personal best</b>' : esc(dateLabel(pb.d)) + ' · ' + esc(changeText(rec, rec, pb)) + ' vs best') + '</em></div>';
    }
    if (rows) h += '<div class="ac-hist-cmp">' + rows + '</div>';
    else h += '<p class="ac-hist-msg">Save this result, then come back after your next test to see your change and personal best.</p>';
    var notes = [], older = all.filter(function (e) { return e.c === rec.c && e.k === rec.k && e.bv !== rec.bv; });
    if (older.length && rec.kind !== 'measured') notes.push(older.length + ' earlier ' + (older.length === 1 ? 'result was' : 'results were') + ' calculated with older benchmarks or formulas, so ' + (older.length === 1 ? 'it isn\'t' : 'they aren\'t') + ' compared here.');
    else if (older.length && rec.pct != null) notes.push('Benchmarks were updated after some earlier results. Their raw numbers are compared; their percentiles aren\'t.');
    if (prev && rec.pct != null && prev.pct != null && prev.grp !== rec.grp && prev.bv === rec.bv) notes.push('Your previous result used a different age group or sex, so percentiles aren\'t compared.');
    if (notes.length) h += '<p class="ac-hist-note">' + esc(notes.join(' ')) + '</p>';
    h += chart(list, rec);
    box.innerHTML = h + foot();
    var btn = el('ac-hist-save');
    if (btn && !saved) btn.onclick = function () { save(rec); panel(rec); };
  }
  function foot() { return '<p class="ac-hist-foot">Saved only in this browser — no account needed. <a href="/my-results">View all my results →</a></p>'; }
  function save(rec) {
    var all = load(), now = new Date().toISOString();
    if (all.some(function (e) { return e.sig === rec.sig && day(e.d) === day(now); })) return false;
    var e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d: now };
    ['c', 'k', 'label', 'kind', 'val', 'cu', 'better', 'u', 'grp', 'inputs', 'results', 'pct', 'tier', 'bv', 'sig'].forEach(function (f) { e[f] = rec[f]; });
    all.push(e);
    var ok = store(all);
    if (ok && window.gtag) gtag('event', 'history_save', { calc: rec.c });
    return ok;
  }
  var lastRec = null;
  window.acHistoryAfter = function () {
    var res = el('results');
    if (!EX[slug] || !res || !res.classList.contains('visible')) return;
    lastRec = current(slug); panel(lastRec);
  };
  function compare(rec) {
    var list = series(load(), rec), others = list.filter(function (e) { return !isSelf(e, rec); }), prev = others[others.length - 1], pb = best(others, rec);
    return { prev: prev || null, change: prev && rec.better ? changeText(rec, rec, prev) : null, newPb: !!(pb && isBetter(rec, rec, pb)), sessions: list.length + (list.some(function (e) { return isSelf(e, rec); }) ? 0 : 1) };
  }
  // Links that leave the site carry campaign tags so visits from sharing show up in analytics
  // (Acquisition → Traffic acquisition, filtered by session source "sharecard", "share_link" or "challenge").
  window.acCampaignUrl = function (calc, source, medium, extra) {
    var q = (extra ? extra + '&' : '') + 'utm_source=' + source + '&utm_medium=' + medium + '&utm_campaign=' + ((CFG[calc] || {}).campaign || calc.replace(/-/g, '_'));
    return 'https://athletecalculator.com/' + calc + '?' + q;
  };
  window.acHistory = { load: load, store: store, current: function () { return current(slug); }, save: function () { return lastRec && !lastRec.err ? save(lastRec) : false; }, fmt: fmt, KIND: KIND, ord: ord, compare: compare, dateLabel: dateLabel };

  /* ---------- My Results page ---------- */
  function renderPage(root) {
    var all = load();
    if (!all.length) {
      root.innerHTML = '<div class="ac-mr-empty"><p>No saved results yet.</p><p>Run any calculator and tap <strong>Save to My Results</strong> under your result. Your history stays in this browser on this device.</p></div>';
      return;
    }
    var groups = {}, order = [];
    all.forEach(function (e) { var g = e.c + '|' + e.k + '|' + (e.kind === 'measured' ? 'm' : e.bv); if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(e); });
    order.sort(function (a, b) { var la = groups[a][groups[a].length - 1].d, lb = groups[b][groups[b].length - 1].d; return la < lb ? 1 : -1; });
    var h = '';
    order.forEach(function (g) {
      var list = groups[g].sort(function (a, b) { return a.d < b.d ? -1 : 1; }), rec = list[list.length - 1], first = list[0], pb = best(list, rec), cfg = CFG[rec.c] || {};
      h += '<section class="ac-mr-group"><div class="ac-mr-head"><div><a class="ac-mr-calc" href="/' + esc(rec.c) + '">' + esc(cfg.name || rec.c) + '</a><h2>' + esc(rec.label) + '</h2></div>' + badge(rec.kind) + '</div>';
      h += '<div class="ac-mr-stats"><div><span>Latest</span><strong>' + esc(fmt(rec.val, rec.cu, rec.u)) + '</strong></div>';
      if (pb && list.length > 1) h += '<div><span>Personal best</span><strong>' + esc(fmt(pb.val, rec.cu, rec.u)) + '</strong></div>';
      if (list.length > 1) h += '<div><span>Since first</span><strong>' + esc(changeText(rec, rec, first)) + '</strong></div>';
      h += '</div>';
      if (rec.kind !== 'measured') h += '<p class="ac-hist-note">' + KIND[rec.kind] + ' results are only compared with others calculated using the same benchmark version (v' + esc(rec.bv) + ').</p>';
      h += chart(list, rec);
      h += '<ul class="ac-mr-list">';
      list.slice().reverse().forEach(function (e) {
        var bits = (e.inputs || []).filter(function (x) { return x[1]; }).map(function (x) { return esc(x[0]) + ': ' + esc(x[1]); }).join(' · ');
        var res = (e.results || []).map(function (x) { return esc(x[0]) + ' ' + esc(x[1]) + (x[2] ? ' <span class="ac-kind ac-kind--' + x[2] + ' ac-kind--sm">' + KIND[x[2]] + '</span>' : ''); }).join(' · ');
        h += '<li data-id="' + esc(e.id) + '"><div class="ac-mr-main"><strong>' + esc(fmt(e.val, e.cu, e.u)) + '</strong>' + (e.pct != null ? '<span class="ac-mr-pct">' + ord(e.pct) + ' percentile</span>' : '') +
          (e.tier ? '<span class="ac-mr-tier">' + esc(e.tier) + '</span>' : '') + '<button type="button" class="ac-mr-del" data-del="' + esc(e.id) + '" aria-label="Delete result from ' + esc(dateLabel(e.d)) + '">Delete</button></div>' +
          '<div class="ac-mr-meta">' + esc(dateLabel(e.d)) + ' · benchmarks v' + esc(e.bv) + (e.u === 'metric' ? ' · metric' : '') + '</div>' +
          (bits ? '<div class="ac-mr-meta">' + bits + '</div>' : '') + (res ? '<div class="ac-mr-meta">' + res + '</div>' : '') + '</li>';
      });
      h += '</ul></section>';
    });
    h += '<div class="ac-mr-actions"><button type="button" id="ac-mr-clear" class="ac-mr-clear">Clear all history</button></div>';
    root.innerHTML = h;
  }
  window.acRenderMyResults = function () { var root = el('ac-myresults'); if (root) renderPage(root); };
  document.addEventListener('click', function (e) {
    var root = el('ac-myresults'); if (!root || !root.contains(e.target)) return;
    var del = e.target.closest('[data-del]');
    if (del) { var id = del.getAttribute('data-del'); store(load().filter(function (x) { return x.id !== id; })); renderPage(root); return; }
    if (e.target.id === 'ac-mr-clear') {
      if (window.confirm('Delete every saved result on this device? This can\'t be undone.')) { try { localStorage.removeItem(KEY); } catch (err) {} renderPage(root); }
    }
  });
  document.addEventListener('DOMContentLoaded', window.acRenderMyResults);
})();
