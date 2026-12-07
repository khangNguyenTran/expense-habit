# KhangJournal — tab design (decided 2026-12-06)

Status: **design agreed, ready to build M1.** PLAN.md has the platform, backups and milestones. This file is what each tab shows and does.
The research behind it is summarised in §6, with sources.

---

## 0. App layout

A bottom tab bar, which is the standard iPhone pattern and reachable with your thumb:

```
┌──────────────────────────────────────┐
│  (tab content)                       │
├──────────────────────────────────────┤
│ 🏠 Today  💰 Money  ✅ Habits  🙂 Mood  ⚙️ │
└──────────────────────────────────────┘
```

- **The app opens on 🏠 Today.**
- **⚙️ Settings** covers:
  - main currency (VND, SGD or USD) and a typed rate from each other currency to it (0.6.0);
  - categories and budgets;
  - habits (add, edit, archive);
  - mood tags;
  - Backup / Restore and "last backup".
- **All names in the app are in English.** Typed notes and keywords can still be Vietnamese (`phở`, `xăng`).

---

## 1. 🏠 Today tab (all three at a glance)

```
┌─────────────────────────────────────┐
│  Today · Sun 6 Dec                  │
├─────────────────────────────────────┤
│  💰 Spent today      125.000 ₫      │
│     Left this month  4.200.000 ₫    │
│     Safe per day     140.000 ₫      │
│  [ 45k pho                    Add ] │  ← same quick entry as Money
├─────────────────────────────────────┤
│  ✅ Habits · 0 of 1 done            │
│  ⬜ Jogging (afternoon)    🔥 3 wks  │  ← tap to tick
├─────────────────────────────────────┤
│  🙂 How are you today?              │
│   😞   🙁   😐   🙂   😄             │  ← tap = saved
└─────────────────────────────────────┘
```

- **Habits:** only habits due today are listed. On a weekday with nothing due, it says "No habits today".
- **Mood:** after you check in, the face row turns into "Today: 🙂 Good" with today's tags. Tap it to change.
- **Shortcuts:** tapping a section heading opens the full tab.

---

## 2. 💰 Money tab

### 2.1 Summary panel

Research shows that people open a budget app to answer one question: **"How much can I still spend?"** That's the biggest number on the screen, and nothing floats over it.

```
┌─────────────────────────────────────┐
│   ‹   December 2026   ›        ₫|S$ │
│   Left to spend                     │
│   4.200.000 ₫                       │
│   ██████████████░░░░░░  65 %        │
│   Spent 7.8tr of 12tr · 140k/day    │
│   ● On track (day 6 of 31)          │
│                                     │
│   Income 25tr · Spent 7.8tr         │
│   Saved 17.2tr (69 %)               │
│                                     │
│   Needs █████░░░░░  24 % / 50 %     │  ← share of income
│   Wants ██░░░░░░░░   7 % / 30 %     │
│   Saved ██████████  69 % / 20 % ✓   │
├─────────────────────────────────────┤
│  [ 45k pho                    Add ] │
├─────────────────────────────────────┤
│  Today · 125.000 ₫                  │
│  🍜 Food   phở        45.000 ₫      │
│  🍜 Food   cà phê     35.000 ₫      │
│  🚕 Commute grab      45.000 ₫      │
└─────────────────────────────────────┘
```

| Item | How it's worked out |
|---|---|
| **Left to spend** | Overall budget (including rollover) − spent this month, in the default currency. If there's no overall budget, it's the sum of the category budgets. |
| **Safe per day** | Left to spend ÷ days left in the month, counting today. |
| **Pace** | Spent ÷ the budget's share for the days so far. Within ±10 % shows "On track", more than +10 % shows "Ahead of pace", and anything lower shows "Under pace". |
| **Income / Spent / Saved** | Saved = income − spent. The savings rate = saved ÷ income. |
| **Needs / Wants / Saved bars** | Each category is marked Need or Want. The bars show Needs spending, Wants spending and Saved as a % of the month's income, against the targets (50/30/20 by default; changeable in Settings). If there's no income this month, the bars show the split of spending instead. |

**Tapping into it:**
- tap **Left to spend** → the budget list (one bar per category: amber at 80 %, red at 100 %);
- tap the **Needs or Wants bar** → its categories;
- tap a **category** → its entries this month, plus the change from last month.

**Under Today:** a "This month" card with a donut chart by category, the top 3 categories, the biggest expense, and the change from last month.

### 2.2 Categories (agreed list)

