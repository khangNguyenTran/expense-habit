// KhangJournal phone app: screens and storage glue.
// The maths lives in money.js, quick-entry parsing in parse.js, the backup format in merge.js.
const VERSION = "0.2.0";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nowIso = () => new Date().toISOString();
const today = () => Money.localDate();
const uuid = () => crypto.randomUUID();

const S = {
  entries: new Map(), categories: new Map(), budgets: new Map(), repeats: new Map(), settings: null,
  habits: new Map(), habitlogs: new Map(), moods: new Map(),
  tab: "today", view: { name: "main" }, month: Money.monthOf(Money.localDate()),
  habitView: { name: "main" }, cal: { habits: "grid", mood: "grid" },
  calMonth: { habits: Money.monthOf(Money.localDate()), mood: Money.monthOf(Money.localDate()) },
  lastMood: null, daySheet: null,
  draft: { catId: null }, deviceId: null, lastBackup: null, persisted: null, day: Money.localDate(),
};

// ---------- storage ----------
async function load() {
  for (const s of DB.STORES) {
    const all = await DB.all(s);
    if (s === "settings") S.settings = all.find((r) => r.id === "settings") || S.settings;
    else S[s] = new Map(all.map((r) => [r.id, r]));
  }
  for (const e of S.entries.values()) { // M0 entries had no kind or category
    e.kind ??= "expense";
    e.categoryId ??= "other";
  }
}

// Stamps updated_at and writes. A record with deleted: true becomes a tombstone.
async function save(store, records) {
  const stamped = records.map((r) => ({ deleted: false, ...r, updated_at: nowIso() }));
  await DB.put(store, stamped);
  for (const r of stamped) {
    if (store === "settings") S.settings = r;
    else S[store].set(r.id, r);
  }
  return stamped;
}
const saveSettings = (patch) => save("settings", [{ ...S.settings, ...patch }]);

const liveEntries = () => [...S.entries.values()].filter((e) => !e.deleted);
const cats = (filter) => [...S.categories.values()]
  .filter((c) => !c.deleted && (!filter || filter(c)))
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const cat = (id) => S.categories.get(id) || S.categories.get("other") || { id: "other", emoji: "❓", name: "Other", group: "want" };
const calc = () => Money.makeCalc({
  entries: [...S.entries.values()], categories: [...S.categories.values()],
  budgets: [...S.budgets.values()], settings: S.settings,
});
const targets = () => S.settings.targets || { need: 50, want: 30, save: 20 };

// ---------- formatting ----------
const cur = () => S.settings.currency;
const sym = (c = cur()) => (c === "SGD" ? "S$" : "₫");
function fmt(v, c = cur()) {
  const sign = v < 0 ? "−" : "";
  if (c === "SGD") return sign + "S$" + Math.abs(v).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign + Math.round(Math.abs(v)).toLocaleString("vi-VN") + " ₫";
}
// Compact amounts for tight spots: 7.8tr, 140k, S$12.5
function short(v, c = cur()) {
  if (c === "SGD") return fmt(v, c).replace(/\.00$/, "");
  const a = Math.abs(v), sign = v < 0 ? "−" : "";
  const trim = (s) => s.replace(/\.0+$|(\.\d*?)0+$/, "$1");
  if (a >= 1e6) return sign + trim((a / 1e6).toFixed(a >= 1e7 ? 1 : 2)) + "tr";
  if (a >= 1e3) return sign + Math.round(a / 1e3) + "k";
  return sign + Math.round(a);
}
const plainAmount = (v, c) => (c === "VND" ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
function monthLabel(m) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });
}
function dayLabel(d, long) {
  if (!long && d === today()) return "Today";
  if (!long && d === Money.addDays(today(), -1)) return "Yesterday";
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
const PALETTE = ["#2e7d5c", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6", "#ec4899", "#84cc16",
  "#f97316", "#06b6d4", "#a855f7", "#64748b", "#eab308"];
const color = (id) => PALETTE[(cat(id).order ?? 11) % PALETTE.length];

function bar(pct) {
  const k = pct >= 1 ? "bad" : pct >= 0.8 ? "warn" : "";
  return `<div class="bar ${k}"><i style="width:${Math.min(100, Math.max(0, pct * 100))}%"></i></div>`;
}

// ---------- toast ----------
function toast(msg, actions = []) {
  const t = $("#toast");
  t.replaceChildren();
  const span = document.createElement("span");
  span.textContent = msg;
  t.append(span);
  for (const a of actions) {
    const b = document.createElement("button");
    b.textContent = a.label;
    b.onclick = () => { t.classList.remove("show"); a.fn(); };
    t.append(b);
  }
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), actions.length ? 6000 : 2500);
}

// ---------- sheet (bottom dialog) ----------
function sheet(html, onSubmit) {
  const d = $("#sheet");
  S.daySheet = null;
  d.innerHTML = `<form id="sheet-form" novalidate>${html}</form>`;
  const f = d.querySelector("form");
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      if ((await onSubmit(new FormData(f))) !== false) { d.close(); render(); }
    } catch (err) { toast(err.message); }
  };
  if (!d.open) d.showModal();
}
const actions = (left = "") =>
  `<div class="sheet-actions">${left}<span class="spacer"></span><button class="btn" type="submit">Save</button>` +
  `<button type="button" class="btn plain" data-action="close">Cancel</button></div>`;
function readAmount(raw, currency) {
  const p = Parse.parseAmount(String(raw || "").trim(), currency);
  if (!p || p.amount < 0) throw new Error("Enter an amount, e.g. 45k, 3tr or 4.50");
  return p.currency === currency ? p.amount : Money.convert(p.amount, p.currency, currency, S.settings.rate);
}

// ---------- render ----------
function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  const screens = { today: renderToday, money: renderMoney, habits: renderHabits, mood: renderMood, settings: renderSettings };
  $("#view").innerHTML = screens[S.tab]();
  updatePreview();
  document.querySelectorAll(".gscroll").forEach((el) => { el.scrollLeft = el.scrollWidth; });
}

// Quick entry: one box for "45k pho", a currency chip and Add.
function quickEntry() {
  return `<form class="qe" data-form="qe">
    <div class="qe-row">
      <input id="qe-text" name="text" placeholder="45k pho · +25tr salary" autocomplete="off"
        autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <button type="button" class="curchip" data-action="toggle-cur">${sym()}</button>
      <button class="btn" type="submit">Add</button>
    </div>
    <div class="qe-preview" id="qe-preview"></div>
  </form>`;
}
function draftParse() {
  const input = $("#qe-text");
  if (!input) return null;
  const p = Parse.parseEntry(input.value, cur());
  if (!p) return null;
  const guess = Parse.guessCategory(p.note, cats());
  return { ...p, guess, catId: S.draft.catId || (p.income ? "income" : guess) };
}
function updatePreview() {
  const box = $("#qe-preview");
  if (!box) return;
  if (!$("#qe-text").value.trim()) {
    box.innerHTML = `<span class="muted">Type an amount and a note, e.g. <b>45k pho</b> or <b>+25tr salary</b></span>`;
    return;
  }
  const d = draftParse();
  if (!d) { box.innerHTML = `<span class="muted">Add an amount, e.g. 45k, 1tr2 or 4.50</span>`; return; }
  const c = d.catId ? cat(d.catId) : null;
  const inc = d.catId === "income";
  box.innerHTML = `<div><b class="amt">${inc ? "+" : ""}${fmt(d.amount, d.currency)}</b> · ` +
    `${c ? esc(c.emoji + " " + c.name) : '<span class="muted">pick a category</span>'} · ` +
    `${d.dayOffset ? "yesterday" : "today"}${d.note ? " · " + esc(d.note) : ""}</div>` +
    `<div class="chips">${cats((x) => !x.hidden).map((x) =>
      `<button type="button" class="chip ${x.id === d.catId ? "on" : ""}" data-action="qe-cat" data-id="${x.id}">` +
      `${esc(x.emoji)} ${esc(x.name)}</button>`).join("")}</div>`;
}

async function submitQuick() {
  const d = draftParse();
  if (!d) { toast("Type an amount first, e.g. 45k pho"); return; }
  if (!d.catId) { toast("Pick a category below"); return; }
  if (S.draft.catId && d.note && S.draft.catId !== d.guess) await learn(d.note, S.draft.catId);
  const [e] = await save("entries", [{
    id: uuid(), created_at: nowIso(), date: Money.addDays(today(), d.dayOffset),
    amount: d.amount, currency: d.currency, rate: S.settings.rate, note: d.note,
    categoryId: d.catId, kind: d.catId === "income" ? "income" : "expense",
  }]);
  S.draft = { catId: null };
  render();
  afterSave(e);
}

// Picking a category by hand teaches the guess: the note becomes a keyword of that category.
async function learn(note, catId) {
  const kw = Parse.keywordFor(note);
  if (!kw) return;
  const changed = [];
  for (const c of cats()) {
    const has = (c.keywords || []).some((k) => Parse.fold(k) === kw);
    if (c.id === catId && !has) changed.push({ ...c, keywords: [...(c.keywords || []), kw] });
    if (c.id !== catId && has) changed.push({ ...c, keywords: c.keywords.filter((k) => Parse.fold(k) !== kw) });
  }
  if (changed.length) await save("categories", changed);
}

