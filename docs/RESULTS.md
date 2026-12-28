# SupplyTwin 1.0 · Release review

## The decision

Two product families share one emergency lane. Should unused reservations be transferred after daily demand becomes known? The trial charges a €0.10 handling surcharge on top of each borrowed unit's freight premium. The rule only observes the two current replenishment gaps. It cannot change a prior dispatch.

## Paired results

[Joint runs](joint.csv) cover ten consecutive four-week periods under eight settings. Cross two demand shifts (0%, +20%), two delay choices (none, day 8) and two objectives (mean, worst decile). Milan cannot dispatch on days 5–20. Shared capacity is 400 units a day. The regular network is split 60/40. Both products use weekday means. All outcomes are modeled euros per 28 days.

| Daily sharing compared with | Lower cost | Higher cost | Tie | Average saved | Median saved |
|---|---:|---:|---:|---:|---:|
| Same fixed reservations | 27 | 16 | 37 | €94.52 | €0 |
| Equal reservations | 30 | 36 | 14 | €51.39 | €0 |
| Zero emergency supply | 59 | 14 | 7 | €5,489.42 | €6,668.84 |

Sharing increased aggregate fill by an average of 0.33 percentage points versus fixed reservations. The largest saving was €896.93 and the largest extra cost was €284.08. Ten underlying demand periods recur across settings. The 80 rows cannot be treated as independent replications. No causal or statistical significance claim follows.

## One case to inspect

For the default fourth period (23 May – 19 June 2011), fixed reservations were 300 Jumbo and 100 Lunch units a day. Borrowing 462 units improved fill from 93.56% to 94.89%. Cost fell from €9,014.92 to €8,361.16. However, the equal split cost €8,105.22. The preferred policy depends on both the comparator and the value assigned to service. In period 3 borrowing cost an extra €27.66 versus fixed. The business recommendation is to test against equal allocation before deploying a more complex rule.

## Review record

| Gate | Finding and disposition |
|---|---|
| Timing and arithmetic | The original map showed a static outage. Dispatch state now follows the day slider. Unit scaling uses multiplication before division to preserve half-unit rounding. |
| Fair comparison | A single baseline overstated the benefit in period 4. Display fixed, sharing and equal costs together and report the full distribution. |
| Integrity | A separate Python queue checks 320 single-product decisions, 80 joint choices and 4,480 sharing rows. SQLite tests reject inconsistencies, duplicates and partial transactions. |
| Reproduction | The portable app is assembled from the script references in the source page. Core checks rebuild committed artifacts. Browser checks cover both pages, malformed imports and export consistency. |
| Limits | These are internal checks by the authoring assistant. No independent human audit or field trial took place. One UK retailer, assumed economics and a small grid limit generalization. External sales are optional. Live synchronization and lead-time estimation require partner records. |

[Release criteria](RELEASE_PLAN.md) · [Previous evaluation](REVIEW.md) · [Model and data](MODEL.md)
