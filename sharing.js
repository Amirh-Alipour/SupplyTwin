"use strict";
// Two simultaneous decisions per day. Neither lane can borrow a unit that
// the donor needs. Only previously reserved capacity is transferable.
const shareCapacity =
  typeof module === "undefined" ? capacities : require("./engine").capacities;
function shareReplay(paths, settings, caps, targets, fee = 10) {
  const lanes = targets.map((target, product) => ({
    product,
    target,
    stock: target,
    pending: 0,
    arrivals: Array(31).fill(0),
    rows: [],
  }));
  let volume = 0,
    lost = 0,
    cost = 0,
    transfers = 0;
  for (let day = 1; day <= 28; day++) {
    const outage =
      day >= settings.start && day < settings.start + settings.days;
    const regularCap = 1200 - (outage ? shareCapacity[settings.site] : 0);
    const orders = lanes.map((l, i) => {
      const received = l.arrivals[day];
      l.pending -= received;
      l.stock += received;
      const demand = Math.round(
        (paths[i][day - 1] * (100 + settings.uplift)) / 100,
      );
      const sold = Math.min(demand, l.stock);
      l.stock -= sold;
      const gap = day === 28 ? 0 : l.target - l.stock - l.pending;
      const regular = Math.min(gap, (regularCap * (i === 0 ? 3 : 2)) / 5);
      const request = outage ? gap - regular : 0;
      const own = Math.min(request, caps[i]);
      return {
        received,
        demand,
        sold,
        regular,
        own,
        need: request - own,
        idle: caps[i] - own,
      };
    });
    lanes.forEach((l, i) => {
      const { received, demand, sold, regular, own, need } = orders[i];
      const borrowed = Math.min(need, orders[1 - i].idle);
      const express = own + borrowed;
      const due = day + (settings.delay === day ? 2 : 1);
      const missed = demand - sold;
      l.pending += regular + express;
      l.arrivals[due] += regular + express;
      const cents =
        missed * 220 +
        l.stock * 2 +
        express * settings.premium +
        borrowed * fee;
      transfers += borrowed;
      volume += demand;
      lost += missed;
      cost += cents;
      l.rows.push({
        product: i,
        day,
        target: l.target,
        cap: caps[i],
        received,
        demand,
        sold,
        missed,
        stock: l.stock,
        regular,
        express,
        due,
        outstanding: l.pending,
        cents,
        borrowed,
      });
    });
  }
  return {
    lanes,
    transfers,
    cost: cost / 100,
    fill: volume ? 100 * (1 - lost / volume) : 100,
    lost,
  };
}
function borrow(pair, settings, run, fee = 10) {
  return shareReplay(
    pair.map((p) => p.series.slice(-28)),
    settings,
    [run.best.a, run.best.b],
    run.targets,
    fee,
  );
}
if (typeof module !== "undefined") module.exports = { shareReplay, borrow };

function ledgerRows(shared, meta) {
  return shared.lanes.flatMap((lane, p) =>
    lane.rows.map((row) => ({
      ...meta,
      ...row,
      product: p ? "Lunch" : "Jumbo",
    })),
  );
}
if (typeof module !== "undefined") module.exports.ledgerRows = ledgerRows;
