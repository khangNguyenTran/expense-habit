// Mood maths, shared by the phone and the Node tests. Levels are 1 (😞 Awful) … 5 (😄 Great).
(function (root) {
  const M = typeof module !== "undefined" ? require("./money.js") : root.Money;
  const H = typeof module !== "undefined" ? require("./habits.js") : root.Habits;

  const FACES = ["😞", "🙁", "😐", "🙂", "😄"];
  const NAMES = ["Awful", "Bad", "Okay", "Good", "Great"];

  // date -> average level of that day's check-ins
  function dayAverages(moods) {
    const sum = new Map();
    for (const m of moods) {
      if (m.deleted) continue;
      const s = sum.get(m.date) || [0, 0];
      s[0] += m.level; s[1]++;
      sum.set(m.date, s);
    }
    return new Map([...sum].map(([d, [t, n]]) => [d, t / n]));
  }

  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  // Average mood on days with vs without something (a tag, a habit done). Needs 2+ days on each side.
  function withWithout(days, hasIt) {
    const yes = [], no = [];
    for (const [d, v] of days) (hasIt(d) ? yes : no).push(v);
    if (yes.length < 2 || no.length < 2) return null;
    return { with: avg(yes), without: avg(no), days: yes.length };
  }

  // ctx = { moods, tags: [{id, label}], habits, logs (Map), today }
  function insights(ctx) {
    const days = dayAverages(ctx.moods);
    const from30 = M.addDays(ctx.today, -29);
    const last30 = [...days].filter(([d]) => d >= from30 && d <= ctx.today);
    const counts = [0, 0, 0, 0, 0];
    for (const [, v] of last30) counts[Math.round(v) - 1]++;
    const byWd = [[], [], [], [], [], [], []];
    for (const [d, v] of days) byWd[H.weekday(d) - 1].push(v);

    const tagDays = new Map();
    for (const m of ctx.moods) {
      if (m.deleted) continue;
      for (const t of m.tags || []) {
        if (!tagDays.has(t)) tagDays.set(t, new Set());
        tagDays.get(t).add(m.date);
      }
    }
    const tags = [];
    for (const t of ctx.tags || []) {
      const set = tagDays.get(t.id);
      const r = set && withWithout(days, (d) => set.has(d));
      if (r) tags.push({ tag: t, ...r, diff: r.with - r.without });
    }
    tags.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

    const habits = [];
    for (const h of ctx.habits || []) {
      if (h.deleted) continue;
      const r = withWithout(days, (d) => H.dayState(h, ctx.logs, d, ctx.today).s === "done");
      if (r) habits.push({ habit: h, ...r, diff: r.with - r.without });
    }

    return {
      avg30: avg(last30.map(([, v]) => v)), days30: last30.length, counts,
      byWeekday: byWd.map(avg), tags, habits,
    };
  }

  // Average spending per day for each mood level. spentOn: Map date -> amount.
  function spendingByMood(moods, spentOn) {
    const buckets = [[], [], [], [], []];
    for (const [d, v] of dayAverages(moods)) buckets[Math.round(v) - 1].push(spentOn.get(d) || 0);
    return buckets.map(avg);
  }

  const api = { FACES, NAMES, dayAverages, insights, spendingByMood };
  if (typeof module !== "undefined") module.exports = api;
  else root.Mood = api;
})(this);
