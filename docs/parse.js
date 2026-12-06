// Amount parsing, shared by the phone and the Node tests.
// k / tr / m always mean VND: 45k, 1tr, 1tr2 (1,200,000), 1.5tr, 2m.
// Without a suffix the currency decides the separators:
//   VND: . and , separate thousands (45.000 = 45000); SGD: . is the decimal point (4.50).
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

  const api = { parseAmount };
  if (typeof module !== "undefined") module.exports = api;
  else root.Parse = api;
})(this);
