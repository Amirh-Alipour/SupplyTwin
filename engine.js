"use strict";
const capacities = { Turin: 350, Milan: 550, Venice: 300 };
const defaults = { site: "Milan", start: 5, days: 16, uplift: 20, premium: 55 };
const limits = [0, 100, 200, 300, 400, 500, 600, 700];
const sum = (a) => a.reduce((x, y) => x + y, 0);

// Orders placed after close arrive before sales the following morning.
function replay(demand, scenario, limit, target, costOnly = false) {
  let stock = target,
    regular = 0,
    express = 0,
    total = 0,
    lost = 0,
    backup = 0;
  const rows = [];
  const totalCapacity = sum(Object.values(capacities));
  for (let i = 0; i < demand.length; i++) {
    const raw = demand[i];
    const day = i + 1;
    const outage =
      day >= scenario.start && day < scenario.start + scenario.days;
    const units = Math.round((raw * (100 + scenario.uplift)) / 100);
    const received = regular + express;
    stock += received;
    const sold = Math.min(stock, units);
    stock -= sold;
    const shortage = units - sold;
    lost += shortage;
    const gap = day === demand.length ? 0 : target - stock;
    const capacity = totalCapacity - (outage ? capacities[scenario.site] : 0);
    regular = Math.min(capacity, gap);
    express = outage ? Math.min(limit, gap - regular) : 0;
    backup += express;
    // Incremental exposure in cents. Regular unit economics are in the lost margin.
    const cents = 220 * shortage + 2 * stock + scenario.premium * express;
    total += cents;
    if (!costOnly)
      rows.push({
        day,
        outage,
        units,
        received,
        sold,
        shortage,
        stock,
        regular,
        express,
        cents,
      });
  }
  if (costOnly) return total / 100;
  const volume = sum(rows.map((r) => r.units));
  return {
    rows,
    lost,
    backup,
    cost: total / 100,
    fill: volume ? 100 * (1 - lost / volume) : 100,
  };
}

function sampleWeeks(history, count, seed = 7241) {
  return Array.from({ length: count }, () => {
    const path = [];
    for (let week = 0; week < 4; week++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const offset = 7 * Math.floor((seed / 2 ** 32) * (history.length / 7));
      path.push(...history.slice(offset, offset + 7));
    }
    return path;
  });
}

function analyze(series, scenario, paths) {
  const history = series.slice(-112, -28);
  const target = Math.round((5 * sum(history)) / history.length);
  const trials = paths ?? sampleWeeks(history, 128);
  const scores = limits.map((limit) => {
    const costs = trials
      .map((path) => replay(path, scenario, limit, target, true))
      .sort((a, b) => a - b);
    return {
      limit,
      mean: sum(costs) / costs.length,
      p90: costs[Math.ceil(0.9 * costs.length) - 1],
    };
  });
  const best = scores.reduce((a, b) => (b.mean < a.mean ? b : a));
  const unseen = series.slice(-28);
  const base = replay(unseen, scenario, 0, target);
  const plan = replay(unseen, scenario, best.limit, target);
  const normal = replay(unseen, { ...scenario, days: 0 }, 0, target);
  return { target, scores, best, base, plan, normal };
}
if (typeof module !== "undefined")
  module.exports = {
    analyze,
    replay,
    defaults,
    capacities,
    limits,
    sampleWeeks,
  };
