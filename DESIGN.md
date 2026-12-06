# KhangJournal — tab design (draft for review, 2026-12-06)

Status: **planning.** Nothing here is built yet. PLAN.md has the overall plan, platform and milestones. This file is the detailed design of the three tabs.
Each section ends with **questions for you**.

Research basis:
- **Budgets:** YNAB, Monarch, Copilot, Money Lover, MISA Sổ Thu Chi, and the 50/30/20 rule.
- **Habits:** Streaks, Loop Habit Tracker, Habitify.
- **Mood:** Daylio and How We Feel.

Sources are listed at the end.

---

## 0. App layout

A bottom tab bar, which is the standard iPhone pattern and reachable with your thumb:

```
┌─────────────────────────────┐
│  (tab content)              │
│                             │
├─────────────────────────────┤
│  💰 Money  ✅ Habits  🙂 Mood  ⚙️ │
└─────────────────────────────┘
```

- The app opens on the tab you used last.
- **⚙️ Settings** covers default currency, exchange rate, categories, budgets, Backup/Restore and "last backup".
- **Option:** a 🏠 Today tab that shows today's spending, habits and mood on one screen. See Q0.

---

## 1. Money tab

### 1.1 What the research says

- **People open a budget app to answer one question: "How much can I still spend?"** That number should be the first thing on the screen, with nothing covering it. A common mistake is a floating "+" button sitting on top of the figures.
- **The typical summary layout:** a month switcher at the top, summary cards, then a donut chart, then the category list.
  YNAB is built around a "left to spend" figure for each category. Monarch adds a month-in-review. Copilot is praised for being clean, fast and auto-categorising.
- **Numbers line up better in fixed-width digits** ("tabular figures"). The app will use them for all amounts.
- **50/30/20 rule:** income splits into 50 % Needs, 30 % Wants and 20 % Savings & debt.
  - Its strength is that it's simple to follow.
  - The percentages are only a starting point. Where living costs are high, needs often run above 50 %, and the split can be changed to fit.
  - It works best as three bars you can tap into the categories behind them.
- **Vietnamese apps** (Money Lover, MISA) come with a fixed set of income and expense categories, and you can add, edit or hide them.
  Groups specific to Vietnam include **Hiếu hỉ** (wedding and funeral gifts), Con cái (children) and Phát triển bản thân (self-development).

### 1.2 Summary panel (top of the Money tab)

```
┌─────────────────────────────────────┐
│   ‹   December 2026   ›        ₫|S$ │
│                                     │
│   Left to spend                     │
│   4.200.000 ₫                       │  ← biggest number on screen
│   ██████████████░░░░░░  65 %        │  ← spent vs overall budget
│   Spent 7.8tr of 12tr · 140k/day    │  ← safe daily amount
│   ● On track (day 6 of 31)          │  ← pace
│                                     │
│   Income  25tr   Spent 7.8tr        │
│   Saved   17.2tr (69 %)             │
│                                     │
│   Needs ███████░░░  48 % / 50 %     │  ← 50/30/20 bars (optional)
│   Wants █████░░░░░  27 % / 30 %     │
│   Save  ██████████  69 % / 20 % ✓   │
├─────────────────────────────────────┤
│  [ 45k pho                    Add ] │  ← quick entry, at thumb height
├─────────────────────────────────────┤
│  Today · 125.000 ₫                  │
│  🍜 Pho           45.000 ₫          │
│  ☕ Cà phê        35.000 ₫          │
│  🚕 Grab          45.000 ₫          │
└─────────────────────────────────────┘
```

| Item | How it's worked out |
|---|---|
| **Left to spend** | Overall monthly budget − spent this month, in the default currency. If no overall budget is set, it is the sum of the category budgets. |
| **Safe per day** | Left to spend ÷ days left in the month, counting today. |
| **Pace** | Spent so far ÷ the budget's share for the days so far. ±10 % shows "On track", more than +10 % shows "Ahead of pace", and below that shows "Under pace". |
| **Income / Spent / Saved** | Income − spent = saved, and saved ÷ income = the savings rate. |
| **50/30/20 bars** | Each category belongs to Needs, Wants or Savings. The bars show each group's share of the month's income against its target. You can change the targets (e.g. 60/20/20). |

**Tapping into it:**
- tap **Left to spend** → the budget list, one bar per category (amber at 80 %, red at 100 %, as planned);
- tap a **50/30/20 bar** → the categories in that group;
- tap a **category** → its entries this month, plus the change from last month (e.g. "+15 % vs Nov").

**Below Today, a "This month" card:**
- a donut chart by category;
- the top 3 categories;
- the biggest single expense;
- this month compared with last month.

### 1.3 Categories (starter list)