| Category | Group | Starter keywords (the auto-guess learns more as you use it) |
|---|---|---|
| 🍜 **Food** (incl. drinks) | Need | phở, bún, cơm, bánh mì, chợ, siêu thị, hawker, ntuc, cà phê, cafe, trà sữa, kopi |
| 🚕 **Commute** | Need | grab, xăng, gửi xe, taxi, mrt, bus, ez-link |
| 🏠 **Home** | Need | rent, thuê nhà, điện, nước, wifi, internet, phone |
| 🏥 **Health** | Need | thuốc, clinic, bệnh viện, nha sĩ, gym, cắt tóc |
| 👨‍👩‍👧 **Family** | Need | bố mẹ, gửi nhà, con |
| 🎓 **Education** | Need | sách, course, học phí, khóa học |
| 🛍️ **Shopping** | Want | shopee, lazada, uniqlo, quần áo, giày |
| 🎮 **Fun** | Want | phim, cgv, game, karaoke, concert |
| 🎁 **Gifts** | Want | đám cưới, đám ma, mừng, lì xì, quà, birthday |
| ✈️ **Travel** | Want | vé máy bay, flight, hotel, khách sạn, airbnb |
| 📱 **Subscriptions** | Want | netflix, spotify, icloud, youtube |
| ❓ **Other** | Want | (catch-all) |
| 💼 **Income** | — | lương, salary, thưởng, bonus, refund, hoàn tiền |

- **Food is one category with drinks merged in**, marked Need. Eating out and drinks are partly wants, so you can flip it to Want in Settings if you prefer.
- You can rename, re-mark Need/Want, add, hide or reorder categories. Hiding a category keeps its old entries.
- **Savings has no category.** It's whatever is left: income − spending.

### 2.3 Repeating entries: salary added automatically (M1)

- **Setting it up:** when you save an Income entry (e.g. `+25tr salary` on the 25th), the save message asks **"Repeat every month on the 25th?"** Tap **Repeat** and that's it.
  You can also set it up in Settings → Repeating, with the amount, category, currency and day of month.
- **Every month on that day the app adds the entry itself**, e.g. "💼 Salary +25.000.000 ₫", and the save message says "Salary added".
- **The app can't run in the background**, since an iPhone web app only runs while it's open. So the entry is added **the first time you open the app on or after the day**. Its date is still the 25th, so the month's totals are right.
  If you don't open the app for a while, it catches up on every missed month when you next open it.
- **Day 29, 30 or 31** falls on the last day of shorter months (the 31st → 30 Nov, 28 Feb).
- **Raise or change it:** edit the repeat in Settings. The new amount applies from the next payment on; past months stay as they were.
- **One month different** (a bonus, a late payment, a missed month): edit or delete that month's entry as normal. The repeat isn't affected.
- **Stop:** turn the repeat off in Settings. Entries already added stay.
- **The same feature works for regular expenses** like rent, phone and Netflix. Set them to repeat the same way, so the budget counts them without you typing them each month.
- **No duplicates:** each automatic entry gets a fixed id made of the repeat and the month (e.g. `rep-salary-2026-12`), not a random one. If a restore or a second device adds the same month again, it merges into the existing entry instead of doubling it. If you deleted that month's entry, it stays deleted.

#### 2.3b Daily & weekly limits (added 0.4.0)
- **Modes:** Automatic (monthly budget minus left-out categories ÷ days in the month, × 7 for a week) or Fixed (your own numbers; one fills the other).
- **Left out by default:** Travel and Gifts (editable).
- **Weeks:** Monday–Sunday.
- **Shown on:** the Today card (bars), the save message (from 80 %), the spending map (red outline when over), and the Budgets rings (Today / This week / This month).
- **Per category:** Day | Week | Month view on Budgets: a ring per category against its share of the monthly budget.

## 2.4 Budgets (all in M1)

- **A monthly budget per category plus an optional overall budget.** It repeats every month. A change applies from this month on; past months keep their old budget.
- **Warnings:** the bar turns amber at 80 % and red at 100 %, and the save message says so ("Food: 92 % of budget").
- **Rollover (on/off per category):**
  - If you underspend, the leftover is added to next month: a budget of 3tr with 400k left gives "Budget 3tr + 400k rolled over" next month.
  - If you overspend, the extra is taken off next month.
  - The budget screen shows both the base budget and the rolled-over amount.
  - Default: **off** for everyday categories (Food, Commute) and **on** for lumpy ones (Gifts, Travel, Shopping). You can change any of them.