function afterSave(e) {
  const c = cat(e.categoryId);
  let msg = `Saved ${e.kind === "income" ? "+" : ""}${fmt(e.amount, e.currency)} · ${c.name}`;
  const acts = [{ label: "Undo", fn: async () => { await save("entries", [{ ...e, deleted: true }]); render(); } }];
  if (e.kind === "income") {
    msg += ` · repeat every month on the ${ordinal(Number(e.date.slice(8)))}?`;
    acts.push({ label: "Repeat", fn: () => makeRepeat(e) });
  } else {
    const w = budgetWarning(e);
    if (w) msg += " · " + w;
  }
  toast(msg, acts);
}
const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

function budgetWarning(e) {
  const r = calc().categoryRows(Money.monthOf(e.date)).find((x) => x.cat.id === e.categoryId);
  if (!r || !r.budgeted || r.pct < 0.8) return "";
  return `${r.cat.name}: ${r.pct === Infinity ? "over" : Math.round(r.pct * 100) + " % of"} budget`;
}

// ---------- repeating entries ----------
async function makeRepeat(e) {
  const day = Number(e.date.slice(8));
  await save("repeats", [{
    id: uuid(), note: e.note || cat(e.categoryId).name, amount: e.amount, currency: e.currency,
    categoryId: e.categoryId, kind: e.kind, day, active: true,
    startMonth: Money.addMonths(Money.monthOf(e.date), 1),
  }]);
  toast(`Repeats on the ${ordinal(day)} of every month. Change it in Settings → Repeating.`);
  render();
}
async function applyRepeats() {
  const due = Money.dueRepeats([...S.repeats.values()], new Set(S.entries.keys()), today(), S.settings.rate);
  if (!due.length) return;
  await save("entries", due.map((e) => ({ ...e, created_at: nowIso() })));
  toast("Added: " + due.map((e) => `${e.note || cat(e.categoryId).name} ${e.kind === "income" ? "+" : ""}${short(e.amount, e.currency)}`).join(", "));
}

// ---------- shared pieces ----------
function entryRow(e) {
  const c = cat(e.categoryId), inc = e.kind === "income";
  const conv = e.currency !== cur() ? " · " + fmt(Money.entryValue(e, cur(), S.settings.rate)) : "";
  return `<li class="tap" data-action="edit-entry" data-id="${esc(e.id)}"><span class="em">${esc(c.emoji)}</span>
    <div class="mid"><div>${esc(e.note || c.name)}</div>
    <div class="small muted">${esc(c.name)}${e.repeatId ? " · 🔁" : ""}${conv}</div></div>
    <span class="amt ${inc ? "in" : ""}">${inc ? "+" : ""}${fmt(e.amount, e.currency)}</span></li>`;
}
function entryDays(list, empty) {
  if (!list.length) return empty ? `<ul class="list"><li class="empty">${empty}</li></ul>` : "";
  const by = new Map();
  const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || ""));
  for (const e of sorted) {
    if (!by.has(e.date)) by.set(e.date, []);
    by.get(e.date).push(e);
  }
  return [...by].map(([d, es]) => {
    const spent = es.filter((e) => e.kind !== "income").reduce((s, e) => s + Money.entryValue(e, cur(), S.settings.rate), 0);
    return `<h2 class="row"><span>${dayLabel(d)}</span><span class="amt">${spent ? fmt(spent) : ""}</span></h2>
      <ul class="list">${es.map(entryRow).join("")}</ul>`;
  }).join("");
}
function backupBanner() {
  if (!liveEntries().length) return "";
  const days = S.lastBackup ? Math.floor((Date.now() - new Date(S.lastBackup)) / 864e5) : null;
  if (days !== null && days < 7) return "";
  return `<div class="banner"><span>${days === null ? "No backup yet." : `Last backup ${days} days ago.`}</span>
    <button class="btn" data-action="backup">Back up</button></div>`;
}

// ---------- Today ----------
function renderToday() {
  const t = today(), c = calc(), s = c.summary(Money.monthOf(t), t);
  const money = s.left === null
    ? `<div class="row"><span>Spent this month</span><b class="amt">${fmt(s.spent)}</b></div>
       <div class="small muted">Set a budget to see what's left.</div>`
    : `<div class="row"><span>Left this month</span><b class="amt ${s.left < 0 ? "neg" : ""}">${fmt(s.left)}</b></div>
       <div class="row"><span>Safe per day</span><b class="amt">${fmt(s.safePerDay)}</b></div>`;
  const todays = liveEntries().filter((e) => e.date === t);
  const due = liveHabits().filter((h) => Habits.isDue(h, t));
  const done = due.filter((h) => Habits.dayState(h, S.habitlogs, t, t).s === "done").length;
  const next = liveHabits().filter((h) => !due.includes(h)).map((h) => [h, Habits.nextDue(h, t)])
    .filter(([, d]) => d).sort((a, b) => a[1].localeCompare(b[1]))[0];
  return `${backupBanner()}<h1>Today <span class="muted small">${dayLabel(t, true)}</span></h1>
    <section class="card"><h2 class="tap" data-action="tab" data-tab="money">💰 Money ›</h2>
      <div class="row"><span>Spent today</span><b class="amt">${fmt(c.spentOn(t))}</b></div>${money}</section>
    ${quickEntry()}
    ${todays.length ? `<ul class="list">${todays.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")).map(entryRow).join("")}</ul>` : ""}
    <h2 class="tap" data-action="tab" data-tab="habits">✅ Habits${due.length ? ` · ${done} of ${due.length} done` : ""} ›</h2>
    ${due.length ? `<ul class="list">${due.map((h) => habitRow(h)).join("")}</ul>`
      : `<section class="card small muted">No habits today.${next ? ` Next: ${esc(next[0].emoji)} ${esc(next[0].name)} on ${dayLabel(next[1], true)}.` : ""}</section>`}
    <h2 class="tap" data-action="tab" data-tab="mood">🙂 Mood ›</h2>
    <section class="card">${moodCard()}</section>`;
}

// ---------- Money ----------
function renderMoney() {
  if (S.view.name === "budgets") return renderBudgets();
  if (S.view.name === "category") return renderCategory(S.view.id);
  if (S.view.name === "group") return renderGroup(S.view.group);
  const t = today(), m = S.month, c = calc(), s = c.summary(m, t), isNow = m === Money.monthOf(t);
  const inMonth = liveEntries().filter((e) => Money.monthOf(e.date) === m);
  const todays = inMonth.filter((e) => e.date === t);
  const earlier = inMonth.filter((e) => e.date !== t);
  return `<div class="monthbar"><button data-action="month" data-d="-1" aria-label="Previous month">‹</button>
      <strong>${monthLabel(m)}</strong><button data-action="month" data-d="1" aria-label="Next month">›</button></div>
    ${summaryCard(s)}
    ${isNow ? quickEntry() + entryDays(todays) : ""}
    ${monthCard(m, c)}
    ${entryDays(isNow ? earlier : inMonth, inMonth.length ? "" : isNow ? "No entries yet this month. Try typing <b>45k pho</b> above." : "No entries this month.")}
    ${spendingGrid()}`;
}

function summaryCard(s) {
  let top;
  if (s.left === null) {
    top = `<div class="muted small">Spent</div><div class="big amt">${fmt(s.spent)}</div>
      <button class="link small" data-action="view" data-view="budgets">Set a budget to see what's left ›</button>`;
  } else {
    const pct = s.budget > 0 ? s.against / s.budget : 1;
    const paceCls = s.pace ? (s.pace.ratio > 1.1 ? "ahead" : s.pace.ratio < 0.9 ? "under" : "ok") : "";
    top = `<div class="tap" data-action="view" data-view="budgets"><div class="muted small">Left to spend ›</div>
      <div class="big amt ${s.left < 0 ? "neg" : ""}">${fmt(s.left)}</div>${bar(pct)}
      <div class="small">Spent ${short(s.against)} of ${short(s.budget)}${s.safePerDay !== null ? ` · ${short(s.safePerDay)}/day` : ""}</div>
      ${s.pace ? `<div class="small pace ${paceCls}">${s.pace.label} (day ${s.pace.dayN} of ${s.pace.dim})</div>` : ""}</div>`;
  }
  const g = s.groups;
  return `<section class="card">${top}
    <div class="row small" style="margin-top:12px"><span>Income <b class="amt">${short(s.income)}</b></span>
      <span>Spent <b class="amt">${short(s.spent)}</b></span>
      <span>Saved <b class="amt">${short(s.saved)}</b>${s.savingsRate !== null ? ` (${Math.round(s.savingsRate * 100)} %)` : ""}</span></div>
    <div class="groups">${groupRow("Needs", "need", g.need)}${groupRow("Wants", "want", g.want)}${g.ofIncome ? groupRow("Saved", "save", g.save) : ""}
      <div class="small muted">${g.ofIncome ? "Share of income · the line is your target" : "Share of spending (no income this month)"}</div></div></section>`;
}
function groupRow(label, key, gr) {
  const isSave = key === "save";
  const good = isSave ? gr.pct >= gr.target : gr.pct <= gr.target;
  const cls = good ? "" : isSave ? "warn" : "bad";
  const tap = isSave ? "" : `class="group tap" data-action="view" data-view="group" data-group="${key}"`;
  return `<div ${tap || 'class="group"'}><span>${label}</span>
    <div class="bar ${cls}"><i style="width:${Math.min(100, gr.pct)}%"></i><b style="left:${gr.target}%"></b></div>
    <span class="num">${Math.round(gr.pct)} % / ${gr.target} %${isSave && good ? " ✓" : ""}</span></div>`;
}

