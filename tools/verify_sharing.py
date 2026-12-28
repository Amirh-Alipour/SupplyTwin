"""Audit transfer decisions and replay balances without using JS accounting."""
from pathlib import Path
import csv
import json
import sqlite3
import subprocess
from inventory import store

root = Path(__file__).resolve().parents[1]
runs = subprocess.check_output(["node", "tools/evidence.js"], cwd=root, text=True).splitlines()
with (root/"docs/joint.csv").open() as file:
    report = list(csv.DictReader(file))
db = sqlite3.connect(":memory:")
assert len(runs) == len(report) == 80
for i, (line, summary) in enumerate(zip(runs, report)):
    rows = json.loads(line)
    r = rows[0]
    assert all(int(summary[k]) == r[k] for k in ("risk", "uplift", "delay", "budget", "premium"))
    assert int(summary["fold"]) == r["period"]
    assert [int(summary[k]) for k in ["a","b"]] == [rows[0]["cap"],rows[28]["cap"]]
    amount = store(db, str(i), rows)
    demand, sold, borrowed = db.execute(
        "SELECT SUM(demand),SUM(sold),SUM(borrowed) FROM movements WHERE run_id=?", (str(i),)
    ).fetchone()
    assert amount == round(float(summary["sharedCost"])*100)
    assert round(float(summary["realized"])*100)-amount == round(float(summary["saved"])*100)
    assert borrowed == int(summary["transfers"])
    assert abs(sold/demand*100-float(summary["sharedFill"])) < 1e-8
print("Verified 4,480 movements across 80 paired replays.")