- **50/30/20 helper:** you enter your monthly income, and it suggests budgets: 50 % for Needs and 30 % for Wants, spread across the categories by last month's spending, or evenly the first time. You then adjust the numbers.

---

## 3. ✅ Habits tab

```
┌─────────────────────────────────────┐
│  Habits          Sun 6 Dec   0/1 ✓  │
│  M  T  W  T  F  S [S]               │  ← tap a day to fill in the past
├─────────────────────────────────────┤
│  AFTERNOON                          │
│  ⬜ Jogging            Sat·Sun 🔥 3  │
├─────────────────────────────────────┤
│  NOT TODAY                          │  ← folded away by default
└─────────────────────────────────────┘
```

- **New habits default to Daily.** The other types are under "More options" when you add a habit:

| Type | Example | Done when… |
|---|---|---|
| **Daily** (default) | Read | ticked |
| **Specific days** | **Jogging: Sat + Sun, afternoon** (your first habit) | ticked on those days |
| N times per week | Gym 3× a week | N ticks in the week |
| Count with target | 8 glasses of water | the count reaches the target |
| Quit | No bubble tea | not marked as slipped |

- **Tap** to tick. **Long-press** to mark **Skip** (rain, sick, travelling). A Skip doesn't break the streak.
- **Time of day:** Morning / Afternoon / Evening / Anytime. Jogging goes under Afternoon.
- **Streak** (no strength %):
  - It counts **scheduled days only**. Jogging's streak counts weekend days done in a row, and weekdays don't count against it.
  - The habit list shows the current streak 🔥. The detail screen shows the best streak too.
- **Habit detail screen:**
  - a calendar heatmap;
  - completion % for this month and this year;
  - the current and best streak.
- **Archive** a habit to keep its history but take it off Today.
- **Starter habit:** "Jogging, Sat + Sun, afternoon" is created on first open. You can edit or delete it.

---

## 4. 🙂 Mood tab

**The check-in is one tap on 😞 🙁 😐 🙂 😄** (Awful, Bad, Okay, Good, Great). It saves straight away, and there are no feeling words.

```
┌─────────────────────────────────────┐
│  How are you?                       │
│   😞   🙁   😐   🙂   😄             │
│                                     │
│  What's going on? (optional)        │
│  [Slept well] [Slept badly]         │
│  [Family] [Friends] [Partner]       │
│  [Productive] [Stressed] [Overtime] │
│  [Exercise] [Sick]                  │
│  [Went out] [Stayed home] [Rain]    │
└─────────────────────────────────────┘
```

- **No note field.** The check-in is the face plus optional tags.
- **Tags:** optional, tap several at once. You can edit the list in Settings.
- **Several check-ins a day** are allowed. The day's colour is their average.
- **The day view adds what happened automatically:** the habits ticked and the money spent that day.
- **Views:**
  - **Year in pixels:** one square per day, coloured red → green by mood. Tap a square to open that day.
  - **Month:** a mood line chart and the count per face.
  - **Insights:**
    - average mood with vs without each tag ("Exercise days 4.1 vs 3.3");
    - mood by weekday;
    - mood on jogging days vs other days.

---

## 4b. Grids and calendars (added 2026-12-06)

Habits, Mood and Money all use the same **GitHub-style grid**:
- **Layout:** columns are weeks, rows are Mon–Sun (**weeks start on Monday**).
- **Range:** 53 weeks are drawn. The grid opens on the newest ~6 months; swipe right for the rest of the year.
- **Today** has an outline. **Tap a square** to open that day: its habits (Done / Skip, or −/+ for count habits), mood check-ins (add one for that day too), and money spent. Forgotten days can be filled in from there.
- **Grid | Month** switch on Habits and Mood. The month view is a normal calendar: ✓ on done days, the day's face for mood.

| Grid | Colours |
|---|---|
| All habits (Habits tab) | GitHub greens. Darker = more of that day's due habits done. Faint = nothing due |
| One habit (habit screen) | Green = done, striped = skipped, grey = missed, faint = not scheduled, red = slipped (quit habits) |
| Mood | One colour per face: 😞 red · 🙁 orange · 😐 yellow · 🙂 light green · 😄 green. Several check-ins a day are averaged |
| Spending (Money tab) | Amber shades by how much you spent that day, in quarters of your own spending days |

## 5. Data and order of work

- **Backups:** one JSON backup holds everything:
  - settings;
  - categories;
  - budgets (including rollover settings);
  - repeating entries;
  - expense entries;
  - habits and habit logs;
  - mood check-ins.

  Every record has an id, `updated_at` and a deleted marker, so restores and PC imports stay safe to repeat.
  Backups are saved to **iCloud Drive → KhangJournal → Data**.