function donutSvg(top, total) {
  const r = 40, C = 2 * Math.PI * r;
  let off = 0;
  const segs = top.map(([id, v]) => {
    const len = total > 0 ? (v / total) * C : 0;
    const s = `<circle r="${r}" cx="50" cy="50" fill="none" stroke="${color(id)}" stroke-width="16"
      stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"/>`;
    off += len;
    return s;
  }).join("");
  return `<svg width="104" height="104" viewBox="0 0 100 100" aria-hidden="true">${segs}</svg>`;
}
function monthCard(m, c) {
  const k = c.monthCard(m);
  if (!k.spent) return "";
  const legend = k.top.slice(0, 5).map(([id, v]) =>
    `<div class="tap" data-action="view" data-view="category" data-id="${esc(id)}"><i style="background:${color(id)}"></i>` +
    `${esc(cat(id).emoji)} ${esc(cat(id).name)}<span class="muted amt" style="margin-left:auto">${short(v)}</span></div>`).join("");
  const b = k.biggest;
  return `<h2>This month</h2><section class="card"><div class="donut">${donutSvg(k.top, k.spent)}<div class="legend">${legend}</div></div>
    ${b ? `<div class="row small" style="margin-top:10px"><span class="muted">Biggest</span><span>${esc(b.entry.note || cat(b.entry.categoryId).name)} · <b class="amt">${short(b.value)}</b></span></div>` : ""}
    ${k.change !== null ? `<div class="row small"><span class="muted">vs last month</span><span>${k.change > 0 ? "+" : ""}${Math.round(k.change * 100)} %</span></div>` : ""}</section>`;
}

function renderBudgets() {
  const m = S.month, s = calc().summary(m, today());
  const overall = Money.budgetFor([...S.budgets.values()], "__all", m);
  const rows = s.rows.map((r) => {
    const left = r.available - r.spent;
    const detail = r.budgeted
      ? bar(r.pct) + `<div class="small muted">${left >= 0 ? short(left) + " left" : short(-left) + " over"}` +
        `${r.carry ? ` · ${r.carry > 0 ? "+" : ""}${short(r.carry)} rolled over` : ""}</div>`
      : `<div class="small muted">No budget · tap to set</div>`;
    return `<li class="tap budgetrow" data-action="edit-budget" data-id="${r.cat.id}"><span class="em">${esc(r.cat.emoji)}</span>
      <div class="mid"><div class="row"><span>${esc(r.cat.name)}${r.cat.rollover ? ' <span class="small muted">🔁</span>' : ""}</span>
      <span class="amt small">${r.budgeted ? `${short(r.spent)} / ${short(r.available)}` : short(r.spent)}</span></div>${detail}</div></li>`;
  }).join("");
  return `<button class="back" data-action="back">‹ Money</button><h1>Budgets</h1>
    <p class="muted small" style="margin:-6px 0 12px">${monthLabel(m)} · a change applies from this month on · 🔁 = rolls over</p>
    <ul class="list"><li class="tap" data-action="edit-budget" data-id="__all"><span class="em">🎯</span>
      <div class="mid"><div>Overall budget</div><div class="small muted">${overall ? fmt(overall.amount, overall.currency) : "Not set: uses the sum of category budgets"}</div></div>
      <span class="chev">›</span></li></ul>
    <ul class="list">${rows}</ul>
    <button class="btn plain" data-action="suggest" style="width:100%">Suggest budgets with 50/30/20</button>`;
}

function renderCategory(id) {
  const m = S.month, c = cat(id), rate = S.settings.rate;
  const sum = (mm) => liveEntries().filter((e) => e.categoryId === id && Money.monthOf(e.date) === mm)
    .reduce((s, e) => s + Money.entryValue(e, cur(), rate), 0);
  const now = sum(m), prev = sum(Money.addMonths(m, -1));
  const list = liveEntries().filter((e) => e.categoryId === id && Money.monthOf(e.date) === m);
  return `<button class="back" data-action="back">‹ Money</button><h1>${esc(c.emoji)} ${esc(c.name)}</h1>
    <section class="card"><div class="row"><span>${monthLabel(m)}</span><b class="amt">${fmt(now)}</b></div>
    ${prev ? `<div class="row small muted"><span>Last month</span><span>${fmt(prev)} (${now >= prev ? "+" : ""}${Math.round(((now - prev) / prev) * 100)} %)</span></div>` : ""}</section>
    ${entryDays(list, "No entries this month.")}`;
}

function renderGroup(g) {
  const m = S.month, rows = calc().summary(m, today()).rows.filter((r) => r.cat.group === g);
  const total = rows.reduce((s, r) => s + r.spent, 0);
  return `<button class="back" data-action="back">‹ Money</button><h1>${g === "need" ? "Needs" : "Wants"}</h1>
    <p class="muted small" style="margin:-6px 0 12px">${monthLabel(m)} · ${fmt(total)}</p>
    <ul class="list">${rows.map((r) => `<li class="tap" data-action="view" data-view="category" data-id="${r.cat.id}">
      <span class="em">${esc(r.cat.emoji)}</span><div class="mid">${esc(r.cat.name)}</div>
      <span class="amt">${fmt(r.spent)}</span><span class="chev">›</span></li>`).join("")}</ul>
    <p class="small muted">Change whether a category counts as a Need or a Want in Settings → Categories.</p>`;
}

// ---------- grids (GitHub-style) and month calendar ----------
// 53 weeks are drawn; the box opens scrolled to the newest ~6 months, swipe right for the rest of the year.
const GRID_WEEKS = 53;
const monthShort = (d) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, 1).toLocaleString("en-GB", { month: "short" });
function grid(cell) {
  const t = today(), cols = Habits.gridColumns(t, GRID_WEEKS);
  let months = "", cells = "";
  cols.forEach((col, i) => {
    const first = col.find((d) => d.endsWith("-01"));
    months += `<span>${first ? monthShort(first) : i === 0 ? monthShort(col[0]) : ""}</span>`;
    for (const d of col) {
      cells += d > t ? `<i class="fut"></i>`
        : `<i class="${cell(d)}${d === t ? " today" : ""}" data-action="day" data-date="${d}"></i>`;
    }
  });
  return `<div class="gridbox"><div class="gdays"><span></span><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span>S</span></div>
    <div class="gscroll"><div class="gmonths">${months}</div><div class="grid">${cells}</div></div></div>`;
}
const legend = (classes, less = "Less", more = "More") =>
  `<div class="legend-row small muted"><span>${less}</span>${classes.map((c) => `<i class="${c}"></i>`).join("")}<span>${more}</span></div>`;

function monthCal(tab, cell) {
  const m = S.calMonth[tab], t = today(), dim = Money.daysInMonth(m);
  let html = ["M", "T", "W", "T", "F", "S", "S"].map((d) => `<b>${d}</b>`).join("")
    + "<span></span>".repeat(Habits.weekday(m + "-01") - 1);
  for (let i = 1; i <= dim; i++) {
    const d = m + "-" + String(i).padStart(2, "0");
    const c = d > t ? { cls: "fut" } : cell(d);
    html += `<div class="mc ${c.cls || ""}${d === t ? " today" : ""}" ${d <= t ? `data-action="day" data-date="${d}"` : ""}>` +
      `<span>${i}</span>${c.inner || ""}</div>`;
  }
  return `<div class="monthbar"><button data-action="calmonth" data-tab="${tab}" data-d="-1" aria-label="Previous month">‹</button>
    <strong>${monthLabel(m)}</strong><button data-action="calmonth" data-tab="${tab}" data-d="1" aria-label="Next month">›</button></div>
    <div class="mcal">${html}</div>`;
}
const calSwitch = (tab) => `<div class="seg" style="margin:0 0 10px">${["grid", "month"].map((v) =>
  `<button data-action="calview" data-tab="${tab}" data-v="${v}" class="${S.cal[tab] === v ? "on" : ""}">${v === "grid" ? "Grid" : "Month"}</button>`).join("")}</div>`;

// ---------- Habits ----------
const liveHabits = (withArchived) => [...S.habits.values()]
  .filter((h) => !h.deleted && (withArchived || !h.archived))
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMES = { morning: "Morning", afternoon: "Afternoon", evening: "Evening", anytime: "Anytime" };
function schedule(h) {
  const when = { daily: "Every day", days: (h.days || []).sort().map((d) => WD[d - 1]).join(" · "),
    weekly: `${h.perWeek}× a week`, count: `${h.target} a day`, quit: "Quit" }[h.type];
  return when + (h.timeOfDay && h.timeOfDay !== "anytime" ? " · " + TIMES[h.timeOfDay].toLowerCase() : "");
}
const scoreClass = (v) => (v === null ? "off" : v >= 1 ? "l4" : v > 0.66 ? "l3" : v > 0.33 ? "l2" : v > 0 ? "l1" : "l0");
function allHabitsCell() {
  const hs = liveHabits(true), t = today();
  return (d) => scoreClass(Habits.dayScore(hs, S.habitlogs, d, t));
}
const STATE_CLASS = { done: "l4", skip: "skip", slip: "slip", missed: "l0", pending: "l0", open: "off", off: "off", future: "fut" };
const habitCell = (h) => (d) => {
  const st = Habits.dayState(h, S.habitlogs, d, today());
  return st.s === "partial" ? (st.f > 0.5 ? "l3" : "l2") : STATE_CLASS[st.s];
};

