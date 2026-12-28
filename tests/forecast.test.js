const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { prepare, backtest, boosted } = require("../forecast");
const { defaults, limits, replay, analyze } = require("../engine");
const load = (key) =>
  JSON.parse(
    fs
      .readFileSync(__dirname + "/../data/" + key + ".js", "utf8")
      .split("=")[1]
      .split(";")[0],
  );
const series = load("lunch");
const folds = Array.from({ length: 10 }, (_, i) =>
  prepare(series, 112 + 28 * i),
);
const summary = backtest(folds, defaults);

test("Lunch Bag snapshot and ten non-overlapping evaluation periods", () => {
  assert.equal(
    series.reduce((a, b) => a + b),
    134717,
  );
  assert.deepEqual(
    folds.flatMap((f) => f.series.slice(-28)),
    series.slice(84),
  );
  assert.throws(() => prepare(series, 111));
});
test("all forecasts and caps ignore test and future values", () => {
  const altered = series.slice();
  altered.fill(9000, 84);
  const fold = prepare(altered, 112);
  assert.deepEqual(fold.forecasts, folds[0].forecasts);
  const changed = backtest([fold], defaults);
  changed.forEach((v, i) =>
    assert.equal(v.folds[0].cap, summary[i].folds[0].cap),
  );
});
test("constant history yields exact forecasts, degenerate bands and zero error", () => {
  const fold = prepare(Array(112).fill(400), 112);
  assert.deepEqual(boosted(Array(84).fill(400)), Array(7).fill(400));
  for (const r of backtest([fold], defaults)) {
    assert.equal(r.wape, 0);
    assert.equal(r.coverage, 100);
    assert.equal(r.regret, 0);
    assert.equal(r.folds[0].cap, 0);
  }
});
test("optimized cost calculation matches full ledger for all caps", () => {
  for (const fold of folds)
    for (const cap of limits) {
      assert.equal(
        replay(fold.series, defaults, cap, 2100, true),
        replay(fold.series, defaults, cap, 2100).cost,
      );
    }
});
test("every interval, policy and hindsight bound is feasible", () => {
  for (const r of summary)
    for (const f of r.folds) {
      assert.ok(
        f.regret >= 0 && f.oracle <= f.standard && limits.includes(f.cap),
      );
      assert.ok(f.band.every(([l, h]) => 0 <= l && l <= h));
      assert.ok(f.actual.every((v) => Number.isSafeInteger(v) && v >= 0));
    }
});
test("default lab and tenth test agree for both products and all models", () => {
  for (const key of ["sales", "lunch"]) {
    const s = load(key),
      fold = prepare(s, 364);
    backtest([fold], defaults).forEach((r, i) => {
      const lab = analyze(s, defaults, fold.forecasts[i].trials);
      assert.equal(lab.plan.cost, r.cost);
      assert.equal(lab.best.limit, r.folds[0].cap);
    });
  }
});
test("reproduce the difference between error and cost rankings", () => {
  assert.ok(summary[0].wape < summary[1].wape);
  assert.ok(summary[1].cost < summary[0].cost);
  assert.equal(summary[0].cost.toFixed(2), "2250.22");
  assert.equal(summary[1].cost.toFixed(2), "2195.76");
});
