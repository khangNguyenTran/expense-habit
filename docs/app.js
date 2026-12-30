// KhangJournal phone app: screens and storage glue.
// The maths lives in money.js, quick-entry parsing in parse.js, the backup format in merge.js.
const VERSION = "0.6.6";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nowIso = () => new Date().toISOString();
const today = () => Money.localDate();
const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const uuid = () => crypto.randomUUID();

const S = {
  entries: new Map(), categories: new Map(), budgets: new Map(), repeats: new Map(), settings: null,
  habits: new Map(), habitlogs: new Map(), moods: new Map(), wallets: new Map(), goals: new Map(), debts: new Map(),
  backupPw: null, reviewSeen: null, showPaid: false, inCur: null, undos: [], editFx: null,
  hist: null, lock: null, lockedAt: null, hiddenAt: null,
  tab: "today", view: { name: "main" }, month: Money.monthOf(Money.localDate()), day: Money.localDate(),
  habitView: { name: "main" }, cal: { habits: "grid", mood: "grid", money: "grid" },
  calMonth: { habits: Money.monthOf(Money.localDate()), mood: Money.monthOf(Money.localDate()), money: Money.monthOf(Money.localDate()) },
  lastMood: null, daySheet: null, fold: {}, back: [], budgetPeriod: "month",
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
const SYM = { VND: "₫", SGD: "S$", USD: "US$" };
const sym = (c = cur()) => SYM[c] || c;
// Rates typed in Settings, as a table (see money.js); old data only had VND per SGD.
const fxNow = () => S.settings.fx || Money.table(S.settings.rate);
const inMain = (amount, c) => Money.convert(amount, c, cur(), fxNow());
// Quick entry's currency: the main one unless the currency button was tapped.
const inCur = () => S.inCur || cur();
function fmt(v, c = cur()) {
  const sign = v < 0 ? "−" : "";
  if (c !== "VND") return sign + sym(c) + Math.abs(v).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign + Math.round(Math.abs(v)).toLocaleString("vi-VN") + " ₫";
}
// Compact amounts for tight spots: 7.8tr, 140k, S$12.5
function short(v, c = cur()) {
  if (c !== "VND") return fmt(v, c).replace(/\.00$/, "");
  const a = Math.abs(v), sign = v < 0 ? "−" : "";
  const trim = (s) => s.replace(/\.0+$|(\.\d*?)0+$/, "$1");
  if (a >= 1e6) return sign + trim((a / 1e6).toFixed(a >= 1e7 ? 1 : 2)) + "tr";
  if (a >= 1e3) return sign + Math.round(a / 1e3) + "k";
  return sign + Math.round(a);
}
const plainAmount = (v, c) => (c === "VND" ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
// A rate reads "1 stronger = … weaker": 1 US$ = S$ 1.35, 1 S$ = ₫ 19,500.
const STRONG = ["USD", "SGD", "VND"];
const pairOf = (c, main) => (STRONG.indexOf(c) < STRONG.indexOf(main) ? [c, main] : [main, c]);
const pairLabel = (c, main) => { const [a, b] = pairOf(c, main); return `1 ${sym(a)} = … ${sym(b)}`; };
function pairValue(t, c, main) {
  const [a, b] = pairOf(c, main);
  return t[a] > 0 && t[b] > 0 ? t[b] / t[a] : null;
}
function rateText(v, c, main) {
  if (v == null) return "";
  return pairOf(c, main)[1] === "VND" ? String(Math.round(v)) : String(Math.round(v * 10000) / 10000);
}
function readRate(raw, c, main) {
  const s = String(raw || "").trim();
  // ₫ rates are big whole numbers (19.500 or 19,500); others have a decimal point (1.35 or 1,35)
  const v = pairOf(c, main)[1] === "VND" ? Number(s.replace(/[.,\s]/g, "")) : Number(s.replace(",", "."));
  if (!(v > 0)) throw new Error(`Type the rate: ${pairLabel(c, main)}`);
  return v;
}
// Set one pair in a table, keeping the main currency where it is.
function withPair(t, c, main, v) {
  const [a, b] = pairOf(c, main);      // t[b] = v * t[a]
  if (t[main] > 0) return { ...t, [c]: c === b ? v * t[main] : t[main] / v };
  if (t[c] > 0) return { ...t, [main]: main === b ? v * t[c] : t[c] / v };
  return { ...t, [main]: 1, [c]: c === b ? v : 1 / v };
}

function monthLabel(m) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });
}
// "December 2026" in a month bar: tap the month for a month calendar, the year for a year calendar.
// scope: "money" (the Money tab's month) or the tab of a Month calendar ("habits", "mood", "money").
function monthTitle(m, scope) {
  const [mon, yr] = monthLabel(m).split(" ");
  return `<strong><button class="mt" data-action="pick-month" data-scope="${scope}">${mon}</button> ` +
    `<button class="mt" data-action="pick-year" data-scope="${scope}">${yr}</button></strong>`;
}
const scopeMonth = (scope) => (scope === "money" ? S.month : S.calMonth[scope]);
function setScopeMonth(scope, m) {
  if (scope === "money") { S.month = m; S.calMonth.money = m; } else S.calMonth[scope] = m;
}
const closeRow = `<div class="sheet-actions"><span class="spacer"></span><button type="button" class="btn plain" data-action="close">Close</button></div>`;
function openMonthPicker(scope, year) {
  const sel = scopeMonth(scope), y = year || Number(sel.slice(0, 4)), now = Money.monthOf(today());
  const c = scope === "money" ? calc() : null;
  const cells = Array.from({ length: 12 }, (_, i) => {
    const m = `${y}-${String(i + 1).padStart(2, "0")}`;
    const spent = c ? c.totals(m).spent : 0;
    const name = new Date(y, i, 1).toLocaleString("en-GB", { month: "short" });
    return `<button type="button" class="${m === sel ? "on" : ""}${m === now ? " now" : ""}" data-action="pick-go" data-scope="${scope}" data-m="${m}">
      <b>${name}</b>${c ? `<span class="small">${spent ? short(spent) : "–"}</span>` : ""}</button>`;
  }).join("");
  sheet(`<div class="pickhead"><button type="button" data-action="pick-month" data-scope="${scope}" data-year="${y - 1}" aria-label="Previous year">‹</button>
    <button type="button" class="link" data-action="pick-year" data-scope="${scope}">${y}</button>
    <button type="button" data-action="pick-month" data-scope="${scope}" data-year="${y + 1}" aria-label="Next year">›</button></div>
    <div class="mgrid">${cells}</div>${closeRow}`, () => {});
}
function openYearPicker(scope) {
  const sel = Number(scopeMonth(scope).slice(0, 4)), now = Number(today().slice(0, 4));
  const dated = [...liveEntries(), ...liveMoods(), ...[...S.habitlogs.values()].filter((l) => !l.deleted)].map((r) => Number(r.date.slice(0, 4)));
  const from = Math.min(sel, now - 1, ...dated), to = Math.max(sel, now + 1);
  const c = scope === "money" ? calc() : null;
  const yearSpent = (y) => Array.from({ length: 12 }, (_, i) => c.totals(`${y}-${String(i + 1).padStart(2, "0")}`).spent).reduce((a, b) => a + b, 0);
  const cells = [];
  for (let y = to; y >= from; y--) {
    const spent = c ? yearSpent(y) : 0;
    cells.push(`<button type="button" class="${y === sel ? "on" : ""}${y === now ? " now" : ""}" data-action="pick-month" data-scope="${scope}" data-year="${y}">
      <b>${y}</b>${c ? `<span class="small">${spent ? short(spent) : "–"}</span>` : ""}</button>`);
  }
  sheet(`<h3>Pick a year</h3><div class="mgrid">${cells.join("")}</div>${closeRow}`, () => {});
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
  toast.undo = actions.find((a) => a.label === "Undo")?.fn || null;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), actions.length ? 6000 : 2500);
}
// Swipe the toast: left closes it, right runs its Undo (one without Undo closes either way).
(function () {
  const t = $("#toast");
  let x0 = null, dx = 0;
  t.addEventListener("touchstart", (ev) => {
    x0 = ev.touches[0].clientX; dx = 0;
    clearTimeout(toast.timer);
    t.style.transition = "none";
  }, { passive: true });
  t.addEventListener("touchmove", (ev) => {
    if (x0 === null) return;
    dx = ev.touches[0].clientX - x0;
    t.style.transform = `translateX(${dx}px)`;
    t.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 300));
  }, { passive: true });
  t.addEventListener("touchend", () => {
    if (x0 === null) return;
    x0 = null;
    t.style.transition = ""; t.style.transform = ""; t.style.opacity = "";
    if (Math.abs(dx) < 60) { toast.timer = setTimeout(() => t.classList.remove("show"), 4000); return; }
    t.classList.remove("show");
    if (dx > 0 && toast.undo) toast.undo();
  });
})();

// ---------- undo ----------
// Each change that offers Undo is kept as data: the record as it was, and the stamp the change wrote.
// So the list at the end of Money survives a restart, and a record changed since is left alone.
function undoable(msg, store, before, after, extra = [], label = msg) {
  const u = { id: uuid(), msg: label, at: nowIso(), store, before, stamp: after.updated_at, done: false };
  S.undos = [u, ...S.undos].slice(0, 30);
  DB.setMeta("undo_log", S.undos);
  toast(msg, [{ label: "Undo", fn: () => undo(u.id) }, ...extra]);
}
const undoStale = (u) => S[u.store]?.get(u.before.id)?.updated_at !== u.stamp;
async function undo(id) {
  const u = S.undos.find((x) => x.id === id);
  if (!u || u.done) return;
  if (undoStale(u)) { toast("It was changed since, so it can't be undone"); render(); return; }
  await save(u.store, [u.before]);
  if (u.store === "moods") S.lastMood = null;
  u.done = true;
  await DB.setMeta("undo_log", S.undos);
  render(); refreshDay();
  toast("Undone");
}
function undoCard() {
  if (!S.undos.length) return "";
  const when = (iso) => { const d = new Date(iso); return dayLabel(Money.localDate(d)) + " " + d.toTimeString().slice(0, 5); };
  return `<h2>↩️ Recent changes</h2><ul class="list">${S.undos.slice(0, 15).map((u) => `<li><div class="mid">
    <div class="${u.done ? "muted" : ""}">${esc(u.msg)}</div><div class="small muted">${when(u.at)}</div></div>
    ${u.done ? `<span class="small muted">Undone</span>` : undoStale(u) ? `<span class="small muted">Changed since</span>`
      : `<button class="btn plain" data-action="undo" data-id="${u.id}">Undo</button>`}</li>`).join("")}</ul>`;
}

// ---------- sheet (bottom dialog) ----------
function sheet(html, onSubmit) {
  const d = $("#sheet");
  S.daySheet = null;
  d.classList.remove("frozen");
  // The empty autofocus span takes the dialog's first focus, so opening a sheet doesn't pop up the keyboard.
  d.innerHTML = `<form id="sheet-form" novalidate><span class="nofocus" tabindex="-1" autofocus></span>${html}</form>`;
  const f = d.querySelector("form");
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      if ((await onSubmit(new FormData(f))) !== false) { d.close(); render(); }
    } catch (err) {
      // Shown inside the sheet: a toast would sit behind the open dialog where nobody sees it.
      let msg = f.querySelector(".sheet-err");
      if (!msg) {
        msg = document.createElement("p");
        msg.className = "sheet-err";
        const bar = f.querySelector(".sheet-actions");
        if (bar) bar.before(msg); else f.append(msg);
      }
      msg.textContent = err.message;
      msg.scrollIntoView({ block: "nearest" });
    }
  };
  if (!d.open) d.showModal();
}
const actions = (left = "") =>
  `<div class="sheet-actions">${left}<span class="spacer"></span><button class="btn" type="submit">Save</button>` +
  `<button type="button" class="btn plain" data-action="close">Cancel</button></div>`;
function readAmount(raw, currency) {
  const p = Parse.parseAmount(String(raw || "").trim(), currency);
  if (!p || p.amount < 0) throw new Error("Enter an amount, e.g. 45k, 3tr or 4.50");
  return p.currency === currency ? p.amount : Money.convert(p.amount, p.currency, currency, fxNow());
}
// Like readAmount, but a leading minus is allowed (a wallet can be overdrawn).
function readSigned(raw, currency) {
  const s = String(raw || "").trim();
  const neg = /^[-−]/.test(s);
  const v = readAmount(neg ? s.slice(1) : s, currency);
  return neg ? -v : v;
}

// ---------- render ----------
function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  const all = [...S.entries.values()];
  S.hist = Parse.buildHistory(all);
  const daily = Money.dailyByCategory(all, cur(), fxNow());
  Habits.useSpending((catId, d) => daily.get(catId + "@" + d) || 0);
  const screens = { today: renderToday, money: renderMoney, habits: renderHabits, mood: renderMood, settings: renderSettings };
  $("#view").innerHTML = screens[S.tab]();
  updatePreview();
  document.querySelectorAll(".gscroll").forEach((el) => { el.scrollLeft = el.scrollWidth; });
  // A redraw can replace the focused box without a focusout event, so drop the typing lock here.
  if (!document.activeElement?.matches?.(MONEY_INPUTS)) document.documentElement.classList.remove("typing");
}

// Quick entry: one box for "45k pho", a currency chip and Add.
function quickEntry() {
  return `<form class="qe" data-form="qe">
    ${usualChips()}
    <div class="qe-row">
      <input id="qe-text" name="text" placeholder="45k pho · +25tr salary" autocomplete="off"
        autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <button type="button" class="curchip ${S.inCur ? "on" : ""}" data-action="toggle-cur">${sym(inCur())}</button>
      <button class="btn" type="submit">Add</button>
    </div>
    <div class="qe-preview" id="qe-preview"></div>
  </form>`;
}
function draftParse() {
  const input = $("#qe-text");
  if (!input) return null;
  const p = Parse.parseEntry(input.value, inCur());
  if (!p) return null;
  p.note = capFirst(p.note);
  const guess = p.income ? "income" : Parse.guessCategory(p.note, cats(), S.hist);
  const walletId = S.draft.walletId || (p.wallet && Parse.walletFor(p.wallet, liveWallets())) || defaultWallet();
  return { ...p, guess, walletId, unsure: !S.draft.catId && !guess, catId: S.draft.catId || guess || "other" };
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
  const conv = d.currency === cur() ? "" : fxNow()[d.currency] > 0 && fxNow()[cur()] > 0
    ? ` <span class="muted">≈ ${fmt(inMain(d.amount, d.currency))}</span>` : ` <span class="bad">· type the ${sym(d.currency)} rate in Settings</span>`;
  box.innerHTML = `<div><b class="amt">${inc ? "+" : ""}${fmt(d.amount, d.currency)}</b>${conv} · ` +
    `${esc(c.emoji + " " + c.name)}${d.unsure ? ' <span class="muted">(not sure)</span>' : ""} · ` +
    `${d.dayOffset ? "yesterday" : "today"}${d.note ? " · " + esc(d.note) : ""}` +
    `${liveWallets().length > 1 ? " · " + esc(wallet(d.walletId).emoji + " " + wallet(d.walletId).name) : ""}</div>` +
    `<button type="button" class="link small qe-more" data-action="qe-more">${S.draft.more ? "Hide choices ▴"
      : liveWallets().length > 1 ? "Change category or wallet ▾" : "Change category ▾"}</button>` +
    (S.draft.more ? `<div class="chips">${cats((x) => !x.hidden).map((x) =>
      `<button type="button" class="chip ${x.id === d.catId ? "on" : ""}" data-action="qe-cat" data-id="${x.id}">` +
      `${esc(x.emoji)} ${esc(x.name)}</button>`).join("")}</div>` +
    (liveWallets().length > 1 ? `<div class="chips">${liveWallets().map((w) =>
      `<button type="button" class="chip small-chip ${w.id === d.walletId ? "on" : ""}" data-action="qe-wallet" data-id="${w.id}">` +
      `${esc(w.emoji)} ${esc(w.name)}</button>`).join("")}</div>` : "") : "");
}

