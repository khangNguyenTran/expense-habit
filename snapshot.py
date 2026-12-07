"""Copy the current Windows release into versions/v<VERSION>/ and keep only the newest KEEP versions.

Run by build.cmd after a successful build. Each snapshot holds the exe plus the source and docs that made it,
so any of the last few versions can be rebuilt on its own.
"""
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
KEEP = 5
FILES = ["KhangJournal.exe", "khangjournal.ico", "pc/app.py", "pc/engine.py", "pc/reports.js", "pc/import_backup.py",
         "build.cmd", "snapshot.py", "make_ico.ps1", "README.md", "CHANGELOG.md"]


def version():
    m = re.search(r'^VERSION = "([\d.]+)"', (ROOT / "pc" / "app.py").read_text(encoding="utf-8"), re.M)
    return m.group(1)


def key(folder):
    return tuple(int(x) for x in folder.name[1:].split("."))


def main():
    versions = ROOT / "versions"
    dst = versions / f"v{version()}"
    if dst.exists():
        shutil.rmtree(dst)  # rebuilding the same version replaces its snapshot
    dst.mkdir(parents=True)
    for name in FILES:
        if (ROOT / name).exists():
            (dst / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / name, dst / name)
    snaps = sorted((d for d in versions.iterdir() if d.is_dir() and re.fullmatch(r"v\d+(\.\d+)*", d.name)), key=key)
    for old in snaps[:-KEEP]:
        shutil.rmtree(old)
        print(f"Removed old snapshot {old.name}")
    print(f"Snapshot: {dst}  (keeping {', '.join(d.name for d in snaps[-KEEP:])})")


if __name__ == "__main__":
    main()
