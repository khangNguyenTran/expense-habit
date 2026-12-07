// Suggestions learned from your own entries: one-tap "usual" entries and likely subscriptions.
// Shared by the phone and the Node tests. No DOM, no storage.
(function (root) {
  const P = typeof module !== "undefined" ? require("./parse.js") : root.Parse;
  const M = typeof module !== "undefined" ? require("./money.js") : root.Money;

  // What you log most often (same note, amount, currency and category) in the last ~4 months, twice or more.
  function usualEntries(entries, today, max = 6) {
    const from = M.addDays(today, -120);
    const groups = new Map();
    for (const e of entries) {
      if (e.deleted || e.repeatId || !e.note || e.date < from || e.date > today) continue;
      if (e.kind !== "expense" && e.kind !== "income") continue;
      const key = [P.fold(e.note), e.amount, e.currency, e.categoryId].join("|");
      const g = groups.get(key) || { note: e.note, amount: e.amount, currency: e.currency, categoryId: e.categoryId,
        kind: e.kind, count: 0, last: "" };
      g.count++;
      if (e.date >= g.last) { g.last = e.date; g.note = e.note; }
      groups.set(key, g);
    }
    return [...groups.values()].filter((g) => g.count >= 2)
      .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, max);
  }

  // Likely subscriptions: the same note with a similar amount (within 15 %) in at least 2 of the last
  // 3 months, not already a repeating entry and not dismissed.
  function suggestRepeats(entries, repeats, today, dismissed = []) {
    const months = [0, -1, -2].map((n) => M.addMonths(M.monthOf(today), n));
    const known = new Set(repeats.filter((r) => !r.deleted).map((r) => P.fold(r.note || "")));
    const skip = new Set(dismissed.map((d) => P.fold(d)));
    const groups = new Map();
    for (const e of entries) {
      if (e.deleted || e.repeatId || e.kind !== "expense" || !e.note) continue;
      if (!months.includes(M.monthOf(e.date))) continue;
      const k = P.fold(e.note);
      if (known.has(k) || skip.has(k)) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    const out = [];
    for (const [k, es] of groups) {
      const inMonth = new Map();
      for (const e of es) inMonth.set(M.monthOf(e.date), e); // one per month (the latest wins)
      if (inMonth.size < 2 || es.length > inMonth.size) continue; // more than once in a month (coffee) isn't a subscription
      const amounts = [...inMonth.values()].map((e) => e.amount).sort((a, b) => a - b);
      const mid = amounts[Math.floor(amounts.length / 2)];
      if (amounts.some((a) => Math.abs(a - mid) > mid * 0.15)) continue;
      const latest = [...inMonth.values()].sort((a, b) => b.date.localeCompare(a.date))[0];
      out.push({ key: k, note: latest.note, amount: latest.amount, currency: latest.currency,
        categoryId: latest.categoryId, day: Number(latest.date.slice(8)), months: inMonth.size });
    }
    return out.sort((a, b) => b.amount - a.amount);
  }

  const api = { usualEntries, suggestRepeats };
  if (typeof module !== "undefined") module.exports = api;
  else root.Smart = api;
})(this);