async function submitQuick() {
  const d = draftParse();
  if (!d) { toast("Type an amount first, e.g. 45k pho"); return; }
  if (d.currency !== cur() && !(fxNow()[d.currency] > 0 && fxNow()[cur()] > 0)) {
    toast(`Type the rate first: Settings → Currency → ${pairLabel(d.currency, cur())}`); return;
  }
  if (S.draft.catId && d.note && S.draft.catId !== d.guess) await learn(d.note, S.draft.catId);
  const [e] = await save("entries", [{
    id: uuid(), created_at: nowIso(), date: Money.addDays(today(), d.dayOffset),
    amount: d.amount, currency: d.currency, fx: fxNow(), note: d.note,
    categoryId: d.catId, kind: d.catId === "income" ? "income" : "expense", walletId: d.walletId,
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
  const acts = [];
  if (e.kind === "income") {
    msg += ` · repeat every month on the ${ordinal(Number(e.date.slice(8)))}?`;
    acts.push({ label: "Repeat", fn: () => makeRepeat(e) });
  } else {
    const w = [budgetWarning(e), limitWarning(e)].filter(Boolean).join(" · ");
    if (w) msg += " · " + w;
  }
  undoable(msg, "entries", { ...e, deleted: true }, e, acts, `Added ${e.note || c.name} ${fmt(e.amount, e.currency)}`);
}
const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

function budgetWarning(e) {
  const r = calc().categoryRows(Money.monthOf(e.date)).find((x) => x.cat.id === e.categoryId);
  if (!r || !r.budgeted || r.pct < 0.8) return "";
  return `${r.cat.name}: ${r.pct === Infinity ? "over" : Math.round(r.pct * 100) + " % of"} budget`;
}

// "Today: 230k of 200k" once a counted expense takes today or this week past 80 % of its limit.
function limitWarning(e) {
  if (e.date !== today() || (S.settings.limits?.exclude ?? Money.DEFAULT_EXCLUDE).includes(e.categoryId)) return "";
  const L = calc().limits(today()), out = [];
  for (const [k, name] of [["day", "Today"], ["week", "This week"]]) {
    const { limit, spent } = L[k];
    if (limit && spent >= limit * 0.8) out.push(`${name}: ${short(spent)} of ${short(limit)}`);
  }
  return out.join(" · ");
}

// ---------- repeating entries ----------
// 🔁 only while the entry's repeat is on.
const repeating = (e) => { const r = e.repeatId && S.repeats.get(e.repeatId); return !!(r && !r.deleted && r.active); };
async function makeRepeat(e) {
  const day = Number(e.date.slice(8));
  const amount = e.currency === cur() ? e.amount : Number(plainAmount(inMain(e.amount, e.currency), cur()));
  const [r] = await save("repeats", [{
    id: uuid(), note: e.note || cat(e.categoryId).name, amount, currency: cur(),
    categoryId: e.categoryId, kind: e.kind, day, active: true,
    startMonth: Money.addMonths(Money.monthOf(e.date), 1),
  }]);
  await save("entries", [{ ...S.entries.get(e.id), repeatId: r.id }]);
  toast(`Repeats on the ${ordinal(day)} of every month. Change it in Settings → Repeating.`);
  render();
}
async function applyRepeats() {
  const due = Money.dueRepeats([...S.repeats.values()], new Set(S.entries.keys()), today(), fxNow());
  if (!due.length) return;
  await save("entries", due.map((e) => ({ ...e, created_at: nowIso() })));
  toast("Added: " + due.map((e) => `${e.note || cat(e.categoryId).name} ${e.kind === "income" ? "+" : ""}${short(e.amount, e.currency)}`).join(", "));
}

// ---------- navigation ----------
// Inner screens (budgets, a category, a habit…) remember where you came from, so Back returns there.
function go(next) {
  S.back.push({ tab: S.tab, view: S.view, habitView: S.habitView, month: S.month, y: scrollY });
  S.tab = next.tab;
  S.view = next.view || { name: "main" };
  S.habitView = next.habitView || { name: "main" };
  render();
  scrollTo(0, 0);
}
function goBack() {
  const prev = S.back.pop();
  if (prev) Object.assign(S, { tab: prev.tab, view: prev.view, habitView: prev.habitView, month: prev.month ?? S.month });
  else { S.view = { name: "main" }; S.habitView = { name: "main" }; }
  render();
  scrollTo(0, prev?.y || 0);
}
function backButton() {
  const p = S.back.at(-1);
  let label;
  if (!p) label = S.tab === "habits" ? "Habits" : "Money";
  else if (p.tab === "money" && p.view.name !== "main")
    label = { budgets: "Budgets", group: p.view.group === "need" ? "Needs" : "Wants" }[p.view.name] || "Back";
  else if (p.tab === "habits" && p.habitView.name !== "main") label = "Back";
  else label = { today: "Today", money: "Money", habits: "Habits", mood: "Mood", settings: "Settings" }[p.tab];
  return `<button class="back" data-action="back">‹ ${label}</button>`;
}

// ---------- shared pieces ----------
// A row you can swipe left to delete. `kind` says what it removes ("entries" or "moods").
const swipeRow = (kind, id, action, inner) =>
  `<li class="tap swipe" data-action="${action}" data-id="${esc(id)}" data-kind="${kind}"><div class="sw">${inner}</div>` +
  `<button class="swipe-del" data-action="swipe-delete" data-kind="${kind}" data-id="${esc(id)}" tabindex="-1">Delete</button></li>`;

function entryRow(e) {
  if (e.kind === "goal") {
    const g = S.goals.get(e.goalId) || { emoji: "🎯", name: "Goal" };
    return swipeRow("entries", e.id, "goal-edit-from-entry", `<span class="em">${esc(g.emoji)}</span>
      <div class="mid"><div>${e.amount >= 0 ? "Saved for" : "Taken from"} ${esc(g.name)}</div><div class="small muted">Savings goal</div></div>
      <span class="amt">${e.amount >= 0 ? "" : "−"}${fmt(Math.abs(e.amount), e.currency)}</span>`);
  }
  if (e.kind === "transfer") {
    const a = wallet(e.walletId), b = wallet(e.toWalletId);
    return swipeRow("entries", e.id, "edit-entry", `<span class="em">⇄</span>
      <div class="mid"><div>${esc(e.note || "Transfer")}</div><div class="small muted">${esc(a.emoji + " " + a.name)} → ${esc(b.emoji + " " + b.name)}</div></div>
      <span class="amt">${fmt(e.amount, e.currency)}${e.toCurrency && e.toCurrency !== e.currency ? `<div class="small muted">→ ${fmt(e.toAmount, e.toCurrency)}</div>` : ""}</span>`);
  }
  const c = cat(e.categoryId), inc = e.kind === "income";
  const conv = e.currency !== cur() ? " · " + fmt(Money.entryValue(e, cur(), fxNow())) : "";
  const w = liveWallets().length > 1 ? " · " + wallet(e.walletId || defaultWallet()).emoji : "";
  return swipeRow("entries", e.id, "edit-entry", `<span class="em">${esc(c.emoji)}</span>
    <div class="mid"><div>${esc(e.note || c.name)}</div>
    <div class="small muted">${esc(c.name)}${repeating(e) ? " · 🔁" : ""}${w}${conv}</div></div>
    <span class="amt ${inc ? "in" : ""}">${inc ? "+" : ""}${fmt(e.amount, e.currency)}</span>`);
}

// Delete with Undo, for the Delete buttons and for swipes.
async function removeRecord(store, id) {
  const r = S[store].get(id);
  if (!r) return;
  const [after] = await save(store, [{ ...r, deleted: true }]);
  if ($("#sheet").open && !S.daySheet) $("#sheet").close();
  render(); refreshDay();
  const what = store === "entries" && r.amount != null ? ` ${r.note || cat(r.categoryId).name} ${fmt(r.amount, r.currency)}` : "";
  undoable(store === "moods" ? "Check-in deleted" : "Deleted" + what, store, { ...r, deleted: false }, after);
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
    const spent = es.filter((e) => e.kind === "expense").reduce((s, e) => s + Money.entryValue(e, cur(), fxNow()), 0);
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
  return `${backupBanner()}${reviewBanner()}<h1>Today <span class="muted small">${dayLabel(t, true)}</span></h1>
    <section class="card"><h2 class="tap" data-action="tab" data-tab="money">💰 Money ›</h2>
      ${limitRows(c.limits(t), c.spentOn(t))}${money}</section>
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
  if (S.view.name === "review") return renderReview();
  const t = today(), m = S.month, c = calc(), s = c.summary(m, t), isNow = m === Money.monthOf(t);
  const inMonth = liveEntries().filter((e) => Money.monthOf(e.date) === m);
  const todays = inMonth.filter((e) => e.date === t);
  const earlier = inMonth.filter((e) => e.date !== t);
  return `<div class="monthbar"><button data-action="month" data-d="-1" aria-label="Previous month">‹</button>
      ${monthTitle(m, "money")}<button data-action="month" data-d="1" aria-label="Next month">›</button></div>
    ${summaryCard(s)}
    <button class="link small review-link" data-action="view" data-view="review">📅 ${monthLabel(m).split(" ")[0]} in review ›</button>
    ${isNow ? subsCard() : ""}
    ${isNow ? quickEntry() + entryDays(todays) : ""}
    ${breakdownCards(m, c, isNow)}
    ${walletsCard()}
    ${goalsCard()}
    ${debtsCard()}
    ${entryDays(isNow ? earlier : inMonth, inMonth.length ? "" : isNow ? "No entries yet this month. Try typing <b>45k pho</b> above." : "No entries this month.")}
    ${spendingGrid()}
    ${undoCard()}`;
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
// Spending by category as a donut: Today, This week and This month, one card below the other.
// Past months show only their month.
function breakdownCards(m, c, isNow) {
  const t = today(), mon = Money.weekMonday(t);
  const cards = isNow ? [donutCard("Today", t, t), donutCard("This week", mon, Money.addDays(mon, 6))] : [];
  cards.push(monthDonut(m, c));
  return cards.join("");
}
function byCategory(from, to) {
  const sums = new Map();
  for (const e of liveEntries()) {
    if (e.kind !== "expense" || e.date < from || e.date > to) continue;
    sums.set(e.categoryId, (sums.get(e.categoryId) || 0) + Money.entryValue(e, cur(), fxNow()));
  }
  return [...sums].sort((a, b) => b[1] - a[1]);
}
const donutLegend = (top) => top.slice(0, 5).map(([id, v]) =>
  `<div class="tap" data-action="view" data-view="category" data-id="${esc(id)}"><i style="background:${color(id)}"></i>` +
  `${esc(cat(id).emoji)} ${esc(cat(id).name)}<span class="muted amt" style="margin-left:auto">${short(v)}</span></div>`).join("");
function donutCard(title, from, to) {
  const top = byCategory(from, to), total = top.reduce((a, [, v]) => a + v, 0);
  return `<h2 class="row"><span>${title} · by category</span><span class="amt">${total ? fmt(total) : ""}</span></h2><section class="card">${total
    ? `<div class="donut">${donutSvg(top, total)}<div class="legend">${donutLegend(top)}</div></div>`
    : `<div class="small muted">Nothing spent ${title === "Today" ? "today" : "this week"} yet.</div>`}</section>`;
}
function monthDonut(m, c) {
  const k = c.monthCard(m);
  if (!k.spent) return "";
  const b = k.biggest;
  return `<h2 class="row"><span>This month · by category</span><span class="amt">${fmt(k.spent)}</span></h2><section class="card">
    <div class="donut">${donutSvg(k.top, k.spent)}<div class="legend">${donutLegend(k.top)}</div></div>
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
  return `${backButton()}<h1>Budgets</h1>
    ${limitsCard()}
    <p class="muted small" style="margin:-6px 0 12px">${monthLabel(m)} · a change applies from this month on · 🔁 = rolls over</p>
    <ul class="list"><li class="tap" data-action="edit-budget" data-id="__all"><span class="em">🎯</span>
      <div class="mid"><div>Overall budget</div><div class="small muted">${overall ? fmt(overall.amount, overall.currency) : "Not set: uses the sum of category budgets"}</div></div>
      <span class="chev">›</span></li></ul>
    <h2>Each category</h2>
    <div class="seg" style="margin:0 0 10px">${["day", "week", "month"].map((v) =>
      `<button data-action="budget-period" data-v="${v}" class="${S.budgetPeriod === v ? "on" : ""}">${{ day: "Day", week: "Week", month: "Month" }[v]}</button>`).join("")}</div>
    ${S.budgetPeriod === "month" ? `<ul class="list">${rows}</ul>` : categoryRings(S.budgetPeriod)}
    <button class="btn plain" data-action="suggest" style="width:100%">Suggest budgets with 50/30/20</button>`;
}

function renderCategory(id) {
  const m = S.month, c = cat(id), rate = fxNow();
  const sum = (mm) => liveEntries().filter((e) => e.categoryId === id && Money.monthOf(e.date) === mm)
    .reduce((s, e) => s + Money.entryValue(e, cur(), rate), 0);
  const now = sum(m), prev = sum(Money.addMonths(m, -1));
  const list = liveEntries().filter((e) => e.categoryId === id && Money.monthOf(e.date) === m);
  return `${backButton()}<h1>${esc(c.emoji)} ${esc(c.name)}</h1>
    <section class="card"><div class="row"><span>${monthLabel(m)}</span><b class="amt">${fmt(now)}</b></div>
    ${prev ? `<div class="row small muted"><span>Last month</span><span>${fmt(prev)} (${now >= prev ? "+" : ""}${Math.round(((now - prev) / prev) * 100)} %)</span></div>` : ""}</section>
    ${entryDays(list, "No entries this month.")}`;
}

function renderGroup(g) {
  const m = S.month, rows = calc().summary(m, today()).rows.filter((r) => r.cat.group === g);
  const total = rows.reduce((s, r) => s + r.spent, 0);
  return `${backButton()}<h1>${g === "need" ? "Needs" : "Wants"}</h1>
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
function grid(cell, scope) {
  const t = today(), cols = Habits.gridColumns(t, GRID_WEEKS);
  let months = "", cells = "";
  cols.forEach((col, i) => {
    const first = col.find((d) => d.endsWith("-01"));
    months += `<span>${first ? monthShort(first) : i === 0 ? monthShort(col[0]) : ""}</span>`;
    for (const d of col) {
      cells += d > t ? `<i class="fut"></i>`
        : `<i class="${cell(d)}${d === t ? " today" : ""}" data-action="day" data-date="${d}" data-scope="${scope}"></i>`;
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
    html += `<div class="mc ${c.cls || ""}${d === t ? " today" : ""}" ${d <= t ? `data-action="day" data-date="${d}" data-scope="${tab}"` : ""}>` +
      `<span>${i}</span>${c.inner || ""}</div>`;
  }
  return `<div class="monthbar"><button data-action="calmonth" data-tab="${tab}" data-d="-1" aria-label="Previous month">‹</button>
    ${monthTitle(m, tab)}<button data-action="calmonth" data-tab="${tab}" data-d="1" aria-label="Next month">›</button></div>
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
    weekly: `${h.perWeek}× a week`, count: `${h.target} a day`, quit: "Quit", number: numberSchedule(h),
    money: h.max ? `${cat(h.categoryId).name} under ${short(h.max)} a day` : `No ${cat(h.categoryId).name} spending` }[h.type];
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
  if (h.type === "money") {
    const spentToday = liveEntries().filter((e) => e.kind === "expense" && e.categoryId === h.categoryId && e.date === d)
      .reduce((a, e) => a + Money.entryValue(e, cur(), fxNow()), 0);
    info = `${cat(h.categoryId).name} ${d === t ? "today" : ""}: ${short(spentToday)}${h.max ? " of " + short(h.max) : ""} · ticks itself`;
  }
  if (h.type === "number") info = l?.value != null ? `${l.value}${h.unit ? " " + esc(h.unit) : ""}${h.goal ? ` · goal ${numberSchedule(h)}` : ""}` : `Tap to log · ${numberSchedule(h)}`;
  if (st.s === "skip") info = "Skipped today";
  const sk = Habits.streak(h, S.habitlogs, t);
  return `<li class="hswipe" data-id="${h.id}" data-date="${d}"><div class="hsw-bg"><span class="hs-skip">⏭️ Skip</span><span class="hs-done">Done ✅</span></div>
    <div class="sw"><button class="hcheck" data-action="habit-tap" data-id="${h.id}" data-date="${d}" aria-label="Tick ${esc(h.name)}">${icon}</button>
    <div class="mid tap" data-action="habit-open" data-id="${h.id}"><div>${esc(h.emoji)} ${esc(h.name)}</div><div class="small muted">${info}</div></div>
    ${sk.n ? `<span class="streak">🔥 ${sk.n}</span>` : ""}
    <button class="more" data-action="day" data-date="${d}" data-scope="habits" aria-label="More for this day">⋯</button></div></li>`;
}

async function setLog(h, date, status, count = 0) {
  const clear = !status && !count;
  return (await save("habitlogs", [{ id: Habits.logKey(h.id, date), habitId: h.id, date, status: status || null, count, deleted: clear }]))[0];
}
async function habitTap(h, date) {
  if (h.type === "money") { toast(`${h.name} ticks itself from your ${cat(h.categoryId).name} spending`); return; }
  if (h.type === "number") { openValueSheet(h, date); return; }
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

// Swipe left: mark done (count habits jump to their target, quit habits back to clean).
async function habitDone(h, date) {
  if (h.type === "money") { toast(`${h.name} ticks itself from your ${cat(h.categoryId).name} spending`); return; }
  if (h.type === "number") { openValueSheet(h, date); return; }
  const st = Habits.dayState(h, S.habitlogs, date, today()).s;
  if (st === "done") { toast(`${h.name} is already done`); return; }
  // Undo puts back what the day had before (a skip stays a skip), or nothing.
  const prev = Habits.logOf(S.habitlogs, h, date);
  const before = prev ? { ...prev } : { id: Habits.logKey(h.id, date), habitId: h.id, date, status: null, count: 0, deleted: true };
  let after;
  if (h.type === "count") after = await setLog(h, date, "done", h.target);
  else if (h.type === "quit") after = await setLog(h, date, null);
  else after = await setLog(h, date, "done");
  render(); refreshDay();
  const sk = Habits.streak(h, S.habitlogs, today()).n;
  undoable(`✅ ${h.name}${sk > 1 ? ` · 🔥 ${sk} in a row` : ""}`, "habitlogs", before, after);
}
// Swipe right: skip (again to un-skip). A skip keeps the streak.
async function habitSkip(h, date) {
  const l = Habits.logOf(S.habitlogs, h, date);
  const skipping = l?.status !== "skip";
  await setLog(h, date, skipping ? "skip" : null, l?.count || 0);
  render(); refreshDay();
  toast(skipping ? `⏭️ ${h.name} skipped · the streak is kept` : `${h.name} not skipped`);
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
      ? `<h2>All habits · last 12 months</h2>${grid(cell, "habits")}${legend(["l0", "l1", "l2", "l3", "l4"])}`
      : monthCal("habits", (d) => ({ cls: cell(d) }))}</section>
    ${hs.map(habitMapCard).join("")}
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

// One habit's own map, shown under the all-habits map. Follows the Grid | Month switch.
function habitMapCard(h) {
  const cell = habitCell(h), sk = Habits.streak(h, S.habitlogs, today());
  return `<section class="card habitmap"><h2 class="row tap" data-action="habit-open" data-id="${h.id}">
      <span>${esc(h.emoji)} ${esc(h.name)} <span class="muted">· ${schedule(h)}</span></span>
      <span>${sk.n ? `🔥 ${sk.n}` : ""} ›</span></h2>
    ${S.cal.habits === "grid" ? grid(cell, "habits")
      : monthCal("habits", (d) => { const c = cell(d); return { cls: c, inner: c === "l4" ? "<em>✓</em>" : "" }; })}</section>`;
}

function renderHabitDetail(id) {
  const h = S.habits.get(id);
  if (!h || h.deleted) { S.habitView = { name: "main" }; return renderHabits(); }
  const t = today(), logs = S.habitlogs, sk = Habits.streak(h, logs, t);
  const pct = (v) => (v === null ? "—" : Math.round(v * 100) + " %");
  const cell = habitCell(h);
  return `<div class="topbar">${backButton()}<button class="link" data-action="edit-habit" data-id="${h.id}">Edit</button></div>
    <h1>${esc(h.emoji)} ${esc(h.name)}</h1>
    <p class="muted small" style="margin:-6px 0 12px">${schedule(h)} · since ${dayLabel(h.start, true)}${h.archived ? " · archived" : ""}</p>
    <section class="card stats">
      <div><b>🔥 ${sk.n}</b><span>${sk.unit === "weeks" ? "weeks in a row" : "in a row"}</span></div>
      <div><b>${Habits.bestStreak(h, logs, t)}</b><span>best</span></div>
      <div><b>${pct(Habits.completion(h, logs, t.slice(0, 8) + "01", t))}</b><span>this month</span></div>
      <div><b>${pct(Habits.completion(h, logs, t.slice(0, 5) + "01-01", t))}</b><span>this year</span></div></section>
    ${Habits.isDue(h, t) && !h.archived ? `<ul class="list">${habitRow(h)}</ul>` : ""}
    ${h.type === "number" ? lineChart(h) : ""}
    ${h.type !== "money" ? habitSpendLine(h) : ""}
    ${calSwitch("habits")}
    <section class="card">${S.cal.habits === "grid" ? grid(cell, "habits")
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
    <div style="display:flex;gap:8px">${emojiField(h.emoji)}
      <label class="field" style="flex:1"><span>Name</span><input name="name" value="${esc(h.name)}" placeholder="e.g. Read, Drink water"></label></div>
    ${emojiPanel("habit")}
    <label class="field"><span>Repeat</span><select name="type">
      ${opt("daily", "Every day", h.type)}${opt("days", "Specific days", h.type)}${opt("weekly", "Some times a week", h.type)}
      ${opt("count", "A number each day (e.g. 8 glasses)", h.type)}${opt("quit", "Quit something (counts clean days)", h.type)}
      ${opt("money", "Spending limit (ticks itself from Money)", h.type)}
      ${opt("number", "A number to log (sleep hours, weight…)", h.type)}</select></label>
    <div data-show="number"><div style="display:flex;gap:8px">
      <label class="field" style="width:90px"><span>Unit</span><input name="unit" value="${esc(h.unit || "")}" placeholder="h, kg" autocapitalize="off"></label>
      <label class="field" style="flex:1"><span>Goal (optional)</span><input name="goal" inputmode="decimal" value="${h.goal ?? ""}" placeholder="e.g. 7"></label></div>
      <label class="field"><span>Goal means</span><select name="dir"><option value="min" ${h.dir !== "max" ? "selected" : ""}>At least (sleep, steps)</option>
        <option value="max" ${h.dir === "max" ? "selected" : ""}>At most (weight, screen time)</option></select></label></div>
    <div data-show="money"><label class="field"><span>Category</span><select name="categoryId">${cats((c) => c.group !== "income" && !c.hidden)
      .map((c) => `<option value="${c.id}" ${c.id === (h.categoryId || "food") ? "selected" : ""}>${esc(c.emoji + " " + c.name)}</option>`).join("")}</select></label>
      <label class="field"><span>Done on days you spend at most (0 = nothing at all)</span><input name="max" value="${h.max ? plainAmount(h.max, cur()) : "0"}" autocapitalize="off"></label></div>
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
    const max = type === "money" ? readAmount(fd.get("max") || "0", cur()) : 0;
    const goalRaw = String(fd.get("goal") || "").trim().replace(",", ".");
    if (type === "number" && goalRaw && !isFinite(Number(goalRaw))) throw new Error("The goal must be a number");
    await save("habits", [{ ...h, id: h.id || uuid(), emoji: String(fd.get("emoji")).trim() || "✅", name, type, days,
      categoryId: type === "money" ? fd.get("categoryId") : h.categoryId, max,
      unit: type === "number" ? String(fd.get("unit")).trim() : h.unit, goal: type === "number" && goalRaw ? Number(goalRaw) : null,
      dir: type === "number" ? fd.get("dir") : h.dir,
      perWeek: perWeek || 3, target: target || 1, timeOfDay: fd.get("timeOfDay"), start: fd.get("start") || today(),
      archived: fd.get("archived") === "on", order: h.order ?? liveHabits(true).length }]);
  });
  const f = $("#sheet form"), sel = f.querySelector("[name=type]");
  const sync = () => f.querySelectorAll("[data-show]").forEach((el) => { el.hidden = el.dataset.show !== sel.value; });
  sel.onchange = sync;
  sync();
}

// ---------- one day: habits, mood and money together ----------
function openDaySheet(date, scope = "all") {
  const show = (part) => scope === "all" || scope === part;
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
    else if (h.type === "money") ctl = `<span class="small">${st === "slip" ? "❌ over" : st === "skip" ? "" : "✅ under"}</span>` + b("skip", "Skip");
    else if (h.type === "number") ctl = `<button type="button" class="chip" data-action="habit-value" data-id="${h.id}" data-date="${date}">${l?.value != null ? `${l.value}${h.unit ? " " + esc(h.unit) : ""} ✎` : "Log ✎"}</button>` + b("skip", "Skip");
    else ctl = b("done", "✅ Done") + b("skip", "⏭️ Skip");
    return `<li><span class="em">${esc(h.emoji)}</span><div class="mid">${esc(h.name)}</div><div class="dayctl">${ctl}</div></li>`;
  }).join("");
  const moods = liveMoods().filter((m) => m.date === date).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const entries = liveEntries().filter((e) => e.date === date);
  const spent = entries.filter((e) => e.kind === "expense").reduce((s, e) => s + Money.entryValue(e, cur(), fxNow()), 0);
  const title = { habits: "Habits", mood: "Mood", money: "Money" }[scope];
  sheet(`<h3>${dayLabel(date, true)}${date === t ? " · today" : ""}${title ? ` <span class="muted">· ${title}</span>` : ""}</h3>
    ${show("habits") ? `${scope === "all" ? "<h2>✅ Habits</h2>" : ""}${hs.length ? `<ul class="list">${habitsHtml}</ul>` : `<p class="small muted">No habits due.</p>`}` : ""}
    ${show("mood") ? `${scope === "all" ? "<h2>🙂 Mood</h2>" : ""}
    ${moods.length ? `<ul class="list">${moods.map((m) => swipeRow("moods", m.id, "edit-mood", `<span class="em">${Mood.FACES[m.level - 1]}</span>
      <div class="mid"><div>${Mood.NAMES[m.level - 1]}${m.time ? ` · ${m.time}` : ""}</div><div class="small muted">${esc(tagLabels(m.tags))}</div></div><span class="chev">›</span>`)).join("")}</ul>` : ""}
    <div class="small muted">${moods.length ? "Add another check-in" : "Add a check-in for this day"}</div>
    <div class="facebtns small-faces ${moods.length ? "picked" : ""}">${Mood.FACES.map((f, i) => `<button type="button" data-action="mood-add" data-level="${i + 1}" data-date="${date}" aria-label="${Mood.NAMES[i]}" class="${moods.at(-1)?.level === i + 1 ? "on" : ""}"><span>${f}</span></button>`).join("")}</div>` : ""}
    ${show("money") ? `<h2 class="row"><span>${scope === "all" ? "💰 Money" : "Spent"}</span><span class="amt">${spent ? fmt(spent) : ""}</span></h2>
    ${entries.length ? `<ul class="list">${entries.map(entryRow).join("")}</ul>` : `<p class="small muted">Nothing spent.</p>`}` : ""}
    <div class="sheet-actions"><span class="spacer"></span><button type="button" class="btn plain" data-action="close">Close</button></div>`, () => {});
  S.daySheet = date;
  S.dayScope = scope;
}
const refreshDay = () => { if (S.daySheet && $("#sheet").open) openDaySheet(S.daySheet, S.dayScope); };

// ---------- Mood ----------
const liveMoods = () => [...S.moods.values()].filter((m) => !m.deleted);
const moodTags = () => S.settings.moodTags || Defaults.moodTags();
// Tags under their headings (Bad, Neutral, Good); chip(tag) draws one tag. Empty groups are left out.
const GROUP_HEAD = { bad: "😞 Bad", neutral: "😐 Neutral", good: "🙂 Good" };
const groupedTags = (chip) => Defaults.TAG_GROUPS.map((g) => {
  const ts = moodTags().filter((t) => Defaults.tagGroup(t) === g);
  return ts.length ? `<div class="taggroup"><div class="small muted">${GROUP_HEAD[g]}</div><div class="chips wrap">${ts.map(chip).join("")}</div></div>` : "";
}).join("");
const tagLabels = (ids) => (ids || []).map((id) => moodTags().find((t) => t.id === id)?.label).filter(Boolean).join(", ");

async function addMood(level, date) {
  const [m] = await save("moods", [{ id: uuid(), date, time: date === today() ? new Date().toTimeString().slice(0, 5) : "", level, tags: [] }]);
  if (date === today()) S.lastMood = m.id;
  undoable(`${Mood.FACES[level - 1]} ${Mood.NAMES[level - 1]} saved`, "moods", { ...m, deleted: true }, m);
}

function moodCard() {
  const t = today();
  const todays = liveMoods().filter((m) => m.date === t).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const last = S.lastMood && S.moods.get(S.lastMood);
  const avg = todays.length ? todays.reduce((s, m) => s + m.level, 0) / todays.length : null;
  // After a check-in the chosen face stays in colour and the others turn grey (still tappable for another check-in).
  const latest = todays.at(-1)?.level;
  return `<div class="facebtns ${latest ? "picked" : ""}">${Mood.FACES.map((f, i) => `<button data-action="mood-add" data-level="${i + 1}" data-date="${t}" aria-label="${Mood.NAMES[i]}" class="${latest === i + 1 ? "on" : ""}">
      <span>${f}</span><small>${Mood.NAMES[i]}</small></button>`).join("")}</div>
    ${todays.length ? `<div class="small" style="margin-top:10px">Today: ${todays.map((m) =>
      `<button class="link" data-action="edit-mood" data-id="${m.id}">${Mood.FACES[m.level - 1]} ${m.time}</button>`).join(" · ")}
      ${todays.length > 1 ? ` · average ${Mood.NAMES[Math.round(avg) - 1]}` : ""}</div>` : ""}
    ${last && !last.deleted && last.date === t ? `<div class="small muted" style="margin-top:10px">What's going on? (optional)</div>
      ${groupedTags((tg) => `<button class="chip ${last.tags.includes(tg.id) ? "on" : ""}" data-action="mood-tag" data-id="${esc(last.id)}" data-tag="${esc(tg.id)}">${esc(tg.label)}</button>`)}` : ""}`;
}

function renderMood() {
  const moods = liveMoods(), avgs = Mood.dayAverages(moods);
  const lv = (d) => Math.round(avgs.get(d));
  const ins = Mood.insights({ moods, tags: moodTags(), habits: liveHabits(true), logs: S.habitlogs, today: today() });
  return `<h1>Mood</h1>
    <section class="card"><h2>How are you?</h2>${moodCard()}</section>
    ${calSwitch("mood")}
    <section class="card">${S.cal.mood === "grid"
      ? `<h2>Last 12 months</h2>${grid((d) => (avgs.has(d) ? "m" + lv(d) : "off"), "mood")}
         <div class="legend-row moodkey small muted">${Mood.FACES.map((f, i) => `<span class="pair"><i class="m${i + 1}"></i>${f}</span>`).join("")}</div>`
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
  const byMood = Mood.spendingByMood(liveMoods(), dailySpent());
  const maxS = Math.max(1, ...byMood.filter((v) => v !== null));
  const spendRows = byMood.map((v, i) => (v === null ? "" : hbar(Mood.FACES[i], v, maxS, "m" + (i + 1), short(v)))).reverse().join("");
  return `<h2>Insights</h2><section class="card small">
    ${spendRows ? `<div class="muted" style="margin:0 0 4px">Average spent per day, by mood</div><div class="hbar-wide">${spendRows}</div><hr>` : ""}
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
    <div style="margin:12px 0">${groupedTags((tg) => `<label class="chip"><input type="checkbox" name="tag" value="${esc(tg.id)}" ${m.tags.includes(tg.id) ? "checked" : ""} hidden><span>${esc(tg.label)}</span></label>`)}</div>
    ${actions(`<button type="button" class="btn danger" data-action="mood-del" data-id="${id}">Delete</button>`)}`,
  async (fd) => {
    await save("moods", [{ ...m, level: Number(fd.get("level")), tags: fd.getAll("tag") }]);
  });
}

function openTagsSheet() {
  sheet(`<h3>Mood tags</h3>
    ${Defaults.TAG_GROUPS.map((g) => `<label class="field"><span>${GROUP_HEAD[g]}: one tag per line</span>
      <textarea name="tags-${g}" rows="5" style="min-height:120px">${esc(moodTags().filter((t) => Defaults.tagGroup(t) === g).map((t) => t.label).join("\n"))}</textarea></label>`).join("")}
    <p class="small muted">Move a line to another box to change its group. Removing a tag keeps your old check-ins; it just isn't offered any more.</p>${actions()}`,
  async (fd) => {
    const old = moodTags(), seen = new Set(), tags = [];
    for (const group of Defaults.TAG_GROUPS) {
      for (const label of String(fd.get("tags-" + group)).split("\n").map((s) => s.trim()).filter(Boolean)) {
        if (seen.has(label.toLowerCase())) continue;
        seen.add(label.toLowerCase());
        const t = old.find((x) => x.label.toLowerCase() === label.toLowerCase());
        tags.push({ id: t ? t.id : uuid(), label, group });
      }
    }
    await saveSettings({ moodTags: tags });
  });
}

// ---------- spending grid (Money tab) ----------
// Grid (last 12 months) or Month (the month shown at the top of the Money tab, with each day's amount).
function spendingGrid() {
  const t = today(), from = Money.addDays(Habits.weekStart(t), -7 * (GRID_WEEKS - 1));
  const daily = dailySpent();
  // Shades come from your own spending days of the last 12 months, in quarters.
  const vals = [...daily].filter(([d]) => d >= from && d <= t).map(([, v]) => v).sort((a, b) => a - b);
  if (!vals.length && !daily.size) return "";
  const q = (p) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] ?? Infinity;
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  const k = calc();
  const over = (d) => { const lim = k.dayLimit(Money.monthOf(d)); return lim && k.countedOn(d) > lim; };
  const shade = (d) => { const v = daily.get(d); return !v ? "l0" : v <= a ? "s1" : v <= b ? "s2" : v <= c ? "s3" : "s4"; };
  const cell = (d) => shade(d) + (over(d) ? " over" : "");
  S.calMonth.money = S.month; // the month view follows the Money tab's month
  return `<h2>Spending</h2>${calSwitch("money")}<section class="card">${S.cal.money === "grid"
    ? `<h2>Last 12 months</h2>${grid(cell, "money")}`
    : monthCal("money", (d) => { const v = daily.get(d); return { cls: cell(d), inner: v ? `<em class="mamt">${short(v)}</em>` : "" }; })}
    ${legend(["l0", "s1", "s2", "s3", "s4"])}${k.dayLimit(S.month) ? `<div class="small muted" style="margin-top:6px"><i class="overkey"></i> over the daily limit</div>` : ""}</section>`;
}

// ---------- Settings ----------
function renderSettings() {
  const st = S.settings, tg = targets();
  const repeats = [...S.repeats.values()].filter((r) => !r.deleted);
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  return `<h1>Settings</h1>
    <h2>Currency</h2><section class="card">
      <p class="small" style="margin-top:0"><b>Main currency</b><br><span class="muted">Totals, budgets, wallets, goals and debts are all in it.
        Log other currencies with the currency button, or type e.g. <b>45k pho</b> (₫), <b>4.50 sgd</b>, <b>5 usd</b>.</span></p>
      <div class="seg" style="margin-bottom:14px">${Money.CURRENCIES.map((c) => `<button data-action="set-cur" data-cur="${c}" class="${st.currency === c ? "on" : ""}">${sym(c)} ${c}</button>`).join("")}</div>
      ${Money.CURRENCIES.filter((c) => c !== st.currency).map((c) => `<label class="field"><span>${pairLabel(c, st.currency)}</span>
        <input data-rate="${c}" inputmode="decimal" value="${rateText(pairValue(fxNow(), c, st.currency), c, st.currency)}" placeholder="type the rate"></label>`).join("")}
      <p class="small muted">New entries use these rates. Each entry keeps the rate of its day; change one in Edit entry.</p></section>
    <h2>Money</h2><ul class="list">
      <li class="tap" data-action="goto-budgets"><span class="em">🎯</span><div class="mid">Budgets</div><span class="chev">›</span></li>
      <li class="tap" data-action="edit-limits"><span class="em">⏱️</span><div class="mid"><div>Daily &amp; weekly limits</div>
        <div class="small muted">${limitsSummary()}</div></div><span class="chev">›</span></li>
      <li class="tap" data-action="edit-targets"><span class="em">📊</span><div class="mid"><div>50/30/20 targets</div>
        <div class="small muted">Needs ${tg.need} % · Wants ${tg.want} % · Saved ${tg.save} %</div></div><span class="chev">›</span></li></ul>
    <details class="fold" data-fold="cats" ${S.fold.cats ? "open" : ""}><summary>Categories <span class="muted small">${cats().length}</span></summary>
    <ul class="list">${cats().map((c) => `<li class="tap" data-action="edit-cat" data-id="${c.id}">
      <span class="em">${esc(c.emoji)}</span><div class="mid"><div>${esc(c.name)}${c.hidden ? ' <span class="small muted">(hidden)</span>' : ""}</div>
      <div class="small muted">${c.group === "need" ? "Need" : c.group === "want" ? "Want" : "Income"}${c.rollover ? " · rolls over" : ""}</div></div>
      <span class="chev">›</span></li>`).join("")}
      <li class="tap" data-action="edit-cat" data-id=""><span class="em">＋</span><div class="mid link">Add category</div></li></ul></details>
    <h2>Repeating</h2><ul class="list">${repeats.length ? repeats.map((r) => `<li class="tap" data-action="edit-repeat" data-id="${r.id}">
      <span class="em">${esc(cat(r.categoryId).emoji)}</span><div class="mid"><div>${esc(r.note || cat(r.categoryId).name)}</div>
      <div class="small muted">${r.active ? `Every month on the ${ordinal(r.day)}` : "Stopped"}</div></div>
      <span class="amt ${r.kind === "income" ? "in" : ""}">${r.kind === "income" ? "+" : ""}${short(inMain(r.amount, r.currency))}</span></li>`).join("")
      : `<li class="empty small">Nothing yet. Save your salary and tap Repeat, or add one here.</li>`}
      <li class="tap" data-action="edit-repeat" data-id=""><span class="em">＋</span><div class="mid link">Add repeating entry</div></li></ul>
    <h2>Wallets</h2><ul class="list">${liveWallets().map((w) => `<li class="tap" data-action="edit-wallet" data-id="${w.id}">
      <span class="em">${esc(w.emoji)}</span><div class="mid"><div>${esc(w.name)}</div>
      <div class="small muted">${w.id === defaultWallet() ? "Default for new entries" : ""}</div></div><span class="chev">›</span></li>`).join("")}
      <li class="tap" data-action="edit-wallet" data-id=""><span class="em">＋</span><div class="mid link">Add wallet</div></li></ul>
    <p class="small muted" style="margin:-6px 4px 12px">${liveWallets().length > 1
      ? "Type <b>@name</b> in quick entry to pick a wallet, e.g. <b>@momo 45k pho</b>."
      : "One wallet for everything. Add another only if you want to keep money apart (e.g. card, savings)."}</p>
    <h2>Privacy</h2><ul class="list"><li class="tap" data-action="lock-settings"><span class="em">🔒</span>
      <div class="mid"><div>App lock</div><div class="small muted">${S.lock ? "On: passcode" + (S.lock.credId ? " + Face ID" : "") : "Off"}</div></div><span class="chev">›</span></li></ul>
    <h2>Habits</h2><ul class="list">${liveHabits(true).map((h) => `<li class="tap" data-action="edit-habit" data-id="${h.id}">
      <span class="em">${esc(h.emoji)}</span><div class="mid"><div>${esc(h.name)}${h.archived ? ' <span class="small muted">(archived)</span>' : ""}</div>
      <div class="small muted">${schedule(h)}</div></div><span class="chev">›</span></li>`).join("")}
      <li class="tap" data-action="edit-habit" data-id=""><span class="em">＋</span><div class="mid link">Add habit</div></li></ul>
    <h2>Mood</h2><ul class="list"><li class="tap" data-action="edit-tags"><span class="em">🏷️</span>
      <div class="mid"><div>Mood tags</div><div class="small muted">${esc(moodTags().map((t) => t.label).join(", "))}</div></div><span class="chev">›</span></li></ul>
    <h2>Backup</h2><section class="card">
      <div class="row"><span>Last backup</span><b>${S.lastBackup ? new Date(S.lastBackup).toLocaleString("en-GB") : "never"}</b></div>
      <p class="small muted">One file, <b>${BACKUP_NAME}</b>, holds everything. Back up, then save it to
        iCloud Drive → KhangJournal → Data and choose <b>Replace</b> if asked.
        Restore keeps the newest version of everything: it adds what's missing and never loses a newer change. To bring in what you deleted or merged on the PC, restore <b>KhangJournal-from-PC.json</b>.</p>
      <div style="display:flex;gap:8px"><button class="btn" data-action="backup" style="flex:1">Backup…</button>
        <button class="btn plain" data-action="restore" style="flex:1">Restore…</button></div>
      <div class="row tap" data-action="backup-pw" style="margin-top:12px"><span>🔐 Password</span><span class="muted">${S.backupPw ? "On ›" : "Off ›"}</span></div>
      <button class="link small" data-action="backup-help" style="margin-top:12px;display:block">Save to the same folder every time (one tap)…</button>
      <button class="link small" data-action="export-csv" style="margin-top:10px">Export CSV for Excel or Sheets…</button></section>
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
  if (e.kind === "transfer") return openTransferSheet(id);
  const opts = cats((c) => !c.hidden || c.id === e.categoryId)
    .map((c) => `<option value="${c.id}" ${c.id === e.categoryId ? "selected" : ""}>${esc(c.emoji + " " + c.name)}</option>`).join("");
  S.editFx = Money.entryFx(e, fxNow());
  const rep = e.repeatId ? S.repeats.get(e.repeatId) : null, repOn = repeating(e);
  sheet(`<h3>Edit entry</h3>
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Amount</span>
      <input name="amount" value="${plainAmount(e.amount, e.currency)}" autocapitalize="off"></label>
      <label class="field" style="width:110px"><span>Currency</span><select name="currency">
        ${Money.CURRENCIES.map((c) => `<option value="${c}" ${e.currency === c ? "selected" : ""}>${sym(c)} ${c}</option>`).join("")}</select></label></div>
    <label class="field" id="fxrow" ${e.currency === cur() ? "hidden" : ""}><span>${pairLabel(e.currency, cur())} (this entry)</span>
      <input name="fxrate" inputmode="decimal" value="${rateText(pairValue(S.editFx, e.currency, cur()), e.currency, cur())}" placeholder="type the rate"></label>
    <label class="field"><span>Category</span><select name="categoryId">${opts}</select></label>
    <label class="field"><span>Note</span><input name="note" value="${esc(e.note)}"></label>
    ${walletSelect("walletId", e.walletId || defaultWallet())}
    <label class="field"><span>Date</span><input type="date" name="date" value="${e.date}"></label>
    <label class="check"><input type="checkbox" name="repeat" ${repOn ? "checked" : ""}> 🔁 Repeat this every month${repOn ? ` (on the ${ordinal(rep.day)})` : ""}</label>
    ${e.id.startsWith("rep-") ? `<p class="small muted">Added by a repeating entry. Editing this month doesn't change the repeat.</p>` : ""}
    ${actions(`<button type="button" class="btn danger" data-action="delete-entry" data-id="${esc(e.id)}">Delete</button>`)}`,
  async (fd) => {
    const currency = fd.get("currency");
    const p = Parse.parseAmount(String(fd.get("amount")).trim(), currency);
    if (!p || p.amount <= 0) throw new Error("Enter an amount");
    const categoryId = fd.get("categoryId");
    // Only this entry's rate changes; the main currency's value stays put.
    const fx = p.currency === cur() ? S.editFx : withPair(S.editFx, p.currency, cur(), readRate(fd.get("fxrate"), p.currency, cur()));
    const [saved] = await save("entries", [{ ...e, amount: p.amount, currency: p.currency, fx, categoryId,
      kind: categoryId === "income" ? "income" : "expense", note: String(fd.get("note")).trim(), date: fd.get("date") || e.date,
      walletId: fd.get("walletId") || e.walletId }]);
    const want = fd.get("repeat") === "on";
    if (want && !repOn) {
      // Switched back on: carry on from this month (months already added are never added twice).
      if (rep && !rep.deleted) {
        const m = Money.monthOf(today());
        await save("repeats", [{ ...rep, active: true, startMonth: rep.startMonth > m ? rep.startMonth : m }]);
        await applyRepeats();
        toast(`Repeats again on the ${ordinal(rep.day)} of every month`);
      } else await makeRepeat(saved);
    } else if (!want && repOn) {
      await save("repeats", [{ ...rep, active: false }]);
      toast("Stopped repeating. Past months stay as they are.");
    }
  });
}

function openBudgetSheet(id) {
  const m = S.month, b = Money.budgetFor([...S.budgets.values()], id, m);
  const c = id === "__all" ? null : cat(id);
  const value = b ? plainAmount(Money.convert(b.amount, b.currency, cur(), fxNow()), cur()) : "";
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
    <div style="display:flex;gap:8px">${emojiField(c.emoji)}
      <label class="field" style="flex:1"><span>Name</span><input name="name" value="${esc(c.name)}"></label></div>
    ${emojiPanel("category")}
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
      <input name="amount" value="${r.amount === "" ? "" : plainAmount(inMain(r.amount, r.currency), cur())}" placeholder="e.g. 25tr" autocapitalize="off"></label></div>
    <label class="field"><span>Category</span><select name="categoryId">${opts}</select></label>
    <label class="field"><span>Day of the month (29–31 fall on the last day of shorter months)</span>
      <input name="day" inputmode="numeric" value="${r.day}"></label>
    <label class="check"><input type="checkbox" name="active" ${r.active ? "checked" : ""}> Active</label>
    <p class="small muted">It's added the first time you open the app on or after that day. A change applies from the next one; past months stay as they are.</p>
    ${actions(id ? `<button type="button" class="btn danger" data-action="delete-repeat" data-id="${id}">Delete</button>` : "")}`,
  async (fd) => {
    const amount = readAmount(fd.get("amount"), cur());
    if (!amount) throw new Error("Enter an amount");
    const day = Math.round(Number(fd.get("day")));
    if (!(day >= 1 && day <= 31)) throw new Error("Day must be 1 to 31");
    const categoryId = fd.get("categoryId");
    const startMonth = r.startMonth || (day >= Number(t.slice(8)) ? Money.monthOf(t) : Money.addMonths(Money.monthOf(t), 1));
    await save("repeats", [{ ...r, id: r.id || uuid(), note: String(fd.get("note")).trim() || cat(categoryId).name,
      amount, currency: cur(), categoryId, kind: categoryId === "income" ? "income" : "expense",
      day, active: fd.get("active") === "on", startMonth }]);
    await applyRepeats();
  });
}

function welcome() {
  const d = $("#sheet");
  d.innerHTML = `<div class="welcome"><h3>Welcome to KhangJournal</h3><p>Which currency do you use most?</p>
    <div class="seg">${Money.CURRENCIES.map((c) => `<button data-action="welcome" data-cur="${c}">${sym(c)} ${c}</button>`).join("")}</div>
    <p class="small muted">Amounts typed without a currency use it, and totals are shown in it. You can switch any time.</p></div>`;
  d.oncancel = (ev) => ev.preventDefault();
  d.showModal();
}

// ---------- backup / restore ----------
// One file, replaced each time. Every backup holds everything, so the newest file is all you need.
const BACKUP_NAME = "KhangJournal-backup.json";
// What a backup holds, counted for the "much less than last time" check.
const recordCount = () => liveEntries().length + liveMoods().length +
  [...S.habitlogs.values()].filter((l) => !l.deleted).length;

async function backup() {
  // Replacing the one file with a nearly empty one (e.g. after the phone's data was wiped) would lose the good copy.
  const count = recordCount(), last = (await DB.getMeta("last_backup_count")) || 0;
  if (last >= 20 && count < last * 0.5 &&
      !confirm(`This backup has ${count} records, but the last one had ${last}.\n\nIf the app's data was lost, Restore your backup first instead.\n\nReplace the backup anyway?`)) return;
  const stores = {};
  for (const s of DB.STORES) stores[s] = s === "settings" ? [S.settings] : [...S[s].values()];
  const now = nowIso();
  const plain = Merge.makeBackup(stores, S.deviceId, now);
  const data = S.backupPw ? await Vault.lock(plain, S.backupPw) : plain;
  const name = BACKUP_NAME;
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
    await DB.setMeta("last_backup_count", count);
    toast("Backup ready");
  } catch (err) {
    if (err.name !== "AbortError") toast("Backup failed: " + err.message);
  }
  render();
}