There are two levels: a **group** (Needs / Wants / Savings / Income) and the **category** you pick. Each category has an emoji, a Vietnamese and English name, and starter keywords for the auto-guess.

| Group | Category | Starter keywords (the auto-guess learns more as you use it) |
|---|---|---|
| **Needs** | 🛒 Đi chợ / Groceries | chợ, siêu thị, coop, winmart, ntuc, fairprice |
| | 🍜 Ăn uống / Meals | phở, bún, cơm, bánh mì, hawker, lunch |
| | 🏠 Nhà ở / Housing | thuê nhà, rent, sửa nhà |
| | 💡 Hóa đơn / Bills & utilities | điện, nước, wifi, internet, 4g, phone, gas |
| | 🚕 Đi lại / Transport | grab, xăng, gửi xe, taxi, mrt, bus, ez-link |
| | 🏥 Sức khỏe / Health | thuốc, bệnh viện, khám, nha sĩ, clinic |
| | 🛡️ Bảo hiểm / Insurance | bảo hiểm, insurance |
| | 👨‍👩‍👧 Gia đình / Family | bố mẹ, con, gửi nhà |
| | 🎓 Học tập / Education | sách, khóa học, học phí, course |
| **Wants** | ☕ Cà phê & đồ uống / Coffee & drinks | cà phê, cafe, trà sữa, kopi, starbucks |
| | 🍽️ Ăn ngoài / Eating out | nhà hàng, lẩu, nướng, buffet, restaurant |
| | 🛍️ Mua sắm / Shopping | shopee, lazada, quần áo, giày, uniqlo |
| | 🎮 Giải trí / Entertainment | phim, cgv, game, karaoke, concert |
| | ✈️ Du lịch / Travel | vé máy bay, khách sạn, hotel, airbnb |
| | 💇 Làm đẹp / Personal care | cắt tóc, spa, mỹ phẩm, gym |
| | 📱 Đăng ký / Subscriptions | netflix, spotify, icloud, youtube |
| | 🎁 Hiếu hỉ & quà / Gifts & occasions | đám cưới, đám ma, mừng, quà, lì xì |
| **Savings** | 💰 Tiết kiệm / Savings | gửi tiết kiệm, saving |
| | 📈 Đầu tư / Investment | cổ phiếu, chứng chỉ quỹ, vàng, crypto |
| | 💳 Trả nợ / Debt repayment | trả nợ, thẻ tín dụng, vay |
| **Income** | 💼 Lương / Salary | lương, salary |
| | 🎉 Thưởng / Bonus | thưởng, bonus, lì xì nhận |
| | 💵 Thu khác / Other income | bán, hoàn tiền, refund, lãi |
| — | ❓ Khác / Other | (catch-all, nothing assigned) |

- You can rename, re-group, add, hide and reorder categories.
- Hiding a category keeps its old entries.
- **Moving money** between your own accounts or currencies isn't spending. A ⇄ "Transfer" type that never counts in totals is planned for later, with wallets.

### 1.4 Budgets

- **Per-category monthly budgets plus an optional overall budget**, as already confirmed.
- **Optional 50/30/20 helper:** you enter your monthly income, and it suggests a split, e.g. 50 % of 25tr = 12.5tr for Needs, spread across the Needs categories by last month's spending. You then adjust the numbers.
- **Rollover (optional, per category):** money left over this month is added to next month's budget for that category, as in YNAB. It suits things that come and go, like Travel or Gifts.

### Questions for you (Money)
- **Q1. Category names:** Vietnamese, English, or both (as in the table)?
- **Q2. Is the starter list OK?** Add, remove or merge anything? For example, is a separate Coffee category worth it, or should it go into Eating out?
- **Q3. 50/30/20 bars:** show them on the summary, or keep the summary simpler?
- **Q4. Rollover:** wanted in M1, or later?

---

## 2. Habits tab

### 2.1 What the research says

- **Streaks** (iOS, a one-off purchase) is the top pick for Apple users: simple, with Health integration.
  **Loop** is free, keeps all data on the device and needs no account, much like this app.
  **Habitify** syncs across devices and is strong on trends.
- **Missing a day doesn't break a habit.** In the best-known study (Lally et al., 2010), automaticity took a median of **66 days** to form, ranging from 18 to 254. Missing one occasional day didn't noticeably affect it.
  So an all-or-nothing streak that resets to 0 is discouraging. Loop's answer is a **habit strength score** that dips a little after a miss instead of resetting.

### 2.2 Today screen

