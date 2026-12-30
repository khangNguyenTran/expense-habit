// node --test tests/smart.test.js
const test = require("node:test");
const assert = require("node:assert");
const P = require("../docs/parse.js");
const M = require("../docs/money.js");
const Smart = require("../docs/smart.js");
const H = require("../docs/habits.js");
const Vault = require("../docs/vault.js");

test("spoken amounts (voice or dictation)", () => {
  const cases = [
    ["45 nghìn phở", "VND", 45000, "VND", "phở"],
    ["45 ngàn cà phê", "VND", 45000, "VND", "cà phê"],
    ["1 triệu 2 tiền nhà", "VND", 1200000, "VND", "tiền nhà"],
    ["1 triệu rưỡi điện thoại", "VND", 1500000, "VND", "điện thoại"],
    ["2 triệu", "VND", 2000000, "VND", ""],
    ["45 nghìn rưỡi bún", "VND", 45500, "VND", "bún"],
    ["5 đô kopi", "VND", 5, "SGD", "kopi"],
    ["12 dollars lunch", "VND", 12, "SGD", "lunch"],
    ["45 thousand pho", "SGD", 45000, "VND", "pho"],
    ["45.000 đồng bún", "SGD", 45000, "VND", "bún"],
    ["phở 45 nghìn", "VND", 45000, "VND", "phở"],
  ];
  for (const [text, cur, amount, currency, note] of cases) {
    const got = P.parseEntry(text, cur);
    assert.ok(got, text);
    assert.deepStrictEqual([got.amount, got.currency, got.note], [amount, currency, note], text);
  }
});

const e = (id, date, amount, note, categoryId = "food", extra = {}) =>
  ({ id, date, amount, currency: "VND", note, categoryId, kind: "expense", deleted: false, ...extra });

test("usual entries: the ones you log again and again", () => {
  const entries = [
    e("1", "2026-12-01", 45000, "Phở"), e("2", "2026-12-03", 45000, "phở"), e("3", "2026-12-05", 45000, "pho"),
    e("4", "2026-12-02", 60000, "grab", "commute"), e("5", "2026-12-04", 60000, "Grab", "commute"),
    e("6", "2026-12-04", 120000, "once"),                                   // only once
    e("7", "2026-07-01", 30000, "old"), e("8", "2026-07-02", 30000, "old"), // too long ago
    e("9", "2026-12-06", 45000, "pho", "food", { deleted: true }),
  ];
  const u = Smart.usualEntries(entries, "2026-12-07");
  assert.deepStrictEqual(u.map((x) => [x.note, x.amount, x.count]), [["pho", 45000, 3], ["Grab", 60000, 2]]);
});

test("subscriptions: same note and amount each month", () => {
  const entries = [
    e("n1", "2026-10-05", 260000, "Netflix", "subs"), e("n2", "2026-11-05", 260000, "netflix", "subs"),
    e("s1", "2026-11-10", 59000, "Spotify", "subs"), e("s2", "2026-12-10", 59000, "spotify", "subs"),
    e("c1", "2026-11-01", 35000, "cafe"), e("c2", "2026-11-02", 35000, "cafe"), e("c3", "2026-12-01", 35000, "cafe"), // daily habit
    e("r1", "2026-11-03", 3e6, "rent", "home"), e("r2", "2026-12-03", 4.5e6, "rent", "home"),                       // amount changed a lot
    e("g1", "2026-11-09", 100000, "gym", "health"), e("g2", "2026-12-09", 100000, "gym", "health"),
  ];
  const repeats = [{ note: "Gym", deleted: false }];
  const s = Smart.suggestRepeats(entries, repeats, "2026-12-07", ["spotify"]);
  assert.deepStrictEqual(s.map((x) => [x.note, x.amount, x.day]), [["netflix", 260000, 5]]);
});

test("savings goal progress", () => {
  const goal = { id: "jp", target: 30e6, currency: "VND", by: "2027-05" };
  const entries = [
    { id: "a", kind: "goal", goalId: "jp", amount: 10e6, currency: "VND", deleted: false },
    { id: "b", kind: "goal", goalId: "jp", amount: 100, currency: "SGD", rate: 20000, deleted: false },
    { id: "c", kind: "goal", goalId: "jp", amount: -1e6, currency: "VND", deleted: false },  // taken back
    { id: "d", kind: "goal", goalId: "other", amount: 5e6, currency: "VND", deleted: false },
  ];
  const g = M.goalProgress(goal, entries, 20000, "2026-12-07");
  assert.strictEqual(g.saved, 11e6);
  assert.strictEqual(g.left, 19e6);
  assert.strictEqual(g.monthsLeft, 6);            // Dec .. May
  assert.strictEqual(Math.round(g.perMonth), Math.round(19e6 / 6));
  assert.strictEqual(g.done, false);
});

