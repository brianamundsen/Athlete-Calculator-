/* Display-name moderation for share cards and challenge links. Runs entirely in the browser.
   acNames.check(raw) → { name, ok, reason }
   - Empty input: { name: '', ok: true } (the person chose to stay anonymous).
   - Rejected input: { name: 'Anonymous Athlete', ok: false, reason }.
   - Accepted input: the cleaned name (≤ 24 characters).
   Allows international letters (any script, with accents), spaces, apostrophes, hyphens and periods.
   Rejects hidden/control characters, links, email addresses, phone numbers, profanity, slurs, sexual terms and
   abusive phrases, including spaced-out, look-alike-letter and number-for-letter spellings. To limit false
   positives, short or ambiguous words (ass, cock, tit, sex…) only match as a whole word, words are never joined
   across a space unless they are spaced-out single letters, and names like Cassidy, Hancock, Titus, Sussex,
   Dickson, Hiroshi Tanaka, Fukuda, Nazir, Pornchai and Butt are untouched. */
(function () {
  var ANON = 'Anonymous Athlete', MAX = 24;
  // Hidden characters: C0/C1 controls, zero-width, bidirectional overrides, word joiners, BOM, tag characters.
  var HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\udb40][\udc00-\udc7f]/;
  var URLISH = /(https?:|ftp:|www\.|:\/\/|\.(com|net|org|io|co|ly|gg|me|tv|xyz|app|link|info|biz|us|uk|ca|de|ru|cn|in|site|online|shop|live|club|top)\b|\bdot\s*(com|net|org)\b)/i;
  var EMAIL = /[^\s@]+\s*(@|\(at\)|\[at\])\s*[^\s@]+/i;
  var LEET = { '0': 'o', '1': 'i', '2': 'z', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't', '€': 'e', '£': 'l', '¢': 'c', '(': 'c', '<': 'c', '[': 'c', '{': 'c', '#': 'h', '%': 'x', '^': 'a', '&': 'and' };
  // Common look-alike letters from Cyrillic and Greek.
  var CONFUSE = { 'а': 'a', 'в': 'b', 'е': 'e', 'ё': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'с': 'c', 'т': 't', 'у': 'y', 'х': 'x', 'і': 'i', 'ї': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ӏ': 'l', 'ɡ': 'g', 'ı': 'i',
    'α': 'a', 'β': 'b', 'ε': 'e', 'η': 'n', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ω': 'w', 'µ': 'u', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'đ': 'd', 'ł': 'l' };
  // Matched inside a word ("fuuuck", "f*ck" → "fck", "sh1t", "phuck") and across spaced-out letters ("f u c k",
  // "sh it"). Kept to terms that do not occur inside real names.
  var INSIDE = ['fuck', 'fck', 'fcuk', 'phuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'biatch', 'whore', 'asshole', 'arsehole', 'dickhead', 'motherf', 'mofo',
    'bastard', 'wanker', 'bollock', 'pussy', 'penis', 'vagina', 'dildo', 'blowjob', 'handjob', 'cumshot', 'jizz', 'hentai', 'orgasm', 'masturb', 'tranny', 'retard', 'rapist',
    'molest', 'paedo', 'pedophil', 'hitler', 'kkk', 'stfu', 'gtfo', 'wtf', 'terrorist', 'raghead', 'towelhead', 'sandnig', 'beaner', 'wetback', 'jigaboo', 'porchmonkey', 'junglebunny',
    'spearchucker', 'slutty', 'whitepower'];
  // Abusive phrases, matched across words ("kill yourself", "suck my…").
  var PHRASES = ['killyourself', 'killurself', 'kysnow', 'gofuckyourself', 'eatshit', 'suckmy', 'suckit', 'blowme', 'lickmy', 'heilhitler', 'siegheil', 'ihateyou', 'shutup', 'yourmom', 'urmom'];
  // Only as a whole word, because they also occur inside ordinary names (Cassidy, Hancock, Titus, Sussex, Fukuda,
  // Nazir, Pornchai, Pedone, Slutsky…).
  var WHOLE = ['ass', 'arse', 'asses', 'cock', 'cocks', 'tit', 'tits', 'titty', 'titties', 'boob', 'boobs', 'cum', 'sex', 'sexy', 'anal', 'anus', 'hoe', 'hoes', 'fag', 'fags',
    'fuk', 'fuq', 'spic', 'spick', 'coon', 'kike', 'chink', 'gook', 'paki', 'nazi', 'nazis', 'porn', 'porno', 'pedo', 'slut', 'sluts', 'twat', 'kys', 'rape', 'raped', 'piss', 'pissed',
    'damn', 'crap', 'nude', 'nudes', 'naked', 'horny', 'milf', 'dilf', 'thot', 'simp', 'incel', 'loser', 'idiot', 'stupid', 'moron', 'dumbass', 'jackass', 'scum', 'kill', 'hate',
    'xxx', 'sperm', 'semen', 'clit', 'butthole', 'prick', 'skank', 'tard', 'nig', 'lesbo', 'boner', 'dick', 'dicks', 'die'];
  // Real given names/surnames that are also on the whole-word list: fine inside a longer name ("Dick Butkus"),
  // rejected only when they are the entire name.
  var SAFE = { dick: 1, die: 1 };
  function stripMarks(s) { return s.normalize('NFKD').replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g, ''); }
  function skeleton(s) {
    var t = stripMarks(s.normalize('NFKC').toLowerCase()), out = '';
    for (var ch of t) { out += CONFUSE[ch] || LEET[ch] || ch; }
    return out;
  }
  function letters(s) { return s.replace(/[^a-z]/g, ''); }
  function collapse(s) { return s.replace(/(.)\1+/g, '$1'); }
  function words(s) { return skeleton(s).split(/[\s\-–—_.,'’"/\\:;*~`]+/).map(letters).filter(Boolean); }

  function check(raw) {
    if (raw == null) return { name: '', ok: true };
    raw = String(raw);
    if (!raw.trim()) return { name: '', ok: true };
    if (raw.length > 200) return { name: ANON, ok: false, reason: 'too long' };
    if (HIDDEN.test(raw)) return { name: ANON, ok: false, reason: 'hidden characters' };
    var nf = raw.normalize('NFKC');
    if (URLISH.test(nf)) return { name: ANON, ok: false, reason: 'link' };
    if (EMAIL.test(nf)) return { name: ANON, ok: false, reason: 'email' };
    if ((nf.match(/\d/g) || []).length >= 7 || /\+\s*\d/.test(nf)) return { name: ANON, ok: false, reason: 'phone number' };
    if (/\b(14\s*88|88\s*14)\b/.test(nf) || /^\s*(88|1488|666)\s*$/.test(nf)) return { name: ANON, ok: false, reason: 'abusive' };
    // Profanity, slurs and abuse — on look-alike/number-substituted letters, with and without repeated letters.
    var ws = words(nf), cands = ws.slice(), run = [];
    // Rejoin spaced-out letters: consecutive one- or two-letter pieces ("f u c k", "f.u.c.k", "sh it").
    ws.concat(['~~~']).forEach(function (w) { if (w.length <= 2 && w !== '~~~') run.push(w); else { if (run.length > 1) cands.push(run.join('')); run = []; } });
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i], cc = collapse(c);
      for (var j = 0; j < INSIDE.length; j++) {
        var t = INSIDE[j], tc = collapse(t);
        // Repeated-letter matching ("fuuuck") only when the squeezed term is still long enough to be specific.
        if (c.indexOf(t) > -1 || (tc.length >= 4 && cc.indexOf(tc) > -1)) return { name: ANON, ok: false, reason: 'inappropriate' };
      }
      for (var k = 0; k < WHOLE.length; k++) {
        if (SAFE[WHOLE[k]] && ws.length > 1) continue;
        var wc = collapse(WHOLE[k]);
        if (c === WHOLE[k] || (wc.length >= 3 && cc === wc)) return { name: ANON, ok: false, reason: 'inappropriate' };
      }
    }
    var all = letters(skeleton(nf)), allC = collapse(all);
    for (var p = 0; p < PHRASES.length; p++) { if (all.indexOf(PHRASES[p]) > -1 || allC.indexOf(collapse(PHRASES[p])) > -1) return { name: ANON, ok: false, reason: 'abusive' }; }
    // Keep letters (any script) with their accents, spaces, apostrophes, hyphens and periods. Digits and symbols are
    // dropped from the displayed name ("Jordan23" → "Jordan").
    // Displayed from the original characters (so "™" is dropped rather than turned into "TM").
    var shown = raw.normalize('NFC').replace(/[’‘`´]/g, "'").replace(/[‐‑‒–—]/g, '-').replace(/[^\p{L}\p{M} .'\-]/gu, '').replace(/\s+/g, ' ').replace(/^[\s.'\-]+|[\s.'\-]+$/g, '');
    if (!/\p{L}/u.test(shown)) return { name: ANON, ok: false, reason: 'no letters' };
    var cps = Array.from(shown);
    if (cps.length > MAX) {
      var cut = cps.slice(0, MAX).join(''), sp = cut.lastIndexOf(' ');
      shown = (sp >= 12 ? cut.slice(0, sp) : cut).replace(/[\s.'\-]+$/, ''); // end on a whole word when possible
    }
    return { name: shown, ok: true };
  }
  window.acNames = { check: check, ANON: ANON, MAX: MAX, clean: function (s) { return check(s).name; } };
})();