```
┌─────────────────────────────────────┐
│  Habits          Sun 6 Dec   3/5 ✓  │
│  M  T  W  T  F  S [S]               │  ← this week; tap a day to go back
├─────────────────────────────────────┤
│  MORNING                            │
│  ✅ Uống nước 💧        6 / 8   [+1] │  ← count habit
│  ✅ Đọc sách 15'           🔥 12    │  ← streak
│  EVENING                            │
│  ⬜ Gym                  2/3 this wk │  ← N per week
│  ⬜ Không trà sữa         🔥 4 days  │  ← "quit" habit
│  ⬜ Học tiếng Anh          ⏭ skip   │
└─────────────────────────────────────┘
```

- **Tap** to tick it off. **Long-press** to add a note or mark it **Skip** (a rest day, sick day or travel day).
- **Grouped by time of day:** Morning / Afternoon / Evening / Anytime, as in Streaks and Habitify.
- **Past days can be filled in** (this week by default) for when you forgot to log.

### 2.3 Habit types

| Type | Example | Done when… |
|---|---|---|
| **Daily yes/no** | Read 15 minutes | ticked |
| **Specific days** | English class Mon, Wed, Fri | ticked on those days; other days don't count |
| **N times per week/month** | Gym 3× a week | N ticks in the week |
| **Count with target** | 8 glasses of water | the count reaches the target |
| **Quit (avoid)** | No bubble tea | not marked as slipped; the tally counts days clean |

### 2.4 Progress, made forgiving

- **Streak:** the current and best streak. **A Skip doesn't break it**, and days a habit isn't scheduled are ignored.
- **Habit strength 0–100 %** (Loop-style): a done day raises it and a miss lowers it a little. One missed day after 3 weeks barely moves it, unlike a streak that drops to 0.
- **Habit detail screen:**
  - a calendar heatmap;
  - completion % for the week, month and year;
  - a weekly bar chart;
  - the best and current streak.
- **Archive** a habit to keep its history without showing it on Today.

### 2.5 Starter habits (optional, pick on first open)
- **Health:** drink water, sleep before 23:00, exercise, walk 8k steps.
- **Mind:** read, learn English, meditate, journal.
- **Money:** no bubble tea, cook at home, log every expense.

### Questions for you (Habits)
- **Q5. Habit types:** all five in M2, or start with daily + N per week + count?
- **Q6. Streak style:** both streak and strength %, or just one?
- **Q7. Your own habits:** which do you want to track first? I'll use them as the starter list.

---

## 3. Mood tab

### 3.1 What the research says

- **Daylio** popularised the quick flow: **pick a mood (5-point smiley scale) → pick activities → optional note.** It also offers a **Year in Pixels** mood map, weekly/monthly/yearly stats, reminders and a PIN lock.
  It's quick because one check-in takes a few seconds and needs no writing.
- **How We Feel** uses a "mood meter": you place your feeling by **energy** (high/low) and **pleasantness**. That gives you an emotion word ("stressed", "calm", "excited"), not just a score. It's richer, but takes more taps.

### 3.2 Check-in flow (about 5 seconds)

```
Step 1: How are you?          Step 2: What's going on? (optional, multi-tap)
┌───────────────────────┐     ┌─────────────────────────────────┐
│  😞   🙁   😐   🙂   😄  │     │ 😴 Sleep:  [Ngủ ngon] [Ngủ ít]   │
│ Awful Bad  Okay Good Great│ │ 👥 People: [Gia đình] [Bạn bè] [Người yêu] │
└───────────────────────┘     │ 💼 Work:   [Năng suất] [Áp lực] [OT] │
                              │ 💪 Health: [Tập thể dục] [Ốm]     │
Step 3: Note (optional)       │ 🌤 Other:  [Đi chơi] [Ở nhà] [Mưa] │
┌───────────────────────┐     │ Feelings:  [vui] [bình yên] [mệt] │
│ Hôm nay ...           │     │            [lo lắng] [buồn] [cáu] │
└───────────────────────┘     └─────────────────────────────────┘
```

- **Step 1 is the only required step.** Tapping a face saves straight away, and steps 2–3 can be filled in or skipped.
- **Several check-ins a day** are allowed. The day's colour is their average.
- **Feelings words** are a light version of How We Feel's emotion words: optional chips under the tags.
- **A day summary shows what happened that day**, pulled in automatically:
  - which habits you ticked;
  - how much you spent.

  You don't enter it twice, and it powers the insights.

### 3.3 Views

- **Year in pixels:** 12 columns × 31 rows, one square per day, coloured red → green by mood. Tap a square to open that day.
- **Month:** a mood line chart and the mood count ("Great × 9, Good × 12…").
- **Insights:**
  - average mood **with vs without** each tag ("Exercise days 4.1 vs 3.3");
  - mood by weekday;
  - tags that often appear together.
- **Journal:** all notes in a list with search, which is the "journal" part of the app.

