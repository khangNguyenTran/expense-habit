# prj10 — KhangJournal: plan (draft, 2026-12-06)

The app is named **KhangJournal** (renamed 2026-12-06 from "Expense & Habit"). It has three parts: expenses, habits and mood.

Status: **plan only, decisions confirmed.** Nothing is built yet. Next step: the M0 spike.

Your choices:
- **Where it runs:** a PWA on your **iPhone** for logging, plus a Windows PC exe for viewing.
- **Scope:** one app with three tabs: Expenses, Habits and **Mood** (Mood added 2026-12-06).
- **Backups:** saved to **iCloud Drive → KhangJournal** (on the PC: `C:\Users\vinhk\iCloudDrive\KhangJournal`).
- **Input:** quick manual entry only (no bank CSV, no receipt OCR).
- **Hosting:** GitHub Pages, using your existing account.
- **Currency:** **VND and SGD.**
- **Categories:** the starter list below.
- **Budgets:** monthly budgets per category, included in the first version (M1).

## The hard part: getting data from the phone to the PC

Logging on the phone is routine. Getting the data onto the PC is where the platform gets in the way.

- **A PWA must come from HTTPS.** Offline mode and "Add to Home screen" only work when the page is served over HTTPS (localhost is the one exception).
  So the PC exe can't just serve the app over home Wi-Fi as `http://192.168.x.x` and still have it work offline.
- **An HTTPS page can't easily call the PC over plain HTTP.** Browsers block both the mixed content and the request into the private network.
  So "host the app online, then sync live to the PC over Wi-Fi" doesn't work as-is either.

| Approach | How it works | Verdict |
|---|---|---|
| **A. Export / import a backup file** | The phone is the master copy. A **Backup** button saves a JSON file through the share sheet (to Zalo, Drive, email or USB). The PC exe imports that file. | **Recommended.** No server, no account for your data, and the data stays on your own devices. The cost: syncing is a manual tap, not automatic. |
| B. Tailscale | Install Tailscale on the phone and the PC. `tailscale serve` gives the PC a real HTTPS address, so the phone can sync to it from anywhere. | Automatic sync, but you have to install and keep Tailscale running on both devices. A possible upgrade later. |
| C. Cloud backend (Firebase / Supabase) | The phone and the PC both sync through a free cloud database. | The smoothest sync, but your financial data sits in someone else's cloud and needs a login. Not recommended. |

**Plan:** use A.
- **Hosting:** the app code (HTML/JS only, no data) is a static site on **GitHub Pages**. This is free and HTTPS. The repo can be public because it holds no data.
- **Getting the file from the iPhone to the PC:** AirDrop doesn't work with Windows. Use Zalo, email, or Google Drive / OneDrive / iCloud for Windows from the share sheet. If you pick the "Save to Files" fallback, the file lands in the Files app.
- **Safe re-imports:** every entry gets a UUID, an `updated_at` time and a "deleted" marker. Importing the same backup twice, or an older one, never creates duplicates or brings back deleted entries.
- **PC side is read-only in the MVP:** it shows reports only. That avoids two-way merging and avoids a second copy of the entry parser in Python.

## MVP features

### Expenses tab (phone)
- **One quick-entry box:** you type `45k pho` and get 45,000 ₫ under the Food category. Press Enter to save. Undo is in the toast that confirms the save.
  - Amount shorthands: `45k`, `45`, `1tr2` (1,200,000), `1.5tr`, `1tr`, `45.000`, `45,000`, `2m`.
  - Note text works with or without Vietnamese accents (`phở` = `pho`).
  - **The category guess learns from you.** The first time, you pick the category. After that, the same keyword picks it automatically.
  - Optional date words: `hôm qua` / `hqua` / `yesterday` means yesterday's date.
