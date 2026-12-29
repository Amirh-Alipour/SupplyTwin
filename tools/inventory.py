"""Reconcile a SupplyTwin sharing ledger and store immutable local runs."""
import argparse
import csv
import json
import sqlite3
from pathlib import Path

META = "site start days uplift premium budget risk delay source firstDate model period fee".split()
FIELDS = "product day target cap received demand sold missed stock regular express due outstanding cents borrowed".split()
SITES = {"Turin": 350, "Milan": 550, "Venice": 300}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def read_ledger(src):
    """Check CSV structure before DictReader can discard duplicate column names."""
    reader = csv.reader(src, strict=True)
    header = next(reader, [])
    check(header and all(name.strip() for name in header), "Expected named ledger columns")
    seen = set()
    for name in header:
        check(name not in seen, f"Duplicate ledger column: {name}")
        seen.add(name)

    rows = []
    for cells in reader:
        if not cells:
            continue
        check(len(cells) == len(header),
              f"CSV line {reader.line_num}: expected {len(header)} fields, got {len(cells)}")
        rows.append(dict(zip(header, cells)))
    return rows


def reconcile(records):
    """Use one arrivals queue per item and validate both allocations together."""
    check(len(records) == 56, "Expected 56 daily rows")
    check(all(set(META + FIELDS) <= set(r) for r in records), "Missing ledger columns")
    meta = {k: records[0][k] for k in META}
    check(meta["site"] in SITES, "Unknown supplier")
    check(all(all(r[k] == meta[k] for k in META) for r in records), "Mixed scenarios")
    start, days, delay, budget, fee, premium = (int(meta[k]) for k in
        ("start", "days", "delay", "budget", "fee", "premium"))
    check(1 <= start <= 28 and 1 <= days <= 29-start and 0 <= delay <= 26, "Invalid dates")
    check(0 <= budget <= 800 and fee == 10 and 5 <= premium <= 220, "Invalid pricing or budget")
    events = {}
    for r in records:
        check(r["product"] in ("Jumbo", "Lunch"), "Unknown product")
        key = (int(r["day"]), r["product"])
        check(key not in events and 1 <= key[0] <= 28, "Duplicate or invalid day")
        events[key] = {k: int(r[k]) for k in FIELDS if k != "product"}
        check(min(events[key].values()) >= 0, "Negative units")
    items = ["Jumbo", "Lunch"]
    initial = [events[1, name] for name in items]
    caps = [r["cap"] for r in initial]
    check(sum(caps) <= budget and not any(c % 50 for c in caps), "Invalid reservations")
    onhand = [r["target"] for r in initial]
    queue = [[0]*31 for _ in items]
    for day in range(1, 29):
        outage = start <= day < start + days
        supply = 1200 - (SITES[meta["site"]] if outage else 0)
        orders = []
        for i, name in enumerate(items):
            r = events[day, name]
            onhand[i] += queue[i][day]
            sold = min(r["demand"], onhand[i])
            onhand[i] -= sold
            gap = initial[i]["target"] - onhand[i] - sum(queue[i][day+1:]) if day < 28 else 0
            regular = min(gap, supply * (3-i)//5)
            orders.append((regular, gap-regular if outage else 0, sold))
        for i, name in enumerate(items):
            r = events[day, name]
            regular, requested, sold = orders[i]
            extra = max(0, caps[1-i] - orders[1-i][1])
            express = min(requested, caps[i]+extra)
            borrowed = max(0, express-caps[i])
            due = day + (2 if delay == day else 1)
            queue[i][due] += regular + express
            missed = r["demand"] - sold
            expected = dict(target=initial[i]["target"], cap=caps[i], received=queue[i][day],
                            stock=onhand[i], sold=sold, missed=missed, regular=regular,
                            express=express, borrowed=borrowed, due=due,
                            outstanding=sum(queue[i][day+1:]),
                            cents=missed*220 + 2*onhand[i] + premium*express + fee*borrowed)
            for k, v in expected.items():
                check(r[k] == v, f"{name}, day {day}, {k} expected {v}, found {r[k]}")
    return meta, events


def store(db, name, records):
    meta, events = reconcile(records)
    meta["opening"] = {p:events[1,p]["target"] for p in ("Jumbo","Lunch")}
    meta["caps"] = {p:events[1,p]["cap"] for p in ("Jumbo","Lunch")}
    version = db.execute("PRAGMA user_version").fetchone()[0]
    check(version in (0, 1), "Unsupported database version")
    db.execute("PRAGMA foreign_keys=ON")
    with db:
        db.execute("CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, settings TEXT NOT NULL)")
        db.execute("""CREATE TABLE IF NOT EXISTS movements(
          run_id TEXT REFERENCES runs(id), product TEXT, day INTEGER, received INTEGER,
          demand INTEGER, sold INTEGER, stock INTEGER, regular INTEGER, express INTEGER,
          borrowed INTEGER, due INTEGER, outstanding INTEGER, cents INTEGER,
          PRIMARY KEY(run_id,product,day))""")
        db.execute("PRAGMA user_version=1")
        db.execute("INSERT INTO runs VALUES (?,?)", (name,json.dumps(meta)))
        for (day, product), row in events.items():
            db.execute("INSERT INTO movements VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                       (name, product, day, *(row[k] for k in
                         "received demand sold stock regular express borrowed due outstanding cents".split())))
    return sum(row["cents"] for row in events.values())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ledger", type=Path)
    parser.add_argument("--db", default="inventory.sqlite")
    parser.add_argument("--name", required=True)
    args = parser.parse_args()
    try:
        with args.ledger.open(encoding="utf-8-sig", newline="") as src:
            rows = read_ledger(src)
        with sqlite3.connect(args.db) as con:
            cents = store(con, args.name, rows)
        print(f"Stored {args.name}, 56 reconciled rows, total EUR {cents/100:.2f}")
    except (ValueError, sqlite3.Error, OSError, csv.Error) as exc:
        parser.error(str(exc))
