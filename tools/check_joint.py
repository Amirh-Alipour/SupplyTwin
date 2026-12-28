"""Reproduce the fixed joint benchmark with integer costs and independent queues."""
import csv
import json
from pathlib import Path
from functools import lru_cache

root = Path(__file__).resolve().parents[1]
series = [json.loads((root / f"data/{k}.js").read_text().split("=")[1].split(";")[0])
          for k in ("sales", "lunch")]

def offsets():
    value = 7241
    for _ in range(512):
        value = (1664525 * value + 1013904223) % 2**32
        yield 7 * ((12 * value) // 2**32)

weeks = list(offsets())

@lru_cache(maxsize=2)
def costs(fold, uplift, delay):
    products = []
    for history, share in zip(series, (3, 2)):
        start = 28 * (fold - 1)
        target = (sum(history[start:start + 84])*5 + 42)//84
        scaled = [(v * (100+uplift)+50)//100 for v in history[start:start+112]]
        paths = [[v for week in weeks[i:i+4] for v in scaled[week:week+7]]
                 for i in range(0,512,4)] + [scaled[84:]]
        def simulate(demand, cap):
            balance = target
            next_day = late = total = 0
            for day, units in enumerate(demand, 1):
                balance += next_day - units
                total += max(0, -balance)*220
                balance = max(0, balance)
                total += 2*balance
                if day == 28:
                    break
                remaining = target - balance - late
                outage = 5 <= day <= 20
                normal = min(remaining, (130 if outage else 240)*share)
                rush = min(remaining - normal, cap) if outage else 0
                total += 55*rush
                next_day, late = (late, normal+rush) if day == delay else (late+normal+rush, 0)
            return total
        products.append({cap: [simulate(path,cap) for path in paths] for cap in range(0,401,50)})
    options = {}
    for a, xs in products[0].items():
        for b, ys in products[1].items():
            if a+b > 400:
                continue
            values = [x+y for x,y in zip(xs,ys)]
            actual = values.pop()
            values.sort(reverse=True)
            # Worst 12.8 observations, maintaining the fractional boundary.
            options[a,b] = (sum(values)/12800,
                            (5*sum(values[:12])+4*values[12])/6400, actual)
    return options

records = list(csv.DictReader((root / "docs/joint.csv").open()))
seen = set()
for row in sorted(records, key=lambda x:(x["fold"],x["uplift"],x["delay"])):
    fold, uplift, delay, risk = (int(row[k]) for k in ("fold","uplift","delay","risk"))
    seen.add((fold,uplift,delay,risk))
    options = costs(fold,uplift,delay)
    index = risk//100
    chosen = min(options, key=lambda k:(options[k][index],sum(k),k))
    assert chosen == (int(row["a"]),int(row["b"]))
    assert all(abs(options[chosen][i]-float(row[k]))<1e-7 for i,k in enumerate(("mean","tail")))
    for field, amount in [("realized",options[chosen][2]), ("equal",options[200,200][2]),
                          ("zero", options[0,0][2]), ("oracle", min(v[2] for v in options.values()))]:
        assert round(float(row[field])*100)==amount
assert len(records)==len(seen)==80
print("Verified 80 joint choices, simulated mean and tail costs, and 320 replay amounts.")
