// Money maths, shared by the phone and the Node tests. No DOM, no storage.
// Dates are local "YYYY-MM-DD" strings, months are "YYYY-MM".
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");

  function localDate(d = new Date()) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function addDays(date, n) {
    const [y, m, d] = date.split("-").map(Number);
    return localDate(new Date(y, m - 1, d + n));
  }
  const monthOf = (date) => date.slice(0, 7);
  function addMonths(month, n) {
    let [y, m] = month.split("-").map(Number);
    m += n;
    y += Math.floor((m - 1) / 12);
    m = (((m - 1) % 12) + 12) % 12 + 1;
    return y + "-" + pad(m);
  }
  function daysInMonth(month) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m, 0).getDate();
  }

  // rate = how many VND one SGD buys.
  function convert(amount, from, to, rate) {
    if (from === to) return amount;
    return from === "SGD" ? amount * rate : amount / rate;
  }
  const entryValue = (e, cur, rate) => convert(e.amount, e.currency, cur, e.rate || rate);

  const live = (list) => list.filter((r) => !r.deleted);

  // The budget record in force for a category in a month: the newest one starting on or before it.
  function budgetFor(budgets, categoryId, month) {
    let best = null;
    for (const b of budgets) {
      if (b.deleted || b.categoryId !== categoryId || b.from > month) continue;
      if (!best || b.from > best.from) best = b;
    }
    return best && best.amount > 0 ? best : null;
  }

  // ctx = { entries, categories, budgets, settings: { currency, rate, targets } }
  function makeCalc(ctx) {
    const { currency: cur, rate } = ctx.settings;
    const cats = new Map(live(ctx.categories).map((c) => [c.id, c]));
    const byMonth = new Map();
    for (const e of live(ctx.entries)) {
      const m = monthOf(e.date);
      if (!byMonth.has(m)) byMonth.set(m, []);
      byMonth.get(m).push(e);
    }
    const spentCache = new Map();

    // Totals for one month, in the default currency.
    function totals(month) {
      if (spentCache.has(month)) return spentCache.get(month);
      const t = { income: 0, spent: 0, need: 0, want: 0, byCat: new Map() };
      for (const e of byMonth.get(month) || []) {
        if (e.kind === "transfer") continue; // moving money between wallets isn't spending
        const v = entryValue(e, cur, rate);
        if (e.kind === "income") { t.income += v; continue; }
        t.spent += v;
        t.byCat.set(e.categoryId, (t.byCat.get(e.categoryId) || 0) + v);
        const g = cats.get(e.categoryId)?.group;
        if (g === "need") t.need += v; else t.want += v;
      }
      spentCache.set(month, t);
      return t;
    }

    const baseBudget = (id, month) => {
      const b = budgetFor(ctx.budgets, id, month);
      return b ? convert(b.amount, b.currency, cur, rate) : 0;
    };

    // Budget available for a category this month: its base budget plus what rolled over.
    const availCache = new Map();
    function available(id, month) {
      const key = id + "@" + month;
      if (availCache.has(key)) return availCache.get(key);
      const base = baseBudget(id, month);
      let carry = 0;
      const c = cats.get(id);
      if (c && c.rollover && c.rolloverFrom && month > c.rolloverFrom) {
        const prev = addMonths(month, -1);
        carry = available(id, prev).total - (totals(prev).byCat.get(id) || 0);
      }
      const r = { base, carry, total: base + carry };
      availCache.set(key, r);
      return r;
    }

    function categoryRows(month) {
      const t = totals(month);
      return live(ctx.categories)
        .filter((c) => c.group !== "income" && !c.hidden)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((c) => {
          const a = available(c.id, month);
          const spent = t.byCat.get(c.id) || 0;
          const budgeted = a.base > 0 || a.carry !== 0;
          return { cat: c, spent, base: a.base, carry: a.carry, available: a.total, budgeted,
            pct: budgeted && a.total > 0 ? spent / a.total : budgeted && spent > 0 ? Infinity : 0 };
        });
    }

    // Everything the summary panel shows. `today` decides "safe per day" and pace.
    function summary(month, today) {
      const t = totals(month);
      const rows = categoryRows(month);
      const overall = baseBudget("__all", month);
      let budget = null, against = 0;
      if (overall > 0) {
        budget = overall + rows.reduce((s, r) => s + (r.cat.rollover ? r.carry : 0), 0);
        against = t.spent;
      } else if (rows.some((r) => r.budgeted)) {
        budget = rows.filter((r) => r.budgeted).reduce((s, r) => s + r.available, 0);
        against = rows.filter((r) => r.budgeted).reduce((s, r) => s + r.spent, 0);
      }
      const dim = daysInMonth(month);
      const nowMonth = monthOf(today);
      let daysLeft = 0, dayN = 0;
      if (month === nowMonth) { dayN = Number(today.slice(8)); daysLeft = dim - dayN + 1; }
      else if (month > nowMonth) daysLeft = dim;
      const left = budget === null ? null : budget - against;
      const safePerDay = left !== null && daysLeft > 0 ? Math.max(0, left) / daysLeft : null;
      let pace = null;
      if (budget > 0 && month === nowMonth) {
        const ratio = against / (budget * dayN / dim);
        pace = { ratio, label: ratio > 1.1 ? "Ahead of pace" : ratio < 0.9 ? "Under pace" : "On track", dayN, dim };
      }
      const saved = t.income - t.spent;
      const tg = ctx.settings.targets || { need: 50, want: 30, save: 20 };
      const base = t.income > 0 ? t.income : t.spent;
      const share = (v) => (base > 0 ? (v / base) * 100 : 0);
      const groups = {
        ofIncome: t.income > 0,
        need: { value: t.need, pct: share(t.need), target: tg.need },
        want: { value: t.want, pct: share(t.want), target: tg.want },
        save: { value: Math.max(0, saved), pct: t.income > 0 ? share(Math.max(0, saved)) : 0, target: tg.save },
      };
      return { month, income: t.income, spent: t.spent, saved,
        savingsRate: t.income > 0 ? saved / t.income : null,
        budget, against, left, safePerDay, pace, groups, rows, daysLeft };
    }

    // "This month" card: top categories, biggest expense, change from last month.
    function monthCard(month) {
      const t = totals(month);
      const prev = totals(addMonths(month, -1));
      const top = [...t.byCat.entries()].sort((a, b) => b[1] - a[1]);
      let biggest = null;
      for (const e of byMonth.get(month) || []) {
        if (e.kind !== "expense") continue;
        const v = entryValue(e, cur, rate);
        if (!biggest || v > biggest.value) biggest = { entry: e, value: v };
      }
      return { top, biggest, spent: t.spent, prevSpent: prev.spent,
        change: prev.spent > 0 ? (t.spent - prev.spent) / prev.spent : null };
    }

    const spentOn = (date) => live(ctx.entries)
      .filter((e) => e.date === date && e.kind === "expense")
      .reduce((s, e) => s + entryValue(e, cur, rate), 0);

    return { totals, available, categoryRows, summary, monthCard, spentOn };
  }

  // Entries that repeating rules owe up to `today`. Each gets a fixed id per month,
  // so a month that already exists (even deleted) is never added again.
  function dueRepeats(repeats, existingIds, today, rate) {
    const out = [];
    for (const r of repeats) {
      if (r.deleted || !r.active) continue;
      let m = r.startMonth;
      for (let guard = 0; m <= monthOf(today) && guard < 600; guard++, m = addMonths(m, 1)) {
        const date = m + "-" + pad(Math.min(r.day, daysInMonth(m)));
        if (date > today) break;
        const id = "rep-" + r.id + "-" + m;
        if (existingIds.has(id)) continue;
        out.push({ id, date, amount: r.amount, currency: r.currency, rate, note: r.note,
          categoryId: r.categoryId, kind: r.kind, repeatId: r.id });
      }
    }
    return out;
  }

  // Balance of each wallet in its own currency. Entries without a wallet belong to `defaultId`.
  // A transfer takes `amount` out of walletId and puts `toAmount` (in toCurrency) into toWalletId.
  function walletBalances(wallets, entries, rate, defaultId) {
    const ws = new Map(live(wallets).map((w) => [w.id, w]));
    const bal = new Map([...ws.values()].map((w) => [w.id, w.opening || 0]));
    const add = (id, amount, currency, r) => {
      const w = ws.get(id);
      if (w) bal.set(id, bal.get(id) + convert(amount, currency, w.currency, r));
    };
    for (const e of live(entries)) {
      const r = e.rate || rate, from = e.walletId || defaultId;
      if (e.kind === "income") add(from, e.amount, e.currency, r);
      else if (e.kind === "transfer") {
        add(from, -e.amount, e.currency, r);
        add(e.toWalletId, e.toAmount ?? e.amount, e.toCurrency || e.currency, r);
      } else add(from, -e.amount, e.currency, r);
    }
    return bal;
  }

  // Money spent per category per day, in one currency: Map "categoryId@date" -> amount. Feeds spending habits.
  function dailyByCategory(entries, cur, rate) {
    const out = new Map();
    for (const e of live(entries)) {
      if (e.kind !== "expense") continue;
      const k = e.categoryId + "@" + e.date;
      out.set(k, (out.get(k) || 0) + entryValue(e, cur, rate));
    }
    return out;
  }

  // 50/30/20 helper: split income into Need and Want budgets, each spread by last month's spending.
  function suggestBudgets(income, categories, lastMonthByCat, targets, currency) {
    const step = currency === "VND" ? 10000 : 1;
    const out = new Map();
    for (const group of ["need", "want"]) {
      const cs = live(categories).filter((c) => c.group === group && !c.hidden);
      const pot = income * (targets[group] / 100);
      const spent = cs.reduce((s, c) => s + (lastMonthByCat.get(c.id) || 0), 0);
      for (const c of cs) {
        const share = spent > 0 ? (lastMonthByCat.get(c.id) || 0) / spent : 1 / cs.length;
        out.set(c.id, Math.round((pot * share) / step) * step);
      }
    }
    return out;
  }

  const api = { localDate, addDays, monthOf, addMonths, daysInMonth, convert, entryValue,
    budgetFor, makeCalc, dueRepeats, suggestBudgets, walletBalances, dailyByCategory };
  if (typeof module !== "undefined") module.exports = api;
  else root.Money = api;
})(this);
