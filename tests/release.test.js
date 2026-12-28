const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { parseDemand } = require("../inputs");
const { shareReplay, borrow } = require("../sharing");
const { solveJoint, jointDefaults } = require("../joint");
const { prepare } = require("../forecast");
const { defaults, replay } = require("../engine");
const text = fs.readFileSync(__dirname + "/../docs/example.csv", "utf8");
const { pair } = parseDemand(text);
const config = { ...defaults, ...jointDefaults };
const windows = pair.map((s) => prepare(s, 196));
const plan = solveJoint(windows, config);
test("calendar validation rejects gaps, sparse data and non-numeric fields", () => {
  for (const bad of [
    text.replace("2010-12-07", "2010-12-06"),
    text.slice(0, 200),
    text.replace(/,\d+,/, ",=1,"),
    text.replace(/,\d+,/g, ",0,"),
    text.replace("2010-12-06", "2010-12-05"),
  ])
    assert.throws(() => parseDemand(bad));
  assert.deepEqual(
    parseDemand("\uFEFF" + text.replaceAll("\n", "\r\n")).pair,
    pair,
  );
});
test("half-unit demand at a 15% uplift rounds upward", () => {
  assert.equal(
    replay([50], { ...defaults, uplift: 15 }, 0, 100).rows[0].units,
    58,
  );
});
test("period four counts every transfer, including its surcharge", () => {
  const shared = borrow(windows, config, plan),
    free = borrow(windows, config, plan, 0);
  assert.equal(shared.transfers, 462);
  assert.equal(shared.cost, 8361.16);
  assert.equal(Math.round((shared.cost - free.cost) * 100), 4620);
  assert.equal(plan.best.realized, 9014.92);
  assert.ok(shared.cost > plan.equal.realized);
});
test("no borrowing from tomorrow or capacity outside reservations", () => {
  const settings = { ...config, uplift: 0, start: 1, days: 20 };
  const paths = [Array(28).fill(1500), Array(28).fill(0)];
  const run = shareReplay(paths, settings, [50, 100], [2000, 1200]);
  assert.equal(run.lanes[0].rows[0].express, 150);
  assert.equal(run.lanes[0].rows[0].borrowed, 100);
  paths[1].fill(2000, 1);
  const changed = shareReplay(paths, settings, [50, 100], [2000, 1200]);
  assert.deepEqual(changed.lanes[0].rows[0], run.lanes[0].rows[0]);
  assert.equal(changed.lanes[0].rows[1].borrowed, 0);
});
test("sharing preserves stock, lead time and total caps across suppliers", () => {
  for (const site of ["Turin", "Milan", "Venice"])
    for (const delay of [0, 5, 26]) {
      const s = { ...config, site, delay };
      const run = borrow(windows, s, solveJoint(windows, s));
      for (let d = 0; d < 28; d++) {
        const rows = run.lanes.map((l) => l.rows[d]);
        assert.ok(rows[0].express + rows[1].express <= s.budget);
        for (const [p, row] of rows.entries()) {
          const before = run.lanes[p].rows.slice(0, d);
          assert.equal(
            row.received,
            before
              .filter((r) => r.due === d + 1)
              .reduce((a, r) => a + r.regular + r.express, 0),
          );
          assert.equal(
            (before.at(-1)?.stock ?? row.target) + row.received,
            row.sold + row.stock,
          );
          assert.ok(row.stock + row.outstanding <= row.target);
          if (d === 27) assert.equal(row.outstanding, 0);
        }
      }
    }
});
test("disabling transfers by zero reservation reproduces the no-backup ledger", () => {
  const r = solveJoint(windows, { ...config, budget: 0 });
  assert.equal(borrow(windows, config, r).cost, r.zero.realized);
});
