"""Import phone backups into tracker.db (SQLite) next to the project.

Same merge rule as docs/merge.js: match by id, the newer updated_at wins,
deleted records stay as tombstones. Importing the same file twice changes nothing,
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
SCHEMA = 4
DB_PATH = Path(__file__).resolve().parent.parent / "tracker.db"
BACKUP_DIR = Path.home() / "iCloudDrive" / "KhangJournal" / "Data"

# Columns kept per store; every record also goes into `data` as JSON, so nothing is lost.
TABLES = {
    "entries": ("created_at", "date", "amount", "currency", "rate", "note", "category_id", "kind", "repeat_id",
                "wallet_id", "to_wallet_id", "to_amount", "to_currency"),
    "categories": ("name", "emoji", "grp", "hidden"),
    "budgets": ("category_id", "month_from", "amount", "currency"),
    "repeats": ("note", "amount", "currency", "category_id", "kind", "day", "active"),
    "settings": (),
    "habits": ("name", "emoji", "type", "start", "archived"),
    "habitlogs": ("habit_id", "date", "status", "count"),
    "moods": ("date", "time", "level"),
    "wallets": ("name", "emoji", "currency", "opening", "archived"),
}
# Phone field name -> column name, where they differ.
RENAME = {"categoryId": "category_id", "repeatId": "repeat_id", "group": "grp", "from": "month_from", "habitId": "habit_id",
          "walletId": "wallet_id", "toWalletId": "to_wallet_id", "toAmount": "to_amount", "toCurrency": "to_currency"}


def connect(path=DB_PATH):
    con = sqlite3.connect(path)
    for table, cols in TABLES.items():
        con.execute(f"CREATE TABLE IF NOT EXISTS {table} (id TEXT PRIMARY KEY, updated_at TEXT, deleted INTEGER, data TEXT)")
        have = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
        for c in cols:
            if c not in have:
                con.execute(f"ALTER TABLE {table} ADD COLUMN {c}")
    return con


def load_backup(path):
    """Returns {store: [records]}. Schema 1 backups only had entries."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict) or (data.get("app") != APP and data.get("app") not in OLD_APPS):
        raise ValueError("Not a KhangJournal backup")
    schema = data.get("schema", 1)
    if schema > SCHEMA:
        raise ValueError("Backup is from a newer app version")
    if schema == 1:
        return {"entries": data["entries"]}
    return {k: v for k, v in data["stores"].items() if k in TABLES and isinstance(v, list)}


def merge(con, records, table="entries"):
    """Returns (added, updated, unchanged)."""
    cols = TABLES[table]
    added = updated = unchanged = 0
    with con:
        for r in records:
            if not isinstance(r, dict) or not isinstance(r.get("id"), str):
                continue
            row = con.execute(f"SELECT updated_at FROM {table} WHERE id=?", (r["id"],)).fetchone()
            if row and (r.get("updated_at") or "") <= (row[0] or ""):
                unchanged += 1
                continue
            flat = {RENAME.get(k, k): v for k, v in r.items()}
            if table == "entries":
                flat.setdefault("kind", "expense")  # M0 entries had no kind or category
                if flat["kind"] != "transfer":
                    flat.setdefault("category_id", "other")
            values = [r["id"], r.get("updated_at"), 1 if r.get("deleted") else 0, json.dumps(r, ensure_ascii=False)]
            values += [int(v) if isinstance(v, bool) else v for v in (flat.get(c) for c in cols)]
            names = ("id", "updated_at", "deleted", "data") + cols
            con.execute(f"INSERT OR REPLACE INTO {table} ({','.join(names)}) VALUES ({','.join('?' * len(names))})", values)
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
            stores = load_backup(path)
        except (ValueError, OSError, KeyError, json.JSONDecodeError) as err:
            print(f"{path.name}: skipped ({err})")
            continue
        parts = []
        for table, records in stores.items():
            a, u, n = merge(con, records, table)
            parts.append(f"{table} {a} added, {u} updated, {n} unchanged")
        print(f"{path.name}: " + "; ".join(parts))
    live = con.execute("SELECT kind, currency, COUNT(*), SUM(amount) FROM entries WHERE deleted=0 GROUP BY kind, currency").fetchall()
    for kind, cur, n, total in live:
        print(f"  {kind} {cur}: {n} entries, total {total:,.2f}")
    print(f"Database: {DB_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
