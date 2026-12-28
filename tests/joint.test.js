const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { defaults, capacities } = require("../engine");
const { prepare, backtest } = require("../forecast");
const { jointDefaults, solveJoint, tailMean, lane } = require("../joint");
const read = (k) =>
  JSON.parse(
    fs
      .readFileSync(__dirname + "/../data/" + k + ".js", "utf8")
      .split("=")[1]
      .split(";")[0],
  );
const pair = ["sales", "lunch"].map((k) => prepare(read(k), 364));
const scenario = { ...defaults, ...jointDefaults };
test("CVaR includes the fractional boundary", () => {
  assert.ok(
    Math.abs(tailMean([100, 50, ...Array(13).fill(0)]) - 125 / 1.5) < 1e-8,
  );
});
test("tight budgets, intermediate weights and pure objectives minimize grid score", () => {
  for (const budget of [0, 400, 800])
    for (const risk of [0, 25, 100]) {
      const { scores, best } = solveJoint(pair, { ...scenario, budget, risk });
      const n = budget / 50 + 1;
      assert.equal(scores.length, (n * (n + 1)) / 2);
      assert.ok(
        scores.every((s) => s.a + s.b <= budget && s.tail >= s.mean - 1e-7),
      );
      assert.ok(
        Math.abs(
          best.score -
            Math.min(
              ...scores.map(
                (s) => ((100 - risk) * s.mean + risk * s.tail) / 100,
              ),
            ),
        ) < 1e-8,
      );
    }
});
test("delays conserve inventory and leave no stock in transit at close", () => {
  for (const site in capacities)
    for (const delay of [0, 1, 8, 26]) {
      const { lanes } = solveJoint(pair, { ...scenario, site, delay });
      for (const l of lanes) {
        let stock = l.rows[0].target,
          pending = 0;
        for (const d of l.rows) {
          assert.equal(stock + d.received, d.stock + d.sold);
          assert.equal(
            pending + d.regular + d.express,
            d.received + d.outstanding,
          );
          assert.ok(d.stock >= 0 && d.stock + d.outstanding <= d.target);
          pending = d.outstanding;
          stock = d.stock;
        }
        assert.equal(pending, 0);
      }
      for (let i = 0; i < 28; i++) {
        const [l, r] = lanes.map((p) => p.rows[i]);
        assert.ok(l.express + r.express <= scenario.budget);
        assert.ok(
          l.regular + r.regular <=
            1200 - (i >= 4 && i < 20 ? capacities[site] : 0),
        );
      }
    }
});
test("a delayed order cannot be placed twice", () => {
  const path = Array(28).fill(0);
  path[0] = 300;
  const { rows } = lane(path, { ...scenario, delay: 1, uplift: 0 }, 0, 0, 500, true);
  assert.equal(rows[1].received, 0);
  assert.equal(rows[1].regular, 0);
  assert.equal(rows[2].received, 300);
});
test("joint selection cannot see realized sales", () => {
  const corrupt = pair.map((w) => ({
    ...w,
    series: w.series.slice(0, 84).concat(Array(28).fill(0)),
  }));
  const objective = (r) => r.scores.map(({ a, b, score }) => [a, b, score]);
  assert.deepEqual(
    objective(solveJoint(pair, scenario)),
    objective(solveJoint(corrupt, scenario)),
  );
});
test("paired paths share calendar weeks and alternate seeds change the sample", () => {
  const a = Array.from({ length: 112 }, (_, i) => i);
  const b = a.map((v) => v * 2);
  const paths = (s, seed) => prepare(s, 112, seed).forecasts[0].trials;
  assert.deepEqual(
    paths(a, 17).map((r) => r.map((v) => 2 * v)),
    paths(b, 17),
  );
  assert.notDeepEqual(paths(a, 17), paths(a, 101));
});
test("new family validation checks error, coverage, width and interval score", () => {
  for (const k of ["regency", "pack"]) {
    const s = read(k);
    const results = backtest(
      Array.from({ length: 10 }, (_, i) => prepare(s, 112 + 28 * i)),
      { ...defaults, uplift: 0 },
    );
    const [base, , , robust] = results;
    assert.ok(
      robust.wape < base.wape &&
        robust.width < base.width &&
        robust.intervalScore <= base.intervalScore,
    );
    assert.ok(robust.coverage >= 75 && robust.coverage <= 85);
  }
});
test("reject non-grid budgets, late delays and mismatched periods", () => {
  assert.throws(() => solveJoint(pair, { ...scenario, budget: 175 }));
  assert.throws(() => solveJoint(pair, { ...scenario, delay: 27 }));
  assert.throws(() =>
    solveJoint([pair[0], prepare(read("lunch"), 336)], scenario),
  );
});
