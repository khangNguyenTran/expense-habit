# Changelog

## 0.6.4 — 2026-12-08
- **Mood tags are grouped:** after you tap a face, the suggestions show under 😞 Bad (Slept badly, Stressed, Overtime, Sick), 😐 Neutral (Family, Partner, Stayed home, Rain) and 🙂 Good (Slept well, Friends, Productive, Exercise, Went out). Editing a check-in shows them the same way.
- Settings → Mood tags has one box per group; move a line to another box to change its group. Tags you added yourself before this start in Neutral.

## Windows app 0.2.0 — 2026-12-08
- **Tab labels are bigger** (11 pt), and there's a new **Settings** tab.
- **Delete entries on the PC:** select one or several rows in Entries (Shift / Ctrl + click), then press Delete or right-click → Delete.
- **Undo:** the Undo button in the bottom bar (for a few seconds after a change), Ctrl+Z, or **Recent changes**, a panel next to the Entries table. It lists the last 30 changes, each with its own Undo, and is kept after closing. A change whose entry was edited again since (e.g. on the phone) says "changed since" and won't overwrite it.
- **Right-click menus:**
  - Entries: Delete · Copy · Show the month in Money · Only this category · Only this note.
  - Money: on budget rows and top notes, "Show these entries".
  - Recent changes: Undo. Check-ins: Copy. Wallets: Merge into…
- **Settings:**
  - phone backup folder (Change…);
  - "Import the phone's backup when this app opens" tick, plus Import now;
  - changes waiting for the phone;
  - wallets with their balances and **Merge into…**: moves one wallet's entries and starting balance into another, removes transfers between the two, then deletes it (undoable);
  - CSV folder;
  - About.
- **Changes reach the phone:** every delete, undo or merge made on the PC is saved in **KhangJournal-from-PC.json**, next to the phone's backup in iCloud Drive → KhangJournal → Data. On the phone: Settings → Restore… → that file. The newest change wins on both sides, so nothing newer on the phone is lost. The file clears itself once a phone backup has the changes.

## 0.6.3 — 2026-12-08
- The backup help now explains restoring **KhangJournal-from-PC.json** to bring in what you deleted or merged on the PC.

## Windows app 0.1.0 — 2026-12-07 (first version, M4)
- **KhangJournal.exe** (with `KhangJournal.lnk`), a one-folder build in the project folder; it only reads, logging stays on the phone.
- **Import:** every time it opens, it imports `iCloudDrive\KhangJournal\Data\KhangJournal-backup.json` if the file changed since last time. **Import backup…** picks any backup file. Re-importing never creates duplicates (newest change wins, deletes are kept).
- **Money:** month by month (‹ › and This month):
  - summary (spent, income, saved and savings rate, budget, left, safe per day, pace);
  - Needs / Wants / Saved against your 50/30/20 targets;
  - what you paid in each currency;
  - budget vs actual per category, with rollover;
  - the last 12 months' spending and income;
  - top notes;
  - wallets, savings goals and who owes whom.
- **Entries:** every entry, with a search box (✕ to clear), a month and a type filter, and totals.
- **Habits:** per year, each habit's streak, best streak and completion (last 30 days, this year, all time), a GitHub-style year grid for all habits or one (hover a day to see it), and a values chart for number habits.
- **Mood:** year in pixels (hover a day), average per month, insights (last 30 days, best and hardest weekday, habits that go with better days), mood by tag, and a searchable list of check-ins.
- **Export CSV…:** the same two files as the phone (money, and one row per day with mood and every habit), readable by Excel.
- All numbers come from the phone's own code (run by QuickJS), so the PC and the phone always agree. A test checks the PC's answers against Node's on made-up data.
- Locked (password) backups need the `cryptography` package, which isn't installed yet: the app says so instead of importing.

## 0.6.2 — 2026-12-07
- The 🔁 next to an entry only shows while its repeat is on; untick the repeat and it goes away.

