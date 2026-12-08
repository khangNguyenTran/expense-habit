"""KhangJournal for Windows: reports from the phone's backups. It only reads; logging stays on the phone.

    KhangJournal.exe                          imports the newest backup from iCloud Drive and shows the reports
    KhangJournal.exe --db X --data-dir Y      another database and backup folder (the tests use made-up data this way)
    KhangJournal.exe --selftest OUT.txt ...   imports, draws every tab, exports CSV into OUT's folder, writes OUT.txt
                                              and exits (0 = everything worked)

The numbers come from the phone's own code (docs/*.js) through engine.py, so both always agree.
"""
import calendar
import csv
import json
import os
import sys
import tkinter as tk
import traceback
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from tkinter import filedialog, messagebox, simpledialog, ttk

sys.path.insert(0, str(Path(__file__).resolve().parent))
import engine  # noqa: E402
import import_backup as ib  # noqa: E402

APP_NAME = "KhangJournal"
VERSION = "0.2.0"
BACKUP_NAME = "KhangJournal-backup.json"
PC_FILE = "KhangJournal-from-PC.json"  # changes made on the PC, for the phone to restore
ICON = str(Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent)) / "khangjournal.ico")

# The phone's colours (docs/app.css), used inside charts only.
ACCENT, BAD, WARN, MUTED, TRACK = "#2e7d5c", "#d1342f", "#c77700", "#6e6e73", "#e5e5ea"
GREENS = ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"]
MOODS = ["#e5534b", "#f0883e", "#e3b341", "#8ccf7e", "#2ea043"]
MOOD_NAMES = ["Awful", "Bad", "Okay", "Good", "Great"]
OFF = "#f6f6f8"
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


# ---------- formatting, as the phone does it ----------
SYM = {"VND": "₫", "SGD": "S$", "USD": "US$"}


def fmt(v, c):
    if v is None:
        return "–"
    sign = "−" if v < 0 else ""
    a = abs(v)
    if c == "VND":
        return f"{sign}{round(a):,}".replace(",", ".") + " ₫"
    return f"{sign}{SYM.get(c, c)}{a:,.2f}"


def short(v, c):
    """7.8tr, 140k, S$12.5: for tight spots."""
    if v is None:
        return "–"
    if c != "VND":
        s = fmt(v, c)
        return s[:-3] if s.endswith(".00") else s
    sign, a = ("−" if v < 0 else ""), abs(v)
    if a >= 1e6:
        return sign + f"{a / 1e6:.{1 if a >= 1e7 else 2}f}".rstrip("0").rstrip(".") + "tr"
    if a >= 1e3:
        return f"{sign}{round(a / 1e3)}k"
    return f"{sign}{round(a)}"


def pct(v):
    return "–" if v is None else f"{round(v * 100)} %"


def month_label(m):
    y, mo = map(int, m.split("-"))
    return f"{calendar.month_name[mo]} {y}"


def add_months(m, n):
    y, mo = map(int, m.split("-"))
    k = y * 12 + mo - 1 + n
    return f"{k // 12}-{k % 12 + 1:02d}"


def short_path(p, n=58):
    """A long folder path cut from the left, so its end (the part that matters) shows."""
    p = str(p)
    return p if len(p) <= n else "…" + p[-(n - 1):]


def day_label(d):
    return datetime.strptime(d, "%Y-%m-%d").strftime("%a %d %b %Y")


# ---------- data: SQLite + the engine ----------
def now_iso():
    """A stamp like the phone's (new Date().toISOString()), so the newest change wins on both sides."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Data:
    def __init__(self, db_path, data_dir=None):
        self.db_path = Path(db_path)
        self.con = ib.connect(self.db_path)
        with self.con:
            self.con.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)")
            # Records changed on the PC that the phone doesn't have yet (they go into PC_FILE).
            self.con.execute("CREATE TABLE IF NOT EXISTS outbox (store TEXT, id TEXT, PRIMARY KEY (store, id))")
        self.data_dir = Path(data_dir or self.get("data_dir") or ib.BACKUP_DIR)
        self.engine = engine.Engine()
        self.info = None

    def get(self, key, default=None):
        row = self.con.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
        return json.loads(row[0]) if row else default

    def put(self, key, value):
        with self.con:
            self.con.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (key, json.dumps(value)))

    def reload(self):
        self.info = self.engine.load(engine.read_stores(self.con, ib.TABLES))
        return self.info

    def import_file(self, path, ask_password):
        """Merges one backup file in. Returns a one-line summary; raises ValueError with a readable reason."""
        path = Path(path)
        raw = json.loads(path.read_text(encoding="utf-8"))
        password = None
        if isinstance(raw, dict) and raw.get("encrypted") == 1:
            password = ask_password(path.name)
            if not password:
                raise ValueError("it has a password, and none was typed")
        stores = ib.load_backup(path, password)
        waiting = {k: (self.record(*k) or {}).get("updated_at", "") for k in self.outbox()}
        added = updated = 0
        for table, records in stores.items():
            a, u, _ = ib.merge(self.con, records, table)
            added, updated = added + a, updated + u
        # A phone backup that has a PC change (or something newer) means the phone got it: stop sending it.
        if raw.get("device_id") != "pc":
            have = {(t, r.get("id")): r.get("updated_at") or "" for t, rs in stores.items() for r in rs if isinstance(r, dict)}
            with self.con:
                for k, stamp in waiting.items():
                    if k in have and have[k] >= stamp:
                        self.con.execute("DELETE FROM outbox WHERE store=? AND id=?", k)
            self.write_pc_file()
        self.put("last_import", {"file": path.name, "at": datetime.now().isoformat(timespec="minutes")})
        if path.resolve() == self.backup_path().resolve():
            self.put("imported_mtime", path.stat().st_mtime)
        self.reload()
        return f"{path.name}: {added} new, {updated} changed"

    def backup_path(self):
        return self.data_dir / BACKUP_NAME

    def pc_path(self):
        return self.data_dir / PC_FILE

    def record(self, store, rid):
        row = self.con.execute(f"SELECT data FROM {store} WHERE id=?", (rid,)).fetchone()
        return json.loads(row[0]) if row else None

    def outbox(self):
        return [tuple(r) for r in self.con.execute("SELECT store, id FROM outbox")]

    def _save(self, store, rec, stamp):
        ib.merge(self.con, [{**rec, "updated_at": stamp}], store)
        with self.con:
            self.con.execute("INSERT OR IGNORE INTO outbox (store, id) VALUES (?, ?)", (store, rec["id"]))

    def change(self, msg, changes):
        """Saves PC edits ({store: [records]}) with a fresh stamp, keeps how to undo them (Recent changes),
        and rewrites the file the phone restores. Returns the Recent-changes item."""
        stamp = now_iso()
        undo = []
        for store, recs in changes.items():
            for r in recs:
                before = self.record(store, r["id"])
                self._save(store, r, stamp)
                if before:
                    undo.append({"store": store, "before": before, "stamp": stamp})
        item = {"id": uuid.uuid4().hex, "msg": msg, "at": datetime.now().isoformat(timespec="minutes"),
                "changes": undo, "done": False}
        self.put("undo_log", ([item] + self.get("undo_log", []))[:30])
        self.write_pc_file()
        self.reload()
        return item

    def stale(self, item):
        """True when one of the item's records was changed again since (by the PC or by an import)."""
        return any((self.record(c["store"], c["before"]["id"]) or {}).get("updated_at") != c["stamp"] for c in item["changes"])

    def undo(self, uid):
        log = self.get("undo_log", [])
        item = next((x for x in log if x["id"] == uid), None)
        if not item or item["done"]:
            return None
        if self.stale(item):
            raise ValueError("it was changed since, so it can't be undone")
        stamp = now_iso()
        for c in item["changes"]:
            self._save(c["store"], c["before"], stamp)
        item["done"] = True
        self.put("undo_log", log)
        self.write_pc_file()
        self.reload()
        return item["msg"]

    def write_pc_file(self):
        """KhangJournal-from-PC.json: every record changed here that the phone doesn't have yet, as a backup the
        phone's Restore… reads (the newest change wins there too). Removed when nothing is waiting."""
        p = self.pc_path()
        stores = {}
        for store, rid in self.outbox():
            r = self.record(store, rid)
            if r:
                stores.setdefault(store, []).append(r)
        if not stores:
            if p.exists():
                p.unlink()
            return 0
        data = {"app": ib.APP, "schema": ib.SCHEMA, "device_id": "pc", "exported_at": now_iso(), "stores": stores}
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        tmp.replace(p)
        return sum(len(v) for v in stores.values())

    def auto_import(self, ask_password):
        """Imports the iCloud backup when it changed since the last import. Returns a message, or None."""
        p = self.backup_path()
        if not p.exists() or self.get("imported_mtime") == p.stat().st_mtime:
            return None
        return self.import_file(p, ask_password)

    def export_csv(self, folder):
        rows = self.engine.csv(engine.today())
        out = []
        for name in ("money", "days"):
            f = Path(folder) / f"KhangJournal-{name}-{engine.today()}.csv"
            with open(f, "w", newline="", encoding="utf-8-sig") as fh:  # utf-8-sig: Excel reads the accents
                csv.writer(fh).writerows(rows[name])
            out.append(f)
        return out


