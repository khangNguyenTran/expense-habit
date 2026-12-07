@echo off
rem Builds KhangJournal.exe, the Windows app (no console), as a one-folder app: KhangJournal.exe plus its
rem _internal\ folder, both moved into this folder (nothing is left in a dist\ folder). Then snapshots it into
rem versions\v<VERSION>\ (the 5 newest versions are kept).
rem The app runs the phone's own maths: docs\*.js and pc\reports.js go into _internal\js, run by QuickJS
rem (the quickjs package 1.19.4 from PyPI, github.com/PetterS/quickjs, Defender-scanned).
rem Icon: khangjournal.ico (made from icon.png) is the exe icon, the window icon and the shortcut's icon.
cd /d "%~dp0"
tasklist /FI "IMAGENAME eq KhangJournal.exe" | find /I "KhangJournal.exe" >NUL && (echo KhangJournal is open - close it first. & exit /b 1)
python -m pip install --quiet quickjs==1.19.4 pyinstaller || exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0make_ico.ps1" || exit /b 1
set J=%~dp0docs
python -m PyInstaller --noconfirm --onedir --windowed --name KhangJournal --icon "%~dp0khangjournal.ico" ^
  --add-data "%~dp0khangjournal.ico;." --add-data "%J%\parse.js;js" --add-data "%J%\money.js;js" --add-data "%J%\habits.js;js" ^
  --add-data "%J%\mood.js;js" --add-data "%J%\defaults.js;js" --add-data "%~dp0pc\reports.js;js" ^
  --paths "%~dp0pc" --distpath build\dist --workpath build\work --specpath build pc\app.py || (echo Build failed & exit /b 1)
if exist _internal rmdir /s /q _internal
if exist KhangJournal.exe del KhangJournal.exe
robocopy build\dist\KhangJournal . /E /MOVE /NFL /NDL /NJH /NJS /NP >NUL
if errorlevel 8 (echo Moving the build into this folder failed & exit /b 1)
echo Built: %~dp0KhangJournal.exe
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut('%~dp0KhangJournal.lnk'); $s.TargetPath = '%~dp0KhangJournal.exe'; $s.WorkingDirectory = '%~dp0'; $s.IconLocation = '%~dp0KhangJournal.exe,0'; $s.Description = 'KhangJournal - reports from your phone backups'; $s.Save()" || exit /b 1
echo Shortcut: %~dp0KhangJournal.lnk
python snapshot.py || exit /b 1
