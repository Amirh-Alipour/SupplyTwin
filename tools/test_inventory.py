import csv
import sqlite3
import unittest
import subprocess
import sys
import tempfile
from pathlib import Path
from inventory import store

class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        with (Path(__file__).resolve().parents[1]/"docs/sharing.csv").open() as f:
            self.rows = list(csv.DictReader(f))

    def run_import(self, directory, rows):
        ledger = Path(directory) / "ledger.csv"
        with ledger.open("w", newline="", encoding="utf-8-sig") as out:
            csv.writer(out).writerows(rows)
        return subprocess.run(
            [sys.executable, str(Path(__file__).with_name("inventory.py")), str(ledger),
             "--db", str(Path(directory) / "test.sqlite"), "--name", "fixture"],
            capture_output=True, text=True,
        )

    def test_bad_csv_never_creates_a_run(self):
        headers = list(self.rows[0])
        data = [list(row.values()) for row in self.rows]
        cases = [
            ([headers, *data[:-1], data[-1][:-1]], "line 57"),
            ([headers, *data[:-1], data[-1] + ["extra"]], "line 57"),
            ([headers + ["cents"]] + [row + [row[-2]] for row in data], "cents"),
        ]
        for rows, message in cases:
            with self.subTest(message=message), tempfile.TemporaryDirectory() as tmp:
                result = self.run_import(tmp, rows)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn(message, result.stderr)
                self.assertNotIn("Traceback", result.stderr)
                self.assertFalse((Path(tmp) / "test.sqlite").exists())

    def test_named_extension_column(self):
        rows = [list(self.rows[0]) + ["note"]]
        rows.extend(list(row.values()) + ["open, checked"] for row in self.rows)
        with tempfile.TemporaryDirectory() as tmp:
            result = self.run_import(tmp, rows)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("8361.16", result.stdout)

    def test_duplicates(self):
        self.assertEqual(store(self.db,"demo",self.rows),836116)
        with self.assertRaises(sqlite3.IntegrityError):
            store(self.db,"demo",self.rows)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM movements").fetchone()[0],56)

    def test_rejection(self):
        for bad in (self.rows[:-1],self.rows[1:]+[self.rows[1]]):
            with self.assertRaises(ValueError):
                store(self.db,"bad",bad)
        for key in ("stock","express","received","day","premium","borrowed","cents","outstanding","due"):
            with self.assertRaises(ValueError):
                store(self.db,"bad",[{**self.rows[0],key:"99999"}]+self.rows[1:])

    def test_atomic(self):
        store(self.db,"ok",self.rows)
        self.db.execute("""CREATE TRIGGER reject_late BEFORE INSERT ON movements
            WHEN NEW.day=21 BEGIN SELECT RAISE(ABORT,'simulated failure'); END;""")
        with self.assertRaises(sqlite3.IntegrityError):
            store(self.db,"partial",self.rows)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM runs").fetchone()[0],1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM movements").fetchone()[0],56)

if __name__ == "__main__":
    unittest.main()
