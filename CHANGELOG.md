# Changelog

## 0.0.1 — 2026-12-06 (M0 spike)
- Bare phone page in `docs/` (served by GitHub Pages): add/delete entries in VND or SGD, offline cache, persistent-storage request, Backup through the iPhone share sheet, Restore from a backup.
- "Checks" panel shows whether the app runs from the home screen, works offline, keeps its storage, and when it was last backed up.
- `pc/import_backup.py`: imports backups into `tracker.db`; re-importing the same file changes nothing.
- Tests: `node --test tests/merge.test.js`, `python -m unittest discover -s tests`.
