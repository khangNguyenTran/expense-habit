"""The Windows app: the phone's maths gives the same answers in QuickJS as in Node, the numbers are formatted
like the phone's, and the whole app runs end to end on made-up data (never the real backup)."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pc"))
sys.path.insert(0, str(ROOT / "tests"))
import engine  # noqa: E402
import pc_fixture  # noqa: E402

DAY, MONTH, YEAR = pc_fixture.TODAY, "2026-12", 2026


class EngineTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.e = engine.Engine()
        cls.e.load(pc_fixture.stores())

    def test_same_answers_as_node(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "stores.json"
            f.write_text(json.dumps(pc_fixture.stores()), encoding="utf-8")
            out = subprocess.run(["node", str(ROOT / "tests" / "pc_node_reports.js"), str(f), DAY, MONTH, str(YEAR)],
                                 capture_output=True, text=True, encoding="utf-8", check=True).stdout
        node = json.loads(out)
        e = self.e
        mine = {"money": e.money(MONTH, DAY), "entries": e.entries(), "balances": e.balances(DAY),
                "habits": e.habits(YEAR, DAY), "mood": e.mood(YEAR, DAY), "csv": e.csv(DAY)}
        for k, v in mine.items():
            self.assertEqual(node[k], v, k)

    def test_money_numbers(self):
        m = self.e.money(MONTH, DAY)
        # Dec: lunches 14.5 + 17.5, pho 47k + 50k VND (= S$4.97), grab 2 x 8, shoes 120, hotel US$30 (= S$40)
        self.assertAlmostEqual(m["spent"], 32 + 97000 / 19500 + 16 + 120 + 40, places=6)
        self.assertEqual(m["income"], 5000)
        rows = {r["id"]: r for r in m["rows"]}
        self.assertTrue(rows["shopping"]["over"])          # 120 spent on 100 (+ a rolled-over overspend)
        self.assertEqual(rows["shopping"]["carry"], -40)    # Nov: 100 + (-20) - 120
        self.assertEqual(set(m["split"]), {"SGD", "VND", "USD"})
        old = next(e for e in self.e.entries() if e["id"] == "old1")
        self.assertAlmostEqual(old["value"], 2.0)           # the old entry's own VND-per-SGD rate
        self.assertFalse(any(e["id"] == "gone" for e in self.e.entries()))

    def test_habits_and_mood(self):
        h = {x["id"]: x for x in self.e.habits(YEAR, DAY)["habits"]}
        self.assertEqual(len(h["jog"]["states"]), 365)
        self.assertEqual(h["jog"]["states"][-1], "future")
        self.assertIsNotNone(h["sleep"]["values"])
        mo = self.e.mood(YEAR, DAY)
        self.assertEqual(len(mo["checkins"]), 54)
        self.assertEqual(mo["months"][5]["avg"], 5)          # the one June check-in


class FormatTest(unittest.TestCase):
    def test_like_the_phone(self):
        import app
        self.assertEqual(app.fmt(45000, "VND"), "45.000 ₫")
        self.assertEqual(app.fmt(-1234.5, "SGD"), "−S$1,234.50")
        self.assertEqual(app.fmt(5, "USD"), "US$5.00")
        self.assertEqual(app.short(7_800_000, "VND"), "7.8tr")
        self.assertEqual(app.short(1_250_000, "VND"), "1.25tr")
        self.assertEqual(app.short(140_000, "VND"), "140k")
        self.assertEqual(app.short(12, "SGD"), "S$12")


class AppTest(unittest.TestCase):
    def test_selftest_on_made_up_data(self):
        import app
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "data").mkdir()
            (d / "data" / "KhangJournal-backup.json").write_text(json.dumps(pc_fixture.backup()), encoding="utf-8")
            code = app.main(["--db", str(d / "t.db"), "--data-dir", str(d / "data"), "--selftest", str(d / "report.txt")])
            report = (d / "report.txt").read_text(encoding="utf-8")
            self.assertEqual(code, 0, report)
            self.assertIn("132 entries", report)
            self.assertTrue((d / f"KhangJournal-money-{engine.today()}.csv").exists())
            # a second start imports nothing new: the backup didn't change
            code = app.main(["--db", str(d / "t.db"), "--data-dir", str(d / "data"), "--selftest", str(d / "report2.txt")])
            self.assertNotIn("new,", (d / "report2.txt").read_text(encoding="utf-8").splitlines()[0])


if __name__ == "__main__":
    unittest.main()
