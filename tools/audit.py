"""Independent replay of all benchmark decisions, using integer arithmetic."""
import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
def read(key):
    text = (root / "data" / (key + ".js")).read_text()
    return json.loads(text.split("=")[1].split(";")[0])

sources = {key: read(key) for key in ["sales", "lunch", "regency", "pack"]}
records = list(csv.DictReader((root / "docs/benchmark.csv").open()))
seen = set()
for row in records:
    end, uplift, cap = map(int, (row["end"], row["uplift"], row["cap"]))
    seen.add((row["product"], row["model"], end, uplift))
    s = sources[row["product"]]
    target = (5 * sum(s[end - 112:end - 28]) + 42) // 84
    demands = [(x * (100 + uplift) + 50) // 100 for x in s[end - 28:end]]
    assert sum(demands) == int(row["volume"])
    costs = {}
    for limit in range(0, 701, 100):
        opening = target
        cents = 0
        for day, demand in enumerate(demands, 1):
            closing = max(0, opening - demand)
            cents += closing * 2 + max(0, demand - opening) * 220
            if day == 28:
                break
            disrupted = int(row["start"]) <= day < int(row["start"]) + int(row["days"])
            available = 1200
            if disrupted:
                available -= {"Milan":550, "Venice":300, "Turin":350}[row["site"]]
            opening = min(target, closing + available)
            extra = min(target - opening, limit) if disrupted else 0
            opening += extra
            cents += int(row["premium"]) * extra
        costs[limit] = cents
    for key, expected in [("standard", costs[0]), ("cost", costs[cap]), ("oracle", min(costs.values()))]:
        assert round(float(row[key]) * 100) == expected, (row, key)
assert len(records) == len(seen) == 320
print("Verified 320 decisions and 960 cost fields to the cent.")
