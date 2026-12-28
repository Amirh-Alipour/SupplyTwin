"use strict";
const fs = require("node:fs");
const { defaults } = require("../engine");
const { prepare } = require("../forecast");
const { jointDefaults, solveJoint } = require("../joint");
const { borrow, ledgerRows } = require("../sharing");
const root = __dirname + "/..";
const data = ["sales", "lunch"].map((k) =>
  JSON.parse(
    fs
      .readFileSync(root + "/data/" + k + ".js", "utf8")
      .split("=")[1]
      .split(";")[0],
  ),
);
const stamp = (i) =>
  new Date(Date.UTC(2010, 11, 6 + i)).toISOString().slice(0, 10);
function save(file, rows) {
  fs.writeFileSync(
    root + "/docs/" + file + ".csv",
    [Object.keys(rows[0]), ...rows.map(Object.values)]
      .map((cols) => cols.join(","))
      .join("\n") + "\n",
  );
}
save(
  "example",
  data[0].map((jumbo, i) => ({ date: stamp(i), jumbo, lunch: data[1][i] })),
);
for (let period = 1; period <= 10; period++) {
  const offset = 84 + 28 * (period - 1);
  const pair = data.map((s) => prepare(s, offset + 28));
  for (const risk of [0, 100])
    for (const delay of [0, 8])
      for (const uplift of [0, 20]) {
        const settings = { ...defaults, ...jointDefaults, risk, delay, uplift };
        const run = solveJoint(pair, settings);
        const replay = borrow(pair, settings, run);
        const rows = ledgerRows(replay, {
          ...settings,
          source: "UCI",
          firstDate: stamp(offset),
          model: "Weekday mean",
          period,
          fee: 10,
        });
        if (period === 4 && !delay && !risk && uplift === 20)
          save("sharing", rows);
        process.stdout.write(JSON.stringify(rows) + "\n");
      }
}