function habitRow(h, d = today()) {
  const t = today(), st = Habits.dayState(h, S.habitlogs, d, t), l = Habits.logOf(S.habitlogs, h, d);
  const icon = h.type === "count" && st.s !== "done" ? "＋"
    : { done: "✅", skip: "⏭️", slip: "❌", partial: "◐" }[st.s] || '<span class="box"></span>';
  let info = schedule(h);
  if (h.type === "count") info = `${l?.count || 0} / ${h.target} today`;
  if (h.type === "weekly") info = `${Habits.doneInWeek(h, S.habitlogs, Habits.weekStart(d), t)} / ${h.perWeek} this week`;
  if (h.type === "quit") info = st.s === "slip" ? "Slipped today · tap ❌ to undo" : "Clean today · tap if you slipped";
  if (st.s === "skip") info = "Skipped today";
  const sk = Habits.streak(h, S.habitlogs, t);
  return `<li><button class="hcheck" data-action="habit-tap" data-id="${h.id}" data-date="${d}" aria-label="Tick ${esc(h.name)}">${icon}</button>
    <div class="mid tap" data-action="habit-open" data-id="${h.id}"><div>${esc(h.emoji)} ${esc(h.name)}</div><div class="small muted">${info}</div></div>
    ${sk.n ? `<span class="streak">🔥 ${sk.n}</span>` : ""}
    <button class="more" data-action="day" data-date="${d}" aria-label="More for this day">⋯</button></li>`;
}

async function setLog(h, date, status, count = 0) {
  const clear = !status && !count;
  await save("habitlogs", [{ id: Habits.logKey(h.id, date), habitId: h.id, date, status: status || null, count, deleted: clear }]);
}
async function habitTap(h, date) {
  const l = Habits.logOf(S.habitlogs, h, date);
  if (h.type === "count") {
    const c = (l?.count || 0) + 1;
    await setLog(h, date, c >= h.target ? "done" : null, c);
  } else if (h.type === "quit") {
    await setLog(h, date, l?.status === "slip" ? null : "slip");
  } else {
    await setLog(h, date, l?.status === "done" ? null : "done");
    if (l?.status !== "done") {
      const sk = Habits.streak(h, S.habitlogs, today()).n;
      if (sk > 1) toast(`🔥 ${sk} in a row: ${h.name}`);
    }
  }
}

function habitList(hs, d) {
  return Object.keys(TIMES).map((g) => {
    const xs = hs.filter((h) => (h.timeOfDay || "anytime") === g);
    return xs.length ? `<h2>${TIMES[g]}</h2><ul class="list">${xs.map((h) => habitRow(h, d)).join("")}</ul>` : "";
  }).join("");
}

function renderHabits() {
  if (S.habitView.name === "detail") return renderHabitDetail(S.habitView.id);
  const t = today(), hs = liveHabits(), due = hs.filter((h) => Habits.isDue(h, t));
  const notToday = hs.filter((h) => !due.includes(h));
  const done = due.filter((h) => Habits.dayState(h, S.habitlogs, t, t).s === "done").length;
  const archived = liveHabits(true).filter((h) => h.archived);
  const cell = allHabitsCell();
  return `<h1>Habits <span class="muted small">${due.length ? `${done} of ${due.length} done today` : ""}</span></h1>
    ${calSwitch("habits")}
    <section class="card">${S.cal.habits === "grid"
      ? `<h2>All habits · last 12 months</h2>${grid(cell)}${legend(["l0", "l1", "l2", "l3", "l4"])}`
      : monthCal("habits", (d) => ({ cls: cell(d) }))}</section>
    ${habitList(due, t) || `<section class="card muted">No habits due today.</section>`}
    ${notToday.length ? `<h2>Not today</h2><ul class="list">${notToday.map((h) => {
      const next = Habits.nextDue(h, t);
      return `<li class="tap" data-action="habit-open" data-id="${h.id}"><span class="em">${esc(h.emoji)}</span>
        <div class="mid"><div>${esc(h.name)}</div><div class="small muted">${schedule(h)}${next ? " · next " + dayLabel(next, true) : ""}</div></div>
        ${Habits.streak(h, S.habitlogs, t).n ? `<span class="streak">🔥 ${Habits.streak(h, S.habitlogs, t).n}</span>` : ""}<span class="chev">›</span></li>`;
    }).join("")}</ul>` : ""}
    <button class="btn plain" data-action="edit-habit" data-id="" style="width:100%;margin-top:4px">＋ Add habit</button>
    ${archived.length ? `<h2>Archived</h2><ul class="list">${archived.map((h) => `<li class="tap" data-action="habit-open" data-id="${h.id}">
      <span class="em">${esc(h.emoji)}</span><div class="mid">${esc(h.name)}</div><span class="chev">›</span></li>`).join("")}</ul>` : ""}`;
}

function renderHabitDetail(id) {
  const h = S.habits.get(id);
  if (!h || h.deleted) { S.habitView = { name: "main" }; return renderHabits(); }
  const t = today(), logs = S.habitlogs, sk = Habits.streak(h, logs, t);
  const pct = (v) => (v === null ? "—" : Math.round(v * 100) + " %");
  const cell = habitCell(h);
  return `<button class="back" data-action="habit-back">‹ Habits</button>
    <h1>${esc(h.emoji)} ${esc(h.name)}</h1>
    <p class="muted small" style="margin:-6px 0 12px">${schedule(h)} · since ${dayLabel(h.start, true)}${h.archived ? " · archived" : ""}</p>
    <section class="card stats">
      <div><b>🔥 ${sk.n}</b><span>${sk.unit === "weeks" ? "weeks in a row" : "in a row"}</span></div>
      <div><b>${Habits.bestStreak(h, logs, t)}</b><span>best</span></div>
      <div><b>${pct(Habits.completion(h, logs, t.slice(0, 8) + "01", t))}</b><span>this month</span></div>
      <div><b>${pct(Habits.completion(h, logs, t.slice(0, 5) + "01-01", t))}</b><span>this year</span></div></section>
    ${Habits.isDue(h, t) && !h.archived ? `<ul class="list">${habitRow(h)}</ul>` : ""}
    ${calSwitch("habits")}
    <section class="card">${S.cal.habits === "grid" ? grid(cell)
      : monthCal("habits", (d) => { const c = cell(d); return { cls: c, inner: c === "l4" ? "<em>✓</em>" : "" }; })}
      <div class="legend-row small muted"><i class="l4"></i><span>done</span><i class="skip"></i><span>skipped</span>
        ${h.type === "quit" ? `<i class="slip"></i><span>slipped</span>` : `<i class="l0"></i><span>missed</span>`}<i class="off"></i><span>not due</span></div></section>
    <button class="btn plain" data-action="edit-habit" data-id="${h.id}" style="width:100%">Edit habit</button>`;
}

function openHabitSheet(id) {
  const h = id ? S.habits.get(id) : { id: "", emoji: "✅", name: "", type: "daily", days: [6, 7], perWeek: 3, target: 8,
    timeOfDay: "anytime", start: today(), archived: false };
  const dayChips = ["M", "T", "W", "T", "F", "S", "S"].map((n, i) =>
    `<label class="chip"><input type="checkbox" name="d${i + 1}" ${(h.days || []).includes(i + 1) ? "checked" : ""} hidden><span>${n}</span></label>`).join("");
  const opt = (v, label, cur) => `<option value="${v}" ${v === cur ? "selected" : ""}>${label}</option>`;
  sheet(`<h3>${id ? "Edit habit" : "New habit"}</h3>
    <div style="display:flex;gap:8px"><label class="field" style="width:76px"><span>Emoji</span><input name="emoji" value="${esc(h.emoji)}"></label>
      <label class="field" style="flex:1"><span>Name</span><input name="name" value="${esc(h.name)}" placeholder="e.g. Read, Drink water"></label></div>
    <label class="field"><span>Repeat</span><select name="type">
      ${opt("daily", "Every day", h.type)}${opt("days", "Specific days", h.type)}${opt("weekly", "Some times a week", h.type)}
      ${opt("count", "A number each day (e.g. 8 glasses)", h.type)}${opt("quit", "Quit something (counts clean days)", h.type)}</select></label>
    <div data-show="days" class="chips wrap" style="margin:-4px 0 10px">${dayChips}</div>
    <label class="field" data-show="weekly"><span>Times per week</span><input name="perWeek" inputmode="numeric" value="${h.perWeek || 3}"></label>
    <label class="field" data-show="count"><span>Target per day</span><input name="target" inputmode="numeric" value="${h.target || 8}"></label>
    <label class="field"><span>Time of day</span><select name="timeOfDay">${Object.entries(TIMES).map(([v, l]) => opt(v, l, h.timeOfDay)).join("")}</select></label>
    <label class="field"><span>Started on</span><input type="date" name="start" value="${h.start}"></label>
    ${id ? `<label class="check"><input type="checkbox" name="archived" ${h.archived ? "checked" : ""}> Archive (keeps its history, hides it from Today)</label>` : ""}
    ${actions(id ? `<button type="button" class="btn danger" data-action="delete-habit" data-id="${id}">Delete</button>` : "")}`,
  async (fd) => {
    const name = String(fd.get("name")).trim();
    if (!name) throw new Error("Enter a name");
    const type = fd.get("type");
    const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => fd.get("d" + d) === "on");
    if (type === "days" && !days.length) throw new Error("Pick at least one day");
    const perWeek = Math.round(Number(fd.get("perWeek"))), target = Math.round(Number(fd.get("target")));
    if (type === "weekly" && !(perWeek >= 1 && perWeek <= 7)) throw new Error("Times per week: 1 to 7");
    if (type === "count" && !(target >= 1)) throw new Error("Enter a target");
    await save("habits", [{ ...h, id: h.id || uuid(), emoji: String(fd.get("emoji")).trim() || "✅", name, type, days,
      perWeek: perWeek || 3, target: target || 1, timeOfDay: fd.get("timeOfDay"), start: fd.get("start") || today(),
      archived: fd.get("archived") === "on", order: h.order ?? liveHabits(true).length }]);
  });
  const f = $("#sheet form"), sel = f.querySelector("[name=type]");
  const sync = () => f.querySelectorAll("[data-show]").forEach((el) => { el.hidden = el.dataset.show !== sel.value; });
  sel.onchange = sync;
  sync();
}

