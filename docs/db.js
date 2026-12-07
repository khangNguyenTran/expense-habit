// IndexedDB storage. The database keeps its M0 name on purpose: renaming it would lose data.
(function (root) {
  const NAME = "expense-habit";
  const VERSION = 5;
  const STORES = ["entries", "categories", "budgets", "repeats", "settings", "habits", "habitlogs", "moods", "wallets", "goals", "debts"];
  let dbp;

  function open() {
    dbp ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: "id" });
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }

  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req && "result" in req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  }

  const DB = {
    STORES,
    all: (store) => tx(store, "readonly", (s) => s.getAll()),
    put: (store, list) => tx(store, "readwrite", (s) => { list.forEach((r) => s.put(r)); }),
    getMeta: (k) => tx("meta", "readonly", (s) => s.get(k)),
    setMeta: (k, v) => tx("meta", "readwrite", (s) => s.put(v, k)),
  };
  root.DB = DB;
})(this);
