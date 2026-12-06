// node --test tests/parse.test.js
const test = require("node:test");
const assert = require("node:assert");
const { parseAmount } = require("../docs/parse.js");

const cases = [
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

for (const [input, cur, amount, currency] of cases) {
  test(`${input} (${cur})`, () => assert.deepStrictEqual(parseAmount(input, cur), { amount, currency }));
}

test("rejects non-amounts", () => {
  for (const bad of ["", "abc", "k", "45x", "tr2"]) assert.strictEqual(parseAmount(bad, "VND"), null, bad);
});
