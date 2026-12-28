import csv
import sqlite3
import unittest
from pathlib import Path
from inventory import store

class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        with (Path(__file__).resolve().parents[1]/"docs/sharing.csv").open() as f:
            self.rows = list(csv.DictReader(f))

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
