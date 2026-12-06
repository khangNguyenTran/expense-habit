// node --test tests/habits.test.js
const test = require("node:test");
const assert = require("node:assert");
const H = require("../docs/habits.js");
const Mood = require("../docs/mood.js");

const logsOf = (habitId, entries) => new Map(entries.map(([date, status, count]) =>
  [H.logKey(habitId, date), { id: H.logKey(habitId, date), habitId, date, status, count, deleted: false }]));

// 2026-12-05 is a Saturday, 2026-12-06 a Sunday, 2026-12-07 a Monday.
const jog = { id: "jog", type: "days", days: [6, 7], start: "2026-11-01" };

test("weekdays and the week grid start on Monday", () => {
  assert.strictEqual(H.weekday("2026-12-07"), 1);
  assert.strictEqual(H.weekday("2026-12-06"), 7);
  assert.strictEqual(H.weekStart("2026-12-06"), "2026-11-30");
  const cols = H.gridColumns("2026-12-09", 26);
  assert.strictEqual(cols.length, 26);
  assert.strictEqual(cols[25][0], "2026-12-07");      // last column starts on this Monday
  assert.strictEqual(cols[25][6], "2026-12-13");      // and runs to Sunday (future days included)
  assert.strictEqual(cols[0][0], "2026-06-15");
});

test("weekend habit: only Sat and Sun are due", () => {
  assert.ok(H.isDue(jog, "2026-12-05"));
  assert.ok(!H.isDue(jog, "2026-12-07"));
  assert.ok(!H.isDue(jog, "2026-10-31")); // before it started
  const logs = logsOf("jog", [["2026-12-05", "done"]]);
  assert.strictEqual(H.dayState(jog, logs, "2026-12-05", "2026-12-08").s, "done");
  assert.strictEqual(H.dayState(jog, logs, "2026-12-06", "2026-12-08").s, "missed");
  assert.strictEqual(H.dayState(jog, logs, "2026-12-07", "2026-12-08").s, "off");
  assert.strictEqual(H.dayState(jog, logs, "2026-12-06", "2026-12-06").s, "pending");
  assert.strictEqual(H.dayState(jog, logs, "2026-12-12", "2026-12-08").s, "future");
});

test("streak counts scheduled days; weekdays, skips and today don't break it", () => {
  const logs = logsOf("jog", [
    ["2026-11-21", "done"], ["2026-11-22", "done"], ["2026-11-28", "skip"], ["2026-11-29", "done"], ["2026-12-05", "done"],
  ]);
  // Sunday 6 Dec not done yet, but it's today: still 4
  assert.deepStrictEqual(H.streak(jog, logs, "2026-12-06"), { n: 4, unit: "times" });
  // On Monday the Sunday was missed: streak over
  assert.strictEqual(H.streak(jog, logs, "2026-12-07").n, 0);
  assert.strictEqual(H.bestStreak(jog, logs, "2026-12-07"), 4);
});

test("daily habit streak and completion", () => {
  const h = { id: "read", type: "daily", start: "2026-12-01" };
  const logs = logsOf("read", [["2026-12-01", "done"], ["2026-12-02", "done"], ["2026-12-04", "done"], ["2026-12-05", "done"]]);
  assert.strictEqual(H.streak(h, logs, "2026-12-05").n, 2);   // 3rd missed
  assert.strictEqual(H.bestStreak(h, logs, "2026-12-05"), 2);
  assert.strictEqual(H.completion(h, logs, "2026-12-01", "2026-12-05"), 4 / 5);
  assert.strictEqual(H.completion(h, logs, "2026-12-01", "2026-12-06"), 4 / 5); // today pending isn't counted yet
});

test("count habit: partial until the target", () => {
  const h = { id: "water", type: "count", target: 8, start: "2026-12-01" };
  const logs = logsOf("water", [["2026-12-01", "done", 8], ["2026-12-02", null, 5]]);
  assert.strictEqual(H.dayState(h, logs, "2026-12-01", "2026-12-03").s, "done");
  assert.deepStrictEqual(H.dayState(h, logs, "2026-12-02", "2026-12-03"), { s: "partial", f: 5 / 8 });
  assert.strictEqual(H.streak(h, logs, "2026-12-02").n, 1); // today partial: doesn't break, doesn't count
  assert.strictEqual(H.streak(h, logs, "2026-12-03").n, 0); // the 2nd ended partial
});

