// Password-protected backups: AES-256-GCM with a key made from your password (PBKDF2-SHA256, 200,000 rounds).
// Without the password the file can't be read, by anyone, including this app.
(function (root) {
  const cr = (typeof globalThis !== "undefined" && globalThis.crypto) || root.crypto;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const ITER = 200000;

  // base64 in chunks (a spread over a big array overflows the stack)
  function toB64(buf) {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function keyFor(password, salt, iter) {
    const base = await cr.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return cr.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }

  async function lock(obj, password) {
    const salt = cr.getRandomValues(new Uint8Array(16)), iv = cr.getRandomValues(new Uint8Array(12));
    const key = await keyFor(password, salt, ITER);
    const data = await cr.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
    return { app: "khangjournal", encrypted: 1, cipher: "AES-256-GCM",
      kdf: { name: "PBKDF2-SHA256", iter: ITER, salt: toB64(salt) }, iv: toB64(iv), data: toB64(data) };
  }

  async function unlock(file, password) {
    try {
      const key = await keyFor(password, fromB64(file.kdf.salt), file.kdf.iter);
      const plain = await cr.subtle.decrypt({ name: "AES-GCM", iv: fromB64(file.iv) }, key, fromB64(file.data));
      return JSON.parse(dec.decode(plain));
    } catch {
      throw new Error("Wrong password, or the file is damaged");
    }
  }

  const isLocked = (data) => !!(data && data.encrypted === 1);

  const api = { lock, unlock, isLocked };
  if (typeof module !== "undefined") module.exports = api;
  else root.Vault = api;
})(this);
