/* Downloadable share cards. Drawn in the browser on a <canvas> from the same result record the
   history feature uses — no server, no image service, no cost. Two sizes: Instagram Story (1080×1920)
   and square (1080×1080). plan() returns the list of drawing operations (testable without a canvas);
   paint() draws them. */
(function () {
  var SIZES = { story: [1080, 1920], square: [1080, 1080] };
  var C = { bg: '#080c10', surface: '#0f1419', border: '#1e2832', accent: '#aaff00', text: '#e8edf2', mid: '#8a96a4', muted: '#5a6470',
    measured: '#aaff00', estimated: '#ffc35a', modeled: '#7cc4ff' };
  var F = { display: '"Barlow Condensed", "Arial Narrow", sans-serif', body: '"DM Sans", Arial, sans-serif', mono: '"DM Mono", "Courier New", monospace' };
  var slug = (location.pathname.replace(/\.html$/, '').replace(/\/$/, '').split('/').pop()) || '';

  // Card rows: the calculator's results first; if there are fewer than three, the athlete's other inputs
  // (the set for a 1RM, the tests behind a RAS) fill the space. Estimated values are labeled "(est.)".
  function rows(rec, ctxKeys) {
    var out = (rec.results || []).map(function (r) {
      var lab = /^(Avg|Predicted)$/i.test(r[0]) ? r[0] + ' speed' : r[0];
      return [lab + (r[2] === 'estimated' && !/est/i.test(lab) ? ' (est.)' : ''), r[1]];
    });
    (rec.inputs || []).forEach(function (x) { if (out.length < 3 && x[1] && !ctxKeys.test(x[0]) && !/not sure|any position/i.test(x[1])) out.push([x[0], x[1]]); });
    return out.slice(0, 3);
  }
  function data() {
    var H = window.acHistory; if (!H) return { err: 'Sharing isn’t available on this page.' };
    var res = document.getElementById('results');
    if (!res || !res.classList.contains('visible')) return { err: 'Calculate your result first, then make your card.' };
    var rec = H.current();
    if (!rec) return { err: 'Calculate your result first, then make your card.' };
    if (rec.err) return { err: rec.err.replace('save this result', 'make a share card') };
    var cfg = (window.AC_HIST_CFG || {})[rec.c] || {}, cmp = H.compare(rec);
    var value = rec.cu === 'x' ? rec.val.toFixed(2) + '×' : H.fmt(rec.val, rec.cu, rec.u);
    var ctxKeys = /^(Age group|Sex|Position|Compared to|Height|Lift|Bodyweight)$/;
    var context = (rec.inputs || []).filter(function (x) { return x[1] && ctxKeys.test(x[0]); }).slice(0, 3).map(function (x) { return x[0] === 'Compared to' ? 'vs ' + x[1] : x[1]; });
    var compare = null;
    if (cmp.prev && cmp.newPb) compare = 'New personal best';
    else if (cmp.prev && cmp.change && cmp.change !== 'no change') compare = cmp.change.replace(/^\+/, '+') + ' vs last test';
    return {
      calc: (cfg.name || rec.c).toUpperCase(), label: rec.label.toUpperCase(), value: value, kind: rec.kind, kindLabel: H.KIND[rec.kind].toUpperCase(),
      pct: rec.pct != null ? Math.max(1, Math.min(99, Math.round(rec.pct))) : null, tier: (rec.tier || '').toUpperCase(),
      results: rows(rec, ctxKeys),
      context: [H.dateLabel(new Date().toISOString())].concat(context).join('  ·  '),
      compare: compare, url: 'athletecalculator.com/' + rec.c, file: rec.c
    };
  }

  /* ---------- layout ---------- */
  function T(text, x, y, size, o) { return Object.assign({ t: 'text', text: String(text), x: x, y: y, size: size, family: 'body', weight: 400, color: C.text, align: 'center', max: 940 }, o || {}); }
  function plan(d, key) {
    var W = SIZES[key][0], H = SIZES[key][1], ops = [{ t: 'bg', w: W, h: H }], sq = key === 'square';
    var kc = C[d.kind] || C.mid;
    if (!sq) {
      ops.push({ t: 'brand', x: 540, y: 175, size: 72, align: 'center' });
      ops.push(T(d.calc, 540, 250, 30, { family: 'mono', weight: 500, color: C.mid, spacing: 4 }));
      ops.push({ t: 'line', x1: 90, x2: 990, y: 305 });
      ops.push(T(d.label, 540, 430, 36, { family: 'mono', weight: 500, color: C.mid, spacing: 3 }));
      ops.push(T(d.value, 540, 650, 280, { family: 'display', weight: 900, max: 920 }));
      ops.push({ t: 'pill', x: 540, y: 735, size: 28, text: d.kindLabel, color: kc });
      var y = 1000;
      if (d.pct != null) {
        ops.push({ t: 'gauge', x: 540, y: 1150, r: 250, lw: 34, pct: d.pct });
        ops.push(T(d.pct, 540, 1110, 210, { family: 'display', weight: 900, color: C.accent }));
        ops.push(T('EST. PERCENTILE', 540, 1170, 30, { family: 'mono', weight: 500, color: C.mid, spacing: 4 }));
        if (d.tier) ops.push(T(d.tier, 540, 1300, 96, { family: 'display', weight: 900, color: C.accent, max: 900 }));
        y = 1390;
      } else {
        if (d.tier) ops.push(T(d.tier, 540, 1000, 120, { family: 'display', weight: 900, color: C.accent, max: 900 }));
        y = d.tier ? 1110 : 920;
      }
      if (d.compare) { ops.push({ t: 'badge', x: 540, y: y, size: 40, text: d.compare }); y += 110; } else y += 40;
      d.results.slice(0, 3).forEach(function (r, i) { ops.push({ t: 'row', x1: 100, x2: 980, y: y + i * 92, size: 36, label: r[0], value: r[1] }); });
      ops.push(T(d.context, 540, 1765, 30, { color: C.mid, max: 940 }));
      ops.push(T(d.url, 540, 1845, 34, { family: 'mono', weight: 500, color: C.accent, max: 940 }));
    } else {
      ops.push({ t: 'brand', x: 80, y: 120, size: 56, align: 'left' });
      ops.push(T(d.calc, 1000, 112, 24, { family: 'mono', weight: 500, color: C.mid, align: 'right', spacing: 3, max: 460 }));
      ops.push({ t: 'line', x1: 80, x2: 1000, y: 165 });
      var cx = d.pct != null || d.tier ? 300 : 540, mw = cx === 540 ? 900 : 460;
      ops.push(T(d.label, cx, 330, 28, { family: 'mono', weight: 500, color: C.mid, spacing: 3, max: mw }));
      ops.push(T(d.value, cx, 500, 200, { family: 'display', weight: 900, max: mw }));
      ops.push({ t: 'pill', x: cx, y: 575, size: 24, text: d.kindLabel, color: kc });
      if (d.pct != null) {
        ops.push({ t: 'gauge', x: 790, y: 500, r: 180, lw: 26, pct: d.pct });
        ops.push(T(d.pct, 790, 470, 150, { family: 'display', weight: 900, color: C.accent }));
        ops.push(T('EST. PERCENTILE', 790, 520, 22, { family: 'mono', weight: 500, color: C.mid, spacing: 3 }));
        if (d.tier) ops.push(T(d.tier, 790, 620, 64, { family: 'display', weight: 900, color: C.accent, max: 420 }));
      } else if (d.tier) ops.push(T(d.tier, 790, 470, 84, { family: 'display', weight: 900, color: C.accent, max: 420 }));
      var y2 = 700;
      if (d.compare) { ops.push({ t: 'badge', x: 540, y: y2, size: 34, text: d.compare }); y2 += 95; } else y2 += 20;
      d.results.slice(0, 2).forEach(function (r, i) { ops.push({ t: 'row', x1: 90, x2: 990, y: y2 + i * 76, size: 30, label: r[0], value: r[1] }); });
      ops.push(T(d.context, 540, 975, 24, { color: C.mid, max: 940 }));
      ops.push(T(d.url, 540, 1035, 28, { family: 'mono', weight: 500, color: C.accent, max: 940 }));
    }
    return ops;
  }

  /* ---------- painting ---------- */
  function font(o, size) { return (o.weight || 400) + ' ' + size + 'px ' + F[o.family || 'body']; }
  function spacing(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = (px || 0) + 'px'; }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fitSize(ctx, o) { var s = o.size; ctx.font = font(o, s); while (s > 12 && ctx.measureText(o.text).width > o.max) { s -= 2; ctx.font = font(o, s); } return s; }
  function paint(ctx, ops) {
    ops.forEach(function (o) {
      ctx.save(); spacing(ctx, 0); ctx.textBaseline = 'alphabetic';
      if (o.t === 'bg') {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, o.w, o.h);
        ctx.strokeStyle = 'rgba(255,255,255,0.025)'; ctx.lineWidth = 1;
        for (var gx = 0; gx <= o.w; gx += 60) { ctx.beginPath(); ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, o.h); ctx.stroke(); }
        for (var gy = 0; gy <= o.h; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy + 0.5); ctx.lineTo(o.w, gy + 0.5); ctx.stroke(); }
        var g = ctx.createRadialGradient(o.w / 2, o.h * 0.3, 0, o.w / 2, o.h * 0.3, o.w * 0.75);
        g.addColorStop(0, 'rgba(170,255,0,0.10)'); g.addColorStop(1, 'rgba(170,255,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, o.w, o.h);
      } else if (o.t === 'brand') {
        ctx.font = font({ family: 'display', weight: 900 }, o.size);
        var a = 'ATHLETE', b = 'CALC', wa = ctx.measureText(a).width, wb = ctx.measureText(b).width, x0 = o.align === 'center' ? o.x - (wa + wb) / 2 : o.x;
        ctx.textAlign = 'left'; ctx.fillStyle = C.text; ctx.fillText(a, x0, o.y); ctx.fillStyle = C.accent; ctx.fillText(b, x0 + wa, o.y);
      } else if (o.t === 'text') {
        spacing(ctx, o.spacing); var s = fitSize(ctx, o); ctx.font = font(o, s);
        ctx.fillStyle = o.color; ctx.textAlign = o.align; ctx.fillText(o.text, o.x, o.y);
      } else if (o.t === 'line') {
        ctx.strokeStyle = C.border; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(o.x1, o.y); ctx.lineTo(o.x2, o.y); ctx.stroke();
      } else if (o.t === 'pill' || o.t === 'badge') {
        var pill = o.t === 'pill'; spacing(ctx, pill ? 3 : 0);
        ctx.font = pill ? font({ family: 'mono', weight: 500 }, o.size) : font({ family: 'body', weight: 700 }, o.size);
        var w = ctx.measureText(o.text).width + o.size * 1.6, h = o.size * 1.9, x = o.x - w / 2, y = o.y - h / 2;
        rr(ctx, x, y, w, h, h / 2);
        if (pill) { ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fill(); ctx.strokeStyle = o.color; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = o.color; }
        else { ctx.fillStyle = C.accent; ctx.fill(); ctx.fillStyle = C.bg; }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.text, o.x, o.y + o.size * 0.05);
      } else if (o.t === 'gauge') {
        ctx.lineCap = 'round'; ctx.lineWidth = o.lw;
        ctx.strokeStyle = '#1a222b'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, Math.PI, 2 * Math.PI); ctx.stroke();
        ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, Math.PI, Math.PI + Math.PI * o.pct / 100); ctx.stroke();
      } else if (o.t === 'row') {
        var hh = o.size * 2; rr(ctx, o.x1, o.y - hh / 2, o.x2 - o.x1, hh, 14); ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.font = font({ family: 'body', weight: 700 }, o.size); var vw = ctx.measureText(o.value).width;
        ctx.textAlign = 'right'; ctx.fillStyle = C.text; ctx.fillText(o.value, o.x2 - 28, o.y);
        var lo = { family: 'body', weight: 400, size: o.size, text: o.label, max: o.x2 - o.x1 - vw - 90 }, ls = fitSize(ctx, lo);
        ctx.font = font(lo, ls); ctx.textAlign = 'left'; ctx.fillStyle = C.mid; ctx.fillText(o.label, o.x1 + 28, o.y);
      }
      ctx.restore();
    });
  }

  var fontsReady = null;
  function loadFonts() {
    if (fontsReady) return fontsReady;
    var list = ['900 100px "Barlow Condensed"', '500 30px "DM Mono"', '400 30px "DM Sans"', '700 30px "DM Sans"'];
    fontsReady = (document.fonts && document.fonts.load) ? Promise.all(list.map(function (f) { return document.fonts.load(f).catch(function () {}); })) : Promise.resolve();
    return fontsReady;
  }
  function render(d, key) {
    var c = document.createElement('canvas'); c.width = SIZES[key][0]; c.height = SIZES[key][1];
    var ctx = c.getContext && c.getContext('2d'); if (!ctx) return null;
    paint(ctx, plan(d, key)); return c;
  }
  function toBlob(c) { return new Promise(function (ok) { if (c.toBlob) c.toBlob(ok, 'image/png'); else ok(null); }); }

  /* ---------- modal ---------- */
  var state = { key: 'story', blob: null, url: null, d: null };
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function modal() {
    var m = document.getElementById('ac-card');
    if (m) return m;
    m = el('div', 'ac-card-wrap'); m.id = 'ac-card'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Share card');
    m.innerHTML = '<div class="ac-card-box"><div class="ac-card-top"><strong>Your share card</strong><button type="button" class="ac-card-x" data-card="close" aria-label="Close">✕</button></div>' +
      '<div class="ac-card-tabs" role="tablist"><button type="button" data-card="story" class="on" role="tab">Story 9:16</button><button type="button" data-card="square" role="tab">Square 1:1</button></div>' +
      '<div class="ac-card-prev"><img alt="Share card preview" id="ac-card-img"><p class="ac-card-msg" id="ac-card-msg"></p></div>' +
      '<div class="ac-card-btns"><button type="button" data-card="share" id="ac-card-share">Share image</button><button type="button" data-card="download" id="ac-card-dl">Download</button></div>' +
      '<p class="ac-card-note">Made on your device. Nothing is uploaded.</p></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-card]');
      if (e.target === m || (b && b.getAttribute('data-card') === 'close')) { close(); return; }
      if (!b) return;
      var a = b.getAttribute('data-card');
      if (a === 'story' || a === 'square') { state.key = a; [].forEach.call(m.querySelectorAll('.ac-card-tabs button'), function (x) { x.classList.toggle('on', x === b); }); draw(); }
      if (a === 'download') download();
      if (a === 'share') shareFile();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('open')) close(); });
    return m;
  }
  function close() { var m = document.getElementById('ac-card'); if (m) m.classList.remove('open'); document.documentElement.style.overflow = ''; }
  function fileName() { return ('athletecalc-' + state.d.file + '-' + state.key).replace(/[^a-z0-9-]/gi, '-').toLowerCase() + '.png'; }
  function draw() {
    var img = document.getElementById('ac-card-img'), msg = document.getElementById('ac-card-msg'), m = document.getElementById('ac-card');
    m.querySelector('.ac-card-prev').className = 'ac-card-prev ac-card-prev--' + state.key;
    if (state.d.err) { img.style.display = 'none'; msg.textContent = state.d.err; m.classList.add('is-err'); return Promise.resolve(); }
    m.classList.remove('is-err'); msg.textContent = 'Drawing your card…'; img.style.display = 'none';
    return loadFonts().then(function () {
      var c = render(state.d, state.key);
      if (!c) { msg.textContent = 'Your browser can’t draw images here. Use Share My Results instead.'; m.classList.add('is-err'); return; }
      return toBlob(c).then(function (blob) {
        state.blob = blob; if (state.url) URL.revokeObjectURL(state.url);
        state.url = blob ? URL.createObjectURL(blob) : c.toDataURL('image/png');
        img.src = state.url; img.style.display = ''; msg.textContent = '';
        var canFile = false;
        try { canFile = !!(blob && navigator.canShare && navigator.canShare({ files: [new File([blob], fileName(), { type: 'image/png' })] })); } catch (e) {}
        document.getElementById('ac-card-share').style.display = canFile ? '' : 'none';
      });
    });
  }
  function download() {
    if (!state.url) return;
    var a = document.createElement('a'); a.href = state.url; a.download = fileName(); document.body.appendChild(a); a.click(); a.remove();
    if (window.gtag) gtag('event', 'share_card_download', { calc: slug, format: state.key });
  }
  function shareFile() {
    if (!state.blob) return;
    var f = new File([state.blob], fileName(), { type: 'image/png' });
    navigator.share({ files: [f], title: document.title, text: (window.acShareText ? acShareText() : '') + ' ' + location.origin + location.pathname }).catch(function () {});
    if (window.gtag) gtag('event', 'share_card_share', { calc: slug, format: state.key });
  }
  window.acCard = function () {
    var m = modal(); state.d = data();
    m.classList.add('open'); document.documentElement.style.overflow = 'hidden';
    if (window.gtag) gtag('event', 'share_card_open', { calc: slug });
    return draw();
  };
  window.acCard.data = data; window.acCard.plan = plan; window.acCard.SIZES = SIZES;
})();