# ---------- small widgets ----------
def make_tree(parent, cols, widths, height=8, anchors=None, select="browse"):
    """A Treeview with a scrollbar. cols: (id, heading) pairs."""
    frame = ttk.Frame(parent)
    tree = ttk.Treeview(frame, columns=[c for c, _ in cols], show="headings", height=height, selectmode=select)
    for (cid, head), w in zip(cols, widths):
        anchor = (anchors or {}).get(cid, "w")
        tree.heading(cid, text=head, anchor=anchor)
        tree.column(cid, width=w, minwidth=40, anchor=anchor, stretch=cid == cols[0][0] or w >= 160)
    sb = ttk.Scrollbar(frame, orient="vertical", command=tree.yview)
    tree.configure(yscrollcommand=sb.set)
    tree.grid(row=0, column=0, sticky="nsew")
    sb.grid(row=0, column=1, sticky="ns")
    frame.rowconfigure(0, weight=1)
    frame.columnconfigure(0, weight=1)
    tree.tag_configure("over", foreground=BAD)
    tree.tag_configure("in", foreground=ACCENT)
    tree.tag_configure("muted", foreground=MUTED)
    return frame, tree


def right_click(tree, items):
    """A right-click menu on a Treeview. items(selection) -> [(label, command) or None for a line]; the row under
    the mouse joins the selection first, as in Explorer."""
    def show(ev):
        row = tree.identify_row(ev.y)
        if not row:
            return
        if row not in tree.selection():
            tree.selection_set(row)
        tree.focus(row)
        menu = tk.Menu(tree, tearoff=0)
        for it in items(tree.selection()):
            if it is None:
                menu.add_separator()
            else:
                label, cmd = it[0], it[1]
                menu.add_command(label=label, command=cmd, state="normal" if cmd else "disabled")
        menu.tk_popup(ev.x_root, ev.y_root)
    tree.bind("<Button-3>", show)


def copy_rows(widget, tree, rows):
    widget.clipboard_clear()
    widget.clipboard_append("\n".join("\t".join(str(v) for v in tree.item(r, "values")) for r in rows))


class SearchBox(ttk.Frame):
    """An entry with a small clear ✕ inside its right end, on the entry's own background."""

    def __init__(self, parent, on_change, width=30):
        super().__init__(parent)
        self.var = tk.StringVar()
        ttk.Style(self).configure("Search.TEntry", padding=(2, 1, 22, 1))
        self.entry = ttk.Entry(self, textvariable=self.var, width=width, style="Search.TEntry")
        self.entry.pack(fill="x")
        self.x = tk.Label(self.entry, text="✕", bg="SystemWindow", fg="#767676", cursor="hand2",
                          font=("Segoe UI", 8), padx=3, pady=0, bd=0)
        self.x.bind("<Button-1>", lambda e: (self.var.set(""), self.entry.focus_set()))
        self.x.bind("<Enter>", lambda e: self.x.config(fg="#000000"))
        self.x.bind("<Leave>", lambda e: self.x.config(fg="#767676"))
        self.var.trace_add("write", lambda *_: (self.show_x(), on_change()))

    def show_x(self):
        if self.var.get():
            self.x.place(relx=1, rely=0.5, x=-3, anchor="e")
        else:
            self.x.place_forget()

    def get(self):
        return self.var.get().strip()


def nav_row(parent, label_var, on_step, on_today=None, today_text="This month"):
    """‹  December 2026  ›  [This month]"""
    row = ttk.Frame(parent)
    ttk.Button(row, text="‹", width=3, command=lambda: on_step(-1)).pack(side="left")
    ttk.Label(row, textvariable=label_var, font=("Segoe UI", 13, "bold"), width=16, anchor="center").pack(side="left", padx=6)
    ttk.Button(row, text="›", width=3, command=lambda: on_step(1)).pack(side="left")
    if on_today:
        ttk.Button(row, text=today_text, command=on_today).pack(side="left", padx=(12, 0))
    return row


