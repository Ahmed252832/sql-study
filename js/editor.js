/* SQL formatter, and an editor with coloring and suggestions */
{
const { esc, color, KW, AGG, FN } = OL;
const TOK = /(--[^\n]*)|(\/\*[^]*?\*\/)|(n?q'(?:\[[^]*?\]|\([^]*?\)|\{[^]*?\}|<[^]*?>|([^\s\w])[^]*?\4)'|'(?:[^']|'')*'|"[^"]*")|(\d+(?:\.\d+)?|\.\d+)|(&&?\w+\.?|[A-Za-z][\w$#]*)|(\|\||<=|>=|<>|!=|\^=|\(\+\)|[^\s])/gi;
function format(src) {
  return OL.split(src).map(({ sql }) => one(sql)).join(";\n\n") + (/;\s*$/.test(src) ? ";" : "");
}
function one(sql) {
  const t = []; let m, end = 0; TOK.lastIndex = 0; while (m = TOK.exec(sql)) { t.push({ v: m[0], c: m[1] || m[2] ? "c" : m[3] ? "s" : m[5] ? "n" : m[6] ? "w" : "o", gap: m.index > end }); end = m.index + m[0].length; }
  t.forEach(x => { if (x.c === "w" && (KW.has(x.v.toUpperCase()) || OL.isFn(x.v.toUpperCase()))) x.v = x.v.toUpperCase(); x.u = x.v.toUpperCase(); });
  const word = (i, w) => t[i] && t[i].c === "w" && t[i].u === w, head = t.find(x => x.c === "w")?.u, st = []; let out = "", cas = 0, btw = 0, set = null;
  const top = () => st[st.length - 1] || { k: "q", in: 0 }, col = () => out.length - out.lastIndexOf("\n") - 1, nl = n => { out = out.replace(/[ ]+$/, "") + "\n" + " ".repeat(n); };
  t.forEach((x, i) => {
    const p = t[i - 1], T = top(), u = x.c === "w" ? x.u : x.c === "o" ? x.v : ""; let sp = !!p;
    if (!p || out.endsWith("\n") || /\n *$/.test(out)) sp = false;
    if (p && (u === "," || u === ")" || u === "." || p.v === "(" || p.v === ".")) sp = false; if (u === "(") sp = p && (p.c === "w" ? x.gap || KW.has(p.u) && !OL.isFn(p.u) && !/^(CHAR|VARCHAR2?|NUMBER|DECIMAL|RAW)$/.test(p.u) : p.v !== "("); if (u === "(+)") sp = false;
    if (p && p.neg) sp = false; if (u === "-" && (!p || (p.c === "o" && p.v !== ")") || (p.c === "w" && KW.has(p.u)))) x.neg = 1;
    if (x.c === "w" && T.k === "q" && !cas) {
      let b = 0; const J = ["LEFT", "RIGHT", "FULL", "INNER", "CROSS", "NATURAL"];
      if (["WHERE", "HAVING", "CONNECT", "PIVOT", "UNPIVOT", "UNION", "INTERSECT", "MINUS", "EXCEPT", "OFFSET", "FETCH"].includes(u)) b = 1;
      if (u === "FROM" && !["DELETE", "REVOKE"].includes(p?.u) && head !== "REVOKE") b = 1; if (((u === "GROUP" || u === "ORDER") && (word(i + 1, "BY") || word(i + 1, "SIBLINGS"))) || (u === "START" && word(i + 1, "WITH") && !["CREATE", "ALTER"].includes(head))) b = 1; if (J.includes(u) && t[i + 1]?.v !== "(" && !J.includes(p?.u)) b = 1; if (u === "JOIN" && ![...J, "OUTER"].includes(p?.u)) b = 1;
      if (u === "SELECT" && p && p.v !== "(" && (p.u !== "AS" || head === "CREATE")) b = 1; if (u === "SET" && head === "UPDATE") b = 1; if (u === "VALUES" && head === "INSERT" && !st.length) b = 1; if (u === "WHEN" && (head === "MERGE" || head === "INSERT")) b = 1; if (u === "USING" && head === "MERGE") b = 1;
      if (b && p && p.v !== "(") { nl(T.in); sp = false; btw = 0; } else if ((u === "AND" && !btw) || u === "OR") { nl(T.in + 2); sp = false; } if (u === "AND") btw = 0;
    }
    if (u === "BETWEEN") btw = 1; if (u === "CASE") cas++; if (u === "END" && cas) cas--;
    if (u === ")") { if (T.k === "def") { nl(T.in - 2); } st.pop(); }
    if (x.c === "o" && p && col() > 84 && p.v === "," ) { nl(T.in + 7); sp = false; }
    out += (sp ? " " : "") + x.v;
    if (u === "(") { const q = ["SELECT", "WITH"].includes(t[i + 1]?.u), d = head === "CREATE" && !st.length && word(t.findIndex(y => y.c === "w" && y.u === "TABLE"), "TABLE") && !t.slice(0, i).some(y => y.u === "(" || y.u === "AS"); if (d) { st.push({ k: "def", in: 2 }); nl(2); } else st.push({ k: q ? "q" : "f", in: q ? col() : T.in }); if (q) st[st.length - 1].cas = cas, cas = 0; }
    if (u === "," && T.k === "def") nl(2); else if (u === "," && T.k === "q" && col() > 72) nl(T.in + 7); if (x.c === "c" && x.v.startsWith("--")) nl(T.in);
  });
  return out.trim();
}

