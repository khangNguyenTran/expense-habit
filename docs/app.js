// M0 spike: prove install, offline use, storage that survives, and backup to the PC.
const VERSION = "0.0.3";
const $ = (id) => document.getElementById(id);

// ---------- IndexedDB ----------
let dbp;
function db() {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("expense-habit", 1); // old name kept on purpose: renaming it would lose data
    req.onupgradeneeded = () => {
      req.result.createObjectStore("entries", { keyPath: "id" });
      req.result.createObjectStore("meta");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const result = fn(t.objectStore(store));
    t.oncomplete = () => resolve(result && "result" in result ? result.result : result);
    t.onerror = () => reject(t.error);
  });
}
const allEntries = () => tx("entries", "readonly", (s) => s.getAll());
const putEntries = (list) => tx("entries", "readwrite", (s) => list.forEach((e) => s.put(e)));
const getMeta = (k) => tx("meta", "readonly", (s) => s.get(k));
const setMeta = (k, v) => tx("meta", "readwrite", (s) => s.put(v, k));

async function metaOnce(k, make) {
  let v = await getMeta(k);
  if (v === undefined) { v = make(); await setMeta(k, v); }
  return v;
}

// ---------- UI ----------
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 2500);
}

function money(e) {
  return e.currency === "SGD"
    ? "S$" + e.amount.toFixed(2)
    : e.amount.toLocaleString("vi-VN") + " ₫";
}

async function render() {
  const live = (await allEntries()).filter((e) => !e.deleted)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  $("count").textContent = "(" + live.length + ")";
  const ul = $("list");
  ul.replaceChildren();
  if (!live.length) {
    ul.innerHTML = '<li class="empty">No entries yet</li>';
  }
  for (const e of live) {
    const li = document.createElement("li");
    const left = document.createElement("div");
    left.innerHTML = "<div></div><div class='when'></div>";
    left.children[0].textContent = money(e) + (e.note ? " · " + e.note : "");
    left.children[1].textContent = new Date(e.created_at).toLocaleString();
    const del = document.createElement("button");
    del.textContent = "✕";
    del.setAttribute("aria-label", "Delete");
    del.onclick = async () => {
      await putEntries([{ ...e, deleted: true, updated_at: new Date().toISOString() }]);
      render();
    };
    li.append(left, del);
    ul.append(li);
  }
  renderChecks(live.length);
}

async function renderChecks(n) {
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  let persisted = "not supported";
  if (navigator.storage?.persisted) persisted = (await navigator.storage.persisted()) ? "yes" : "no";
  const last = await getMeta("last_backup");
  const rows = [
    ["App version", VERSION],
    ["Opened from home screen", standalone ? "yes ✓" : "no — use Share → Add to Home Screen"],
    ["Offline cache ready", navigator.serviceWorker?.controller ? "yes ✓" : "not yet (reopen once)"],
    ["Network", navigator.onLine ? "online" : "offline ✓"],
    ["Storage kept (persisted)", persisted],
    ["First opened", new Date(await getMeta("first_opened")).toLocaleString()],
    ["Last backup", last ? new Date(last).toLocaleString() : "never"],
    ["Entries", String(n)],
  ];
  const dl = $("checks");
  dl.replaceChildren();
  for (const [k, v] of rows) {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    dl.append(dt, dd);
  }
}

$("entry").onsubmit = async (ev) => {
  ev.preventDefault();
  const parsed = Parse.parseAmount($("amount").value, $("currency").value);
  if (!parsed || parsed.amount <= 0) { toast("Enter an amount, e.g. 45k or 4.50"); return; }
  const { amount, currency } = parsed;
  $("currency").value = currency;
  const now = new Date().toISOString();
  await putEntries([{
    id: crypto.randomUUID(), created_at: now, updated_at: now, deleted: false,
    amount, currency, note: $("note").value.trim(), date: now.slice(0, 10),
  }]);
  await setMeta("currency", currency);
  $("amount").value = ""; $("note").value = "";
  toast("Saved " + money({ amount, currency }));
  render();
};

$("backup").onclick = async () => {
  const deviceId = await getMeta("device_id");
  const now = new Date().toISOString();
  const data = Merge.makeBackup(await allEntries(), deviceId, now);
  const name = "KhangJournal-backup-" + now.slice(0, 19).replace(/[:T]/g, "-") + ".json";
  const file = new File([JSON.stringify(data, null, 1)], name, { type: "application/json" });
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
    await setMeta("last_backup", now);
    toast("Backup ready");
  } catch (err) {
    if (err.name !== "AbortError") toast("Backup failed: " + err.message);
  }
  render();
};

$("restore").onchange = async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = "";
  if (!f) return;
  try {
    const incoming = Merge.checkBackup(JSON.parse(await f.text()));
    const existing = new Map((await allEntries()).map((e) => [e.id, e]));
    const writes = Merge.mergeEntries(existing, incoming);
    await putEntries(writes);
    toast("Restored: " + writes.length + " new or updated");
  } catch (err) {
    toast("Restore failed: " + err.message);
  }
  render();
};

addEventListener("online", render);
addEventListener("offline", render);

(async () => {
  await metaOnce("device_id", () => crypto.randomUUID());
  await metaOnce("first_opened", () => new Date().toISOString());
  const cur = await getMeta("currency");
  if (cur) $("currency").value = cur;
  // Not awaited: some browsers wait on a permission decision before answering.
  navigator.storage?.persist?.().then(render, () => {});
  if ("serviceWorker" in navigator) {
    // A new version taking over an old one reloads once, so the new files show straight away.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js");
    navigator.serviceWorker.addEventListener("controllerchange", () => hadController ? location.reload() : render());
  }
  render();
})();