- **Schema number:** each milestone that adds a kind of data raises it. Older backups always still import.

| Milestone | Content |
|---|---|
| **M1** | Tab bar + **Today** (money part) + **Money** tab: quick entry, the 12 categories with Need/Want, summary panel with 50/30/20 bars, budgets with warnings and rollover, the 50/30/20 helper, **repeating entries (salary, rent, subscriptions)**, Settings, backup/restore |
| **M2** | **Habits** tab + its part of Today: daily (default) and other types, Skip, streaks, the GitHub grid, the Jogging starter habit |
| **M3** | **Mood** tab + its part of Today: 5-face check-in, tags, the mood grid, insights |
| **M4** | **Later (phone first):** PC app: import from `KhangJournal\Data`, reports for all three |
| **M5** | **Done in 0.3.0:** app lock, wallets/transfers, spending habits, cross insights, CSV export, automatic categories. **Still later:** photos, the PC app (M4), automatic sync |

---

## 6. Research behind these choices

- **Summary first.** A budget screen should answer "how much can I still spend?" first. YNAB is built around "left to spend"; Monarch adds a month-in-review; Copilot is praised for a clean, fast layout. Amounts use fixed-width digits so they line up.
- **50/30/20** splits income into 50 % Needs, 30 % Wants and 20 % Savings. Its strength is simplicity. The split is a starting point and can be changed, especially where living costs are high.
- **Vietnamese money apps** (Money Lover, MISA) come with a fixed set of income and expense categories, and you can add, edit or hide them. Gifts covers what they call Hiếu hỉ.
- **Habit apps:**
  - Streaks is the top pick for iPhone users: simple, streak-based.
  - Loop keeps data on the device with no account, as this app does.
  - In the best-known study of habit forming (Lally et al., 2010), it took a median of 66 days, and missing one occasional day didn't noticeably matter. That's why **Skip** keeps the streak.
- **Mood:** Daylio's quick flow is a 5-point face scale, then optional activity tags, plus a Year in Pixels view. KhangJournal keeps the faces and tags and drops the note.

**Sources**
- NerdWallet, [The Best Budget Apps for 2026](https://www.nerdwallet.com/finance/learn/best-budget-apps)
- Engadget, [The best budgeting apps for 2026](https://www.engadget.com/best-budgeting-apps-120036303.html)
- Kiplinger, [Best Budgeting Apps for 2026](https://www.kiplinger.com/personal-finance/how-to-save-money/best-budgeting-apps)
- brainy.ink, [Expense tracker app design](https://brainy.ink/paper/expense-tracker-app-design)
- screensdesign.com, [Budget app dashboard design](https://screensdesign.com/articles/budget-app-dashboard-design/)
- Chase, [50/30/20 budget rule](https://www.chase.com/personal/banking/education/budgeting-saving/50-20-30-budget-rule)
- Experian, [What is the 50/30/20 rule](https://experian.com/blogs/ask-experian/what-is-the-50-30-20-rule)
- Chime, [50/30/20 budget rule](https://www.chime.com/blog/50-30-20-budget-rule/)
- Money Lover help center, [categories](https://moneylover.zendesk.com/hc/en-us/articles/34045598720025)
- MISA Sổ Thu Chi, [App Store page](https://apps.apple.com/vn/app/s%E1%BB%95-thu-chi-misa-qu%E1%BA%A3n-l%C3%BD-ti%E1%BB%81n/id865818973?l=vi)
- MoMo blog, [Vietnamese expense apps compared](https://www.momo.vn/tai-chinh/blog/app-quan-ly-chi-tieu-5166)
- Reclaim.ai, [Habit tracker apps](https://reclaim.ai/blog/habit-tracker-apps)
- The Meaning Movement, [Best habit tracker apps 2026](https://themeaningmovement.com/habit-tracker-app/)
- Daylio, [App Store page](https://apps.apple.com/us/app/daylio-journal-mood-tracker/id1194023242) and [Wikipedia](https://en.wikipedia.org/wiki/Daylio)
- Lally et al. 2010, "How are habits formed", European Journal of Social Psychology. This is from my own knowledge of the paper; it wasn't in the search results.

**Evidence strength:** the app comparisons are blog and press roundups, some of them affiliate-funded, so they're only used for feature ideas. The layout advice comes from a few design write-ups rather than user studies, so it gets checked on your phone. The habit finding is from a peer-reviewed study.
