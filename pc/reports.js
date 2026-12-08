// Reports for the Windows app. It runs inside QuickJS next to the phone's own maths (parse.js, money.js,
// habits.js, mood.js, defaults.js), so the PC and the phone always agree.
// Python passes the database records and today's date in (QuickJS doesn't know the local time zone);
// everything comes back as plain JSON: no Maps, no Infinity. Python formats the numbers.
(function (root) {
  const M = root.Money, H = root.Habits, MO = root.Mood, D = root.Defaults, P = root.Parse;
  let S = null;

  const live = (xs) => xs.filter((x) => !x.deleted);
  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
  const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const pad = (n) => String(n).padStart(2, "0");
  const yearDays = (y) => { const out = []; for (let d = `${y}-01-01`; d <= `${y}-12-31`; d = M.addDays(d, 1)) out.push(d); return out; };

  // The phone's state, rebuilt from the database records.
  function load(stores) {
    const st = stores;
    const raw = live(st.settings || []).find((s) => s.id === "settings") || null;
    const settings = { currency: "VND", ...(raw || {}) };
    settings.fx = settings.fx || M.table(settings.rate);
    settings.targets = settings.targets || { need: 50, want: 30, save: 20 };
    const all = (k) => st[k] || [];
    S = {
      settings, raw, cur: settings.currency, fx: settings.fx,
      entries: all("entries"), categories: all("categories"), budgets: all("budgets"),
      habits: all("habits"), moods: all("moods"), wallets: all("wallets"), goals: all("goals"), debts: all("debts"),
      logs: new Map(all("habitlogs").map((l) => [l.id, l])),
    };
    S.cats = new Map(S.categories.map((c) => [c.id, c]));
    S.calc = M.makeCalc({ entries: S.entries, categories: S.categories, budgets: S.budgets, settings });
    const daily = M.dailyByCategory(S.entries, S.cur, S.fx);
    H.useSpending((catId, d) => daily.get(catId + "@" + d) || 0);
    const dates = live(S.entries).map((e) => e.date).concat(live(S.moods).map((m) => m.date)).sort();
    return { currency: S.cur, first: dates[0] || null, last: dates[dates.length - 1] || null,
      counts: { entries: live(S.entries).length, habits: live(S.habits).length, moods: live(S.moods).length } };
  }

  const cat = (id) => S.cats.get(id) || { id: "other", emoji: "❓", name: "Other", group: "want" };
  const value = (e) => M.entryValue(e, S.cur, S.fx);
  const walletName = (id) => (S.wallets.find((w) => w.id === id) || {}).name || "";
  const defaultWallet = () => S.settings.defaultWallet || (live(S.wallets)[0] || {}).id;

  // ---------- money ----------
  function money(month, today) {
    const s = S.calc.summary(month, today);
    const inMonth = live(S.entries).filter((e) => M.monthOf(e.date) === month);
    const split = {};
    for (const e of inMonth) {
      if (e.kind !== "expense" && e.kind !== "income") continue;
      const x = split[e.currency] || (split[e.currency] = { spent: 0, income: 0, count: 0 });
      x[e.kind === "income" ? "income" : "spent"] += e.amount;
      x.count++;
    }
    const notes = new Map();
    for (const e of inMonth.filter((x) => x.kind === "expense")) {
      const k = P.fold(e.note || cat(e.categoryId).name);
      const n = notes.get(k) || { note: e.note || cat(e.categoryId).name, total: 0, count: 0 };
      n.total += value(e); n.count++;
      notes.set(k, n);
    }
    const trend = [];
    for (let i = 11; i >= 0; i--) {
      const m = M.addMonths(month, -i), t = S.calc.totals(m);
      trend.push({ month: m, spent: t.spent, income: t.income });
    }
    return {
      month, currency: S.cur,
      income: s.income, spent: s.spent, saved: s.saved, savingsRate: num(s.savingsRate),
      budget: num(s.budget), left: num(s.left), safePerDay: num(s.safePerDay), daysLeft: s.daysLeft,
      pace: s.pace ? { label: s.pace.label, ratio: num(s.pace.ratio) } : null,
      groups: { ofIncome: s.groups.ofIncome, need: s.groups.need, want: s.groups.want, save: s.groups.save },
      rows: s.rows.map((r) => ({ id: r.cat.id, name: r.cat.name, emoji: r.cat.emoji, group: r.cat.group,
        spent: r.spent, base: r.base, carry: r.carry, available: r.available, budgeted: r.budgeted,
        over: r.pct === Infinity || (num(r.pct) || 0) > 1, pct: num(r.pct) })),
      split, trend,
      top: [...notes.values()].sort((a, b) => b.total - a.total).slice(0, 10),
    };
  }

  // Every entry, newest first, with its value in the main currency. Python filters and searches.
  function entries() {
    return live(S.entries).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || ""))
      .map((e) => {
        const tr = e.kind === "transfer", c = cat(e.categoryId);
        return { id: e.id, date: e.date, kind: e.kind || "expense", note: e.note || "",
          category: tr ? "" : e.kind === "goal" ? "Savings goal" : c.name, group: tr || e.kind === "goal" ? "" : c.group,
          amount: e.amount, currency: e.currency, value: tr ? null : value(e),
          wallet: walletName(e.walletId || defaultWallet()), toWallet: tr ? walletName(e.toWalletId) : "",
          toAmount: tr ? e.toAmount ?? e.amount : null, toCurrency: tr ? e.toCurrency || e.currency : null,
          repeat: !!e.repeatId };
      });
  }

  // Wallets, savings goals and who owes whom, all in the main currency.
  function balances(today) {
    const bal = M.walletBalances(S.wallets, S.entries, S.fx, defaultWallet());
    const inMain = (v, c) => M.convert(v, c, S.cur, S.fx);
    return {
      wallets: live(S.wallets).sort(byOrder).map((w) => ({ name: w.name, emoji: w.emoji, balance: inMain(bal.get(w.id) || 0, w.currency) })),
      goals: live(S.goals).sort(byOrder).map((g) => {
        const p = M.goalProgress({ ...g, currency: S.cur, target: inMain(g.target, g.currency) }, S.entries, S.fx, today);
        return { name: g.name, emoji: g.emoji, saved: p.saved, target: inMain(g.target, g.currency), pct: num(p.pct),
          perMonth: num(p.perMonth), monthsLeft: p.monthsLeft, done: p.done, by: g.by || "" };
      }),
      debts: live(S.debts).filter((d) => !d.settled).map((d) => ({ person: d.person, dir: d.dir, note: d.note || "",
        date: d.date || "", amount: inMain(d.amount, d.currency) })),
    };
  }

  // ---------- habits ----------
  function habits(today, year) {
    const hs = live(S.habits).sort(byOrder);
    const days = yearDays(year);
    const from30 = M.addDays(today, -29), yStart = `${year}-01-01`;
    return {
      habits: hs.map((h) => {
        const sk = H.streak(h, S.logs, today), best = H.bestStreak(h, S.logs, today);
        const values = h.type === "number"
          ? days.map((d) => { const l = H.logOf(S.logs, h, d); return l && l.value != null && l.value !== "" ? Number(l.value) : null; })
          : null;
        return { id: h.id, name: h.name, emoji: h.emoji, type: h.type, unit: h.unit || "", archived: !!h.archived,
          goal: h.goal ?? null, dir: h.dir || null, start: h.start,
          streak: sk.n, unit2: sk.unit, best,
          c30: num(H.completion(h, S.logs, from30, today)),
          cYear: yStart <= today ? num(H.completion(h, S.logs, yStart, today)) : null,
          cAll: num(H.completion(h, S.logs, h.start, today)),
          states: days.map((d) => { const s = H.dayState(h, S.logs, d, today); return s.s === "partial" ? "partial:" + (num(s.f) ?? 0.5) : s.s; }),
          values };
      }),
      // How much of each day's habits got done (0…1, null = nothing due): the all-habits heatmap.
      score: days.map((d) => num(H.dayScore(hs.filter((h) => !h.archived), S.logs, d, today))),
      days,
    };
  }

  // ---------- mood ----------
  function mood(today, year) {
    const ms = live(S.moods);
    const day = MO.dayAverages(ms);
    const tags = S.settings.moodTags || D.moodTags();
    const label = (id) => (tags.find((t) => t.id === id) || {}).label || id;
    const ins = MO.insights({ moods: ms, tags, habits: live(S.habits), logs: S.logs, today });
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const pre = `${year}-${pad(m)}`;
      const vs = [...day].filter(([d]) => d.startsWith(pre)).map(([, v]) => v);
      months.push({ month: pre, avg: avg(vs), days: vs.length });
    }
    // Average mood on the days each tag was used (all time), next to the days without it.
    const byTag = tags.map((t) => {
      const dates = new Set(ms.filter((m) => (m.tags || []).includes(t.id)).map((m) => m.date));
      const yes = [...day].filter(([d]) => dates.has(d)).map(([, v]) => v);
      const no = [...day].filter(([d]) => !dates.has(d)).map(([, v]) => v);
      return { label: t.label, days: yes.length, avg: avg(yes), without: avg(no) };
    }).filter((t) => t.days > 0).sort((a, b) => b.days - a.days);
    return {
      year, days: yearDays(year).map((d) => num(day.get(d) ?? null)),
      months, byTag,
      avg30: num(ins.avg30), days30: ins.days30, counts: ins.counts, byWeekday: ins.byWeekday.map(num),
      habitLinks: ins.habits.map((x) => ({ name: x.habit.name, with: x.with, without: x.without, days: x.days })),
      checkins: ms.slice().sort((a, b) => (b.date + (b.time || "")).localeCompare(a.date + (a.time || "")))
        .map((m) => ({ date: m.date, time: m.time || "", level: m.level, tags: (m.tags || []).map(label) })),
    };
  }

  // The phone's CSV export: money, and one row per day with mood and every habit.
  function csv(today) {
    const money = [["Date", "Type", "Category", "Need/Want", "Note", "Amount", "Currency", `Amount in ${S.cur}`, "Wallet", "To wallet", "Received", "Received currency"]];
    for (const e of entries().reverse()) {
      const tr = e.kind === "transfer";
      money.push([e.date, e.kind, e.category, e.group, e.note, e.amount, e.currency,
        tr ? "" : Math.round(e.value * 100) / 100, e.wallet, e.toWallet, tr ? e.toAmount : "", tr ? e.toCurrency : ""]);
    }
    const hs = S.habits.filter((h) => !h.deleted).sort(byOrder), ms = live(S.moods), avgs = MO.dayAverages(ms);
    const tags = S.settings.moodTags || D.moodTags();
    const label = (id) => (tags.find((t) => t.id === id) || {}).label;
    const dates = new Set([...avgs.keys(), ...[...S.logs.values()].filter((l) => !l.deleted).map((l) => l.date)]);
    const days = [["Date", "Mood (1-5)", "Mood tags", ...hs.map((h) => h.name)]];
    for (const d of [...dates].sort()) {
      const tg = new Set(ms.filter((m) => m.date === d).flatMap((m) => m.tags || []));
      days.push([d, avgs.has(d) ? Math.round(avgs.get(d) * 10) / 10 : "", [...tg].map(label).filter(Boolean).join(", "),
        ...hs.map((h) => {
          if (h.type === "number") return H.logOf(S.logs, h, d)?.value ?? "";
          const s = H.dayState(h, S.logs, d, today).s;
          return s === "off" || s === "future" ? "" : s;
        })]);
    }
    return { money, days };
  }

  // Settings tab: every wallet with its balance (main currency) and how many entries use it.
  function wallets() {
    const bal = M.walletBalances(S.wallets, S.entries, S.fx, defaultWallet());
    const def = defaultWallet();
    return live(S.wallets).sort(byOrder).map((w) => ({ id: w.id, name: w.name, isDefault: w.id === def,
      balance: M.convert(bal.get(w.id) || 0, w.currency, S.cur, S.fx),
      entries: live(S.entries).filter((e) => (e.walletId || def) === w.id || e.toWalletId === w.id).length }));
  }

  // One wallet into another, like the phone's Cash + Bank merge: its entries move over, transfers between the
  // two disappear (they'd be from a wallet to itself), its starting balance adds up, then it's deleted.
  // Returns the records to write; the caller stamps them.
  function mergeWallet(fromId, toId) {
    const from = live(S.wallets).find((w) => w.id === fromId), to = live(S.wallets).find((w) => w.id === toId);
    if (!from || !to || fromId === toId) throw new Error("Pick two different wallets");
    const def = defaultWallet(), out = { entries: [], wallets: [], settings: [] };
    for (const e of live(S.entries)) {
      const w = (e.walletId || def) === fromId ? toId : e.walletId;
      const tw = e.toWalletId === fromId ? toId : e.toWalletId;
      if (e.kind === "transfer" && (w || def) === tw) out.entries.push({ ...e, deleted: true });
      else if (w !== e.walletId || tw !== e.toWalletId) out.entries.push({ ...e, walletId: w, toWalletId: tw });
    }
    const opening = (to.opening || 0) + M.convert(from.opening || 0, from.currency, to.currency, S.fx);
    out.wallets.push({ ...to, opening: Math.round(opening * 100) / 100 }, { ...from, deleted: true });
    // the settings record exactly as stored, with only the default wallet changed
    if (S.raw && def === fromId) out.settings.push({ ...S.raw, defaultWallet: toId });
    return out;
  }

  const api = { load, money, entries, balances, habits, mood, csv, wallets, mergeWallet };
  // One door for Python: kjCall("money", '["2026-12","2026-12-07"]') -> JSON text.
  root.KJ = api;
  root.kjCall = (name, argsJson) => JSON.stringify(api[name](...JSON.parse(argsJson)));
})(globalThis);
