# Model and data guide

## Single-product model and boundaries

- **Inputs** — [D. Chen, Online Retail (2015), UCI](https://doi.org/10.24432/C5BW33), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Jumbo Bag series contains 231,397 units and Lunch Bag contains 134,717 units. Regency adds 45,426 units and Pack of 72 adds 50,115 units over the same 364 days from 6 Dec 2010. Positive quantities and prices, non-cancellation invoices, trimmed description beginning with “JUMBO BAG ”, “LUNCH BAG ”, “REGENCY ” or “PACK OF 72 ”, all destinations. Days without qualifying transactions are zero. No personal data is bundled.
- **Default lab decision** — Sample four whole weeks with replacement from the preceding 12 weeks (15 Aug–6 Nov 2011), 128 times, seed 7241. Evaluate daily caps from 0 to 700 in steps of 100 using the same samples. Minimize average cost, breaking ties toward the smaller cap. P90 uses nearest rank. No parameter is fitted on the final four weeks (7 Nov–4 Dec 2011). Demand is scaled and rounded daily for both windows.
- **Stock** — Initial and target inventory equal five days of unscaled training mean sales, rounded once. Morning receipts precede sales. Lost sales never backorder. After close, regular suppliers replenish to target up to their combined daily capacity (Turin 350, Milan 550, Venice 300). The disrupted supplier contributes zero capacity during the selected days. Genoa fills residual orders up to the cap during the outage. Orders arrive next morning. No final-day dispatch.
- **Objective** — Sum daily lost contribution (€2.20 per missed unit), storage (€0.02 per closing unit) and emergency premium per dispatched unit. Unit contribution includes normal variable costs. No fixed reservation fee, terminal value, multi-day transit or cash constraints. The cap is an upper bound on dispatches. This search is optimal only within the tested menu and sample.
- **Interpretation** — One UK retailer's recorded sales proxy demand in a fictional Italian network. Stockouts can censor sales. Resampling preserves weekdays but misses trends, season shifts and week-to-week dependence. The network pools regular capacity. Routes are schematic and no live synchronization exists. Map layers are derived from [Natural Earth](https://www.naturalearthdata.com/), public domain.


## Shared decisions

The allocation lab reserves emergency units jointly for the two bag series. First solve the fixed grid by enumerating every nonnegative pair in steps of 50 under the shared limit. Score each on combined paired path costs. Weight on the worst 10% blends mean cost with CVaR90. Fixed capacities apply throughout a 28-day replay. See the [mathematical assumptions](REVIEW.md) and [forecast comparison](V02.md).

For daily sharing each lane uses regular capacity and its own emergency allocation first. The receiving lane takes the smaller of its remaining gap and the other product's idle quota. Unreserved units stay idle. Only dispatch during an outage can use emergency capacity. Each borrowed unit adds €0.10 to the premium. Sharing is evaluated on the fixed winner's caps. The search does not optimize the borrowing rule. Orders placed after the close arrive next morning except for the optional one-day delay on one dispatch. Pending quantities reduce today's orders. No demand beyond day 28 is modeled.

## Reproduce a scenario

- The Lab CSV has 28 days per policy. `normal` removes the outage, `base` has the outage but no emergency supply and `plan` applies the selected cap. Dates belong to the last 28-day test. Unit demand is rounded after the stress multiplier.
- Backtest Results CSV has 40 rows, one per model and period. Error is summed absolute error. Hits count days in the nominal 80% interval. WAPE is summed error divided by summed volume. Intervals use sample quantiles or the median model's leave-week-out residuals. The interval score adds ten times the distance outside to the width.
- Allocation Plans CSV has all fixed choices in all ten periods. A and B are Jumbo and Lunch quota. The ledger export contains fixed orders. Sharing CSV includes the borrowing rule. Cost amounts are euros except premium, fee and cents, which are integer euro cents.
- The importer accepts plain UTF-8 CSV with the header `date,jumbo,lunch`, Monday start, 364 consecutive ISO dates and two integer unit counts per day from 0 to 999999. Each non-overlapping 28-day block needs at least 10 units per product. Limit 30 KB. The template is [example.csv](example.csv). Only bag series change. All capacities and unit economics remain illustrative even with local sales. The program does not save imports. Reload or restore the example to clear them. Keep private exports outside the repository.
- [sharing.csv](sharing.csv) reproduces the default period 4 transfer case. Run `python3 tools/inventory.py docs/sharing.csv --db inventory.sqlite --name demo` from the repository root. Each name identifies one transaction. Duplicate names are rejected. The versioned SQLite schema stores scenario settings and opening stocks in `runs`, and daily orders, receipts, outstanding units, inventory and costs in `movements`. It validates internal consistency, not authenticity. The importer checks for empty or duplicate column names and counts the fields in each row before opening SQLite. Additional named columns are allowed. A row with a missing or extra field reports the CSV line number. No live ERP sync is attempted.

```sql
SELECT product, SUM(borrowed) AS borrowed_units, SUM(cents)/100.0 AS cost_eur
FROM movements WHERE run_id='demo' GROUP BY product;
```

### Optional data rebuild

Run from the root with Python 3.11+, openpyxl 3.1 and Shapely 2. Source downloads are unnecessary for normal use.

```bash
python -m pip install openpyxl shapely
mkdir -p raw
curl -fL https://archive.ics.uci.edu/static/public/352/online+retail.zip -o raw/retail.zip
python tools/sales.py raw/retail.zip
for layer in admin_0_countries roads lakes rivers_lake_centerlines; do
  file="ne_10m_${layer}.geojson"
  curl -fL "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/$file" -o "raw/$file"
done
python tools/map.py raw
python tools/bundle.py
node --test
```

UCI archive SHA-256 at build time: `f5385cbb54bbebf7196389109c6b0621faab0c304e3702548165e71c84aede8b`. Map sources track the upstream default branch and may change. The bundled snapshot supports offline reproduction.