// ---------- one day: habits, mood and money together ----------
function openDaySheet(date) {
  const t = today();
  const hs = liveHabits(true).filter((h) => Habits.isDue(h, date) || Habits.logOf(S.habitlogs, h, date));
  const habitsHtml = hs.map((h) => {
    const st = Habits.dayState(h, S.habitlogs, date, t).s, l = Habits.logOf(S.habitlogs, h, date);
    const b = (status, label) => `<button type="button" class="chip ${l?.status === status ? "on" : ""}" data-action="day-set" data-id="${h.id}" data-date="${date}" data-status="${status}">${label}</button>`;
    let ctl;
    if (h.type === "count") {
      ctl = `<button type="button" class="chip" data-action="day-count" data-id="${h.id}" data-date="${date}" data-d="-1">−</button>
        <span class="num">${l?.count || 0} / ${h.target}</span>
        <button type="button" class="chip" data-action="day-count" data-id="${h.id}" data-date="${date}" data-d="1">＋</button>`;
    } else if (h.type === "quit") ctl = b("slip", st === "slip" ? "❌ Slipped" : "Slipped?") + b("skip", "Skip");
    else ctl = b("done", "✅ Done") + b("skip", "⏭️ Skip");
    return `<li><span class="em">${esc(h.emoji)}</span><div class="mid">${esc(h.name)}</div><div class="dayctl">${ctl}</div></li>`;
  }).join("");
  const moods = liveMoods().filter((m) => m.date === date).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const entries = liveEntries().filter((e) => e.date === date);
  const spent = entries.filter((e) => e.kind !== "income").reduce((s, e) => s + Money.entryValue(e, cur(), S.settings.rate), 0);
  sheet(`<h3>${dayLabel(date, true)}${date === t ? " · today" : ""}</h3>
    <h2>✅ Habits</h2>${hs.length ? `<ul class="list">${habitsHtml}</ul>` : `<p class="small muted">No habits due.</p>`}
    <h2>🙂 Mood</h2>
    ${moods.length ? `<ul class="list">${moods.map((m) => `<li class="tap" data-action="edit-mood" data-id="${m.id}"><span class="em">${Mood.FACES[m.level - 1]}</span>
      <div class="mid"><div>${Mood.NAMES[m.level - 1]}${m.time ? ` · ${m.time}` : ""}</div><div class="small muted">${esc(tagLabels(m.tags))}</div></div><span class="chev">›</span></li>`).join("")}</ul>` : ""}
    <div class="small muted">${moods.length ? "Add another check-in" : "Add a check-in for this day"}</div>
    <div class="facebtns small-faces">${Mood.FACES.map((f, i) => `<button type="button" data-action="mood-add" data-level="${i + 1}" data-date="${date}" aria-label="${Mood.NAMES[i]}"><span>${f}</span></button>`).join("")}</div>
    <h2 class="row"><span>💰 Money</span><span class="amt">${spent ? fmt(spent) : ""}</span></h2>
    ${entries.length ? `<ul class="list">${entries.map(entryRow).join("")}</ul>` : `<p class="small muted">Nothing spent.</p>`}
    <div class="sheet-actions"><span class="spacer"></span><button type="button" class="btn plain" data-action="close">Close</button></div>`, () => {});
  S.daySheet = date;
}
const refreshDay = () => { if (S.daySheet && $("#sheet").open) openDaySheet(S.daySheet); };

// ---------- Mood ----------
const liveMoods = () => [...S.moods.values()].filter((m) => !m.deleted);
const moodTags = () => S.settings.moodTags || Defaults.moodTags();
const tagLabels = (ids) => (ids || []).map((id) => moodTags().find((t) => t.id === id)?.label).filter(Boolean).join(", ");

async function addMood(level, date) {
  const [m] = await save("moods", [{ id: uuid(), date, time: date === today() ? new Date().toTimeString().slice(0, 5) : "", level, tags: [] }]);
  if (date === today()) S.lastMood = m.id;
  toast(`${Mood.FACES[level - 1]} ${Mood.NAMES[level - 1]} saved`, [{ label: "Undo", fn: async () => {
    await save("moods", [{ ...m, deleted: true }]); S.lastMood = null; render(); refreshDay();
  } }]);
}

function moodCard() {
  const t = today();
  const todays = liveMoods().filter((m) => m.date === t).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const last = S.lastMood && S.moods.get(S.lastMood);
  const avg = todays.length ? todays.reduce((s, m) => s + m.level, 0) / todays.length : null;
  return `<div class="facebtns">${Mood.FACES.map((f, i) => `<button data-action="mood-add" data-level="${i + 1}" data-date="${t}" aria-label="${Mood.NAMES[i]}">
      <span>${f}</span><small>${Mood.NAMES[i]}</small></button>`).join("")}</div>
    ${todays.length ? `<div class="small" style="margin-top:10px">Today: ${todays.map((m) =>
      `<button class="link" data-action="edit-mood" data-id="${m.id}">${Mood.FACES[m.level - 1]} ${m.time}</button>`).join(" · ")}
      ${todays.length > 1 ? ` · average ${Mood.NAMES[Math.round(avg) - 1]}` : ""}</div>` : ""}
    ${last && !last.deleted && last.date === t ? `<div class="small muted" style="margin-top:10px">What's going on? (optional)</div>
      <div class="chips wrap">${moodTags().map((tg) => `<button class="chip ${last.tags.includes(tg.id) ? "on" : ""}" data-action="mood-tag" data-id="${last.id}" data-tag="${tg.id}">${esc(tg.label)}</button>`).join("")}</div>` : ""}`;
}

function renderMood() {
  const moods = liveMoods(), avgs = Mood.dayAverages(moods);
  const lv = (d) => Math.round(avgs.get(d));
  const ins = Mood.insights({ moods, tags: moodTags(), habits: liveHabits(true), logs: S.habitlogs, today: today() });
  return `<h1>Mood</h1>
    <section class="card"><h2>How are you?</h2>${moodCard()}</section>
    ${calSwitch("mood")}
    <section class="card">${S.cal.mood === "grid"
      ? `<h2>Last 12 months</h2>${grid((d) => (avgs.has(d) ? "m" + lv(d) : "off"))}
         <div class="legend-row small muted">${Mood.FACES.map((f, i) => `<i class="m${i + 1}"></i><span>${f}</span>`).join("")}</div>`
      : monthCal("mood", (d) => (avgs.has(d) ? { cls: "m" + lv(d), inner: `<em>${Mood.FACES[lv(d) - 1]}</em>` } : {}))}</section>
    ${insightsCard(ins)}`;
}

function insightsCard(ins) {
  if (!ins.days30) return `<h2>Insights</h2><section class="card small muted">Check in for a few days and your patterns show up here.</section>`;
  const hbar = (label, v, max, cls, txt) => `<div class="hbar"><span>${label}</span><div class="bar"><i class="${cls}" style="width:${(v / max) * 100}%"></i></div><span class="num">${txt}</span></div>`;
  const maxC = Math.max(1, ...ins.counts);
  const counts = ins.counts.map((c, i) => hbar(Mood.FACES[i], c, maxC, "m" + (i + 1), c)).reverse().join("");
  const wd = ins.byWeekday.map((v, i) => (v === null ? "" : hbar(WD[i], v, 5, "m" + Math.round(v), v.toFixed(1)))).join("");
  const rel = [...ins.habits.map((x) => ({ label: `${x.habit.emoji} ${x.habit.name} days`, ...x })),
    ...ins.tags.map((x) => ({ label: x.tag.label, ...x }))].slice(0, 8);
  return `<h2>Insights</h2><section class="card small">
    <div class="row"><span>Last 30 days (${ins.days30} days)</span><b>${Mood.FACES[Math.round(ins.avg30) - 1]} ${ins.avg30.toFixed(1)} / 5</b></div>
    <div class="muted" style="margin:10px 0 4px">Days per mood</div>${counts}
    <div class="muted" style="margin:12px 0 4px">By weekday</div>${wd}
    ${rel.length ? `<div class="muted" style="margin:12px 0 4px">With vs without</div>${rel.map((r) =>
      `<div class="row"><span>${esc(r.label)}</span><span><b>${r.with.toFixed(1)}</b> vs ${r.without.toFixed(1)} ${r.diff > 0.2 ? "▲" : r.diff < -0.2 ? "▼" : ""}</span></div>`).join("")}`
      : `<p class="muted">Use tags (and tick habits) for a while to see what lifts your mood.</p>`}</section>`;
}