- **Two currencies, VND and SGD:**
  - **Default currency setting: VND or SGD.** The app asks the first time it opens, and you can change it any time in Settings.
    - New entries with no currency marker use the default.
    - Totals, budgets and charts are shown in the default.
    - There's also a small ₫ / S$ chip next to the entry box. Tapping it changes the same setting, so you can switch when you travel without opening Settings.
  - **Currency markers:** `5sgd`, `s$5`, `$5` and `5$` mean SGD. `45k`, `1tr2` and `₫` mean VND. `k` and `tr` always mean VND. A marker always beats the default.
  - **Dots and commas depend on the currency.** In VND they separate thousands (`45.000` = 45,000 ₫). In SGD `.` is the decimal point (`4.50` = S$4.50).
  - **Changing the default doesn't change your data.** Every entry keeps its own currency. Budgets keep the currency they were set in. Totals and budget bars are just converted into the new default with the rate.
  - **Exchange rate:** a rate you set in Settings (e.g. 1 S$ = 19,500 ₫). There's no online lookup, so it works offline. **Each entry keeps its original amount and the rate at the time you saved it**, so changing the rate later doesn't rewrite past months.
  - Lists show each entry in its own currency. Day and month totals are converted to the default currency.
- **Today list:** today's entries and the day total. Tap an entry to edit it, swipe to delete it.
- **Monthly budgets (in the first version):**
  - Set a monthly budget per category (in VND or SGD) plus an optional overall budget.
  - The month view shows one bar per category: spent vs budget, with the amount left.
  - The bar turns amber at 80 % and red at 100 %.
  - When a save takes a category past 80 % or 100 %, the confirmation toast says so ("Food: 92 % of budget").
  - Categories with no budget just show what was spent.
  - Budgets repeat every month until you change them. A change applies from the current month onwards; past months keep their old budget.
- **Categories:** a starter set (Food, Coffee, Transport, Shopping, Bills, Health, Fun, Other) that you can rename and add to. Income entries too, written `+5tr lương`.

### Habits tab (phone)
- **Habit types:** a daily check, N times per week (e.g. gym 3×/week), and a count (e.g. 8 glasses of water, tap +1).
- **Today screen:** one row per habit. Tap to tick it off; a count habit shows its progress (5/8).
- **Streaks:** the current and best streak. A weekly habit's streak counts weeks.
- **Calendar heatmap:** one per habit, showing the last 3 months.

### Mood tab (phone)
- **One-tap check-in:** five faces (😞 🙁 😐 🙂 😄) for mood levels 1–5.
  - Several check-ins a day are allowed. The day's mood is their average.
- **Tags (optional):** tap chips for what affected your mood, e.g. Slept well, Work, Family, Friends, Exercise, Sick, Stress. You can edit the list.
- **Note (optional):** a few lines about the day, which is the "journal" part of KhangJournal. Notes can be searched.
- **Year in pixels:** a calendar with one square per day, coloured by that day's mood.
- **Simple insights:**
  - average mood per tag ("Exercise days: 4.1, other days: 3.3");
  - the mood trend over the last 30 days.

### Data safety (phone)
- **Persistent storage:** the app asks the browser for persistent storage so the browser doesn't clear the data on its own.
- **Backup reminder:** the app shows "Last backup: N days ago" and nudges you after 7 days.
- **Restore:** the phone can also import a backup, for a new phone or after the data gets wiped.

### PC view (Windows exe)
- **Import a backup:** pick the file or drop it on the window. Data is merged into SQLite and re-imports are safe.
- **Expense reports:** monthly totals (in the default currency, with the VND/SGD split), budget vs actual for each month, a breakdown by category, a month-to-month trend chart and the top notes.
- **Habit reports:** a completion % and streak for each habit, plus a year heatmap.
- **Mood reports:** year in pixels, mood trend, average mood per tag, and the notes in a searchable list.
- **CSV export.**

## Nice extras (later)

- **Mood ↔ habits ↔ spending:** e.g. "your mood averages 4.2 on gym days", or "you spend 30 % more on Fun on low-mood days".
- **App lock:** your journal notes are private, so the app could ask for Face ID or a passcode on open. This is a WebAuthn passkey prompt on iPhone, and M0-style testing is needed first.

