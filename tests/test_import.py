import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pc"))
import import_backup as ib  # noqa: E402


def entry(id, updated, amount=45000, deleted=False):
    return {"id": id, "created_at": "2026-12-06T01:00:00.000Z", "updated_at": updated,
            "deleted": deleted, "amount": amount, "currency": "VND", "note": "pho", "date": "2026-12-06"}


class MergeTest(unittest.TestCase):
    def setUp(self):
        self.con = ib.connect(":memory:")

    def test_reimport_is_noop(self):
        es = [entry("a", "2026-12-06T01:00:00.000Z"), entry("b", "2026-12-06T02:00:00.000Z")]
        self.assertEqual(ib.merge(self.con, es), (2, 0, 0))
        self.assertEqual(ib.merge(self.con, es), (0, 0, 2))
        self.assertEqual(self.con.execute("SELECT COUNT(*) FROM entries").fetchone()[0], 2)

    def test_newer_wins_older_ignored(self):
        ib.merge(self.con, [entry("a", "2026-12-06T02:00:00.000Z", amount=50000)])
        self.assertEqual(ib.merge(self.con, [entry("a", "2026-12-06T01:00:00.000Z", amount=1)]), (0, 0, 1))
        self.assertEqual(ib.merge(self.con, [entry("a", "2026-12-06T03:00:00.000Z", amount=60000)]), (0, 1, 0))
        self.assertEqual(self.con.execute("SELECT amount FROM entries").fetchone()[0], 60000)

    def test_delete_is_kept_by_older_backup(self):
        ib.merge(self.con, [entry("a", "2026-12-06T03:00:00.000Z", deleted=True)])
        ib.merge(self.con, [entry("a", "2026-12-06T01:00:00.000Z")])
        self.assertEqual(self.con.execute("SELECT deleted FROM entries").fetchone()[0], 1)

    def test_rejects_other_files(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.json"
            p.write_text(json.dumps({"app": "other", "entries": []}), encoding="utf-8")
            with self.assertRaises(ValueError):
                ib.load_backup(p)

    def test_schema2_backup_imports_every_store_once(self):
        stores = {
            "entries": [entry("a", "t1"), {"id": "b", "updated_at": "t1", "deleted": False, "amount": 25e6,
                                           "currency": "VND", "categoryId": "income", "kind": "income", "date": "2026-12-25"}],
            "categories": [{"id": "food", "updated_at": "t1", "name": "Food", "emoji": "🍜", "group": "need", "hidden": False}],
            "budgets": [{"id": "food@2026-12", "updated_at": "t1", "categoryId": "food", "from": "2026-12", "amount": 3e6, "currency": "VND"}],
        }
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "b.json"
            p.write_text(json.dumps({"app": "khangjournal", "schema": 2, "stores": stores}), encoding="utf-8")
            loaded = ib.load_backup(p)
        for table, records in loaded.items():
            self.assertEqual(ib.merge(self.con, records, table)[0], len(records))
            self.assertEqual(ib.merge(self.con, records, table), (0, 0, len(records)))
        self.assertEqual(self.con.execute("SELECT kind, category_id FROM entries WHERE id='b'").fetchone(), ("income", "income"))
        self.assertEqual(self.con.execute("SELECT grp FROM categories").fetchone()[0], "need")
        self.assertEqual(self.con.execute("SELECT month_from, amount FROM budgets").fetchone(), ("2026-12", 3e6))

    def test_schema3_habits_and_moods(self):
        logs = [{"id": "jogging@2026-12-06", "updated_at": "t1", "habitId": "jogging", "date": "2026-12-06", "status": "done", "count": 0}]
        moods = [{"id": "m1", "updated_at": "t1", "date": "2026-12-06", "time": "21:00", "level": 4, "tags": ["exercise"]}]
        self.assertEqual(ib.merge(self.con, logs, "habitlogs"), (1, 0, 0))
        self.assertEqual(ib.merge(self.con, moods, "moods"), (1, 0, 0))
        self.assertEqual(self.con.execute("SELECT habit_id, status FROM habitlogs").fetchone(), ("jogging", "done"))
        self.assertEqual(self.con.execute("SELECT level FROM moods").fetchone()[0], 4)

    def test_schema4_wallets_and_transfers(self):
        tr = {"id": "t1", "updated_at": "x", "kind": "transfer", "amount": 5e6, "currency": "VND", "walletId": "bank",
              "toWalletId": "sgd", "toAmount": 245, "toCurrency": "SGD", "date": "2026-12-06"}
        self.assertEqual(ib.merge(self.con, [tr]), (1, 0, 0))
        self.assertEqual(self.con.execute("SELECT kind, wallet_id, to_wallet_id, to_amount FROM entries").fetchone(), ("transfer", "bank", "sgd", 245))
        self.assertEqual(ib.merge(self.con, [{"id": "cash", "updated_at": "x", "name": "Cash", "currency": "VND", "opening": 0}], "wallets"), (1, 0, 0))

    def test_060_rate_table_on_entries_and_settings(self):
        e = dict(entry("u", "x", amount=5), currency="USD", fx={"SGD": 1, "VND": 19500, "USD": 0.74})
        self.assertEqual(ib.merge(self.con, [e]), (1, 0, 0))
        self.assertEqual(json.loads(self.con.execute("SELECT fx FROM entries").fetchone()[0])["USD"], 0.74)
        st = {"id": "settings", "updated_at": "x", "currency": "SGD", "fx": {"SGD": 1, "VND": 19500}}
        self.assertEqual(ib.merge(self.con, [st], "settings"), (1, 0, 0))

    def test_locked_backup_needs_a_password(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "locked.json"
            p.write_text(json.dumps({"app": "khangjournal", "encrypted": 1, "kdf": {"salt": "AA==", "iter": 1}, "iv": "AA==", "data": "AA=="}), encoding="utf-8")
            with self.assertRaises(ValueError):
                ib.load_backup(p)

    def test_m0_entries_get_defaults(self):
        ib.merge(self.con, [entry("a", "t1")])
        self.assertEqual(self.con.execute("SELECT kind, category_id FROM entries").fetchone(), ("expense", "other"))

    def test_accepts_pre_rename_backup(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "old.json"
            p.write_text(json.dumps({"app": "expense-habit", "schema": 1, "entries": []}), encoding="utf-8")
            self.assertEqual(ib.load_backup(p), {"entries": []})

    def test_finds_only_json_in_folder(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "KhangJournal-backup-1.json").write_text("{}", encoding="utf-8")
            (Path(d) / "notes.txt").write_text("", encoding="utf-8")
            self.assertEqual([p.name for p in ib.find_backups(d)], ["KhangJournal-backup-1.json"])


if __name__ == "__main__":
    unittest.main()
