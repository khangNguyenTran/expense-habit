# Changelog

## Planning — 2026-12-06 (design agreed)
- Repeating entries (DESIGN.md §2.3), moved into M1: salary is added automatically every month on its day, the first time the app is opened on or after that day. Missed months catch up, and day 31 falls on the last day of short months. The same feature covers rent and subscriptions.
- DESIGN.md updated with your answers: a Today tab; English names; 12 categories (Drinks merged into Food, Education added) marked Need/Want; 50/30/20 bars; rollover in M1; habits default to daily, streak only, starter habit Jogging Sat + Sun afternoon; mood is 5 faces plus optional tags, no note; photos later.

## Planning — 2026-12-06
- DESIGN.md: researched design of the Money tab (summary panel "left to spend", safe per day, pace, 50/30/20 bars, a Vietnamese + English starter category list, budgets with optional rollover), the Habits tab (5 habit types, forgiving streaks plus a habit strength score) and the Mood tab (Daylio-style 5-face check-in, tags and feelings, year in pixels, insights, journal).
- Backups now go to iCloud Drive → KhangJournal → Data; the PC import reads that folder.

## 0.0.3 — 2026-12-06
- Renamed the app to **KhangJournal** (home-screen name, title, backup files `KhangJournal-backup-….json`). Backups made before the rename still import.
- PC import with no file given imports every backup in `iCloudDrive\KhangJournal`.
- Plan: added a Mood tab (M3); the PC exe moves to M4.

## 0.0.2 — 2026-12-06
- Amount box opens the normal keyboard (the iPhone number pad has no letters), so `45k`, `1tr`, `1tr2`, `1.5tr`, `2m` work. `k`/`tr`/`m` always mean VND and switch the currency to ₫.
- An app update now reloads itself once instead of needing a second launch.
- Tests: `node --test tests/parse.test.js tests/merge.test.js`.

## 0.0.1 — 2026-12-06 (M0 spike)
- Bare phone page in `docs/` (served by GitHub Pages): add/delete entries in VND or SGD, offline cache, persistent-storage request, Backup through the iPhone share sheet, Restore from a backup.
- "Checks" panel shows whether the app runs from the home screen, works offline, keeps its storage, and when it was last backed up.
- `pc/import_backup.py`: imports backups into `tracker.db`; re-importing the same file changes nothing.
- Tests: `node --test tests/merge.test.js`, `python -m unittest discover -s tests`.
