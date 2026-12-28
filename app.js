"use strict";
const $ = (id) => document.getElementById(id);
const money = (v) =>
  v.toLocaleString("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
const num = (v) => v.toLocaleString("en-US");
const ranges = [
  ["start", "Outage begins", 1, 14, 1, (v) => "Day " + v],
  ["days", "Duration", 1, 28, 1, (v) => v + " day" + (v == 1 ? "" : "s")],
  ["uplift", "Demand change", -30, 60, 5, (v) => (v > 0 ? "+" : "") + v + "%"],
  ["premium", "Express / unit", 5, 220, 5, (v) => "€" + (v / 100).toFixed(2)],
];
let state = { ...defaults },
  result;
for (const [id, label, min, max, step] of ranges) {
  $("ranges").insertAdjacentHTML(
    "beforeend",
    `<div><label for="${id}">${label}<output id="${id}Value"></output></label>
  <input id="${id}" type="range" min="${min}" max="${max}" step="${step}"><div class="ends"><span></span><span></span></div></div>`,
  );
  $(id).oninput = (e) => {
    state[id] = +e.target.value;
    render();
  };
}
let localData = null,
  timer = null,
  inspectChart;
const activePair = () => localData?.pair ?? [sales, lunch];
const epoch = Date.UTC(2010, 11, 6);
function sourceName(joint = false) {
  return localData && (joint || $("family").selectedIndex < 2)
    ? "Local"
    : "UCI";
}
function changeSource(data) {
  localData = data;
  jointWindows = undefined;
  $("sourceTitle").textContent = data
    ? "Data · Local pair / UCI"
    : "Data · UCI Online Retail";
  $("sourceFoot").textContent = data
    ? "Local bag series · UCI Regency & Pack"
    : "UCI Online Retail · four product families";
  $("family").selectedIndex = 0;
  $("fileStatus").textContent = data
    ? "Loaded both local series. Reset keeps your data."
    : "Example restored.";
  changeFamily();
}
$("template").onclick = () =>
  download(
    sales.map((jumbo, i) => ({
      date: new Date(epoch + 86400000 * i).toISOString().slice(0, 10),
      jumbo,
      lunch: lunch[i],
    })),
    "example",
  );
$("restore").onclick = () => changeSource(null);
$("localFile").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 30000) throw Error("CSV exceeds 30 KB.");
    changeSource(parseDemand(await file.text()));
  } catch (err) {
    $("fileStatus").textContent = err.message + " Previous data retained.";
  } finally {
    e.target.value = "";
  }
};
let windows,
  selectedFold = 9,
  comparison,
  activePage = "lab";
function changeFamily() {
  const source = [...activePair(), regency, pack][$("family").selectedIndex];
  windows = Array.from({ length: 10 }, (_, i) => prepare(source, 112 + 28 * i));
  render();
}
$("family").onchange = changeFamily;
$("model").onchange = render;
function page(id) {
  stopPlayback();
  activePage = id;
  const isJoint = id === "joint";
  $("jointControls").hidden = !isJoint;
  $("family").parentElement.hidden = isJoint;
  $("export").hidden = isJoint;
  $("idea").hidden = isJoint;
  document.querySelector(".presets").hidden = isJoint;
  document.querySelector("h1").textContent = isJoint
    ? "Shared capacity planner"
    : "Supply network simulator";
  document.querySelector(".intro p").textContent = isJoint
    ? "Allocate one emergency lane between Jumbo Bag and Lunch Bag."
    : "Stress-test a supplier outage and compare recovery strategies.";
  if (isJoint) drawAllocation();
  if (id === "validation") drawValidation();
  for (const button of document.querySelectorAll("nav button")) {
    const active = button.dataset.page === id;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active);
    $(button.dataset.page).hidden = !active;
  }
}
document
  .querySelectorAll("nav button")
  .forEach((b) => (b.onclick = () => page(b.dataset.page)));
