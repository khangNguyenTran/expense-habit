// Quick-entry parsing, shared by the phone and the Node tests.
// Amounts: k / tr / m always mean VND: 45k, 1tr, 1tr2 (1,200,000), 1.5tr, 2m.
// Without a suffix the currency decides the separators:
//   VND: . and , separate thousands (45.000 = 45000); SGD: . is the decimal point (4.50).
// Currency markers: 5sgd, s$5, $5, 5$, "5 sgd" mean SGD; 5usd, us$5, "5 usd" mean USD;
// 45000đ, 45000₫, "45000 vnd" mean VND. A bare $ stays SGD.
(function (root) {
  const MULT = { k: 1e3, tr: 1e6, m: 1e6 };

  function round(amount, currency) {
    return currency === "VND" ? Math.round(amount) : Math.round(amount * 100) / 100;
  }

  // Returns { amount, currency } or null if the text is not an amount.
  function parseAmount(raw, currency) {
    const s = String(raw).toLowerCase().replace(/\s+/g, "");
    let m = s.match(/^(\d+)tr(\d{1,3})$/);                 // 1tr2, 1tr25, 1tr250
    if (m) return { amount: round((Number(m[1]) + Number("0." + m[2])) * 1e6, "VND"), currency: "VND" };
    m = s.match(/^(\d+(?:[.,]\d+)?)(k|tr|m)$/);             // 45k, 1.5tr, 2,5k
    if (m) return { amount: round(Number(m[1].replace(",", ".")) * MULT[m[2]], "VND"), currency: "VND" };
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const n = currency === "VND" ? Number(s.replace(/[.,]/g, "")) : Number(s.replace(/,/g, ""));
    return isFinite(n) ? { amount: round(n, currency), currency } : null;
  }

  // One token, with an optional currency marker stuck to it.
  function parseToken(tok, currency) {
    const t = tok.toLowerCase();
    let m = t.match(/^us\$([\d.,]+)$/) || t.match(/^([\d.,]+)(?:usd|us\$)$/);   // before SGD: "5us$" ends in "s$"
    if (m) return parseAmount(m[1], "USD");
    m = t.match(/^(?:s\$|\$)([\d.,]+)$/) || t.match(/^([\d.,]+)(?:sgd|s\$|\$)$/);
    if (m) return parseAmount(m[1], "SGD");
    m = t.match(/^(.+?)(?:đ|₫|vnd)$/);
    if (m) {
      const r = parseAmount(m[1], "VND");
      return r && { amount: r.amount, currency: "VND" };
    }
    return parseAmount(t, currency);
  }

  // Lower case, no Vietnamese accents, single spaces: "Phở Bò" -> "pho bo".
  function fold(s) {
    return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  }

  const YESTERDAY_ONE = ["hqua", "yesterday"];

  // Spoken amounts (voice or keyboard dictation) into the short forms the parser knows:
  // "45 nghìn phở" -> "45k phở", "1 triệu 2" -> "1tr2", "1 triệu rưỡi" -> "1.5tr", "5 đô" -> "5sgd", "45.000 đồng" -> "45.000đ".
  const THOUSAND = ["nghin", "ngan", "ngin", "k", "thousand"];
  const MILLION = ["trieu", "tr", "cu", "million"];
  const DOLLAR = ["do", "dola", "dollar", "dollars", "sgd", "s$"];
  const DONG = ["dong", "vnd", "d"];
  function normalizeSpoken(text) {
    const tok = String(text).trim().split(/\s+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < tok.length; i++) {
      const n = tok[i], next = tok[i + 1] !== undefined ? fold(tok[i + 1]) : "";
      if (!/^\d+([.,]\d+)?$/.test(n) || !next) { out.push(n); continue; }
      const after = tok[i + 2] !== undefined ? fold(tok[i + 2]) : "";
      if (MILLION.includes(next)) {
        if (after === "ruoi") { out.push(n + ".5tr"); i += 2; }
        else if (/^\d{1,3}$/.test(tok[i + 2] || "")) { out.push(n + "tr" + tok[i + 2]); i += 2; }
        else { out.push(n + "tr"); i += 1; }
      } else if (THOUSAND.includes(next)) {
        if (after === "ruoi") { out.push(n + ".5k"); i += 2; } else { out.push(n + "k"); i += 1; }
      } else if (DOLLAR.includes(next)) { out.push(n + "sgd"); i += 1; }
      else if (next === "usd" || next === "us$") { out.push(n + "usd"); i += 1; }
      else if (DONG.includes(next)) { out.push(n + "đ"); i += 1; }
      else out.push(n);
    }
    return out.join(" ");
  }

  // "45k pho", "+25tr salary", "pho 45k hôm qua", "5 sgd kopi"
  // Returns { amount, currency, note, income, dayOffset } or null when there is no amount.
  function parseEntry(text, currency) {
    let t = normalizeSpoken(text);
    const income = t.startsWith("+");
    if (income) t = t.slice(1).trim();
    let tokens = t.split(/\s+/).filter(Boolean);
    let dayOffset = 0, wallet = null;
    const kept = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].length > 1 && tokens[i][0] === "@") { wallet = tokens[i].slice(1); continue; }
      const f = fold(tokens[i]);
      if (f === "hom" && tokens[i + 1] && fold(tokens[i + 1]) === "qua") { dayOffset = -1; i++; continue; }
      if (YESTERDAY_ONE.includes(f)) { dayOffset = -1; continue; }
      kept.push(tokens[i]);
    }
    tokens = kept;
    for (let i = 0; i < tokens.length; i++) {
      const r = parseToken(tokens[i], currency);
      if (!r || r.amount <= 0) continue;
      const rest = tokens.slice(0, i).concat(tokens.slice(i + 1));
      const next = rest[i] !== undefined ? fold(rest[i]) : "";
      let cur = r.currency;
      if (["sgd", "s$"].includes(next)) { rest.splice(i, 1); if (cur !== "SGD") cur = "SGD"; }
      else if (["usd", "us$"].includes(next)) { rest.splice(i, 1); cur = "USD"; }
      else if (["vnd", "d", "₫"].includes(next)) { rest.splice(i, 1); cur = "VND"; }
      let amount = r.amount;
      if (cur !== r.currency) amount = parseAmount(tokens[i], cur).amount;
      return { amount: round(amount, cur), currency: cur, note: rest.join(" "), income, dayOffset, wallet };
    }
    return null;
  }

  // Words that say nothing about the category ("tiền" = money, "mua" = buy).
  const STOP = new Set(["va", "voi", "cho", "the", "an", "of", "for", "and", "tien", "mua", "tra", "phi"]);
  const words = (s) => fold(s).split(" ").filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !STOP.has(w));

  // What past entries teach: the category last used for each note, and word -> category counts.
  function buildHistory(entries) {
    const exact = new Map(), votes = new Map();
    const sorted = entries.filter((e) => !e.deleted && e.note && e.categoryId && ["expense", "income"].includes(e.kind ?? "expense"))
      .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
    for (const e of sorted) {
      exact.set(fold(e.note), e.categoryId);
      for (const w of new Set(words(e.note))) {
        if (!votes.has(w)) votes.set(w, new Map());
        const m = votes.get(w);
        m.set(e.categoryId, (m.get(e.categoryId) || 0) + 1);
      }
    }
    return { exact, votes };
  }

  // One typo apart (a letter added, missing or changed).
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }

  // Best category for a note, or null. In order:
  // 1. the same note used before, 2. a keyword or category name as whole words (longest wins),
  // 3. words seen in past entries, 4. a near match of a keyword (prefix or one typo).
  function guessCategory(note, categories, history) {
    const n = " " + fold(note) + " ";
    if (n.trim() === "") return null;
    const usable = categories.filter((c) => !c.hidden && !c.deleted);
    const ok = (id) => usable.some((c) => c.id === id);
    if (history) {
      const id = history.exact.get(fold(note));
      if (id && ok(id)) return id;
    }
    let best = null, bestLen = 0;
    for (const c of usable) {
      for (const kw of [c.name, ...(c.keywords || [])]) {
        const k = fold(kw);
        if (k && k.length > bestLen && n.includes(" " + k + " ")) { best = c.id; bestLen = k.length; }
      }
    }
    if (best) return best;
    const ws = words(note);
    if (history) {
      const score = new Map();
      for (const w of ws) {
        const m = history.votes.get(w);
        if (!m) continue;
        const total = [...m.values()].reduce((a, b) => a + b, 0);
        for (const [id, c] of m) if (ok(id)) score.set(id, (score.get(id) || 0) + c / total);
      }
      let top = null, ts = 0;
      for (const [id, s] of score) if (s > ts) { top = id; ts = s; }
      if (top && ts >= 0.6) return top;
    }
    for (const c of usable) {
      for (const kw of [c.name, ...(c.keywords || [])]) {
        const k = fold(kw);
        if (k.includes(" ") || k.length < 4) continue;
        for (const w of ws) {
          // a typo only for longer words: "quan" (clothes) one letter from "tuan" (a name) is a false match
          if (w.length >= 4 && (w.startsWith(k) || (k.length >= 5 && near(w, k)))) return c.id;
        }
      }
    }
    return null;
  }

  // "@cash 45k pho": a token starting with @ names the wallet.
  function walletFor(name, wallets) {
    const f = fold(name);
    if (!f) return null;
    const live = wallets.filter((w) => !w.deleted);
    return (live.find((w) => fold(w.name) === f) || live.find((w) => fold(w.name).startsWith(f)))?.id || null;
  }

  // The keyword to remember when you pick a category by hand: the note, up to 3 words.
  function keywordFor(note) {
    const words = fold(note).split(" ").filter((w) => w && !/^\d/.test(w));
    return words.slice(0, 3).join(" ");
  }

  const api = { parseAmount, parseEntry, guessCategory, buildHistory, walletFor, keywordFor, fold, normalizeSpoken };
  if (typeof module !== "undefined") module.exports = api;
  else root.Parse = api;
})(this);