async function restore(file) {
  const text = await file.text();
  let data = JSON.parse(text);
  if (Vault.isLocked(data)) {
    // try this phone's backup password first, then ask
    try { data = S.backupPw ? await Vault.unlock(data, S.backupPw) : null; } catch { data = null; }
    if (!data) { askBackupPassword(text); return; }
  }
  await restoreData(data);
}
async function restoreData(data) {
  const stores = Merge.checkBackup(data);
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

// ---------- wallets and transfers ----------
const liveWallets = () => [...S.wallets.values()]
  .filter((w) => !w.deleted)
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const defaultWallet = () => {
  const d = S.settings?.defaultWallet;
  return d && S.wallets.get(d) && !S.wallets.get(d).deleted ? d : liveWallets()[0]?.id || "cash";
};
const wallet = (id) => S.wallets.get(id) || { id, emoji: "👛", name: "Wallet", currency: cur() };
function walletSelect(name, selected, label = "Wallet") {
  const ws = liveWallets();
  if (ws.length < 2 && name === "walletId") return "";
  return `<label class="field"><span>${label}</span><select name="${name}">${ws.map((w) =>
    `<option value="${w.id}" ${w.id === selected ? "selected" : ""}>${esc(w.emoji + " " + w.name)}</option>`).join("")}</select></label>`;
}
// Once only: one wallet in the default currency.
async function ensureWallets() {
  if (!(await DB.getMeta("seeded_wallets"))) {
    if (!liveWallets().length) await save("wallets", Defaults.starterWallets(cur()));
    if (!S.settings.defaultWallet) await saveSettings({ defaultWallet: "cash" });
    await DB.setMeta("seeded_wallets", true);
  }
  await mergeCashAndBank();
}

// Once only (0.3.13): the old starter wallets Cash and Bank become one wallet, "Wallet".
// Bank's entries move over, the two opening balances add up, and Cash <-> Bank transfers go away
// (they would now be from the wallet to itself). Wallets you made yourself are left alone.
async function mergeCashAndBank() {
  if (await DB.getMeta("merged_cash_bank")) return;
  const cash = S.wallets.get("cash"), bank = S.wallets.get("bank");
  if (cash && !cash.deleted && bank && !bank.deleted) {
    const moved = [];
    for (const e of S.entries.values()) {
      if (e.deleted) continue;
      const from = e.walletId === "bank" ? "cash" : e.walletId, to = e.toWalletId === "bank" ? "cash" : e.toWalletId;
      const fromId = from || defaultWallet();
      if (e.kind === "transfer" && fromId === "cash" && to === "cash") moved.push({ ...e, deleted: true });
      else if (from !== e.walletId || to !== e.toWalletId) moved.push({ ...e, walletId: from, toWalletId: to });
    }
    if (moved.length) await save("entries", moved);
    const opening = (cash.opening || 0) + Money.convert(bank.opening || 0, bank.currency, cash.currency, fxNow());
    await save("wallets", [
      { ...cash, opening: Math.round(opening * 100) / 100,
        ...(cash.name === "Cash" ? { name: "Wallet", emoji: "👛" } : {}) },
      { ...bank, deleted: true },
    ]);
    if (S.settings.defaultWallet === "bank") await saveSettings({ defaultWallet: "cash" });
  }
  await DB.setMeta("merged_cash_bank", true);
}
const balances = () => Money.walletBalances([...S.wallets.values()], [...S.entries.values()], fxNow(), defaultWallet());

function walletsCard() {
  const ws = liveWallets();
  if (!ws.length) return "";
  const bal = balances();
  const total = ws.reduce((s, w) => s + Money.convert(bal.get(w.id) || 0, w.currency, cur(), fxNow()), 0);
  const one = ws.length === 1;
  return `<h2 class="row"><span>${one ? "Balance" : "Wallets"}</span><span class="amt">${one ? "" : fmt(total)}</span></h2>
    <ul class="list">${ws.map((w) => `<li class="tap" data-action="edit-wallet" data-id="${w.id}"><span class="em">${esc(w.emoji)}</span>
      <div class="mid">${esc(w.name)}</div><span class="amt ${(bal.get(w.id) || 0) < 0 ? "neg" : ""}">${fmt(inMain(bal.get(w.id) || 0, w.currency))}</span></li>`).join("")}
      ${one ? "" : `<li class="tap" data-action="transfer"><span class="em">⇄</span><div class="mid link">Move money between wallets</div></li>`}</ul>`;
}

function openWalletSheet(id) {
  const w = id ? S.wallets.get(id) : { id: "", emoji: "👛", name: "", currency: cur(), opening: 0 };
  const now = id ? balances().get(id) || 0 : 0;
  sheet(`<h3>${id ? "Wallet" : "New wallet"}</h3>
    <div style="display:flex;gap:8px">${emojiField(w.emoji)}
      <label class="field" style="flex:1"><span>Name</span><input name="name" value="${esc(w.name)}" placeholder="e.g. MoMo, Card, SGD cash"></label></div>
    ${emojiPanel("wallet")}
    <label class="field"><span>Balance right now, in ${sym()}</span><input name="balance" value="${plainAmount(inMain(now, w.currency), cur())}" autocapitalize="off"></label>
    <p class="small muted">Enter what's really in it today; the app takes it from there. Change it any time to correct the balance.</p>
    <label class="check"><input type="checkbox" name="isDefault" ${w.id && w.id === defaultWallet() ? "checked" : ""}> Default for new entries</label>
    ${actions(id && id !== defaultWallet() ? `<button type="button" class="btn danger" data-action="delete-wallet" data-id="${id}">Delete</button>` : "")}`,
  async (fd) => {
    const name = String(fd.get("name")).trim();
    if (!name) throw new Error("Enter a name");
    const currency = cur();
    const raw = String(fd.get("balance") || "0").trim();
    const want = raw ? readSigned(raw, currency) : 0;
    // Shift the opening balance so the computed balance becomes what you typed (in the new currency if it changed).
    const base = id ? Money.convert(w.opening || 0, w.currency, currency, fxNow()) : 0;
    const nowIn = id ? Money.convert(now, w.currency, currency, fxNow()) : 0;
    const [saved] = await save("wallets", [{ ...w, id: w.id || uuid(), emoji: String(fd.get("emoji")).trim() || "👛", name, currency,
      opening: Math.round((base + (want - nowIn)) * 100) / 100, archived: false, order: w.order ?? liveWallets().length }]);
    if (fd.get("isDefault") === "on" && saved.id !== defaultWallet()) await saveSettings({ defaultWallet: saved.id });
  });
}

function openTransferSheet(id) {
  const e = id ? S.entries.get(id) : null;
  const ws = liveWallets();
  if (!e && ws.length < 2) { toast("Add a second wallet first: Settings → Wallets"); return; }
  const from = e?.walletId || ws[0].id, to = e?.toWalletId || ws.find((w) => w.id !== from).id;
  sheet(`<h3>${e ? "Transfer" : "Move money"}</h3>
    ${walletSelect("from", from, "From")}${walletSelect("to", to, "To")}
    <label class="field"><span>Amount taken out</span><input name="amount" value="${e ? plainAmount(e.amount, e.currency) : ""}" placeholder="e.g. 5tr" autocapitalize="off"></label>
    <label class="field"><span>Amount received, if the currency differs (empty = converted at your rate)</span>
      <input name="toAmount" value="${e && e.toCurrency !== e.currency ? plainAmount(e.toAmount, e.toCurrency) : ""}" autocapitalize="off"></label>
    <label class="field"><span>Note</span><input name="note" value="${esc(e?.note || "")}" placeholder="e.g. ATM, changed money"></label>
    <label class="field"><span>Date</span><input type="date" name="date" value="${e?.date || today()}"></label>
    <p class="small muted">Moving money isn't spending: it doesn't touch budgets or totals.</p>
    ${actions(e ? `<button type="button" class="btn danger" data-action="delete-entry" data-id="${esc(e.id)}">Delete</button>` : "")}`,
  async (fd) => {
    const a = S.wallets.get(fd.get("from")), b = S.wallets.get(fd.get("to"));
    if (a.id === b.id) throw new Error("Pick two different wallets");
    const amount = readAmount(fd.get("amount"), a.currency);
    if (!amount) throw new Error("Enter an amount");
    const raw = String(fd.get("toAmount") || "").trim();
    const toAmount = b.currency === a.currency ? amount
      : raw ? readAmount(raw, b.currency) : Math.round(Money.convert(amount, a.currency, b.currency, fxNow()) * 100) / 100;
    await save("entries", [{ ...(e || { id: uuid(), created_at: nowIso() }), kind: "transfer", categoryId: null,
      amount, currency: a.currency, fx: fxNow(), walletId: a.id, toWalletId: b.id, toAmount, toCurrency: b.currency,
      note: String(fd.get("note")).trim(), date: fd.get("date") || today() }]);
  });
}

// ---------- spending next to habits and mood ----------
function dailySpent() {
  const out = new Map();
  for (const e of liveEntries()) {
    if (e.kind !== "expense") continue;
    out.set(e.date, (out.get(e.date) || 0) + Money.entryValue(e, cur(), fxNow()));
  }
  return out;
}
function habitSpendLine(h) {
  const t = today(), daily = dailySpent(), yes = [], no = [];
  for (let i = 1; i <= 90; i++) {
    const d = Money.addDays(t, -i);
    if (d < h.start) break;
    const s = Habits.dayState(h, S.habitlogs, d, t).s;
    if (s === "done") yes.push(daily.get(d) || 0);
    else if (s === "missed" || s === "slip") no.push(daily.get(d) || 0);
  }
  if (yes.length < 3 || no.length < 3) return "";
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return `<section class="card small"><div class="row"><span>💰 Spent on days you did it</span><b class="amt">${short(avg(yes))} a day</b></div>
    <div class="row muted"><span>Days you missed it</span><span class="amt">${short(avg(no))} a day</span></div></section>`;
}

// ---------- CSV export ----------
const csvCell = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = (rows) => "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"); // BOM so Excel reads Vietnamese
async function shareFiles(files) {
  if (navigator.canShare?.({ files })) return navigator.share({ files });
  for (const f of files) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
}
async function exportCsv() {
  const rate = fxNow(), t = today();
  const money = [["Date", "Type", "Category", "Need/Want", "Note", "Amount", "Currency", `Amount in ${cur()}`, "Wallet", "To wallet", "Received", "Received currency"]];
  for (const e of liveEntries().sort((a, b) => a.date.localeCompare(b.date))) {
    const tr = e.kind === "transfer", c = cat(e.categoryId);
    money.push([e.date, e.kind, tr ? "" : c.name, tr ? "" : c.group, e.note || "", e.amount, e.currency,
      tr ? "" : Math.round(Money.entryValue(e, cur(), rate) * 100) / 100, wallet(e.walletId || defaultWallet()).name,
      tr ? wallet(e.toWalletId).name : "", tr ? e.toAmount : "", tr ? e.toCurrency : ""]);
  }
  const hs = liveHabits(true), moods = liveMoods(), avgs = Mood.dayAverages(moods);
  const dates = new Set([...avgs.keys(), ...[...S.habitlogs.values()].filter((l) => !l.deleted).map((l) => l.date)]);
  const days = [["Date", "Mood (1-5)", "Mood tags", ...hs.map((h) => h.name)]];
  for (const d of [...dates].sort()) {
    const tags = new Set(moods.filter((m) => m.date === d).flatMap((m) => m.tags || []));
    days.push([d, avgs.has(d) ? Math.round(avgs.get(d) * 10) / 10 : "", tagLabels([...tags]),
      ...hs.map((h) => {
        if (h.type === "number") return Habits.logOf(S.habitlogs, h, d)?.value ?? "";
        const s = Habits.dayState(h, S.habitlogs, d, t).s;
        return s === "off" || s === "future" ? "" : s;
      })]);
  }
  try {
    await shareFiles([new File([toCsv(money)], `KhangJournal-money-${t}.csv`, { type: "text/csv" }),
      new File([toCsv(days)], `KhangJournal-days-${t}.csv`, { type: "text/csv" })]);
    toast("CSV ready: money and days");
  } catch (err) {
    if (err.name !== "AbortError") toast("Export failed: " + err.message);
  }
}

