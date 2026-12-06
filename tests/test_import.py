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

    def test_accepts_pre_rename_backup(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "old.json"
            p.write_text(json.dumps({"app": "expense-habit", "schema": 1, "entries": []}), encoding="utf-8")
            self.assertEqual(ib.load_backup(p), [])

    def test_finds_only_json_in_folder(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "KhangJournal-backup-1.json").write_text("{}", encoding="utf-8")
            (Path(d) / "notes.txt").write_text("", encoding="utf-8")
            self.assertEqual([p.name for p in ib.find_backups(d)], ["KhangJournal-backup-1.json"])


if __name__ == "__main__":
    unittest.main()
