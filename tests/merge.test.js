// node --test tests/merge.test.js
const test = require("node:test");
const assert = require("node:assert");
const M = require("../docs/merge.js");

const e = (id, updated_at, extra = {}) => ({ id, updated_at, deleted: false, amount: 1, currency: "VND", ...extra });

test("re-importing the same entries writes nothing", () => {
  const list = [e("a", "2026-12-06T01:00:00.000Z"), e("b", "2026-12-06T02:00:00.000Z")];
  const existing = new Map(list.map((x) => [x.id, x]));
  assert.deepStrictEqual(M.mergeEntries(existing, list), []);
});

test("newer wins, older is ignored, unknown is added", () => {
  const existing = new Map([["a", e("a", "2026-12-06T02:00:00.000Z")]]);
  const writes = M.mergeEntries(existing, [
    e("a", "2026-12-06T01:00:00.000Z"),
    e("a", "2026-12-06T03:00:00.000Z"),
    e("c", "2026-12-06T00:00:00.000Z"),
  ]);
  assert.deepStrictEqual(writes.map((x) => x.id + "@" + x.updated_at.slice(11, 13)), ["a@03", "c@00"]);
});

test("rejects files that are not our backups", () => {
  assert.throws(() => M.checkBackup({ app: "other", entries: [] }));
  assert.throws(() => M.checkBackup({ app: "khangjournal", schema: 99, entries: [] }));
  assert.strictEqual(M.checkBackup({ app: "expense-habit", schema: 1, entries: [] }).length, 0); // pre-rename backup
  assert.strictEqual(M.checkBackup(M.makeBackup([], "dev", "now")).length, 0);
});