// ---------- app lock ----------
// The lock lives in this phone's local settings, not in backups, so a restore never locks you out.
// It hides the app from someone holding the phone; the stored data itself is not encrypted.
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function hashCode(code, salt) {
  return b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + code)));
}
let lockFails = 0, lockUntil = 0;
function showLock() {
  if ($("#sheet").open) $("#sheet").close();
  const el = $("#lock");
  el.innerHTML = `<div class="lockbox"><div class="lockicon">🔒</div><h3>KhangJournal is locked</h3>
    ${S.lock.credId ? `<button class="btn" data-action="unlock-faceid" style="width:100%;margin-bottom:12px">Unlock with Face ID</button>` : ""}
    <form id="lock-form"><input id="lock-code" type="password" inputmode="numeric" autocomplete="off" placeholder="Passcode" maxlength="8">
      <button class="btn plain" type="submit" style="width:100%;margin-top:8px">Unlock</button></form>
    <p id="lock-msg" class="small muted"></p></div>`;
  el.hidden = false;
  $("#lock-form").onsubmit = (ev) => { ev.preventDefault(); tryPasscode($("#lock-code").value); };
}
async function tryPasscode(code) {
  if (Date.now() < lockUntil) { $("#lock-msg").textContent = "Too many tries. Wait 30 seconds."; return; }
  if ((await hashCode(code, S.lock.salt)) === S.lock.hash) { lockFails = 0; hideLock(); return; }
  $("#lock-code").value = "";
  $("#lock-msg").textContent = "Wrong passcode";
  if (++lockFails >= 5) { lockUntil = Date.now() + 30000; lockFails = 0; }
}
function hideLock() { $("#lock").hidden = true; $("#lock").innerHTML = ""; }
async function unlockFaceId() {
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: "public-key", id: unb64(S.lock.credId) }], userVerification: "required", timeout: 60000 } });
    hideLock();
  } catch {
    $("#lock-msg").textContent = "Face ID didn't work. Use your passcode.";
  }
}
function openLockSheet() {
  if (!S.lock) {
    sheet(`<h3>App lock</h3>
      <p class="small muted">Asks for a passcode when you open the app, or come back to it after a minute away.
        It keeps your journal private from someone holding your phone (the data on the phone isn't encrypted).</p>
      <label class="field"><span>New passcode (4 to 8 digits)</span><input name="a" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"></label>
      <label class="field"><span>Same passcode again</span><input name="b" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"></label>
      <p class="small muted">Forgot it? Removing the app from the home screen removes the lock, and every entry on the phone with it. Keep backups.</p>
      ${actions()}`,
    async (fd) => {
      const a = String(fd.get("a")), b = String(fd.get("b"));
      if (!/^\d{4,8}$/.test(a)) throw new Error("Use 4 to 8 digits");
      if (a !== b) throw new Error("The two passcodes are different");
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      S.lock = { salt, hash: await hashCode(a, salt), credId: null };
      await DB.setMeta("lock", S.lock);
      toast("App lock is on");
    });
    return;
  }
  sheet(`<h3>App lock</h3><p class="small">On: passcode${S.lock.credId ? " and Face ID" : ""}.</p>
    ${window.PublicKeyCredential && !S.lock.credId ? `<button type="button" class="btn plain" data-action="lock-faceid" style="width:100%;margin-bottom:8px">Also unlock with Face ID</button>` : ""}
    ${S.lock.credId ? `<button type="button" class="btn plain" data-action="lock-faceid-off" style="width:100%;margin-bottom:8px">Stop using Face ID</button>` : ""}
    <button type="button" class="btn plain" data-action="lock-off" style="width:100%">Turn off app lock…</button>
    <div class="sheet-actions"><span class="spacer"></span><button type="button" class="btn plain" data-action="close">Close</button></div>`, () => {});
}
async function addFaceId() {
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "KhangJournal", id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "KhangJournal", displayName: "KhangJournal" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60000 } });
    S.lock = { ...S.lock, credId: b64(cred.rawId) };
    await DB.setMeta("lock", S.lock);
    $("#sheet").close(); render();
    toast("Face ID added");
  } catch (err) {
    toast("Face ID isn't available here (" + (err.name || err.message) + "). The passcode still works.");
  }
}
function openLockOffSheet() {
  sheet(`<h3>Turn off app lock</h3>
    <label class="field"><span>Current passcode</span><input name="c" type="password" inputmode="numeric" maxlength="8"></label>${actions()}`,
  async (fd) => {
    if ((await hashCode(String(fd.get("c")), S.lock.salt)) !== S.lock.hash) throw new Error("Wrong passcode");
    S.lock = null;
    await DB.setMeta("lock", null);
    toast("App lock is off");
  });
}

