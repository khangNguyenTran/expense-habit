// node --test tests/merge.test.js
const test = require("node:test");
const assert = require("node:assert");
const M = require("../docs/merge.js");

const e = (id, updated_at, extra = {}) => ({ id, updated_at, deleted: false, amount: 1, currency: "VND", ...extra });

test("re-importing the same records writes nothing", () => {
  const list = [e("a", "2026-12-06T01:00:00.000Z"), e("b", "2026-12-06T02:00:00.000Z")];
  const existing = new Map(list.map((x) => [x.id, x]));
  assert.deepStrictEqual(M.mergeRecords(existing, list), []);
});

test("newer wins, older is ignored, unknown is added", () => {
  const existing = new Map([["a", e("a", "2026-12-06T02:00:00.000Z")]]);
  const writes = M.mergeRecords(existing, [
    e("a", "2026-12-06T01:00:00.000Z"),
    e("a", "2026-12-06T03:00:00.000Z"),
    e("c", "2026-12-06T00:00:00.000Z"),
  ]);
  assert.deepStrictEqual(writes.map((x) => x.id + "@" + x.updated_at.slice(11, 13)), ["a@03", "c@00"]);
});

test("schema 2 backup round trip", () => {
  const stores = { entries: [e("a", "t")], categories: [{ id: "food", updated_at: "t" }], settings: [{ id: "settings" }] };
  const back = M.checkBackup(JSON.parse(JSON.stringify(M.makeBackup(stores, "dev", "now"))));
  assert.deepStrictEqual(Object.keys(back).sort(), ["categories", "entries", "settings"]);
  assert.strictEqual(back.entries[0].id, "a");
});

test("schema 1 (M0) backups still restore as entries", () => {
  const back = M.checkBackup({ app: "khangjournal", schema: 1, entries: [e("a", "t")] });
  assert.deepStrictEqual(Object.keys(back), ["entries"]);
  assert.strictEqual(M.checkBackup({ app: "expense-habit", schema: 1, entries: [] }).entries.length, 0);
});

test("rejects files that are not our backups", () => {
  assert.throws(() => M.checkBackup({ app: "other", entries: [] }));
  assert.throws(() => M.checkBackup({ app: "khangjournal", schema: 99, stores: {} }));
  assert.throws(() => M.checkBackup({ app: "khangjournal", schema: 2 }));
});
