# KhangJournal

A personal journal app: expenses, habits and mood. You log on an iPhone (it's an offline web app) and view reports on a Windows PC.
Your data lives only on your devices and in your own iCloud. This repo and the website hold code only.

Status: **0.5.0**: Money (budgets, limits, goals, who owes whom, month in review), Habits (incl. number habits), Mood, voice entry, password backups. Phone first; the PC app comes later. See [PLAN.md](PLAN.md) and [DESIGN.md](DESIGN.md).

- **Phone app:** https://khangnguyentran.github.io/expense-habit/. Open it in Safari, then tap Share → Add to Home Screen.
- **Backup:** in the app, tap Backup… → Save to Files → iCloud Drive → KhangJournal → Data.
- **Tests:** `node --test tests/parse.test.js tests/money.test.js tests/merge.test.js tests/habits.test.js tests/smart.test.js` and `python -m unittest discover -s tests`.
- **PC import:** run `python pc\import_backup.py`. It imports every backup in `iCloudDrive\KhangJournal\Data`, and running it again never creates duplicates. For a password-protected backup: `set KJ_PASSWORD=...` first (needs `pip install cryptography`).