- **Habit ↔ spending link:** e.g. a "No eating out" habit is ticked automatically on days with no Food spending over 50k.
- Recurring expenses (rent, subscriptions) added automatically each month.
- Automatic sync with Tailscale (approach B).
- Habit reminders. See Risks: a reliable reminder needs a push server, so the MVP only shows a nudge when you open the app.
- Several wallets or accounts (cash, card, MoMo).

## Following the usual conventions

- **PC exe:** native tkinter look, Cancel right-most with Close to its right, X clear buttons inside the entry box, a one-folder exe in the project root, `versions\` keeping the 5 newest, CHANGELOG every round, and tests.
- **Phone PWA:** the native-Windows-look rule doesn't apply on a phone. Its UI stays plain, using the system font, standard controls and light/dark following the phone. From the design skills I'll take only layout and flow, which means big tap targets and the entry box at thumb height.
- **Tech:** plain HTML/JS with IndexedDB and no framework, so there is no build step. The entry parser is one JS module with a table of test cases (input → amount, currency, category, date) that runs in Node.
- **Testing on iPhone:** there's no Safari on Windows. Logic like the parser, the merge and the budgets is tested in Node and Python. Anything to do with the screen or the iPhone itself, you test on the phone.

## Milestones

- **M0 — Spike (go/no-go, on your iPhone):** a bare page on GitHub Pages. In Safari you tap Share → **Add to Home Screen**, then open it from the icon.
  1. Add a few entries.
  2. Turn on airplane mode and check it still opens and saves.
  3. Close it, wait a day, and check the entries are still there.
  4. Back up through the share sheet to the PC (Zalo, email or a Drive app), and import it on the PC.
  5. Import the same file again and check it creates no duplicates.

  This checks the uncertain parts on your actual phone before any real UI is built: install, offline use, sharing files and keeping storage.
  You'll do the phone steps. I'll set up the repo and the page.
- **M1:** Expenses tab: the quick-entry parser (VND + SGD) with its tests, the today list, categories, **monthly budgets with warnings**, settings (default currency VND/SGD, rate) and backup/restore.
- **M2:** Habits tab with check, weekly and count habits, streaks and the heatmap.
- **M3:** Mood tab with check-ins, tags, notes, year in pixels and insights.
- **M4:** PC exe with import from `iCloudDrive\KhangJournal`, expense reports (incl. budget vs actual), habit and mood reports, and CSV export.
- **M5:** Extras: the mood/habit/spending links, recurring expenses, app lock, and maybe Tailscale sync.

Backups get a schema number. Each tab that adds a new kind of data (habits in M2, moods in M3) raises it. Older backups still import.

## Risks

- **The phone browser can wipe the data**, for example if you clear site data, uninstall the PWA, or the phone runs short on space. Persistent storage and the backup reminder reduce this risk but don't remove it. **The backup file is the real safety net.**
- **Reminders:** iOS 16.4+ does allow notifications for home-screen web apps, but only as push messages sent from a server. A web app can't schedule its own. So the MVP has no reminders that fire when the app is closed.
- **iPhone specifics:**
  - **Install only from Safari:** Share → Add to Home Screen.
  - **Separate storage:** the home-screen app keeps its data apart from the Safari tab. Entries you make in a normal Safari tab won't show up in the installed app.
  - **Storage clean-up:** Safari clears the data of websites you haven't visited for a while. Home-screen apps are meant to be exempt, but M0 step 3 checks this rather than trusting it. The backup reminder covers the rest.
  - **Deleting the app deletes its data.** Back up first.
- **Manual sync:** if backing up feels like a chore, the PC data falls behind. Tailscale (B) is the fix if that happens.

## Decisions (confirmed 2026-12-06)

1. **Phone:** iPhone.
2. **Hosting:** GitHub Pages, using your existing account.
3. **Currency:** VND and SGD. **You choose the default (VND or SGD)** the first time the app opens, and can change it in Settings or with the chip next to the entry box. You set the exchange rate yourself.
4. **Categories:** the starter list as planned.
5. **Budgets:** monthly per-category budgets in M1.

Repo: https://github.com/khangNguyenTran/expense-habit (public; it holds code only). The phone app is served from `docs/` at https://khangnguyentran.github.io/expense-habit/
