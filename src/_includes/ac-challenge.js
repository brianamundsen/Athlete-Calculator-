/* Challenge links. "Brian jumped 28.0". Can you beat Brian?"
   A challenge is just a link: /vertical-jump-percentile?ck=vertical&cv=28&cn=Brian&utm_source=challenge…
   - ck = metric, cv = value in canonical units, cn = optional first name. Nothing is stored on a server.
   - Anonymous by default: the name is only added when the sender ticks "Include my name".
   - The recipient enters their own result and sees who wins, then can send a challenge back.
   - ck/cv/cn are stripped from the page address before analytics sees it (see base.njk). */
(function () {
  var slug = (location.pathname.replace(/\.html$/, '').replace(/\/$/, '').split('/').pop()) || '';
  var LIFT = { squat: 'back squat', bench: 'bench press', deadlift: 'deadlift', clean: 'power clean' };
  // Which metrics each calculator can be challenged on, plus how to word and compare them.
  function meta(k) {
    if (k === 'vertical') return { cu: 'in', better: 'higher', verb: 'jumped {v}', prompt: 'vertical jump', min: 1, max: 70 };
    if (k === 'touch') return { cu: 'len', better: 'higher', verb: 'touched {v}', prompt: 'height and vertical jump', min: 48, max: 170 };
    if (k === 'broad') return { cu: 'len', better: 'higher', verb: 'broad jumped {v}', prompt: 'broad jump', min: 12, max: 180 };
    if (k === '40yd') return { cu: 's', better: 'lower', verb: 'ran an electronically timed {v} 40-yard dash', prompt: 'electronic 40-yard dash time', note: 'Use an electronic (laser or timing-gate) time. Hand times usually run about 0.24s fast.', min: 3.5, max: 12 };
    if (k === '40yd-hand') return { cu: 's', better: 'lower', verb: 'ran a hand-timed {v} 40', prompt: 'hand-timed 40', note: 'This was hand-timed, so compare it with a hand-timed 40.', min: 3.5, max: 12 };
    if (k === '100m') return { cu: 's', better: 'lower', verb: 'ran 100m in {v}', prompt: '100m time', note: 'Use an electronic time if you have one.', min: 9, max: 30 };
    if (k === 'top') return { cu: 'mph', better: 'higher', verb: 'hit {v} top speed', prompt: 'top speed', min: 5, max: 30 };
    if (k === 'ras') return { cu: 'score', better: 'higher', verb: 'scored a {v} RAS', prompt: 'combine numbers', min: 0, max: 10 };
    var m = /^squat-(back|front|box)$/.exec(k);
    if (m) return { cu: 'x', better: 'higher', verb: 'squatted {v}', prompt: 'squat max and bodyweight', min: 0.1, max: 5 };
    m = /^1rm-(squat|bench|deadlift|clean)$/.exec(k);
    if (m) return { cu: 'lb', better: 'higher', verb: 'has an estimated ' + LIFT[m[1]] + ' max of {v}', prompt: LIFT[m[1]] + ' set', min: 10, max: 1500 };
    return null;
  }
  var ALLOWED = {
    'vertical-jump-percentile': /^vertical$/, 'can-i-dunk-calculator': /^vertical$/, 'standing-reach-calculator': /^touch$/,
    'broad-jump-sprint-speed-calculator': /^broad$/, 'sprint-speed-calculator': /^(40yd|100m|top)$/, '40-yard-dash-calculator': /^40yd(-hand)?$/,
    'squat-strength-calculator': /^squat-(back|front|box)$/, 'one-rep-max-calculator': /^1rm-(squat|bench|deadlift|clean)$/, 'ras-calculator': /^ras$/
  };
  // Names go through the shared moderation (ac-names.js): rejected names become "Anonymous Athlete".
  function checkName(s) { return window.acNames ? window.acNames.check(s) : { name: '', ok: true }; }
  function cleanName(s) { return checkName(s).name; }
  function H() { return window.acHistory; }
  function pageUnit() { var u = typeof currentUnit !== 'undefined' ? currentUnit : null; return u === 'cm' || u === 'metric' || u === 'kg' ? 'metric' : 'imperial'; }
  function val(v, m, u) { return H().fmt(v, m.cu, u); }
  function diffText(d, m, u) {
    if (m.cu === 's') return d.toFixed(2) + 's';
    if (m.cu === 'mph') return d.toFixed(1) + ' mph';
    if (m.cu === 'score') return d.toFixed(2) + ' points';
    if (m.cu === 'x') return d.toFixed(2) + '× bodyweight';
    return H().fmt(d, m.cu === 'len' ? 'in' : m.cu, u);
  }
  function message(k, v, name, u) {
    var m = meta(k); if (!m) return '';
    return (name || 'Someone') + ' ' + m.verb.replace('{v}', val(v, m, u)) + '. Can you beat ' + (name || 'it') + '?';
  }
  // The result and name go after "#", so they are never sent to the web server or in Referer headers.
  // Campaign tags stay in the normal query string so analytics attributes the visit.
  function link(rec, name) {
    var v = Math.round(rec.val * 1000) / 1000, nm = cleanName(name), frag = 'ck=' + encodeURIComponent(rec.k) + '&cv=' + v + (nm ? '&cn=' + encodeURIComponent(nm) : '');
    return window.acCampaignUrl(rec.c, 'challenge', 'link') + '#' + frag;
  }
  function track(name, extra) { if (window.gtag) gtag('event', name, Object.assign({ calc: slug }, extra || {})); }

  // Send a challenge for a result record. Uses the share sheet where there is one, otherwise copies the link.
  function send(rec, name, statusEl) {
    if (!rec || rec.err || !meta(rec.k)) return Promise.resolve('unsupported');
    var chk = checkName(name);
    name = chk.name;
    var url = link(rec, name), text = message(rec.k, rec.val, name, rec.u) + ' Enter your ' + meta(rec.k).prompt + ' to find out.';
    function say(t) { if (statusEl) statusEl.textContent = (chk.ok ? '' : 'That name can’t be used, so your challenge says “Anonymous Athlete”. ') + t; }
    if (!chk.ok) say('');
    var how = navigator.share ? 'share' : 'copy';
    track('challenge_create', { name: !!name, method: how });
    if (navigator.share) return navigator.share({ title: 'Athlete Calculator challenge', text: text, url: url }).then(function () { say('Challenge sent.'); return 'shared'; }, function () { return 'cancelled'; });
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text + ' ' + url).then(function () { say('Challenge link copied. Paste it anywhere.'); return 'copied'; }, function () { window.prompt('Copy your challenge link:', text + ' ' + url); return 'prompt'; });
    window.prompt('Copy your challenge link:', text + ' ' + url); return Promise.resolve('prompt');
  }

  /* ---------- receiving a challenge ---------- */
  var incoming = null;
  function parse() {
    var p = window.AC_PARAMS || new URLSearchParams(location.search), k = p.get('ck'), v = parseFloat(p.get('cv')), m = meta(k);
    if (!k || !m || !ALLOWED[slug] || !ALLOWED[slug].test(k) || !(v >= m.min && v <= m.max)) return null;
    return { k: k, v: v, name: cleanName(p.get('cn')) }; // moderated again on open, so edited links can't show abuse
  }
  function banner() {
    var card = document.querySelector('.card') || document.querySelector('form'); if (!card || !incoming) return;
    var el = document.getElementById('ac-challenge'); if (!el) { el = document.createElement('div'); el.id = 'ac-challenge'; el.className = 'ac-chal'; card.insertBefore(el, card.firstChild); }
    var m = meta(incoming.k);
    el.innerHTML = '<div class="ac-chal-tag">Challenge</div><p class="ac-chal-msg"></p><p class="ac-chal-sub"></p>';
    el.querySelector('.ac-chal-msg').textContent = message(incoming.k, incoming.v, incoming.name, pageUnit());
    el.querySelector('.ac-chal-sub').textContent = 'Enter your ' + m.prompt + ' to find out.' + (m.note ? ' ' + m.note : '');
  }
  function resultBox(rec) {
    var res = document.getElementById('results'); if (!res || !incoming) return;
    var box = document.getElementById('ac-chal-result');
    if (!box) {
      box = document.createElement('div'); box.id = 'ac-chal-result'; box.className = 'ac-chal ac-chal--result';
      var before = document.getElementById('ac-hist') || document.getElementById('ac-next'); if (before && before.parentElement === res) res.insertBefore(box, before); else res.appendChild(box);
    }
    var m = meta(incoming.k), who = incoming.name || 'Their result', u = rec && !rec.err ? rec.u : pageUnit(), them = val(incoming.v, m, u), h = '';
    if (!rec || rec.err || rec.k !== incoming.k) {
      box.innerHTML = '<div class="ac-chal-tag">Challenge</div><p class="ac-chal-msg"></p>';
      box.querySelector('.ac-chal-msg').textContent = (rec && rec.err) ? rec.err.replace('save this result', 'take the challenge') : mismatch(incoming.k, rec);
      return;
    }
    var d = rec.val - incoming.v, eps = m.cu === 's' ? 0.005 : m.cu === 'score' || m.cu === 'x' ? 0.005 : 0.05;
    var won = m.better === 'lower' ? d < -eps : d > eps, tie = Math.abs(d) <= eps;
    var head = tie ? 'Dead even.' : won ? 'You win!' : (incoming.name ? incoming.name + ' wins.' : 'They win this one.');
    var line = tie ? 'You matched ' + (incoming.name || 'their result') + ' exactly.' : won ? 'You beat ' + (incoming.name || 'their result') + ' by ' + diffText(Math.abs(d), m, u) + '.' : 'You were ' + diffText(Math.abs(d), m, u) + ' short. Train for 6–8 weeks and retest.';
    h += '<div class="ac-chal-tag">Challenge result</div><p class="ac-chal-head' + (won ? ' ac-chal-win' : '') + '"></p>' +
      '<div class="ac-chal-vs"><div><span>You</span><strong></strong></div><div><span></span><strong></strong></div></div><p class="ac-chal-sub"></p>' +
      '<label class="ac-chal-name"><span>Your name <em>(optional, leave blank to stay anonymous)</em></span><input type="text" maxlength="24" autocomplete="given-name" placeholder="e.g. Jordan"></label>' +
      '<button type="button" class="ac-chal-btn">Challenge someone back</button><p class="ac-chal-status" aria-live="polite"></p>';
    box.innerHTML = h;
    box.querySelector('.ac-chal-head').textContent = head;
    var vs = box.querySelectorAll('.ac-chal-vs strong'), lab = box.querySelectorAll('.ac-chal-vs span');
    vs[0].textContent = val(rec.val, m, u); lab[1].textContent = who; vs[1].textContent = them;
    box.querySelector('.ac-chal-sub').textContent = line;
    box.querySelector('.ac-chal-btn').onclick = function () { send(rec, box.querySelector('input').value, box.querySelector('.ac-chal-status')); };
    if (!box.dataset.tracked) {
      box.dataset.tracked = '1';
      var cid = 'ac_chal_done:' + slug + '|' + incoming.k + '|' + incoming.v, seen = false;
      try { seen = !!sessionStorage.getItem(cid); sessionStorage.setItem(cid, '1'); } catch (e) {}
      if (!seen) track('challenge_complete');
    }
  }
  function mismatch(k, rec) {
    if (k === '40yd-hand') return 'This challenge was hand-timed. Tap Hand-Timed above and enter a hand-timed 40 to compare.';
    if (k === '40yd' && rec && rec.k === '40yd-hand') return 'This challenge used an electronic time. Tap Electronic / Laser above and enter an electronic 40 to compare.';
    var m = meta(k), an = /^[aeiou]/i.test(m.prompt) ? 'an ' : 'a ';
    if (rec && rec.c === 'sprint-speed-calculator') return 'This challenge is ' + an + m.prompt + '. Tap ' + (k === '100m' ? '100m Time' : k === 'top' ? 'Top Speed (mph)' : '40-Yd Dash') + ' above to compare.';
    return 'This challenge is ' + an + m.prompt + '. Switch to the same test to compare.';
  }
  window.acChallengeAfter = function () {
    var res = document.getElementById('results');
    if (!incoming || !res || !res.classList.contains('visible')) return;
    resultBox(H() ? H().current() : null);
  };
  window.acChallenge = { send: send, link: link, message: message, meta: meta, parse: parse, cleanName: cleanName, supported: function (rec) { return !!(rec && !rec.err && meta(rec.k) && ALLOWED[rec.c] && ALLOWED[rec.c].test(rec.k)); } };
  // Read the challenge now, before the carry-over script can auto-calculate on DOMContentLoaded.
  incoming = parse();
  document.addEventListener('DOMContentLoaded', function () {
    if (!incoming) return;
    banner();
    // Start on the same test the challenger used (hand-timed vs electronic, 40 vs 100m vs top speed).
    try {
      var want = { '40yd-hand': ['hand', 'setTiming'], '100m': ['100m', 'setFormat'], 'top': ['mph', 'setFormat'] }[incoming.k];
      if (want && typeof window[want[1]] === 'function') {
        var b = [].filter.call(document.querySelectorAll('.format-tab'), function (x) { return (x.getAttribute('onclick') || '').indexOf("'" + want[0] + "'") > -1; })[0];
        if (b) window[want[1]](want[0], b);
      }
    } catch (e) {}
    // Counted once per challenge per browser tab, so a refresh does not inflate opens.
    var id = 'ac_chal_open:' + slug + '|' + incoming.k + '|' + incoming.v, seen = false;
    try { seen = !!sessionStorage.getItem(id); sessionStorage.setItem(id, '1'); } catch (e) {}
    if (!seen) track('challenge_open');
  });
})();
