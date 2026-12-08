# KhangJournal

A personal journal app: expenses, habits and mood. You log on an iPhone (it's an offline web app) and view reports on a Windows PC.
Your data lives only on your devices and in your own iCloud. This repo and the website hold code only.

Status: phone **0.6.4**: Money (budgets, limits, goals, who owes whom, month in review), Habits (incl. number habits), Mood, password backups. Windows app **0.2.0**: reports, delete and undo, wallet merge. See [PLAN.md](PLAN.md) and [DESIGN.md](DESIGN.md).

- **Phone app:** https://khangnguyentran.github.io/expense-habit/. Open it in Safari, then tap Share → Add to Home Screen.
- **Backup:** in the app, tap Backup… → Save to Files → iCloud Drive → KhangJournal → Data.
- **Tests:** `node --test tests/parse.test.js tests/money.test.js tests/merge.test.js tests/habits.test.js tests/smart.test.js` and `python -m unittest discover -s tests`.
- **Windows app:** double-click `KhangJournal.lnk` (or `KhangJournal.exe`). Each time it opens, it imports `iCloudDrive\KhangJournal\Data\KhangJournal-backup.json` if the file changed, then shows Money, Entries, Habits and Mood reports. **Import backup…** picks another file; **Export CSV…** saves the same two CSV files as the phone. You log on the phone; on the PC you can delete entries (Undo / Recent changes) and merge wallets, and those changes go to the phone through `KhangJournal-from-PC.json` (on the phone: Settings → Restore… → that file).
  - Its numbers come from the phone's own code (`docs/*.js` + `pc/reports.js`, run by QuickJS), so the PC and the phone always agree.
  - Data: `tracker.db` next to the exe (never committed). Build: `build.cmd` (one-folder exe here, snapshots in `versions\`).
  - Check it without your data: `KhangJournal.exe --db <test.db> --data-dir <folder with a made-up backup> --selftest report.txt` (make a made-up backup with `python tests\pc_fixture.py <folder>\KhangJournal-backup.json`).
- **PC import (command line):** run `python pc\import_backup.py`. It imports every backup in `iCloudDrive\KhangJournal\Data`, and running it again never creates duplicates. For a password-protected backup: `set KJ_PASSWORD=...` first (needs `pip install cryptography`).
