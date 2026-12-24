/* Downloadable share cards, drawn in the browser on a <canvas>. No server, no image service, no cost.
   Two sizes: Instagram Story (1080×1920) and square (1080×1080).
   - plan() turns a result into drawing operations with approximate bounding boxes, so tests can check
     safe areas and overlaps without a canvas. paint() draws them.
   - Story text stays inside the safe area Meta recommends for Stories: 250px clear at the top and bottom.
   - Optional rows are dropped, lowest priority first, when a result needs more room than the card has.
   - Analytics events carry only the calculator, card format and on/off options — never a result. */
(function () {
  var SIZES = { story: [1080, 1920], square: [1080, 1080] };
  var SAFE = { story: { top: 250, bottom: 1670, left: 80, right: 1000 }, square: { top: 60, bottom: 1020, left: 70, right: 1010 } };
  var C = { bg: '#080c10', border: '#1e2832', accent: '#aaff00', gold: '#ffd34d', text: '#e8edf2', mid: '#8a96a4', muted: '#6a7480',
    measured: '#aaff00', estimated: '#ffc35a', modeled: '#7cc4ff' };
  var F = { display: '"Barlow Condensed", "Arial Narrow", sans-serif', body: '"DM Sans", Arial, sans-serif', mono: '"DM Mono", "Courier New", monospace' };
  var slug = (location.pathname.replace(/\.html$/, '').replace(/\/$/, '').split('/').pop()) || '';
  var PREF_KEY = 'ac_card_prefs';

  function prefs() { try { var p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); return { name: typeof p.name === 'string' ? p.name : '', demo: p.demo !== false, qr: !!p.qr }; } catch (e) { return { name: '', demo: true, qr: false }; } }
  function savePrefs(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) {} }
  // Shared moderation (ac-names.js): ≤24 characters, international names allowed, abuse/links/contact details rejected.
  function nameCheck(s) { return window.acNames ? window.acNames.check(s) : { name: '', ok: true }; }
  function cleanName(s) { return nameCheck(s).name; }

  /* ---------- data ---------- */
  var DEMO = /^(Age group|Sex)$/, CTX = /^(Position|Compared to|Height|Lift|Bodyweight|Timing)$/;
  function rows(rec) {
    var out = (rec.results || []).map(function (r) {
      var lab = /^(Avg|Predicted)$/i.test(r[0]) ? r[0] + ' speed' : r[0];
      return [lab + (r[2] === 'estimated' && !/est/i.test(lab) ? ' (est.)' : ''), r[1]];
    });
    (rec.inputs || []).forEach(function (x) { if (out.length < 3 && x[1] && !DEMO.test(x[0]) && !CTX.test(x[0]) && !/not sure|any position/i.test(x[1])) out.push([x[0], x[1]]); });
    return out.slice(0, 3);
  }
  function data(opt) {
    opt = opt || prefs();
    var H = window.acHistory; if (!H) return { err: 'Sharing isn’t available on this page.' };
    var res = document.getElementById('results');
    if (!res || !res.classList.contains('visible')) return { err: 'Calculate your result first, then make your card.' };
    var rec = H.current();
    if (!rec) return { err: 'Calculate your result first, then make your card.' };
    if (rec.err) return { err: rec.err.replace('save this result', 'make a share card') };
    var cfg = (window.AC_HIST_CFG || {})[rec.c] || {}, cmp = H.compare(rec);
    var demoItems = (rec.inputs || []).filter(function (x) { return x[1] && DEMO.test(x[0]); }).map(function (x) { return x[1]; });
    var hasDemo = demoItems.length > 0 || !!(rec.ref && rec.ref.demo);
    var showDemo = opt.demo !== false;
    var ctx = (rec.inputs || []).filter(function (x) { return x[1] && CTX.test(x[0]) && !/any position/i.test(x[1]); }).slice(0, 2)
      .map(function (x) { return x[0] === 'Compared to' ? 'vs ' + x[1] : x[0] === 'Timing' ? 'hand-timed' : x[1]; });
    var context = [H.dateLabel(new Date().toISOString())].concat(showDemo ? demoItems : [], ctx).join('  ·  ');
    var ref = null;
    if (rec.ref) {
      var who = rec.ref.demo && !showDemo ? null : rec.ref.who;
      ref = { main: rec.ref.main, good: /above|faster/.test(rec.ref.main),
        sub: (who ? 'Average for ' + who + ': ' + rec.ref.avg : 'vs the average for your age group and sex') + (rec.ref.kind === 'estimated' ? ' (est.)' : '') };
    }
    var pct = rec.pct != null ? Math.max(1, Math.min(99, Math.round(rec.pct))) : null;
    var tier = (rec.tier || '').toUpperCase();
    // Elite/achievement styling is for performances only (not body measurements like wingspan).
    var elite = !!rec.better && ((pct != null && pct >= 90) || /\b(ELITE|EXCEPTIONAL)\b/.test(tier));
    // Lime means good: low tiers are drawn in white so a weak result never looks like an achievement.
    var tierGood = pct != null ? pct >= 60 : !/UNTRAINED|BELOW|POOR|NOT YET|SHORT|BEGINNER/.test(tier);
    var pb = !!(cmp.prev && cmp.newPb);
    var badges = [];
    if (pb) badges.push({ kind: 'pb', text: 'NEW PERSONAL BEST' });
    else if (cmp.prev && cmp.change && cmp.change !== 'no change') badges.push({ kind: 'change', text: cmp.change + ' vs last test' });
    if (elite) badges.push({ kind: 'elite', text: /TOP/.test(tier) || pct == null ? 'ELITE' : pct >= 97 ? 'ELITE · TOP 3%' : 'ELITE · TOP 10%' });
    return {
      calc: (cfg.name || rec.c).toUpperCase(), label: rec.label.toUpperCase(),
      value: rec.cu === 'x' ? rec.val.toFixed(2) + '×' : H.fmt(rec.val, rec.cu, rec.u),
      kind: rec.kind, kindLabel: H.KIND[rec.kind].toUpperCase(), pct: pct, tier: tier, tierColor: tierGood ? C.accent : C.text, elite: elite, pb: pb, badges: badges,
      ref: ref, results: rows(rec), context: context, hasDemo: hasDemo, showDemo: showDemo,
      name: cleanName(opt.name), qr: !!opt.qr,
      cta: rec.better ? 'Can you beat my score?' : 'How do you measure up?',
      path: rec.c, url: 'athletecalculator.com/' + rec.c,
      qrUrl: window.acCampaignUrl(rec.c, 'sharecard', 'qr'),
      file: rec.c
    };
  }

  /* ---------- layout ---------- */
  function T(text, x, y, size, o) { return Object.assign({ t: 'text', text: String(text), x: x, y: y, size: size, family: 'body', weight: 400, color: C.text, align: 'center', max: 900 }, o || {}); }
  function badgesW(items, size) { return items.reduce(function (s, b) { return s + b.text.length * size * 0.6 + size * (b.kind === 'pb' ? 2.6 : 1.6); }, 0) + (items.length - 1) * 16; }
  // Approximate bounding box of an operation (used by tests to check safe areas and overlaps).
  function box(o) {
    var s = o.size || 0;
    if (o.t === 'text') {
      var l = o.align === 'center' ? o.x - o.max / 2 : o.align === 'left' ? o.x : o.x - o.max;
      return { top: o.y - s * 0.78, bottom: o.y + s * 0.22, left: l, right: l + o.max };
    }
    if (o.t === 'brand') { var bw = s * 5.6, bl = o.align === 'center' ? o.x - bw / 2 : o.x; return { top: o.y - s * 0.75, bottom: o.y + s * 0.2, left: bl, right: bl + bw }; }
    if (o.t === 'pill') { var pw = o.text.length * s * 0.7 + s * 1.6; return { top: o.y - s * 0.95, bottom: o.y + s * 0.95, left: o.x - pw / 2, right: o.x + pw / 2 }; }
    if (o.t === 'badges') { var w = Math.min(badgesW(o.items, s), o.max); return { top: o.y - s * 0.95, bottom: o.y + s * 0.95, left: o.x - w / 2, right: o.x + w / 2 }; }
    if (o.t === 'gauge') return { top: o.y - o.r - o.lw / 2, bottom: o.y + o.lw / 2, left: o.x - o.r - o.lw / 2, right: o.x + o.r + o.lw / 2 };
    if (o.t === 'row') return { top: o.y - s, bottom: o.y + s, left: o.x1, right: o.x2 };
    if (o.t === 'qr') return { top: o.y, bottom: o.y + o.size, left: o.x, right: o.x + o.size };
    return null;
  }
  // Stack blocks between `top` and `bottom`: drop lowest-priority optional blocks until they fit, then spread them out.
  function stack(blocks, top, bottom, maxGap) {
    var keep = blocks.slice(), minGap = 22;
    function need() { return keep.reduce(function (s, b) { return s + b.h; }, 0) + minGap * Math.max(0, keep.length - 1); }
    while (need() > bottom - top) {
      var drop = keep.filter(function (b) { return b.p; }).sort(function (a, b) { return b.p - a.p; })[0];
      if (!drop) break;
      keep.splice(keep.indexOf(drop), 1);
    }
    var n = Math.max(0, keep.length - 1), sumH = keep.reduce(function (s, b) { return s + b.h; }, 0), free = bottom - top - sumH;
    var gap = n ? Math.min(maxGap, Math.max(minGap, free / n)) : 0;
    var y = top + Math.max(0, (free - gap * n) / 2), ops = [];
    keep.forEach(function (b) { ops = ops.concat(b.draw(y)); y += b.h + gap; });
    return ops;
  }
  function refBlock(d, cx, mw, big, g) {
    return { h: big ? 100 : 84, p: 2, draw: function (y) {
      return [T(d.ref.main, cx, y + (big ? 44 : 38), big ? 42 : 36, { weight: 700, color: d.ref.good ? C.accent : C.text, max: mw, g: g }),
        T(d.ref.sub, cx, y + (big ? 86 : 74), big ? 26 : 22, { color: C.mid, max: mw, g: g })]; } };
  }
  function badgeBlock(d, cx, mw, size) { return { h: size * 2.2, p: 1, draw: function (y) { return [{ t: 'badges', x: cx, y: y + size * 1.1, size: size, items: d.badges, max: mw, g: 'badges' }]; } }; }
  function rowBlocks(d, x1, x2, size, rh) {
    return d.results.map(function (r, i) { return { h: rh, p: 3 + i, draw: function (y) { return [{ t: 'row', x1: x1, x2: x2, y: y + rh / 2, size: size, label: r[0], value: r[1], g: 'row' + i }]; } }; });
  }
  function footer(d, S, key) {
    var sq = key === 'square', o = [];
    if (d.qr) {
      var qs = sq ? 190 : 220, lw = S.right - qs - 30 - S.left;
      o.push({ t: 'qr', x: S.right - qs, y: S.bottom - qs, size: qs, url: d.qrUrl, g: 'footer' });
      o.push(T(d.cta, S.left, S.bottom - (sq ? 135 : 160), sq ? 38 : 44, { weight: 700, align: 'left', max: lw, g: 'footer' }));
      o.push(T('ATHLETECALCULATOR.COM', S.left, S.bottom - (sq ? 52 : 74), sq ? 58 : 64, { family: 'display', weight: 900, color: C.accent, align: 'left', max: lw, g: 'footer' }));
      o.push(T('/' + d.path, S.left, S.bottom - (sq ? 10 : 22), sq ? 20 : 24, { family: 'mono', weight: 500, color: C.mid, align: 'left', max: lw, g: 'footer' }));
      return { ops: o, top: S.bottom - qs - 10 };
    }
    var cx = (S.left + S.right) / 2, mw = S.right - S.left;
    o.push(T(d.cta, cx, S.bottom - (sq ? 130 : 150), sq ? 42 : 48, { weight: 700, max: mw, g: 'footer' }));
    o.push(T('ATHLETECALCULATOR.COM', cx, S.bottom - (sq ? 44 : 60), sq ? 72 : 80, { family: 'display', weight: 900, color: C.accent, max: mw, g: 'footer' }));
    o.push(T('/' + d.path, cx, S.bottom - (sq ? 6 : 14), sq ? 20 : 24, { family: 'mono', weight: 500, color: C.mid, max: mw, g: 'footer' }));
    return { ops: o, top: S.bottom - (sq ? 175 : 200) };
  }
  function plan(d, key) {
    var W = SIZES[key][0], H = SIZES[key][1], S = SAFE[key], ops = [{ t: 'bg', w: W, h: H }];
    if (d.elite) ops.push({ t: 'frame', w: W, h: H });
    var f = footer(d, S, key), cx = 540, mw = S.right - S.left, kc = C[d.kind] || C.mid;
    if (key === 'story') {
      var blocks = [];
      blocks.push({ h: 52 + (d.name ? 48 : 0) + 68, draw: function (y) {
        var o = [{ t: 'brand', x: cx, y: y + 46, size: 56, align: 'center', g: 'header' }], yy = y + 52;
        if (d.name) { o.push(T(d.name, cx, yy + 38, 38, { weight: 700, max: mw, g: 'header' })); yy += 48; }
        o.push(T(d.calc, cx, yy + 28, 24, { family: 'mono', weight: 500, color: C.mid, spacing: 4, max: mw, g: 'header' }));
        o.push(T(d.context, cx, yy + 60, 22, { family: 'mono', color: C.muted, max: mw, g: 'header' }));
        return o; } });
      blocks.push({ h: 296, draw: function (y) {
        return [T(d.label, cx, y + 26, 28, { family: 'mono', weight: 500, color: C.mid, spacing: 3, max: mw, g: 'value' }),
          T(d.value, cx, y + 214, 200, { family: 'display', weight: 900, max: 860, g: 'value' }),
          { t: 'pill', x: cx, y: y + 268, size: 24, text: d.kindLabel, color: kc, g: 'value' }]; } });
      if (d.pct != null) {
        blocks.push({ h: 250, draw: function (y) {
          return [{ t: 'gauge', x: cx, y: y + 215, r: 190, lw: 28, pct: d.pct, elite: d.elite, g: 'gauge' },
            T(d.pct, cx, y + 182, 160, { family: 'display', weight: 900, color: C.accent, max: 330, g: 'gauge' }),
            T('EST. PERCENTILE', cx, y + 232, 22, { family: 'mono', weight: 500, color: C.mid, spacing: 4, max: 330, g: 'gauge' })]; } });
        if (d.tier) blocks.push({ h: 96, draw: function (y) { return [T(d.tier, cx, y + 78, 84, { family: 'display', weight: 900, color: d.tierColor, max: mw, g: 'tier' })]; } });
      } else if (d.tier) blocks.push({ h: 130, draw: function (y) { return [T(d.tier, cx, y + 102, 110, { family: 'display', weight: 900, color: d.tierColor, max: mw, g: 'tier' })]; } });
      if (d.ref) blocks.push(refBlock(d, cx, mw, true, 'ref'));
      if (d.badges.length) blocks.push(badgeBlock(d, cx, mw, 34));
      blocks = blocks.concat(rowBlocks(d, S.left + 10, S.right - 10, 32, 76));
      ops = ops.concat(stack(blocks, S.top, f.top - 24, 70));
    } else {
      ops.push({ t: 'brand', x: S.left, y: 118, size: 54, align: 'left', g: 'header' });
      ops.push(T(d.context, S.left, 158, 20, { family: 'mono', color: C.muted, align: 'left', max: 460, g: 'header' }));
      if (d.name) {
        ops.push(T(d.name, S.right, 112, 34, { weight: 700, align: 'right', max: 440, g: 'header2' }));
        ops.push(T(d.calc, S.right, 154, 20, { family: 'mono', weight: 500, color: C.mid, align: 'right', spacing: 3, max: 440, g: 'header2' }));
      } else ops.push(T(d.calc, S.right, 116, 22, { family: 'mono', weight: 500, color: C.mid, align: 'right', spacing: 3, max: 440, g: 'header2' }));
      ops.push({ t: 'line', x1: S.left, x2: S.right, y: 188 });
      var two = d.pct != null || !!d.tier, lx = two ? 295 : cx, lw = two ? 440 : mw;
      ops.push(T(d.label, lx, 290, 26, { family: 'mono', weight: 500, color: C.mid, spacing: 3, max: lw, g: 'value' }));
      ops.push(T(d.value, lx, 450, 170, { family: 'display', weight: 900, max: lw, g: 'value' }));
      ops.push({ t: 'pill', x: lx, y: 525, size: 24, text: d.kindLabel, color: kc, g: 'value' });
      if (d.pct != null) {
        ops.push({ t: 'gauge', x: 790, y: 470, r: 165, lw: 24, pct: d.pct, elite: d.elite, g: 'gauge' });
        ops.push(T(d.pct, 790, 445, 135, { family: 'display', weight: 900, color: C.accent, max: 300, g: 'gauge' }));
        ops.push(T('EST. PERCENTILE', 790, 495, 20, { family: 'mono', weight: 500, color: C.mid, spacing: 3, max: 300, g: 'gauge' }));
        if (d.tier) ops.push(T(d.tier, 790, 580, 56, { family: 'display', weight: 900, color: d.tierColor, max: 400, g: 'tier' }));
      } else if (d.tier) ops.push(T(d.tier, 790, 445, 76, { family: 'display', weight: 900, color: d.tierColor, max: 400, g: 'tier' }));
      var mid = [];
      if (d.ref) mid.push(refBlock(d, cx, mw, false, 'ref'));
      if (d.badges.length) mid.push(badgeBlock(d, cx, mw, 28));
      mid = mid.concat(rowBlocks(d, S.left + 10, S.right - 10, 28, 64));
      ops = ops.concat(stack(mid, 622, f.top - 16, 36));
    }
    return ops.concat(f.ops);
  }

  /* ---------- painting ---------- */
  function font(o, size) { return (o.weight || 400) + ' ' + size + 'px ' + F[o.family || 'body']; }
  function spacing(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = (px || 0) + 'px'; }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fitSize(ctx, o) { var s = o.size; ctx.font = font(o, s); while (s > 12 && ctx.measureText(o.text).width > o.max) { s -= 2; ctx.font = font(o, s); } return s; }
  function star(ctx, x, y, r) { ctx.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } ctx.closePath(); ctx.fill(); }
  function paint(ctx, ops) {
    ops.forEach(function (o) {
      ctx.save(); spacing(ctx, 0); ctx.textBaseline = 'alphabetic';
      if (o.t === 'bg') {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, o.w, o.h);
        ctx.strokeStyle = 'rgba(255,255,255,0.025)'; ctx.lineWidth = 1;
        for (var gx = 0; gx <= o.w; gx += 60) { ctx.beginPath(); ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, o.h); ctx.stroke(); }
        for (var gy = 0; gy <= o.h; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy + 0.5); ctx.lineTo(o.w, gy + 0.5); ctx.stroke(); }
        var g = ctx.createRadialGradient(o.w / 2, o.h * 0.35, 0, o.w / 2, o.h * 0.35, o.w * 0.8);
        g.addColorStop(0, 'rgba(170,255,0,0.10)'); g.addColorStop(1, 'rgba(170,255,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, o.w, o.h);
      } else if (o.t === 'frame') {
        ctx.shadowColor = 'rgba(170,255,0,0.55)'; ctx.shadowBlur = 36; ctx.strokeStyle = C.accent; ctx.lineWidth = 8;
        rr(ctx, 22, 22, o.w - 44, o.h - 44, 34); ctx.stroke();
      } else if (o.t === 'brand') {
        ctx.font = font({ family: 'display', weight: 900 }, o.size);
        var a = 'ATHLETE', b = 'CALC', wa = ctx.measureText(a).width, wb = ctx.measureText(b).width, x0 = o.align === 'center' ? o.x - (wa + wb) / 2 : o.x;
        ctx.textAlign = 'left'; ctx.fillStyle = C.text; ctx.fillText(a, x0, o.y); ctx.fillStyle = C.accent; ctx.fillText(b, x0 + wa, o.y);
      } else if (o.t === 'text') {
        spacing(ctx, o.spacing); var s = fitSize(ctx, o); ctx.font = font(o, s);
        ctx.fillStyle = o.color; ctx.textAlign = o.align; ctx.fillText(o.text, o.x, o.y);
      } else if (o.t === 'line') {
        ctx.strokeStyle = C.border; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(o.x1, o.y); ctx.lineTo(o.x2, o.y); ctx.stroke();
      } else if (o.t === 'pill') {
        spacing(ctx, 3); ctx.font = font({ family: 'mono', weight: 500 }, o.size);
        var w = ctx.measureText(o.text).width + o.size * 1.6, h = o.size * 1.9;
        rr(ctx, o.x - w / 2, o.y - h / 2, w, h, h / 2); ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fill(); ctx.strokeStyle = o.color; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = o.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.text, o.x, o.y + o.size * 0.05);
      } else if (o.t === 'badges') {
        var s2 = o.size + 2, items = o.items, widths;
        do { s2 -= 2; ctx.font = font({ family: 'body', weight: 700 }, s2); widths = items.map(function (b) { return ctx.measureText(b.text).width + s2 * (b.kind === 'pb' ? 2.6 : 1.6); }); }
        while (widths.reduce(function (t, x) { return t + x; }, 0) + (items.length - 1) * 16 > o.max && s2 > 14);
        var total = widths.reduce(function (t, x) { return t + x; }, 0) + (items.length - 1) * 16, bx = o.x - total / 2, bh = s2 * 1.9;
        items.forEach(function (b, i) {
          var bw = widths[i], by = o.y - bh / 2;
          ctx.save(); rr(ctx, bx, by, bw, bh, bh / 2);
          if (b.kind === 'pb') { ctx.fillStyle = C.gold; ctx.fill(); ctx.fillStyle = C.bg; star(ctx, bx + s2 * 1.05, o.y, s2 * 0.48); }
          else if (b.kind === 'elite') { ctx.shadowColor = 'rgba(170,255,0,0.6)'; ctx.shadowBlur = 18; ctx.fillStyle = C.accent; ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = C.bg; }
          else { ctx.strokeStyle = C.mid; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = C.text; }
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(b.text, bx + bw / 2 + (b.kind === 'pb' ? s2 * 0.5 : 0), o.y + s2 * 0.05);
          ctx.restore(); bx += bw + 16;
        });
      } else if (o.t === 'gauge') {
        ctx.lineCap = 'round'; ctx.lineWidth = o.lw;
        ctx.strokeStyle = '#1a222b'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, Math.PI, 2 * Math.PI); ctx.stroke();
        if (o.elite) { ctx.shadowColor = 'rgba(170,255,0,0.7)'; ctx.shadowBlur = 28; }
        ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, Math.PI, Math.PI + Math.PI * o.pct / 100); ctx.stroke();
      } else if (o.t === 'row') {
        var hh = o.size * 2; rr(ctx, o.x1, o.y - hh / 2, o.x2 - o.x1, hh, 14); ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fill();
        ctx.textBaseline = 'middle';
        var vo = { family: 'body', weight: 700, size: o.size, text: o.value, max: (o.x2 - o.x1) * 0.55 }, vs = fitSize(ctx, vo); ctx.font = font(vo, vs);
        var vw = ctx.measureText(o.value).width;
        ctx.textAlign = 'right'; ctx.fillStyle = C.text; ctx.fillText(o.value, o.x2 - 28, o.y);
        var lo = { family: 'body', weight: 400, size: o.size, text: o.label, max: o.x2 - o.x1 - vw - 90 }, ls = fitSize(ctx, lo);
        ctx.font = font(lo, ls); ctx.textAlign = 'left'; ctx.fillStyle = C.mid; ctx.fillText(o.label, o.x1 + 28, o.y);
      } else if (o.t === 'qr' && window.qrcode) {
        var q = window.qrcode(0, 'M'); q.addData(o.url); q.make();
        var n = q.getModuleCount(), cell = o.size / (n + 6), off = cell * 3;
        rr(ctx, o.x, o.y, o.size, o.size, 18); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.fillStyle = C.bg;
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(Math.floor(o.x + off + c * cell), Math.floor(o.y + off + r * cell), Math.ceil(cell), Math.ceil(cell));
      }
      ctx.restore();
    });
  }

  /* ---------- resources ---------- */
  var fontsReady = null, qrReady = null;
  function loadFonts() {
    if (fontsReady) return fontsReady;
    var list = ['900 100px "Barlow Condensed"', '500 30px "DM Mono"', '400 30px "DM Sans"', '700 30px "DM Sans"'];
    fontsReady = (document.fonts && document.fonts.load) ? Promise.all(list.map(function (f) { return document.fonts.load(f).catch(function () {}); })) : Promise.resolve();
    return fontsReady;
  }
  // The QR library (qrcode-generator, MIT) is self-hosted and only loaded when someone turns the QR code on.
  function loadQr() {
    if (window.qrcode) return Promise.resolve(true);
    if (qrReady) return qrReady;
    qrReady = new Promise(function (ok) {
      var s = document.createElement('script'); s.src = '/vendor/qrcode-generator.js'; s.async = true;
      var done = false, finish = function (v) { if (done) return; done = true; if (!v) qrReady = null; ok(v); };
      s.onload = function () { finish(!!window.qrcode); }; s.onerror = function () { finish(false); };
      setTimeout(function () { finish(!!window.qrcode); }, 5000); // slow or blocked network: draw the card without the QR code
      document.head.appendChild(s);
    });
    return qrReady;
  }
  function render(d, key) {
    var c = document.createElement('canvas'); c.width = SIZES[key][0]; c.height = SIZES[key][1];
    var ctx = c.getContext && c.getContext('2d'); if (!ctx) return null;
    paint(ctx, plan(d, key)); return c;
  }
  function toBlob(c) { return new Promise(function (ok) { if (c.toBlob) c.toBlob(ok, 'image/png'); else ok(null); }); }
  function track(name, extra) { if (window.gtag) gtag('event', name, Object.assign({ calc: slug, format: state.key }, extra || {})); }

  /* ---------- modal ---------- */
  var state = { key: 'story', blob: null, url: null, d: null, opt: null, seq: 0 };
  function modal() {
    var m = document.getElementById('ac-card');
    if (m) return m;
    m = document.createElement('div'); m.className = 'ac-card-wrap'; m.id = 'ac-card';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Share card');
    m.innerHTML = '<div class="ac-card-box"><div class="ac-card-top"><strong>Your share card</strong><button type="button" class="ac-card-x" data-card="close" aria-label="Close">✕</button></div>' +
      '<div class="ac-card-tabs" role="tablist"><button type="button" data-card="story" class="on" role="tab">Story 9:16</button><button type="button" data-card="square" role="tab">Square 1:1</button></div>' +
      '<div class="ac-card-prev"><img alt="Share card preview" id="ac-card-img"><p class="ac-card-msg" id="ac-card-msg"></p></div>' +
      '<div class="ac-card-opts"><label class="ac-card-name"><span>Name on card <em>(optional)</em></span><input id="ac-card-name" type="text" maxlength="24" autocomplete="nickname" placeholder="e.g. Jordan"></label><p class="ac-card-name-msg" id="ac-card-name-msg" aria-live="polite"></p>' +
      '<label class="ac-card-chk" id="ac-card-demo-row"><input type="checkbox" id="ac-card-demo"> Show age group &amp; sex</label>' +
      '<label class="ac-card-chk"><input type="checkbox" id="ac-card-qr"> Add a QR code to this calculator</label></div>' +
      '<div class="ac-card-chal" id="ac-card-chal-wrap"><button type="button" data-card="challenge" id="ac-card-chal">Send a challenge link</button>' +
      '<label class="ac-card-chk"><input type="checkbox" id="ac-card-chal-name"> Include my name in the link</label><p class="ac-chal-status" id="ac-card-chal-status" aria-live="polite"></p></div>' +
      '<div class="ac-card-btns"><button type="button" data-card="share" id="ac-card-share">Share image</button><button type="button" data-card="download" id="ac-card-dl">Download</button></div>' +
      '<p class="ac-card-note">Made on your device. Nothing is uploaded. Your name and settings stay in this browser.</p></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-card]');
      if (e.target === m || (b && b.getAttribute('data-card') === 'close')) { close(); return; }
      if (!b) return;
      var a = b.getAttribute('data-card');
      if (a === 'story' || a === 'square') { state.key = a; [].forEach.call(m.querySelectorAll('.ac-card-tabs button'), function (x) { x.classList.toggle('on', x === b); }); draw(true); }
      if (a === 'download') download();
      if (a === 'share') shareFile();
      if (a === 'challenge') sendChallenge();
    });
    var timer = null;
    m.querySelector('#ac-card-name').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(update, 350); });
    m.querySelector('#ac-card-demo').addEventListener('change', update);
    m.querySelector('#ac-card-qr').addEventListener('change', update);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('open')) close(); });
    return m;
  }
  function readOpts() {
    var raw = document.getElementById('ac-card-name').value, chk = nameCheck(raw);
    document.getElementById('ac-card-name-msg').textContent = chk.ok ? '' : 'That name can’t be used on cards, so it will say “Anonymous Athlete”.';
    return { name: chk.ok ? chk.name : chk.name, rawOk: chk.ok, demo: document.getElementById('ac-card-demo').checked, qr: document.getElementById('ac-card-qr').checked };
  }
  function update() { state.opt = readOpts(); savePrefs({ name: state.opt.rawOk ? state.opt.name : '', demo: state.opt.demo, qr: state.opt.qr }); state.d = data(state.opt); return draw(true); }
  function close() { var m = document.getElementById('ac-card'); if (m) m.classList.remove('open'); document.documentElement.style.overflow = ''; }
  function fileName() { return ('athletecalc-' + state.d.file + '-' + state.key).replace(/[^a-z0-9-]/gi, '-').toLowerCase() + '.png'; }
  function draw(created) {
    var img = document.getElementById('ac-card-img'), msg = document.getElementById('ac-card-msg'), m = document.getElementById('ac-card'), seq = ++state.seq;
    m.querySelector('.ac-card-prev').className = 'ac-card-prev ac-card-prev--' + state.key;
    if (state.d.err) { img.style.display = 'none'; msg.textContent = state.d.err; m.classList.add('is-err'); return Promise.resolve(); }
    m.classList.remove('is-err'); msg.textContent = 'Drawing your card…';
    document.getElementById('ac-card-demo-row').style.display = state.d.hasDemo ? '' : 'none';
    return Promise.all([loadFonts(), state.d.qr ? loadQr() : Promise.resolve(true)]).then(function (r) {
      if (seq !== state.seq) return;
      var c = render(state.d, state.key);
      if (!c) { img.style.display = 'none'; msg.textContent = 'Your browser can’t draw images here. Use Share My Results instead.'; m.classList.add('is-err'); return; }
      return toBlob(c).then(function (blob) {
        if (seq !== state.seq) return;
        state.blob = blob; if (state.url && state.url.indexOf('blob:') === 0) URL.revokeObjectURL(state.url);
        state.url = blob ? URL.createObjectURL(blob) : c.toDataURL('image/png');
        img.src = state.url; img.style.display = '';
        msg.textContent = state.d.qr && !r[1] ? 'The QR code couldn’t load. Your card works without it.' : '';
        var canFile = false;
        try { canFile = !!(blob && navigator.canShare && navigator.canShare({ files: [new File([blob], fileName(), { type: 'image/png' })] })); } catch (e) {}
        document.getElementById('ac-card-share').style.display = canFile ? '' : 'none';
        if (created) track('share_card_create', { qr: !!state.d.qr, name: !!state.d.name, demo_hidden: state.d.hasDemo && !state.d.showDemo });
      });
    });
  }
  function download() {
    if (!state.url) return;
    var a = document.createElement('a'); a.href = state.url; a.download = fileName(); document.body.appendChild(a); a.click(); a.remove();
    track('share_card_download');
  }
  function shareFile() {
    if (!state.blob) return;
    var f = new File([state.blob], fileName(), { type: 'image/png' });
    track('share_card_share_attempt');
    navigator.share({ files: [f], title: document.title, text: state.d.cta + ' ' + window.acCampaignUrl(state.d.file, 'sharecard', 'share') })
      .then(function () { track('share_card_share', { outcome: 'shared' }); }, function (e) { track('share_card_share', { outcome: e && e.name === 'AbortError' ? 'cancelled' : 'error' }); });
  }
  // Challenge links are anonymous unless "Include my name" is ticked (it starts unticked every time).
  function sendChallenge() {
    if (!window.acChallenge || !window.acHistory) return;
    var withName = document.getElementById('ac-card-chal-name').checked;
    return window.acChallenge.send(window.acHistory.current(), withName ? document.getElementById('ac-card-name').value : '', document.getElementById('ac-card-chal-status'));
  }
  window.acCard = function () {
    var m = modal(), p = prefs();
    document.getElementById('ac-card-name').value = p.name; document.getElementById('ac-card-demo').checked = p.demo; document.getElementById('ac-card-qr').checked = p.qr;
    document.getElementById('ac-card-chal-name').checked = false; document.getElementById('ac-card-chal-status').textContent = '';
    var cur = window.acHistory && window.acHistory.current();
    document.getElementById('ac-card-chal-wrap').style.display = window.acChallenge && window.acChallenge.supported(cur) ? '' : 'none';
    state.opt = p; state.d = data(p);
    m.classList.add('open'); document.documentElement.style.overflow = 'hidden';
    track('share_card_open');
    return draw(true);
  };
  window.acCard.data = data; window.acCard.plan = plan; window.acCard.box = box; window.acCard.SIZES = SIZES; window.acCard.SAFE = SAFE;
})();
