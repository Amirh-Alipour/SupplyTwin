const fs = require("node:fs");
const { prepare } = require("../forecast");
const { defaults } = require("../engine");
const { solveJoint, jointDefaults } = require("../joint");
const pair = ["sales", "lunch"].map((k) =>
  JSON.parse(
    fs
      .readFileSync(__dirname + "/../data/" + k + ".js", "utf8")
      .split("=")[1]
      .split(";")[0],
  ),
);
const { borrow } = require("../sharing");
const rows = [];
for (let fold = 1; fold <= 10; fold++) {
  const windows = pair.map((s) => prepare(s, 84 + 28 * fold));
  for (const risk of [0, 100])
    for (const delay of [0, 8])
      for (const uplift of [0, 20]) {
        const state = { ...defaults, ...jointDefaults, risk, delay, uplift };
        const run = solveJoint(windows, state);
        const { best, equal, zero, oracle } = run;
        const shared = borrow(windows, state, run);
        rows.push({
          fold,
          ...state,
          ...best,
          equal: equal.realized,
          zero: zero.realized,
          oracle,
          sharedCost: shared.cost,
          sharedFill: shared.fill,
          transfers: shared.transfers,
          saved: Math.round((best.realized - shared.cost) * 100) / 100,
        });
      }
}
fs.writeFileSync(
  __dirname + "/../docs/joint.csv",
  [Object.keys(rows[0]), ...rows.map(Object.values)]
    .map((r) => r.join(","))
    .join("\n") + "\n",
);