## 0.6.1 — 2026-12-07
- Settings → Currency: the **Main currency** heading and its explanation now sit above the ₫ / S$ / US$ buttons.
- **Edit entry: a "🔁 Repeat this every month" tick box.** It's ticked while the entry repeats (with the day, e.g. "on the 7th"). Untick and Save to stop repeating (past months stay); tick again to carry on from this month, without adding anything twice. New repeats are made in the main currency.
- **Tap the month or the year in a month header** ("December 2026"):
  - the month opens a calendar of that year's 12 months with what you spent in each, with ‹ › to change year;
  - the year opens a list of years with what you spent in each; pick one, then a month.
  - Works on Money, Month in review, and the Month calendars of Habits and Mood (each keeps its own month).

## 0.6.0 — 2026-12-07
- **Three currencies, one main.** Log in VND, SGD or USD. Everything adds up in the main currency, which you pick in Settings → Currency (VND, SGD or USD).
  - **Rates you type in**, one per other currency, always read as "1 stronger = … weaker": `1 S$ = … ₫`, `1 US$ = … S$`. Decimals work (1.35 or 1,35).
  - A USD entry can't be added until its rate is typed; the preview says so.
  - Each new entry keeps the rates of its day, so changing a rate later doesn't move old months. **Edit entry has a rate box** for that one entry.
  - Older entries keep their saved ₫/S$ rate.
- **The currency button next to the entry box** now picks the currency of the entry you're typing (main → others → main). It no longer changes the main currency. Typing works too: `45k pho` (k/tr always mean ₫), `4.50 sgd`, `$5` (S$), `5 usd` / `us$5`.
- **Wallets, goals, debts and repeating entries are in the main currency.** Their sheets have no currency choice any more; amounts saved in another currency show converted, and are stored in the main currency the next time you edit them.
- **Swipe the Undo popup:** left closes it, right undoes.
- **"Recent changes" at the end of Money:** the last 30 changes that offered Undo (entries added or deleted, habits ticked or deleted, moods), each with its own Undo. Kept after closing the app. A record you changed since says "Changed since" and is left alone.
- Fixed: Undo after swiping a habit done now puts back what the day had before (e.g. a skip), instead of clearing it.
- PC importer: keeps each entry's rate table (`fx` column).

## 0.5.4 — 2026-12-07
- **A new day starts clean even if the app stays open past midnight.** Habit ticks and mood faces clear within a minute (before, it only refreshed when you came back to the app).
- Fixed: coming back to the app always jumped Money back to this month, because the app didn't remember which day it started on.
- **Capital first letter** in every text box (notes, names, people, tags). In quick entry the note gets it: "45k pho" saves as "Pho". Amount, unit, number and password boxes are left alone.
- **Exchange rate** in Settings only shows once something is in the other currency (an S$ entry, wallet, goal or debt). With one currency it isn't needed.

## 0.5.3 — 2026-12-07
- **Auto-detect is now English.** Every category's word list was rewritten in English, plus brands and dish names you'd write in English (Grab, Shopee, Highlands, pho, banh mi). Food has about 356 words, including fruit ("apple + orange" → Food).
- The phone removes the old Vietnamese starter words by itself, and keeps any words you added. This fixes English words being caught by Vietnamese ones (e.g. "be" went to Commute, "con" to Family).
- Notes you've logged before still teach the app, whatever language they're in.

## 0.5.2 — 2026-12-07
- **Much longer Food list** (about 456 words; categories update on the phone by themselves):
  - fruit in Vietnamese and English (táo, cam, chuối, xoài, sầu riêng, trái bơ, apple, mango...), so "táo" and "táo + cam" are Food;
  - Vietnamese dishes, ingredients, groceries, drinks, food chains and convenience stores (Circle K, GS25, 7-Eleven);
  - Singapore food (chicken rice, nasi lemak, laksa, kopi o, Ya Kun...);
  - English food words.