$("site").onchange = (e) => selectSite(e.target.value);
function selectSite(site) {
  state.site = site;
  render();
}
$("reset").onclick = () => {
  state = { ...defaults };
  resetAllocation();
  selectedFold = 9;
  $("model").selectedIndex = $("family").selectedIndex = 0;
  changeFamily();
};
const cases = [
  { days: 3, uplift: 0 },
  { uplift: 45, days: 20 },
  { premium: 205, uplift: 0 },
  { start: 9, days: 8, uplift: 10 },
];
document.querySelectorAll("[data-case]").forEach(
  (b) =>
    (b.onclick = () => {
      state = { ...defaults, ...cases[b.dataset.case] };
      $("model").selectedIndex = $("family").selectedIndex = 0;
      selectedFold = 9;
      changeFamily();
    }),
);
$("expand").onclick = () => {
  const big = $("map").parentElement.classList.toggle("big");
  $("expand").setAttribute(
    "aria-label",
    big ? "Collapse network" : "Expand network",
  );
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("map").parentElement.classList.remove("big");
});

const locations = {
  Turin: [147, 196],
  Milan: [342, 125],
  Venice: [752, 130],
  Genoa: [307, 318],
  Bologna: [622, 300],
};
function stopPlayback() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "▶︎";
  $("play").setAttribute("aria-label", "Play replay");
}
function showDay(day) {
  const row = result.plan.rows[day - 1];
  $("daySlider").value = day;
  $("dayBadge").textContent = "Day " + day;
  $("phase").textContent = row.outage
    ? state.site + " offline"
    : "Normal supply";
  $("phase").classList.toggle("offline", row.outage);
  $("flow").innerHTML = [
    ["Received", row.received],
    ["Demand", row.units],
    ["Missed", row.shortage],
    ["Regular sent", row.regular],
    ["Express sent", row.express],
  ]
    .map(([k, v]) => `<span>${k}<b>${num(v)}</b></span>`)
    .join("");
  inspectChart(day - 1);
  drawMap(row);
}
$("daySlider").oninput = (e) => {
  stopPlayback();
  showDay(+e.target.value);
};
$("play").onclick = () => {
  if (timer) {
    stopPlayback();
    return;
  }
  showDay(1);
  $("play").textContent = "Ⅱ";
  $("play").setAttribute("aria-label", "Pause replay");
  timer = setInterval(() => {
    const day = +$("daySlider").value + 1;
    showDay(day);
    if (day === 28) stopPlayback();
  }, 900);
};
function drawMap(row) {
  const { admin_0_countries, roads, rivers_lake_centerlines, lakes } =
    geography;
  let svg = `<defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" stroke="#c6e7ff" opacity=".06" fill="none"/></pattern></defs>
  <path d="${admin_0_countries}" fill="#193246" stroke="#365064"/>
  <path d="${roads}" fill="none" stroke="#39586c" stroke-width="1" opacity=".65"/>
  <path d="${rivers_lake_centerlines}" fill="none" stroke="#0a2033" stroke-width="2"/>
  <path d="${lakes}" fill="#0b1c2d"/>
  <rect width="900" height="400" fill="url(#grid)"/>
  <g fill="#829aaa" font-size="13" letter-spacing="1">
  <text x="452" y="81">Brescia</text><text x="560" y="119">Verona</text>
  <text x="465" y="260">Parma</text><text x="697" y="243">Ferrara</text>
  <text x="75" y="292">Cuneo</text><text x="780" y="312" font-style="italic">Adriatic Sea</text></g>`;
  for (const [name, [x, y]] of Object.entries(locations)) {
    if (name === "Bologna") continue;
    const failed = row.outage && name === state.site,
      reserve = name === "Genoa";
    const color = failed
      ? "#ff806f"
      : reserve
        ? row.express
          ? "#44efc1"
          : "#889da9"
        : "#74bcff";
    const path = `M${x} ${y} Q${(x + 622) / 2 + (name === "Venice" ? -48 : 0)} ${{ Turin: 178, Milan: 104, Venice: 176, Genoa: 340 }[name]} 622 300`;
    svg += `<path d="${path}" fill="none" stroke="${color}" stroke-width="8" opacity=".11"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.8" stroke-dasharray="${failed ? "9 8" : "none"}"/>`;
    if (
      !failed &&
      (reserve ? row.express : row.regular) &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      svg += `<circle r="4" fill="white"><animateMotion dur=".8s" repeatCount="1" path="${path}"/></circle>`;
  }
  for (const [name, [x, y]] of Object.entries(locations)) {
    const failed = row.outage && name === state.site,
      hub = name === "Bologna",
      reserve = name === "Genoa";
    const color = failed
      ? "#ff806f"
      : hub
        ? "white"
        : reserve
          ? "#44efc1"
          : "#74bcff";
    const label = failed
      ? "OUTAGE"
      : hub
        ? "HUB"
        : reserve
          ? row.express
            ? "BACKUP"
            : "STANDBY"
          : "";
    const dx = reserve ? -83 : hub ? 84 : 0,
      dy = hub || reserve ? 0 : -44;
    svg += `<g transform="translate(${x} ${y})" ${capacities[name] ? 'class="node" role="button" aria-label="Disrupt ' + name + '" tabindex="0" data-name="' + name + '"' : ""}>
      <circle r="24" fill="${color}" opacity=".14"/><circle r="14" fill="#102535" stroke="${color}" stroke-width="2"/>
      <path d="${failed ? "M-5 -5L5 5M5 -5L-5 5" : hub ? "M-7 6V-2L0 -7L7 -2V6H-7M-3 6V0H3V6" : "M0 -7L7 -3V4L0 8L-7 4V-3ZM-7 -3L0 1L7 -3M0 1V8"}" fill="none" stroke="${color}" stroke-width="1.8"/>
      <g transform="translate(${dx} ${dy})" text-anchor="middle" font-weight="600">
      <rect x="-57" y="${label ? -25 : -17}" width="114" height="${label ? 50 : 34}" rx="8" fill="#0a1c2d" stroke="${color}" stroke-opacity=".48"/>
      <text fill="white" font-size="19" y="${label ? -3 : 6}">${name}</text><text y="15" font-size="11" letter-spacing="1.5" fill="${color}">${label}</text></g></g>`;
  }
  $("map").innerHTML = svg;
  document.querySelectorAll(".node").forEach((n) => {
    n.onclick = () => selectSite(n.dataset.name);
    n.onkeydown = (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        selectSite(n.dataset.name);
        document.querySelector('[data-name="' + n.dataset.name + '"]').focus();
      }
    };
  });
}
function drawChart() {
  const { plan, base, target } = result;
  const x = (i) => 52 + (i * 765) / 27,
    y = (v) => 172 - (v / target) * 145;
  const line = (r) =>
    r.rows.map((d, i) => (i ? "L" : "M") + x(i) + " " + y(d.stock)).join(" ");
  const left = Math.max(52, x(state.start - 1.5)),
    right = Math.min(817, x(state.start + state.days - 1.5));
  $("chart").innerHTML =
    `<svg viewBox="0 0 840 210" role="img" aria-label="Daily closing stock. Shading indicates outage days.">
  <rect x="${left}" y="22" width="${right - left}" height="150" fill="#fff2ec"/>
  <text x="${left}" y="16" fill="#ac503a" font-size="12">Outage</text>
  ${[0, 0.25, 0.5, 0.75, 1].map((f) => `<path d="M52 ${y(f * target)}H817" stroke="#e0e6ea" stroke-dasharray="4 3"/><text x="42" y="${y(f * target) + 4}" text-anchor="end" fill="#738393" font-size="13">${num(Math.round(f * target))}</text>`).join("")}
  ${[0, 4, 8, 12, 16, 20, 24, 27].map((i) => `<text x="${x(i)}" y="197" text-anchor="middle" fill="#708394" font-size="13">D${i + 1}</text>`).join("")}
  <path d="${line(base)}" stroke="#f48b65" stroke-width="3" fill="none"/>
  <path d="${line(plan)}" stroke="#009b7d" stroke-width="3" fill="none"/>
  <g id="cursor"></g></svg>`;
  function inspect(i) {
    $("cursor").innerHTML =
      `<path d="M${x(i)} 22V172" stroke="#718494" stroke-dasharray="3 4"/><circle cx="${x(i)}" cy="${y(plan.rows[i].stock)}" r="5" fill="#009b7d" stroke="white"/>`;
    $("readout").innerHTML =
      `<b>Day ${i + 1}</b><span>Demand &nbsp; ${num(plan.rows[i].units)}</span><span>Standard &nbsp; ${num(base.rows[i].stock)}</span><span>Selected &nbsp; ${num(plan.rows[i].stock)}</span>`;
  }
  inspectChart = inspect;
  $("chart").onpointermove = (e) => {
    const box = $("chart").getBoundingClientRect();
    if (timer) return;
    const cursorDay =
      1 +
      Math.max(
        0,
        Math.min(
          27,
          Math.round(
            ((((e.clientX - box.left) * 840) / box.width - 52) * 27) / 765,
          ),
        ),
      );
    if (cursorDay !== +$("daySlider").value) showDay(cursorDay);
  };
}
function render() {
  state.days = Math.min(state.days, 29 - state.start);
  $("site").value = state.site;
  for (const [id, , , , , format] of ranges) {
    const el = $(id);
    if (id === "days") el.max = 29 - state.start;
    el.value = state[id];
    $(id + "Value").textContent = format(state[id]);
    const ends = el.nextElementSibling;
    ends.firstChild.textContent = format(el.min);
    ends.lastChild.textContent = format(el.max);
    el.style.background = `linear-gradient(to right,#009e7e ${(100 * (el.value - el.min)) / (el.max - el.min)}%,#e0e7eb 0)`;
  }
  const current = windows[9];
  result = analyze(
    current.series,
    state,
    current.forecasts[$("model").selectedIndex].trials,
  );
  comparison = null;
  if (activePage === "validation") drawValidation();
  if (activePage === "joint") drawAllocation();
  const { best, base, plan, normal, scores } = result;
  const savings = base.cost - plan.cost;
  $("idea").innerHTML =
    `<small>PERIOD 10 · POLICY</small><strong>${best.limit ? best.limit + " units/day" : "Standard only"}</strong>
  <p>${best.limit ? "Use Genoa up to this limit when regular supply falls short during the outage." : "Express shipping did not lower average cost in the simulations."}</p>
  <button id="review">Compare all policies →</button>`;
  $("review").onclick = () => page("policies");
  const cards = [
    ["Replay cost", money(plan.cost), "vs " + money(base.cost) + " standard"],
    [
      "Fill rate",
      plan.fill.toFixed(1) + "%",
      (plan.fill >= base.fill ? "+" : "") +
        (plan.fill - base.fill).toFixed(1) +
        " pp vs standard",
    ],
    [
      savings < 0 ? "Extra cost" : "Cost avoided",
      money(Math.abs(savings)),
      savings !== 0 && base.cost
        ? ((100 * Math.abs(savings)) / base.cost).toFixed(1) +
          "% " +
          (savings < 0 ? "above" : "below") +
          " standard"
        : "No difference",
    ],
  ];
  $("metrics").innerHTML = cards
    .map(
      ([label, value, note], i) =>
        `<article>${label}<strong>${value}</strong><b class="${i === 2 && savings < 0 ? "bad" : ""}">${note}</b></article>`,
    )
    .join("");
  $("policies").innerHTML =
    `<small>POLICY ANALYSIS &nbsp; / &nbsp; 128 DEMAND PATHS</small><h2>${best.limit ? "Reserve up to " + best.limit + " units/day from Genoa" : "Keep standard sourcing"}</h2>
  <p>The highlighted cap minimizes mean simulated cost. P90 is the 90th percentile of cost across the same paths. All amounts cover 28 days.</p>
  <table><thead><tr><th>Daily cap</th><th>Mean cost</th><th>P90 cost</th><th>Replay cost</th></tr></thead><tbody>
  ${scores.map((s) => `<tr class="${s === best ? "win" : ""}"><td>${s.limit || "Standard"} ${s === best ? "✓" : ""}</td><td>${money(s.mean)}</td><td>${money(s.p90)}</td><td>${money(replay(current.series.slice(-28), state, s.limit, result.target).cost)}</td></tr>`).join("")}</tbody></table>
  <h3>Held-out replay · ${stamp(336)} – ${stamp(363)}</h3><p>Recorded sales adjusted by ${state.uplift}%. Both standard and selected policies face the same outage. The no-outage row isolates its impact.</p>
  <table><thead><tr><th>Scenario</th><th>Missed units</th><th>Express units</th><th>Fill rate</th><th>Cost</th></tr></thead><tbody>${[normal, base, plan].map((r, i) => `<tr><td>${["No outage", "Standard", "Selected"][i]}</td><td>${num(r.lost)}</td><td>${num(r.backup)}</td><td>${r.fill.toFixed(1)}%</td><td>${money(r.cost)}</td></tr>`).join("")}</tbody></table>
  <p>Selected cost includes ${money(plan.lost * 2.2)} in lost margin, ${money((plan.backup * state.premium) / 100)} in express premiums and ${money(sum(plan.rows.map((r) => r.stock)) * 0.02)} in holding costs. Figures rounded independently.</p>`;
  drawRisk();
  const premiums = [...new Set([10, 30, 55, 80, 120, 180, state.premium])].sort(
    (a, b) => a - b,
  );
  const fees = premiums.map((premium) => {
    const alt = analyze(
      current.series,
      { ...state, premium },
      current.forecasts[$("model").selectedIndex].trials,
    );
    return `<button data-fee="${premium}" aria-pressed="${premium === state.premium}">€${(premium / 100).toFixed(2)}<b>${alt.best.limit}</b></button>`;
  });
  $("policies").insertAdjacentHTML(
    "beforeend",
    `<h3>How sensitive is the decision to freight?</h3><p>Each tile shows the selected daily cap at a different premium. Choose a price to rerun the scenario.</p><div class="fees">${fees.join("")}</div>`,
  );
  document.querySelectorAll("[data-fee]").forEach(
    (b) =>
      (b.onclick = () => {
        state.premium = +b.dataset.fee;
        render();
      }),
  );
  stopPlayback();
  drawChart();
  showDay(state.start);
}
$("export").onclick = () => {
  const data = [];
  for (const name of ["normal", "base", "plan"]) {
    for (const row of result[name].rows)
      data.push({
        ...state,
        source: sourceName(),
        family: $("family").value,
        model: $("model").value,
        date: stamp(335 + row.day),
        policy: name,
        cap: name === "plan" ? result.best.limit : 0,
        target: result.target,
        ...row,
      });
  }
  download(data, state.site);
};
function download(data, label) {
  const csv = [Object.keys(data[0]), ...data.map(Object.values)]
    .map((r) => r.join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "SupplyTwin-" + label + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function drawRisk() {
  const { scores, best } = result;
  const frontier = scores.filter(
    (a) =>
      !scores.some(
        (b) =>
          b.mean <= a.mean &&
          b.p90 <= a.p90 &&
          (b.mean < a.mean || b.p90 < a.p90),
      ),
  );
  const max = Math.max(
    ...scores.map((s) => s.p90),
    ...scores.map((s) => s.mean),
    1,
  );
  const low = scores.reduce((a, b) => (a.p90 <= b.p90 ? a : b));
  $("policies").insertAdjacentHTML(
    "beforeend",
    `<h3>Cost and downside risk</h3>
  <p>The lowest P90 occurs at ${low.limit} units/day. Moving there from the selected cap costs ${money(low.mean - best.mean)} more on average and reduces P90 by ${money(best.p90 - low.p90)}.</p>
  <div class="risk">${scores.map((s) => `<div><b>${s.limit}</b><span><i style="width:${(100 * s.mean) / max}%"></i><i style="width:${(100 * s.p90) / max}%"></i></span><strong>${frontier.includes(s) ? "Frontier" : ""}</strong></div>`).join("")}</div>
  <p>Green bars show mean cost, blue bars show P90. Frontier caps have no alternative that improves one metric without worsening the other.</p>`,
  );
}
const stamp = (offset, joint = false) =>
  new Date(
    (sourceName(joint) === "Local" ? localData.start : epoch) +
      offset * 86400000,
  )
    .toISOString()
    .slice(0, 10);
function drawValidation() {
  comparison ??= backtest(windows, state);
  const m = $("model").selectedIndex;
  const selected = comparison[m],
    f = selected.folds[selectedFold];
  const winner = (k) =>
    comparison.filter(
      (r) =>
        Math.abs(r[k] - Math.min(...comparison.map((x) => x[k]))) < 0.000001,
    );
  const accuracy = winner("wape"),
    cost = winner("cost");
  const cap =
    cost.length === comparison.length
      ? "All policies tie on average cost"
      : cost.map((r) => r.name).join(" & ") + " leads on cost";
  const maximum = Math.max(...f.actual, ...f.band.flat(), ...f.predicted, 1);
  const x = (i) => 62 + i * 27,
    y = (v) => 195 - (168 * v) / maximum;
  const points = (arr) => arr.map((v, i) => x(i) + "," + y(v));
  $("validation").innerHTML =
    `<div class="heading"><small>ROLLING BACKTEST · ${sourceName()}</small><button id="foldcsv">↓ Results CSV</button></div>
    <h2>${cap}</h2><p>${accuracy[0].name} has the lowest forecast error. Each model faces the same ten 28-day periods. Costs are averages per period.</p>
    <div class="tablewrap"><table><thead><tr><th>Model</th><th>WAPE</th><th>Coverage</th><th>Cost</th><th>Regret</th></tr></thead><tbody>
    ${comparison.map((r, i) => `<tr class="${i === m ? "win" : ""}"><td><button data-model="${i}">${r.name}</button></td><td>${r.wape.toFixed(1)}%</td><td>${r.coverage.toFixed(1)}%</td><td>${money(r.cost)}</td><td>${money(r.regret)}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">Lower WAPE means smaller absolute errors relative to total sales. Coverage targets 80%. Selected mean width ${num(Math.round(selected.width))} units · interval score ${num(Math.round(selected.intervalScore))} (lower is better). Regret is extra cost versus the best cap known after each period.</p>
    <div class="insight"><b>${selected.name} · ${$("family").value}</b><span>${money(Math.abs(selected.saving))} ${selected.saving < 0 ? "more" : "less"} per period vs standard · Higher cost in ${selected.losses} of 10 periods</span></div>
    <h3>Explore a test period</h3>
    <div class="folds">${selected.folds.map((d, i) => `<button data-fold="${i}" aria-pressed="${selectedFold === i}" class="${d.cost > d.standard ? "loss" : d.cost < d.standard ? "gain" : "tie"}">${i + 1}</button>`).join("")}</div>
    <p class="note">Green saves money, red adds cost, grey ties standard sourcing. The simulator uses period 10.</p>
    <div class="forecast"><b>${stamp(f.end - 28)} — ${stamp(f.end - 1)}</b><span>Cap &nbsp; ${f.cap}/day</span>
    <svg viewBox="0 0 820 236" role="img" aria-label="Daily unit sales, forecast and 80 percent prediction band">
    ${[0, 0.5, 1].map((t) => `<path d="M62 ${y(t * maximum)}H791" stroke="#30455b"/><text x="54" text-anchor="end" y="${y(t * maximum) + 5}">${num(Math.round(t * maximum))}</text>`).join("")}
    <polygon fill="#64c8fc" opacity=".22" points="${points(
      f.band.map((b) => b[0]),
    )
      .concat(points(f.band.map((b) => b[1])).reverse())
      .join(" ")}"/>
    <polyline stroke="#6ebaff" stroke-width="3" stroke-dasharray="6 4" fill="none" points="${points(f.predicted).join(" ")}"/>
    <polyline stroke="#40efbb" stroke-width="3" fill="none" points="${points(f.actual).join(" ")}"/>
    ${[0, 6, 13, 20, 27].map((i) => `<text x="${x(i)}" y="221" text-anchor="middle">D${i + 1}</text>`).join("")}</svg>
    <div>Adjusted sales &nbsp; · &nbsp; <span>Forecast &nbsp; / &nbsp; 80% band</span></div></div>
    <p class="note">Replay cost ${money(f.cost)} · Standard ${money(f.standard)} · Fill ${f.fill.toFixed(1)}% · Best in hindsight ${money(f.oracle)}</p>`;
  $("foldcsv").onclick = () =>
    download(
      comparison.flatMap((r) =>
        r.folds.map(({ actual, predicted, band, ...row }) => ({
          source: sourceName(),
          family: $("family").value,
          ...state,
          model: r.name,
          from: stamp(row.end - 28),
          to: stamp(row.end - 1),
          ...row,
        })),
      ),
      "backtest",
    );
  document.querySelectorAll("[data-fold]").forEach(
    (b) =>
      (b.onclick = () => {
        selectedFold = +b.dataset.fold;
        drawValidation();
        document
          .querySelector('[data-fold="' + selectedFold + '"]')
          .focus({ preventScroll: true });
      }),
  );
  document.querySelectorAll("[data-model]").forEach(
    (b) =>
      (b.onclick = () => {
        $("model").selectedIndex = +b.dataset.model;
        render();
      }),
  );
}
setupAllocation();
changeFamily();
