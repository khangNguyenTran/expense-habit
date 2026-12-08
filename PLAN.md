# prj10 — KhangJournal: plan (draft, 2026-12-06)

The app is named **KhangJournal** (renamed 2026-12-06 from "Expense & Habit"). It has three parts: expenses, habits and mood.

Status: phone **0.6.3**, Windows app **0.2.0** (M4 built 2026-12-07: import, Money / Entries / Habits / Mood reports, CSV). Next: whatever the user asks.

Your choices:
- **Where it runs:** a PWA on your **iPhone** for logging, plus a Windows PC exe for viewing.
- **Scope:** tabs 🏠 Today, 💰 Money, ✅ Habits, 🙂 Mood, ⚙️ Settings, all in English. The full design is in DESIGN.md.
- **Backups:** saved to **iCloud Drive → KhangJournal → Data** (on the PC: `%USERPROFILE%\iCloudDrive\KhangJournal\Data`).
- **Input:** quick manual entry only (no bank CSV, no receipt OCR).
- **Hosting:** GitHub Pages, using your existing account.
- **Currency:** **VND and SGD.**
- **Categories:** Food (incl. drinks), Commute, Home, Health, Family, Education (Needs); Shopping, Fun, Gifts, Travel, Subscriptions, Other (Wants); plus Income.
- **Budgets:** monthly per category plus overall, with **rollover** and 50/30/20 bars, all in M1.
- **Repeating entries:** salary (and rent or subscriptions) added automatically each month on its day, in M1.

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

**The detailed design is in [DESIGN.md](DESIGN.md)** (agreed 2026-12-06): the Money tab with its summary panel, categories and budgets; the Habits tab; and the Mood tab. It's based on research into popular apps.
Still true from earlier rounds:
- **Quick entry:** `45k pho`, `1tr2`, `1.5tr`, `4.50` (S$). k/tr/m always mean VND. The category guess learns from your keywords.
- **Currencies:** VND, SGD and USD (USD since 0.6.0). Everything adds up in the main currency (SGD for you, changeable in Settings); you type each other currency's rate to it, and each entry keeps the rates of its day.
- **Budgets:** monthly budgets per category plus an overall one, amber at 80 % and red at 100 %, in M1.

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
- **M1:** Money tab: bottom tab bar, quick entry (VND + SGD) with categories and auto-guess, the **summary panel**, **monthly budgets with warnings**, Settings and backup/restore. See DESIGN.md §1.
- **M2:** Habits tab: Today screen, habit types, streak and strength, heatmap. See DESIGN.md §2.
- **M3:** Mood tab: check-in flow, tags and feelings, year in pixels, insights, journal list. See DESIGN.md §3.
- **M4:** PC exe with import from `iCloudDrive\KhangJournal\Data`, expense reports (incl. budget vs actual), habit and mood reports, and CSV export.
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
3. **Currency:** VND, SGD and USD. **You choose the main currency** the first time the app opens, and can change it in Settings. The chip next to the entry box only picks the currency of the entry you're typing. You type the rates yourself.
4. **Categories:** the 12 in DESIGN.md §2.2, English names, each marked Need or Want.
5. **Budgets:** monthly per-category budgets with rollover and the 50/30/20 bars, in M1.
6. **Today tab:** yes. **Habits:** new habits default to daily; streak only (no strength %); the first habit is Jogging on Sat + Sun afternoons. **Mood:** the 5 faces only, optional tags, no note. **Photos:** later.

Repo: https://github.com/khangNguyenTran/expense-habit (public; it holds code only). The phone app is served from `docs/` at https://khangnguyentran.github.io/expense-habit/
