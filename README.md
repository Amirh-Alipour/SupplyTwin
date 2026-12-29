# SupplyTwin

[![Release checks](https://github.com/Amirh-Alipour/SupplyTwin/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Amirh-Alipour/SupplyTwin/actions/workflows/test.yml)

SupplyTwin is an offline supply chain simulator. It uses daily sales from the UCI Online Retail dataset to compare demand forecasts and emergency freight allocations during a simulated supplier outage in northern Italy.

Two product families compete for limited freight capacity. The simulator lets you trace how a reservation affects deliveries, stockouts and cost over the next 28 days. The sales are historical. The suppliers, routes, outages and prices are assumptions.

[**Download the offline demo**](https://github.com/Amirh-Alipour/SupplyTwin/raw/refs/tags/v1.0.0/SupplyTwin.html) · [Results and limitations](docs/RESULTS.md) · [Model and data](docs/MODEL.md) · [Release history](CHANGELOG.md)

![Day five of a Milan dispatch outage in the interactive scenario lab](docs/scenario.png)

## Model design and implementation

I designed the simulation and allocation algorithm to separate two decisions. The first is how much freight capacity to reserve for each product before demand is known. The second is whether one product can borrow the other’s unused capacity during an outage. The [quota search](joint.js) and [daily transfers](sharing.js) implement those decisions separately.

AI helped build the HTML interface and visualizations, ran the [internal release checks](docs/RESULTS.md#review-record) and helped with documentation. It also proposed [CSV validation changes and regression tests](https://github.com/Amirh-Alipour/SupplyTwin/pull/2) for the inventory importer.

The [first public snapshot](https://github.com/Amirh-Alipour/SupplyTwin/tree/4b71332565b6cd5c48d9c989ebc2191d185fe60a) contains the simulator, reports and earlier design notes together. The version numbers in those notes describe development stages within that snapshot.

## Run locally

Download **SupplyTwin.html** and open the saved file in a modern browser. On GitHub, use **Download raw file**. The app contains all scripts, maps and data. For development, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and visit http://127.0.0.1:8000/.

## A two-minute review

1. **Scenario lab** — Press play. On day 5 Milan stops dispatching. Compare today's receipts with the emergency units ordered for tomorrow. Click a different supplier to rerun the model.
2. **Allocation** — Reset, then choose period 4. Lending 462 units of idle capacity saves €653.76 against the selected fixed plan. Equal splitting costs even less. Select period 3 to see the surcharge outweigh the benefit.
3. **Backtest** — Reset and select Lunch Bag. The weekday mean has lower forecast error, while repeating the last week yields the lowest average cost. Inspect all ten periods, including losses.
4. **Data** — Load the [sample CSV](docs/example.csv) or two local demand series. The file stays in the browser. Download Sharing CSV from Allocation for [SQLite reconciliation](docs/MODEL.md).

![Reservation grid and realized costs for the fourth replay](docs/allocation.png)

## What the evidence supports

| Question | Finding |
|---|---|
| Is borrowing reliably cheaper than keeping quotas fixed? | Across 80 scenario-period combinations there were 27 wins, 16 losses and 37 ties. Median savings were zero. |
| Does sharing also beat a simple equal split? | In 30 comparisons it cost less and in 36 it cost more. The other 14 tied. |
| Can this predict a company's savings? | The retailer's transactions are observed. Costs, suppliers, outages, routes and transfers are simulated. No live operational data is connected. |

[Four-family benchmark](docs/benchmark.csv) · [Paired allocation runs](docs/joint.csv) · [Daily example](docs/sharing.csv) · [Forecast view](docs/backtest.png) · [Mobile view](docs/mobile.png)

### What if both plans can share capacity?

A follow-up check gave the equal split the same borrowing rule and surcharge. With this change, the optimized reservations cost **€25.76 more** on average and filled **0.42 percentage points less** demand. The optimizer chooses quotas before borrowing is considered. A useful next experiment would include the transfer rule in the optimization itself.

Run `python3 tools/compare_sharing.py` to reproduce the [paired comparison](docs/SupplyTwin-fair-comparison.csv) and [leave-one-period-out analysis](docs/SupplyTwin-sensitivity.csv). These 80 scenarios reuse ten sales periods.

### How much does one period matter?

Across all ten periods, the optimized plan with sharing cost €25.76 more on average than an equal split with sharing. Leave out period 3 and the optimized plan saves €120.35. Leave out period 9 instead and it costs €145.69 more. Each calculation drops the eight settings for one period together.

The [sensitivity table](docs/SupplyTwin-sensitivity.csv) shows why the choice of baseline matters. In the full sample, savings against a **fixed** equal split were €51.39. Giving both plans the same borrowing rule reverses that result. A new sales period would be a better test of a revised policy than choosing which historical periods to keep.

## Reproduce the results on main

The [v1.0.0 download](https://github.com/Amirh-Alipour/SupplyTwin/releases/tag/v1.0.0) includes the offline app. Use the current branch for the follow-up comparison and all seven output checks. The [release history](CHANGELOG.md) lists which files belong to each revision.

Use Node.js 22+ and Python 3.11+. No dependencies are required for core checks.

```sh
python3 tools/verify.py
python3 tools/inventory.py docs/sharing.csv --db inventory.sqlite --name demo
```

The first command runs the unit tests and rebuilds the portable app and CSV reports, including the comparison with equal sharing and the sensitivity table. It compares all seven outputs byte for byte. Run it in a clean checkout, as it rewrites generated files. The second stores 56 reconciled product-days and reports €8,361.16. Use a new run name for a second import.

Optional Chromium tests cover both entry points, custom input, downloads and four responsive widths. They start and close their own loopback server.

```sh
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium
node tools/browser.cjs
```

GitHub Actions runs checks and attaches the offline app. To host a public static demo, enable GitHub Pages from the repository root or serve only the portable file as `index.html`. Review your repository for private input before publishing.

## Implementation

- `engine.js` and `forecast.js` handle single-product replenishment, rolling predictions and uncertainty.
- `joint.js` searches the reservation grid. `sharing.js` evaluates daily cross-product transfers.
- `app.js`, `allocation.js` and `inputs.js` implement the interface, exports and local data validation.
- `tools/` contains Python reconciliation, independent decision checks, data preparation and release scripts.

**Data credit** · [UCI Online Retail, D. Chen, 2015](https://doi.org/10.24432/C5BW33), transformed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cartography from Natural Earth, public domain. See [NOTICE](NOTICE.md) for permissions and transformations.
