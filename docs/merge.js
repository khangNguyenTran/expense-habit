// Backup format and merge rule, shared by the phone (restore) and the Node tests.
// The PC importer (pc/import_backup.py) follows the same rule:
// match by id, the newer updated_at wins, deleted entries stay as tombstones.
(function (root) {
  const APP = "khangjournal";
  const OLD_APPS = ["expense-habit"]; // backups made before the rename still restore
  const SCHEMA = 1;

  function makeBackup(entries, deviceId, now) {
    return { app: APP, schema: SCHEMA, device_id: deviceId, exported_at: now, entries: entries };
  }

  function checkBackup(data) {
    if (!data || (data.app !== APP && !OLD_APPS.includes(data.app))) throw new Error("Not a KhangJournal backup");
    if (data.schema > SCHEMA) throw new Error("Backup is from a newer app version");
    if (!Array.isArray(data.entries)) throw new Error("Backup has no entries");
    return data.entries;
  }

  // Returns the entries from `incoming` that should be written over `existing` (a Map id -> entry).
  function mergeEntries(existing, incoming) {
    const writes = [];
    for (const e of incoming) {
      if (!e || typeof e.id !== "string") continue;
      const cur = existing.get(e.id);
      if (!cur || e.updated_at > cur.updated_at) writes.push(e);
    }
    return writes;
  }

  const api = { APP, SCHEMA, makeBackup, checkBackup, mergeEntries };
  if (typeof module !== "undefined") module.exports = api;
  else root.Merge = api;
})(this);