/* ---------- editor ---------- */
class Editor {
  constructor(box, o) {
    this.o = o; box.innerHTML = `<div class="ed"><pre aria-hidden="true"></pre><textarea id="sql" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="SQL editor" aria-describedby="live"></textarea></div><ul class="sug" role="listbox" aria-label="Suggestions" hidden></ul>`;
    box.style.position = "relative"; this.box = box; this.hl = box.querySelector("pre"); this.ta = box.querySelector("textarea"); this.ul = box.querySelector("ul"); const ta = this.ta;
    ta.addEventListener("input", () => { this.paint(-1); this.suggest(); o.change(ta.value); }); ta.addEventListener("blur", () => setTimeout(() => this.close(), 150)); ta.addEventListener("click", () => this.close());
    ta.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); this.close(); return o.run(); } if ((e.ctrlKey || e.metaKey) && e.code === "Space") { e.preventDefault(); return this.suggest(1); } if (e.altKey && e.shiftKey && e.code === "KeyF") { e.preventDefault(); return o.format(); }
      if (this.ul.hidden) { if (e.key === "Enter" && !e.shiftKey) { const s = ta.value, a = ta.selectionStart, ind = /^[ ]*/.exec(s.slice(s.lastIndexOf("\n", a - 1) + 1, a))[0]; if (ind) { e.preventDefault(); this.insert("\n" + ind, a, ta.selectionEnd); } } return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.moved = 1; this.at = (this.at + (e.key === "ArrowDown" ? 1 : -1) + this.l.length) % this.l.length; this.show(); } else if (e.key === "Tab" || (e.key === "Enter" && this.moved)) { e.preventDefault(); this.take(this.at); } else if (e.key === "Escape") { e.preventDefault(); this.close(); } else if (/^(Arrow|Home|End)/.test(e.key)) this.close();
    });
    this.ul.addEventListener("pointerdown", e => { const li = e.target.closest("li"); if (li) { e.preventDefault(); this.take(+li.dataset.i); } });
  }
  get value() { return this.ta.value; }
  set(v) { this.ta.value = v; this.paint(-1); this.close(); this.o.change(v); }
  paint(m) { this.hl.innerHTML = color(this.ta.value, m) + "\n "; }
  /* keeps the browser's own undo working where it can */
  insert(s, a, b) { const ta = this.ta; ta.focus({ preventScroll: true }); ta.setSelectionRange(a, b); let ok = false; try { ok = document.execCommand("insertText", false, s); } catch (e) { } if (!ok) { ta.setRangeText(s, a, b, "end"); this.paint(-1); this.o.change(ta.value); } this.close(); }
  replaceAll(v) { this.insert(v, 0, this.ta.value.length); }
  add(s) { const { selectionStart: a, selectionEnd: b, value: v } = this.ta; this.insert((a && /[\w)]/.test(v[a - 1]) ? " " : "") + s, a, b); }
  close() { this.ul.hidden = true; this.l = []; }
  suggest(force) {
    const ta = this.ta, a = ta.selectionStart, pre = ta.value.slice(0, a); if (a !== ta.selectionEnd || /[\w$#]/.test(ta.value[a] || "")) return this.close(); if ((pre.replace(/''/g, "").match(/'/g) || []).length % 2 || /--[^\n]*$/.test(pre)) return this.close();
    const m = /(?:([A-Za-z][\w$#]*)\.)?([A-Za-z][\w$#]*)?$/.exec(pre), tb = m[1]?.toUpperCase(), w = (m[2] || "").toUpperCase(); if (!force && !tb && (w.length < 2 || (KW.has(w) && !/\b(FROM|JOIN|INTO|UPDATE|TABLE)\s+[\w$#]*$/i.test(pre)))) return this.close();
    const D = this.o.tables(), all = ta.value.toUpperCase(), used = Object.keys(D).filter(t => new RegExp(`\\b${t.replace(/\$/g, "\\$")}\\b`).test(all)), al = {}; for (const x of all.matchAll(/\b([A-Z][\w$#]*)(?=\s+(?:AS\s+)?([A-Z][\w$#]*))/g)) if (D[x[1]] && !KW.has(x[2])) al[x[2]] = x[1];
    const low = !/[A-Z]{2}/.test((pre.match(/[A-Za-z_]+/g) || []).slice(-6).filter(x => !KW.has(x.toUpperCase())).join(" ")), nm = s => low ? s.toLowerCase() : s; let l = [];
    if (tb) { const t = D[tb] ? tb : al[tb]; if (!t) return this.close(); l = D[t].map(c => [nm(c), t.toLowerCase()]); }
    else if (/\b(FROM|JOIN|INTO|UPDATE|TABLE|DESC|DESCRIBE)\s+[\w$#]*$/i.test(pre)) l = Object.keys(D).map(t => [nm(t), "table"]);
    else { const c = new Map(); (used.length ? used : Object.keys(D)).forEach(t => D[t].forEach(x => c.set(x, c.has(x) ? "several tables" : t.toLowerCase()))); l = [...[...c].map(([x, t]) => [nm(x), t]), ...[...new Set([...Object.keys(FN), ...AGG, ...OL.WIN])].map(f => [f, "function"]), ...["SELECT", "FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY", "DISTINCT", "BETWEEN", "LIKE", "IS NULL", "IS NOT NULL", "NOT EXISTS", "JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL OUTER JOIN", "CROSS JOIN", "USING", "UNION", "UNION ALL", "INTERSECT", "MINUS", "FETCH FIRST", "ROWS ONLY", "WITH TIES", "NULLS LAST", "NULLS FIRST", "CASE WHEN", "INSERT INTO", "VALUES", "UPDATE", "DELETE FROM", "MERGE INTO", "CREATE TABLE", "ALTER TABLE", "CONSTRAINT", "PRIMARY KEY", "REFERENCES", "ROLLBACK", "COMMIT", "SAVEPOINT", "TRUNCATE TABLE"].map(k => [k, "keyword"]), ...Object.keys(D).map(t => [nm(t), "table"])]; }
    const has = new Set(); this.l = l.filter(([x]) => { const X = x.toUpperCase(); if (!X.startsWith(w) || X === w || has.has(X)) return false; has.add(X); return true; }).slice(0, 7); if (!this.l.length) return this.close(); this.w = w.length; this.at = 0; this.moved = 0; this.show();
  }
  show() {
    this.ul.innerHTML = this.l.map(([x, t], i) => `<li role="option" data-i="${i}" aria-selected="${i === this.at}"><b>${esc(x)}</b><span>${esc(t)}</span></li>`).join(""); this.ul.hidden = false;
    let n = this.ta.selectionStart - this.w, r = null; const wk = document.createTreeWalker(this.hl, NodeFilter.SHOW_TEXT); for (let x; x = wk.nextNode();) { if (n <= x.length) { const g = document.createRange(); g.setStart(x, n); g.setEnd(x, Math.min(x.length, n + 1)); r = g.getClientRects()[0] || g.getBoundingClientRect(); break; } n -= x.length; }
    const b = this.box.getBoundingClientRect(); if (r) { this.ul.style.top = r.bottom - b.top + 4 + "px"; this.ul.style.left = Math.max(0, Math.min(r.left - b.left, b.width - this.ul.offsetWidth - 4)) + "px"; }
  }
  take(i) { const [x, t] = this.l[i], a = this.ta.selectionStart; this.insert(x + (t === "function" && !/^(SYSDATE|SYSTIMESTAMP|CURRENT_\w+|LOCALTIMESTAMP|USER|UID|\w+TIMEZONE)$/.test(x) ? "(" : ""), a - this.w, a); }
}
Object.assign(OL, { format, Editor });
}
