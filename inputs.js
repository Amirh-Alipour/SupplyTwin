"use strict";
function parseDemand(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  if (lines.shift() !== "date,jumbo,lunch" || lines.length !== 364)
    throw Error("Use date,jumbo,lunch followed by exactly 364 daily rows.");
  const pair = [[], []];
  let start;
  for (const [i, line] of lines.entries()) {
    if (!/^\d{4}-\d{2}-\d{2},\d{1,6},\d{1,6}$/.test(line))
      throw Error(
        "Invalid date or quantities at row " +
          (i + 2) +
          ". Use integers from 0 to 999999.",
      );
    const [day, a, b] = line.split(",");
    if (i === 0) {
      start = Date.parse(day + "T00:00:00Z");
      if (new Date(start).getUTCDay() !== 1)
        throw Error("Start on a Monday in ISO format.");
    }
    if (new Date(start + i * 86400000).toISOString().slice(0, 10) !== day)
      throw Error("Expected consecutive dates at row " + (i + 2) + ".");
    pair[0].push(+a);
    pair[1].push(+b);
  }
  for (const values of pair)
    for (let i = 0; i < 364; i += 28) {
      if (values.slice(i, i + 28).reduce((a, b) => a + b, 0) < 10)
        throw Error(
          "Each 28-day block needs at least 10 units per product for this model.",
        );
    }
  return { start, pair };
}
if (typeof module !== "undefined") module.exports = { parseDemand };