# ---------- Settings ----------
class SettingsMixin:
    def build_settings(self, f):
        f.columnconfigure(0, weight=1)
        f.columnconfigure(1, weight=1)
        ph = ttk.LabelFrame(f, text="Phone backups", padding=10)
        ph.grid(row=0, column=0, sticky="nsew", padx=(0, 8))
        ph.columnconfigure(1, weight=1)
        ttk.Label(ph, text="Folder:").grid(row=0, column=0, sticky="w")
        self.set_dir = tk.StringVar()
        ttk.Label(ph, textvariable=self.set_dir).grid(row=0, column=1, sticky="w", padx=6)
        ttk.Button(ph, text="Change…", command=self.change_dir).grid(row=0, column=2)
        self.set_auto = tk.BooleanVar()
        ttk.Checkbutton(ph, text="Import the phone's backup when this app opens", variable=self.set_auto,
                        command=lambda: self.data.put("auto_import", self.set_auto.get())).grid(row=1, column=0, columnspan=3, sticky="w", pady=(8, 0))
        self.set_last = tk.StringVar()
        ttk.Label(ph, textvariable=self.set_last, foreground=MUTED).grid(row=2, column=0, columnspan=2, sticky="w", pady=(6, 0))
        ttk.Button(ph, text="Import now", command=self.import_now).grid(row=2, column=2, pady=(6, 0))

        out = ttk.LabelFrame(f, text="Changes for the phone", padding=10)
        out.grid(row=1, column=0, sticky="nsew", padx=(0, 8), pady=(10, 0))
        self.set_out = tk.StringVar()
        ttk.Label(out, textvariable=self.set_out, justify="left", wraplength=470).pack(anchor="w")
        ttk.Button(out, text="Open folder", command=lambda: os.startfile(self.data.data_dir) if self.data.data_dir.exists() else None).pack(anchor="e", pady=(8, 0))

        wl = ttk.LabelFrame(f, text="Wallets", padding=10)
        wl.grid(row=0, column=1, rowspan=2, sticky="nsew")
        fr, self.wal_tree = make_tree(wl, [("name", "Wallet"), ("bal", "Balance"), ("n", "Entries")], [170, 120, 70], height=6,
                                      anchors={"bal": "e", "n": "e"})
        fr.pack(fill="both", expand=True)
        self.wal_tree.bind("<<TreeviewSelect>>", lambda e: self.wal_state())
        self.wal_merge = ttk.Button(wl, text="Merge into…", command=self.merge_dialog, state="disabled")
        self.wal_merge.pack(anchor="e", pady=(6, 0))
        ttk.Label(wl, foreground=MUTED, wraplength=380, justify="left",
                  text="Merge moves a wallet's entries and starting balance into another wallet, then removes it. "
                       "Like every change here, it goes to the phone through the file on the left.").pack(anchor="w", pady=(6, 0))
        right_click(self.wal_tree, lambda sel: [("Merge into…", self.merge_dialog if len(self.wallets) > 1 else None)])

        cs = ttk.LabelFrame(f, text="CSV export", padding=10)
        cs.grid(row=2, column=0, sticky="nsew", padx=(0, 8), pady=(10, 0))
        cs.columnconfigure(1, weight=1)
        ttk.Label(cs, text="Folder:").grid(row=0, column=0, sticky="w")
        self.set_csv = tk.StringVar()
        ttk.Label(cs, textvariable=self.set_csv).grid(row=0, column=1, sticky="w", padx=6)
        ttk.Button(cs, text="Change…", command=self.change_csv).grid(row=0, column=2)

        ab = ttk.LabelFrame(f, text="About", padding=10)
        ab.grid(row=2, column=1, sticky="nsew", pady=(10, 0))
        self.set_about = tk.StringVar()
        ttk.Label(ab, textvariable=self.set_about, justify="left").pack(anchor="w")

    def show_settings(self):
        d = self.data
        self.set_dir.set(short_path(d.data_dir))
        self.set_auto.set(bool(d.get("auto_import", True)))
        last = d.get("last_import")
        self.set_last.set(f"Last import: {last['at'].replace('T', ' ')} ({last['file']})" if last else "Nothing imported yet")
        n = len(d.outbox())
        self.set_out.set(
            f"{n} change{'' if n == 1 else 's'} made here {'is' if n == 1 else 'are'} waiting in {PC_FILE}, in the folder above.\n"
            f"On the phone: Settings → Restore… → {PC_FILE}. The newest change wins, so nothing newer on the phone is lost.\n"
            "The waiting list clears by itself once a phone backup has them." if n else
            "Nothing waiting: the phone has every change made here.\n"
            f"When you delete, undo or merge something here, it's saved in {PC_FILE} for the phone to restore.")
        self.csv_dir = d.get("csv_dir") or str(Path.home() / "Documents")
        self.set_csv.set(short_path(self.csv_dir))
        info = d.info or {}
        c = info.get("counts", {})
        self.set_about.set(f"{APP_NAME} for Windows {VERSION}\nDatabase: {short_path(d.db_path, 52)}\n"
                           f"{c.get('entries', 0)} entries · {c.get('habits', 0)} habits · {c.get('moods', 0)} check-ins\n"
                           f"Main currency: {info.get('currency', '–')} (set on the phone)")
        self.wallets = d.engine.wallets() if d.info else []
        t = self.wal_tree
        t.delete(*t.get_children())
        for w in self.wallets:
            t.insert("", "end", iid=w["id"], tags=("over",) if w["balance"] < 0 else (),
                     values=(w["name"] + ("  (default)" if w["isDefault"] else ""), fmt(w["balance"], self.cur), w["entries"]))
        self.wal_state()

    def wal_state(self):
        ok = bool(self.wal_tree.selection()) and len(self.wallets) > 1
        self.wal_merge.configure(state="normal" if ok else "disabled")

    def change_dir(self):
        d = filedialog.askdirectory(parent=self.root, title="Folder with the phone's backup", initialdir=self.data.data_dir)
        if d:
            self.data.data_dir = Path(d)
            self.data.put("data_dir", d)
            self.data.write_pc_file()
            self.show_settings()

    def change_csv(self):
        d = filedialog.askdirectory(parent=self.root, title="Save CSV files in…", initialdir=self.csv_dir)
        if d:
            self.data.put("csv_dir", d)
            self.show_settings()

    def import_now(self):
        p = self.data.backup_path()
        if not p.exists():
            messagebox.showinfo(APP_NAME, f"There's no {BACKUP_NAME} in {self.data.data_dir} yet.", parent=self.root)
            return
        try:
            self.refresh(self.data.import_file(p, self.ask_password))
        except (ValueError, OSError, KeyError, json.JSONDecodeError) as err:
            messagebox.showerror(APP_NAME, f"Couldn't import {p.name}: {err}", parent=self.root)

    def merge_dialog(self):
        sel = self.wal_tree.selection()
        if not sel or len(self.wallets) < 2:
            return
        src = next(w for w in self.wallets if w["id"] == sel[0])
        others = [w for w in self.wallets if w["id"] != src["id"]]
        dlg = tk.Toplevel(self.root)
        dlg.title("Merge wallet")
        dlg.transient(self.root)
        dlg.resizable(False, False)
        body = ttk.Frame(dlg, padding=14)
        body.pack(fill="both", expand=True)
        ttk.Label(body, text=f"Merge {src['name']} ({fmt(src['balance'], self.cur)}, {src['entries']} entries) into:").grid(row=0, column=0, columnspan=3, sticky="w")
        pick = ttk.Combobox(body, state="readonly", width=30, values=[w["name"] for w in others])
        default = next((i for i, w in enumerate(others) if w["isDefault"]), 0)
        pick.current(default)
        pick.grid(row=1, column=0, columnspan=3, sticky="w", pady=(8, 0))
        ttk.Label(body, foreground=MUTED, wraplength=380, justify="left",
                  text=f"Its entries and starting balance move over, transfers between the two are removed, then "
                       f"{src['name']} is deleted. Undo in Recent changes (Entries tab).").grid(row=2, column=0, columnspan=3, sticky="w", pady=(8, 0))

        def go():
            to = others[pick.current()]
            try:
                changes = self.data.engine.merge_wallet(src["id"], to["id"])
            except Exception as err:  # the JS says why
                messagebox.showerror(APP_NAME, str(err), parent=dlg)
                return
            dlg.destroy()
            self.after_change(self.data.change(f"Merged wallet {src['name']} into {to['name']}", changes))
        row = ttk.Frame(body)
        row.grid(row=3, column=0, columnspan=3, sticky="e", pady=(14, 0))
        ttk.Button(row, text="Merge", command=go).pack(side="left", padx=(0, 6))
        ttk.Button(row, text="Cancel", command=dlg.destroy).pack(side="left")
        dlg.bind("<Escape>", lambda e: dlg.destroy())
        dlg.grab_set()
        self.merge_dlg = dlg  # for the self-test
        self.merge_go = go
        self.merge_pick = pick