function openMoodSheet(id) {
  const m = S.moods.get(id);
  if (!m) return;
  sheet(`<h3>${dayLabel(m.date, true)}${m.time ? " · " + m.time : ""}</h3>
    <div class="facebtns pick">${Mood.FACES.map((f, i) => `<label><input type="radio" name="level" value="${i + 1}" ${m.level === i + 1 ? "checked" : ""} hidden>
      <span>${f}</span><small>${Mood.NAMES[i]}</small></label>`).join("")}</div>
    <div class="chips wrap" style="margin:12px 0">${moodTags().map((tg) => `<label class="chip"><input type="checkbox" name="tag" value="${tg.id}" ${m.tags.includes(tg.id) ? "checked" : ""} hidden><span>${esc(tg.label)}</span></label>`).join("")}</div>
    ${actions(`<button type="button" class="btn danger" data-action="mood-del" data-id="${id}">Delete</button>`)}`,
  async (fd) => {
    await save("moods", [{ ...m, level: Number(fd.get("level")), tags: fd.getAll("tag") }]);
  });
}

function openTagsSheet() {
  sheet(`<h3>Mood tags</h3>
    <label class="field"><span>One tag per line</span><textarea name="tags" rows="10" style="min-height:220px">${esc(moodTags().map((t) => t.label).join("\n"))}</textarea></label>
    <p class="small muted">Removing a tag keeps your old check-ins; it just isn't offered any more.</p>${actions()}`,
  async (fd) => {
    const old = moodTags();
    const labels = [...new Set(String(fd.get("tags")).split("\n").map((s) => s.trim()).filter(Boolean))];
    const tags = labels.map((label) => old.find((t) => t.label.toLowerCase() === label.toLowerCase()) || { id: uuid(), label });
    await saveSettings({ moodTags: tags });
  });
}

// ---------- spending grid (Money tab) ----------
function spendingGrid() {
  const t = today(), from = Money.addDays(Habits.weekStart(t), -7 * (GRID_WEEKS - 1));
  const daily = new Map();
  for (const e of liveEntries()) {
    if (e.kind === "income" || e.date < from || e.date > t) continue;
    daily.set(e.date, (daily.get(e.date) || 0) + Money.entryValue(e, cur(), S.settings.rate));
  }
  if (!daily.size) return "";
  const vals = [...daily.values()].sort((a, b) => a - b);
  const q = (p) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))];
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  const cell = (d) => { const v = daily.get(d); return !v ? "l0" : v <= a ? "s1" : v <= b ? "s2" : v <= c ? "s3" : "s4"; };
  return `<h2>Spending · last 12 months</h2><section class="card">${grid(cell)}${legend(["l0", "s1", "s2", "s3", "s4"])}</section>`;
}

// ---------- Settings ----------
function renderSettings() {
  const st = S.settings, tg = targets();
  const repeats = [...S.repeats.values()].filter((r) => !r.deleted);
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  return `<h1>Settings</h1>
    <h2>Currency</h2><section class="card">
      <div class="seg">${["VND", "SGD"].map((c) => `<button data-action="set-cur" data-cur="${c}" class="${st.currency === c ? "on" : ""}">${c === "VND" ? "₫ VND" : "S$ SGD"}</button>`).join("")}</div>
      <p class="small muted">Used for amounts typed without a currency, and for totals and budgets.</p>
      <label class="field"><span>Exchange rate: 1 S$ = … ₫</span><input id="rate" inputmode="numeric" value="${st.rate}"></label>
      <p class="small muted">Each entry keeps the rate from the day it was saved.</p></section>
    <h2>Money</h2><ul class="list">
      <li class="tap" data-action="goto-budgets"><span class="em">🎯</span><div class="mid">Budgets</div><span class="chev">›</span></li>
      <li class="tap" data-action="edit-targets"><span class="em">📊</span><div class="mid"><div>50/30/20 targets</div>
        <div class="small muted">Needs ${tg.need} % · Wants ${tg.want} % · Saved ${tg.save} %</div></div><span class="chev">›</span></li></ul>
    <h2>Categories</h2><ul class="list">${cats().map((c) => `<li class="tap" data-action="edit-cat" data-id="${c.id}">
      <span class="em">${esc(c.emoji)}</span><div class="mid"><div>${esc(c.name)}${c.hidden ? ' <span class="small muted">(hidden)</span>' : ""}</div>
      <div class="small muted">${c.group === "need" ? "Need" : c.group === "want" ? "Want" : "Income"}${c.rollover ? " · rolls over" : ""}</div></div>
      <span class="chev">›</span></li>`).join("")}
      <li class="tap" data-action="edit-cat" data-id=""><span class="em">＋</span><div class="mid link">Add category</div></li></ul>
    <h2>Repeating</h2><ul class="list">${repeats.length ? repeats.map((r) => `<li class="tap" data-action="edit-repeat" data-id="${r.id}">
      <span class="em">${esc(cat(r.categoryId).emoji)}</span><div class="mid"><div>${esc(r.note || cat(r.categoryId).name)}</div>
      <div class="small muted">${r.active ? `Every month on the ${ordinal(r.day)}` : "Stopped"}</div></div>
      <span class="amt ${r.kind === "income" ? "in" : ""}">${r.kind === "income" ? "+" : ""}${short(r.amount, r.currency)}</span></li>`).join("")
      : `<li class="empty small">Nothing yet. Save your salary and tap Repeat, or add one here.</li>`}
      <li class="tap" data-action="edit-repeat" data-id=""><span class="em">＋</span><div class="mid link">Add repeating entry</div></li></ul>
    <h2>Habits</h2><ul class="list">${liveHabits(true).map((h) => `<li class="tap" data-action="edit-habit" data-id="${h.id}">
      <span class="em">${esc(h.emoji)}</span><div class="mid"><div>${esc(h.name)}${h.archived ? ' <span class="small muted">(archived)</span>' : ""}</div>
      <div class="small muted">${schedule(h)}</div></div><span class="chev">›</span></li>`).join("")}
      <li class="tap" data-action="edit-habit" data-id=""><span class="em">＋</span><div class="mid link">Add habit</div></li></ul>
    <h2>Mood</h2><ul class="list"><li class="tap" data-action="edit-tags"><span class="em">🏷️</span>
      <div class="mid"><div>Mood tags</div><div class="small muted">${esc(moodTags().map((t) => t.label).join(", "))}</div></div><span class="chev">›</span></li></ul>
    <h2>Backup</h2><section class="card">
      <div class="row"><span>Last backup</span><b>${S.lastBackup ? new Date(S.lastBackup).toLocaleString("en-GB") : "never"}</b></div>
      <p class="small muted">Back up, then choose Save to Files → iCloud Drive → KhangJournal → Data.
        Restore only adds what's missing; it never erases anything.</p>
      <div style="display:flex;gap:8px"><button class="btn" data-action="backup" style="flex:1">Backup…</button>
        <button class="btn plain" data-action="restore" style="flex:1">Restore…</button></div></section>
    <h2>About</h2><section class="card small">
      <div class="row"><span>Version</span><span>${VERSION}</span></div>
      <div class="row"><span>Opened from home screen</span><span>${standalone ? "yes" : "no: Share → Add to Home Screen"}</span></div>
      <div class="row"><span>Works offline</span><span>${navigator.serviceWorker?.controller ? "yes" : "not yet (reopen once)"}</span></div>
      <div class="row"><span>Storage kept</span><span>${S.persisted === null ? "unknown" : S.persisted ? "yes" : "no"}</span></div>
      <div class="row"><span>Entries</span><span>${liveEntries().length}</span></div></section>`;
}

