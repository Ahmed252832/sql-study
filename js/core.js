/* Oracle-flavoured practice engine, part 1: values, formats, functions.
   Anything the lab does not know is reported as a lab limit, never as "wrong Oracle". */
window.OL = {};
{
class Ora extends Error { constructor(code, msg, pos) { super(`ORA-${String(code).padStart(5, "0")}: ${msg}`); this.code = code; this.pos = pos; } }
class Lab extends Error { constructor(msg, pos) { super(msg); this.lab = true; this.pos = pos; } }
const ora = (c, m, p) => { throw new Ora(c, m, p); };
const lab = (m, p) => { throw new Lab(`The lab can't run ${m}. It may still be valid Oracle SQL.`, p); };

class DT { constructor(ms, ts, tz) { this.ms = ms; this.ts = !!ts; this.tz = tz; } }
class IV { constructor(k, n) { this.k = k; this.n = n; } } // k "YM": months, "DS": milliseconds
const DAY = 864e5, utc = Date.UTC;
const MONTH = "JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split(" "), MON = MONTH.map(m => m.slice(0, 3));
const WD = "SUNDAY MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY".split(" ");
const pad = (n, w) => String(n).padStart(w, "0");
const norm = n => { if (!isFinite(n)) ora(1426, "numeric overflow"); return n === 0 ? 0 : Number(n.toPrecision(15)); };
const expand = n => { const s = String(n); return /e/.test(s) ? (Math.abs(n) < 1 ? n.toFixed(20).replace(/\.?0+$/, "") : BigInt(Math.round(n)).toString()) : s; };
const numStr = n => expand(n).replace(/^(-?)0\./, "$1.");
const lastDay = (y, m) => new Date(utc(y, m + 1, 0)).getUTCDate();
const now = () => { const d = new Date(); return utc(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()); };
const tzName = () => { const o = -new Date().getTimezoneOffset(), a = Math.abs(o); return (o < 0 ? "-" : "+") + pad(Math.floor(a / 60), 2) + ":" + pad(a % 60, 2); };
function shift(n, p) { const [m, e = "0"] = String(n).split("e"); return Number(m + "e" + (Number(e) + p)); }
const roundN = (n, p = 0) => { const r = shift(Math.round(shift(Math.abs(n), p)), -p); return n < 0 ? -r || 0 : r; };
const truncN = (n, p = 0) => { const r = shift(Math.floor(shift(Math.abs(n), p)), -p); return n < 0 ? -r || 0 : r; };

/* dates */
const ONES = "ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN".split(" "), TENS = "0 0 TWENTY THIRTY FORTY FIFTY SIXTY SEVENTY EIGHTY NINETY".split(" ");
const spell = n => n < 20 ? ONES[n] : n < 100 ? TENS[n / 10 | 0] + (n % 10 ? "-" + ONES[n % 10] : "") : n < 1000 ? ONES[n / 100 | 0] + " HUNDRED" + (n % 100 ? " " + spell(n % 100) : "") : spell(n / 1000 | 0) + " THOUSAND" + (n % 1000 ? " " + spell(n % 1000) : "");
const ORD = { ONE: "FIRST", TWO: "SECOND", THREE: "THIRD", FIVE: "FIFTH", EIGHT: "EIGHTH", NINE: "NINTH", TWELVE: "TWELFTH" };
const spellTh = n => { const m = spell(n).match(/^(.*?)([A-Z]+)$/), l = m[2]; return m[1] + (ORD[l] || (l.endsWith("Y") ? l.slice(0, -1) + "IETH" : l + "TH")); };
const casing = (t, s) => t === t.toUpperCase() ? s.toUpperCase() : t[0] === t[0].toUpperCase() && t[1] === t[1].toLowerCase() ? s.toLowerCase().replace(/(^|[ -])[a-z]/g, c => c.toUpperCase()) : s.toLowerCase();
const DF = /^("[^"]*"|FM|FX|YYYY|RRRR|YEAR|YYY|YY|RR|MONTH|MON|MM|MI|DDD|DD|DAY|DY|D|HH24|HH12|HH|SSSSS|SS|FF\d?|AM|PM|A\.M\.|P\.M\.|Q|WW|IW|W|TZH|TZM|TZR|[-\/,.;: ])/i;
function toks(fmt) {
  const out = []; let s = fmt;
  while (s) { const m = DF.exec(s); if (!m) ora(1821, "date format not recognized"); const t = m[0]; let suf = ""; s = s.slice(t.length); if (/^(DDD?|D|MM|YYYY|HH(24|12)?|MI|SS|Q|WW|W)$/i.test(t)) { const q = /^(SPTH|THSP|SP|TH)/i.exec(s); if (q) { suf = q[0]; s = s.slice(suf.length); } } out.push([t, suf]); }
  return out;
}
function fmtDate(v, fmt) {
  const d = new Date(v.ms), y = d.getUTCFullYear(), mo = d.getUTCMonth(), dd = d.getUTCDate(), h = d.getUTCHours(), mi = d.getUTCMinutes(), s = d.getUTCSeconds(), doy = Math.floor((utc(y, mo, dd) - utc(y, 0, 1)) / DAY);
  let fm = false, out = "";
  for (const [t, suf] of toks(fmt)) {
    const T = t.toUpperCase(); let n = null, w = 0, str = null;
    if (T[0] === '"') { out += t.slice(1, -1); continue; }
    switch (T) {
      case "FM": fm = !fm; continue; case "FX": continue;
      case "YYYY": case "RRRR": n = y; w = 4; break; case "YYY": n = y % 1000; w = 3; break; case "YY": case "RR": n = y % 100; w = 2; break;
      case "YEAR": str = casing(t, y % 1000 < 10 ? spell(y) : spell(y / 100 | 0) + (y % 100 ? " " + (y % 100 < 10 ? "OH-" : "") + spell(y % 100) : " HUNDRED")); break;
      case "MM": n = mo + 1; w = 2; break; case "MON": str = casing(t, MON[mo]); break; case "MONTH": str = casing(t, MONTH[mo]); if (!fm) str = str.padEnd(9); break;
      case "DD": n = dd; w = 2; break; case "DDD": n = doy + 1; w = 3; break; case "D": n = d.getUTCDay() + 1; w = 1; break;
      case "DAY": str = casing(t, WD[d.getUTCDay()]); if (!fm) str = str.padEnd(9); break; case "DY": str = casing(t, WD[d.getUTCDay()].slice(0, 3)); break;
      case "HH24": n = h; w = 2; break; case "HH": case "HH12": n = h % 12 || 12; w = 2; break; case "MI": n = mi; w = 2; break; case "SS": n = s; w = 2; break; case "SSSSS": n = h * 3600 + mi * 60 + s; w = 5; break;
      case "AM": case "PM": str = casing(t, h < 12 ? "AM" : "PM"); break; case "A.M.": case "P.M.": str = h < 12 ? "A.M." : "P.M."; if (/[a-z]/.test(t)) str = str.toLowerCase(); break;
      case "Q": n = (mo / 3 | 0) + 1; w = 1; break; case "WW": n = Math.floor(doy / 7) + 1; w = 2; break; case "W": n = ((dd - 1) / 7 | 0) + 1; w = 1; break;
      case "IW": { const t0 = new Date(utc(y, mo, dd)); t0.setUTCDate(t0.getUTCDate() + 4 - (t0.getUTCDay() || 7)); n = Math.ceil(((t0 - utc(t0.getUTCFullYear(), 0, 1)) / DAY + 1) / 7); w = 2; break; }
      case "TZR": str = v.tz || tzName(); break; case "TZH": str = (v.tz || tzName()).slice(0, 3); break; case "TZM": str = (v.tz || tzName()).slice(4); break;
      default: if (/^FF/.test(T)) { str = pad(d.getUTCMilliseconds(), 3).padEnd(9, "0").slice(0, Number(T[2] || 6)); break; } out += t; continue;
    }
    if (str === null) { const S = suf.toUpperCase(); if (S === "SP") str = casing(t, spell(n)); else if (S === "SPTH" || S === "THSP") str = casing(t, spellTh(n)); else { str = fm ? String(n) : pad(n, w); if (S === "TH") str += casing(t, n % 100 > 10 && n % 100 < 14 ? "TH" : ["TH", "ST", "ND", "RD"][n % 10] || "TH"); } }
    out += str;
  }
  return out;
}
const monthNo = w => { const W = w.toUpperCase(); let k = MONTH.indexOf(W); if (k < 0) k = MON.indexOf(W); if (k < 0) ora(1843, "An invalid month was specified."); return k + 1; };
function parseDate(str, fmt, ts) {
  const c = new Date(now()); let y = c.getUTCFullYear(), mo = null, dd = null, h = 0, mi = 0, s = 0, ms = 0, pm = null, tz, i = 0; const S = String(str).trim();
  const num = w => { const m = new RegExp("^\\d{1," + w + "}").exec(S.slice(i)); if (!m) ora(1858, "a non-numeric character was found where a numeric was expected"); i += m[0].length; return m[0]; };
  const word = () => { const q = /^[A-Za-z]+/.exec(S.slice(i)); if (q) i += q[0].length; return q && q[0]; };
  for (const [t] of toks(fmt)) {
    const T = t.toUpperCase(); if (T === "FM" || T === "FX") continue;
    if (/^[-\/,.;: ]$/.test(T)) { if (T === " ") while (S[i] === " ") i++; else if (/[-\/,.;: ]/.test(S[i] || "")) i++; continue; }
    if (i >= S.length) { if (/^(HH|MI|SS|FF|AM|PM|A\.|P\.|TZ)/.test(T)) break; ora(1840, "input value not long enough for date format"); }
    if (T[0] === '"') { i += T.length - 2; continue; }
    if (T === "YYYY") y = +num(4);
    else if (T === "RRRR" || T === "RR" || T === "YY") { const q = num(4); y = +q; if (q.length <= 2) y = T === "YY" ? Math.floor(c.getUTCFullYear() / 100) * 100 + y : (y < 50 ? 2000 : 1900) + y; }
    else if (T === "MM") { if (/[A-Za-z]/.test(S[i])) mo = monthNo(word()); else { mo = +num(2); if (mo < 1 || mo > 12) ora(1843, "An invalid month was specified."); } }
    else if (T === "MON" || T === "MONTH") mo = monthNo(word() || "?");
    else if (T === "DD") dd = +num(2);
    else if (T === "HH24") { h = +num(2); if (h > 23) ora(1850, "hour must be between 0 and 23"); }
    else if (T === "HH" || T === "HH12") { h = +num(2); if (h < 1 || h > 12) ora(1849, "hour must be between 1 and 12"); pm = pm || "AM"; }
    else if (T === "MI") { mi = +num(2); if (mi > 59) ora(1851, "minutes must be between 0 and 59"); }
    else if (T === "SS") { s = +num(2); if (s > 59) ora(1852, "seconds must be between 0 and 59"); }
    else if (/^FF/.test(T)) ms = Math.round(Number("." + num(9)) * 1000);
    else if (/^[AP]/.test(T)) { const q = /^[AP]\.?M\.?/i.exec(S.slice(i)); if (!q) ora(1855, "AM/A.M. or PM/P.M. required"); pm = q[0][0].toUpperCase() + "M"; i += q[0].length; }
    else if (T === "TZR" || T === "TZH") { tz = S.slice(i); i = S.length; break; }
    else if (T === "DAY" || T === "DY") word();
    else lab(`the date format element ${T} in a string-to-date conversion`);
  }
  if (i < S.length) ora(1830, "date format picture ends before converting entire input string");
  if (pm === "PM") h = h % 12 + 12; else if (pm === "AM") h %= 12;
  if (mo === null) mo = c.getUTCMonth() + 1; if (dd === null) dd = 1;
  if (dd < 1 || dd > 31) ora(1847, "day of month must be between 1 and last day of month");
  if (dd > lastDay(y, mo - 1)) ora(1839, "date not valid for month specified");
  return new DT(utc(y, mo - 1, dd, h, mi, s, ms), ts, tz);
}

/* numbers */
function fmtNum(n, fmt) {
  let f = fmt.toUpperCase(), fm = false; if (f.startsWith("FM")) { fm = true; f = f.slice(2); }
  if (f === "RN") { if (n < 1 || n > 3999 || n % 1) return "#".repeat(15); let x = n, o = ""; for (const [v, t] of [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]) while (x >= v) { o += t; x -= v; } return fm ? o : o.padStart(15); }
  if (!/^(S|MI|PR|L|\$|[09,.GD])*$/.test(f)) { if (/EEEE|TM|X|RN|V|C|U|B/.test(f)) lab(`the number format ${fmt}`); ora(1481, "invalid number format model"); }
  const pr = f.endsWith("PR"), miE = f.endsWith("MI"), sB = f[0] === "S", sE = !sB && f.endsWith("S"); f = f.replace(/PR$|MI$/, "").replace(/S/g, "");
  const cur = /[$L]/.test(f); f = f.replace(/[$L]/g, "").replace(/G/g, ",").replace(/D/g, ".");
  const parts = f.split("."); if (parts.length > 2) ora(1481, "invalid number format model");
  const I = parts[0], F = parts[1] || "", dec = parts.length > 1, a = roundN(Math.abs(n), F.length), neg = n < 0 && a !== 0;
  let [ip, fp = ""] = expand(a).split("."); fp = fp.padEnd(F.length, "0"); if (ip === "0") ip = "";
  const slots = I.replace(/,/g, "").length, body = I.length + (dec ? F.length + 1 : 0) + (cur ? 1 : 0);
  if (ip.length > slots) return "#".repeat(body + 1);
  const dg = ip.padStart(slots, " "), z = I.indexOf("0"); let s = "", on = false, p = 0;
  for (let q = 0; q < I.length; q++) { if (I[q] === ",") { if (on) s += ","; continue; } let c = dg[p++]; if (c === " " && z >= 0 && q >= z) c = "0"; if (c !== " ") { on = true; s += c; } }
  if (!on && !dec) s = "0";
  if (dec) { let t = fp; if (fm) { const keep = F.lastIndexOf("0") + 1; while (t.length > keep && t.endsWith("0")) t = t.slice(0, -1); } s += "." + t; }
  if (cur) s = "$" + s;
  if (pr) return (neg ? "<" + s + ">" : fm ? s : " " + s + " ").padStart(fm ? 0 : body + 2);
  if (miE) return (s + (neg ? "-" : fm ? "" : " ")).padStart(fm ? 0 : body + 1);
  if (sE) return (s + (neg ? "-" : "+")).padStart(fm ? 0 : body + 1);
  return ((neg ? "-" : sB ? "+" : fm ? "" : " ") + s).padStart(fm ? 0 : body + 1);
}

/* conversion and comparison */
const DFMT = "DD-MON-RR", TFMT = "DD-MON-RR HH.MI.SS.FF6 AM";
const TN = { N: "NUMBER", C: "CHAR", D: "DATE", T: "TIMESTAMP", B: "BOOLEAN", Y: "INTERVAL YEAR TO MONTH", S: "INTERVAL DAY TO SECOND" };
const tyOf = v => v === null ? null : typeof v === "number" ? "N" : typeof v === "string" ? "C" : typeof v === "boolean" ? "B" : v instanceof DT ? (v.ts ? "T" : "D") : v.k === "YM" ? "Y" : "S";
const badType = (t, want, p) => ora(932, `expression is of data type ${TN[t]}, which is incompatible with expected data type ${want}`, p);
function toStr(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v; if (typeof v === "number") return numStr(v); if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (v instanceof DT) return fmtDate(v, v.ts ? TFMT : DFMT) + (v.tz ? " " + v.tz : "");
  const s = v.n < 0 ? "-" : "+", a = Math.abs(v.n); if (v.k === "YM") return s + pad(a / 12 | 0, 2) + "-" + pad(a % 12, 2);
  return s + pad(Math.floor(a / DAY), 2) + " " + pad(Math.floor(a / 36e5) % 24, 2) + ":" + pad(Math.floor(a / 6e4) % 60, 2) + ":" + pad(Math.floor(a / 1e3) % 60, 2) + "." + pad(Math.round(a % 1e3), 3) + "000";
}
const NN = "unable to convert string value containing non-numeric characters to a number";
function toNum(v) { if (v === null || typeof v === "number") return v; if (typeof v === "string") { const s = v.trim(); if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return Number(s); ora(1722, NN); } badType(tyOf(v), "NUMBER"); }
function toDate(v) { if (v === null || v instanceof DT) return v; if (typeof v === "string") return parseDate(v, DFMT); badType(tyOf(v), "DATE"); }
const conv = (v, ty) => v === null || !ty ? v : ty === "N" ? toNum(v) : ty === "C" ? toStr(v) : ty === "D" ? toDate(v) : ty === "T" ? new DT(toDate(v).ms, 1, v.tz) : v;
function cmp(a, b) {
  const s = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  if (typeof a === "string" && typeof b === "string") return s(a, b);
  if (typeof a === "number" || typeof b === "number") return s(toNum(a), toNum(b));
  if (a instanceof DT || b instanceof DT) return s(toDate(a).ms, toDate(b).ms);
  if (a instanceof IV && b instanceof IV) return a.n - b.n; if (typeof a === "boolean" && typeof b === "boolean") return a - b;
  badType(tyOf(b), TN[tyOf(a)]);
}
const vkey = v => v === null ? "~" : v instanceof DT ? "d" + v.ms : v instanceof IV ? "i" + v.k + v.n : typeof v + ":" + v;
const rkey = r => r.map(vkey).join("\u0001");

/* functions: [min args, max args, result type, body, handles NULL itself] */
const S = toStr, N = toNum, first = a => a.find(Boolean), numOrDate = t => t[0] === "D" || t[0] === "T" ? "D" : "N";
const addMonths = (d, n) => { const x = new Date(d.ms), y = x.getUTCFullYear(), m = x.getUTCMonth(), dd = x.getUTCDate(), t = d.ms - utc(y, m, dd), M = m + n, ny = y + Math.floor(M / 12), nm = ((M % 12) + 12) % 12; return { base: utc(ny, nm, 1) + t, dd, last: lastDay(ny, nm), eom: dd === lastDay(y, m) }; };
function dTrunc(d, f, rnd) {
  const x = new Date(d.ms), y = x.getUTCFullYear(), m = x.getUTCMonth(), dd = x.getUTCDate(), F = (f || "DD").toUpperCase(), d0 = utc(y, m, dd), wk = s => s + (rnd && d.ms - s >= 3.5 * DAY ? 7 * DAY : 0); let r;
  if (/^(YYYY|YEAR|YY|Y|RR|RRRR)$/.test(F)) r = utc(rnd && m >= 6 ? y + 1 : y, 0, 1); else if (/^(MM|MONTH|MON)$/.test(F)) r = utc(y, m + (rnd && dd >= 16 ? 1 : 0), 1);
  else if (F === "Q") r = utc(y, m - m % 3 + (rnd && (m % 3 === 2 || (m % 3 === 1 && dd >= 16)) ? 3 : 0), 1); else if (/^(DD|DDD|J)$/.test(F)) r = d0 + (rnd && d.ms - d0 >= DAY / 2 ? DAY : 0);
  else if (/^(D|DY|DAY)$/.test(F)) r = wk(d0 - x.getUTCDay() * DAY); else if (F === "IW") r = wk(d0 - ((x.getUTCDay() + 6) % 7) * DAY);
  else if (/^HH/.test(F)) r = Math[rnd ? "round" : "floor"](d.ms / 36e5) * 36e5; else if (F === "MI") r = Math[rnd ? "round" : "floor"](d.ms / 6e4) * 6e4; else ora(1898, "too many precision specifiers");
  return new DT(r);
}
function instr(s, t, st = 1, oc = 1) {
  s = S(s); t = S(t); st = N(st); oc = N(oc); if (oc < 1) ora(1428, `argument '${oc}' is out of range`); if (!st) return 0; let p;
  if (st > 0) { p = st - 2; while (oc--) { p = s.indexOf(t, p + 1); if (p < 0) return 0; } return p + 1; }
  p = s.length + st + 1; while (oc--) { if (p < 1) return 0; p = s.lastIndexOf(t, p - 1); if (p < 0) return 0; } return p + 1;
}
const padf = left => (s, n, c = " ") => { s = S(s); n = N(n); if (n <= 0) return null; return s.length >= n ? s.slice(0, n) : left ? s.padStart(n, S(c)) : s.padEnd(n, S(c)); };
const trimf = (s, set, l, r) => { let a = 0, b = s.length; if (l) while (a < b && set.includes(s[a])) a++; if (r) while (b > a && set.includes(s[b - 1])) b--; return s.slice(a, b) || null; };
const CC = { digit: "0-9", alpha: "A-Za-z", space: "\\s", upper: "A-Z", lower: "a-z", alnum: "A-Za-z0-9", punct: "!-\\/:-@\\[-`{-~" };
const jv = v => v === null ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(S(v));
const json = (s, p) => { let o; try { o = JSON.parse(S(s)); } catch (e) { return undefined; } const t = S(p); if (t[0] !== "$") ora(40442, "JSON path expression syntax error"); for (const m of t.slice(1).matchAll(/\.(?:"([^"]+)"|(\w+))|\[(\d+)\]/g)) { if (o === null || typeof o !== "object") return undefined; o = m[3] !== undefined ? o[+m[3]] : o[m[1] ?? m[2]]; } return o; };
/* match number oc of a pattern, from position at */
const nth = (s, p, at, oc, f) => { s = S(s); at = N(at) - 1; oc = N(oc); const re = rx(p, /i/.test(f || "") ? "gi" : "g"); re.lastIndex = at; let m, k = 0; while (m = re.exec(s)) { if (++k === oc) { m.at = m.index; return m; } if (!m[0]) re.lastIndex++; } return null; };
const rx = (p, fl) => { try { return new RegExp(S(p).replace(/\[:(\w+):\]/g, (_, c) => CC[c]), fl); } catch (e) { ora(12726, "unmatched bracket in regular expression"); } };
const sysd = () => new DT(Math.floor(now() / 1e3) * 1e3);
const UN = { DAY, HOUR: 36e5, MINUTE: 6e4, SECOND: 1e3 };
const FN = {
  UPPER: [1, 1, "C", s => S(s).toUpperCase()], LOWER: [1, 1, "C", s => S(s).toLowerCase()], INITCAP: [1, 1, "C", s => S(s).toLowerCase().replace(/(^|[^a-z0-9])([a-z])/g, (_, a, b) => a + b.toUpperCase())],
  CONCAT: [2, 99, "C", (...a) => a.map(x => S(x) ?? "").join("") || null, 1], LENGTH: [1, 1, "N", s => S(s).length],
  SUBSTR: [2, 3, "C", (s, p, l) => { s = S(s); p = Math.trunc(N(p)); if (p < 0) { p += s.length; if (p < 0) return null; } else if (p) p--; return (l === undefined ? s.slice(p) : N(l) < 1 ? "" : s.slice(p, p + Math.trunc(N(l)))) || null; }],
  INSTR: [2, 4, "N", instr], LPAD: [2, 3, "C", padf(1)], RPAD: [2, 3, "C", padf(0)], LTRIM: [1, 2, "C", (s, c = " ") => trimf(S(s), S(c), 1, 0)], RTRIM: [1, 2, "C", (s, c = " ") => trimf(S(s), S(c), 0, 1)],
  REPLACE: [2, 3, "C", (s, a, b) => s === null ? null : a === null ? S(s) : S(s).split(S(a)).join(S(b) ?? "") || null, 1],
  TRANSLATE: [3, 3, "C", (s, a, b) => { a = S(a); b = S(b); return [...S(s)].map(c => { const i = a.indexOf(c); return i < 0 ? c : b[i] || ""; }).join("") || null; }],
  REVERSE: [1, 1, "C", s => [...S(s)].reverse().join("")], ASCII: [1, 1, "N", s => S(s).charCodeAt(0)], CHR: [1, 1, "C", n => String.fromCharCode(N(n))],
  REGEXP_LIKE: [2, 3, "B", (s, p, f) => rx(p, /i/.test(f || "") ? "i" : "").test(S(s))], REGEXP_SUBSTR: [2, 6, "C", (s, p, at = 1, oc = 1, f = "", g = 0) => { const m = nth(s, p, at, oc, f); return m ? m[N(g)] ?? null : null; }], REGEXP_REPLACE: [2, 6, "C", (s, p, r, at = 1, oc = 0, f = "") => { s = S(s); at = N(at) - 1; oc = N(oc); let k = 0; const w = (S(r) || "").replace(/\$/g, "$$$$").replace(/\\(\d)/g, "$$$1"); return s.slice(0, at) + s.slice(at).replace(rx(p, /i/.test(f) ? "gi" : "g"), m => ++k === oc || !oc ? m.replace(rx(p, /i/.test(f) ? "i" : ""), w) : m) || null; }], REGEXP_COUNT: [2, 4, "N", (s, p, at = 1, f = "") => (S(s).slice(N(at) - 1).match(rx(p, /i/.test(f) ? "gi" : "g")) || []).length],
  ROUND: [1, 2, numOrDate, (v, p) => v instanceof DT ? dTrunc(v, p, 1) : roundN(N(v), Math.trunc(N(p ?? 0)))], TRUNC: [1, 2, numOrDate, (v, p) => v instanceof DT ? dTrunc(v, p) : truncN(N(v), Math.trunc(N(p ?? 0)))],
  MOD: [2, 2, "N", (a, b) => { a = N(a); b = N(b); return b ? norm(a % b) : a; }], CEIL: [1, 1, "N", n => Math.ceil(N(n)) || 0], FLOOR: [1, 1, "N", n => Math.floor(N(n))], ABS: [1, 1, "N", n => Math.abs(N(n))], SIGN: [1, 1, "N", n => Math.sign(N(n))], POWER: [2, 2, "N", (a, b) => norm(N(a) ** N(b))], SQRT: [1, 1, "N", n => N(n) < 0 ? ora(1428, "argument is out of range") : norm(Math.sqrt(N(n)))],
  SYSDATE: [0, 0, "D", sysd], CURRENT_DATE: [0, 0, "D", sysd], SYSTIMESTAMP: [0, 0, "T", () => new DT(now(), 1, tzName())], CURRENT_TIMESTAMP: [0, 1, "T", () => new DT(now(), 1, tzName())], LOCALTIMESTAMP: [0, 1, "T", () => new DT(now(), 1)], USER: [0, 0, "C", () => "HR"], UID: [0, 0, "N", () => 107], SESSIONTIMEZONE: [0, 0, "C", tzName], DBTIMEZONE: [0, 0, "C", () => "+00:00"],
  ADD_MONTHS: [2, 2, "D", (d, n) => { const r = addMonths(toDate(d), Math.trunc(N(n))); return new DT(r.base + ((r.eom ? r.last : Math.min(r.dd, r.last)) - 1) * DAY); }],
  MONTHS_BETWEEN: [2, 2, "N", (a, b) => { a = new Date(toDate(a).ms); b = new Date(toDate(b).ms); const L = x => lastDay(x.getUTCFullYear(), x.getUTCMonth()), m = (a.getUTCFullYear() - b.getUTCFullYear()) * 12 + a.getUTCMonth() - b.getUTCMonth(), da = a.getUTCDate(), db = b.getUTCDate(), t = x => x.getTime() % DAY / DAY; return da === db || (da === L(a) && db === L(b)) ? m : norm(m + (da - db + t(a) - t(b)) / 31); }],
  NEXT_DAY: [2, 2, "D", (d, w) => { d = toDate(d); const W = S(w).trim().toUpperCase(), k = typeof w === "number" ? w - 1 : WD.findIndex(x => W.startsWith(x.slice(0, 3))); if (!(k >= 0 && k < 7)) ora(1846, "not a valid day of the week"); return new DT(d.ms + ((k - new Date(d.ms).getUTCDay() + 6) % 7 + 1) * DAY); }],
  LAST_DAY: [1, 1, "D", d => { d = toDate(d); const x = new Date(d.ms); return new DT(d.ms + (lastDay(x.getUTCFullYear(), x.getUTCMonth()) - x.getUTCDate()) * DAY); }],
  TO_CHAR: [1, 2, "C", (v, f) => f === undefined || v instanceof IV ? S(v) : v instanceof DT ? fmtDate(v, S(f)) : fmtNum(N(v), S(f))],
  TO_DATE: [1, 2, "D", (v, f) => v instanceof DT && f === undefined ? v : parseDate(S(v), f === undefined ? DFMT : S(f))], TO_TIMESTAMP: [1, 2, "T", (v, f) => parseDate(S(v), f === undefined ? TFMT : S(f), true)], TO_TIMESTAMP_TZ: [1, 2, "T", (v, f) => parseDate(S(v), f === undefined ? TFMT + " TZR" : S(f), true)],
  TO_NUMBER: [1, 2, "N", (v, f) => { if (f === undefined || typeof v === "number") return N(v); const s = S(v).trim(), F = S(f).toUpperCase(); if ((s.includes("$") && !/[$L]/.test(F)) || (s.includes(",") && !/[,G]/.test(F))) ora(1722, NN); const n = s.replace(/[$,]/g, ""), a = n.replace(/^[-+]/, "").split("."), b = F.replace(/[^09.D]/g, "").split(/[.D]/); if (a[0].replace(/^0+/, "").length > b[0].length || (a[1] || "").length > (b[1] || "").length) ora(1722, NN); return N(n); }],
  TO_YMINTERVAL: [1, 1, "Y", s => { const m = /^([-+]?)(\d+)-(\d+)$/.exec(S(s).trim()) || ora(1867, "the interval is invalid"); return new IV("YM", (m[1] === "-" ? -1 : 1) * (m[2] * 12 + +m[3])); }], TO_DSINTERVAL: [1, 1, "S", s => { const m = /^([-+]?)(\d+) (\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(S(s).trim()) || ora(1867, "the interval is invalid"); return new IV("DS", (m[1] === "-" ? -1 : 1) * (m[2] * DAY + m[3] * 36e5 + m[4] * 6e4 + m[5] * 1e3)); }],
  NUMTODSINTERVAL: [2, 2, "S", (n, u) => new IV("DS", N(n) * (UN[S(u).toUpperCase()] || ora(1760, "illegal argument for function")))], NUMTOYMINTERVAL: [2, 2, "Y", (n, u) => new IV("YM", N(n) * ({ YEAR: 12, MONTH: 1 }[S(u).toUpperCase()] || ora(1760, "illegal argument for function")))],
  LN: [1, 1, "N", n => N(n) <= 0 ? ora(1428, "argument is out of range") : norm(Math.log(N(n)))], LOG: [2, 2, "N", (b, n) => norm(Math.log(N(n)) / Math.log(N(b)))], EXP: [1, 1, "N", n => norm(Math.exp(N(n)))], SIN: [1, 1, "N", n => norm(Math.sin(N(n)))], COS: [1, 1, "N", n => norm(Math.cos(N(n)))], TAN: [1, 1, "N", n => norm(Math.tan(N(n)))],
  REMAINDER: [2, 2, "N", (a, b) => { a = N(a); b = N(b); const q = a / b, f = Math.floor(q), d = q - f; return norm(a - b * (d > .5 || (d === .5 && f % 2) ? f + 1 : f)); }], BITAND: [2, 2, "N", (a, b) => N(a) & N(b)], WIDTH_BUCKET: [4, 4, "N", (x, a, b, n) => { x = N(x); a = N(a); b = N(b); n = N(n); return x < a ? 0 : x >= b ? n + 1 : Math.floor((x - a) / (b - a) * n) + 1; }],
  REGEXP_INSTR: [2, 6, "N", (s, p, at = 1, oc = 1, end = 0, f = "") => { const m = nth(s, p, at, oc, f); return m ? m.at + 1 + (N(end) ? m[0].length : 0) : 0; }], NANVL: [2, 2, "N", a => N(a)], USERENV: [1, 1, "C", a => ({ LANG: "US", LANGUAGE: "AMERICAN_AMERICA.AL32UTF8", SESSIONID: "1" })[S(a).toUpperCase()] || null],
  JSON_VALUE: [2, 2, "C", (s, p) => { const v = json(s, p); return v === undefined || v === null || typeof v === "object" ? null : String(v); }], JSON_QUERY: [2, 2, "C", (s, p) => { const v = json(s, p); return v && typeof v === "object" ? JSON.stringify(v) : null; }], JSON_EXISTS: [2, 2, "B", (s, p) => json(s, p) !== undefined],
  JSON_OBJECT: [0, 99, "C", (...a) => "{" + a.map((v, i) => i % 2 ? jv(v) : (i ? "," : "") + JSON.stringify(S(v)) + ":").join("") + "}", 1], JSON_ARRAY: [0, 99, "C", (...a) => "[" + a.filter(v => v !== null).map(jv).join(",") + "]", 1], TO_CLOB: [1, 1, "C", S], TO_BOOLEAN: [1, 1, "B", v => typeof v === "boolean" ? v : /^(true|yes|on|1|t|y)$/i.test(S(v)) ? true : /^(false|no|off|0|f|n)$/i.test(S(v)) ? false : ora(61800, "invalid boolean literal")], SYS_CONTEXT: [2, 2, "C", (a, b) => ({ CURRENT_USER: "HR", SESSION_USER: "HR", CURRENT_SCHEMA: "HR" })[S(b).toUpperCase()] || null],
  SOUNDEX: [1, 1, "C", s => { const c = { B: 1, F: 1, P: 1, V: 1, C: 2, G: 2, J: 2, K: 2, Q: 2, S: 2, X: 2, Z: 2, D: 3, T: 3, L: 4, M: 5, N: 5, R: 6 }, w = S(s).toUpperCase().replace(/[^A-Z]/g, ""); if (!w) return null; let o = w[0], p = c[w[0]]; for (const x of w.slice(1)) { const k = c[x]; if (k && k !== p) o += k; if (x !== "H" && x !== "W") p = k; } return o.slice(0, 4).padEnd(4, "0"); }],
  FROM_TZ: [2, 2, "T", (t, z) => new DT(t.ms, 1, S(z))],
  NVL: [2, 2, first, (a, b) => a !== null ? a : b, 1], NVL2: [3, 3, t => t[1] || t[2], (a, b, c) => a !== null ? b : c, 1], NULLIF: [2, 2, t => t[0], (a, b) => a !== null && b !== null && cmp(a, b) === 0 ? null : a, 1], COALESCE: [2, 255, first, (...a) => a.find(x => x !== null) ?? null, 1],
  DECODE: [3, 255, t => first(t.slice(1).filter((_, i, a) => i % 2 === 1 || (i === a.length - 1))), (v, ...a) => { let i = 0; for (; i + 1 < a.length; i += 2) if (v === null ? a[i] === null : a[i] !== null && cmp(v, a[i]) === 0) return a[i + 1]; return i < a.length ? a[i] : null; }, 1],
  GREATEST: [1, 255, first, (...a) => a.reduce((x, y) => { y = conv(y, tyOf(x)); return cmp(x, y) >= 0 ? x : y; })], LEAST: [1, 255, first, (...a) => a.reduce((x, y) => { y = conv(y, tyOf(x)); return cmp(x, y) <= 0 ? x : y; })],
};
const FOREIGN = { IFNULL: "Use NVL(a, b).", ISNULL: "Use NVL(a, b), or IS NULL in a condition.", GETDATE: "Use SYSDATE.", NOW: "Use SYSDATE or SYSTIMESTAMP.", LEN: "Use LENGTH(s).", CHARINDEX: "Use INSTR(s, sub).", SUBSTRING: "Use SUBSTR(s, start, length).", DATEADD: "Add a number of days, or use ADD_MONTHS.", DATEDIFF: "Subtract the dates, or use MONTHS_BETWEEN.", CONVERT: "Use TO_CHAR, TO_DATE or TO_NUMBER.", LEFT: "Use SUBSTR(s, 1, n).", RIGHT: "Use SUBSTR(s, -n).", IF: "Use CASE or DECODE.", IIF: "Use CASE or DECODE.", DATE_FORMAT: "Use TO_CHAR(date, format).", GROUP_CONCAT: "Use LISTAGG.", STRING_AGG: "Use LISTAGG.", CONCAT_WS: "Join with ||.", YEAR: "Use EXTRACT(YEAR FROM d).", MONTH: "Use EXTRACT(MONTH FROM d).", DAY: "Use EXTRACT(DAY FROM d).", CEILING: "Use CEIL(n).", CURDATE: "Use TRUNC(SYSDATE)." };
Object.assign(OL, { Ora, Lab, ora, lab, DT, IV, DAY, UN, norm, roundN, lastDay, tzName, parseDate, TN, tyOf, badType, toStr, toNum, toDate, conv, cmp, vkey, rkey, addMonths, trimf, FN, FOREIGN });
}