# ---------- the window ----------
class App(SettingsMixin):
    def __init__(self, root, data):
        self.root, self.data = root, data
        root.title(f"{APP_NAME} {VERSION}")
        if os.path.isfile(ICON):
            root.iconbitmap(default=ICON)
        root.geometry("1180x800")
        root.minsize(980, 680)
        self.month = date.today().strftime("%Y-%m")
        self.year_h = self.year_m = date.today().year
        self.habit_sel = None  # None = all habits

        ttk.Style(root).configure("TNotebook.Tab", font=("Segoe UI", 11), padding=(14, 5))
        outer = ttk.Frame(root, padding=10)
        outer.pack(fill="both", expand=True)
        self.nb = ttk.Notebook(outer)
        self.nb.pack(fill="both", expand=True)
        self.tabs = {}
        for name in ("Money", "Entries", "Habits", "Mood", "Settings"):
            f = ttk.Frame(self.nb, padding=10)
            self.nb.add(f, text=name)
            self.tabs[name] = f
        self.build_money(self.tabs["Money"])
        self.build_entries(self.tabs["Entries"])
        self.build_habits(self.tabs["Habits"])
        self.build_mood(self.tabs["Mood"])
        self.build_settings(self.tabs["Settings"])

        # Bottom row: what's loaded on the left; the buttons bottom-right with Close right-most.
        bottom = ttk.Frame(outer)
        bottom.pack(fill="x", pady=(10, 0))
        self.status = tk.StringVar()
        # Undo shows for a while after a change (Ctrl+Z works any time; Recent changes keeps the rest).
        self.undo_btn = ttk.Button(bottom, text="Undo", command=self.undo_last)
        # The buttons first, so a long status line never pushes them off.
        ttk.Button(bottom, text="Close", command=root.destroy).pack(side="right")
        ttk.Button(bottom, text="Export CSV…", command=self.export_csv).pack(side="right", padx=(0, 6))
        ttk.Button(bottom, text="Import backup…", command=self.import_dialog).pack(side="right", padx=(0, 6))
        self.status_lab = ttk.Label(bottom, textvariable=self.status, foreground=MUTED)
        self.status_lab.pack(side="left", fill="x", expand=True)
        root.bind_all("<Control-z>", lambda e: None if isinstance(e.widget, (tk.Entry, ttk.Entry)) else self.undo_last())

    # ----- loading -----
    def ask_password(self, name):
        return simpledialog.askstring(APP_NAME, f"{name} has a password.\nType the backup password set on the phone:",
                                      show="•", parent=self.root)

    def start(self):
        msg = None
        try:
            self.data.reload()
            if self.data.get("auto_import", True):
                msg = self.data.auto_import(self.ask_password)
        except (ValueError, OSError, KeyError, json.JSONDecodeError) as err:
            messagebox.showwarning(APP_NAME, f"Couldn't import {BACKUP_NAME}: {err}", parent=self.root)
        self.refresh(msg)

    def import_dialog(self):
        f = filedialog.askopenfilename(parent=self.root, title="Import a KhangJournal backup",
                                       initialdir=self.data.data_dir if self.data.data_dir.exists() else None,
                                       filetypes=[("KhangJournal backup", "*.json"), ("All files", "*.*")])
        if not f:
            return
        try:
            self.refresh(self.data.import_file(f, self.ask_password))
        except (ValueError, OSError, KeyError, json.JSONDecodeError) as err:
            messagebox.showerror(APP_NAME, f"Couldn't import {Path(f).name}: {err}", parent=self.root)

    def export_csv(self, folder=None):
        folder = folder or filedialog.askdirectory(parent=self.root, title="Save the CSV files in…",
                                                   initialdir=self.data.get("csv_dir") or str(Path.home() / "Documents"))
        if not folder:
            return []
        self.data.put("csv_dir", folder)
        files = self.data.export_csv(folder)
        self.status.set(f"Saved {files[0].name} and {files[1].name} in {folder}")
        return files

    def refresh(self, msg=None):
        info = self.data.info or {}
        self.cur = info.get("currency", "VND")
        last = self.data.get("last_import")
        n = info.get("counts", {})
        base = (f"{n.get('entries', 0)} entries · {n.get('habits', 0)} habits · {n.get('moods', 0)} check-ins · "
                f"main currency {self.cur}" + (f" · last import {last['at'].replace('T', ' ')} ({last['file']})" if last else
                                                 f" · no backup imported yet: back up on the phone to iCloud Drive → KhangJournal → Data"))
        self.status.set((msg + "   ·   " if msg else "") + base)
        self.show_money()
        self.show_entries()
        self.show_habits()
        self.show_mood()
        self.show_recent()
        self.show_settings()

    # ----- changes made on the PC -----
    def after_change(self, item):
        """Redraw, say what happened, and offer Undo for a while."""
        n = len(self.data.outbox())
        self.refresh(f"{item['msg']} · the phone gets it from {PC_FILE}" if n else item["msg"])
        self.undo_btn.pack(side="left", padx=(0, 8), before=self.status_lab)
        if getattr(self, "_undo_timer", None):
            self.root.after_cancel(self._undo_timer)
        self._undo_timer = self.root.after(12000, self.undo_btn.pack_forget)

    def do_undo(self, uid):
        try:
            msg = self.data.undo(uid)
        except ValueError as err:
            messagebox.showinfo(APP_NAME, f"Can't undo: {err}", parent=self.root)
            self.show_recent()
            return
        self.undo_btn.pack_forget()
        if msg:
            self.refresh(f"Undone: {msg}")

    def undo_last(self):
        item = next((x for x in self.data.get("undo_log", []) if not x["done"]), None)
        if item:
            self.do_undo(item["id"])

    def delete_entries(self, ids):
        recs = [r for r in (self.data.record("entries", i) for i in ids) if r and not r.get("deleted")]
        if not recs:
            return
        if len(recs) == 1:
            r = recs[0]
            msg = f"Deleted {r.get('note') or r.get('kind', 'entry')} {fmt(r['amount'], r['currency'])} ({r['date']})"
        else:
            msg = f"Deleted {len(recs)} entries"
        self.after_change(self.data.change(msg, {"entries": [{**r, "deleted": True} for r in recs]}))

    # ---------- Money ----------
    def build_money(self, f):
        self.money_label = tk.StringVar()
        top = ttk.Frame(f)
        top.pack(fill="x")
        nav_row(top, self.money_label, self.step_month, self.this_month).pack(side="left")
        body = ttk.Frame(f)
        body.pack(fill="both", expand=True, pady=(8, 0))
        body.columnconfigure(0, weight=0, minsize=330)
        body.columnconfigure(1, weight=1)
        body.rowconfigure(1, weight=1)

        left = ttk.Frame(body)
        left.grid(row=0, column=0, rowspan=2, sticky="nsew", padx=(0, 10))
        box = ttk.LabelFrame(left, text="Summary", padding=8)
        box.pack(fill="x")
        self.sum_rows = {}
        for i, key in enumerate(["Spent", "Income", "Saved", "Budget", "Left to spend", "Safe per day", "Pace"]):
            ttk.Label(box, text=key).grid(row=i, column=0, sticky="w", pady=1)
            v = tk.StringVar()
            lab = ttk.Label(box, textvariable=v, font=("Segoe UI", 10, "bold" if key in ("Spent", "Left to spend") else "normal"))
            lab.grid(row=i, column=1, sticky="e", pady=1)
            self.sum_rows[key] = (v, lab)
        box.columnconfigure(1, weight=1)
        self.groups = tk.Canvas(left, height=92, highlightthickness=0, bg=self.root.cget("bg"))
        self.groups.pack(fill="x", pady=(8, 0))
        sp = ttk.LabelFrame(left, text="Paid in", padding=8)
        sp.pack(fill="x", pady=(8, 0))
        self.split_var = tk.StringVar()
        ttk.Label(sp, textvariable=self.split_var, justify="left").pack(anchor="w")
        bl = ttk.LabelFrame(left, text="Wallets, goals and who owes whom", padding=6)
        bl.pack(fill="both", expand=True, pady=(8, 0))
        fr, self.bal_tree = make_tree(bl, [("what", "What"), ("amount", "Amount")], [190, 110], height=8, anchors={"amount": "e"})
        fr.pack(fill="both", expand=True)

        bud = ttk.LabelFrame(body, text="Budget vs actual", padding=6)
        bud.grid(row=0, column=1, sticky="nsew")
        fr, self.bud_tree = make_tree(bud, [("cat", "Category"), ("budget", "Budget"), ("carry", "Rolled over"),
                                            ("avail", "Available"), ("spent", "Spent"), ("left", "Left"), ("pct", "Used")],
                                      [150, 95, 95, 95, 95, 95, 60], height=8,
                                      anchors={k: "e" for k in ("budget", "carry", "avail", "spent", "left", "pct")})
        fr.pack(fill="both", expand=True)

        low = ttk.Frame(body)
        low.grid(row=1, column=1, sticky="nsew", pady=(8, 0))
        low.columnconfigure(0, weight=3)
        low.columnconfigure(1, weight=2)
        low.rowconfigure(0, weight=1)
        tr = ttk.LabelFrame(low, text="Last 12 months", padding=6)
        tr.grid(row=0, column=0, sticky="nsew", padx=(0, 8))
        self.trend = tk.Canvas(tr, height=230, highlightthickness=0, bg="white")
        self.trend.pack(fill="both", expand=True)
        self.trend.bind("<Configure>", lambda e: self.draw_trend())
        tn = ttk.LabelFrame(low, text="Top notes this month", padding=6)
        tn.grid(row=0, column=1, sticky="nsew")
        fr, self.top_tree = make_tree(tn, [("note", "Note"), ("n", "Times"), ("total", "Total")], [150, 50, 90], height=8,
                                      anchors={"n": "e", "total": "e"})
        fr.pack(fill="both", expand=True)
        right_click(self.bud_tree, lambda sel: [("Show these entries", lambda: self.goto_entries(
            self.month, self.bud_tree.item(sel[0], "values")[0]))])
        right_click(self.top_tree, lambda sel: [("Show these entries", lambda: self.goto_entries(
            self.month, self.top_tree.item(sel[0], "values")[0])), ("Copy", lambda: copy_rows(self.root, self.top_tree, sel))])

    def step_month(self, d):
        self.month = add_months(self.month, d)
        self.show_money()

    def this_month(self):
        self.month = date.today().strftime("%Y-%m")
        self.show_money()

    def show_money(self):
        if not self.data.info:
            return
        m = self.data.engine.money(self.month, engine.today())
        self.m = m
        c = self.cur
        self.money_label.set(month_label(self.month))
        s = self.sum_rows
        s["Spent"][0].set(fmt(m["spent"], c))
        s["Income"][0].set(fmt(m["income"], c))
        s["Saved"][0].set(fmt(m["saved"], c) + (f"  ({pct(m['savingsRate'])} of income)" if m["savingsRate"] is not None else ""))
        s["Saved"][1].configure(foreground=BAD if m["saved"] < 0 else "")
        s["Budget"][0].set(fmt(m["budget"], c) if m["budget"] is not None else "not set")
        s["Left to spend"][0].set(fmt(m["left"], c) if m["left"] is not None else "–")
        s["Left to spend"][1].configure(foreground=BAD if (m["left"] or 0) < 0 else ACCENT if m["left"] is not None else "")
        s["Safe per day"][0].set(f"{fmt(m['safePerDay'], c)} · {m['daysLeft']} days left" if m["safePerDay"] is not None else "–")
        s["Pace"][0].set(f"{m['pace']['label']} ({pct(m['pace']['ratio'])} of the pace)" if m["pace"] else "–")
        self.draw_groups()
        self.split_var.set("\n".join(
            f"{cur}:  spent {fmt(x['spent'], cur)}" + (f" · income {fmt(x['income'], cur)}" if x["income"] else "") + f"  ({x['count']} {'entry' if x['count'] == 1 else 'entries'})"
            for cur, x in sorted(m["split"].items())) or "Nothing this month")
        t = self.bud_tree
        t.delete(*t.get_children())
        for r in m["rows"]:
            if not r["budgeted"] and not r["spent"]:
                continue
            left = r["available"] - r["spent"] if r["budgeted"] else None
            t.insert("", "end", tags=("over",) if r["over"] else (), values=(
                r["name"], fmt(r["base"], c) if r["budgeted"] else "–", fmt(r["carry"], c) if r["carry"] else "",
                fmt(r["available"], c) if r["budgeted"] else "–", fmt(r["spent"], c), fmt(left, c) if left is not None else "",
                ("over" if r["pct"] is None else pct(r["pct"])) if r["budgeted"] else ""))
        t = self.top_tree
        t.delete(*t.get_children())
        for n in m["top"]:
            t.insert("", "end", values=(n["note"], n["count"], fmt(n["total"], c)))
        b = self.data.engine.balances(engine.today())
        t = self.bal_tree
        t.delete(*t.get_children())
        for w in b["wallets"]:
            t.insert("", "end", tags=("over",) if w["balance"] < 0 else (), values=(f"Wallet: {w['name']}", fmt(w["balance"], c)))
        for g in b["goals"]:
            plan = "reached" if g["done"] else f"{pct(g['pct'])}" + (f", {short(g['perMonth'], c)}/month" if g["perMonth"] else "")
            t.insert("", "end", values=(f"Goal: {g['name']} ({plan})", f"{short(g['saved'], c)} of {short(g['target'], c)}"))
        for d in b["debts"]:
            who = f"{d['person']} owes you" if d["dir"] == "they" else f"You owe {d['person']}"
            t.insert("", "end", tags=("in",) if d["dir"] == "they" else ("over",), values=(who, fmt(d["amount"], c)))
        self.draw_trend()

    def draw_groups(self):
        """Needs / Wants / Saved against the 50/30/20 targets, like the phone's bars."""
        cv, m = self.groups, getattr(self, "m", None)
        cv.delete("all")
        if not m:
            return
        w = max(cv.winfo_width(), 320)
        g = m["groups"]
        rows = [("Needs", g["need"]), ("Wants", g["want"])] + ([("Saved", g["save"])] if g["ofIncome"] else [])
        for i, (name, x) in enumerate(rows):
            y = 8 + i * 26
            cv.create_text(0, y + 6, text=name, anchor="w", font=("Segoe UI", 9))
            x0, x1 = 60, w - 110
            cv.create_rectangle(x0, y, x1, y + 12, fill=TRACK, outline="")
            over = x["pct"] > x["target"] if name != "Saved" else x["pct"] < x["target"]
            fill = x0 + (x1 - x0) * min(100, x["pct"]) / 100
            cv.create_rectangle(x0, y, fill, y + 12, fill=BAD if over else ACCENT, outline="")
            tx = x0 + (x1 - x0) * x["target"] / 100
            cv.create_line(tx, y - 3, tx, y + 15, fill="#555")
            cv.create_text(w, y + 6, text=f"{round(x['pct'])} % / {x['target']} %", anchor="e", font=("Segoe UI", 9))
        cv.create_text(0, 8 + len(rows) * 26 + 4, anchor="w", fill=MUTED, font=("Segoe UI", 8),
                       text="Share of income" if g["ofIncome"] else "Share of spending (no income this month)")
        cv.configure(height=8 + len(rows) * 26 + 16)

    def draw_trend(self):
        cv, m = self.trend, getattr(self, "m", None)
        cv.delete("all")
        if not m:
            return
        w, h = cv.winfo_width(), cv.winfo_height()
        if w < 50:
            return
        tr, c = m["trend"], self.cur
        top = max([x["spent"] for x in tr] + [x["income"] for x in tr] + [1])
        left, bottom, right = 56, h - 36, w - 10
        bw = (right - left) / len(tr)
        for k in range(5):  # grid lines with amounts
            v = top * k / 4
            y = bottom - (bottom - 14) * k / 4
            cv.create_line(left, y, right, y, fill="#eeeeee")
            cv.create_text(left - 6, y, text=short(v, c), anchor="e", fill=MUTED, font=("Segoe UI", 8))
        pts = []
        for i, x in enumerate(tr):
            x0 = left + i * bw + bw * 0.18
            x1 = left + (i + 1) * bw - bw * 0.18
            y = bottom - (bottom - 14) * x["spent"] / top
            sel = x["month"] == self.month
            cv.create_rectangle(x0, y, x1, bottom, fill=ACCENT if sel else "#8fc1aa", outline="")
            mo = int(x["month"][5:])
            cv.create_text((x0 + x1) / 2, bottom + 10, text=calendar.month_abbr[mo] + ("\n" + x["month"][:4] if mo == 1 else ""),
                           anchor="n", fill="#000" if sel else MUTED, font=("Segoe UI", 8, "bold" if sel else "normal"))
            if x["income"]:
                pts.append(((x0 + x1) / 2, bottom - (bottom - 14) * x["income"] / top))
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            cv.create_line(ax, ay, bx, by, fill=WARN, width=2)
        for px, py in pts:
            cv.create_oval(px - 3, py - 3, px + 3, py + 3, fill=WARN, outline="")
        cv.create_rectangle(left, 2, left + 10, 10, fill=ACCENT, outline="")
        cv.create_text(left + 14, 6, text="Spent", anchor="w", font=("Segoe UI", 8))
        cv.create_oval(left + 64, 2, left + 72, 10, fill=WARN, outline="")
        cv.create_text(left + 76, 6, text="Income", anchor="w", font=("Segoe UI", 8))

    # ---------- Entries ----------
    def build_entries(self, f):
        bar = ttk.Frame(f)
        bar.pack(fill="x")
        ttk.Label(bar, text="Search:").pack(side="left")
        self.search = SearchBox(bar, self.show_entries, width=34)
        self.search.pack(side="left", padx=(6, 16))
        ttk.Label(bar, text="Month:").pack(side="left")
        self.ent_month = ttk.Combobox(bar, state="readonly", width=16)
        self.ent_month.pack(side="left", padx=(6, 16))
        self.ent_month.bind("<<ComboboxSelected>>", lambda e: self.show_entries())
        ttk.Label(bar, text="Type:").pack(side="left")
        self.ent_kind = ttk.Combobox(bar, state="readonly", width=12, values=["All", "Expense", "Income", "Transfer", "Goal"])
        self.ent_kind.set("All")
        self.ent_kind.pack(side="left", padx=(6, 0))
        self.ent_kind.bind("<<ComboboxSelected>>", lambda e: self.show_entries())
        body = ttk.Frame(f)
        body.pack(fill="both", expand=True, pady=(8, 0))
        body.columnconfigure(0, weight=1)
        body.rowconfigure(0, weight=1)
        fr, self.ent_tree = make_tree(body, [("date", "Date"), ("kind", "Type"), ("cat", "Category"), ("note", "Note"),
                                             ("amount", "Amount"), ("value", "In main currency"), ("wallet", "Wallet")],
                                      [95, 70, 110, 220, 110, 120, 90], height=20,
                                      anchors={"amount": "e", "value": "e"}, select="extended")
        fr.grid(row=0, column=0, sticky="nsew")
        t = self.ent_tree
        t.bind("<Delete>", lambda e: self.delete_entries(t.selection()))
        right_click(t, self.entry_menu)
        # Recent changes: what was changed here, newest first, each with its own Undo.
        rc = ttk.LabelFrame(body, text="Recent changes", padding=6)
        rc.grid(row=0, column=1, sticky="nsew", padx=(10, 0))
        rc.rowconfigure(0, weight=1)
        rc.columnconfigure(0, weight=1)
        fr, self.rec_tree = make_tree(rc, [("what", "What"), ("when", "When")], [190, 95], height=18)
        fr.grid(row=0, column=0, sticky="nsew")
        self.rec_tree.tag_configure("done", foreground=MUTED)
        self.rec_undo = ttk.Button(rc, text="Undo", command=self.undo_selected, state="disabled")
        self.rec_undo.grid(row=1, column=0, sticky="e", pady=(6, 0))
        self.rec_tree.bind("<<TreeviewSelect>>", lambda e: self.rec_state())
        self.rec_tree.bind("<Double-1>", lambda e: self.undo_selected())
        right_click(self.rec_tree, lambda sel: [("Undo", self.undo_selected if self.rec_can_undo() else None)])
        self.ent_sum = tk.StringVar()
        ttk.Label(f, textvariable=self.ent_sum).pack(anchor="w", pady=(6, 0))
        self.all_entries = []

    def entry_menu(self, sel):
        e = next((x for x in self.all_entries if x["id"] == sel[0]), None) if sel else None
        if not e:
            return []
        n = len(sel)
        return [("Delete" if n == 1 else f"Delete {n} entries", lambda: self.delete_entries(sel)),
                ("Copy" if n == 1 else f"Copy {n} rows", lambda: copy_rows(self.root, self.ent_tree, sel)),
                None,
                (f"Show {month_label(e['date'][:7])} in Money", lambda: self.goto_money(e["date"][:7])),
                (f"Only {e['category']}", (lambda: self.goto_entries(None, e["category"])) if e["category"] else None),
                (f"Only \"{e['note'][:30]}\"", (lambda: self.goto_entries(None, e["note"])) if e["note"] else None)]

    def goto_money(self, month):
        self.month = month
        self.show_money()
        self.nb.select(self.tabs["Money"])

    def goto_entries(self, month, query):
        """Entries, filtered to a month (None = all) and a search."""
        self.show_entries()
        label = month_label(month) if month else "All months"
        self.ent_month.set(label if label in self.ent_month["values"] else "All months")
        self.ent_kind.set("All")
        self.search.var.set(query or "")
        self.show_entries()
        self.nb.select(self.tabs["Entries"])

    def show_recent(self):
        t = self.rec_tree
        t.delete(*t.get_children())
        for x in self.data.get("undo_log", []):
            state = "undone" if x["done"] else "changed since" if self.data.stale(x) else ""
            when = x["at"][5:].replace("T", " ")
            t.insert("", "end", iid=x["id"], tags=("done",) if state else (),
                     values=(x["msg"] + (f"  ({state})" if state else ""), when))
        self.rec_state()

    def rec_can_undo(self):
        sel = self.rec_tree.selection()
        if not sel:
            return False
        x = next((x for x in self.data.get("undo_log", []) if x["id"] == sel[0]), None)
        return bool(x and not x["done"] and not self.data.stale(x))

    def rec_state(self):
        self.rec_undo.configure(state="normal" if self.rec_can_undo() else "disabled")

    def undo_selected(self):
        if self.rec_can_undo():
            self.do_undo(self.rec_tree.selection()[0])

    def show_entries(self):
        if not self.data.info:
            return
        if not self.all_entries or getattr(self, "_entries_info", None) is not self.data.info:
            self.all_entries = self.data.engine.entries()
            self._entries_info = self.data.info
            months = sorted({e["date"][:7] for e in self.all_entries}, reverse=True)
            keep = self.ent_month.get()
            self.ent_month["values"] = ["All months"] + [month_label(m) for m in months]
            self._months = months
            self.ent_month.set(keep if keep in self.ent_month["values"] else "All months")
        q = self.search.get().lower()
        mi = self.ent_month.current()
        month = self._months[mi - 1] if mi > 0 else None
        kind = self.ent_kind.get().lower()
        c = self.cur
        rows = [e for e in self.all_entries
                if (not month or e["date"].startswith(month)) and (kind == "all" or e["kind"] == kind)
                and (not q or q in (e["note"] + " " + e["category"] + " " + e["wallet"]).lower())]
        t = self.ent_tree
        t.delete(*t.get_children())
        for e in rows[:5000]:
            tr = e["kind"] == "transfer"
            note = e["note"] + (f"  → {e['toWallet']}" if tr else "") + ("  🔁" if e["repeat"] else "")
            t.insert("", "end", iid=e["id"], tags=("in",) if e["kind"] == "income" else ("muted",) if e["kind"] in ("transfer", "goal") else (),
                     values=(e["date"], e["kind"], e["category"], note,
                             ("+" if e["kind"] == "income" else "") + fmt(e["amount"], e["currency"]),
                             "" if tr or e["currency"] == c else fmt(e["value"], c), e["wallet"]))
        spent = sum(e["value"] for e in rows if e["kind"] == "expense")
        inc = sum(e["value"] for e in rows if e["kind"] == "income")
        self.ent_sum.set(f"{len(rows)} entries · spent {fmt(spent, c)} · income {fmt(inc, c)}"
                         + ("  (showing the newest 5000)" if len(rows) > 5000 else ""))

    # ---------- Habits ----------
    def build_habits(self, f):
        self.habit_label = tk.StringVar()
        nav_row(f, self.habit_label, self.step_habit_year, self.habit_this_year, "This year").pack(anchor="w")
        fr, self.hab_tree = make_tree(f, [("name", "Habit"), ("type", "Type"), ("streak", "Streak"), ("best", "Best"),
                                          ("c30", "Last 30 days"), ("cy", "This year"), ("ca", "All time")],
                                      [220, 120, 110, 80, 100, 100, 100], height=7,
                                      anchors={k: "e" for k in ("streak", "best", "c30", "cy", "ca")})
        fr.pack(fill="x", pady=(8, 0))
        self.hab_tree.bind("<<TreeviewSelect>>", lambda e: self.pick_habit())
        box = ttk.LabelFrame(f, text="Year", padding=8)
        box.pack(fill="both", expand=True, pady=(8, 0))
        self.hab_title = tk.StringVar()
        ttk.Label(box, textvariable=self.hab_title, font=("Segoe UI", 10, "bold")).pack(anchor="w")
        self.hab_cv = tk.Canvas(box, height=150, highlightthickness=0, bg="white")
        self.hab_cv.pack(fill="x", pady=(6, 0))
        self.hab_cv.bind("<Motion>", self.hover_habit)
        self.hab_line = tk.Canvas(box, height=140, highlightthickness=0, bg="white")
        self.hab_hover = tk.StringVar()
        ttk.Label(box, textvariable=self.hab_hover, foreground=MUTED).pack(anchor="w", pady=(4, 0), side="bottom")

    def step_habit_year(self, d):
        self.year_h += d
        self.show_habits()

    def habit_this_year(self):
        self.year_h = date.today().year
        self.show_habits()

    TYPES = {"daily": "Every day", "days": "Some weekdays", "weekly": "Times a week", "count": "Count a day",
             "quit": "Quit", "money": "Spending", "number": "A number"}

    def show_habits(self):
        if not self.data.info:
            return
        self.habit_label.set(str(self.year_h))
        self.h = self.data.engine.habits(self.year_h, engine.today())
        t = self.hab_tree
        t.delete(*t.get_children())
        t.insert("", "end", iid="__all", values=("All habits", "", "", "", "", "", ""))
        for h in self.h["habits"]:
            unit = {"weeks": "week", "times": "time"}.get(h["unit2"], "day") + ("" if h["streak"] == 1 else "s")
            t.insert("", "end", iid=h["id"], tags=("muted",) if h["archived"] else (), values=(
                h["name"] + (" (archived)" if h["archived"] else ""), self.TYPES.get(h["type"], h["type"]),
                f"{h['streak']} {unit}", h["best"], pct(h["c30"]), pct(h["cYear"]), pct(h["cAll"])))
        sel = self.habit_sel if self.habit_sel and t.exists(self.habit_sel) else "__all"
        t.selection_set(sel)
        self.draw_habit()

    def pick_habit(self):
        s = self.hab_tree.selection()
        self.habit_sel = s[0] if s and s[0] != "__all" else None
        self.draw_habit()

    def grid_pos(self, i, days):
        """Column (week) and row (weekday) of day i in a GitHub-style year grid."""
        first = date.fromisoformat(days[0]).isoweekday() - 1
        k = i + first
        return k // 7, k % 7

    def draw_habit(self):
        cv = self.hab_cv
        cv.delete("all")
        h = next((x for x in self.h["habits"] if x["id"] == self.habit_sel), None)
        days = self.h["days"]
        self.hab_title.set(f"{h['name']}: {self.year_h}" if h else f"All habits: how much of each day's habits got done, {self.year_h}")
        size, gap, left, topm = 13, 3, 34, 18
        for r in (0, 2, 4, 6):
            cv.create_text(left - 6, topm + r * (size + gap) + size / 2, text=WEEKDAYS[r], anchor="e", fill=MUTED, font=("Segoe UI", 8))
        last_month = None
        self.hab_cells = []
        for i, d in enumerate(days):
            col, row = self.grid_pos(i, days)
            x, y = left + col * (size + gap), topm + row * (size + gap)
            if d[5:7] != last_month:
                last_month = d[5:7]
                cv.create_text(x, 2, text=calendar.month_abbr[int(last_month)], anchor="nw", fill=MUTED, font=("Segoe UI", 8))
            fill, outline, label = self.habit_color(h, i)
            cv.create_rectangle(x, y, x + size, y + size, fill=fill, outline=outline)
            self.hab_cells.append((x, y, d, label))
        lx = left
        ly = topm + 7 * (size + gap) + 6
        legend = ([("Done", GREENS[3]), ("Part", GREENS[1]), ("Skipped", "#d4eedb"), ("Missed", GREENS[0]), ("Slip", MOODS[0]), ("Not due", OFF)]
                  if h else [("0 %", GREENS[0]), ("", GREENS[1]), ("", GREENS[2]), ("", GREENS[3]), ("100 %", GREENS[4]), ("Nothing due", OFF)])
        for name, col in legend:
            cv.create_rectangle(lx, ly, lx + 11, ly + 11, fill=col, outline="#dddddd" if col in (OFF, GREENS[0]) else "")
            lx += 15
            if name:
                cv.create_text(lx, ly + 5, text=name, anchor="w", fill=MUTED, font=("Segoe UI", 8))
                lx += 9 + 6 * len(name)
        cv.configure(height=ly + 16)
        # Number habits: their values through the year.
        lc = self.hab_line
        lc.delete("all")
        if h and h["type"] == "number":
            lc.pack(fill="x", pady=(8, 0))
            self.root.update_idletasks()
            self.draw_values(lc, h)
        else:
            lc.pack_forget()

    def habit_color(self, h, i):
        if h is None:
            v = self.h["score"][i]
            if v is None:
                return OFF, "", "nothing due"
            return GREENS[0 if v == 0 else 1 if v < 0.34 else 2 if v < 0.67 else 3 if v < 1 else 4], "", f"{round(v * 100)} % done"
        s = h["states"][i]
        if s.startswith("partial"):
            f = float(s.split(":")[1])
            return (GREENS[2] if f >= 0.5 else GREENS[1]), "", f"partly done ({round(f * 100)} %)"
        val = h["values"][i] if h["values"] else None
        extra = f": {val:g} {h['unit']}".rstrip() if val is not None else ""
        return {"done": (GREENS[3], "", "done" + extra), "skip": ("#d4eedb", "", "skipped"),
                "missed": (GREENS[0], "", "missed" + extra), "slip": (MOODS[0], "", "slip"),
                "pending": (GREENS[0], ACCENT, "today, not done yet"), "open": (GREENS[0], "", "any day this week"),
                "off": (OFF, "", "not due"), "future": ("white", "#eeeeee", "")}.get(s, (OFF, "", s))

    def hover_habit(self, ev):
        for x, y, d, label in getattr(self, "hab_cells", []):
            if x <= ev.x <= x + 13 and y <= ev.y <= y + 13:
                self.hab_hover.set(f"{day_label(d)}: {label}" if label else day_label(d))
                return
        self.hab_hover.set("")

    def draw_values(self, cv, h):
        w, hh = max(cv.winfo_width(), 400), 140
        vals = [(i, v) for i, v in enumerate(h["values"]) if v is not None]
        if not vals:
            cv.create_text(10, 20, text=f"No {h['name']} values logged in {self.year_h}", anchor="w", fill=MUTED)
            return
        lo = min([v for _, v in vals] + ([h["goal"]] if h["goal"] else []))
        hi = max([v for _, v in vals] + ([h["goal"]] if h["goal"] else []))
        if hi == lo:
            hi, lo = hi + 1, lo - 1
        left, right, top, bottom = 40, w - 10, 10, hh - 20
        n = len(h["values"])
        X = lambda i: left + (right - left) * i / max(1, n - 1)  # noqa: E731
        Y = lambda v: bottom - (bottom - top) * (v - lo) / (hi - lo)  # noqa: E731
        for v in (lo, (lo + hi) / 2, hi):
            cv.create_line(left, Y(v), right, Y(v), fill="#eeeeee")
            cv.create_text(left - 4, Y(v), text=f"{v:g}", anchor="e", fill=MUTED, font=("Segoe UI", 8))
        if h["goal"]:
            cv.create_line(left, Y(h["goal"]), right, Y(h["goal"]), fill=WARN, dash=(4, 3))
            cv.create_text(right, Y(h["goal"]) - 8, text=f"goal {h['goal']:g} {h['unit']}", anchor="e", fill=WARN, font=("Segoe UI", 8))
        pts = [c for i, v in vals for c in (X(i), Y(v))]
        if len(pts) >= 4:
            cv.create_line(*pts, fill=ACCENT, width=2)
        for i, v in vals:
            cv.create_oval(X(i) - 2, Y(v) - 2, X(i) + 2, Y(v) + 2, fill=ACCENT, outline="")
        for m in range(1, 13):
            i = (date(self.year_h, m, 1) - date(self.year_h, 1, 1)).days
            cv.create_text(X(i), bottom + 4, text=calendar.month_abbr[m], anchor="n", fill=MUTED, font=("Segoe UI", 8))

    # ---------- Mood ----------
    def build_mood(self, f):
        self.mood_label = tk.StringVar()
        nav_row(f, self.mood_label, self.step_mood_year, self.mood_this_year, "This year").pack(anchor="w")
        body = ttk.Frame(f)
        body.pack(fill="both", expand=True, pady=(8, 0))
        body.columnconfigure(0, weight=3)
        body.columnconfigure(1, weight=2)
        body.rowconfigure(1, weight=1)
        px = ttk.LabelFrame(body, text="Year in pixels", padding=8)
        px.grid(row=0, column=0, sticky="nsew", padx=(0, 8))
        self.mood_cv = tk.Canvas(px, height=250, width=560, highlightthickness=0, bg="white")
        self.mood_cv.pack(fill="x")
        self.mood_cv.bind("<Motion>", self.hover_mood)
        self.mood_hover = tk.StringVar()
        ttk.Label(px, textvariable=self.mood_hover, foreground=MUTED).pack(anchor="w")
        ins = ttk.LabelFrame(body, text="Insights", padding=8)
        ins.grid(row=0, column=1, sticky="nsew")
        self.ins_var = tk.StringVar()
        ttk.Label(ins, textvariable=self.ins_var, justify="left", wraplength=400).pack(anchor="w")
        ttk.Label(ins, text="Average mood per month", foreground=MUTED).pack(anchor="w", pady=(10, 0))
        self.trend_m = tk.Canvas(ins, height=120, highlightthickness=0, bg="white")
        self.trend_m.pack(fill="x", pady=(4, 0))
        low = ttk.Frame(body)
        low.grid(row=1, column=0, columnspan=2, sticky="nsew", pady=(8, 0))
        low.columnconfigure(0, weight=2)
        low.columnconfigure(1, weight=3)
        low.rowconfigure(0, weight=1)
        tg = ttk.LabelFrame(low, text="Mood by tag (all time)", padding=6)
        tg.grid(row=0, column=0, sticky="nsew", padx=(0, 8))
        fr, self.tag_tree = make_tree(tg, [("tag", "Tag"), ("days", "Days"), ("avg", "Average"), ("without", "Days without")],
                                      [150, 60, 90, 100], height=8, anchors={"days": "e", "avg": "e", "without": "e"})
        fr.pack(fill="both", expand=True)
        ck = ttk.LabelFrame(low, text="Check-ins", padding=6)
        ck.grid(row=0, column=1, sticky="nsew")
        bar = ttk.Frame(ck)
        bar.pack(fill="x")
        ttk.Label(bar, text="Search:").pack(side="left")
        self.mood_search = SearchBox(bar, self.show_checkins, width=28)
        self.mood_search.pack(side="left", padx=(6, 0))
        fr, self.chk_tree = make_tree(ck, [("date", "Date"), ("time", "Time"), ("mood", "Mood"), ("tags", "Tags")],
                                      [120, 60, 90, 260], height=8, select="extended")
        fr.pack(fill="both", expand=True, pady=(6, 0))
        right_click(self.chk_tree, lambda sel: [("Copy" if len(sel) == 1 else f"Copy {len(sel)} rows",
                                                 lambda: copy_rows(self.root, self.chk_tree, sel))])

    def step_mood_year(self, d):
        self.year_m += d
        self.show_mood()

    def mood_this_year(self):
        self.year_m = date.today().year
        self.show_mood()

    def show_mood(self):
        if not self.data.info:
            return
        self.mood_label.set(str(self.year_m))
        mo = self.mood = self.data.engine.mood(self.year_m, engine.today())
        self.draw_pixels()
        lines = []
        if mo["avg30"] is not None:
            lines.append(f"Last 30 days: average {mo['avg30']:.1f} ({MOOD_NAMES[round(mo['avg30']) - 1]}) over {mo['days30']} days")
            lines.append("   " + " · ".join(f"{MOOD_NAMES[i]} {n}" for i, n in enumerate(mo["counts"]) if n))
        wd = [(WEEKDAYS[i], v) for i, v in enumerate(mo["byWeekday"]) if v is not None]
        if wd:
            best, worst = max(wd, key=lambda x: x[1]), min(wd, key=lambda x: x[1])
            lines.append(f"Best day: {best[0]} ({best[1]:.1f}) · hardest: {worst[0]} ({worst[1]:.1f})")
        for x in mo["habitLinks"][:4]:
            lines.append(f"{x['name']}: {x['with']:.1f} on days done vs {x['without']:.1f} without")
        self.ins_var.set("\n".join(lines) or "No check-ins yet")
        self.draw_mood_trend()
        t = self.tag_tree
        t.delete(*t.get_children())
        for x in mo["byTag"]:
            t.insert("", "end", tags=("in",) if x["avg"] is not None and x["without"] is not None and x["avg"] > x["without"] + 0.2
                     else ("over",) if x["avg"] is not None and x["without"] is not None and x["avg"] < x["without"] - 0.2 else (),
                     values=(x["label"], x["days"], f"{x['avg']:.1f}" if x["avg"] is not None else "–",
                             f"{x['without']:.1f}" if x["without"] is not None else "–"))
        self.show_checkins()

    def show_checkins(self):
        if not getattr(self, "mood", None):
            return
        q = self.mood_search.get().lower()
        t = self.chk_tree
        t.delete(*t.get_children())
        for c in self.mood["checkins"]:
            tags = ", ".join(c["tags"])
            name = MOOD_NAMES[c["level"] - 1]
            if q and q not in f"{c['date']} {name} {tags}".lower():
                continue
            t.insert("", "end", values=(c["date"], c["time"], f"{c['level']} · {name}", tags))

    def draw_pixels(self):
        """12 rows (months) by 31 columns (days), coloured by that day's average mood."""
        cv, mo = self.mood_cv, self.mood
        cv.delete("all")
        size, gap, left, topm = 14, 3, 34, 18
        self.mood_cells = []
        for dd in range(1, 32, 5):
            cv.create_text(left + (dd - 1) * (size + gap) + size / 2, 4, text=str(dd), anchor="n", fill=MUTED, font=("Segoe UI", 8))
        idx = {d: i for i, d in enumerate(self.year_days(self.year_m))}
        for m in range(1, 13):
            y = topm + (m - 1) * (size + gap)
            cv.create_text(left - 6, y + size / 2, text=calendar.month_abbr[m], anchor="e", fill=MUTED, font=("Segoe UI", 8))
            for dd in range(1, calendar.monthrange(self.year_m, m)[1] + 1):
                d = f"{self.year_m}-{m:02d}-{dd:02d}"
                v = mo["days"][idx[d]]
                x = left + (dd - 1) * (size + gap)
                col = MOODS[round(v) - 1] if v is not None else OFF
                cv.create_rectangle(x, y, x + size, y + size, fill=col, outline="#e6e6e6" if v is None else "")
                self.mood_cells.append((x, y, d, v))
        ly = topm + 12 * (size + gap) + 6
        lx = left
        for i, name in enumerate(MOOD_NAMES):
            cv.create_rectangle(lx, ly, lx + 11, ly + 11, fill=MOODS[i], outline="")
            cv.create_text(lx + 15, ly + 5, text=name, anchor="w", fill=MUTED, font=("Segoe UI", 8))
            lx += 25 + 7 * len(name)
        cv.configure(height=ly + 18)

    @staticmethod
    def year_days(y):
        d, out = date(y, 1, 1), []
        while d.year == y:
            out.append(d.isoformat())
            d = date.fromordinal(d.toordinal() + 1)
        return out

    def hover_mood(self, ev):
        for x, y, d, v in getattr(self, "mood_cells", []):
            if x <= ev.x <= x + 14 and y <= ev.y <= y + 14:
                self.mood_hover.set(f"{day_label(d)}: " + (f"{v:.1f} ({MOOD_NAMES[round(v) - 1]})" if v is not None else "no check-in"))
                return
        self.mood_hover.set("")

    def draw_mood_trend(self):
        cv, mo = self.trend_m, self.mood
        cv.delete("all")
        self.root.update_idletasks()
        w, h = max(cv.winfo_width(), 300), 120
        left, right, top, bottom = 24, w - 8, 8, h - 18
        X = lambda i: left + (right - left) * i / 11  # noqa: E731
        Y = lambda v: bottom - (bottom - top) * (v - 1) / 4  # noqa: E731
        for v in range(1, 6):
            cv.create_line(left, Y(v), right, Y(v), fill="#f0f0f0")
            cv.create_text(left - 4, Y(v), text=str(v), anchor="e", fill=MUTED, font=("Segoe UI", 8))
        pts = [(X(i), Y(x["avg"])) for i, x in enumerate(mo["months"]) if x["avg"] is not None]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            cv.create_line(ax, ay, bx, by, fill=ACCENT, width=2)
        for i, x in enumerate(mo["months"]):
            cv.create_text(X(i), bottom + 3, text=calendar.month_abbr[i + 1][0], anchor="n", fill=MUTED, font=("Segoe UI", 8))
            if x["avg"] is not None:
                cv.create_oval(X(i) - 3, Y(x["avg"]) - 3, X(i) + 3, Y(x["avg"]) + 3, fill=MOODS[round(x["avg"]) - 1], outline="")


