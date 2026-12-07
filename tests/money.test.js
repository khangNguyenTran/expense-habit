// node --test tests/money.test.js
const test = require("node:test");
const assert = require("node:assert");
const M = require("../docs/money.js");
const { starterCategories } = require("../docs/defaults.js");

const T = "2026-12-01T00:00:00Z";
let n = 0;
const ent = (date, amount, categoryId, extra = {}) => ({
  id: "e" + ++n, date, amount, currency: "VND", rate: 20000, categoryId,
  kind: categoryId === "income" ? "income" : "expense", updated_at: T, deleted: false, ...extra,
});
const bud = (categoryId, from, amount, currency = "VND") =>
  ({ id: categoryId + "@" + from, categoryId, from, amount, currency, updated_at: T, deleted: false });
const settings = { currency: "VND", rate: 20000, targets: { need: 50, want: 30, save: 20 } };

test("date helpers", () => {
  assert.strictEqual(M.addMonths("2026-12", 1), "2027-01");
  assert.strictEqual(M.addMonths("2026-01", -1), "2025-12");
  assert.strictEqual(M.daysInMonth("2027-02"), 28);
  assert.strictEqual(M.daysInMonth("2028-02"), 29);
  assert.strictEqual(M.addDays("2026-03-01", -1), "2026-02-28");
});

test("currency conversion uses the entry's own rate", () => {
  assert.strictEqual(M.entryValue({ amount: 10, currency: "SGD", rate: 19000 }, "VND", 20000), 190000);
  assert.strictEqual(M.entryValue({ amount: 200000, currency: "VND", rate: 20000 }, "SGD", 25000), 10);
});

test("budget in force is the newest one starting on or before the month", () => {
  const b = [bud("food", "2026-10", 3e6), bud("food", "2026-12", 4e6)];
  assert.strictEqual(M.budgetFor(b, "food", "2026-11").amount, 3e6);
  assert.strictEqual(M.budgetFor(b, "food", "2027-03").amount, 4e6);
  assert.strictEqual(M.budgetFor(b, "food", "2026-09"), null);
  assert.strictEqual(M.budgetFor([...b, bud("food", "2027-01", 0)], "food", "2027-02"), null); // 0 = removed
});

test("summary: left to spend, safe per day, pace, 50/30/20", () => {
  const categories = starterCategories(T, "2026-12").map((c) => ({ ...c, rollover: false }));
  const entries = [
    ent("2026-12-01", 25e6, "income"),
    ent("2026-12-02", 3e6, "food"),      // need
    ent("2026-12-03", 1e6, "shopping"),  // want
    ent("2026-12-05", 10, "food", { currency: "SGD", rate: 20000 }), // 200k need
  ];
  const calc = M.makeCalc({ entries, categories, budgets: [bud("__all", "2026-12", 12.4e6)], settings });
  const s = calc.summary("2026-12", "2026-12-06");
  assert.strictEqual(s.spent, 4.2e6);
  assert.strictEqual(s.left, 8.2e6);
  assert.strictEqual(s.daysLeft, 26);                       // 6th..31st
  assert.strictEqual(Math.round(s.safePerDay), Math.round(8.2e6 / 26));
  assert.strictEqual(s.pace.label, "Ahead of pace");        // 4.2tr vs 12.4tr*6/31 = 2.4tr
  assert.strictEqual(s.saved, 20.8e6);
  assert.strictEqual(s.groups.need.pct, 3.2e6 / 25e6 * 100);
  assert.strictEqual(s.groups.want.pct, 1e6 / 25e6 * 100);
  assert.ok(s.groups.ofIncome);
});

test("summary without an overall budget sums the category budgets", () => {
  const categories = starterCategories(T, "2026-12").map((c) => ({ ...c, rollover: false }));
  const entries = [ent("2026-12-02", 1e6, "food"), ent("2026-12-02", 5e5, "fun")];
  const calc = M.makeCalc({ entries, categories, budgets: [bud("food", "2026-12", 3e6)], settings });
  const s = calc.summary("2026-12", "2026-12-10");
  assert.strictEqual(s.budget, 3e6);
  assert.strictEqual(s.left, 2e6); // fun has no budget, so it isn't counted against food's
  const food = s.rows.find((r) => r.cat.id === "food");
  assert.strictEqual(food.pct, 1 / 3);
});

