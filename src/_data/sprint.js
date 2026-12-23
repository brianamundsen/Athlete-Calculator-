// Shared sprint benchmarks. Used by /sprint-speed-calculator, /40-yard-dash-calculator and /average-40-yard-dash-times.
// All times are ELECTRONIC 40-yard dash seconds (hand times run ~0.24 s fast; see /methodology).
//
// 1) GENERAL POPULATION (untrained + recreationally active), by age band and sex.
//    Model: percentile = Φ((median − time) / sd) — a faster (lower) time always gives a higher percentile.
//    HOW MEDIANS WERE SET
//    • 19–25 (anchor): physically active college men 5.21 ± 0.24 s, women 6.12 ± 0.31 s (JSCR 2007, n = 25/29).
//      General population also includes untrained people → median set slower: 5.30 s men, 6.20 s women.
//    • 13–18: electronically timed 20 m school norms (Frontiers in Sports & Active Living, 2026; boys 3.30 ± 0.33 s,
//      girls 3.75 ± 0.40 s at 16; linear between ages 7 and 16 for younger ages), converted to 40 yd with the
//      velocity-curve model below (τ 0.77–1.0 s, midpoint used). Ages beyond 16 extrapolated (boys keep improving
//      slightly, girls plateau). The sample was private-school students, so it may be a little faster than the
//      general population.
//    • 26–35, 36–50, 51+: the 19–25 medians slowed by ~0.6% of speed per year from age 23 to each band's midpoint
//      (masters-sprinter decline rate, Korhonen et al.). Untrained adults likely decline at least this fast,
//      so these are conservative (fast-leaning) estimates.
//    HOW SPREAD (SD) WAS SET
//    • Adults: active-college CV was 4.6%; the general population is more varied, so CV ≈ 7% (SD 0.35 s men, 0.45 s women).
//    • Teens: 20 m CV was ~10–11% at 16 (and larger at younger ages, partly from maturity differences); 40 yd CV
//      assumed ~8–9%. Older adults: SD widened with age because fitness varies more.
//    All of these are estimates. Percentiles are capped at 1–99.
const general = [
  { id: "13-14", label: "13–14 years", male: { median: 6.05, sd: 0.55 }, female: { median: 6.50, sd: 0.58 } },
  { id: "15-16", label: "15–16 years", male: { median: 5.50, sd: 0.45 }, female: { median: 6.25, sd: 0.53 } },
  { id: "17-18", label: "17–18 years", male: { median: 5.35, sd: 0.42 }, female: { median: 6.20, sd: 0.50 } },
  { id: "19-25", label: "19–25 years", male: { median: 5.30, sd: 0.35 }, female: { median: 6.20, sd: 0.45 } },
  { id: "26-35", label: "26–35 years", male: { median: 5.50, sd: 0.40 }, female: { median: 6.45, sd: 0.50 } },
  { id: "36-50", label: "36–50 years", male: { median: 6.00, sd: 0.50 }, female: { median: 7.05, sd: 0.60 } },
  { id: "51+",   label: "51+ years",   male: { median: 6.80, sd: 0.65 }, female: { median: 7.95, sd: 0.75 } },
];
// 3) SPRINT VELOCITY MODEL — shared by the calculators (injected as window.AC_SPRINT_MODEL) and article tables.
//    distance(t) = vmax · (t − τ · (1 − e^(−t/τ)))   (mono-exponential velocity curve; Clark et al., JSCR 2019,
//    found τ ≈ 0.77 s for NFL Combine 40s, similar for fast and slow athletes). Non-elite athletes may accelerate
//    relatively more slowly, so τ is treated as a range 0.77–1.0 s.
//    • Top speed from a 40: solve the curve for vmax over 36.576 m → a range across τ.
//    • 100 m from a 40: same vmax and τ, plus 0.15 s reaction time (track timing starts at the gun; electronic 40s
//      start on first movement), plus 0–10% speed loss over the last 50 m (speed endurance varies a lot).
//      Lower bound = τ 1.0, no slowdown; upper bound = τ 0.77, 10% slowdown. Shown as a range, never one number.
//    • 40 from a measured top speed: solve the curve at 36.576 m across τ → range; midpoint used for the percentile.
const modelSource = `{
  D40: 36.576, TAU: [0.77, 1.0], RT: 0.15, LOSS: 0.10,
  dist: function (t, v, tau) { return v * (t - tau * (1 - Math.exp(-t / tau))); },
  timeTo: function (d, v, tau) { var lo = 0, hi = 60; for (var i = 0; i < 80; i++) { var m = (lo + hi) / 2; if (this.dist(m, v, tau) < d) lo = m; else hi = m; } return (lo + hi) / 2; },
  vmax: function (t40, tau) { return this.D40 / (t40 - tau * (1 - Math.exp(-t40 / tau))); },
  topSpeedRange: function (t40) { var a = this.vmax(t40, this.TAU[0]), b = this.vmax(t40, this.TAU[1]); return [Math.min(a, b), Math.max(a, b)]; },
  t100: function (t40, tau, loss) { var v = this.vmax(t40, tau), base = this.timeTo(100, v, tau); return base + this.RT + (50 / v) * (1 / (1 - loss / 2) - 1); },
  t100Range: function (t40) { return [this.t100(t40, this.TAU[1], 0), this.t100(t40, this.TAU[0], this.LOSS)]; },
  t100Mid: function (t40) { var r = this.t100Range(t40); return (r[0] + r[1]) / 2; },
  t40FromTop: function (v) { return [this.timeTo(this.D40, v, this.TAU[0]), this.timeTo(this.D40, v, this.TAU[1])]; },
  t40FromTopMid: function (v) { var r = this.t40FromTop(v); return (r[0] + r[1]) / 2; },
  t40From100: function (t100) { var lo = 3.5, hi = 12; for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (this.t100Mid(m) < t100) lo = m; else hi = m; } return (lo + hi) / 2; }
}`;
const MODEL = new Function("return " + modelSource)();
const trackRows = [[5.0, "Recreational athlete"], [4.7, "Good high school sprinter"], [4.5, "Good college sprinter"], [4.3, "Competitive college / sub-elite"], [4.15, "Elite / Olympic qualifying range"], [4.0, "World-class sprinter"]]
  .map(([t, level]) => { const r = MODEL.t100Range(t); return { t40: t.toFixed(2), t100: `${r[0].toFixed(1)}–${r[1].toFixed(1)}s`, level }; });
