// Shared sprint benchmarks. Used by /sprint-speed-calculator, /40-yard-dash-calculator and /average-40-yard-dash-times.
// All times are ELECTRONIC 40-yard dash seconds (hand times run ~0.24 s fast; see /methodology).
//
// 1) GENERAL POPULATION (untrained + recreationally active), by age band and sex.
//    Model: percentile = Φ((median − time) / sd) — a faster (lower) time always gives a higher percentile.
//    Evidence anchors: physically active college men 5.21 ± 0.24 s and women 6.12 ± 0.31 s
//    (Effect of Competitiveness on Forty-Yard Dash Performance in College Men and Women, JSCR 2007, n = 25/29).
//    The general population includes untrained people, so medians are set slower and spreads wider than that
//    active sample. Youth and older-adult bands are estimates scaled from the adult anchor (no large published
//    general-population 40-yard norms exist). Treat percentiles as estimates.
const general = [
  { id: "13-14", label: "13–14 years", male: { median: 5.9,  sd: 0.45 }, female: { median: 6.5, sd: 0.50 } },
  { id: "15-16", label: "15–16 years", male: { median: 5.6,  sd: 0.40 }, female: { median: 6.4, sd: 0.45 } },
  { id: "17-18", label: "17–18 years", male: { median: 5.4,  sd: 0.38 }, female: { median: 6.3, sd: 0.45 } },
  { id: "19-25", label: "19–25 years", male: { median: 5.3,  sd: 0.35 }, female: { median: 6.2, sd: 0.45 } },
  { id: "26-35", label: "26–35 years", male: { median: 5.45, sd: 0.40 }, female: { median: 6.4, sd: 0.50 } },
  { id: "36-50", label: "36–50 years", male: { median: 5.8,  sd: 0.45 }, female: { median: 6.8, sd: 0.55 } },
  { id: "51+",   label: "51+ years",   male: { median: 6.5,  sd: 0.60 }, female: { median: 7.6, sd: 0.70 } },
];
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
module.exports = { general, defaultBand: "19-25", ageRows: { male: ageRows("male"), female: ageRows("female") }, positions };
