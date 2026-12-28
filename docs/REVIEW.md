# SupplyTwin 0.3 · Decision review

**Decision.** Keep weekday mean as the default. Offer weekday median for sparse product groups. Use joint allocation as a scenario comparison tool. The current evidence does not justify automatic deployment.

This is an internal review with a separate Python implementation of the decision check. No external reviewer has certified the results. See the [pre-analysis protocol](PROTOCOL.md), [earlier comparison](V02.md), [single-family ledger](benchmark.csv) and [joint results](joint.csv).

## 1 · Data and forecasting

The old daily series reproduced byte for byte. Two additional description prefixes from the same UCI retailer were reserved for this evaluation. They share dates and potentially customers with the development data. They are a cross-family test, with no prospective or cross-retailer validation.

Each model uses 12 prior weeks, then predicts 28 days. Ten test periods have no days in common. Earlier tests may enter later training sets. The median profile uses 12 observations for each weekday. Its band radius is the 68th of 84 absolute errors when each historical week is left out in turn. Clip the lower end to zero. This empirical interval has no guaranteed coverage for drifting sales. For policy choice, apply the profile shift to the same sampled weeks used by the weekday mean, clipping negative values. Bands are descriptive and do not replace the demand paths.

No uplift. Each entry compares weekday mean → weekday median. Width and interval score are in daily units. Lower scores reward narrower intervals and penalize misses by ten times the distance outside the bounds.

| Family | WAPE | Coverage | Width | Interval score | Review |
|---|---:|---:|---:|---:|---|
| Regency | 82.80 → 74.53% | 77.50 → 78.93% | 346 → 202 | 844 → 807 | Pass |
| Pack of 72 | 86.43 → 71.65% | 77.50 → 81.43% | 334 → 188 | 730 → 665 | Pass |
| Jumbo | 56.50 → 57.49% | 79.64 → 75.00% | 1,118 → 925 | 2,410 → 2,652 | Keep baseline |
| Lunch | 53.04 → 55.22% | 72.86 → 73.57% | 614 → 557 | 1,283 → 1,362 | Keep baseline |

Both new families meet the prespecified checks, yet absolute error remains high. Their smaller volumes seldom bind the assumed capacity. For both, switching from mean to median produced no cost benefit in this experiment. Rules based on a product's label alone may fail at another retailer.

## 2 · Two-product scheduling

Both lanes start at five days of family-specific historical mean sales. Jumbo gets 60% of each supplier's regular capacity and Lunch gets 40%. Regular supply cannot transfer. Enumerate fixed emergency quotas a and b in steps of 50 with a + b at most the shared daily limit. Pay only on dispatch. A common one-day delay on one chosen dispatch date affects both lanes. Pending units count toward the replenishment target. No orders after day 27. Delays are announced scenario inputs.

Pair the same resampled calendar weeks across products on all 128 paths. Compute mean cost and CVaR90 on **combined** path costs. CVaR90 averages the 12 highest losses and 80% of the 13th with divisor 12.8. Minimize their weighted average. Ties favor smaller total reservations then smaller Jumbo reservations. Only after selecting quotas do we replay sales. This is exact within the fixed grid and simulated sample. It cannot optimize adaptive sharing.

Milan outage days 5–20, 400 units/day, emergency fee €0.55, weekday mean. Equal reserves 200 units per family. Positive differences favor the optimizer. Compare period averages, as each fold resets stock.

| Objective | Uplift | Delayed dispatch | Mean saved vs equal | Wins / losses / ties |
|---|---:|---:|---:|---|
| Mean | 0% | None | €18.19 | 4 / 3 / 3 |
| Mean | 20% | None | €165.28 | 2 / 5 / 3 |
| Mean | 0% | Day 8 | −€377.99 | 4 / 3 / 3 |
| Mean | 20% | Day 8 | €15.33 | 2 / 5 / 3 |
| CVaR90 | 0% | None | €22.86 | 3 / 4 / 3 |
| CVaR90 | 20% | None | −€71.53 | 1 / 7 / 2 |
| CVaR90 | 0% | Day 8 | −€17.03 | 3 / 4 / 3 |
| CVaR90 | 20% | Day 8 | −€100.14 | 2 / 6 / 2 |

**Counterexample.** In the default joint scenario one €2,952.21 win exceeds the total ten-period gain. In period 10, seeds 7241, 17, 101, 2718 and 4242 all select 350 / 50. Cost is €52,876.92 versus €52,843.52 for equal. Sampling stability is compatible with a poor realized decision. The decision is sensitive to assumptions about lead times and sales spikes. The benefit of a tail objective needs a longer series of independent tail outcomes.

## 3 · Verification and remaining risks

- Node tests cover 22 checks including budget feasibility, forecast leakage, paired draws, order timing, fractional tails and hand-computable examples.
- Python checks 320 single-product decisions against reconstructed realized costs. For 80 joint decisions it independently rebuilds paired samples, reranks 45 plans, verifies the chosen pair and checks mean, tail, selected, equal, no-backup and hindsight costs.
- Chromium checks covered a 1360 px viewport and 820, 390 and 320 px widths, plan inspection, controls and exports. The largest grid exports 1,530 plan rows. Keyboard selection is possible but dense touch targets remain a mobile limitation.
- The principal blockers to industrial use are assumed logistics and margins, one vendor's sales, incomplete visibility of latent demand and fixed regular quotas. Next compare against dynamic sharing before adding broader integrations.