// A web app can't choose the folder "Save to Files" opens in, but an Apple Shortcut in the share sheet can.
function openBackupHelp() {
  sheet(`<h3>Back up in one tap</h3>
    <p class="small">iPhone web apps can't pick the folder for you. An Apple <b>Shortcut</b> can: it saves the backup straight
      into <b>iCloud Drive → KhangJournal → Data</b> without asking. Set it up once:</p>
    <ol class="steps small">
      <li>Open the <b>Shortcuts</b> app and tap <b>＋</b> to make a new shortcut. Name it <b>Save to KhangJournal</b>.</li>
      <li>Tap the <b>ⓘ</b> (details) button and turn on <b>Show in Share Sheet</b>. Close the details.</li>
      <li>At the top, set it to receive <b>Files</b> from the Share Sheet (tap the blue words to change them).</li>
      <li>Add the action <b>Save File</b>. Turn <b>Ask Where to Save</b> off and <b>Overwrite If File Exists</b> on.</li>
      <li>Set the destination to <b>iCloud Drive → KhangJournal → Data</b>. Tap <b>Done</b>.</li>
    </ol>
    <p class="small">From then on: <b>Backup…</b> → in the share sheet tap <b>Save to KhangJournal</b>. Done, no folder to pick.
      If it isn't in the first row, swipe the app row to the end → <b>More</b> → add it to Favourites.</p>
    <p class="small muted">There's one backup file, ${BACKUP_NAME}, and each backup replaces it. If a backup would hold
      much less than the last one (say the phone's data got wiped), the app asks first, so a good copy isn't replaced by an empty one.</p>
    <div class="sheet-actions"><span class="spacer"></span><button type="button" class="btn plain" data-action="close">Close</button></div>`, () => {});
}

// ---------- emoji picker (category, habit and wallet sheets) ----------
const EMOJIS = {
  category: "🍜 🍔 🍕 🍣 🍱 ☕ 🧋 🍺 🛒 🥦 🚕 🚌 🚇 ⛽ 🏍️ 🚗 🏠 💡 💧 📶 📱 🏥 💊 🦷 💪 💇 👨‍👩‍👧 👶 🐶 🎓 📚 ✏️ 🛍️ 👕 👟 💄 🎮 🎬 🎤 🎵 ⚽ 🎁 💐 🧧 ✈️ 🏨 🧳 🌴 📺 🎧 ☁️ 💳 💰 📈 🏦 💼 🎉 💵 🔧 🧾 ❓",
  habit: "🏃 🚶 🚴 🏊 🧘 💪 🏋️ ⚽ 🏸 📖 ✍️ 🧠 🗣️ 🎸 🎹 💧 🥗 🍎 🥛 😴 🛏️ 🌅 🦷 🧴 🧹 🧺 💊 🚭 🍺 🧋 🥡 📵 💻 📚 🙏 🌱 🐶 💰 🛒 📝 ✅",
  wallet: "💵 💳 🏦 👛 💰 🪙 📱 🐷 💎 🧧 🇻🇳 🇸🇬 💼 🏧",
};
const emojiField = (value) => `<label class="field" style="width:76px"><span>Emoji</span>
  <button type="button" class="emoji-btn" data-action="emoji-open" aria-label="Choose emoji">${esc(value)}</button>
  <input type="hidden" name="emoji" value="${esc(value)}"></label>`;
