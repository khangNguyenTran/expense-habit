// node --test tests/parse.test.js
const test = require("node:test");
const assert = require("node:assert");
const { parseAmount, parseEntry, guessCategory, buildHistory, walletFor, keywordFor, fold } = require("../docs/parse.js");
const { starterCategories } = require("../docs/defaults.js");

const amounts = [
  // input, selected currency, expected amount, expected currency
  ["45k", "VND", 45000, "VND"],
  ["45K", "VND", 45000, "VND"],
  ["2.5k", "VND", 2500, "VND"],
  ["1tr", "VND", 1000000, "VND"],
  ["1tr2", "VND", 1200000, "VND"],
  ["1tr25", "VND", 1250000, "VND"],
  ["1.5tr", "VND", 1500000, "VND"],
  ["1,5tr", "VND", 1500000, "VND"],
  ["2m", "VND", 2000000, "VND"],
  ["45000", "VND", 45000, "VND"],
  ["45.000", "VND", 45000, "VND"],
  ["45,000", "VND", 45000, "VND"],
  ["1 200 000", "VND", 1200000, "VND"],
  ["4.50", "SGD", 4.5, "SGD"],
  ["12", "SGD", 12, "SGD"],
  ["1,200.5", "SGD", 1200.5, "SGD"],
  ["45k", "SGD", 45000, "VND"], // k always means VND
];
for (const [input, cur, amount, currency] of amounts) {
  test(`amount ${input} (${cur})`, () => assert.deepStrictEqual(parseAmount(input, cur), { amount, currency }));
}

test("rejects non-amounts", () => {
  for (const bad of ["", "abc", "k", "45x", "tr2"]) assert.strictEqual(parseAmount(bad, "VND"), null, bad);
});

const entries = [
  // text, default currency, expected subset
  ["45k pho", "VND", { amount: 45000, currency: "VND", note: "pho", income: false, dayOffset: 0 }],
  ["phở bò 45k", "VND", { amount: 45000, note: "phở bò" }],
  ["+25tr salary", "VND", { amount: 25000000, income: true, note: "salary" }],
  ["4.50 kopi", "SGD", { amount: 4.5, currency: "SGD", note: "kopi" }],
  ["5sgd kopi", "VND", { amount: 5, currency: "SGD", note: "kopi" }],
  ["s$5 kopi", "VND", { amount: 5, currency: "SGD" }],
  ["$12.80 lunch", "VND", { amount: 12.8, currency: "SGD", note: "lunch" }],
  ["5 sgd kopi", "VND", { amount: 5, currency: "SGD", note: "kopi" }],
  ["45000đ bún", "SGD", { amount: 45000, currency: "VND", note: "bún" }],
  ["grab 60k hôm qua", "VND", { amount: 60000, note: "grab", dayOffset: -1 }],
  ["hqua 30k cafe", "VND", { amount: 30000, note: "cafe", dayOffset: -1 }],
  ["yesterday 12 lunch", "SGD", { amount: 12, note: "lunch", dayOffset: -1 }],
];
for (const [text, cur, want] of entries) {
  test(`entry "${text}" (${cur})`, () => {
    const got = parseEntry(text, cur);
    assert.ok(got, "parsed");
    for (const k of Object.keys(want)) assert.deepStrictEqual(got[k], want[k], k);
  });
}

test("entry without an amount is null", () => {
  assert.strictEqual(parseEntry("pho", "VND"), null);
  assert.strictEqual(parseEntry("", "VND"), null);
});

const cats = starterCategories("2026-12-06T00:00:00Z", "2026-12");
const guesses = [
  ["pho", "food"], ["Pho", "food"], ["iced coffee", "food"], ["kopi", "food"],
  ["grab", "commute"], ["petrol", "commute"], ["electricity", "home"], ["netflix", "subs"],
  ["friend's wedding", "gifts"], ["salary", "income"], ["december bonus", "income"], ["books", "education"],
  ["shopee", "shopping"], ["xyz", null],
];
for (const [note, id] of guesses) {
  test(`guess "${note}" -> ${id}`, () => assert.strictEqual(guessCategory(note, cats), id));
}

test("longest keyword wins and learned keywords count", () => {
  const custom = cats.map((c) => (c.id === "fun" ? { ...c, keywords: [...c.keywords, "grab bike tour"] } : c));
  assert.strictEqual(guessCategory("grab bike tour", custom), "fun");
  assert.strictEqual(guessCategory("grab", custom), "commute");
});