- Short words that clash once accents are dropped (me/mẹ, bơ/bố, quả/quà, dừa/đưa, chả/cha) only count with a word in front ("trái bơ"), so "gửi mẹ" stays Family.

## 0.5.1 — 2026-12-07
- **Removed the 🎤 voice button** and Settings → Voice: it didn't work on the iPhone. Spoken amounts typed by the keyboard's own dictation ("45 nghìn phở") are still understood.

## 0.5.0 — 2026-12-07 (8 new features)
- **⚡ One-tap usual entries:** what you log most (same note, amount and category, twice or more in ~4 months) appears as buttons above the entry box. One tap adds it, with Undo.
- **🎤 Voice:** a mic button next to the entry box uses the phone's speech recognition (Vietnamese or English, set in Settings → Voice).
  - The parser understands spoken amounts: "45 nghìn phở", "1 triệu 2 tiền nhà", "1 triệu rưỡi", "5 đô kopi", "45.000 đồng". This also works with the keyboard's 🎤 dictation.
  - (A "Hey Siri" Shortcut can't write into the home-screen app, because iPhone keeps its data separate from Safari.)
- **🔐 Password-protected backup:** Settings → Backup → Password.
  - Backups are encrypted with AES-256-GCM, using a key from PBKDF2-SHA256 with 200,000 rounds. Nothing in the file is readable without the password.
  - Restore asks for it (this phone fills it in), and a wrong password is refused.
  - The password stays on the phone, never in the backup.
  - The PC importer reads locked backups with `KJ_PASSWORD` / `--password` (it needs `pip install cryptography`).
- **🎯 Savings goals:** a name, a target, "reach it by" (optional), and "＋ Add money" / "− Take out", shown as a ring with "save X a month". Goal money leaves your wallet balance but isn't spending.
- **🤝 Who owes whom:** "Minh owes you 150k" / "You owe Lan 200k" with totals, and a "Paid back" tick (paid ones fold away). It doesn't touch your spending.
- **📅 Month in review:** a link under the summary, plus a banner on Today in the first week of each month. It shows:
  - money: spent vs last month, top categories, biggest, budgets kept, days over the limit, no-spend days;
  - goals added to;
  - each habit's % and perfect days;
  - mood: average, faces, best weekday.
- **🔁 Spot subscriptions:** the same note with a similar amount in 2+ of the last 3 months (at most once a month) gets "A subscription? Make it repeat / No".
- **🔢 Number habits:** a new habit type, "A number to log" (sleep h, weight kg…).
  - Optional goal, "at least" or "at most".
  - Tap or swipe to enter the value.
  - The habit screen has a 60-day line chart with the goal line, and CSV exports the values.
- **Back** now also returns the Money tab to the month you were on.
- **Smarter category guess:** typo matching only for words of 5+ letters (a name like "Tuấn" no longer looks like "quần").
- **Backups:** schema 5, adding goals and debts (IndexedDB v5). Older backups still restore.
- **Tests:** 96 Node, 12 Python.

## 0.4.4 — 2026-12-07
- **Donut charts for Today and This week** on the Money tab, as well as This month. The three cards are stacked one below the other, each with its total and the top categories (tap one to open it).
  - Past months show only their month.

## 0.4.3 — 2026-12-07
- **New app icon:** your "B5 · Wink grin" design (a coin, a winking face and a tick).
  - The white corners are filled with the icon's cream, so iPhone's own rounding looks clean.
  - Sizes made: 180 (home screen), 192 and 512.
  - The full-size copy is `icon.png`.
  - The launch screen background is cream to match.

## 0.4.2 — 2026-12-07
- **Help for the Automatic limit:** a "ⓘ Help" button in Daily & weekly limits opens an explanation inside the window (what you've typed is kept). It has:
  - the 4 steps;
  - a worked example: 12tr − Travel 1.5tr − Gifts 500k = 10tr ÷ 31 = 323k a day, 2.26tr a week, 357k a day in February;
  - **the same sum with your own budgets**;
  - how the fixed daily limit differs from the changing "Safe per day".

## 0.4.1 — 2026-12-07
- **Mood map key spaced out:** each colour square sits next to its face, with even space between the five pairs and larger faces.

## 0.4.0 — 2026-12-06 (daily & weekly limits, round charts)
- **Daily and weekly spending limits** (Settings → Daily & weekly limits, or tap the rings on Budgets).
  - **Automatic** (default): the month's budget, minus left-out categories, ÷ days in the month = the daily limit, and × 7 = the weekly limit. It follows any budget change.
  - **Fixed:** type your own; if you set only one, the other is worked out.
  - **Left out:** Travel and Gifts by default, since big one-offs shouldn't wreck a daily limit. You can change the list.
  - Weeks run Monday–Sunday.
- **Today card:** "Today 150k / 335k" and "This week 1.1tr / 2.35tr", with bars.
- **Save message** warns from 80 % of the daily or weekly limit ("Today: 350k of 335k").
- **Spending map:** days over the daily limit get a red outline, in both Grid and Month.
- **Round charts on Budgets:**
  - three rings at the top for **Today / This week / This month**;
  - **Each category: Day | Week | Month**. Month keeps the bars; Day and Week show a ring per category against its share of the monthly budget (÷ days, × 7). One-off categories point to Month.
- **Tests:** 89 Node (6 new for limits and per-period category budgets) and 11 Python.

## 0.3.15 — 2026-12-06
- **The spending map has a Month view too** (Grid | Month, like Habits and Mood).
  - Each day shows what you spent ("187k"), shaded by how much.
  - It follows the month shown at the top of the Money tab, and ‹ › in the calendar moves the whole tab.
  - Tapping a day shows only that day's money.

## 0.3.14 — 2026-12-06
- **No scrolling while you type an amount.** This covers the quick-entry box, Amount, Balance, Monthly income, spending limits and the exchange rate. The screen (or the edit window) stays put until you leave the box or close the keyboard. The category chips can still be swiped sideways.
- **More space at the bottom of every tab**, so the last card clears the tab bar and any message. Edit windows also get more space at the bottom.

## 0.3.13 — 2026-12-06
- **Cash and Bank are merged into one wallet, "Wallet" 👛.** This happens once, on your phone.
  - Bank's entries move over, the two balances add up, and Cash ↔ Bank transfers are removed. Totals and spending are unchanged.
  - Wallets you added yourself (e.g. SGD) stay.
  - New installs start with just the one wallet.
- **With one wallet the Money tab shows a single "Balance" row**, without wallet choices or "Move money". These come back if you add a second wallet.

## 0.3.12 — 2026-12-06
- **Nothing moves while you edit.** Safari closes its dropdown menu if anything scrolls while it's open, which made long menus (categories) hard to use.
  - While an edit window is open, the page behind it can't scroll.
  - While a dropdown in that window is open, the window itself is frozen too; it unfreezes when you pick an option or close the menu.
  - Safari's own dropdown menus are kept.

## 0.3.10 — 2026-12-06
- **A tapped square shows only its own part of the day.**
  - The Mood map (grid or month) shows only that day's mood.
  - The Habits maps and the ⋯ on a habit row show only habits.
  - The Spending map shows only money.
  - The window title says which ("Sun 6 Dec · Mood").

## 0.3.9 — 2026-12-06
- **Swipe a habit:** left = **Done** (green), right = **Skip** (grey; the streak is kept). The row springs back.
  - Count habits jump to their target, and quit habits go back to "clean".
  - Undo is in the message.
  - A short drag or a scroll does nothing.
- **Edit button** at the top of each habit's screen, next to Back.
- **Back goes where you came from**, and the button says where, e.g. "‹ Settings" after Settings → Budgets, "‹ Needs" after Needs → Food, "‹ Today" after opening a habit from Today.
- **Emoji picker:** the emoji box on categories, habits and wallets opens a grid of emojis suited to each, plus "or type one".

## 0.3.6 — 2026-12-06
- **One backup file:** `KhangJournal-backup.json` holds everything and is replaced each time, instead of a new dated file per backup.
  - **Safety check:** if a backup would hold less than half the records of the last one (e.g. after the phone's data was wiped), the app asks before replacing your good copy.
  - The Shortcut steps now include "Overwrite If File Exists".
- **Categories tucked away:**
  - in quick entry the category chips hide behind "Change category ▾" (with wallets when you have several), and picking one folds them again;
  - in Settings the category list is a folded section, closed by default, and it stays open while you edit.
- **A map per habit:** each habit gets its own grid (or month calendar) under the all-habits map, with its streak. Tap the name to open the habit.

## 0.3.4 — 2026-12-06
- **Backups to the same folder every time:** Settings → Backup → "Save to the same folder every time".
  - A web app can't choose the folder "Save to Files" opens in.
  - The new screen explains how to make an Apple Shortcut, **Save to KhangJournal**, that appears in the share sheet and saves straight into iCloud Drive → KhangJournal → Data without asking.

## 0.3.3 — 2026-12-06
- **Removed the Archive option for wallets** (you reported a bug in it). Wallets archived earlier show again, and saving one clears the old flag. Delete still works. Habits keep their Archive option.

## 0.3.2 — 2026-12-06
- **Fix: saving a wallet did nothing** when its balance was below zero (e.g. spending from Bank before setting its real balance).
  - The box was pre-filled with a minus amount, which the amount reader rejected.
  - Negative balances are now accepted.
- **Fix: errors in an open window were invisible.** They appeared as a message behind the window. Now they show in red inside it, above the buttons.

## 0.3.1 — 2026-12-06
- **Swipe left to delete** money entries (everywhere) and mood check-ins (in the day view).
  - A short swipe shows a red Delete button; a long swipe deletes straight away.
  - Undo is in the message.
  - Scrolling isn't mistaken for a swipe, and tapping an open row just closes it.
  - Habits aren't swipeable on purpose, since deleting one erases its history.
- **No keyboard when you open an item:** sheets open with nothing focused, so the keyboard only appears when you tap a field.
- **Mood faces:** after a check-in, the face you picked stays in colour and the others turn grey.

## 0.3.0 — 2026-12-06 (extras, phone first)
- **Category detected automatically.** Saving never asks you to pick one. The app guesses in this order:
  1. the same note used before;
  2. a much bigger Vietnamese + English keyword list, also added to categories already on your phone;
  3. words from your past entries;
  4. near matches for typos ("coffe", "netflx", "grabbike").

  If it can't tell, the entry goes to **Other**, marked "not sure", and one tap on a chip changes it. Corrections are learned.
- **Wallets:**
  - Cash and Bank to start; add MoMo, card, SGD cash and so on in Settings → Wallets;
  - type **@name** in quick entry to pick one (`@momo 45k pho`);
  - balances and a total on the Money tab; set a wallet's real balance at any time;
  - a default wallet for new entries.
- **Transfers:** "Move money between wallets", including VND → SGD exchanges with the amount actually received. Transfers never count as spending or income.
- **Spending habits:** a new habit type, "Spending limit". For example, "No eating out" is done on days with no Food spending, or set a daily cap. It ticks itself from your Money entries.
- **Cross insights:**
  - Mood → average spent per day, by mood;
  - each habit → what you spend on days you did it vs missed it.
- **CSV export** (Settings → Backup): a money file and a day-by-day habits + mood file. UTF-8 with BOM, so Excel shows Vietnamese.
- **App lock** (Settings → Privacy):
  - a 4–8 digit passcode, plus optional Face ID through the phone's passkey prompt;
  - locks on open and after a minute away; 5 wrong tries means a 30-second wait;
  - stored only on this phone, never in backups.
- **Backups:** schema 4 adds wallets, and older backups still restore. The PC importer reads schema 4.
- **Tests:** 83 Node, 11 Python. Face ID tested with a virtual authenticator in Edge; the real iPhone prompt needs a check on the phone.

## 0.2.0 — 2026-12-06 (M2 Habits + M3 Mood)
- **Habits tab:**
  - five types: Every day (default), Specific days, N times a week, a number each day, and Quit;
  - grouped by time of day; **Skip** keeps the streak; streak 🔥, best streak, and this month / this year %;
  - archive or delete habits;
  - starter habit **Jogging, Sat + Sun afternoon**, created once.
- **Mood tab:**
  - one tap on 😞 🙁 😐 🙂 😄, then optional tags; several check-ins a day are allowed;
  - edit or delete a check-in, and edit the tag list in Settings;
  - **insights:** last 30 days, days per mood, by weekday, and mood with vs without each tag and on habit days.
- **GitHub-style grids:**
  - all habits, each habit, mood, and a new **spending grid** on the Money tab;
  - 53 weeks, weeks start on Monday, opens on the last ~6 months;
  - **Grid | Month** calendar switch on Habits and Mood.
- **Day view:** tap any square (or ⋯ on a habit) to see that day's habits, mood and money, and fill in what you forgot.
- **Today tab:** shows the habits due today with tick boxes, and the mood check-in.
- **Backups:** schema 3, which adds habits, habit logs and moods. Older backups still restore. The PC importer reads schema 3, but the PC side is on hold: phone first.
- **Tests:** 75 Node, 10 Python.

## 0.1.0 — 2026-12-06 (M1: Money)
- **Tabs:** a bottom tab bar (Today · Money · Habits · Mood · Settings). The app opens on Today. Habits and Mood are placeholders until M2 and M3.
- **Quick entry** on Today and Money: `45k pho`, `+25tr salary`, `5 sgd kopi`, `s$5`, `45000đ`, `grab 60k hôm qua`.
  - A live preview shows the amount, the guessed category and the day. Tap a chip to change the category.
  - Picking a category by hand teaches it: the note becomes a keyword of that category.
- **12 categories** (Need/Want) plus Income, all editable in Settings: rename, emoji, Need/Want, keywords, hide, add.
- **Summary panel:** left to spend, safe per day, pace, income/spent/saved with savings %, and Needs/Wants/Saved bars against 50/30/20. Tap through to budgets, groups and categories.
- **"This month" card:** a donut by category, the top categories, the biggest expense, and the change from last month. A month switcher shows past months.
- **Budgets:**
  - per category plus an overall budget, applied from the month you set them;
  - amber at 80 % and red at 100 %, and the save message warns when a category passes 80 %;
  - **rollover** per category, on by default for Shopping, Gifts and Travel;
  - a **50/30/20 helper** that suggests budgets from your income.
- **Repeating entries:** after saving income, tap **Repeat** and it's added every month on that day, the first time you open the app on or after it. Missed months catch up, and day 31 falls on the last day of short months. Rent and subscriptions work the same way (Settings → Repeating). Each month's entry has a fixed id, so restores never double it.
- **Editing:** tap an entry to edit its amount, currency, category, note or date, delete it, or make it repeat. Undo after saving or deleting.
- **Settings:** default currency (asked on first open) and the exchange rate, 50/30/20 targets, Backup/Restore, and an About section with the old M0 checks.
- **Backups:** now include everything (schema 2). M0 backups and M0 phone data still load, and old entries go under Other. A banner on Today nudges you after 7 days without a backup.
- **PC import:** reads schema 2 into tables for entries, categories, budgets, repeats and settings.
- **Tests:** 65 Node tests (parsing, money maths, merging) and 8 Python tests.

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
