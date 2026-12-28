"use strict";
const models = ["Weekday mean", "Last week", "Boosted trees", "Weekday median"];
const engine =
  typeof module === "undefined"
    ? { analyze, replay, sampleWeeks, limits }
    : require("./engine.js");
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// Fit shallow least-squares trees to residuals. Candidate splits are weekday
// membership and time thresholds, both available before the forecast origin.
function boosted(history) {
  const idx = history.map((_, i) => i);
  const splits = [
    ...idx.slice(0, 7).map((d) => (i) => i % 7 === d),
    ...idx.filter((i) => i > 0 && i % 7 === 0).map((t) => (i) => i < t),
  ];
  const initial = avg(history);
  const fit = history.map(() => initial);
  const predict = Array(7).fill(initial);
  for (let round = 0; round < 24; round++) {
    const residual = history.map((v, i) => v - fit[i]);
    function tree(rows, depth) {
      const mean = avg(rows.map((i) => residual[i]));
      let gain = 0,
        best;
      if (depth > 0)
        for (const test of splits) {
          let n = 0,
            s = 0;
          for (const i of rows)
            if (test(i)) {
              n++;
              s += residual[i];
            }
          if (n < 4 || rows.length - n < 4) continue;
          const improvement =
            (s - n * mean) ** 2 * (1 / n + 1 / (rows.length - n));
          if (improvement > gain + 1e-8) {
            gain = improvement;
            best = test;
          }
        }
      if (!best) return () => mean;
      const left = tree(rows.filter(best), depth - 1);
      const right = tree(
        rows.filter((i) => !best(i)),
        depth - 1,
      );
      return (i) => (best(i) ? left(i) : right(i));
    }
    const step = tree(idx, 2);
    idx.forEach((i) => (fit[i] += 0.12 * step(i)));
    predict.forEach(
      (v, i) => (predict[i] = v + 0.12 * step(history.length + i)),
    );
  }
  return predict.map((x) => Math.max(0, x));
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] +
      sorted[Math.floor(sorted.length / 2)]) /
    2
  );
}
// Each calibration error excludes the corresponding historical week.
function robustWeek(history) {
  const groups = Array.from({ length: 7 }, (_, d) =>
    history.filter((_, i) => i % 7 === d),
  );
  const errors = groups
    .flatMap((xs) =>
      xs.map((v, k) => Math.abs(v - median(xs.filter((_, j) => j !== k)))),
    )
    .sort((a, b) => a - b);
  return {
    profile: groups.map(median),
    radius: errors[Math.ceil(0.8 * (errors.length + 1)) - 1],
  };
}
function prepare(series, end, seed = 7241) {
  const history = series.slice(end - 112, end - 28);
  if (history.length !== 84 || end > series.length || end < 112)
    throw Error("Incomplete window");
  const baseline = history
    .slice(0, 7)
    .map((_, d) => avg(history.filter((v, i) => i % 7 === d)));
  const draws = engine.sampleWeeks(history, 128, seed);
  const { profile, radius } = robustWeek(history);
  const forecasts = [
    baseline,
    history.slice(-7),
    boosted(history),
    profile,
  ].map((week, m) => {
    const point = Array.from({ length: 28 }, (_, i) => week[i % 7]);
    const trials =
      m === 0
        ? draws
        : draws.map((path) =>
            path.map((v, i) => Math.max(0, v + point[i] - baseline[i % 7])),
          );
    const intervals = point.map((_, i) => {
      if (m === 3) return [Math.max(0, point[i] - radius), point[i] + radius];
      const sorted = trials.map((p) => p[i]).sort((a, b) => a - b);
      return [sorted[12], sorted[115]];
    });
    return { point, trials, intervals };
  });
  return { end, series: series.slice(end - 112, end), forecasts };
}

function backtest(windows, scenario) {
  return models.map((name, m) => {
    const folds = windows.map(({ end, series, forecasts }) => {
      const { point, trials, intervals } = forecasts[m];
      const { plan, base, best, target } = engine.analyze(
        series,
        scenario,
        trials,
      );
      const scale = (x) => Math.round((x * (100 + scenario.uplift)) / 100);
      const actual = series.slice(-28).map(scale);
      const predicted = point.map(scale);
      const band = intervals.map((pair) => pair.map(scale));
      const error = actual.reduce(
        (s, v, i) => s + Math.abs(v - predicted[i]),
        0,
      );
      const hits = actual.filter(
        (v, i) => v >= band[i][0] && v <= band[i][1],
      ).length;
      const volume = actual.reduce((a, b) => a + b, 0);
      const oracle = Math.min(
        ...engine.limits.map(
          (cap) => engine.replay(series.slice(-28), scenario, cap, target).cost,
        ),
      );
      return {
        end,
        actual,
        predicted,
        band,
        error,
        hits,
        width: avg(band.map(([lo, hi]) => hi - lo)),
        intervalScore: avg(
          band.map(
            ([lo, hi], i) =>
              hi - lo + 10 * Math.max(0, lo - actual[i], actual[i] - hi),
          ),
        ),
        volume,
        cap: best.limit,
        cost: plan.cost,
        standard: base.cost,
        oracle,
        regret: plan.cost - oracle,
        fill: plan.fill,
      };
    });
    const mean = (k) => avg(folds.map((f) => f[k]));
    return {
      name,
      folds,
      wape: (100 * mean("error")) / mean("volume"),
      width: mean("width"),
      intervalScore: mean("intervalScore"),
      coverage: (100 * mean("hits")) / 28,
      cost: mean("cost"),
      regret: mean("regret"),
      saving: mean("standard") - mean("cost"),
      losses: folds.filter((f) => f.cost > f.standard).length,
    };
  });
}
if (typeof module !== "undefined")
  module.exports = { models, prepare, backtest, boosted };
