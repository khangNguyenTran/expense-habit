"""Made-up phone data for the PC tests: every store, three currencies, a rollover budget, five habit types,
moods with tags. Never real data. `backup()` wraps it the way the phone saves a backup file."""
import json

TODAY = "2026-12-07"
FX = {"SGD": 1, "VND": 19500, "USD": 0.75}
T = "2026-12-07T10:00:00.000Z"


def _e(id, date, amount, note, cat, cur="SGD", kind="expense", **kw):
    return {"id": id, "created_at": T, "updated_at": T, "deleted": False, "date": date, "amount": amount,
            "currency": cur, "fx": FX, "note": note, "categoryId": cat, "kind": kind, **kw}


def stores():
    cats = [
        {"id": "food", "emoji": "🍜", "name": "Food", "group": "need", "order": 0, "rollover": False},
        {"id": "commute", "emoji": "🚕", "name": "Commute", "group": "need", "order": 1, "rollover": False},
        {"id": "shopping", "emoji": "🛍️", "name": "Shopping", "group": "want", "order": 2, "rollover": True, "rolloverFrom": "2026-10"},
        {"id": "travel", "emoji": "✈️", "name": "Travel", "group": "want", "order": 3, "rollover": True, "rolloverFrom": "2026-10"},
        {"id": "other", "emoji": "❓", "name": "Other", "group": "want", "order": 4},
        {"id": "income", "emoji": "💼", "name": "Income", "group": "income", "order": 5},
    ]
    for c in cats:
        c.update(updated_at=T, deleted=False, hidden=False, keywords=[])
    entries = []
    n = 0
    for m in ("2026-01", "2026-03", "2026-06", "2026-09", "2026-10", "2026-11", "2026-12"):
        entries.append(_e(f"sal{m}", f"{m}-01", 5000, "Salary", "income", kind="income"))
        for d in (2, 5, 9, 14, 20, 27):
            if m == "2026-12" and d > 7:
                continue
            n += 1
            entries.append(_e(f"f{n}", f"{m}-{d:02d}", 12.5 + d, "Lunch", "food"))
            entries.append(_e(f"v{n}", f"{m}-{d:02d}", 45000 + d * 1000, "Pho", "food", cur="VND"))
            entries.append(_e(f"c{n}", f"{m}-{d:02d}", 8, "Grab", "commute"))
        entries.append(_e(f"s{m}", f"{m}-11" if m != "2026-12" else "2026-12-03", 120, "Shoes", "shopping"))
    entries += [
        _e("usd1", "2026-12-04", 30, "Hotel deposit", "travel", cur="USD"),
        _e("old1", "2026-11-15", 39000, "Old style entry", "food", cur="VND", fx=None),
        _e("gone", "2026-12-06", 999, "Deleted one", "food", deleted=True),
        _e("tr1", "2026-12-02", 200, "ATM", None, kind="transfer", walletId="cash", toWalletId="card", toAmount=200, toCurrency="SGD"),
        _e("g1", "2026-12-05", 300, "Japan", None, kind="goal", goalId="japan", walletId="cash"),
    ]
    entries[-4]["rate"] = 19500  # the old entry only kept VND per SGD
    del entries[-4]["fx"]
    budgets = [
        {"id": "food@2026-10", "categoryId": "food", "from": "2026-10", "amount": 600, "currency": "SGD"},
        {"id": "shopping@2026-10", "categoryId": "shopping", "from": "2026-10", "amount": 100, "currency": "SGD"},
        {"id": "travel@2026-10", "categoryId": "travel", "from": "2026-10", "amount": 2e6, "currency": "VND"},
        {"id": "__all@2026-12", "categoryId": "__all", "from": "2026-12", "amount": 2500, "currency": "SGD"},
    ]
    habits = [
        {"id": "jog", "emoji": "🏃", "name": "Jogging", "type": "days", "days": [6, 7], "start": "2026-09-01", "order": 0},
        {"id": "read", "emoji": "📖", "name": "Read", "type": "daily", "start": "2026-10-01", "order": 1},
        {"id": "gym", "emoji": "🏋️", "name": "Gym", "type": "weekly", "perWeek": 2, "start": "2026-10-05", "order": 2},
        {"id": "sleep", "emoji": "😴", "name": "Sleep", "type": "number", "unit": "h", "goal": 7, "dir": "min", "start": "2026-11-01", "order": 3},
        {"id": "water", "emoji": "💧", "name": "Water", "type": "count", "target": 3, "start": "2026-11-15", "order": 4},
    ]
    for h in habits:
        h.update(updated_at=T, deleted=False, archived=False, timeOfDay="anytime")
    logs = []

    def log(hid, d, **kw):
        logs.append({"id": f"{hid}@{d}", "habitId": hid, "date": d, "updated_at": T, "deleted": False,
                     "status": kw.pop("status", None), "count": kw.pop("count", 0), **kw})
    import datetime as dt
    day = dt.date(2026, 9, 1)
    i = 0
    while day.isoformat() <= TODAY:
        d = day.isoformat()
        i += 1
        if day.isoweekday() in (6, 7) and i % 5:
            log("jog", d, status="done")
        if d >= "2026-10-01" and i % 4:
            log("read", d, status="done" if i % 7 else "skip")
        if d >= "2026-10-05" and day.isoweekday() in (2, 4) and i % 3:
            log("gym", d, status="done")
        if d >= "2026-11-01" and i % 6:
            log("sleep", d, value=6 + (i % 4) * 0.5)
        if d >= "2026-11-15":
            log("water", d, count=i % 4, status="done" if i % 4 >= 3 else None)
        day += dt.timedelta(days=1)
    moods = []
    for k in range(60):
        d = (dt.date(2026, 12, 7) - dt.timedelta(days=k)).isoformat()
        if k % 9 == 4:
            continue
        tags = ["exercise"] if k % 3 == 0 else ["stressed"] if k % 5 == 0 else []
        moods.append({"id": f"m{k}", "date": d, "time": "21:00", "level": 1 + (k * 7) % 5, "tags": tags,
                      "updated_at": T, "deleted": False})
    moods.append({"id": "mx", "date": "2026-06-10", "time": "08:00", "level": 5, "tags": [], "updated_at": T, "deleted": False})
    settings = [{"id": "settings", "currency": "SGD", "fx": FX, "targets": {"need": 50, "want": 30, "save": 20},
                 "defaultWallet": "cash", "updated_at": T}]
    wallets = [{"id": "cash", "emoji": "👛", "name": "Wallet", "currency": "SGD", "opening": 1000, "order": 0, "updated_at": T},
               {"id": "card", "emoji": "💳", "name": "Card", "currency": "SGD", "opening": 0, "order": 1, "updated_at": T}]
    goals = [{"id": "japan", "emoji": "🗾", "name": "Japan", "target": 30e6, "currency": "VND", "by": "2027-06", "updated_at": T}]
    debts = [{"id": "d1", "dir": "they", "person": "Minh", "amount": 150000, "currency": "VND", "note": "Dinner",
              "date": "2026-12-01", "settled": False, "updated_at": T},
             {"id": "d2", "dir": "me", "person": "Lan", "amount": 20, "currency": "SGD", "note": "",
              "date": "2026-12-03", "settled": False, "updated_at": T}]
    for group in (budgets, wallets, goals, debts):
        for r in group:
            r.setdefault("updated_at", T)
            r.setdefault("deleted", False)
    return {"entries": entries, "categories": cats, "budgets": budgets, "repeats": [], "settings": settings,
            "habits": habits, "habitlogs": logs, "moods": moods, "wallets": wallets, "goals": goals, "debts": debts}


def backup():
    return {"app": "khangjournal", "schema": 5, "device_id": "test", "exported_at": T, "stores": stores()}


if __name__ == "__main__":  # python tests/pc_fixture.py out.json  -> a made-up backup file
    import sys
    with open(sys.argv[1], "w", encoding="utf-8") as f:
        json.dump(backup(), f, ensure_ascii=False)
