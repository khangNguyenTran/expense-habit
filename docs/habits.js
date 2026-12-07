// Habit maths and the week grid, shared by the phone and the Node tests. No DOM, no storage.
// Weeks start on Monday. Weekdays are 1 (Mon) … 7 (Sun).
(function (root) {
  const M = typeof module !== "undefined" ? require("./money.js") : root.Money;

  function weekday(date) {
    const [y, m, d] = date.split("-").map(Number);
    const w = new Date(y, m - 1, d).getDay();
    return w === 0 ? 7 : w;
  }
  const weekStart = (date) => M.addDays(date, 1 - weekday(date));

  // Columns of 7 dates (Mon…Sun), oldest first, the last column holding `today`.
  function gridColumns(today, weeks) {
    const first = M.addDays(weekStart(today), -7 * (weeks - 1));
    const cols = [];
    for (let w = 0; w < weeks; w++) {
      const col = [];
      for (let i = 0; i < 7; i++) col.push(M.addDays(first, w * 7 + i));
      cols.push(col);
    }
    return cols;
  }

  const logKey = (habitId, date) => habitId + "@" + date;

  // Spending habits ("No eating out") are judged from money entries, not ticks.
  // spend(categoryId, date) returns that day's spending in the category.
  let spend = () => 0;
  const useSpending = (fn) => { spend = fn; };
  const logOf = (logs, h, date) => {
    const l = logs.get(logKey(h.id, date));
    return l && !l.deleted ? l : null;
  };

  function isDue(h, date) {
    if (date < h.start) return false;
    if (h.type === "days") return (h.days || []).includes(weekday(date));
    return true;
  }

  // What one habit looks like on one day:
  // done · partial (count habits, with f = fraction) · skip · slip (quit habits) · missed ·
  // pending (today, not done yet) · open (weekly habits: any day may count) · off (not scheduled) · future
  function dayState(h, logs, date, today) {
    if (date > today) return { s: "future" };
    if (date < h.start) return { s: "off" };
    const l = logOf(logs, h, date);
    if (l?.status === "skip") return { s: "skip" };
    if (h.type === "quit") return l?.status === "slip" ? { s: "slip" } : { s: "done" };
    if (h.type === "money") return spend(h.categoryId, date) > (h.max || 0) ? { s: "slip" } : { s: "done" };
    // Number habits: a value per day. With a goal ("at least 7" / "at most 70") it's done when the goal is met;
    // a value that misses the goal shows as half done. No goal: any value counts as done.
    if (h.type === "number") {
      const v = l?.value;
      if (v === undefined || v === null || v === "") return { s: date === today ? "pending" : "missed" };
      if (!h.goal) return { s: "done" };
      const ok = h.dir === "max" ? v <= h.goal : v >= h.goal;
      return ok ? { s: "done" } : { s: "partial", f: 0.5 };
    }
    if (!isDue(h, date)) return { s: "off" };
    if (h.type === "count") {
      const c = l?.count || 0, t = h.target || 1;
      if (c >= t) return { s: "done" };
      if (c > 0) return { s: "partial", f: c / t };
      return { s: date === today ? "pending" : "missed" };
    }
    if (l?.status === "done") return { s: "done" };
    if (h.type === "weekly") return { s: "open" };
    return { s: date === today ? "pending" : "missed" };
  }

  const doneInWeek = (h, logs, monday, today) => {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = M.addDays(monday, i);
      if (d > today) break;
      if (logOf(logs, h, d)?.status === "done") n++;
    }
    return n;
  };

  // Current streak. Skips and unscheduled days don't break it; today doesn't break it until it's over.
  // Weekly habits count weeks in a row that reached their N.
  function streak(h, logs, today) {
    if (h.type === "weekly") {
      let n = 0;
      for (let mon = weekStart(today), g = 0; g < 600; g++, mon = M.addDays(mon, -7)) {
        if (M.addDays(mon, 6) < h.start) break;
        const got = doneInWeek(h, logs, mon, today);
        if (got >= (h.perWeek || 1)) n++;
        else if (mon !== weekStart(today)) break;
      }
      return { n, unit: "weeks" };
    }
    let n = 0;
    for (let d = today, g = 0; d >= h.start && g < 4000; g++, d = M.addDays(d, -1)) {
      const s = dayState(h, logs, d, today).s;
      if (s === "done") n++;
      else if (s === "off" || s === "skip" || s === "pending" || (s === "partial" && d === today)) continue;
      else break;
    }
    return { n, unit: h.type === "days" ? "times" : "days" };
  }

  // Longest streak since the habit started.
  function bestStreak(h, logs, today) {
    let best = 0, run = 0;
    if (h.type === "weekly") {
      for (let mon = weekStart(h.start), g = 0; mon <= today && g < 600; g++, mon = M.addDays(mon, 7)) {
        const got = doneInWeek(h, logs, mon, today);
        if (got >= (h.perWeek || 1)) best = Math.max(best, ++run);
        else if (mon !== weekStart(today)) run = 0;
      }
      return best;
    }
    for (let d = h.start, g = 0; d <= today && g < 4000; g++, d = M.addDays(d, 1)) {
      const s = dayState(h, logs, d, today).s;
      if (s === "done") best = Math.max(best, ++run);
      else if (s === "missed" || s === "slip" || s === "partial" && d !== today) run = 0;
    }
    return best;
  }

  // Share of scheduled days (or weeks) done between `from` and today. Skips don't count either way.
  function completion(h, logs, from, today) {
    let due = 0, done = 0;
    const start = from > h.start ? from : h.start;
    if (h.type === "weekly") {
      for (let mon = weekStart(start), g = 0; mon <= today && g < 600; g++, mon = M.addDays(mon, 7)) {
        const ok = doneInWeek(h, logs, mon, today) >= (h.perWeek || 1);
        if (mon === weekStart(today) && !ok) continue;
        due++;
        if (ok) done++;
      }
    } else {
      for (let d = start, g = 0; d <= today && g < 4000; g++, d = M.addDays(d, 1)) {
        const s = dayState(h, logs, d, today).s;
        if (s === "done") { due++; done++; } else if (s === "missed" || s === "slip" || s === "partial") due++;
      }
    }
    return due ? done / due : null;
  }

  // How much of one day's habits got done, 0…1, or null when nothing was due. Used by the all-habits grid.
  function dayScore(habits, logs, date, today) {
    let due = 0, done = 0;
    for (const h of habits) {
      if (h.deleted) continue;
      const st = dayState(h, logs, date, today);
      if (st.s === "done") { due++; done++; }
      else if (st.s === "partial") { due++; done += st.f; }
      else if (st.s === "missed" || st.s === "slip" || st.s === "pending") due++;
    }
    return due ? done / due : null;
  }

  // Next scheduled day after today, for "Not today" rows.
  function nextDue(h, today) {
    for (let i = 1; i <= 7; i++) {
      const d = M.addDays(today, i);
      if (isDue(h, d)) return d;
    }
    return null;
  }

  const api = { weekday, weekStart, gridColumns, logKey, logOf, isDue, dayState, streak, bestStreak,
    completion, dayScore, nextDue, doneInWeek, useSpending };
  if (typeof module !== "undefined") module.exports = api;
  else root.Habits = api;
})(this);
