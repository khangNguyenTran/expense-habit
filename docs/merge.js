// Backup format and merge rule, shared by the phone (restore) and the Node tests.
// The PC importer (pc/import_backup.py) follows the same rule:
// match by id, the newer updated_at wins, deleted records stay as tombstones.
(function (root) {
  const APP = "khangjournal";
  const OLD_APPS = ["expense-habit"]; // backups made before the rename still restore
  const SCHEMA = 5; // 2 = M1 money stores, 3 = + habits, habit logs, moods, 4 = + wallets, 5 = + goals, debts
  const STORES = ["entries", "categories", "budgets", "repeats", "settings", "habits", "habitlogs", "moods", "wallets", "goals", "debts"];

  function makeBackup(stores, deviceId, now) {
    return { app: APP, schema: SCHEMA, device_id: deviceId, exported_at: now, stores };
  }

  // Returns { storeName: [records] }. Schema 1 backups only had entries.
  function checkBackup(data) {
    if (!data || (data.app !== APP && !OLD_APPS.includes(data.app))) throw new Error("Not a KhangJournal backup");
    if (data.schema > SCHEMA) throw new Error("Backup is from a newer app version");
    if ((data.schema || 1) === 1) {
      if (!Array.isArray(data.entries)) throw new Error("Backup has no entries");
      return { entries: data.entries };
    }
    if (!data.stores || typeof data.stores !== "object") throw new Error("Backup has no data");
    const out = {};
    for (const s of STORES) if (Array.isArray(data.stores[s])) out[s] = data.stores[s];
    return out;
  }

  // Returns the records from `incoming` that should be written over `existing` (a Map id -> record).
  function mergeRecords(existing, incoming) {
    const writes = [];
    for (const e of incoming) {
      if (!e || typeof e.id !== "string") continue;
      const cur = existing.get(e.id);
      if (!cur || (e.updated_at || "") > (cur.updated_at || "")) writes.push(e);
    }
    return writes;
  }

  const api = { APP, SCHEMA, STORES, makeBackup, checkBackup, mergeRecords, mergeEntries: mergeRecords };
  if (typeof module !== "undefined") module.exports = api;
  else root.Merge = api;
})(this);
