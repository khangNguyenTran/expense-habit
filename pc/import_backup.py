"""Import phone backups into tracker.db (SQLite) next to the project.

Same merge rule as docs/merge.js: match by id, the newer updated_at wins,
deleted entries stay as tombstones. Importing the same file twice changes nothing,
so it is safe to import every backup in the folder each time.

    python pc\\import_backup.py                 imports all backups in iCloudDrive\\KhangJournal\\Data
    python pc\\import_backup.py <backup.json>   imports just these files
"""
import json
import sqlite3
import sys
from pathlib import Path

APP = "khangjournal"
OLD_APPS = ("expense-habit",)  # backups made before the rename
SCHEMA = 1
DB_PATH = Path(__file__).resolve().parent.parent / "tracker.db"
BACKUP_DIR = Path.home() / "iCloudDrive" / "KhangJournal" / "Data"

FIELDS = ("id", "created_at", "updated_at", "deleted", "amount", "currency", "note", "date")


def connect(path=DB_PATH):
    con = sqlite3.connect(path)
    con.execute("""CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY, created_at TEXT, updated_at TEXT, deleted INTEGER,
        amount REAL, currency TEXT, note TEXT, date TEXT)""")
    return con


def load_backup(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict) or (data.get("app") != APP and data.get("app") not in OLD_APPS):
        raise ValueError("Not a KhangJournal backup")
    if data.get("schema", 0) > SCHEMA:
        raise ValueError("Backup is from a newer app version")
    return data["entries"]


def merge(con, entries):
    """Returns (added, updated, unchanged)."""
    added = updated = unchanged = 0
    with con:
        for e in entries:
            if not isinstance(e, dict) or not isinstance(e.get("id"), str):
                continue
            row = con.execute("SELECT updated_at FROM entries WHERE id=?", (e["id"],)).fetchone()
            if row and e["updated_at"] <= row[0]:
                unchanged += 1
                continue
            values = [e.get(f) for f in FIELDS]
            values[3] = 1 if e.get("deleted") else 0
            con.execute(f"INSERT OR REPLACE INTO entries VALUES ({','.join('?' * len(FIELDS))})", values)
            if row:
                updated += 1
            else:
                added += 1
    return added, updated, unchanged


def find_backups(folder=BACKUP_DIR):
    return sorted(p for p in Path(folder).glob("*.json"))


def main(argv):
    paths = [Path(a) for a in argv] or find_backups()
    if not paths:
        print(f"No backups found in {BACKUP_DIR}")
        return 1
    con = connect()
    for path in paths:
        try:
            added, updated, unchanged = merge(con, load_backup(path))
        except (ValueError, OSError, json.JSONDecodeError) as err:
            print(f"{path.name}: skipped ({err})")
            continue
        print(f"{path.name}: {added} added, {updated} updated, {unchanged} unchanged")
    live = con.execute("SELECT currency, COUNT(*), SUM(amount) FROM entries WHERE deleted=0 GROUP BY currency").fetchall()
    for cur, n, total in live:
        print(f"  {cur}: {n} entries, total {total:,.2f}")
    print(f"Database: {DB_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