# ---------- start ----------
def args(argv):
    out = {"db": None, "data": None, "selftest": None}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ("--db", "--data-dir", "--selftest") and i + 1 < len(argv):
            out[{"--db": "db", "--data-dir": "data", "--selftest": "selftest"}[a]] = argv[i + 1]
            i += 2
        else:
            i += 1
    return out


def default_db():
    # Built: next to KhangJournal.exe. From source: the project folder (tracker.db, never committed).
    return Path(sys.executable).parent / "tracker.db" if getattr(sys, "frozen", False) else ib.DB_PATH


def selftest(app, out):
    """Everything a person would click, on whatever data --db/--data-dir point at. Writes a report, returns 0 if fine."""
    lines = []
    app.start()
    lines.append("status: " + app.status.get())
    for d in (0, -1, -1, 2):
        app.step_month(d) if d else app.this_month()
        app.root.update()
        lines.append(f"money {app.month}: spent {fmt(app.m['spent'], app.cur)}, {len(app.bud_tree.get_children())} budget rows")
    for q in ("", "lunch"):
        app.search.var.set(q)
        app.root.update()
        lines.append(f"entries '{q}': {app.ent_sum.get()}")
    for iid in app.hab_tree.get_children():
        app.hab_tree.selection_set(iid)
        app.root.update()
        lines.append(f"habit {iid}: {len(app.hab_cells)} days drawn")
    app.step_mood_year(-1)
    app.step_mood_year(1)
    app.root.update()
    lines.append(f"mood: {len(app.mood_cells)} days drawn, {len(app.chk_tree.get_children())} check-ins")
    for tab in app.tabs.values():
        app.nb.select(tab)
        app.root.update()
    # Changes on the PC: delete two entries, undo, merge a wallet, undo; each one reaches the phone's file.
    app.goto_entries(None, "")
    ids = app.ent_tree.get_children()[:2]
    n0 = app.data.info["counts"]["entries"]
    app.delete_entries(ids)
    sent = json.loads(app.data.pc_path().read_text(encoding="utf-8"))
    lines.append(f"delete 2: {n0} -> {app.data.info['counts']['entries']} entries, {PC_FILE} has {len(sent['stores']['entries'])} records")
    app.undo_last()
    lines.append(f"undo: {app.data.info['counts']['entries']} entries, recent: {app.rec_tree.item(app.rec_tree.get_children()[0], 'values')[0]}")
    if len(app.wallets) > 1:
        src = next(w for w in app.wallets if not w["isDefault"])
        app.wal_tree.selection_set(src["id"])
        app.merge_dialog()
        app.merge_go()
        lines.append(f"merge {src['name']}: wallets now {', '.join(w['name'] for w in app.wallets)}")
        app.undo_last()
        lines.append(f"undo merge: wallets {', '.join(w['name'] for w in app.wallets)}")
    files = app.export_csv(str(Path(out).resolve().parent))
    lines.append("csv: " + ", ".join(f"{f.name} ({sum(1 for _ in open(f, encoding='utf-8-sig'))} lines)" for f in files))
    Path(out).write_text("\n".join(lines) + "\nOK\n", encoding="utf-8")
    return 0


def main(argv=None):
    a = args(sys.argv[1:] if argv is None else argv)
    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.shcore.SetProcessDpiAwareness(1)  # crisp text on high-DPI screens
        except Exception:
            pass
    root = tk.Tk()
    data = Data(a["db"] or default_db(), a["data"])  # no --data-dir: the folder from Settings, else iCloud
    app = App(root, data)
    if a["selftest"]:
        try:
            code = selftest(app, a["selftest"])
        except Exception:
            Path(a["selftest"]).write_text(traceback.format_exc(), encoding="utf-8")
            code = 1
        root.destroy()
        data.con.close()
        return code
    root.after(50, app.start)
    root.mainloop()
    data.con.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
