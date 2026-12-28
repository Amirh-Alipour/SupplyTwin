"use strict";
const jointCapacity =
  typeof module === "undefined" ? capacities : require("./engine").capacities;
const jointDefaults = { budget: 400, risk: 0, delay: 0 };

// Fixed regular quotas and separate inventory allow caching each product/cap.
// Samples stay paired until the combined cost distribution is scored.
function lane(path, scenario, product, cap, target, ledger = false) {
  const share = product === 0 ? 0.6 : 0.4;
  const arrivals = Array(31).fill(0),
    rows = [];
  let stock = target,
    outstanding = 0,
    cost = 0,
    lost = 0,
    volume = 0;
  for (let day = 1; day <= 28; day++) {
    const received = arrivals[day];
    outstanding -= received;
    stock += received;
    const demand = Math.round((path[day - 1] * (100 + scenario.uplift)) / 100);
    const sold = Math.min(demand, stock);
    stock -= sold;
    const missed = demand - sold;
    volume += demand;
    lost += missed;
    const down = day >= scenario.start && day < scenario.start + scenario.days;
    const gap = day === 28 ? 0 : target - stock - outstanding;
    const regular = Math.min(
      gap,
      Math.round((1200 - (down ? jointCapacity[scenario.site] : 0)) * share),
    );
    const express = down ? Math.min(cap, gap - regular) : 0;
    const due = day + (day === scenario.delay ? 2 : 1);
    arrivals[due] += regular + express;
    outstanding += regular + express;
    const cents = missed * 220 + 2 * stock + scenario.premium * express;
    cost += cents;
    if (ledger)
      rows.push({
        product,
        day,
        target,
        cap,
        received,
        demand,
        sold,
        missed,
        stock,
        regular,
        express,
        due,
        outstanding,
        cents,
      });
  }
  return ledger
    ? {
        cost: cost / 100,
        rows,
        volume,
        lost,
        fill: volume ? 100 * (1 - lost / volume) : 100,
      }
    : cost;
}
function tailMean(sortedDescending) {
  const mass = sortedDescending.length / 10;
  const whole = Math.floor(mass);
  return (
    (sortedDescending.slice(0, whole).reduce((a, b) => a + b, 0) +
      (mass - whole) * sortedDescending[whole]) /
    mass
  );
}
function solveJoint(pair, scenario, model = 0) {
  const { budget, risk, delay } = scenario;
  if (
    !Number.isInteger(budget) ||
    budget % 100 ||
    budget < 0 ||
    budget > 800 ||
    !(risk >= 0 && risk <= 100) ||
    !Number.isInteger(delay) ||
    delay < 0 ||
    delay > 26 ||
    pair[0].end !== pair[1].end
  )
    throw Error("Invalid joint scenario");
  const targets = pair.map((w) =>
    Math.round((5 * w.series.slice(0, 84).reduce((a, b) => a + b, 0)) / 84),
  );
  const grid = Array.from({ length: budget / 50 + 1 }, (_, i) => 50 * i);
  const simulations = pair.map((w, p) =>
    grid.map((cap) =>
      w.forecasts[model].trials.map((path) =>
        lane(path, scenario, p, cap, targets[p]),
      ),
    ),
  );
  const scores = [];
  for (const a of grid)
    for (const b of grid) {
      if (a + b > budget) continue;
      const costs = simulations[0][a / 50]
        .map((v, i) => v + simulations[1][b / 50][i])
        .sort((x, y) => y - x);
      const mean = costs.reduce((x, y) => x + y, 0) / costs.length / 100;
      const tail = tailMean(costs) / 100;
      scores.push({
        a,
        b,
        mean,
        tail,
        score: mean * (1 - risk / 100) + (tail * risk) / 100,
      });
    }
  const best = scores.reduce((x, y) =>
    y.score < x.score || (y.score === x.score && y.a + y.b < x.a + x.b) ? y : x,
  );
  const equal = scores.find((s) => s.a === budget / 2 && s.b === budget / 2);
  const zero = scores[0];
  // Replay only after the decision has been fixed.
  const held = pair.map((w, p) =>
    grid.map((cap) =>
      lane(w.series.slice(-28), scenario, p, cap, targets[p], true),
    ),
  );
  for (const s of scores) {
    const l = held[0][s.a / 50],
      r = held[1][s.b / 50];
    s.realized = (Math.round(l.cost * 100) + Math.round(r.cost * 100)) / 100;
    s.fill =
      l.volume + r.volume
        ? 100 * (1 - (l.lost + r.lost) / (l.volume + r.volume))
        : 100;
  }
  return {
    best,
    equal,
    zero,
    scores,
    targets,
    oracle: Math.min(...scores.map((s) => s.realized)),
    lanes: [held[0][best.a / 50], held[1][best.b / 50]],
  };
}
if (typeof module !== "undefined")
  module.exports = { solveJoint, lane, tailMean, jointDefaults };
