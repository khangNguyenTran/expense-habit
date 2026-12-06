// Quick-entry parsing, shared by the phone and the Node tests.
// Amounts: k / tr / m always mean VND: 45k, 1tr, 1tr2 (1,200,000), 1.5tr, 2m.
// Without a suffix the currency decides the separators:
//   VND: . and , separate thousands (45.000 = 45000); SGD: . is the decimal point (4.50).
// Currency markers: 5sgd, s$5, $5, 5$, "5 sgd" mean SGD; 45000đ, 45000₫, "45000 vnd" mean VND.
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
    let m = t.match(/^(?:s\$|\$)([\d.,]+)$/) || t.match(/^([\d.,]+)(?:sgd|s\$|\$)$/);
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

  // "45k pho", "+25tr salary", "pho 45k hôm qua", "5 sgd kopi"
  // Returns { amount, currency, note, income, dayOffset } or null when there is no amount.
  function parseEntry(text, currency) {
    let t = String(text).trim();
    const income = t.startsWith("+");
    if (income) t = t.slice(1).trim();
    let tokens = t.split(/\s+/).filter(Boolean);
    let dayOffset = 0;
    const kept = [];
    for (let i = 0; i < tokens.length; i++) {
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
      else if (["vnd", "d", "₫"].includes(next)) { rest.splice(i, 1); cur = "VND"; }
      let amount = r.amount;
      if (cur !== r.currency) amount = parseAmount(tokens[i], cur).amount;
      return { amount: round(amount, cur), currency: cur, note: rest.join(" "), income, dayOffset };
    }
    return null;
  }

  // Best category for a note: the longest keyword (or category name) found as whole words.
  function guessCategory(note, categories) {
    const n = " " + fold(note) + " ";
    if (n.trim() === "") return null;
    let best = null, bestLen = 0;
    for (const c of categories) {
      if (c.hidden || c.deleted) continue;
      for (const kw of [c.name, ...(c.keywords || [])]) {
        const k = fold(kw);
        if (k && k.length > bestLen && n.includes(" " + k + " ")) { best = c.id; bestLen = k.length; }
      }
    }
    return best;
  }

  // The keyword to remember when you pick a category by hand: the note, up to 3 words.
  function keywordFor(note) {
    const words = fold(note).split(" ").filter((w) => w && !/^\d/.test(w));
    return words.slice(0, 3).join(" ");
  }

  const api = { parseAmount, parseEntry, guessCategory, keywordFor, fold };
  if (typeof module !== "undefined") module.exports = api;
  else root.Parse = api;
})(this);
