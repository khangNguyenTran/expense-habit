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


class SyncTest(unittest.TestCase):
    """Changes made on the PC reach the phone through KhangJournal-from-PC.json, which the phone's Restore reads."""

    def setUp(self):
        import app
        self.app = app
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.phone = pc_fixture.backup()
        self.write_backup(self.phone)
        self.data = app.Data(self.dir / "t.db", self.dir)
        self.data.import_file(self.dir / "KhangJournal-backup.json", lambda n: None)

    def tearDown(self):
        self.data.con.close()
        self.tmp.cleanup()

    def write_backup(self, b):
        (self.dir / "KhangJournal-backup.json").write_text(json.dumps(b), encoding="utf-8")

    def test_phone_restore_applies_a_pc_delete(self):
        item = self.data.change("Deleted Lunch", {"entries": [{**self.data.record("entries", "f1"), "deleted": True}]})
        self.assertEqual(self.data.info["counts"]["entries"], 131)
        sent = self.data.pc_path()
        # The phone's own restore code: checkBackup + mergeRecords against what the phone has.
        js = ("const M=require('./docs/merge.js');const fs=require('fs');"
              "const pc=M.checkBackup(JSON.parse(fs.readFileSync(process.argv[1],'utf8')));"
              "const phone=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).stores;"
              "const w=M.mergeRecords(new Map(phone.entries.map(e=>[e.id,e])),pc.entries);"
              "console.log(JSON.stringify(w.map(e=>[e.id,e.deleted])))")
        out = subprocess.run(["node", "-e", js, str(sent), str(self.dir / "KhangJournal-backup.json")], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout
        self.assertEqual(json.loads(out), [["f1", True]])
        self.assertFalse(self.data.stale(item))

    def test_waiting_list_clears_once_the_phone_has_it(self):
        self.data.change("Deleted Lunch", {"entries": [{**self.data.record("entries", "f1"), "deleted": True}]})
        self.assertEqual(self.data.outbox(), [("entries", "f1")])
        # an older phone backup doesn't undo the delete, and the change keeps waiting
        self.data.import_file(self.dir / "KhangJournal-backup.json", lambda n: None)
        self.assertTrue(self.data.record("entries", "f1")["deleted"])
        self.assertEqual(len(self.data.outbox()), 1)
        # the phone restored the PC file, then backed up: it has the delete now
        self.phone["stores"]["entries"] = [self.data.record("entries", "f1") if e["id"] == "f1" else e
                                           for e in self.phone["stores"]["entries"]]
        self.write_backup(self.phone)
        self.data.import_file(self.dir / "KhangJournal-backup.json", lambda n: None)
        self.assertEqual(self.data.outbox(), [])
        self.assertFalse(self.data.pc_path().exists())

    def test_undo_refuses_after_a_newer_phone_edit(self):
        item = self.data.change("Deleted Lunch", {"entries": [{**self.data.record("entries", "f1"), "deleted": True}]})
        edited = {**self.data.record("entries", "f1"), "deleted": False, "amount": 99, "updated_at": "2099-01-01T00:00:00.000Z"}
        self.phone["stores"]["entries"] = [edited if e["id"] == "f1" else e for e in self.phone["stores"]["entries"]]
        self.write_backup(self.phone)
        self.data.import_file(self.dir / "KhangJournal-backup.json", lambda n: None)
        self.assertTrue(self.data.stale(item))
        with self.assertRaises(ValueError):
            self.data.undo(item["id"])
        self.assertEqual(self.data.record("entries", "f1")["amount"], 99)

    def test_merge_wallet_then_undo(self):
        changes = self.data.engine.merge_wallet("card", "cash")
        self.assertTrue(any(e["id"] == "tr1" and e["deleted"] for e in changes["entries"]))  # cash -> card transfer
        item = self.data.change("Merged Card into Wallet", changes)
        self.assertEqual([w["name"] for w in self.data.engine.wallets()], ["Wallet"])
        self.data.undo(item["id"])
        self.assertEqual([w["name"] for w in self.data.engine.wallets()], ["Wallet", "Card"])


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