test("no budget at all: left is null, bars split spending", () => {
  const categories = starterCategories(T, "2026-12");
  const calc = M.makeCalc({ entries: [ent("2026-12-02", 3e5, "food"), ent("2026-12-02", 1e5, "fun")], categories, budgets: [], settings });
  const s = calc.summary("2026-12", "2026-12-10");
  assert.strictEqual(s.left, null);
  assert.strictEqual(s.groups.ofIncome, false);
  assert.strictEqual(s.groups.need.pct, 75);
});

test("rollover carries leftovers and overspending into later months", () => {
  const categories = starterCategories(T, "2026-10").map((c) =>
    c.id === "travel" ? { ...c, rollover: true, rolloverFrom: "2026-10" } : c);
  const entries = [ent("2026-10-05", 1e6, "travel"), ent("2026-11-05", 4e6, "travel")];
  const calc = M.makeCalc({ entries, categories, budgets: [bud("travel", "2026-10", 2e6)], settings });
  assert.deepStrictEqual(calc.available("travel", "2026-10"), { base: 2e6, carry: 0, total: 2e6 });
  assert.deepStrictEqual(calc.available("travel", "2026-11"), { base: 2e6, carry: 1e6, total: 3e6 });
  assert.deepStrictEqual(calc.available("travel", "2026-12"), { base: 2e6, carry: -1e6, total: 1e6 });
});

test("categories without rollover don't carry", () => {
  const categories = starterCategories(T, "2026-10").map((c) => ({ ...c, rollover: false }));
  const calc = M.makeCalc({ entries: [], categories, budgets: [bud("food", "2026-10", 2e6)], settings });
  assert.strictEqual(calc.available("food", "2026-11").carry, 0);
});