### Questions for you (Mood)
- **Q8. Mood scale:** the 5 faces only, or 5 faces plus optional feelings words (as drawn)?
- **Q9. Tags:** is the list OK? Tell me any you'd add.
- **Q10. Photos in the journal:** wanted? They make backups much bigger, so I'd add them later (M5).

---

## 4. Data and backups

- **Backups:** one JSON backup holds everything:
  - settings;
  - categories;
  - budgets;
  - expense entries;
  - habits and habit logs;
  - mood check-ins.

  Every record has an id, `updated_at` and a deleted marker, so restores and PC imports stay safe to repeat.
- **Where backups go:** iCloud Drive → **KhangJournal → Data** (on the PC: `%USERPROFILE%\iCloudDrive\KhangJournal\Data`). The PC import reads that folder.
- **Schema number:** each milestone that adds a kind of data raises it (M1 → 2, M2 → 3, M3 → 4). Older backups always still import.

## 5. Order of work

| Milestone | Content |
|---|---|
| **M1** Money | Bottom tab bar, quick entry with categories and auto-guess, **summary panel**, budgets, Settings, backup/restore |
| **M2** Habits | Today screen, habit types, streak/strength, heatmap, detail screen |
| **M3** Mood | Check-in flow, tags, feelings, year in pixels, insights, journal list |
| **M4** PC app | Import from `KhangJournal\Data` and reports for all three tabs |
| **M5** Extras | App lock, photos, recurring expenses, wallets/transfers, mood ↔ habit ↔ money insights |

- **Q0. Today tab:** a 🏠 Today screen showing all three tabs at once (today's spending, habits left and the mood check-in), or keep just the three tabs?

---

## Sources

**Budget apps and the summary screen**
- NerdWallet, [The Best Budget Apps for 2026](https://www.nerdwallet.com/finance/learn/best-budget-apps)
- Engadget, [The best budgeting apps for 2026](https://www.engadget.com/best-budgeting-apps-120036303.html)
- Kiplinger, [Best Budgeting Apps for 2026](https://www.kiplinger.com/personal-finance/how-to-save-money/best-budgeting-apps)
- brainy.ink, [Expense tracker app design](https://brainy.ink/paper/expense-tracker-app-design) (design critique: the "how much can I still spend" question, tabular figures)
- screensdesign.com, [Budget app dashboard design](https://screensdesign.com/articles/budget-app-dashboard-design/) and [Tracking expenses flows](https://screensdesign.com/explore/flows/tracking-expenses/)

**50/30/20 rule**
- Chase, [50/30/20 budget rule](https://www.chase.com/personal/banking/education/budgeting-saving/50-20-30-budget-rule)
- Experian, [What is the 50/30/20 rule](https://experian.com/blogs/ask-experian/what-is-the-50-30-20-rule)
- Chime, [50/30/20 budget rule](https://www.chime.com/blog/50-30-20-budget-rule/)

**Vietnamese money apps**
- Money Lover help center, [categories](https://moneylover.zendesk.com/hc/en-us/articles/34045598720025)
- MISA Sổ Thu Chi, [App Store page](https://apps.apple.com/vn/app/s%E1%BB%95-thu-chi-misa-qu%E1%BA%A3n-l%C3%BD-ti%E1%BB%81n/id865818973?l=vi) and [MISA help center](https://helpmoneykeeper-editor.misa.vn/en/category/expenditure-management)
- MoMo blog, [comparison of Vietnamese expense apps 2026](https://www.momo.vn/tai-chinh/blog/app-quan-ly-chi-tieu-5166)

**Habit trackers**
- Reclaim.ai, [Habit tracker apps](https://reclaim.ai/blog/habit-tracker-apps)
- The Meaning Movement, [Best habit tracker apps 2026](https://themeaningmovement.com/habit-tracker-app/)
- Goals and Progress, [Habit tracking apps compared](https://goalsandprogress.com/best-habit-tracking-apps-comparison/)
- Lally et al. 2010, "How are habits formed", European Journal of Social Psychology (the 66-day median; one missed day didn't matter). This comes from my own knowledge of the paper, not this search.

**Mood trackers**
- Daylio, [App Store page](https://apps.apple.com/us/app/daylio-journal-mood-tracker/id1194023242) and [Wikipedia](https://en.wikipedia.org/wiki/Daylio)
- How We Feel's energy × pleasantness mood meter (comes from Yale's RULER approach). This is described from my own knowledge, not this search.

**Evidence strength:** the app comparisons are blog and press roundups, some of them affiliate-funded, so the rankings and prices aren't authoritative. That's fine here, because they're only used for feature ideas. The layout guidance comes from a few design write-ups rather than user studies, so it will be checked by using the app on your phone. The habit research is a peer-reviewed study.
