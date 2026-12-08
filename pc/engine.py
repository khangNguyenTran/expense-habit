"""The phone's maths on the PC: docs/*.js and pc/reports.js run inside QuickJS.

Records come from the SQLite database (import_backup.py), reports come back as plain dicts.
QuickJS doesn't know the local time zone, so `today` is always passed in from Python.
"""
import json
import sys
from datetime import date
from pathlib import Path

import quickjs

PHONE_JS = ["parse.js", "money.js", "habits.js", "mood.js", "defaults.js"]


def js_dir():
    """Where the JS lives: next to the exe's files when built, else docs/ and pc/ in the project."""
    if getattr(sys, "frozen", False):
        base = Path(sys._MEIPASS) / "js"
        return base, base
    here = Path(__file__).resolve().parent
    return here.parent / "docs", here


def today():
    return date.today().isoformat()


def read_stores(con, tables):
    """Every record of every table, deleted ones too (the JS skips them), as the phone stores them."""
    return {t: [json.loads(d) for (d,) in con.execute(f"SELECT data FROM {t}")] for t in tables}


class Engine:
    def __init__(self):
        self.ctx = quickjs.Context()
        self.ctx.eval("var window = globalThis;")
        phone, pc = js_dir()
        for name in PHONE_JS:
            self.ctx.eval((phone / name).read_text(encoding="utf-8"))
        self.ctx.eval((pc / "reports.js").read_text(encoding="utf-8"))
        self._call = self.ctx.get("kjCall")
        self.info = None

    def call(self, name, *args):
        return json.loads(self._call(name, json.dumps(args)))

    def load(self, stores):
        self.info = self.call("load", stores)
        return self.info

    def money(self, month, day=None):
        return self.call("money", month, day or today())

    def entries(self):
        return self.call("entries")

    def balances(self, day=None):
        return self.call("balances", day or today())

    def habits(self, year, day=None):
        return self.call("habits", day or today(), year)

    def mood(self, year, day=None):
        return self.call("mood", day or today(), year)

    def csv(self, day=None):
        return self.call("csv", day or today())

    def wallets(self):
        return self.call("wallets")

    def merge_wallet(self, from_id, to_id):
        """The records a wallet merge changes ({store: [records]}), not yet stamped or saved."""
        return self.call("mergeWallet", from_id, to_id)