test("goal money leaves the wallet but isn't spending", () => {
  const entries = [{ id: "a", kind: "goal", goalId: "jp", amount: 2e6, currency: "VND", walletId: "cash", date: "2026-12-05", deleted: false }];
  const b = M.walletBalances([{ id: "cash", currency: "VND", opening: 5e6 }], entries, 20000, "cash");
  assert.strictEqual(b.get("cash"), 3e6);
  const calc = M.makeCalc({ entries, categories: [], budgets: [], settings: { currency: "VND", rate: 20000 } });
  assert.strictEqual(calc.totals("2026-12").spent, 0);
  assert.strictEqual(calc.totals("2026-12").income, 0);
});

test("number habits: value per day, optional goal", () => {
  const sleep = { id: "sleep", type: "number", unit: "h", goal: 7, dir: "min", start: "2026-12-01" };
  const weight = { id: "w", type: "number", unit: "kg", goal: 70, dir: "max", start: "2026-12-01" };
  const steps = { id: "st", type: "number", unit: "steps", start: "2026-12-01" };
  const log = (h, date, value) => [H.logKey(h.id, date), { id: H.logKey(h.id, date), habitId: h.id, date, value, deleted: false }];
  const logs = new Map([log(sleep, "2026-12-01", 7.5), log(sleep, "2026-12-02", 6), log(weight, "2026-12-01", 69.5),
    log(weight, "2026-12-02", 71), log(steps, "2026-12-01", 3000)]);
  assert.strictEqual(H.dayState(sleep, logs, "2026-12-01", "2026-12-05").s, "done");
  assert.deepStrictEqual(H.dayState(sleep, logs, "2026-12-02", "2026-12-05"), { s: "partial", f: 0.5 });
  assert.strictEqual(H.dayState(sleep, logs, "2026-12-03", "2026-12-05").s, "missed");
  assert.strictEqual(H.dayState(sleep, logs, "2026-12-05", "2026-12-05").s, "pending");
  assert.strictEqual(H.dayState(weight, logs, "2026-12-01", "2026-12-05").s, "done");
  assert.strictEqual(H.dayState(weight, logs, "2026-12-02", "2026-12-05").s, "partial");
  assert.strictEqual(H.dayState(steps, logs, "2026-12-01", "2026-12-05").s, "done");
});

test("password backup: round trip, wrong password refused", async () => {
  const data = { app: "khangjournal", schema: 5, stores: { entries: [{ id: "x", note: "phở bò", amount: 45000 }] } };
  const locked = await Vault.lock(data, "correct horse 123");
  assert.ok(Vault.isLocked(locked));
  assert.ok(!JSON.stringify(locked).includes("phở"));   // nothing readable inside
  assert.deepStrictEqual(await Vault.unlock(JSON.parse(JSON.stringify(locked)), "correct horse 123"), data);
  await assert.rejects(() => Vault.unlock(locked, "wrong"), /Wrong password/);
});

test("mood tags come in Bad / Neutral / Good; tags saved before groups get one", () => {
  const D = require("../docs/defaults.js");
  const groups = Object.fromEntries(D.TAG_GROUPS.map((g) => [g, D.moodTags().filter((t) => t.group === g).map((t) => t.label)]));
  assert.ok(groups.bad.includes("Stressed") && groups.good.includes("Exercise") && groups.neutral.includes("Rain"));
  assert.strictEqual(D.tagGroup({ id: "slept-badly", label: "Slept badly" }), "bad");
  assert.strictEqual(D.tagGroup({ id: "x1", label: "Coffee" }), "neutral");
  assert.strictEqual(D.tagGroup({ id: "x1", label: "Coffee", group: "good" }), "good");
});

test("new starter tags are added once to a saved list, without duplicates", () => {
  const D = require("../docs/defaults.js");
  const g = (l) => D.moodTags().find((t) => t.label === l).group;
  assert.deepStrictEqual(["Got gift", "Relaxed"].map(g), ["good", "good"]);
  assert.deepStrictEqual(["Uncomfortable conversation", "Frustrated", "Annoyed", "Burned out"].map(g), ["bad", "bad", "bad", "bad"]);
  const saved = [{ id: "x1", label: "Coffee", group: "neutral" }, { id: "x2", label: "relaxed", group: "neutral" }];
  const upd = D.tagUpdates(saved);
  assert.deepStrictEqual(upd.slice(0, 2), saved);
  assert.deepStrictEqual(upd.slice(2).map((t) => t.label), ["Uncomfortable conversation", "Frustrated", "Annoyed", "Burned out", "Got gift"]);
  assert.strictEqual(D.tagUpdates(upd), null);
});