test("repeats: salary on its day, catch-up, short months, fixed ids", () => {
  const rule = { id: "sal", active: true, startMonth: "2026-11", day: 31, amount: 25e6, currency: "VND",
    note: "salary", categoryId: "income", kind: "income", deleted: false };
  const due = M.dueRepeats([rule], new Set(), "2027-02-28", 20000);
  assert.deepStrictEqual(due.map((e) => e.date), ["2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
  assert.deepStrictEqual(due.map((e) => e.id), ["rep-sal-2026-11", "rep-sal-2026-12", "rep-sal-2027-01", "rep-sal-2027-02"]);
  // already added (or deleted) months are skipped
  const again = M.dueRepeats([rule], new Set(due.map((e) => e.id)), "2027-02-28", 20000);
  assert.strictEqual(again.length, 0);
});

test("repeats: not before the day, not when stopped", () => {
  const rule = { id: "r", active: true, startMonth: "2026-12", day: 25, amount: 1, currency: "VND",
    categoryId: "income", kind: "income", deleted: false };
  assert.strictEqual(M.dueRepeats([rule], new Set(), "2026-12-24", 1).length, 0);
  assert.strictEqual(M.dueRepeats([rule], new Set(), "2026-12-25", 1).length, 1);
  assert.strictEqual(M.dueRepeats([{ ...rule, active: false }], new Set(), "2026-12-25", 1).length, 0);
});

test("50/30/20 helper spreads by last month's spending", () => {
  const categories = starterCategories(T, "2026-12");
  const last = new Map([["food", 3e6], ["commute", 1e6], ["fun", 1e6]]);
  const s = M.suggestBudgets(20e6, categories, last, { need: 50, want: 30, save: 20 }, "VND");
  assert.strictEqual(s.get("food"), 7.5e6);    // 10tr needs * 3/4
  assert.strictEqual(s.get("commute"), 2.5e6);
  assert.strictEqual(s.get("home"), 0);
  assert.strictEqual(s.get("fun"), 6e6);       // all of wants
  assert.ok(!s.has("income"));
});

test("this-month card", () => {
  const categories = starterCategories(T, "2026-12");
  const entries = [ent("2026-11-03", 2e6, "food"), ent("2026-12-03", 1e6, "food"), ent("2026-12-04", 2e6, "travel")];
  const c = M.makeCalc({ entries, categories, budgets: [], settings }).monthCard("2026-12");
  assert.strictEqual(c.top[0][0], "travel");
  assert.strictEqual(c.biggest.value, 2e6);
  assert.strictEqual(c.change, 0.5);
});

test("transfers are not spending or income", () => {
  const categories = starterCategories(T, "2026-12");
  const entries = [ent("2026-12-02", 1e6, "food"),
    { id: "tr", date: "2026-12-03", amount: 5e6, currency: "VND", rate: 20000, kind: "transfer", walletId: "bank",
      toWalletId: "sgd", toAmount: 250, toCurrency: "SGD", categoryId: null, updated_at: T, deleted: false }];
  const calc = M.makeCalc({ entries, categories, budgets: [], settings });
  const s = calc.summary("2026-12", "2026-12-05");
  assert.strictEqual(s.spent, 1e6);
  assert.strictEqual(s.income, 0);
  assert.strictEqual(calc.spentOn("2026-12-03"), 0);
  assert.strictEqual(calc.monthCard("2026-12").biggest.value, 1e6);
});

test("wallet balances, including a VND -> SGD exchange", () => {
  const wallets = [
    { id: "cash", currency: "VND", opening: 500000 },
    { id: "bank", currency: "VND", opening: 10e6 },
    { id: "sgd", currency: "SGD", opening: 0 },
  ];
  const entries = [
    ent("2026-12-01", 25e6, "income", { walletId: "bank" }),
    ent("2026-12-02", 45000, "food"),                                   // no wallet: the default (cash)
    ent("2026-12-02", 4, "food", { currency: "SGD", rate: 20000, walletId: "cash" }), // S$4 paid from a VND wallet
    { id: "tr", date: "2026-12-03", amount: 5e6, currency: "VND", rate: 20000, kind: "transfer", walletId: "bank",
      toWalletId: "sgd", toAmount: 245, toCurrency: "SGD", updated_at: T, deleted: false },
    { id: "gone", date: "2026-12-03", amount: 1e6, currency: "VND", kind: "expense", walletId: "bank", deleted: true },
  ];
  const b = M.walletBalances(wallets, entries, 20000, "cash");
  assert.strictEqual(b.get("cash"), 500000 - 45000 - 80000);
  assert.strictEqual(b.get("bank"), 10e6 + 25e6 - 5e6);
  assert.strictEqual(b.get("sgd"), 245);
});

test("daily spending by category", () => {
  const d = M.dailyByCategory([ent("2026-12-02", 1e5, "food"), ent("2026-12-02", 5e4, "food"), ent("2026-12-02", 25e6, "income")], "VND", 20000);
  assert.strictEqual(d.get("food@2026-12-02"), 150000);
  assert.strictEqual(d.has("income@2026-12-02"), false);
});

test("limits: automatic from the monthly budget, leaving out Travel and Gifts", () => {
  const categories = starterCategories(T, "2026-12").map((c) => ({ ...c, rollover: false }));
  const budgets = [bud("__all", "2026-12", 12.4e6), bud("travel", "2026-12", 2e6), bud("gifts", "2026-12", 1e6)];
  const entries = [ent("2026-12-07", 150000, "food"), ent("2026-12-07", 5e6, "travel"),   // Mon 7 Dec
    ent("2026-12-09", 300000, "fun"), ent("2026-12-06", 99000, "food")];                    // Sun 6 = last week
  const L = M.makeCalc({ entries, categories, budgets, settings }).limits("2026-12-09");    // Wednesday
  assert.strictEqual(L.month.limit, 9.4e6);                    // 12.4tr minus Travel 2tr and Gifts 1tr
  assert.strictEqual(L.day.limit, 9.4e6 / 31);
  assert.strictEqual(L.week.limit, 9.4e6 / 31 * 7);
  assert.strictEqual(L.day.spent, 300000);
  assert.strictEqual(L.week.spent, 450000);                    // Mon..Wed, the flight isn't counted
  assert.strictEqual(L.week.from, "2026-12-07");
  assert.strictEqual(L.month.spent, 549000);
});

test("limits: automatic without an overall budget uses the counted categories", () => {
  const categories = starterCategories(T, "2026-12").map((c) => ({ ...c, rollover: false }));
  const budgets = [bud("food", "2026-12", 3.1e6), bud("travel", "2026-12", 5e6)];
  const L = M.makeCalc({ entries: [], categories, budgets, settings }).limits("2026-12-09");
  assert.strictEqual(L.month.limit, 3.1e6);
  assert.strictEqual(L.day.limit, 100000);
});

test("limits: none without budgets; fixed numbers fill each other in", () => {
  const categories = starterCategories(T, "2026-12");
  const none = M.makeCalc({ entries: [], categories, budgets: [], settings }).limits("2026-12-09");
  assert.strictEqual(none.day.limit, null);
  assert.strictEqual(none.week.limit, null);
  const dayOnly = M.makeCalc({ entries: [], categories, budgets: [],
    settings: { ...settings, limits: { mode: "fixed", day: 200000, currency: "VND" } } }).limits("2026-12-09");
  assert.strictEqual(dayOnly.week.limit, 1.4e6);
  const weekOnly = M.makeCalc({ entries: [], categories, budgets: [],
    settings: { ...settings, limits: { mode: "fixed", week: 10, currency: "SGD" } } }).limits("2026-12-09");
  assert.strictEqual(weekOnly.week.limit, 200000);             // S$10 at 20,000
  assert.strictEqual(weekOnly.day.limit, 200000 / 7);
});

test("limits: your own list of left-out categories", () => {
  const categories = starterCategories(T, "2026-12");
  const entries = [ent("2026-12-09", 5e6, "travel"), ent("2026-12-09", 1e5, "food")];
  const L = M.makeCalc({ entries, categories, budgets: [],
    settings: { ...settings, limits: { mode: "fixed", day: 1, exclude: [] } } }).limits("2026-12-09");
  assert.strictEqual(L.day.spent, 5.1e6);                      // nothing left out
});

test("category budget per day, week and month", () => {
  const categories = starterCategories(T, "2026-12").map((c) => ({ ...c, rollover: false }));
  const entries = [ent("2026-12-07", 150000, "food"), ent("2026-12-09", 50000, "food"), ent("2026-11-30", 1e6, "food")];
  const c = M.makeCalc({ entries, categories, budgets: [bud("food", "2026-12", 3.1e6)], settings });
  const pick = (p) => c.categoryPeriod(p, "2026-12-09").find((r) => r.cat.id === "food");
  assert.deepStrictEqual(pick("day"), { cat: pick("day").cat, budget: 100000, spent: 50000 });
  assert.strictEqual(pick("week").budget, 700000);
  assert.strictEqual(pick("week").spent, 200000);              // Mon 7 .. Sun 13
  assert.strictEqual(pick("month").budget, 3.1e6);
  assert.strictEqual(pick("month").spent, 200000);
});

test("weeks start on Monday", () => {
  assert.strictEqual(M.weekMonday("2026-12-06"), "2026-11-30");  // Sunday
  assert.strictEqual(M.weekMonday("2026-12-07"), "2026-12-07");  // Monday
});

test("0.6.0 rate tables: three currencies, old entries, a later change of main currency", () => {
  const fx = { SGD: 1, VND: 19500, USD: 0.75 };
  assert.strictEqual(M.convert(3, "USD", "SGD", fx), 4);
  assert.strictEqual(M.convert(39000, "VND", "SGD", fx), 2);
  assert.strictEqual(Math.round(M.convert(4, "SGD", "VND", fx)), 78000);
  // an old entry only kept VND per SGD: that pair comes from it, USD from today's table
  const old = { amount: 40000, currency: "VND", rate: 20000 };
  assert.strictEqual(M.entryValue(old, "SGD", fx), 2);
  assert.strictEqual(M.entryValue(old, "USD", fx), 1.5);
  // a new entry keeps its own table, whatever the main currency is later
  const e = { amount: 10, currency: "USD", fx: { SGD: 1, VND: 19500, USD: 0.8 } };
  assert.strictEqual(M.entryValue(e, "SGD", fx), 12.5);
  assert.strictEqual(M.entryValue(e, "VND", { SGD: 1, VND: 25000, USD: 1 }), 243750);
  // no rate typed yet for a currency: left as it is rather than NaN
  assert.strictEqual(M.convert(5, "USD", "SGD", { SGD: 1, VND: 19500 }), 5);
  // repeats write the table, not the old number
  const [due] = M.dueRepeats([{ id: "r", active: true, startMonth: "2026-12", day: 1, amount: 5, currency: "USD", note: "x", categoryId: "subs", kind: "expense" }],
    new Set(), "2026-12-02", fx);
  assert.deepStrictEqual(due.fx, fx);
});
