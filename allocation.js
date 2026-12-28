"use strict";
let jointFold = 9,
  jointWindows;
function setupAllocation() {
  for (const [key, values, format] of [
    [
      "budget",
      Array.from({ length: 9 }, (_, i) => i * 100),
      (n) => n + " units",
    ],
    ["risk", [0, 25, 50, 75, 100], (n) => n + "%"],
    [
      "delay",
      Array.from({ length: 27 }, (_, i) => i),
      (n) => (n ? "Day " + n : "None"),
    ],
  ]) {
    for (const n of values) $(key).add(new Option(format(n), n));
    $(key).onchange = drawAllocation;
  }
  resetAllocation();
}
function resetAllocation() {
  jointFold = 9;
  for (const [key, v] of Object.entries(jointDefaults)) $(key).value = v;
}
function drawAllocation() {
  jointWindows ??= Array.from({ length: 10 }, (_, i) =>
    activePair().map((s) => prepare(s, 112 + 28 * i)),
  );
  const settings = {
    ...state,
    budget: +$("budget").value,
    risk: +$("risk").value,
    delay: +$("delay").value,
  };
  const runs = jointWindows.map((pair) =>
    solveJoint(pair, settings, $("model").selectedIndex),
  );
  const adaptive = runs.map((r, i) => borrow(jointWindows[i], settings, r));
  const shared = adaptive[jointFold];
  const gains = runs.map(
    (r, i) => Math.round((r.best.realized - adaptive[i].cost) * 100) / 100,
  );
  const changes = gains.filter((d) => d !== 0);
  const vsEqual = avg(
    runs.map(
      (r, i) => Math.round((r.equal.realized - adaptive[i].cost) * 100) / 100,
    ),
  );
  const delta = gains[jointFold];
  const precise = (value) =>
    value.toLocaleString("en-IE", { style: "currency", currency: "EUR" });
  const differences = runs.map(
    (r) => Math.round((r.equal.realized - r.best.realized) * 100) / 100,
  );
  const average = avg(differences);
  const wins = differences.filter((d) => d > 0).length,
    losses = differences.filter((d) => d < 0).length;
  const { best, equal, zero, scores, lanes, oracle } = runs[jointFold];
  const n = settings.budget / 50 + 1;
  const max = Math.max(...scores.map((s) => s.score));
  const dateOffset = 84 + 28 * jointFold;
  const gain = differences[jointFold];
  $("joint").innerHTML = `<article class="card jointTop">
  <div class="heading"><small>JOINT REPLAY · 10 PERIODS</small><button id="allPlans">↓ Plans CSV</button></div>
  <h2>${money(Math.abs(average))} ${average >= 0 ? "saved" : "extra"} per period vs equal split</h2>
  <p>${wins} wins · ${losses} losses · ${10 - wins - losses} ties. Select a period to inspect its decision.</p>
  <div class="folds">${differences.map((d, i) => `<button data-jointfold="${i}" title="${money(d)} vs equal" aria-pressed="${i === jointFold}" class="${d > 0 ? "gain" : d < 0 ? "loss" : "tie"}">${i + 1}</button>`).join("")}</div></article>
  <article class="card jointTop sharing"><div class="heading"><small>DAILY SHARING · PERIOD ${jointFold + 1}</small><button id="sharedLedger">↓ Sharing CSV</button></div>
  <h2>${shared.transfers ? num(shared.transfers) + " units borrowed" : "No capacity borrowed"}</h2>
  <p>${delta === 0 ? "No cost change" : precise(Math.abs(delta)) + (delta > 0 ? " saved" : " extra")} vs the selected fixed plan. Borrowed units carry a €0.10 surcharge.</p>
  <div class="sharebars">${gains.map((v, i) => `<button data-period="${i}" aria-pressed="${i === jointFold}" aria-label="Period ${i + 1}, savings ${precise(v)}" title="Period ${i + 1} · ${precise(v)}"><i class="${v < 0 ? "negative" : ""}" style="height:${Math.max(2, (Math.abs(v) * 44) / Math.max(1, ...gains.map(Math.abs)))}%;background:${v === 0 ? "#99a8b7" : v < 0 ? "#ce533d" : "#009b7d"}"></i><span>${i + 1}</span></button>`).join("")}</div>
  <p class="note">Savings vs fixed by period · ${gains.filter((d) => d > 0).length} wins, ${gains.filter((d) => d < 0).length} losses, ${10 - changes.length} ties. Average ${precise(avg(gains))} vs fixed, ${precise(vsEqual)} vs equal.</p>
  <table><thead><tr><th>Plan</th><th>Fill</th><th>Cost</th></tr></thead><tbody><tr><td>Selected fixed</td><td>${best.fill.toFixed(2)}%</td><td>${precise(best.realized)}</td></tr><tr><td>Daily sharing</td><td>${shared.fill.toFixed(2)}%</td><td>${precise(shared.cost)}</td></tr><tr><td>Equal split</td><td>${equal.fill.toFixed(2)}%</td><td>${precise(equal.realized)}</td></tr></tbody></table>
  <p class="note">After both orders, each product may use the other’s idle emergency reservation. Unreserved units stay idle. This comparison uses the same fixed caps.</p></article>
  <article class="matrix">
    <div class="heading"><small>PERIOD ${jointFold + 1} · ${stamp(dateOffset, true)} – ${stamp(dateOffset + 27, true)}</small><span>${scores.length} plans</span></div>
    <div class="split">
      <div><h2>Reservation map</h2><p>Lunch ↑ &nbsp; / &nbsp; Jumbo → &nbsp; · &nbsp; units per day</p>
      <div class="cells" style="--n:${n}">${scores
        .map((s, i) => {
          const strength = (max - s.score) / (max - best.score || 1);
          const title = `Jumbo ${s.a}, Lunch ${s.b}, score ${money(s.score)}`;
          return `<button data-cell="${i}" style="grid-column:${1 + s.a / 50};grid-row:${n - s.b / 50};background:hsl(${210 - 44 * strength} 62% ${24 + 32 * strength}%)" class="${s === best ? "chosen" : ""}" aria-label="${title}" title="${title}">${s === best ? "★" : s === equal ? "=" : ""}</button>`;
        })
        .join("")}</div>
      <p>★ Selected &nbsp; = Equal &nbsp; · &nbsp; Brighter costs less</p></div>
      <div><small>SELECTED DAILY CAPS</small><div class="numbers"><b>${best.a}<span>Jumbo</span></b><b>${best.b}<span>Lunch</span></b><b>${settings.budget - best.a - best.b}<span>Unused</span></b></div>
      <div class="reserve"><i style="width:${(100 * best.a) / (settings.budget || 1)}%"></i><i style="width:${(100 * best.b) / (settings.budget || 1)}%"></i></div>
      <select id="planList" aria-label="Inspect reservation pair">${scores.map((s, i) => `<option value="${i}">Jumbo ${s.a} / Lunch ${s.b}</option>`).join("")}</select><div id="inspect"></div><p>Choose any tile to inspect its simulated costs. The star stays on the optimizer’s choice.</p></div>
    </div></article>
  <article class="card detail"><div class="heading"><h2>Fixed reservations</h2><button id="jointLedger">↓ Ledger CSV</button></div>
    <p>${money(Math.abs(gain))} ${gain >= 0 ? "saved" : "extra"} against equal split in period ${jointFold + 1}. Best fixed plan in hindsight was ${money(oracle)}.</p>
    <table><thead><tr><th>Plan</th><th>Jumbo / Lunch</th><th>Fill</th><th>Cost</th></tr></thead><tbody>
    ${[best, equal, zero].map((s, i) => `<tr class="${i === 0 ? "win" : ""}"><td>${["Selected", "Equal split", "No backup"][i]}</td><td>${s.a} / ${s.b}</td><td>${s.fill.toFixed(1)}%</td><td>${money(s.realized)}</td></tr>`).join("")}</tbody></table>
    <p class="note">Regular capacity is fixed at 60% Jumbo and 40% Lunch. Only emergency reservations change. Weights blend expected cost and the worst 10% of paired simulations. Fixed plans keep unused capacity idle.</p></article>`;
  $("joint").insertAdjacentHTML(
    "beforeend",
    `<article class="card jointTop"><div class="heading"><h2>Decision stability</h2><button id="stability">Run 5 seeds →</button></div><p id="stabilityText">Check whether resampling different weeks changes the reservation for this period.</p></article>`,
  );
  $("stability").onclick = () => {
    const answers = [7241, 17, 101, 2718, 4242].map((seed) => {
      const pair = activePair().map((s) => prepare(s, dateOffset + 28, seed));
      return solveJoint(pair, settings, $("model").selectedIndex).best;
    });
    const matches = answers.filter(
      (s) => s.a === best.a && s.b === best.b,
    ).length;
    $("stabilityText").textContent =
      matches +
      " of 5 draws match the selected caps, including the original seed. Jumbo / Lunch pairs in order: " +
      answers.map((s) => s.a + " / " + s.b).join(" · ") +
      ".";
  };
  function inspect(s) {
    $("planList").selectedIndex = scores.indexOf(s);
    document
      .querySelectorAll("[data-cell]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", scores[b.dataset.cell] === s),
      );
    $("inspect").innerHTML =
      `<b>Jumbo ${s.a} &nbsp; / &nbsp; Lunch ${s.b}</b>${[
        ["Mean", s.mean],
        ["Worst 10% avg.", s.tail],
        ["Weighted cost", s.score],
      ]
        .map(([k, v]) => `<div>${k}<strong>${money(v)}</strong></div>`)
        .join("")}`;
  }
  inspect(best);
  $("planList").onchange = () => inspect(scores[$("planList").selectedIndex]);
  document.querySelectorAll("[data-period]").forEach(
    (b) =>
      (b.onclick = () => {
        jointFold = +b.dataset.period;
        drawAllocation();
        document
          .querySelector('[data-period="' + jointFold + '"]')
          .focus({ preventScroll: true });
      }),
  );
  document
    .querySelectorAll("[data-cell]")
    .forEach((b) => (b.onclick = () => inspect(scores[b.dataset.cell])));
  document.querySelectorAll("[data-jointfold]").forEach(
    (b) =>
      (b.onclick = () => {
        jointFold = +b.dataset.jointfold;
        drawAllocation();
        document
          .querySelector('[data-jointfold="' + jointFold + '"]')
          .focus({ preventScroll: true });
      }),
  );
  const meta = {
    ...settings,
    source: sourceName(true),
    firstDate: stamp(dateOffset, true),
    model: $("model").value,
  };
  $("allPlans").onclick = () =>
    download(
      runs.flatMap((r, i) =>
        r.scores.map((s) => ({
          ...meta,
          firstDate: stamp(84 + 28 * i, true),
          period: i + 1,
          ...s,
          selected: s === r.best,
        })),
      ),
      "plans",
    );
  $("sharedLedger").onclick = () =>
    download(
      ledgerRows(shared, { ...meta, period: jointFold + 1, fee: 10 }),
      "sharing",
    );
  $("jointLedger").onclick = () =>
    download(
      lanes.flatMap((l, i) =>
        l.rows.map((row) => ({
          ...meta,
          period: jointFold + 1,
          ...row,
          product: i ? "Lunch" : "Jumbo",
        })),
      ),
      "joint-ledger",
    );
}
