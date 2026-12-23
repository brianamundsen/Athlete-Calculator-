// Single source of truth for vertical jump age/gender benchmarks.
// Used by: /vertical-jump-percentile (calculator, injected as window.AC_BENCH)
//          /good-vertical-jump-by-age (summary tables rendered from this file)
// Each band gives three thresholds in inches: [averageStart, goodStart, eliteStart].
//   Below average: under averageStart  (bottom ~25%)
//   Average:       averageStart up to goodStart   (~25th–60th percentile)
//   Good:          goodStart up to eliteStart     (~60th–90th percentile)
//   Elite:         eliteStart and above            (top ~10%)
// Values are general-population (untrained) norms, consistent with the article's per-age tables (ages 14–17).
const bands = [
  { id: "13-14", label: "13–14 years", male: [12, 17, 22], female: [8, 13, 17] },
  { id: "15-16", label: "15–16 years", male: [14, 19, 24], female: [10, 15, 19] },
  { id: "17-18", label: "17–18 years", male: [16, 21, 26], female: [11, 16, 20] },
  { id: "19-25", label: "19–25 years", male: [17, 22, 28], female: [12, 17, 21] },
  { id: "26-35", label: "26–35 years", male: [16, 21, 27], female: [11, 16, 20] },
  { id: "36-50", label: "36–50 years", male: [13, 18, 23], female: [9, 14, 18] },
  { id: "51+",   label: "51+ years",   male: [10, 15, 20], female: [7, 11, 15] },
];
const PCTS = [5, 10, 20, 25, 30, 40, 50, 60, 70, 80, 90, 95];
// Percentile breakpoints derived from the three thresholds (documented on /methodology).
function breaks([a, g, e]) {
  const p10 = a * 0.75, p50 = (a + g - 1) / 2;
  const r = x => Math.round(x * 10) / 10;
  return [a * 0.6, p10, p10 + (a - p10) * 2 / 3, a, a + (p50 - a) * 0.2, a + (p50 - a) * 0.6, p50,
          g, g + (e - g) / 3, g + (e - g) * 2 / 3, e, e + (e - g) / 2].map(r);
}
const norms = { male: {}, female: {} };
for (const b of bands) for (const s of ["male", "female"]) norms[s][b.id] = breaks(b[s]);
const fmt = x => (Number.isInteger(x) ? x : x.toFixed(1)) + '"';
const rows = s => bands.map(b => {
  const [a, g, e] = b[s];
  return { label: b.label, below: `Under ${fmt(a)}`, average: `${fmt(a).slice(0, -1)}–${fmt(g - 0.1)}`, good: `${fmt(g).slice(0, -1)}–${fmt(e - 0.1)}`, elite: `${fmt(e).slice(0, -1)}"+` };
});
module.exports = { vertical: { bands, pcts: PCTS, norms, rows: { male: rows("male"), female: rows("female") }, defaultBand: "19-25" } };