// ---------- sheets ----------
function openEntrySheet(id) {
  const e = S.entries.get(id);
  if (!e) return;
  const opts = cats((c) => !c.hidden || c.id === e.categoryId)
    .map((c) => `<option value="${c.id}" ${c.id === e.categoryId ? "selected" : ""}>${esc(c.emoji + " " + c.name)}</option>`).join("");
  sheet(`<h3>Edit entry</h3>
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Amount</span>
      <input name="amount" value="${plainAmount(e.amount, e.currency)}" autocapitalize="off"></label>
      <label class="field" style="width:110px"><span>Currency</span><select name="currency">
        <option value="VND" ${e.currency === "VND" ? "selected" : ""}>₫ VND</option>
        <option value="SGD" ${e.currency === "SGD" ? "selected" : ""}>S$ SGD</option></select></label></div>
    <label class="field"><span>Category</span><select name="categoryId">${opts}</select></label>
    <label class="field"><span>Note</span><input name="note" value="${esc(e.note)}"></label>
    <label class="field"><span>Date</span><input type="date" name="date" value="${e.date}"></label>
    ${e.repeatId ? `<p class="small muted">🔁 Added by a repeating entry. Editing this month doesn't change the repeat.</p>`
      : `<button type="button" class="link" data-action="repeat-entry" data-id="${esc(e.id)}" style="margin:0 0 8px">🔁 Repeat this every month</button>`}
    ${actions(`<button type="button" class="btn danger" data-action="delete-entry" data-id="${esc(e.id)}">Delete</button>`)}`,
  async (fd) => {
    const currency = fd.get("currency");
    const p = Parse.parseAmount(String(fd.get("amount")).trim(), currency);
    if (!p || p.amount <= 0) throw new Error("Enter an amount");
    const categoryId = fd.get("categoryId");
    await save("entries", [{ ...e, amount: p.amount, currency: p.currency, categoryId,
      kind: categoryId === "income" ? "income" : "expense", note: String(fd.get("note")).trim(), date: fd.get("date") || e.date }]);
  });
}

function openBudgetSheet(id) {
  const m = S.month, b = Money.budgetFor([...S.budgets.values()], id, m);
  const c = id === "__all" ? null : cat(id);
  const value = b ? plainAmount(Money.convert(b.amount, b.currency, cur(), S.settings.rate), cur()) : "";
  sheet(`<h3>${c ? esc(c.emoji + " " + c.name) : "🎯 Overall budget"}</h3>
    <label class="field"><span>Monthly budget in ${sym()}, from ${monthLabel(m)} on</span>
      <input name="amount" value="${value}" placeholder="e.g. 3tr" autocapitalize="off"></label>
    ${c ? `<label class="check"><input type="checkbox" name="rollover" ${c.rollover ? "checked" : ""}>
      Roll over: what's left (or overspent) moves to next month</label>` : ""}
    ${actions(b ? `<button type="button" class="btn danger" data-action="clear-budget" data-id="${id}">Remove</button>` : "")}`,
  async (fd) => {
    const raw = String(fd.get("amount") || "").trim();
    const amount = raw ? readAmount(raw, cur()) : 0;
    await save("budgets", [{ id: id + "@" + m, categoryId: id, from: m, amount, currency: cur() }]);
    if (c) {
      const ro = fd.get("rollover") === "on";
      if (ro !== !!c.rollover) await save("categories", [{ ...c, rollover: ro, rolloverFrom: ro ? m : c.rolloverFrom }]);
    }
  });
}

function openSuggestSheet() {
  const m = S.month, c = calc(), tg = targets();
  const last = c.totals(Money.addMonths(m, -1));
  const inc = c.totals(m).income || last.income;
  sheet(`<h3>Suggest budgets (50/30/20)</h3>
    <label class="field"><span>Monthly income in ${sym()}</span>
      <input name="income" value="${inc ? plainAmount(inc, cur()) : ""}" placeholder="e.g. 25tr" autocapitalize="off"></label>
    <p class="small muted">Needs get ${tg.need} % and Wants ${tg.want} %, so ${tg.save} % is left to save.
      Each part is spread over its categories by last month's spending (evenly if there was none).
      This replaces the category budgets from ${monthLabel(m)} on. You can adjust each one afterwards.</p>
    <div class="sheet-actions"><span class="spacer"></span><button class="btn" type="submit">Apply</button>
      <button type="button" class="btn plain" data-action="close">Cancel</button></div>`,
  async (fd) => {
    const income = readAmount(fd.get("income"), cur());
    if (!income) throw new Error("Enter your monthly income");
    const sug = Money.suggestBudgets(income, cats(), last.byCat, tg, cur());
    await save("budgets", [...sug].map(([id, amount]) => ({ id: id + "@" + m, categoryId: id, from: m, amount, currency: cur() })));
    toast("Budgets set. Tap any category to adjust it.");
  });
}

function openTargetsSheet() {
  const tg = targets();
  const f = (k, label) => `<label class="field"><span>${label} %</span><input name="${k}" inputmode="numeric" value="${tg[k]}"></label>`;
  sheet(`<h3>50/30/20 targets</h3>${f("need", "Needs")}${f("want", "Wants")}${f("save", "Saved")}
    <p class="small muted">The three should add up to 100. 50/30/20 is the usual starting point; where living costs are high, Needs often take more.</p>
    ${actions()}`,
  async (fd) => {
    const t = { need: Number(fd.get("need")), want: Number(fd.get("want")), save: Number(fd.get("save")) };
    if (Object.values(t).some((v) => !isFinite(v) || v < 0)) throw new Error("Enter numbers");
    if (t.need + t.want + t.save !== 100) throw new Error("The three must add up to 100");
    await saveSettings({ targets: t });
  });
}

function openCatSheet(id) {
  const c = id ? cat(id) : { id: "", emoji: "🏷️", name: "", group: "want", keywords: [], hidden: false };
  const isIncome = c.group === "income";
  sheet(`<h3>${id ? "Edit category" : "New category"}</h3>
    <div style="display:flex;gap:8px"><label class="field" style="width:76px"><span>Emoji</span><input name="emoji" value="${esc(c.emoji)}"></label>
      <label class="field" style="flex:1"><span>Name</span><input name="name" value="${esc(c.name)}"></label></div>
    ${isIncome ? "" : `<label class="field"><span>Counts as</span><select name="group">
      <option value="need" ${c.group === "need" ? "selected" : ""}>Need</option>
      <option value="want" ${c.group === "want" ? "selected" : ""}>Want</option></select></label>`}
    <label class="field"><span>Keywords, comma separated: notes with these words pick this category</span>
      <textarea name="keywords">${esc((c.keywords || []).join(", "))}</textarea></label>
    ${["income", "other"].includes(c.id) ? "" : `<label class="check"><input type="checkbox" name="hidden" ${c.hidden ? "checked" : ""}> Hide (old entries keep it)</label>`}
    ${actions()}`,
  async (fd) => {
    const name = String(fd.get("name")).trim();
    if (!name) throw new Error("Enter a name");
    await save("categories", [{ ...c, id: c.id || uuid(), emoji: String(fd.get("emoji")).trim() || "🏷️", name,
      group: isIncome ? "income" : fd.get("group"),
      keywords: String(fd.get("keywords")).split(",").map((s) => s.trim()).filter(Boolean),
      hidden: fd.get("hidden") === "on", order: c.order ?? cats().length }]);
  });
}

function openRepeatSheet(id) {
  const t = today();
  const r = id ? S.repeats.get(id)
    : { id: "", note: "", amount: "", currency: cur(), categoryId: "income", kind: "income", day: Number(t.slice(8)), active: true };
  const opts = cats((c) => !c.hidden || c.id === r.categoryId)
    .map((c) => `<option value="${c.id}" ${c.id === r.categoryId ? "selected" : ""}>${esc(c.emoji + " " + c.name)}</option>`).join("");
  sheet(`<h3>${id ? "Repeating entry" : "New repeating entry"}</h3>
    <label class="field"><span>Name</span><input name="note" value="${esc(r.note)}" placeholder="e.g. Salary, Rent, Netflix"></label>
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Amount</span>
      <input name="amount" value="${r.amount === "" ? "" : plainAmount(r.amount, r.currency)}" placeholder="e.g. 25tr" autocapitalize="off"></label>
      <label class="field" style="width:110px"><span>Currency</span><select name="currency">
        <option value="VND" ${r.currency === "VND" ? "selected" : ""}>₫ VND</option>
        <option value="SGD" ${r.currency === "SGD" ? "selected" : ""}>S$ SGD</option></select></label></div>
    <label class="field"><span>Category</span><select name="categoryId">${opts}</select></label>
    <label class="field"><span>Day of the month (29–31 fall on the last day of shorter months)</span>
      <input name="day" inputmode="numeric" value="${r.day}"></label>
    <label class="check"><input type="checkbox" name="active" ${r.active ? "checked" : ""}> Active</label>
    <p class="small muted">It's added the first time you open the app on or after that day. A change applies from the next one; past months stay as they are.</p>
    ${actions(id ? `<button type="button" class="btn danger" data-action="delete-repeat" data-id="${id}">Delete</button>` : "")}`,
  async (fd) => {
    const currency = fd.get("currency");
    const p = Parse.parseAmount(String(fd.get("amount")).trim(), currency);
    if (!p || p.amount <= 0) throw new Error("Enter an amount");
    const day = Math.round(Number(fd.get("day")));
    if (!(day >= 1 && day <= 31)) throw new Error("Day must be 1 to 31");
    const categoryId = fd.get("categoryId");
    const startMonth = r.startMonth || (day >= Number(t.slice(8)) ? Money.monthOf(t) : Money.addMonths(Money.monthOf(t), 1));
    await save("repeats", [{ ...r, id: r.id || uuid(), note: String(fd.get("note")).trim() || cat(categoryId).name,
      amount: p.amount, currency: p.currency, categoryId, kind: categoryId === "income" ? "income" : "expense",
      day, active: fd.get("active") === "on", startMonth }]);
    await applyRepeats();
  });
}

function welcome() {
  const d = $("#sheet");
  d.innerHTML = `<div class="welcome"><h3>Welcome to KhangJournal</h3><p>Which currency do you use most?</p>
    <div class="seg"><button data-action="welcome" data-cur="VND">₫ VND</button><button data-action="welcome" data-cur="SGD">S$ SGD</button></div>
    <p class="small muted">Amounts typed without a currency use it, and totals are shown in it. You can switch any time.</p></div>`;
  d.oncancel = (ev) => ev.preventDefault();
  d.showModal();
}

// ---------- backup / restore ----------
async function backup() {
  const stores = {};
  for (const s of DB.STORES) stores[s] = s === "settings" ? [S.settings] : [...S[s].values()];
  const now = nowIso();
  const data = Merge.makeBackup(stores, S.deviceId, now);
  const name = `KhangJournal-backup-${today()}-${new Date().toTimeString().slice(0, 8).replace(/:/g, "")}.json`;
  const file = new File([JSON.stringify(data)], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    S.lastBackup = now;
    await DB.setMeta("last_backup", now);
    toast("Backup ready");
  } catch (err) {
    if (err.name !== "AbortError") toast("Backup failed: " + err.message);
  }
  render();
}

async function restore(file) {
  const stores = Merge.checkBackup(JSON.parse(await file.text()));
  let n = 0;
  for (const [s, list] of Object.entries(stores)) {
    const existing = s === "settings" ? new Map(S.settings?.updated_at ? [["settings", S.settings]] : []) : S[s];
    const writes = Merge.mergeRecords(existing, list);
    if (writes.length) { await DB.put(s, writes); n += writes.length; }
  }
  await load();
  render();
  toast(n ? `Restored ${n} new or updated records` : "Nothing new in that backup");
}

// ---------- events ----------
async function onAction(el) {
  const a = el.dataset.action, id = el.dataset.id;
  switch (a) {
    case "tab":
      S.tab = el.dataset.tab; S.view = { name: "main" }; S.habitView = { name: "main" }; S.draft = { catId: null };
      render(); scrollTo(0, 0); break;
    case "month": S.month = Money.addMonths(S.month, Number(el.dataset.d)); render(); break;
    case "view":
      S.view = { name: el.dataset.view, id, group: el.dataset.group };
      if (S.tab !== "money") S.tab = "money";
      render(); scrollTo(0, 0); break;
    case "back": S.view = { name: "main" }; render(); break;
    case "goto-budgets": S.tab = "money"; S.view = { name: "budgets" }; render(); scrollTo(0, 0); break;
    case "toggle-cur":
    case "set-cur": {
      const keep = $("#qe-text")?.value;
      await saveSettings({ currency: a === "set-cur" ? el.dataset.cur : cur() === "VND" ? "SGD" : "VND" });
      render();
      if (keep && $("#qe-text")) { $("#qe-text").value = keep; updatePreview(); }
      break;
    }
    case "qe-cat": S.draft.catId = id; updatePreview(); break;
    case "edit-entry": openEntrySheet(id); break;
    case "delete-entry": {
      const e = S.entries.get(id);
      await save("entries", [{ ...e, deleted: true }]);
      $("#sheet").close(); render();
      toast("Deleted", [{ label: "Undo", fn: async () => { await save("entries", [{ ...e, deleted: false }]); render(); } }]);
      break;
    }
    case "repeat-entry": $("#sheet").close(); await makeRepeat(S.entries.get(id)); break;
    case "edit-budget": openBudgetSheet(id); break;
    case "clear-budget":
      await save("budgets", [{ id: id + "@" + S.month, categoryId: id, from: S.month, amount: 0, currency: cur() }]);
      $("#sheet").close(); render(); break;
    case "suggest": openSuggestSheet(); break;
    case "edit-targets": openTargetsSheet(); break;
    case "edit-cat": openCatSheet(id); break;
    case "edit-repeat": openRepeatSheet(id); break;
    case "delete-repeat":
      await save("repeats", [{ ...S.repeats.get(id), deleted: true }]);
      $("#sheet").close(); render(); toast("Repeat deleted. Entries already added stay."); break;
    case "backup": await backup(); break;
    case "restore": $("#restore-file").click(); break;
    case "close": $("#sheet").close(); break;
    case "calview": S.cal[el.dataset.tab] = el.dataset.v; render(); break;
    case "calmonth": S.calMonth[el.dataset.tab] = Money.addMonths(S.calMonth[el.dataset.tab], Number(el.dataset.d)); render(); break;
    case "day": openDaySheet(el.dataset.date); break;
    case "habit-tap": await habitTap(S.habits.get(id), el.dataset.date); render(); break;
    case "habit-open": S.tab = "habits"; S.habitView = { name: "detail", id }; $("#sheet").close(); render(); scrollTo(0, 0); break;
    case "habit-back": S.habitView = { name: "main" }; render(); break;
    case "edit-habit": openHabitSheet(id); break;
    case "delete-habit": {
      const h = S.habits.get(id);
      await save("habits", [{ ...h, deleted: true }]);
      $("#sheet").close(); S.habitView = { name: "main" }; render();
      toast(`${h.name} deleted`, [{ label: "Undo", fn: async () => { await save("habits", [{ ...h, deleted: false }]); render(); } }]);
      break;
    }
    case "day-set": {
      const h = S.habits.get(id), d = el.dataset.date, l = Habits.logOf(S.habitlogs, h, d);
      await setLog(h, d, l?.status === el.dataset.status ? null : el.dataset.status, l?.count || 0);
      render(); refreshDay(); break;
    }
    case "day-count": {
      const h = S.habits.get(id), d = el.dataset.date, l = Habits.logOf(S.habitlogs, h, d);
      const c = Math.max(0, (l?.count || 0) + Number(el.dataset.d));
      await setLog(h, d, c >= h.target ? "done" : l?.status === "skip" ? "skip" : null, c);
      render(); refreshDay(); break;
    }
    case "mood-add": await addMood(Number(el.dataset.level), el.dataset.date || today()); render(); refreshDay(); break;
    case "mood-tag": {
      const m = S.moods.get(id), tag = el.dataset.tag;
      await save("moods", [{ ...m, tags: m.tags.includes(tag) ? m.tags.filter((x) => x !== tag) : [...m.tags, tag] }]);
      render(); break;
    }
    case "edit-mood": openMoodSheet(id); break;
    case "mood-del": {
      const m = S.moods.get(id);
      await save("moods", [{ ...m, deleted: true }]);
      $("#sheet").close(); render();
      toast("Check-in deleted", [{ label: "Undo", fn: async () => { await save("moods", [{ ...m, deleted: false }]); render(); } }]);
      break;
    }
    case "edit-tags": openTagsSheet(); break;
    case "welcome":
      await saveSettings({ currency: el.dataset.cur });
      $("#sheet").oncancel = null; $("#sheet").close();
      await applyRepeats(); render(); break;
  }
}

document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-action]");
  if (el) onAction(el).catch((err) => toast(err.message));
});
document.addEventListener("submit", (ev) => {
  if (ev.target.dataset.form === "qe") { ev.preventDefault(); submitQuick().catch((err) => toast(err.message)); }
});
document.addEventListener("input", (ev) => { if (ev.target.id === "qe-text") updatePreview(); });
document.addEventListener("change", async (ev) => {
  if (ev.target.id === "rate") {
    const v = Number(String(ev.target.value).replace(/[.,\s]/g, ""));
    if (v > 0) { await saveSettings({ rate: v }); toast(`1 S$ = ${v.toLocaleString("vi-VN")} ₫`); }
    else { ev.target.value = S.settings.rate; toast("Enter a rate, e.g. 19500"); }
  }
});
$("#restore-file").onchange = async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = "";
  if (f) restore(f).catch((err) => toast("Restore failed: " + err.message));
};
// Back on screen: add repeats that came due, and refresh if the day changed.
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !S.settings?.updated_at) return;
  await applyRepeats();
  if (S.day !== today()) {
    S.day = today(); S.month = Money.monthOf(S.day);
    S.calMonth = { habits: S.month, mood: S.month }; S.lastMood = null;
  }
  if (!$("#sheet").open && document.activeElement?.id !== "qe-text") render();
});

// ---------- start ----------
(async () => {
  await load();
  S.deviceId = (await DB.getMeta("device_id")) || uuid();
  await DB.setMeta("device_id", S.deviceId);
  S.lastBackup = (await DB.getMeta("last_backup")) || null;
  if (!S.categories.size) await save("categories", Defaults.starterCategories(nowIso(), Money.monthOf(today())));
  if (!(await DB.getMeta("seeded_habits"))) { // once only, so deleting Jogging doesn't bring it back
    if (!S.habits.size) await save("habits", [Defaults.starterHabit(today())]);
    await DB.setMeta("seeded_habits", true);
  }
  navigator.storage?.persisted?.().then((p) => { S.persisted = p; });
  // Not awaited: some browsers wait on a permission decision before answering.
  navigator.storage?.persist?.().then((p) => { S.persisted = p; }, () => {});
  if ("serviceWorker" in navigator) {
    // A new version taking over an old one reloads once, so the new files show straight away.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js");
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) location.reload(); });
  }
  if (!S.settings) {
    S.settings = { id: "settings", currency: "VND", rate: 19500, targets: { need: 50, want: 30, save: 20 } };
    render();
    welcome();
  } else {
    S.settings.targets ??= { need: 50, want: 30, save: 20 };
    await applyRepeats();
    render();
  }
})();