test("weekly habit counts weeks that reached N", () => {
  const h = { id: "gym", type: "weekly", perWeek: 2, start: "2026-11-16" };
  const logs = logsOf("gym", [
    ["2026-11-17", "done"], ["2026-11-19", "done"],   // week of 16 Nov: 2 ✓
    ["2026-11-24", "done"], ["2026-11-27", "done"],   // week of 23 Nov: 2 ✓
    ["2026-12-01", "done"],                           // week of 30 Nov: 1 ✗
    ["2026-12-08", "done"],                           // this week: 1 so far
  ]);
  assert.deepStrictEqual(H.streak(h, logs, "2026-12-09"), { n: 0, unit: "weeks" });
  assert.strictEqual(H.streak(h, logs, "2026-11-29").n, 2);
  assert.strictEqual(H.bestStreak(h, logs, "2026-12-09"), 2);
  assert.strictEqual(H.dayState(h, logs, "2026-12-02", "2026-12-09").s, "open");
  assert.strictEqual(H.completion(h, logs, "2026-11-16", "2026-12-09"), 2 / 3); // this week not over yet
});

test("quit habit: clean days are done, a slip breaks the streak", () => {
  const h = { id: "tea", type: "quit", start: "2026-12-01" };
  const logs = logsOf("tea", [["2026-12-03", "slip"]]);
  assert.strictEqual(H.streak(h, logs, "2026-12-06").n, 3); // 4th, 5th, 6th
  assert.strictEqual(H.bestStreak(h, logs, "2026-12-06"), 3);
  assert.strictEqual(H.dayState(h, logs, "2026-12-03", "2026-12-06").s, "slip");
});

test("all-habits day score", () => {
  const read = { id: "read", type: "daily", start: "2026-12-01" };
  const logs = new Map([...logsOf("jog", [["2026-12-05", "done"]]), ...logsOf("read", [])]);
  assert.strictEqual(H.dayScore([jog, read], logs, "2026-12-05", "2026-12-08"), 0.5);
  assert.strictEqual(H.dayScore([jog, read], logs, "2026-12-07", "2026-12-08"), 0); // read due and missed
  assert.strictEqual(H.dayScore([jog], logs, "2026-12-07", "2026-12-08"), null);     // nothing due
});

test("next due day", () => {
  assert.strictEqual(H.nextDue(jog, "2026-12-07"), "2026-12-12");
});

test("mood: day averages and insights", () => {
  let n = 0;
  const m = (date, level, tags = []) => ({ id: "m" + ++n, date, level, tags, deleted: false });
  const moods = [
    m("2026-12-01", 2, ["work"]), m("2026-12-01", 4),          // day avg 3
    m("2026-12-02", 2, ["work"]), m("2026-12-03", 5, ["run"]),
    m("2026-12-05", 5), m("2026-12-06", 4), m("2026-11-01", 1),
  ];
  const days = Mood.dayAverages(moods);
  assert.strictEqual(days.get("2026-12-01"), 3);
  const logs = logsOf("jog", [["2026-12-05", "done"], ["2026-12-06", "done"]]);
  const ins = Mood.insights({ moods, tags: [{ id: "work", label: "Work" }, { id: "run", label: "Run" }],
    habits: [jog], logs, today: "2026-12-06" });
  assert.strictEqual(ins.days30, 5);
  assert.deepStrictEqual(ins.counts, [0, 1, 1, 1, 2]); // 1 Nov is outside the 30 days
  const work = ins.tags.find((t) => t.tag.id === "work");
  assert.strictEqual(work.with, 2.5);                       // 3 and 2
  assert.strictEqual(ins.tags.find((t) => t.tag.id === "run"), undefined); // only 1 day: not enough
  assert.strictEqual(ins.habits[0].with, 4.5);              // jogging days: 5 and 4
  assert.strictEqual(ins.byWeekday[5], 5);                  // Saturdays
});

test("spending habit: done on days under the limit, slipped above it", () => {
  const h = { id: "noeat", type: "money", categoryId: "food", max: 0, start: "2026-12-01" };
  const spentMap = new Map([["food@2026-12-02", 120000], ["food@2026-12-05", 30000]]);
  H.useSpending((cat, d) => spentMap.get(cat + "@" + d) || 0);
  assert.strictEqual(H.dayState(h, new Map(), "2026-12-01", "2026-12-06").s, "done");
  assert.strictEqual(H.dayState(h, new Map(), "2026-12-02", "2026-12-06").s, "slip");
  assert.strictEqual(H.streak(h, new Map(), "2026-12-04").n, 2);      // 3rd, 4th
  assert.strictEqual(H.streak({ ...h, max: 50000 }, new Map(), "2026-12-06").n, 4); // 30k is under a 50k limit
  H.useSpending(() => 0);
});

test("spending by mood", () => {
  const moods = [{ date: "d1", level: 2 }, { date: "d2", level: 2 }, { date: "d3", level: 5 }];
  const s = Mood.spendingByMood(moods, new Map([["d1", 300], ["d2", 100], ["d3", 50]]));
  assert.deepStrictEqual(s, [null, 200, null, null, 50]);
});