// Time at a given percentile (inverse of the model). z values for common percentiles.
const Z = { 25: -0.6745, 60: 0.2533, 90: 1.2816 };
const at = (g, p) => Math.round((g.median - Z[p] * g.sd) * 100) / 100;
const f2 = x => x.toFixed(2);
const ageRows = sex => general.map(b => {
  const g = b[sex], p25 = at(g, 25), p60 = at(g, 60), p90 = at(g, 90);
  return { label: b.label, below: `Over ${f2(p25)}s`, average: `${f2(p60)}–${f2(p25)}s`, athletic: `${f2(p90)}–${f2(p60 - 0.01)}s`, elite: `Under ${f2(p90)}s` };
});
// 2) POSITION BENCHMARKS — separate population (football players), not mixed with the general model.
//    [average, elite (top 10%)]. NFL: combine averages by position. HS: varsity estimates (midpoint of the article ranges).
const positions = {
  ALL: { name: 'All positions',          nfl: [4.54, 4.30], hs: [4.88, 4.60] },
  WR:  { name: 'Wide Receiver',          nfl: [4.48, 4.30], hs: [4.775, 4.50] },
  CB:  { name: 'Cornerback',             nfl: [4.47, 4.30], hs: [4.775, 4.50] },
  RB:  { name: 'Running Back',           nfl: [4.49, 4.33], hs: [4.825, 4.55] },
  S:   { name: 'Safety',                 nfl: [4.53, 4.37], hs: [4.90, 4.60] },
  LB:  { name: 'Linebacker',             nfl: [4.68, 4.46], hs: [4.90, 4.60] },
  QB:  { name: 'Quarterback',            nfl: [4.83, 4.60], hs: [4.95, 4.65] },
  TE:  { name: 'Tight End',              nfl: [4.70, 4.50], hs: [4.95, 4.68] },
  DE:  { name: 'Defensive End',          nfl: [4.74, 4.50], hs: [4.975, 4.70] },
  DT:  { name: 'Defensive Tackle',       nfl: [4.99, 4.65], hs: [5.25, 4.95] },
  OL:  { name: 'Offensive Guard/Tackle', nfl: [5.10, 4.80], hs: [5.40, 5.00] },
  C:   { name: 'Center',                 nfl: [5.15, 4.85], hs: [5.40, 5.00] },
};

// 4) SINGLE-AGE VIEWS (ages 15–17) for the article: medians/SDs interpolated between band midpoints (13.5, 15.5, 17.5, 22).
const MID = [13.5, 15.5, 17.5, 22];
function atAge(age, sex) {
  const pts = general.slice(0, 4).map((b, i) => [MID[i], b[sex]]);
  for (let i = 0; i < pts.length - 1; i++) {
    const [a0, g0] = pts[i], [a1, g1] = pts[i + 1];
    if (age >= a0 && age <= a1) { const f = (age - a0) / (a1 - a0); return { median: g0.median + f * (g1.median - g0.median), sd: g0.sd + f * (g1.sd - g0.sd) }; }
  }
}
const ZP = { 10: -1.2816, 25: -0.6745, 40: -0.2533, 50: 0, 60: 0.2533, 75: 0.6745, 90: 1.2816, 95: 1.6449 };
const tAt = (g, p) => g.median - ZP[p] * g.sd;
const ages = {};
for (const age of [15, 16, 17]) {
  ages[age] = {};
  for (const sex of ["male", "female"]) {
    const g = atAge(age, sex), f = x => x.toFixed(2);
    ages[age][sex] = {
      ladder: [["10th percentile (slow)", `Over ${f(tAt(g, 10))}s`], ["25th percentile", `${f(tAt(g, 25))}s`], ["50th (Average)", `${f(tAt(g, 50))}s`],
               ["75th percentile", `${f(tAt(g, 75))}s`], ["90th percentile", `${f(tAt(g, 90))}s`], ["95th percentile (elite)", `Under ${f(tAt(g, 95))}s`]],
      average: `${f(tAt(g, 60))}–${f(tAt(g, 40))}s`, good: `${f(tAt(g, 90))}–${f(tAt(g, 75))}s`, median: g.median,
    };
  }
}
module.exports = { ages, general, modelSource, trackRows, defaultBand: "19-25", ageRows: { male: ageRows("male"), female: ageRows("female") }, positions };