const emojiPanel = (kind) => `<div class="emoji-pick" hidden>${EMOJIS[kind].split(" ").map((e) =>
  `<button type="button" data-action="pick-emoji" data-e="${e}">${e}</button>`).join("")}
  <input class="emoji-own" placeholder="or type one" maxlength="8" autocomplete="off"></div>`;
function setEmoji(e) {
  const f = $("#sheet form");
  f.querySelector("[name=emoji]").value = e;
  f.querySelector(".emoji-btn").textContent = e;
}

// ---------- daily / weekly limits and round charts ----------
// A round progress chart: green under 80 %, amber from 80 %, red over 100 %.
function ring(pct, size = 64, stroke = 7) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r, p = Math.min(1, Math.max(0, pct || 0));
  const cls = pct >= 1 ? "bad" : pct >= 0.8 ? "warn" : "good";
  return `<svg class="ring ${cls}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle class="rt" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
    <circle class="rv" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${p * C} ${C}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle">${pct > 9.99 ? "999+%" : Math.round((pct || 0) * 100) + "%"}</text></svg>`;
}
const limitsSettings = () => S.settings.limits || { mode: "auto" };
function limitsSummary() {
  const L = calc().limits(today()), set = limitsSettings();
  if (!L.day.limit) return set.mode === "fixed" ? "Fixed: not set yet" : "Automatic: set a monthly budget first";
  return `${set.mode === "fixed" ? "Fixed" : "Automatic"}: ${short(L.day.limit)} a day · ${short(L.week.limit)} a week`;
}
// Today card: today and this week against their limits (bars), or just today's spending.
function limitRows(L, spentToday) {
  if (!L.day.limit) return `<div class="row"><span>Spent today</span><b class="amt">${fmt(spentToday)}</b></div>`;
  const row = (label, x) => `<div class="row"><span>${label}</span><b class="amt ${x.spent > x.limit ? "neg" : ""}">${short(x.spent)} <span class="muted">/ ${short(x.limit)}</span></b></div>${bar(x.spent / x.limit)}`;
  return row("Today", L.day) + row("This week", L.week);
}
// Budgets screen: three rings for today, this week and this month.
function limitsCard() {
  const L = calc().limits(today()), set = limitsSettings();
  if (!L.day.limit && !L.month.limit) return `<section class="card tap" data-action="edit-limits"><div class="row"><span>⏱️ Daily &amp; weekly limits</span><span class="chev">›</span></div>
    <div class="small muted">${set.mode === "fixed" ? "Set your own numbers." : "Set a monthly budget below and the limits fill in automatically."}</div></section>`;
  const cell = (label, x) => `<div class="ringcell">${x.limit ? ring(x.spent / x.limit) : ring(0)}<b>${label}</b>
    <span class="small">${short(x.spent)}${x.limit ? ` / ${short(x.limit)}` : ""}</span></div>`;
  const left = (L.exclude || []).map((id) => cat(id).name).join(", ");
  return `<section class="card tap" data-action="edit-limits"><div class="rings">${cell("Today", L.day)}${cell("This week", L.week)}${cell("This month", L.month)}</div>
    <div class="small muted" style="margin-top:8px">${set.mode === "fixed" ? "Your own limits" : "Automatic from the monthly budget"}${left ? ` · not counting ${esc(left)}` : ""} ›</div></section>`;
}
// Budgets screen, Day or Week: a ring per category with its share of the monthly budget.
function categoryRings(period) {
  const rows = calc().categoryPeriod(period, today(), Money.monthOf(today()));
  const label = period === "day" ? "today" : "this week";
  // Big one-offs (left out of the limits) only make sense per month.
  const oneOff = new Set(limitsSettings().exclude ?? Money.DEFAULT_EXCLUDE);
  return `<p class="muted small" style="margin:-4px 4px 8px">Spent ${label} vs each category's share of its monthly budget
    (÷ days in the month${period === "week" ? ", × 7" : ""}).</p><div class="catrings">${rows.map((r) =>
    `<div class="catring tap" data-action="edit-budget" data-id="${r.cat.id}">${r.budget && !oneOff.has(r.cat.id) ? ring(r.spent / r.budget, 56, 6) : `<div class="noring">–</div>`}
      <b>${esc(r.cat.emoji)} ${esc(r.cat.name)}</b><span class="small muted">${short(r.spent)}${oneOff.has(r.cat.id) ? " · one-off: see Month"
        : r.budget ? ` / ${short(r.budget)}` : " · no budget"}</span></div>`).join("")}</div>`;
}
// What "Automatic" does, with a fixed example and the same sum done with your own budgets.
function limitsHelp() {
  const t = today(), m = Money.monthOf(t), dim = Money.daysInMonth(m), rate = fxNow();
  const ex = limitsSettings().exclude ?? Money.DEFAULT_EXCLUDE;
  const budgetOf = (id) => { const b = Money.budgetFor([...S.budgets.values()], id, m); return b ? Money.convert(b.amount, b.currency, cur(), rate) : 0; };
  const overall = budgetOf("__all");
  const left = ex.map((id) => [cat(id), budgetOf(id)]).filter(([, v]) => v > 0);
  const own = cats((c) => c.group !== "income" && !ex.includes(c.id)).reduce((a, c) => a + budgetOf(c.id), 0);
  const base = overall > 0 ? overall - left.reduce((a, [, v]) => a + v, 0) : own;
  const yours = !base ? `<p>You don't have a monthly budget yet, so Automatic has nothing to divide. Set one in <b>Budgets</b>
      (an Overall budget, or a budget per category), or switch to <b>Fixed</b>.</p>`
    : `<ol class="steps">
      <li>${overall > 0 ? `Overall budget: <b>${short(overall)}</b>` : `Your category budgets added up (no overall budget): <b>${short(own)}</b>`}</li>
      ${overall > 0 && left.length ? `<li>Minus ${left.map(([c, v]) => `${esc(c.name)} ${short(v)}`).join(", ")} (not counted): <b>${short(base)}</b></li>` : ""}
      <li>÷ ${dim} days in ${monthLabel(m)} = <b>${short(base / dim)} a day</b></li>
      <li>× 7 = <b>${short(base / dim * 7)} a week</b></li></ol>`;
  return `<p><b>Automatic</b> turns your monthly budget into a daily and a weekly limit, so you know each day how much is fine to spend.</p>
    <ol class="steps">
      <li>Start from the month's budget: your <b>Overall budget</b>, or, if you haven't set one, your category budgets added up.</li>
      <li>Take away the categories you chose not to count (big one-offs such as Travel and Gifts).</li>
      <li>Divide by the number of days in the month: that's the <b>daily limit</b>.</li>
      <li>Multiply by 7: that's the <b>weekly limit</b> (Monday to Sunday).</li></ol>
    <div class="example"><b>Example</b>
      <p>Overall budget 12tr, with Travel 1.5tr and Gifts 500k not counted:<br>
        12tr − 1.5tr − 500k = <b>10tr</b><br>
        December has 31 days: 10tr ÷ 31 = <b>323k a day</b><br>
        323k × 7 = <b>2.26tr a week</b><br>
        In February (28 days) the same budget gives 357k a day.</p>
      <p>A 4tr flight booked under Travel doesn't touch these limits. A 200k dinner does: Today shows 200k / 323k.</p></div>
    <div class="example"><b>With your budgets now</b>${yours}</div>
    <p><b>Limit vs "Safe per day".</b> The daily limit stays the same all month: it's your plan.
      "Safe per day" on the Today tab changes as you spend: it's what's left ÷ days left. Spend less than the limit and Safe per day goes up;
      overspend and it goes down.</p>
    <p class="muted">Automatic follows your budgets: change a budget, or start a new month, and the limits update. Prefer your own numbers? Choose <b>Fixed</b>.</p>`;
}

function openLimitsSheet() {
  const set = limitsSettings(), L = calc().limits(today());
  const ex = new Set(set.exclude ?? Money.DEFAULT_EXCLUDE);
  const val = (v) => (v ? plainAmount(Money.convert(v, set.currency || cur(), cur(), fxNow()), cur()) : "");
  sheet(`<div class="sheet-head"><h3>Daily &amp; weekly limits</h3>
      <button type="button" class="helpbtn" data-action="limits-help" aria-expanded="false">ⓘ Help</button></div>
    <div class="help" hidden>${limitsHelp()}</div>
    <div class="seg" style="margin:0 0 12px">
      <label class="segopt"><input type="radio" name="mode" value="auto" ${set.mode !== "fixed" ? "checked" : ""} hidden><span>Automatic</span></label>
      <label class="segopt"><input type="radio" name="mode" value="fixed" ${set.mode === "fixed" ? "checked" : ""} hidden><span>Fixed</span></label></div>
    <div data-show="auto"><p class="small">From your monthly budget: <b>${L.month.limit ? short(L.month.limit) : "no budget yet"}</b>
      ÷ days in the month = <b>${L.day.limit && set.mode !== "fixed" ? short(L.day.limit) : "…"}</b> a day, × 7 = <b>${L.week.limit && set.mode !== "fixed" ? short(L.week.limit) : "…"}</b> a week.
      It follows any change to your budgets.</p></div>
    <div data-show="fixed">
      <label class="field"><span>Daily limit in ${sym()}</span><input name="day" value="${val(set.day)}" placeholder="e.g. 200k" autocapitalize="off"></label>
      <label class="field"><span>Weekly limit in ${sym()}</span><input name="week" value="${val(set.week)}" placeholder="e.g. 1.2tr (empty = daily × 7)" autocapitalize="off"></label></div>
    <div class="small muted" style="margin:4px 0">Don't count these (big one-offs):</div>
    <div class="chips wrap" style="margin-bottom:12px">${cats((c) => c.group !== "income" && !c.hidden).map((c) =>
      `<label class="chip"><input type="checkbox" name="exclude" value="${c.id}" ${ex.has(c.id) ? "checked" : ""} hidden><span>${esc(c.emoji + " " + c.name)}</span></label>`).join("")}</div>
    ${actions()}`,
  async (fd) => {
    const mode = fd.get("mode");
    const read = (k) => { const raw = String(fd.get(k) || "").trim(); return raw ? readAmount(raw, cur()) : null; };
    const day = mode === "fixed" ? read("day") : set.day ?? null, week = mode === "fixed" ? read("week") : set.week ?? null;
    if (mode === "fixed" && !day && !week) throw new Error("Enter a daily or a weekly limit");
    await saveSettings({ limits: { mode, day, week, currency: cur(), exclude: fd.getAll("exclude") } });
  });
  const f = $("#sheet form");
  const sync = () => {
    const mode = f.querySelector("[name=mode]:checked").value;
    f.querySelectorAll("[data-show]").forEach((el) => { el.hidden = el.dataset.show !== mode; });
  };
  f.querySelectorAll("[name=mode]").forEach((r) => { r.onchange = sync; });
  sync();
}

// ---------- one-tap "usual" entries ----------
// Your most repeated entries (see smart.js) as buttons above the entry box.
function usualChips() {
  const u = Smart.usualEntries([...S.entries.values()], today());
  if (!u.length) return "";
  return `<div class="chips usual">${u.map((x, i) =>
    `<button type="button" class="chip" data-action="usual-add" data-i="${i}">⚡ ${esc(x.note)} ${short(x.amount, x.currency)}</button>`).join("")}</div>`;
}
async function usualAdd(i) {
  const x = Smart.usualEntries([...S.entries.values()], today())[i];
  if (!x) return;
  const [e] = await save("entries", [{ id: uuid(), created_at: nowIso(), date: today(), amount: x.amount, currency: x.currency,
    fx: fxNow(), note: x.note, categoryId: x.categoryId, kind: x.kind, walletId: defaultWallet() }]);
  render();
  afterSave(e);
}

// ---------- password-protected backup ----------
// The password stays on this phone only (like the app lock); it is never put in the backup.
function openBackupPwSheet() {
  if (!S.backupPw) {
    sheet(`<h3>Lock backups with a password</h3>
      <p class="small">Backups are encrypted (AES-256) before they leave the phone, so the file in iCloud can't be read without this password.</p>
      <label class="field"><span>Password (8 or more characters)</span><input name="a" type="password" autocomplete="new-password"></label>
      <label class="field"><span>Same password again</span><input name="b" type="password" autocomplete="new-password"></label>
      <p class="small" style="color:var(--bad)"><b>Don't lose it.</b> Without the password nobody, not even this app, can open your backups.
        Write it down or keep it in your password manager.</p>
      ${actions()}`,
    async (fd) => {
      const a = String(fd.get("a")), b = String(fd.get("b"));
      if (a.length < 8) throw new Error("Use at least 8 characters");
      if (a !== b) throw new Error("The two passwords are different");
      S.backupPw = a;
      await DB.setMeta("backup_pw", a);
      toast("Backups are now locked with your password. Make a new backup.");
    });
    return;
  }
  sheet(`<h3>Backup password</h3><p class="small">On: new backups are encrypted with your password.
      Restore asks for it (this phone fills it in for you).</p>
    <div class="sheet-actions"><button type="button" class="btn danger" data-action="backup-pw-off">Turn off</button><span class="spacer"></span>
      <button type="button" class="btn plain" data-action="close">Close</button></div>`, () => {});
}
function askBackupPassword(text) {
  sheet(`<h3>Backup password</h3><p class="small">This backup is locked. Enter the password you chose when you made it.</p>
    <label class="field"><span>Password</span><input name="pw" type="password" autocomplete="current-password"></label>${actions()}`,
  async (fd) => {
    const data = await Vault.unlock(JSON.parse(text), String(fd.get("pw")));
    $("#sheet").close();
    await restoreData(data);
    return false;
  });
}

