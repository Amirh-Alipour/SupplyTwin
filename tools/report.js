const { prepare, backtest } = require("../forecast");
const { defaults } = require("../engine");
const fs = require("node:fs");
const records = [];
for (const product of ["sales", "lunch", "regency", "pack"]) {
  const series = JSON.parse(
    fs
      .readFileSync(__dirname + "/../data/" + product + ".js", "utf8")
      .split("=")[1]
      .split(";")[0],
  );
  const windows = Array.from({ length: 10 }, (_, i) =>
    prepare(series, 112 + i * 28),
  );
  for (const uplift of [0, 20]) {
    const state = { ...defaults, uplift };
    const rows = backtest(windows, state);
    console.log(product, uplift);
    console.table(
      rows.map(({ folds, ...r }) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [
            k,
            typeof v === "number" ? v.toFixed(2) : v,
          ]),
        ),
      ),
    );
    for (const r of rows)
      for (const { actual, predicted, band, ...f } of r.folds)
        records.push({ product, ...state, model: r.name, ...f });
  }
}
fs.writeFileSync(
  __dirname + "/../docs/benchmark.csv",
  [Object.keys(records[0]), ...records.map(Object.values)]
    .map((r) => r.join(","))
    .join("\n") + "\n",
);