test("hidden categories are not guessed", () => {
  const hidden = cats.map((c) => (c.id === "subs" ? { ...c, hidden: true } : c));
  assert.strictEqual(guessCategory("netflix", hidden), null);
});

test("keyword to learn", () => {
  assert.strictEqual(keywordFor("Bánh Xèo Bà Dưỡng ngon"), "banh xeo ba");
  assert.strictEqual(keywordFor("trà đá"), "tra da");
  assert.strictEqual(fold("  Đường   Phố "), "duong pho");
});

test("auto-detect: more keywords and near matches", () => {
  const c = starterCategories("t", "2026-12");
  for (const [note, id] of [["grabbike", "commute"], ["coffe", "food"], ["netflx", "subs"], ["bun cha hanoi", "food"],
    ["water bill", "home"], ["flight to danang", "travel"], ["highlands", "food"], ["red packet", "gifts"],
    ["medicine", "health"], ["ielts", "education"], ["dividends", "income"]]) {
    assert.strictEqual(guessCategory(note, c), id, note);
  }
});

test("auto-detect learns from past entries", () => {
  const c = starterCategories("t", "2026-12");
  const hist = buildHistory([
    { note: "Bánh xèo Bà Dưỡng", categoryId: "food", created_at: "1" },
    { note: "anh Tuấn sửa máy", categoryId: "home", created_at: "2" },
    { note: "anh Tuấn thay ống", categoryId: "home", created_at: "3" },
    { note: "xyz shop", categoryId: "fun", created_at: "4" },
    { note: "xyz shop", categoryId: "shopping", created_at: "5" }, // later choice wins for the same note
  ]);
  assert.strictEqual(guessCategory("banh xeo ba duong", c, hist), "food");   // same note, no accents
  assert.strictEqual(guessCategory("Tuấn sửa vòi", c, hist), "home");       // words seen before
  assert.strictEqual(guessCategory("xyz shop", c, hist), "shopping");
  assert.strictEqual(guessCategory("qwerty", c, hist), null);
});

test("@wallet token", () => {
  const got = parseEntry("@momo 45k pho", "VND");
  assert.strictEqual(got.wallet, "momo");
  assert.strictEqual(got.note, "pho");
  const wallets = [{ id: "cash", name: "Cash" }, { id: "momo", name: "MoMo" }, { id: "old", name: "Old card", deleted: true }];
  assert.strictEqual(walletFor("mo", wallets), "momo");
  assert.strictEqual(walletFor("CASH", wallets), "cash");
  assert.strictEqual(walletFor("old", wallets), null);
});

test("English notes: fruit and the long food list land in Food, without stealing other categories", () => {
  for (const n of ["apple", "apple + orange", "apple orange", "fruit", "bananas", "banh mi", "lunch with team",
    "groceries", "chicken rice", "milk tea", "nasi lemak", "circle k", "subway", "steak"])
    assert.strictEqual(guessCategory(n, cats), "food", n);
  for (const [n, id] of [["apple music", "subs"], ["apple store", "shopping"], ["grab home", "commute"],
    ["send home mom", "family"], ["phone bill", "home"], ["steam", "fun"], ["wedding gift", "gifts"],
    ["be", null], ["con", null]])
    assert.strictEqual(guessCategory(n, cats), id, n);
});

test("phones drop the old Vietnamese starter words but keep words the user added", () => {
  const { keywordUpdates } = require("../docs/defaults.js");
  const have = new Map([["family", { id: "family", keywords: ["bố mẹ", "con", "em", "chú Tư"] }]]);
  const [fam] = keywordUpdates(have, "now").filter((c) => c.id === "family");
  assert.ok(!fam.keywords.includes("con") && !fam.keywords.includes("bố mẹ"));
  assert.ok(fam.keywords.includes("chú Tư") && fam.keywords.includes("mom"));
});

test("USD markers; a bare $ stays SGD; k and tr stay VND", () => {
  for (const t of ["5usd coffee", "us$5 coffee", "5 usd coffee", "5us$ coffee"]) {
    const r = parseEntry(t, "SGD");
    assert.deepStrictEqual([r.amount, r.currency, r.note], [5, "USD", "coffee"], t);
  }
  assert.strictEqual(parseEntry("$5 kopi", "USD").currency, "SGD");
  assert.strictEqual(parseEntry("45k pho", "SGD").currency, "VND");
  assert.deepStrictEqual([parseEntry("12.5 lunch", "USD").amount, parseEntry("12.5 lunch", "USD").currency], [12.5, "USD"]);
});
