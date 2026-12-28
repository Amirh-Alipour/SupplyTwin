const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {
  replay,
  analyze,
  defaults,
  capacities,
  limits,
  sampleWeeks,
} = require("../engine");
const sales = JSON.parse(
  fs
    .readFileSync(__dirname + "/../data/sales.js", "utf8")
    .split("=")[1]
    .split(";")[0],
);

test("source aggregate has 52 complete weeks", () => {
  assert.equal(sales.length, 364);
  assert.equal(
    sales.reduce((a, b) => a + b),
    231397,
  );
  assert.ok(sales.every((x) => Number.isSafeInteger(x) && x >= 0));
});
test("policy selection never reads the held-out demand", () => {
  const changed = sales.slice();
  changed.fill(0, -28);
  const a = analyze(sales, defaults),
    b = analyze(changed, defaults);
  assert.deepEqual(a.scores, b.scores);
  assert.equal(a.target, b.target);
  assert.equal(b.plan.fill, 100);
  assert.notEqual(a.plan.cost, b.plan.cost);
  assert.equal(a.best.mean, Math.min(...a.scores.map((s) => s.mean)));
});
test("paired bootstrap draws only complete weeks and is deterministic", () => {
  const series = Array.from({ length: 84 }, (_, i) => i);
  const paths = sampleWeeks(series, 128);
  assert.deepEqual(paths, sampleWeeks(series, 128));
  for (const path of paths) {
    assert.equal(path.length, 28);
    path.forEach((value, i) => assert.equal(value % 7, i % 7));
  }
});
test("inventory, dispatch, demand and cost reconcile for every site and cap", () => {
  for (const site of Object.keys(capacities))
    for (const cap of limits) {
      const r = replay(sales.slice(-28), { ...defaults, site }, cap, 4452);
      let stock = 4452,
        incoming = 0,
        cost = 0;
      for (const d of r.rows) {
        assert.equal(d.received, incoming);
        assert.equal(stock + incoming, d.sold + d.stock);
        assert.equal(d.units, d.sold + d.shortage);
        assert.ok(
          d.stock >= 0 && d.shortage >= 0 && d.stock * d.shortage === 0,
        );
        assert.ok(d.regular <= 1200 - (d.outage ? capacities[site] : 0));
        assert.ok(d.express <= (d.outage ? cap : 0));
        incoming = d.express + d.regular;
        stock = d.stock;
        cost += d.shortage * 220 + d.stock * 2 + d.express * defaults.premium;
      }
      assert.equal(cost / 100, r.cost);
      assert.equal(incoming, 0);
    }
});
test("outage affects tomorrow, not inventory already received", () => {
  const r = replay(
    [1000, 1000, 1000],
    { ...defaults, start: 1, days: 1, uplift: 0 },
    100,
    1000,
  );
  assert.deepEqual(
    r.rows.map((d) => d.received),
    [0, 750, 1000],
  );
  assert.equal(r.lost, 250);
  assert.equal(r.cost, 605);
});
test("no outage and prohibitive freight can both select zero backup", () => {
  for (const variant of [{ days: 0 }, { premium: 205, uplift: 0 }]) {
    const r = analyze(sales, { ...defaults, ...variant });
    assert.equal(r.best.limit, 0);
    assert.deepEqual(r.base, r.plan);
  }
});

test("the selected policy may lose on the independent replay", () => {
  const r = analyze(sales, { ...defaults, start: 9, days: 8, uplift: 10 });
  assert.ok(r.best.mean < r.scores[0].mean);
  assert.equal(Math.round((r.plan.cost - r.base.cost) * 100), 10200);
});