// ---------- savings goals ----------
const liveGoals = () => [...S.goals.values()].filter((g) => !g.deleted).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const goalTarget = (g) => inMain(g.target, g.currency);
const goalOf = (g) => Money.goalProgress({ ...g, currency: cur(), target: goalTarget(g) }, [...S.entries.values()], fxNow(), today());
function goalsCard() {
  const gs = liveGoals();
  return `<h2>🎯 Savings goals</h2><ul class="list">${gs.map((g) => {
    const p = goalOf(g);
    const plan = p.done ? "Reached 🎉" : p.perMonth ? `save ${short(p.perMonth, cur())} a month · ${p.monthsLeft} month${p.monthsLeft === 1 ? "" : "s"} left`
      : g.by ? "deadline passed" : `${short(p.left, cur())} to go`;
    return `<li class="tap" data-action="goal-edit" data-id="${g.id}">${ring(p.pct, 48, 6)}
      <div class="mid"><div>${esc(g.emoji)} ${esc(g.name)}</div><div class="small muted">${short(p.saved, cur())} of ${short(goalTarget(g), cur())} · ${plan}</div></div>
      <span class="chev">›</span></li>`;
  }).join("")}
    <li class="tap" data-action="goal-edit" data-id=""><span class="em">＋</span><div class="mid link">New goal</div></li></ul>`;
}
function openGoalSheet(id) {
  const g = id ? S.goals.get(id) : { id: "", emoji: "🎯", name: "", target: "", currency: cur(), by: "" };
  const p = id ? goalOf(g) : null;
  const moves = id ? liveEntries().filter((e) => e.kind === "goal" && e.goalId === id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  sheet(`<h3>${id ? esc(g.emoji + " " + g.name) : "New savings goal"}</h3>
    ${p ? `<div class="goalhead">${ring(p.pct, 72, 8)}<div><b>${fmt(p.saved, cur())}</b> of ${fmt(goalTarget(g), cur())}
      <div class="small muted">${p.done ? "Reached 🎉" : p.perMonth ? `Save ${fmt(p.perMonth, cur())} a month to make it` : `${fmt(p.left, cur())} to go`}</div></div></div>
      <div style="display:flex;gap:8px;margin:12px 0"><button type="button" class="btn" style="flex:1" data-action="goal-money" data-id="${id}" data-dir="1">＋ Add money</button>
        <button type="button" class="btn plain" style="flex:1" data-action="goal-money" data-id="${id}" data-dir="-1">− Take out</button></div>` : ""}
    <div style="display:flex;gap:8px">${emojiField(g.emoji)}
      <label class="field" style="flex:1"><span>Name</span><input name="name" value="${esc(g.name)}" placeholder="e.g. Japan trip, Emergency fund"></label></div>
    ${emojiPanel("category")}
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Target</span>
      <input name="target" value="${g.target ? plainAmount(goalTarget(g), cur()) : ""}" placeholder="e.g. 30tr" autocapitalize="off"></label>
</div>
    <label class="field"><span>Reach it by (optional)</span><input type="month" name="by" value="${g.by || ""}"></label>
    ${moves.length ? `<h2>History</h2><ul class="list">${moves.map(entryRow).join("")}</ul>` : ""}
    <p class="small muted">Money you put in leaves your wallet balance but doesn't count as spending.</p>
    ${actions(id ? `<button type="button" class="btn danger" data-action="goal-delete" data-id="${id}">Delete</button>` : "")}`,
  async (fd) => {
    const name = String(fd.get("name")).trim();
    if (!name) throw new Error("Enter a name");
    const currency = cur();
    const target = readAmount(fd.get("target"), currency);
    if (!target) throw new Error("Enter a target");
    await save("goals", [{ ...g, id: g.id || uuid(), emoji: String(fd.get("emoji")).trim() || "🎯", name, target, currency,
      by: fd.get("by") || "", order: g.order ?? liveGoals().length }]);
  });
}
function openGoalMoneySheet(id, dir) {
  const g = S.goals.get(id);
  sheet(`<h3>${dir > 0 ? "Add to" : "Take out of"} ${esc(g.emoji + " " + g.name)}</h3>
    <label class="field"><span>Amount</span><input name="amount" placeholder="e.g. 2tr" autocapitalize="off"></label>
    ${walletSelect("walletId", defaultWallet(), dir > 0 ? "From wallet" : "Back to wallet")}
    <label class="field"><span>Date</span><input type="date" name="date" value="${today()}"></label>${actions()}`,
  async (fd) => {
    const amount = readAmount(fd.get("amount"), cur());
    if (!amount) throw new Error("Enter an amount");
    await save("entries", [{ id: uuid(), created_at: nowIso(), kind: "goal", goalId: id, amount: dir * amount, currency: cur(),
      fx: fxNow(), note: g.name, categoryId: null, walletId: fd.get("walletId") || defaultWallet(), date: fd.get("date") || today() }]);
    const p = goalOf(g);
    toast(p.done ? `🎉 ${g.name} reached!` : `${g.name}: ${short(p.saved, cur())} of ${short(goalTarget(g), cur())}`);
  });
}

// ---------- who owes whom ----------
// A simple list of who owes what. It doesn't touch your spending or wallets.
const liveDebts = () => [...S.debts.values()].filter((d) => !d.deleted);
function debtsCard() {
  const open = liveDebts().filter((d) => !d.settled).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const paid = liveDebts().filter((d) => d.settled).length;
  const sum = (dir) => open.filter((d) => d.dir === dir).reduce((a, d) => a + Money.convert(d.amount, d.currency, cur(), fxNow()), 0);
  const they = sum("they"), me = sum("me");
  return `<h2>🤝 Who owes whom</h2>
    ${they || me ? `<div class="small owesum">${they ? `Owed to you <b class="amt in">${short(they)}</b>` : ""}${they && me ? " · " : ""}${me ? `You owe <b class="amt neg">${short(me)}</b>` : ""}</div>` : ""}
    <ul class="list">${open.map((d) => `<li class="tap" data-action="debt-edit" data-id="${d.id}"><span class="em">${d.dir === "they" ? "🫴" : "🫳"}</span>
      <div class="mid"><div>${d.dir === "they" ? `${esc(d.person)} owes you` : `You owe ${esc(d.person)}`}</div>
      <div class="small muted">${esc(d.note || "")}${d.note ? " · " : ""}${d.date ? dayLabel(d.date) : ""}</div></div>
      <span class="amt ${d.dir === "they" ? "in" : "neg"}">${fmt(inMain(d.amount, d.currency))}</span></li>`).join("")}
      <li class="tap" data-action="debt-edit" data-id=""><span class="em">＋</span><div class="mid link">Add</div></li>
      ${paid ? `<li class="tap small muted" data-action="debts-paid-toggle"><span class="em">✓</span><div class="mid">${paid} paid back ${S.showPaid ? "▴" : "▾"}</div></li>` : ""}
      ${S.showPaid ? liveDebts().filter((d) => d.settled).map((d) => `<li class="tap muted" data-action="debt-edit" data-id="${d.id}"><span class="em">✓</span>
        <div class="mid"><s>${d.dir === "they" ? `${esc(d.person)} owed you` : `You owed ${esc(d.person)}`}</s><div class="small">paid back ${d.settledOn ? dayLabel(d.settledOn) : ""}</div></div>
        <span class="amt">${fmt(inMain(d.amount, d.currency))}</span></li>`).join("") : ""}</ul>`;
}
function openDebtSheet(id) {
  const d = id ? S.debts.get(id) : { id: "", dir: "they", person: "", amount: "", currency: cur(), note: "", date: today(), settled: false };
  sheet(`<h3>${id ? "Who owes whom" : "Add who owes whom"}</h3>
    <div class="seg" style="margin:0 0 12px">
      <label class="segopt"><input type="radio" name="dir" value="they" ${d.dir === "they" ? "checked" : ""} hidden><span>They owe me</span></label>
      <label class="segopt"><input type="radio" name="dir" value="me" ${d.dir === "me" ? "checked" : ""} hidden><span>I owe them</span></label></div>
    <label class="field"><span>Who</span><input name="person" value="${esc(d.person)}" placeholder="e.g. Minh"></label>
    <div style="display:flex;gap:8px"><label class="field" style="flex:1"><span>Amount</span>
      <input name="amount" value="${d.amount === "" ? "" : plainAmount(inMain(d.amount, d.currency), cur())}" placeholder="e.g. 150k" autocapitalize="off"></label></div>
    <label class="field"><span>For (optional)</span><input name="note" value="${esc(d.note || "")}" placeholder="e.g. dinner, Grab"></label>
    <label class="field"><span>Date</span><input type="date" name="date" value="${d.date || today()}"></label>
    ${id ? `<label class="check"><input type="checkbox" name="settled" ${d.settled ? "checked" : ""}> Paid back</label>` : ""}
    ${actions(id ? `<button type="button" class="btn danger" data-action="debt-delete" data-id="${id}">Delete</button>` : "")}`,
  async (fd) => {
    const person = String(fd.get("person")).trim();
    if (!person) throw new Error("Enter a name");
    const currency = cur();
    const amount = readAmount(fd.get("amount"), currency);
    if (!amount) throw new Error("Enter an amount");
    const settled = fd.get("settled") === "on";
    await save("debts", [{ ...d, id: d.id || uuid(), dir: fd.get("dir"), person, amount, currency, note: String(fd.get("note")).trim(),
      date: fd.get("date") || today(), settled, settledOn: settled ? d.settledOn || today() : null }]);
  });
}

// ---------- spot subscriptions ----------
function subsCard() {
  const s = Smart.suggestRepeats([...S.entries.values()], [...S.repeats.values()], today(), S.settings.subsDismissed || []).slice(0, 2);
  return s.map((x) => `<section class="card subs"><div>🔁 <b>${esc(x.note)} ${short(x.amount, x.currency)}</b> shows up every month
      (around the ${ordinal(x.day)}). A subscription?</div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn" style="flex:1" data-action="sub-repeat" data-key="${esc(x.key)}">Make it repeat</button>
      <button class="btn plain" style="flex:1" data-action="sub-dismiss" data-key="${esc(x.key)}">No</button></div></section>`).join("");
}
async function subRepeat(key) {
  const x = Smart.suggestRepeats([...S.entries.values()], [...S.repeats.values()], today(), S.settings.subsDismissed || []).find((y) => y.key === key);
  if (!x) return;
  // If this month's payment is already logged, start next month; otherwise this month (it's added on its day).
  const m = Money.monthOf(today());
  const paid = liveEntries().some((e) => e.kind === "expense" && Money.monthOf(e.date) === m && Parse.fold(e.note || "") === x.key);
  await save("repeats", [{ id: uuid(), note: x.note, amount: x.amount, currency: x.currency, categoryId: x.categoryId, kind: "expense",
    day: x.day, active: true, startMonth: paid ? Money.addMonths(m, 1) : m }]);
  await applyRepeats();
  render();
  toast(`${x.note} now repeats on the ${ordinal(x.day)} of every month`);
}

// ---------- number habits ----------
function openValueSheet(h, date) {
  const l = Habits.logOf(S.habitlogs, h, date);
  sheet(`<h3>${esc(h.emoji + " " + h.name)} · ${dayLabel(date)}</h3>
    <label class="field"><span>${h.unit ? esc(h.unit) : "Value"}${h.goal ? ` (goal: ${h.dir === "max" ? "at most" : "at least"} ${h.goal})` : ""}</span>
      <input name="value" inputmode="decimal" value="${l?.value ?? ""}" placeholder="e.g. 7.5" autocomplete="off"></label>
    ${actions(l?.value != null ? `<button type="button" class="btn danger" data-action="value-clear" data-id="${h.id}" data-date="${date}">Clear</button>` : "")}`,
  async (fd) => {
    const v = Number(String(fd.get("value")).replace(",", "."));
    if (!isFinite(v) || String(fd.get("value")).trim() === "") throw new Error("Enter a number");
    await save("habitlogs", [{ id: Habits.logKey(h.id, date), habitId: h.id, date, value: v, status: null, count: 0 }]);
    const st = Habits.dayState(h, S.habitlogs, date, today()).s;
    toast(`${h.name}: ${v}${h.unit ? " " + h.unit : ""}${st === "done" && h.goal ? " ✅" : ""}`);
  });
  setTimeout(() => $("#sheet [name=value]")?.focus(), 50);
}
const numberSchedule = (h) => (h.goal ? `${h.dir === "max" ? "≤" : "≥"} ${h.goal}${h.unit ? " " + h.unit : ""}` : `log ${h.unit || "a number"}`);
// The last 60 days of a number habit as a line, with the goal as a dashed line.
function lineChart(h) {
  const t = today(), pts = [];
  for (let i = 59; i >= 0; i--) {
    const d = Money.addDays(t, -i), l = Habits.logOf(S.habitlogs, h, d);
    if (l?.value != null) pts.push([59 - i, l.value, d]);
  }
  if (pts.length < 2) return `<section class="card small muted">Log a few days and a chart of the last 60 days appears here.</section>`;
  const vals = pts.map((p) => p[1]).concat(h.goal ? [h.goal] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi === lo) { hi += 1; lo -= 1; }
  const W = 320, Hh = 120, pad = 6;
  const x = (i) => pad + (i / 59) * (W - 2 * pad), y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (Hh - 2 * pad);
  const line = pts.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  const last = pts.at(-1), avg = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return `<section class="card"><h2 class="row"><span>Last 60 days</span><span class="small">avg ${avg.toFixed(1)} · last ${last[1]}${h.unit ? " " + esc(h.unit) : ""}</span></h2>
    <svg class="linechart" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none">
      ${h.goal ? `<line x1="0" x2="${W}" y1="${y(h.goal)}" y2="${y(h.goal)}" class="goal"/>` : ""}
      <polyline points="${line}" class="ln"/>${pts.map((p) => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="2.5" class="pt"/>`).join("")}</svg>
    <div class="row small muted"><span>${lo.toFixed(1)} – ${hi.toFixed(1)}</span><span>${h.goal ? "dashed = goal" : ""}</span></div></section>`;
}

// ---------- month in review ----------
function renderReview() {
  const m = S.month, c = calc(), t = today(), dim = Money.daysInMonth(m);
  const end = m === Money.monthOf(t) ? t : m + "-" + String(dim).padStart(2, "0");
  const tt = c.totals(m), prev = c.totals(Money.addMonths(m, -1));
  const change = prev.spent > 0 ? (tt.spent - prev.spent) / prev.spent : null;
  const top = [...tt.byCat].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const card = c.monthCard(m);
  const rows = c.categoryRows(m).filter((r) => r.budgeted);
  const kept = rows.filter((r) => r.spent <= r.available).length;
  let over = 0, noSpend = 0;
  for (let i = 1; i <= dim; i++) {
    const d = m + "-" + String(i).padStart(2, "0");
    if (d > end) break;
    const lim = c.dayLimit(m), sp = c.countedOn(d);
    if (lim && sp > lim) over++;
    if (!c.spentOn(d)) noSpend++;
  }
  const goalLines = liveGoals().map((g) => {
    const put = liveEntries().filter((e) => e.kind === "goal" && e.goalId === g.id && Money.monthOf(e.date) === m)
      .reduce((a, e) => a + Money.entryValue(e, cur(), fxNow()), 0);
    return put ? `<div class="row"><span>${esc(g.emoji + " " + g.name)}</span><b class="amt">+${short(put)}</b></div>` : "";
  }).join("");
  const hs = liveHabits(true).filter((h) => h.start <= end);
  const habitLines = hs.map((h) => {
    const pct = Habits.completion(h, S.habitlogs, m + "-01", end);
    return pct === null ? "" : `<div class="hbar"><span>${esc(h.emoji)}</span><div class="bar"><i style="width:${pct * 100}%"></i></div><span class="num">${Math.round(pct * 100)}%</span></div>`;
  }).join("");
  let perfect = 0;
  for (let i = 1; i <= dim; i++) {
    const d = m + "-" + String(i).padStart(2, "0");
    if (d > end) break;
    if (Habits.dayScore(hs, S.habitlogs, d, t) === 1) perfect++;
  }
  const avgs = [...Mood.dayAverages(liveMoods())].filter(([d]) => Money.monthOf(d) === m);
  const moodAvg = avgs.length ? avgs.reduce((a, [, v]) => a + v, 0) / avgs.length : null;
  const counts = [0, 0, 0, 0, 0];
  for (const [, v] of avgs) counts[Math.round(v) - 1]++;
  const best = (() => {
    const wd = [[], [], [], [], [], [], []];
    for (const [d, v] of avgs) wd[Habits.weekday(d) - 1].push(v);
    const a = wd.map((xs, i) => [i, xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null]).filter(([, v]) => v !== null);
    return a.length ? a.sort((x, y) => y[1] - x[1])[0] : null;
  })();
  return `<div class="topbar">${backButton()}</div><h1>${monthLabel(m)} <span class="muted small">in review</span></h1>
    <div class="monthbar"><button data-action="month" data-d="-1" aria-label="Previous month">‹</button>${monthTitle(m, "money")}
      <button data-action="month" data-d="1" aria-label="Next month">›</button></div>
    <section class="card review"><h2>💰 Money</h2>
      <div class="big amt">${fmt(tt.spent)}</div>
      <div class="small muted">${change === null ? "spent" : `spent · ${change > 0 ? "▲" : "▼"} ${Math.abs(Math.round(change * 100))} % vs ${monthLabel(Money.addMonths(m, -1))}`}</div>
      <div class="row" style="margin-top:10px"><span>Income</span><b class="amt">${short(tt.income)}</b></div>
      ${tt.income ? `<div class="row"><span>Saved</span><b class="amt">${short(tt.income - tt.spent)} (${Math.round((1 - tt.spent / tt.income) * 100)} %)</b></div>` : ""}
      ${top.length ? `<div class="muted small" style="margin:10px 0 4px">Top categories</div>${top.map(([id, v]) =>
        `<div class="hbar"><span>${esc(cat(id).emoji)}</span><div class="bar"><i style="width:${(v / top[0][1]) * 100}%;background:${color(id)}"></i></div><span class="num">${short(v)}</span></div>`).join("")}` : ""}
      ${card.biggest ? `<div class="row small" style="margin-top:8px"><span class="muted">Biggest</span><span>${esc(card.biggest.entry.note || cat(card.biggest.entry.categoryId).name)} · <b>${short(card.biggest.value)}</b></span></div>` : ""}
      ${rows.length ? `<div class="row small"><span class="muted">Budgets kept</span><span><b>${kept}</b> of ${rows.length}</span></div>` : ""}
      ${c.dayLimit(m) ? `<div class="row small"><span class="muted">Days over the daily limit</span><span><b>${over}</b></span></div>` : ""}
      <div class="row small"><span class="muted">No-spend days</span><span><b>${noSpend}</b></span></div></section>
    ${goalLines ? `<section class="card review"><h2>🎯 Saved toward goals</h2>${goalLines}</section>` : ""}
    ${habitLines ? `<section class="card review"><h2>✅ Habits</h2>${habitLines}
      <div class="row small" style="margin-top:6px"><span class="muted">Perfect days (every habit done)</span><b>${perfect}</b></div></section>` : ""}
    ${moodAvg !== null ? `<section class="card review"><h2>🙂 Mood</h2>
      <div class="row"><span>Average</span><b>${Mood.FACES[Math.round(moodAvg) - 1]} ${moodAvg.toFixed(1)} / 5</b></div>
      <div class="faces-count">${counts.map((n, i) => `<span>${Mood.FACES[i]}<b>${n}</b></span>`).join("")}</div>
      ${best ? `<div class="row small"><span class="muted">Best day of the week</span><b>${WD[best[0]]}</b></div>` : ""}</section>` : ""}`;
}
function reviewBanner() {
  const t = today(), last = Money.addMonths(Money.monthOf(t), -1);
  if (Number(t.slice(8)) > 7 || S.reviewSeen === last) return "";
  const any = liveEntries().some((e) => Money.monthOf(e.date) === last) || liveMoods().some((x) => Money.monthOf(x.date) === last);
  if (!any) return "";
  return `<div class="banner review-banner"><span class="tap" data-action="open-review" data-month="${last}">📅 Your ${monthLabel(last).split(" ")[0]} in review ›</span>
    <button class="link" data-action="review-dismiss" data-month="${last}" aria-label="Hide">✕</button></div>`;
}

// ---------- events ----------
async function onAction(el) {
  const a = el.dataset.action, id = el.dataset.id;
  switch (a) {
    case "tab":
      S.tab = el.dataset.tab; S.view = { name: "main" }; S.habitView = { name: "main" }; S.draft = { catId: null }; S.back = [];
      render(); scrollTo(0, 0); break;
    case "month": S.month = Money.addMonths(S.month, Number(el.dataset.d)); render(); break;
    case "view": go({ tab: "money", view: { name: el.dataset.view, id, group: el.dataset.group } }); break;
    case "back": goBack(); break;
    case "goto-budgets": go({ tab: "money", view: { name: "budgets" } }); break;
    case "toggle-cur": {
      // Cycles this entry's currency (main first); the main currency only changes in Settings.
      const keep = $("#qe-text")?.value;
      const order = [cur(), ...Money.CURRENCIES.filter((c) => c !== cur())];
      const next = order[(order.indexOf(inCur()) + 1) % order.length];
      S.inCur = next === cur() ? null : next;
      render();
      if (keep && $("#qe-text")) { $("#qe-text").value = keep; updatePreview(); }
      break;
    }
    case "set-cur": {
      const keep = $("#qe-text")?.value;
      await saveSettings({ currency: el.dataset.cur });
      S.inCur = null;
      render();
      if (keep && $("#qe-text")) { $("#qe-text").value = keep; updatePreview(); }
      break;
    }
    case "qe-more": S.draft.more = !S.draft.more; updatePreview(); break;
    case "qe-cat": S.draft.catId = id; S.draft.more = false; updatePreview(); break;
    case "qe-wallet": S.draft.walletId = id; updatePreview(); break;
    case "transfer": openTransferSheet(""); break;
    case "edit-wallet": openWalletSheet(id); break;
    case "delete-wallet": {
      const w = S.wallets.get(id);
      await save("wallets", [{ ...w, deleted: true }]);
      $("#sheet").close(); render(); toast(`${w.name} deleted`); break;
    }
    case "export-csv": await exportCsv(); break;
    case "emoji-open": { const pk = $("#sheet .emoji-pick"); pk.hidden = !pk.hidden; break; }
    case "pick-emoji": setEmoji(el.dataset.e); $("#sheet .emoji-pick").hidden = true; break;
    case "backup-help": openBackupHelp(); break;
    case "lock-settings": openLockSheet(); break;
    case "lock-faceid": await addFaceId(); break;
    case "lock-off": openLockOffSheet(); break;
    case "unlock-faceid": await unlockFaceId(); break;
    case "lock-faceid-off":
      S.lock = { ...S.lock, credId: null }; await DB.setMeta("lock", S.lock);
      $("#sheet").close(); render(); toast("Face ID removed; the passcode still works"); break;
    case "edit-entry": openEntrySheet(id); break;
    case "delete-entry": $("#sheet").close(); await removeRecord("entries", id); break;
    case "swipe-delete": await removeRecord(el.dataset.kind, id); break;
    case "edit-budget": openBudgetSheet(id); break;
    case "clear-budget":
      await save("budgets", [{ id: id + "@" + S.month, categoryId: id, from: S.month, amount: 0, currency: cur() }]);
      $("#sheet").close(); render(); break;
    case "suggest": openSuggestSheet(); break;
    case "budget-period": S.budgetPeriod = el.dataset.v; render(); break;
    case "edit-limits": openLimitsSheet(); break;
    case "usual-add": await usualAdd(Number(el.dataset.i)); break;
    case "backup-pw": openBackupPwSheet(); break;
    case "backup-pw-off":
      if (!confirm("Turn off the backup password? New backups will be readable without it.")) break;
      S.backupPw = null; await DB.setMeta("backup_pw", null); $("#sheet").close(); render(); toast("Backup password off"); break;
    case "goal-edit": openGoalSheet(id); break;
    case "goal-edit-from-entry": openGoalSheet(S.entries.get(id)?.goalId); break;
    case "goal-money": openGoalMoneySheet(id, Number(el.dataset.dir)); break;
    case "goal-delete": {
      const g = S.goals.get(id);
      if (!confirm(`Delete ${g.name}? Money put in goes back to your wallet balance.`)) break;
      const moves = liveEntries().filter((e) => e.kind === "goal" && e.goalId === id).map((e) => ({ ...e, deleted: true }));
      await save("goals", [{ ...g, deleted: true }]);
      if (moves.length) await save("entries", moves);
      $("#sheet").close(); render(); break;
    }
    case "debt-edit": openDebtSheet(id); break;
    case "debt-delete": $("#sheet").close(); await removeRecord("debts", id); break;
    case "debts-paid-toggle": S.showPaid = !S.showPaid; render(); break;
    case "sub-repeat": await subRepeat(el.dataset.key); break;
    case "sub-dismiss":
      await saveSettings({ subsDismissed: [...(S.settings.subsDismissed || []), el.dataset.key] }); render(); break;
    case "habit-value": openValueSheet(S.habits.get(id), el.dataset.date); break;
    case "value-clear": {
      const h = S.habits.get(id);
      await save("habitlogs", [{ id: Habits.logKey(h.id, el.dataset.date), habitId: h.id, date: el.dataset.date, value: null, deleted: true }]);
      $("#sheet").close(); render(); break;
    }
    case "open-review": go({ tab: "money", view: { name: "review" } }); S.month = el.dataset.month; render(); break;
    case "review-dismiss": S.reviewSeen = el.dataset.month; await DB.setMeta("review_seen", el.dataset.month); render(); break;
    case "limits-help": {
      const box = $("#sheet .help");
      box.hidden = !box.hidden;
      el.setAttribute("aria-expanded", String(!box.hidden));
      el.textContent = box.hidden ? "ⓘ Help" : "✕ Close help";
      break;
    }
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
    case "calmonth":
      S.calMonth[el.dataset.tab] = Money.addMonths(S.calMonth[el.dataset.tab], Number(el.dataset.d));
      if (el.dataset.tab === "money") S.month = S.calMonth.money; // keeps the whole Money tab on the same month
      render(); break;
    case "day": openDaySheet(el.dataset.date, el.dataset.scope || "all"); break;
    case "habit-tap": await habitTap(S.habits.get(id), el.dataset.date); render(); break;
    case "habit-open": $("#sheet").close(); go({ tab: "habits", habitView: { name: "detail", id } }); break;
    case "habit-back": goBack(); break;
    case "edit-habit": openHabitSheet(id); break;
    case "delete-habit": {
      const h = S.habits.get(id);
      const [after] = await save("habits", [{ ...h, deleted: true }]);
      $("#sheet").close(); S.habitView = { name: "main" }; render();
      undoable(`${h.name} deleted`, "habits", { ...h, deleted: false }, after);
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
      const [after] = await save("moods", [{ ...m, deleted: true }]);
      $("#sheet").close(); render();
      undoable("Check-in deleted", "moods", { ...m, deleted: false }, after);
      break;
    }
    case "edit-tags": openTagsSheet(); break;
    case "undo": await undo(id); break;
    case "pick-month": openMonthPicker(el.dataset.scope, Number(el.dataset.year) || null); break;
    case "pick-year": openYearPicker(el.dataset.scope); break;
    case "pick-go": setScopeMonth(el.dataset.scope, el.dataset.m); $("#sheet").close(); render(); break;
    case "welcome":
      await saveSettings({ currency: el.dataset.cur });
      await ensureWallets();
      $("#sheet").oncancel = null; $("#sheet").close();
      await applyRepeats(); render(); break;
  }
}

document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-action]");
  // A tap right after a swipe, or on a row whose Delete is showing, only closes the row.
  const row = ev.target.closest("li.swipe, li.hswipe");
  if (row && !ev.target.closest(".swipe-del") && (row.dataset.swiped || row.classList.contains("open"))) { closeSwipe(); return; }
  if (el) onAction(el).catch((err) => toast(err.message));
});

// ---------- swipe left to delete ----------
// Swipe past 44px and Delete shows; swipe past half the row and it deletes at once (with Undo), like iOS Mail.
const SWIPE_BTN = 88;
let swipe = null, openRow = null;
function closeSwipe(except) {
  if (openRow && openRow !== except) {
    openRow.classList.remove("open");
    openRow.querySelector(".sw").style.transform = "";
  }
  if (openRow !== except) openRow = null;
}
document.addEventListener("touchstart", (ev) => {
  const li = ev.target.closest("li.swipe, li.hswipe");
  closeSwipe(li);
  if (!li || ev.target.closest(".swipe-del")) { swipe = null; return; }
  const t = ev.touches[0];
  swipe = { li, row: li.querySelector(".sw"), x0: t.clientX, y0: t.clientY, dx: 0, habit: li.classList.contains("hswipe"),
    base: li.classList.contains("open") ? -SWIPE_BTN : 0, active: false };
}, { passive: true });
document.addEventListener("touchmove", (ev) => {
  if (!swipe) return;
  const t = ev.touches[0], dx = t.clientX - swipe.x0, dy = t.clientY - swipe.y0;
  if (!swipe.active) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    // scrolling, or a right swipe on a delete row (habit rows use both directions)
    if (Math.abs(dy) > Math.abs(dx) || (dx > 0 && !swipe.base && !swipe.habit)) { swipe = null; return; }
    swipe.active = true;
    swipe.row.style.transition = "none";
  }
  ev.preventDefault();
  if (swipe.habit) {
    swipe.dx = Math.max(-140, Math.min(140, dx));
    swipe.li.classList.toggle("to-done", swipe.dx < 0);
    swipe.li.classList.toggle("to-skip", swipe.dx > 0);
    swipe.li.classList.toggle("armed", Math.abs(swipe.dx) >= HABIT_SWIPE);
  } else swipe.dx = Math.min(0, swipe.base + dx);
  swipe.row.style.transform = `translateX(${swipe.dx}px)`;
}, { passive: false });
// Habit rows: past HABIT_SWIPE pixels, left marks it done and right skips it; the row springs back either way.
const HABIT_SWIPE = 70;
function swipe_habit(li, row, dx) {
  if (!li.classList.contains("hswipe")) return false;
  row.style.transform = "";
  setTimeout(() => li.classList.remove("to-done", "to-skip", "armed"), 200);
  const h = S.habits.get(li.dataset.id), d = li.dataset.date;
  if (dx <= -HABIT_SWIPE) habitDone(h, d).catch((err) => toast(err.message));
  else if (dx >= HABIT_SWIPE) habitSkip(h, d).catch((err) => toast(err.message));
  return true;
}
document.addEventListener("touchend", () => {
  if (!swipe) return;
  const { li, row, dx, active } = swipe;
  swipe = null;
  if (!active) return;
  row.style.transition = "";
  li.dataset.swiped = "1";
  setTimeout(() => delete li.dataset.swiped, 350);
  if (swipe_habit(li, row, dx)) return;
  if (dx < -li.offsetWidth * 0.5) {
    row.style.transform = `translateX(${-li.offsetWidth}px)`;
    setTimeout(() => removeRecord(li.dataset.kind, li.dataset.id).catch((err) => toast(err.message)), 180);
  } else if (dx < -44) {
    row.style.transform = `translateX(${-SWIPE_BTN}px)`;
    li.classList.add("open");
    openRow = li;
  } else {
    row.style.transform = "";
    li.classList.remove("open");
  }
});
document.addEventListener("submit", (ev) => {
  if (ev.target.dataset.form === "qe") { ev.preventDefault(); submitQuick().catch((err) => toast(err.message)); }
});
// Safari closes its dropdown menu if anything scrolls while it's open. So while a sheet is open the page behind
// can't scroll, and while a dropdown in the sheet is open the sheet itself is frozen too.
new MutationObserver(() => document.documentElement.classList.toggle("sheet-open", $("#sheet").open))
  .observe($("#sheet"), { attributes: true, attributeFilter: ["open"] });
// The same while typing an amount: nothing scrolls until the box loses focus (tap outside or close the keyboard).
const MONEY_INPUTS = "#qe-text, [data-rate], #sheet input[name=fxrate], #sheet input[name=amount], #sheet input[name=toAmount], #sheet input[name=balance], " +
  "#sheet input[name=income], #sheet input[name=max]";
const freezes = (el) => el.matches("#sheet select") || el.matches(MONEY_INPUTS);
document.addEventListener("focusin", (ev) => {
  if (!freezes(ev.target)) return;
  if (ev.target.closest("#sheet")) $("#sheet").classList.add("frozen");
  else document.documentElement.classList.add("typing");
});
document.addEventListener("focusout", (ev) => {
  if (!freezes(ev.target)) return;
  $("#sheet").classList.remove("frozen");
  document.documentElement.classList.remove("typing");
});
document.addEventListener("change", (ev) => { if (ev.target.matches("#sheet select")) $("#sheet").classList.remove("frozen"); });
document.addEventListener("touchmove", (ev) => {
  const frozen = $("#sheet").classList.contains("frozen") || document.documentElement.classList.contains("typing");
  if (frozen && !ev.target.closest(".chips")) ev.preventDefault(); // the category chips still swipe sideways
}, { passive: false });

// Remember which folded sections are open, so a redraw doesn't close them ("toggle" doesn't bubble: capture it).
document.addEventListener("toggle", (ev) => { if (ev.target.dataset?.fold) S.fold[ev.target.dataset.fold] = ev.target.open; }, true);
document.addEventListener("input", (ev) => {
  if (ev.target.classList.contains("emoji-own") && ev.target.value.trim()) setEmoji([...new Intl.Segmenter().segment(ev.target.value.trim())][0].segment); if (ev.target.id === "qe-text") updatePreview(); });
document.addEventListener("change", async (ev) => {
  const rc = ev.target.dataset?.rate;
  if (rc) {
    try {
      const v = readRate(ev.target.value, rc, cur());
      await saveSettings({ fx: withPair(fxNow(), rc, cur(), v) });
      toast(pairLabel(rc, cur()).replace("…", rateText(v, rc, cur())));
    } catch (err) {
      ev.target.value = rateText(pairValue(fxNow(), rc, cur()), rc, cur());
      toast(err.message);
    }
  }
  // Edit entry: the rate box follows the currency picked.
  if (ev.target.matches?.("#sheet select[name=currency]") && $("#fxrow")) {
    const c = ev.target.value;
    $("#fxrow").hidden = c === cur();
    $("#fxrow span").textContent = pairLabel(c, cur()) + " (this entry)";
    $("#fxrow input").value = rateText(pairValue(S.editFx, c, cur()), c, cur());
  }
});
$("#restore-file").onchange = async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = "";
  if (f) restore(f).catch((err) => toast("Restore failed: " + err.message));
};
// Back on screen: add repeats that came due, and refresh if the day changed.
async function newDayCheck(force) {
  if (document.visibilityState !== "visible" || !S.settings?.updated_at) return;
  const newDay = S.day !== today();
  if (!newDay && !force) return;
  await applyRepeats();
  if (newDay) {
    S.day = today(); S.month = Money.monthOf(S.day);
    S.calMonth = { habits: S.month, mood: S.month, money: S.month }; S.lastMood = null;
  }
  if (!$("#sheet").open && document.activeElement?.id !== "qe-text") render();
}
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "hidden") { S.hiddenAt = Date.now(); return; }
  if (S.lock && S.hiddenAt && Date.now() - S.hiddenAt > 60000) showLock();
  await newDayCheck(true);
});
// Left open past midnight: the new day starts with empty habit ticks and mood faces.
setInterval(() => newDayCheck(false), 60000);

// Text boxes start with a capital letter. Amounts, units and codes opt out with autocapitalize="off";
// quick entry capitalizes the note after the amount instead (draftParse).
document.addEventListener("input", (ev) => {
  const el = ev.target;
  if (!el.matches?.("input:not([type]), input[type=text], textarea") || el.id === "qe-text") return;
  if (el.getAttribute("autocapitalize") === "off" || el.inputMode) return;
  const v = el.value, up = capFirst(v);
  if (up === v) return;
  const p = el.selectionStart;
  el.value = up;
  el.setSelectionRange(p, p);
});

// ---------- start ----------
(async () => {
  await load();
  S.deviceId = (await DB.getMeta("device_id")) || uuid();
  await DB.setMeta("device_id", S.deviceId);
  S.lastBackup = (await DB.getMeta("last_backup")) || null;
  if (!S.categories.size) await save("categories", Defaults.starterCategories(nowIso(), Money.monthOf(today())));
  if (((await DB.getMeta("keywords_version")) || 1) < Defaults.KEYWORDS_VERSION) {
    const upd = Defaults.keywordUpdates(S.categories, nowIso());
    if (upd.length) await save("categories", upd);
    await DB.setMeta("keywords_version", Defaults.KEYWORDS_VERSION);
  }
  if (((await DB.getMeta("tags_version")) || 1) < Defaults.TAGS_VERSION) {
    const upd = S.settings?.moodTags && Defaults.tagUpdates(S.settings.moodTags);
    if (upd) await saveSettings({ moodTags: upd });
    await DB.setMeta("tags_version", Defaults.TAGS_VERSION);
  }
  S.lock = (await DB.getMeta("lock")) || null;
  S.backupPw = (await DB.getMeta("backup_pw")) || null;
  S.reviewSeen = (await DB.getMeta("review_seen")) || null;
  S.undos = (await DB.getMeta("undo_log")) || [];
  if (S.lock) showLock();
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
    S.settings = { id: "settings", currency: "SGD", fx: { SGD: 1, VND: 19500 }, targets: { need: 50, want: 30, save: 20 } };
    render();
    welcome();
  } else {
    S.settings.targets ??= { need: 50, want: 30, save: 20 };
    await ensureWallets();
    await applyRepeats();
    render();
  }
})();
