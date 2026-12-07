// node tests/pc_node_reports.js <stores.json> <today> <month> <year>
// Runs pc/reports.js on the phone's modules in Node, for the parity test in test_pc.py.
const fs = require("fs");
const path = require("path");
globalThis.Parse = require("../docs/parse.js");
globalThis.Money = require("../docs/money.js");
globalThis.Habits = require("../docs/habits.js");
globalThis.Mood = require("../docs/mood.js");
globalThis.Defaults = require("../docs/defaults.js");
eval(fs.readFileSync(path.join(__dirname, "..", "pc", "reports.js"), "utf8"));
const [file, today, month, year] = process.argv.slice(2);
const call = (name, ...args) => JSON.parse(globalThis.kjCall(name, JSON.stringify(args)));
const out = {
  load: call("load", JSON.parse(fs.readFileSync(file, "utf8"))),
  money: call("money", month, today),
  entries: call("entries"),
  balances: call("balances", today),
  habits: call("habits", today, Number(year)),
  mood: call("mood", today, Number(year)),
  csv: call("csv", today),
};
process.stdout.write(JSON.stringify(out));
