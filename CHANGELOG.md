# SupplyTwin release history

[Download v1.0.0](https://github.com/Amirh-Alipour/SupplyTwin/releases/tag/v1.0.0) to run the offline simulator. For the later analysis of equal sharing, use [the follow-up snapshot](https://github.com/Amirh-Alipour/SupplyTwin/tree/a4baae3f6aeff47f052d175b02647bcf3fc1f5f5). The offline HTML is identical in both.

## Changes after the v1.0.0 snapshot

These changes all appear on 28 December 2026 (UTC). The tag identifies the files in the release, even when later work shares its publication date.

| Change | Why it matters |
| --- | --- |
| [Apply the borrowing rule to both plans](https://github.com/Amirh-Alipour/SupplyTwin/commit/a23b31624a8986ff3c1f0bb0c42f4da50f1be878) | A new Python comparison gives the equal split the same transfer fee as the optimized plan. The workflow also pins Ubuntu 24.04. |
| [Record paired results and sensitivity](https://github.com/Amirh-Alipour/SupplyTwin/commit/9f3bab2c02e5a13967c67b25c4a195dfe18b86f7) | The two CSVs show all 80 comparisons and the effect of omitting each of the ten periods. |
| [Add both tables to the release checks](https://github.com/Amirh-Alipour/SupplyTwin/commit/a4baae3f6aeff47f052d175b02647bcf3fc1f5f5) | The verification script now regenerates seven files and compares their contents byte for byte. |

### Why the cost comparison changed

The optimized plan can borrow unused capacity in both comparisons. The baseline changes.

| Baseline | Mean cost of the optimized plan relative to the baseline |
| --- | ---: |
| Equal split with fixed quotas | €51.39 less |
| Equal split with borrowing | €25.76 more |

The [sensitivity table](docs/SupplyTwin-sensitivity.csv) uses the opposite sign convention, reporting savings as baseline cost minus optimized cost. Both comparisons reuse ten sales periods under eight settings each. The observed sign change motivates including borrowing in the optimization itself.

Run `python3 tools/compare_sharing.py` for the two tables or `python3 tools/verify.py` for all seven outputs in a clean checkout of the follow-up snapshot. Both commands rewrite generated files. [Compare the two revisions](https://github.com/Amirh-Alipour/SupplyTwin/compare/v1.0.0...a4baae3f6aeff47f052d175b02647bcf3fc1f5f5).

## v1.0.0 · 28 December 2026

[GitHub release](https://github.com/Amirh-Alipour/SupplyTwin/releases/tag/v1.0.0) · [Tagged source](https://github.com/Amirh-Alipour/SupplyTwin/tree/4b71332565b6cd5c48d9c989ebc2191d185fe60a) · [Original results](https://github.com/Amirh-Alipour/SupplyTwin/blob/4b71332565b6cd5c48d9c989ebc2191d185fe60a/docs/RESULTS.md)

The first public snapshot includes inventory playback, CSV input for two products, transfers between daily reservations and SQLite reconciliation. The app aligns route status and daily ledger entries with the selected day. It applies percentage changes before division to handle half-unit rounding.

This version includes browser checks, evidence exports and a [verification script](https://github.com/Amirh-Alipour/SupplyTwin/blob/4b71332565b6cd5c48d9c989ebc2191d185fe60a/tools/verify.py) for five outputs. It simulates a fictional logistics network using historical sales. No live supplier data enters the model.

## Earlier design stages

The [original changelog](https://github.com/Amirh-Alipour/SupplyTwin/blob/4b71332565b6cd5c48d9c989ebc2191d185fe60a/CHANGELOG.md) describes the following stages within the first public snapshot. They have no separate Git tags or GitHub releases.

| Stage | Scope | Record |
| --- | --- | --- |
| 0.3 | Joint capacity, tail risk, delays, held-out product families and Python checks | [Decision review](https://github.com/Amirh-Alipour/SupplyTwin/blob/4b71332565b6cd5c48d9c989ebc2191d185fe60a/docs/REVIEW.md) |
| 0.2 | Rolling forecasts and the cost of choosing a freight limit | [Forecast analysis](https://github.com/Amirh-Alipour/SupplyTwin/blob/4b71332565b6cd5c48d9c989ebc2191d185fe60a/docs/V02.md) |
| 0.1 | One product family, one simulated outage and a cost comparison | [Stage summary](https://github.com/Amirh-Alipour/SupplyTwin/blob/4b71332565b6cd5c48d9c989ebc2191d185fe60a/CHANGELOG.md) |
