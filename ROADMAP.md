# Release scope and roadmap

**1.0 is the offline research release.** It ships a complete scenario demo, replay, local event store, reproducible evaluation and [business brief](docs/RESULTS.md). It can run from a saved HTML file without a service account.

```mermaid
flowchart LR
 A[Sales CSV] --> B[Rolling forecasts]
 B --> C[Paired simulations]
 C --> D[Fixed quota search]
 D --> E[Daily borrowing]
 E --> F[Replay ledger]
 F --> G[SQLite reconciliation]
```

[Release history](CHANGELOG.md) · [Verification plan](docs/RELEASE_PLAN.md)

## Outside this release

The offline design supports repeatable evaluation with public data. A production integration needs actual shipment timestamps, stock counts, unit margins and permission to synchronize orders. A new retailer and future periods would allow independent validation. Count models, holiday effects, tiered freight and joint optimization of the transfer rule remain research questions. The present grid is best suited to two products. An expanded model should be checked against exact small cases before use.
