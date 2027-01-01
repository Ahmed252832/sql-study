/* Oracle-flavoured practice engine, part 2: lexer and parser. */
{
const { ora, lab, DT, IV, DAY, UN, parseDate } = OL;
const RES = new Set("ACCESS ADD ALL ALTER AND ANY AS ASC AUDIT BETWEEN BY CHAR CHECK CLUSTER COLUMN COMMENT COMPRESS CONNECT CREATE CURRENT DATE DECIMAL DEFAULT DELETE DESC DISTINCT DROP ELSE EXCLUSIVE EXISTS FILE FLOAT FOR FROM GRANT GROUP HAVING IDENTIFIED IMMEDIATE IN INCREMENT INDEX INITIAL INSERT INTEGER INTERSECT INTO IS LEVEL LIKE LOCK LONG MINUS MODE MODIFY NOT NULL NUMBER OF OFFLINE ON ONLINE OPTION OR ORDER PRIOR PUBLIC RAW RENAME RESOURCE REVOKE ROW ROWID ROWNUM ROWS SELECT SESSION SET SHARE SIZE SMALLINT START SYNONYM SYSDATE TABLE THEN TO TRIGGER UID UNION UNIQUE UPDATE USER VALIDATE VALUES VARCHAR VARCHAR2 VIEW WHENEVER WHERE WITH".split(" "));
const AGG = new Set("COUNT SUM AVG MIN MAX STDDEV VARIANCE MEDIAN LISTAGG STATS_MODE ANY_VALUE APPROX_COUNT_DISTINCT STDDEV_POP STDDEV_SAMP VAR_POP VAR_SAMP CORR COVAR_POP COVAR_SAMP PERCENTILE_CONT PERCENTILE_DISC".split(" ")), PAIR = /^(CORR|COVAR_POP|COVAR_SAMP)$/;
const WIN = new Set("ROW_NUMBER RANK DENSE_RANK PERCENT_RANK CUME_DIST NTILE LAG LEAD FIRST_VALUE LAST_VALUE NTH_VALUE RATIO_TO_REPORT".split(" "));
const TYPES = new Set("VARCHAR2 VARCHAR NVARCHAR2 CHAR NCHAR NUMBER INTEGER INT SMALLINT DECIMAL NUMERIC FLOAT DATE TIMESTAMP CLOB BLOB NCLOB LONG RAW BOOLEAN BINARY_FLOAT BINARY_DOUBLE INTERVAL JSON BFILE".split(" "));
const NOTALIAS = new Set("FROM WHERE GROUP HAVING ORDER UNION INTERSECT MINUS EXCEPT FETCH OFFSET FOR CONNECT START ON USING JOIN INNER LEFT RIGHT FULL CROSS NATURAL WHEN THEN ELSE END AND OR AS INTO VALUES SET RETURNING WITH LIMIT PIVOT UNPIVOT".split(" "));
const CLOSE = { "[": "]", "(": ")", "{": "}", "<": ">" };

function lex(src) {
  const out = [], n = src.length; let i = 0, m; const put = (t, v, p, x) => out.push({ t, v, p, e: i, ...x });
  while (i < n) {
    const c = src[i], p = i, rest = src.slice(i, i + 200);
    if (/\s/.test(c)) { i++; continue; }
    if (rest.startsWith("--")) { const e = src.indexOf("\n", i); i = e < 0 ? n : e; continue; }
    if (rest.startsWith("/*")) { const e = src.indexOf("*/", i + 2); if (e < 0) ora(1742, "comment not terminated properly", p); i = e + 2; continue; }
    if (m = /^n?q'(.)/i.exec(rest)) { const e = src.indexOf((CLOSE[m[1]] || m[1]) + "'", i + m[0].length); if (e < 0) ora(1756, "quoted string not properly terminated", p); const v = src.slice(i + m[0].length, e); i = e + 2; put("str", v, p); continue; }
    if (c === "'" || /^n'/i.test(rest)) { if (c !== "'") i++; i++; let s = ""; for (; ;) { if (i >= n) ora(1756, "quoted string not properly terminated", p); if (src[i] === "'") { if (src[i + 1] === "'") { s += "'"; i += 2; continue; } i++; break; } s += src[i++]; } put("str", s, p); continue; }
    if (c === '"') { const e = src.indexOf('"', i + 1); if (e < 0) ora(1740, "missing double quote in identifier", p); if (e === i + 1) ora(1741, "illegal zero length identifier", p); i = e + 1; put("id", src.slice(p + 1, e), p, { q: 1 }); continue; }
    if (m = /^(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?/i.exec(rest)) { if (/^[\d.]+[_$#]/.test(rest)) ora(903, "invalid table name: names must start with a letter", p); i += m[0].length; put("num", Number(m[0]), p); continue; }
    if (m = /^[A-Za-z][\w$#]*/.exec(rest)) { i += m[0].length; put("id", m[0].toUpperCase(), p); continue; }
    if (m = /^(\(\+\)|\|\||<=|>=|<>|!=|\^=|[-+*\/(),.;=<>@:%])/.exec(rest)) { i += m[0].length; put("op", m[0] === "!=" || m[0] === "^=" ? "<>" : m[0], p); continue; }
    ora(911, `${c}: invalid character`, p);
  }
  i = n; put("eof", "", n); return out;
}
/* split a script on ; outside quotes and comments */
function split(src) {
  const out = [], n = src.length; let i = 0, st = 0, m;
  const push = e => { const s = src.slice(st, e); if (s.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").trim()) out.push({ sql: s.trim(), at: st + s.length - s.trimStart().length }); st = e + 1; };
  while (i < n) {
    const c = src[i];
    if (src.startsWith("--", i)) { const e = src.indexOf("\n", i); i = e < 0 ? n : e; continue; }
    if (src.startsWith("/*", i)) { const e = src.indexOf("*/", i); i = e < 0 ? n : e + 2; continue; }
    if (!/\w/.test(src[i - 1] || " ") && (m = /^n?q'(.)/i.exec(src.slice(i, i + 4)))) { const e = src.indexOf((CLOSE[m[1]] || m[1]) + "'", i + m[0].length); i = e < 0 ? n : e + 2; continue; }
    if (c === "'" || c === '"') { const e = src.indexOf(c, i + 1); i = e < 0 ? n : e + 1; continue; }
    if (c === ";") push(i);
    else if (c === "/" && /(^|\n)[ \t]*$/.test(src.slice(0, i)) && /^\/[ \t]*(\n|$)/.test(src.slice(i))) push(i);
    else if (c === "\n" && /^\s*(DEFINE|UNDEFINE|DESC|DESCRIBE|SET\s+(VERIFY|ECHO|FEEDBACK|DEFINE|SERVEROUTPUT))\b[^\n;]*$/i.test(src.slice(st, i).trimStart())) push(i);
    i++;
  }
  push(n); return out;
}

class P {
  constructor(src) { this.s = src; this.k = lex(src); this.i = 0; }
  get c() { return this.k[this.i]; }
  pk(o = 1) { return this.k[this.i + o] || this.k[this.k.length - 1]; }
  is(w) { const t = this.c; return t.t === "id" && !t.q && t.v === w; }
  any(...w) { return w.find(x => this.is(x)); }
  op(v) { return this.c.t === "op" && this.c.v === v; }
  eat(w) { if (this.is(w)) { this.i++; return true; } return false; }
  eop(v) { if (this.op(v)) { this.i++; return true; } return false; }
  need(w, code = 905, msg = "missing keyword") { if (!this.eat(w)) ora(code, `${msg} (expected ${w})`, this.c.p); }
  nop(v) { if (!this.eop(v)) { const e = { "(": [906, "missing left parenthesis"], ")": [907, "missing right parenthesis"], "=": [927, "missing equal sign"] }[v]; ora(e[0], e[1], this.c.p); } }
  name(code = 903, msg = "invalid table name") { const t = this.c; if (t.t !== "id" || (!t.q && RES.has(t.v))) ora(code, msg, t.p); this.i++; return t.v; }
  cn() { return this.name(904, ": invalid identifier"); }
  oname() { const p = this.c.p; let n = this.name(); if (this.eop(".")) { const sch = n; n = this.name(); if (sch !== "HR") ora(942, `table or view "${sch}"."${n}" does not exist`, p); } return n; }
  list(f) { const l = []; do l.push(f()); while (this.eop(",")); return l; }
  cols() { this.nop("("); const l = this.list(() => this.cn()); this.nop(")"); return l; }
  alias() { const t = this.c; if (t.t === "id" && (t.q || (!RES.has(t.v) && !NOTALIAS.has(t.v)))) { this.i++; return t.v; } }
  end() { const t = this.c; if (this.any("PARTITION", "TABLESPACE", "STORAGE", "PARALLEL", "NOLOGGING", "ANNOTATIONS")) lab(`the ${t.v} option`, t.p); if (this.is("LOG") && this.pk().v === "ERRORS") lab("LOG ERRORS", t.p); if (this.any("RETURNING", "RETURN")) lab("RETURNING, which needs PL/SQL or bind variables", t.p); if (t.t !== "eof") ora(933, t.v === "LIMIT" ? "SQL command not properly ended. Oracle has no LIMIT clause: use FETCH FIRST n ROWS ONLY" : `SQL command not properly ended, near ${this.s.slice(t.p, t.e)}`, t.p); }
  skip() { while (this.c.t !== "eof") this.i++; }
  isq() { return this.is("SELECT") || this.is("WITH"); }

  /* queries */
  query() {
    const q = { k: "query", p: this.c.p };
    if (this.eat("WITH")) q.w = this.list(() => { const n = this.name(), cols = this.op("(") ? this.cols() : null; this.need("AS"); this.nop("("); const s = this.query(); this.nop(")"); return { n, cols, q: s }; });
    q.b = this.term();
    for (let o; o = this.any("UNION", "INTERSECT", "MINUS", "EXCEPT");) { const p = this.c.p; this.i++; const all = this.eat("ALL"); q.b = { k: "set", op: o === "EXCEPT" ? "MINUS" : o, all, l: q.b, r: this.term(), p }; }
    if (this.eat("ORDER")) { const sib = this.eat("SIBLINGS"); this.need("BY"); if (sib) { q.b.sib = this.order(); if (!q.b.cb) ora(30929, "ORDER SIBLINGS BY clause not allowed here", this.c.p); } else q.o = this.order(); if (this.any("UNION", "INTERSECT", "MINUS")) ora(933, "SQL command not properly ended: with set operators, ORDER BY goes after the last query", this.c.p); }
    const rows = () => { if (!this.eat("ROWS")) this.need("ROW"); };
    if (this.eat("OFFSET")) { q.off = this.expr(); rows(); }
    if (this.eat("FETCH")) { if (!this.eat("FIRST")) this.need("NEXT"); q.f = this.any("ROW", "ROWS") ? { k: "lit", v: 1 } : this.expr(); q.pct = this.eat("PERCENT"); rows(); if (this.eat("WITH")) { this.need("TIES"); q.ties = true; } else this.need("ONLY"); }
    if (this.eat("FOR")) { this.need("UPDATE"); if (this.eat("OF")) this.list(() => this.expr()); if (this.eat("WAIT")) this.i++; else if (this.eat("SKIP")) this.need("LOCKED"); else this.eat("NOWAIT"); }
    return q;
  }
  term() { if (this.eop("(")) { const q = this.query(); this.nop(")"); return q; } return this.select(); }
  order() { return this.list(() => { const e = this.expr(), d = this.eat("DESC"); if (!d) this.eat("ASC"); let nf = d; if (this.eat("NULLS")) { nf = this.eat("FIRST"); if (!nf) this.need("LAST"); } return { e, d, nf }; }); }
  select() {
    const p = this.c.p, s = { k: "sel", p, items: [], from: [] };
    if (!this.eat("SELECT")) ora(this.c.t === "eof" ? 936 : 928, this.c.t === "eof" ? "missing expression" : "missing SELECT keyword", p);
    if (this.eat("DISTINCT") || this.eat("UNIQUE")) s.d = true; else this.eat("ALL");
    if (this.is("TOP") && this.pk().t === "num") ora(923, "FROM keyword not found where expected. Oracle has no TOP: use FETCH FIRST n ROWS ONLY", this.pk().p);
    s.items = this.list(() => {
      const q = this.c.p; if (this.is("FROM") || this.c.t === "eof" || this.op(")")) ora(936, "missing expression", q);
      if (this.eop("*")) return { star: 1, p: q };
      if (this.c.t === "id" && this.pk().v === "." && this.pk(2).t === "op" && this.pk(2).v === "*") { const tb = this.c.v; this.i += 3; return { star: 1, tb, p: q }; }
      const e = this.expr(), e1 = this.pk(-1).e; let a; const t = this.eat("AS") ? this.c : null;
      if (this.c.t === "str") ora(923, "FROM keyword not found where expected. Column aliases use double quotes, not single quotes", this.c.p);
      if (t) { if (t.t !== "id" || (!t.q && RES.has(t.v))) ora(923, "FROM keyword not found where expected", t.p); a = t.v; this.i++; } else a = this.alias();
      return { e, a, src: this.s.slice(q, e1), p: q };
    });
    if (this.is("INTO")) lab("SELECT INTO, which belongs to PL/SQL", this.c.p);
    if (this.eat("FROM")) { s.from = this.list(() => this.fromItem()); if (s.from.some(f => f.lat)) s.from = [s.from.reduce((l, r) => ({ k: "join", ty: "CROSS", l, r, p: r.p }))]; }
    else if (this.c.t !== "eof" && !this.op(")") && !this.any("WHERE", "UNION", "INTERSECT", "MINUS", "EXCEPT", "ORDER", "FETCH", "GROUP")) ora(923, "FROM keyword not found where expected", this.c.p);
    if (this.eat("WHERE")) s.wh = this.expr();
    for (let z = 0; z < 2; z++) { if (!s.sw && this.eat("START")) { this.need("WITH"); s.sw = this.expr(); } if (!s.cb && this.eat("CONNECT")) { this.need("BY"); s.nc = this.eat("NOCYCLE"); s.cb = this.expr(); } } if (s.sw && !s.cb) ora(1788, "CONNECT BY clause required in this query block", this.c.p);
    for (let z = 0; z < 2; z++) {
      if (!s.g && this.eat("GROUP")) { this.need("BY"); this.groups(s); }
      if (!s.h && this.eat("HAVING")) s.h = this.expr();
    }
    if (this.is("WHERE")) ora(933, "SQL command not properly ended: WHERE goes before GROUP BY", this.c.p);
    return s;
  }
  /* GROUP BY list: s.g holds the expressions, s.gs the grouping sets as lists of positions */
  groups(s) {
    s.g = []; let sets = [[]], multi = false; const key = e => JSON.stringify(e, (k, v) => k === "p" ? undefined : v), pos = e => { const k = key(e), i = s.g.findIndex(x => key(x) === k); return i >= 0 ? i : s.g.push(e) - 1; };
    const item = () => { if (this.op("(")) { if (this.pk().v === ")" && this.pk().t === "op") { this.i += 2; return []; } const e = this.expr(); return e.k === "row" ? e.l.map(pos) : [pos(e.k === "par" ? e.e : e)]; } return [pos(this.expr())]; };
    const group = () => {
      const k = this.any("ROLLUP", "CUBE"); if (k) { this.i++; multi = true; this.nop("("); const l = this.list(item); this.nop(")"); if (k === "ROLLUP") return Array.from({ length: l.length + 1 }, (_, i) => l.slice(0, l.length - i).flat()); return Array.from({ length: 2 ** l.length }, (_, m) => l.filter((_, i) => !(m >> (l.length - 1 - i) & 1)).flat()); }
      if (this.is("GROUPING") && this.pk().v === "SETS") { this.i += 2; multi = true; this.nop("("); const l = this.list(() => this.any("ROLLUP", "CUBE") ? group() : [item()]); this.nop(")"); return l.flat(); }
      return [item()];
    };
    this.list(() => { const a = group(); sets = sets.flatMap(x => a.map(y => [...x, ...y])); }); if (multi) s.gs = sets;
  }
  tableRef() {
    const p = this.c.p; let r; if (this.any("TABLE", "JSON_TABLE", "XMLTABLE", "GRAPH_TABLE") && this.pk().v === "(") lab("table functions", p); const lat = this.is("LATERAL") && this.pk().v === "(" ? (this.i++, 1) : 0;
    if (this.op("(") && this.pk().v === "VALUES") { this.i += 2; const rows = this.list(() => { this.nop("("); const l = this.list(() => this.expr()); this.nop(")"); return l; }); this.nop(")"); r = { k: "vals", rows, p }; }
    else if (this.eop("(")) { if (this.isq() || this.op("(")) { const q = this.query(); this.nop(")"); r = { k: "sub", q, p, lat }; } else { const f = this.fromItem(); this.nop(")"); return f; } } else r = { k: "tab", n: this.oname(), p };
    if (this.any("PIVOT", "UNPIVOT")) r = this.pivot(r);
    if (r.k === "tab" && this.any("SAMPLE") && (this.pk().v === "(" || this.pk().v === "BLOCK")) lab("SAMPLE, which reads a random part of a table", this.c.p); if (this.is("AS") && this.pk().v === "OF") lab("flashback queries (AS OF)", this.c.p); if (this.is("PARTITION") && this.pk().v === "(") lab("partitions", this.c.p);
    if (this.is("AS")) ora(933, "SQL command not properly ended. Oracle does not allow AS before a table alias", this.c.p);
    r.a = this.alias(); if (r.k === "vals") { if (!r.a || !this.op("(")) lab("a VALUES list without a name and column names, such as t (id, name)", this.c.p); r.cols = this.cols(); } if (this.any("PIVOT", "UNPIVOT")) { r = this.pivot(r); r.a = this.alias(); } return r;
  }
  pivot(src) {
    const p = this.c.p, un = this.is("UNPIVOT"); this.i++; const r = { k: un ? "unpivot" : "pivot", src, p };
    if (un) { r.nulls = this.eat("INCLUDE"); if (r.nulls || this.eat("EXCLUDE")) this.need("NULLS"); this.nop("("); r.v = this.cn(); this.need("FOR"); r.f = this.cn(); this.need("IN"); this.nop("("); r.l = this.list(() => { const c = this.cn(); return [c, this.eat("AS") ? this.prim() : { k: "lit", v: c }]; }); this.nop(")"); this.nop(")"); return r; }
    this.nop("("); r.ag = this.list(() => { const e = this.expr(); if (e.k !== "agg") ora(56902, "expect aggregate function inside pivot operation", e.p); this.eat("AS"); return [e, this.is("FOR") ? null : this.alias()]; }); this.need("FOR"); r.f = this.cn(); this.need("IN"); this.nop("("); if (this.isq() || this.is("ANY")) lab("PIVOT with a subquery in IN", this.c.p); r.l = this.list(() => { const a = this.c.p, e = this.add(), t = this.s.slice(a, this.pk(-1).e); return [e, this.eat("AS") || this.c.t === "id" ? this.cn() : t]; }); this.nop(")"); this.nop(")"); return r;
  }
  fromItem() {
    let l = this.tableRef();
    for (; ;) {
      const p = this.c.p, nat = this.eat("NATURAL"); let ty = null;
      if (this.any("CROSS", "OUTER") && this.pk().v === "APPLY") { const o = this.c.v; this.i += 2; const t = this.tableRef(); t.lat = 1; l = { k: "join", ty: o === "OUTER" ? "LEFT" : "CROSS", l, r: t, p, ap: o + " APPLY" }; continue; }
      if (this.eat("CROSS")) { this.need("JOIN"); l = { k: "join", ty: "CROSS", l, r: this.tableRef(), p }; continue; }
      if (this.eat("INNER")) ty = "INNER"; else if (ty = this.any("LEFT", "RIGHT", "FULL")) { this.i++; this.eat("OUTER"); }
      if (this.eat("JOIN")) ty = ty || "INNER"; else if (ty || nat) ora(905, "missing keyword (expected JOIN)", this.c.p); else return l;
      const j = { k: "join", ty, l, r: this.tableRef(), nat, p };
      if (!nat) { if (this.eat("ON")) j.on = this.expr(); else if (this.eat("USING")) j.us = this.cols(); else ora(905, "missing keyword: a join needs an ON or USING clause", this.c.p); }
      l = j;
    }
  }

  /* expressions */
  expr() { let l = this.and(); while (this.is("OR")) { const p = this.c.p; this.i++; l = { k: "or", l, r: this.and(), p }; } return l; }
  and() { let l = this.not(); while (this.is("AND")) { const p = this.c.p; this.i++; l = { k: "and", l, r: this.not(), p }; } return l; }
  not() { const p = this.c.p; return this.eat("NOT") ? { k: "not", e: this.not(), p } : this.pred(); }
  inlist() { this.nop("("); const r = this.isq() ? { q: this.query() } : { l: this.list(() => this.expr()) }; this.nop(")"); return r; }
  pred() {
    const p0 = this.c.p; if (this.eat("EXISTS")) { this.nop("("); const q = this.query(); this.nop(")"); return { k: "exists", q, p: p0 }; }
    let l = this.add();
    for (; ;) {
      const p = this.c.p;
      if (this.c.t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(this.c.v)) { const op = this.c.v; this.i++; const m = this.any("ANY", "SOME", "ALL"); if (m) { this.i++; l = { k: "quant", op, all: m === "ALL", l, r: this.inlist(), p }; } else l = { k: "cmp", op, l, r: this.add(), p }; continue; }
      if (this.eat("IS")) { const n = this.eat("NOT"); if (this.eat("NULL")) l = { k: "isnull", e: l, n, p }; else if (this.any("TRUE", "FALSE")) { const v = this.c.v === "TRUE"; this.i++; l = { k: "isbool", e: l, n, v, p }; } else ora(908, "missing NULL keyword", this.c.p); continue; }
      const n = this.is("NOT") && ["IN", "LIKE", "BETWEEN"].includes(this.pk().v) ? (this.i++, true) : false;
      if (this.eat("IN")) { l = { k: "in", l, r: this.inlist(), n, p }; continue; }
      if (this.eat("LIKE")) { const r = this.add(); l = { k: "like", l, r, esc: this.eat("ESCAPE") ? this.add() : null, n, p }; continue; }
      if (this.eat("BETWEEN")) { const a = this.add(); this.need("AND"); l = { k: "btw", e: l, a, b: this.add(), n, p }; continue; }
      return l;
    }
  }
  add() { let l = this.mul(); while (this.op("+") || this.op("-") || this.op("||")) { const o = this.c; this.i++; l = { k: "bin", op: o.v, l, r: this.mul(), p: o.p }; } return l; }
  mul() { let l = this.un(); while (this.op("*") || this.op("/")) { const o = this.c; this.i++; l = { k: "bin", op: o.v, l, r: this.un(), p: o.p }; } if (this.op("%")) ora(911, "%: invalid character. Oracle has no % operator: use MOD(a, b)", this.c.p); return l; }
  un() { const p = this.c.p; for (const [w, k] of [["PRIOR", "prior"], ["CONNECT_BY_ROOT", "croot"]]) if (this.eat(w)) return { k, e: this.un(), p }; if (this.eop("-")) return { k: "neg", e: this.un(), p }; this.eop("+"); return this.prim(); }
  prim() {
    const t = this.c, p = t.p, nx = this.pk(), v = t.v;
    if (t.t === "str") { this.i++; return { k: "lit", v: v === "" ? null : v, p }; }
    if (t.t === "num") { this.i++; return { k: "lit", v, p }; }
    if (this.eop("(")) { if (this.isq()) { const q = this.query(); this.nop(")"); return { k: "scalar", q, p }; } const l = this.list(() => this.expr()); this.nop(")"); return l.length > 1 ? { k: "row", l, p } : { k: "par", e: l[0], p }; }
    if (this.op(":")) lab("bind variables", p);
    if (t.t !== "id") ora(936, "missing expression", p);
    if (!t.q) {
      const call = nx.t === "op" && nx.v === "(";
      if (v === "NULL") { this.i++; return { k: "lit", v: null, p }; }
      if (v === "TRUE" || v === "FALSE") { this.i++; return { k: "lit", v: v === "TRUE", p }; }
      if (nx.t === "str" && ["DATE", "TIMESTAMP", "INTERVAL"].includes(v)) {
        this.i += 2; if (v === "INTERVAL") return { k: "lit", v: this.interval(nx), p };
        if (v === "DATE") { if (!/^\d{4}-\d\d?-\d\d?$/.test(nx.v.trim())) ora(1861, "literal does not match format string: a DATE literal needs 'YYYY-MM-DD'", nx.p); return { k: "lit", v: parseDate(nx.v, "YYYY-MM-DD"), p }; }
        const m = /^(\d{4}-\d\d?-\d\d? \d\d?:\d\d?:\d\d?)(\.\d+)?(?: (\S+))?$/.exec(nx.v.trim()) || ora(1861, "literal does not match format string: a TIMESTAMP literal needs 'YYYY-MM-DD HH24:MI:SS'", nx.p); const d = parseDate(m[1] + (m[2] || ""), "YYYY-MM-DD HH24:MI:SS" + (m[2] ? ".FF" : ""), true); d.tz = m[3]; return { k: "lit", v: d, p };
      }
      if (v === "CASE") { this.i++; const c = { k: "case", w: [], p }; if (!this.is("WHEN")) c.e = this.expr(); while (this.eat("WHEN")) { const a = this.expr(); this.need("THEN"); c.w.push([a, this.expr()]); } if (!c.w.length) ora(905, "missing keyword (expected WHEN)", this.c.p); if (this.eat("ELSE")) c.el = this.expr(); this.need("END"); return c; }
      if (call) {
        if (v === "CAST") { this.i += 2; const e = this.expr(); this.need("AS"); const ty = this.type(); this.nop(")"); return { k: "cast", e, ty, p }; }
        if (v === "EXTRACT") { this.i += 2; const u = this.c.v; this.i++; this.need("FROM"); const e = this.expr(); this.nop(")"); return { k: "extract", u, e, p }; }
        if (v === "TRIM") { this.i += 2; const m = this.any("LEADING", "TRAILING", "BOTH"); if (m) this.i++; let c = this.is("FROM") ? null : this.expr(), e = c; if (this.eat("FROM")) e = this.expr(); else c = null; this.nop(")"); return { k: "trim", m, c, e, p }; }
        if (!RES.has(v) || v === "USER") return this.fn();
      }
      if (v === "ROWNUM") { this.i++; return { k: "rownum", p }; }
      if (["SYSDATE", "SYSTIMESTAMP", "CURRENT_DATE", "CURRENT_TIMESTAMP", "LOCALTIMESTAMP", "USER", "UID", "SESSIONTIMEZONE", "DBTIMEZONE"].includes(v) && nx.v !== ".") { this.i++; return { k: "fn", n: v, a: [], p, np: 1 }; }
      if (v === "LEVEL") { this.i++; return { k: "level", p }; } if (v === "CONNECT_BY_ISLEAF") { this.i++; return { k: "leaf", p }; } if (v === "ROWID" && nx.v !== ".") { this.i++; return { k: "col", n: v, tb: null, p }; }
      if (RES.has(v)) ora(936, "missing expression", p);
    }
    this.i++; const pr = [v]; while (this.op(".") && this.pk().t === "id") { this.i++; pr.push(this.c.v); this.i++; }
    const last = pr[pr.length - 1], tb = pr.length > 1 ? pr[pr.length - 2] : null;
    if (tb && (last === "NEXTVAL" || last === "CURRVAL")) return { k: "seq", n: tb, f: last, p };
    const c = { k: "col", n: last, tb, p }; if (this.eop("(+)")) c.plus = true; return c;
  }
  interval(t) {
    const prec = () => { if (this.eop("(")) { while (!this.op(")")) this.i++; this.i++; } }, u = this.c.v; this.i++; prec(); let to; if (this.eat("TO")) { to = this.c.v; this.i++; prec(); }
    const s = t.v.trim(), neg = s[0] === "-" ? -1 : 1, b = s.replace(/^[-+]/, ""), bad = () => ora(1867, "the interval is invalid", t.p);
    if (to && (u === "MONTH" || (u === "YEAR" && to !== "MONTH") || (UN[u] && !(Object.keys(UN).indexOf(to) > Object.keys(UN).indexOf(u))))) ora(905, `missing keyword: ${u} TO ${to} is not a valid interval`, t.p);
    if (u === "YEAR" || u === "MONTH") { if (to) { const m = /^(\d+)-(\d+)$/.exec(b) || bad(); if (+m[2] > 11) ora(1843, "An invalid month was specified.", t.p); return new IV("YM", neg * (m[1] * 12 + +m[2])); } if (!/^\d+$/.test(b)) bad(); return new IV("YM", neg * b * (u === "YEAR" ? 12 : 1)); }
    if (!UN[u]) bad(); if (!to) { if (!/^\d+(\.\d+)?$/.test(b)) bad(); return new IV("DS", neg * b * UN[u]); }
    const ord = Object.keys(UN), rg = ord.slice(ord.indexOf(u), ord.indexOf(to) + 1), a = b.split(/[ :]/).map(Number); if (a.length !== rg.length || a.some(isNaN)) bad(); return new IV("DS", neg * rg.reduce((x, y, i) => x + a[i] * UN[y], 0));
  }
  fn() {
    const t = this.c, n = t.v; this.i += 2; const f = { k: AGG.has(n) ? "agg" : "fn", n, a: [], p: t.p };
    if (f.k === "agg") { if (this.eat("DISTINCT") || this.eat("UNIQUE")) f.d = true; else this.eat("ALL"); if (n === "COUNT" && this.eop("*")) f.star = true; }
    if (n === "JSON_OBJECT") { if (!this.op(")")) this.list(() => { this.eat("KEY"); f.a.push(this.expr()); if (!this.eat("VALUE") && !this.eop(":")) ora(40478, "missing VALUE or : in JSON_OBJECT", this.c.p); f.a.push(this.expr()); }); }
    else if (!f.star && !this.op(")")) f.a = this.list(() => this.expr()); if (/^JSON_/.test(n) && this.any("RETURNING", "WITH", "ERROR", "DEFAULT", "NULL", "ABSENT", "STRICT")) lab(`this option of ${n}`, this.c.p);
    const ig = () => { const w = this.any("IGNORE", "RESPECT"); if (!w) return; this.i++; this.need("NULLS"); if (!/^(LAG|LEAD|FIRST_VALUE|LAST_VALUE|NTH_VALUE)$/.test(n)) ora(30484, `IGNORE NULLS can't be used with ${n}`, t.p); f.ig = w === "IGNORE"; }; ig(); this.nop(")"); ig();
    const pc = /^PERCENTILE_/.test(n); if ((n === "LISTAGG" || pc) && this.eat("WITHIN")) { this.need("GROUP"); this.nop("("); this.need("ORDER"); this.need("BY"); f.o = this.order(); this.nop(")"); } if (pc) { if (!f.o) ora(905, `missing keyword: ${n} needs WITHIN GROUP (ORDER BY ...)`, this.c.p); f.a = [f.o[0].e, f.a[0]]; }
    if (f.k === "agg" && this.is("KEEP")) { this.i++; this.nop("("); this.need("DENSE_RANK"); const w = this.any("FIRST", "LAST"); if (!w) ora(905, "missing keyword (expected FIRST or LAST)", this.c.p); this.i++; this.need("ORDER"); this.need("BY"); f.kp = { last: w === "LAST", o: this.order() }; this.nop(")"); }
    if (n === "APPROX_COUNT_DISTINCT") { f.n = "COUNT"; f.d = true; }
    if (n === "SYS_CONNECT_BY_PATH") { if (f.a.length !== 2) ora(909, "invalid number of arguments", t.p); return { k: "cpath", e: f.a[0], sep: f.a[1], p: t.p }; }
    if (n === "GROUPING" || n === "GROUPING_ID") { if (!f.a.length || (n === "GROUPING" && f.a.length > 1)) ora(909, "invalid number of arguments", t.p); return { k: "grouping", a: f.a, p: t.p }; }
    if (this.is("FILTER") && this.pk().v === "(") lab("FILTER on a group function", this.c.p);
    if (this.eat("OVER")) return this.over(f); if (WIN.has(n)) ora(30484, `missing window specification for this function: ${n} needs OVER (...)`, t.p);
    if (f.k === "agg" && !f.star && (!f.a.length || f.a.length > (n === "LISTAGG" || pc || PAIR.test(n) ? 2 : 1) || (PAIR.test(n) && f.a.length < 2))) ora(909, "invalid number of arguments", t.p);
    return f;
  }
  over(f) {
    const n = f.n, w = { k: "win", n, a: f.a, d: f.d, star: f.star, p: f.p, pb: [], ig: f.ig, o: f.o }; if (f.kp) lab("KEEP together with OVER", f.p); if (PAIR.test(n)) lab(`${n} with OVER`, f.p); if (f.k !== "agg" && !WIN.has(n)) ora(439, `${n} can't be used with OVER`, f.p);
    const lim = { NTILE: [1, 1], LAG: [1, 3], LEAD: [1, 3], FIRST_VALUE: [1, 1], LAST_VALUE: [1, 1], NTH_VALUE: [2, 2], RATIO_TO_REPORT: [1, 1], LISTAGG: [1, 2], PERCENTILE_CONT: [2, 2], PERCENTILE_DISC: [2, 2] }[n] || (WIN.has(n) ? [0, 0] : f.star ? [0, 0] : [1, 1]); if (f.a.length < lim[0] || f.a.length > lim[1]) ora(909, "invalid number of arguments", f.p);
    this.nop("("); if (this.eat("PARTITION")) { this.need("BY"); w.pb = this.list(() => this.expr()); } if (this.eat("ORDER")) { this.need("BY"); w.ob = this.order(); }
    const u = this.any("ROWS", "RANGE"); if (u) {
      if (!w.ob) ora(30485, "missing ORDER BY expression in the window specification", this.c.p); this.i++; const end = () => { if (this.eat("UNBOUNDED")) { const d = this.any("PRECEDING", "FOLLOWING"); if (!d) ora(905, "missing keyword", this.c.p); this.i++; return [d === "PRECEDING" ? -1 : 1, null]; } if (this.eat("CURRENT")) { this.need("ROW"); return [0, null]; } const e = this.add(), d = this.any("PRECEDING", "FOLLOWING"); if (!d) ora(905, "missing keyword (expected PRECEDING or FOLLOWING)", this.c.p); this.i++; return [d === "PRECEDING" ? -1 : 1, e]; };
      if (this.eat("BETWEEN")) { const a = end(); this.need("AND"); w.fr = [u, a, end()]; } else w.fr = [u, end(), [0, null]];
    }
    this.nop(")"); if (!w.ob && /^(ROW_NUMBER|RANK|DENSE_RANK|PERCENT_RANK|CUME_DIST|NTILE|LAG|LEAD)$/.test(n)) ora(30485, "missing ORDER BY expression in the window specification", f.p); if (w.o && w.ob) ora(30487, `ORDER BY not allowed here: ${n} takes its order from WITHIN GROUP`, f.p); if (w.d && w.ob) ora(30487, "ORDER BY not allowed here: DISTINCT can't be combined with ORDER BY in OVER", f.p); return w;
  }
  type() {
    const t = this.c; if (t.t !== "id") ora(902, "invalid datatype", t.p); this.i++; const ty = { n: t.v };
    if (!TYPES.has(t.v)) ora(902, `invalid datatype${{ TEXT: ". Use VARCHAR2 or CLOB", DATETIME: ". Use DATE or TIMESTAMP", BIGINT: ". Use NUMBER", STRING: ". Use VARCHAR2", MONEY: ". Use NUMBER(p,s)" }[t.v] || ""}`, t.p);
    if (t.v === "INTERVAL") { ty.c = this.is("YEAR") ? "Y" : "S"; while (!this.is("TO")) this.i++; this.i += 2; if (this.eop("(")) { this.i++; this.nop(")"); } return ty; }
    if (this.eop("(")) { if (this.eop("*")) ty.pr = 38; else { if (this.c.t !== "num") ora(910, "specified length too long for its datatype", this.c.p); ty.pr = this.c.v; this.i++; } if (!this.eat("CHAR")) this.eat("BYTE"); if (this.eop(",")) { const g = this.eop("-"); ty.sc = this.c.v * (g ? -1 : 1); this.i++; } this.nop(")"); }
    if (/^N?VARCHAR2?$/.test(t.v)) { if (!ty.pr) ora(906, "missing left parenthesis: VARCHAR2 needs a length, such as VARCHAR2(30)", this.c.p); if (ty.pr > 32767) ora(910, "specified length too long for its datatype", t.p); }
    if (t.v === "TIMESTAMP" && this.eat("WITH")) { ty.ltz = this.eat("LOCAL"); this.need("TIME"); this.need("ZONE"); ty.tz = !ty.ltz; }
    ty.c = /^(NUMBER|INTEGER|INT|SMALLINT|DECIMAL|NUMERIC|FLOAT|BINARY_FLOAT|BINARY_DOUBLE)$/.test(t.v) ? "N" : t.v === "DATE" ? "D" : t.v === "TIMESTAMP" ? "T" : t.v === "BOOLEAN" ? "B" : "C";
    if (/^(INTEGER|INT|SMALLINT)$/.test(t.v)) ty.sc = 0; if (/^N?CHAR$/.test(t.v) && !ty.pr) ty.pr = 1; if (ty.c === "N" && ty.pr && ty.sc === undefined && t.v !== "FLOAT") ty.sc = 0; return ty;
  }

  /* statements */
  stmt() {
    const t = this.c, v = t.v; let s; if (this.op("(")) { s = this.query(); this.end(); return s; } if (t.t !== "id") ora(900, "invalid SQL statement", t.p);
    const f = { SELECT: "query", WITH: "query", INSERT: "ins", UPDATE: "upd", DELETE: "del", MERGE: "merge", CREATE: "create", DROP: "drop", ALTER: "alter", GRANT: "grant", REVOKE: "grant" }[v];
    if (f) s = this[f](); else {
      this.i++;
      if (v === "TRUNCATE") { this.need("TABLE"); s = { k: "trunc", n: this.oname() }; if (this.eat("DROP") || this.eat("REUSE")) this.need("STORAGE"); this.eat("CASCADE"); }
      else if (v === "RENAME") { const a = this.oname(); this.need("TO"); s = { k: "rename", a, b: this.name() }; }
      else if (v === "COMMIT") { this.eat("WORK"); s = { k: "commit" }; }
      else if (v === "ROLLBACK") { this.eat("WORK"); s = { k: "rollback" }; if (this.eat("TO")) { this.eat("SAVEPOINT"); s.n = this.cn(); } }
      else if (v === "SAVEPOINT") s = { k: "save", n: this.cn() };
      else if (v === "DESC" || v === "DESCRIBE") s = { k: "desc", n: this.oname() };
      else if (v === "COMMENT") { this.need("ON"); while (!this.is("IS") && this.c.t !== "eof") this.i++; this.need("IS"); if (this.c.t !== "str") ora(1780, "string literal required", this.c.p); this.i++; s = { k: "ok", m: "Comment created." }; }
      else if (v === "FLASHBACK") { this.need("TABLE"); const n = this.name(); this.need("TO"); if (!this.eat("BEFORE")) lab("FLASHBACK to an SCN or timestamp", this.c.p); this.need("DROP"); s = { k: "flash", n }; if (this.eat("RENAME")) { this.need("TO"); s.r = this.name(); } }
      else if (v === "PURGE") { s = { k: "purge" }; if (!this.eat("RECYCLEBIN")) { this.need("TABLE"); s.n = this.name(); } }
      else if (v === "SET" || v === "LOCK") { this.skip(); s = { k: "ok", m: "Accepted (no effect in the lab)." }; }
      else if (v === "BEGIN" || v === "DECLARE") lab("PL/SQL blocks", t.p); else if (v === "EXPLAIN") lab("EXPLAIN PLAN", t.p);
      else ora(900, `invalid SQL statement: ${v} is not an Oracle SQL command`, t.p);
    }
    this.end(); return s;
  }
  tgt() { const p = this.c.p; if (this.op("(") && ["SELECT", "WITH"].includes(this.pk().v)) { this.i++; const q = this.query(); this.nop(")"); return { q, n: "", p, a: this.alias() }; } return { n: this.oname(), p, a: this.alias() }; }
  vals() { this.nop("("); const l = this.list(() => this.eat("DEFAULT") ? { k: "def" } : this.expr()); this.nop(")"); return l; }
  into() { this.need("INTO", 925, "missing INTO keyword"); const t = this.tgt(), r = { t, p: t.p }; if (this.op("(") && !["SELECT", "WITH"].includes(this.pk().v)) r.cols = this.cols(); return r; }
  ins() {
    this.i++; const first = this.is("FIRST");
    if (first || this.is("ALL")) {
      this.i++; const s = { k: "insall", first, br: [] }, group = () => { const l = []; while (this.is("INTO")) { const x = this.into(); if (this.eat("VALUES")) x.v = this.vals(); l.push(x); } if (!l.length) ora(925, "missing INTO keyword", this.c.p); return l; };
      if (this.is("WHEN")) { while (this.eat("WHEN")) { const c = this.expr(); this.need("THEN"); s.br.push({ c, l: group() }); } if (this.eat("ELSE")) s.br.push({ el: 1, l: group() }); } else { if (first) ora(905, "missing keyword (expected WHEN)", this.c.p); s.br.push({ l: group() }); }
      s.q = this.query(); return s;
    }
    const s = { k: "ins", ...this.into() }; if (this.eat("VALUES")) s.rows = this.list(() => this.vals()); else if (this.isq() || this.op("(")) s.q = this.query(); else ora(926, "missing VALUES keyword", this.c.p); return s;
  }
  sets() { return this.list(() => { const p = this.c.p; if (this.op("(")) { const cs = this.cols(); this.nop("="); this.nop("("); const q = this.query(); this.nop(")"); return { cs, q, p }; } let c = this.cn(); if (this.eop(".")) c = this.cn(); this.nop("="); return { c, e: this.eat("DEFAULT") ? { k: "def" } : this.expr(), p }; }); }
  upd() { this.i++; const s = { k: "upd", t: this.tgt() }; this.need("SET", 971, "missing SET keyword"); s.s = this.sets(); if (this.eat("FROM")) s.fr = this.list(() => this.fromItem()); if (this.eat("WHERE")) s.wh = this.expr(); return s; }
  del() { this.i++; if (this.op("*")) ora(903, "invalid table name: DELETE removes whole rows, so it takes no *", this.c.p); this.eat("FROM"); const s = { k: "del", t: this.tgt() }; if (this.eat("WHERE")) s.wh = this.expr(); return s; }
  merge() {
    this.i++; this.need("INTO", 925, "missing INTO keyword"); const s = { k: "merge", t: this.tgt() }; this.need("USING"); s.src = this.tableRef(); this.need("ON", 969, "missing ON keyword"); if (!this.op("(")) ora(906, "missing left parenthesis: the MERGE ON condition goes in parentheses", this.c.p); s.on = this.expr();
    while (this.eat("WHEN")) { const n = this.eat("NOT"); this.need("MATCHED"); this.need("THEN"); if (!n) { this.need("UPDATE"); this.need("SET", 971, "missing SET keyword"); s.up = { s: this.sets() }; if (this.eat("WHERE")) s.up.wh = this.expr(); if (this.eat("DELETE")) { this.need("WHERE"); s.up.del = this.expr(); } } else { this.need("INSERT"); s.in = { cols: this.op("(") ? this.cols() : null }; this.need("VALUES", 926, "missing VALUES keyword"); s.in.v = this.vals(); if (this.eat("WHERE")) s.in.wh = this.expr(); } }
    if (!s.up && !s.in) ora(905, "missing keyword (expected WHEN)", this.c.p); return s;
  }
  ifx(not) { if (this.eat("IF")) { if (not) this.need("NOT"); this.need("EXISTS"); return true; } return false; }
  create() {
    this.i++; const rep = this.eat("OR") ? (this.need("REPLACE"), true) : false; if (this.eat("NO")) this.need("FORCE"); const force = this.eat("FORCE");
    if (this.any("GLOBAL", "PRIVATE")) { const k = this.c.v[0]; this.i++; this.need("TEMPORARY"); this.need("TABLE"); return this.ctable(k); }
    if (this.eat("TABLE")) return this.ctable();
    if (this.eat("VIEW")) { const s = { k: "cview", ine: this.ifx(1), n: this.name(999, "invalid view name"), cols: this.op("(") ? this.cols() : null, rep, force }; this.need("AS"); const a = this.c.p; s.q = this.query(); s.text = this.s.slice(a, this.pk(-1).e); if (this.eat("WITH")) { if (this.eat("READ")) { this.need("ONLY"); s.ro = true; } else { this.need("CHECK"); this.need("OPTION"); s.chk = true; } if (this.eat("CONSTRAINT")) this.i++; } return s; }
    if (this.eat("SEQUENCE")) return { k: "cseq", ine: this.ifx(1), n: this.name(), o: this.seqopt() };
    const uq = this.eat("UNIQUE"); this.eat("BITMAP");
    if (this.eat("INDEX")) { const s = { k: "cidx", uq, ine: this.ifx(1), n: this.name(953, "missing or invalid index name") }; this.need("ON", 969, "missing ON keyword"); s.t = this.oname(); this.nop("("); s.ex = this.list(() => { const a = this.c.p, e = this.expr(), x = this.s.slice(a, this.pk(-1).e).toUpperCase(); if (!this.eat("ASC")) this.eat("DESC"); return { e, s: x }; }); this.nop(")"); while (this.any("INVISIBLE", "VISIBLE", "ONLINE")) { if (this.c.v === "INVISIBLE") s.inv = true; this.i++; } return s; }
    if (this.is("MATERIALIZED")) lab("materialized views", this.c.p); if (this.any("CLUSTER", "DATABASE", "TABLESPACE", "PROFILE", "DOMAIN", "CONTEXT", "PROPERTY")) lab(`CREATE ${this.c.v}`, this.c.p);
    const pub = this.eat("PUBLIC"); if (this.eat("SYNONYM")) { const s = { k: "csyn", ine: this.ifx(1), n: this.name(), pub, rep }; this.need("FOR"); s.t = this.oname(); return s; }
    if (this.eat("USER")) { const n = this.name(1935, "missing user or role name"); if (!this.any("IDENTIFIED", "NO")) ora(922, "missing or invalid option: CREATE USER needs IDENTIFIED BY", this.c.p); this.skip(); return { k: "role", n, u: 1 }; }
    if (this.eat("ROLE")) return { k: "role", n: this.name(1937, "missing or invalid role name") };
    if (this.any("PROCEDURE", "FUNCTION", "PACKAGE", "TRIGGER", "TYPE")) lab("PL/SQL objects", this.c.p);
    if (this.is("DIRECTORY")) { this.skip(); return { k: "ok", m: "Directory created (the lab doesn't use it)." }; }
    ora(901, "invalid CREATE command", this.c.p);
  }
  seqopt() {
    const o = {}, num = () => { const g = this.eop("-"), t = this.c; if (t.t !== "num") ora(1722, "a number is required here", t.p); this.i++; return g ? -t.v : t.v; };
    for (; ;) {
      if (this.eat("START")) { this.need("WITH"); o.start = num(); } else if (this.eat("INCREMENT")) { this.need("BY"); o.inc = num(); if (!o.inc) ora(4002, "INCREMENT must be a nonzero integer", this.c.p); } else if (this.eat("MAXVALUE")) o.max = num(); else if (this.eat("MINVALUE")) o.min = num(); else if (this.eat("NOMAXVALUE")) o.max = 1e28; else if (this.eat("NOMINVALUE")) o.min = 1;
      else if (this.eat("CYCLE")) o.cyc = true; else if (this.eat("NOCYCLE")) o.cyc = false; else if (this.eat("CACHE")) o.cache = num(); else if (this.eat("NOCACHE")) o.cache = 0; else if (this.eat("RESTART")) o.restart = true; else if (!this.eat("ORDER") && !this.eat("NOORDER")) return o;
    }
  }
  cons(col) { // column-level when col is given
    const p = this.c.p, n = this.eat("CONSTRAINT") ? this.name(2250, "missing or invalid constraint name") : null; let c;
    if (col && this.eat("NOT")) { this.need("NULL"); c = { ty: "N", cols: [col] }; } else if (col && this.eat("NULL")) c = { ty: "null" };
    else if (this.eat("PRIMARY")) { this.need("KEY"); c = { ty: "P", cols: col ? [col] : this.cols() }; } else if (this.eat("UNIQUE")) c = { ty: "U", cols: col ? [col] : this.cols() };
    else if (this.eat("CHECK")) { const a = this.c.p; this.nop("("); const e = this.expr(); this.nop(")"); c = { ty: "C", e, text: this.s.slice(a + 1, this.pk(-1).p).trim() }; }
    else if ((col && this.is("REFERENCES")) || (!col && this.is("FOREIGN"))) { let cs = [col]; if (this.eat("FOREIGN")) { this.need("KEY"); cs = this.cols(); } this.need("REFERENCES"); c = { ty: "R", cols: cs, rt: this.oname() }; if (this.op("(")) c.rc = this.cols(); if (this.eat("ON")) { if (this.is("UPDATE")) ora(905, "missing keyword: Oracle has no ON UPDATE action", this.c.p); this.need("DELETE"); if (this.eat("CASCADE")) c.od = "CASCADE"; else { this.need("SET"); this.need("NULL"); c.od = "SET NULL"; } } }
    else if (n !== null) { if (!col && this.is("NOT")) ora(904, ": invalid identifier. NOT NULL can only be declared at column level", this.c.p); ora(905, "missing keyword", this.c.p); } else return null;
    for (; ;) { if (this.eat("DISABLE")) c.dis = true; else if (this.any("ENABLE", "NOVALIDATE", "VALIDATE", "DEFERRABLE")) this.i++; else if (this.eat("INITIALLY")) this.i++; else break; }
    c.n = n; c.p = p; return c;
  }
  coldef(mod) {
    const p = this.c.p, n = this.cn(), c = { n, cs: [], p };
    if (this.c.t === "id" && !this.any("DEFAULT", "NOT", "NULL", "CONSTRAINT", "PRIMARY", "UNIQUE", "CHECK", "REFERENCES", "INVISIBLE", "VISIBLE", "GENERATED")) c.ty = this.type(); else if (!mod && !this.any("GENERATED", "REFERENCES")) ora(2263, "need to specify the datatype for this column", p);
    if (this.any("AUTO_INCREMENT", "IDENTITY")) ora(907, `missing right parenthesis. Oracle uses GENERATED ALWAYS AS IDENTITY, not ${this.c.v}`, this.c.p);
    for (; ;) {
      if (this.eat("DEFAULT")) { if (this.eat("ON")) { this.need("NULL"); c.don = true; } const a = this.c.p; c.def = this.add(); c.deft = this.s.slice(a, this.pk(-1).e); }
      else if (this.eat("GENERATED")) { if (this.eat("ALWAYS")) c.ga = true; else { this.need("BY"); this.need("DEFAULT"); if (this.eat("ON")) this.need("NULL"); } this.need("AS"); if (this.eop("(")) { c.virt = this.expr(); this.nop(")"); this.eat("VIRTUAL"); c.ga = false; } else { this.need("IDENTITY"); c.idn = {}; if (this.eop("(")) { c.idn = this.seqopt(); this.nop(")"); } } }
      else if (this.eat("INVISIBLE")) c.inv = true; else if (this.eat("VISIBLE")) c.inv = false;
      else { const k = this.cons(n); if (!k) return c; if (k.ty === "null") c.nul = true; else c.cs.push(k); }
    }
  }
  ctable(tmp) {
    const s = { k: "ctab", ine: this.ifx(1), p: this.c.p, n: this.name(), cols: [], cs: [], tmp };
    if (this.eop("(")) { this.list(() => { if (this.any("CONSTRAINT", "PRIMARY", "UNIQUE", "CHECK", "FOREIGN")) s.cs.push(this.cons()); else if ([",", ")"].includes(this.pk().v) && this.pk().t === "op") s.cols.push({ n: this.cn(), cs: [], p: this.pk(-1).p }); else s.cols.push(this.coldef()); }); this.nop(")"); }
    if (this.eat("ORGANIZATION") && this.is("EXTERNAL")) lab("external tables, which need files on a database server", this.c.p);
    if (this.eat("ON")) { this.need("COMMIT"); s.oc = this.c.v; this.i++; if (!this.eat("DEFINITION")) this.need("ROWS"); }
    if (this.eat("AS")) s.q = this.query(); else { if (!s.cols.length) ora(906, "missing left parenthesis", this.c.p); const b = s.cols.find(c => !c.ty && !c.virt && !c.cs.some(k => k.ty === "R")); if (b) ora(2263, "need to specify the datatype for this column", b.p); }
    return s;
  }
  drop() { this.i++; const pub = this.eat("PUBLIC"), k = this.any("TABLE", "VIEW", "SEQUENCE", "INDEX", "SYNONYM", "ROLE", "USER"); if (!k) ora(950, "invalid DROP option", this.c.p); this.i++; const s = { k: "drop", o: k, ife: this.ifx(0), n: this.oname(), pub }; if (this.eat("CASCADE")) { this.eat("CONSTRAINTS"); s.cas = true; } s.purge = this.eat("PURGE"); return s; }
  alter() {
    this.i++; if (this.any("SESSION", "USER", "VIEW", "SYSTEM")) { this.skip(); return { k: "ok", m: "Accepted (no effect in the lab)." }; }
    if (this.eat("SEQUENCE")) { const n = this.oname(), o = this.seqopt(); if ("start" in o && !o.restart) ora(2283, "cannot alter starting sequence number", this.c.p); return { k: "aseq", n, o }; }
    if (this.eat("INDEX")) { const n = this.oname(), v = this.c.v; this.i++; if (v === "RENAME") { this.need("TO"); return { k: "aidx", n, ren: this.name() }; } return { k: "aidx", n, v }; }
    this.need("TABLE", 940, "invalid ALTER command"); const s = { k: "atab", n: this.oname(), ops: [] }, put = x => s.ops.push(x), list = f => { if (this.eop("(")) { this.list(f); this.nop(")"); } else f(); }, one = () => this.eat("COLUMN") ? (this.op("(") ? this.cols() : [this.cn()]) : this.cols(), cas = () => this.eat("CASCADE") && (this.eat("CONSTRAINTS"), true);
    while (this.c.t !== "eof") {
      if (this.eat("ADD")) { if (this.is("COLUMN")) ora(904, ": invalid identifier. Oracle writes ADD (col type), without the word COLUMN", this.c.p); list(() => this.any("CONSTRAINT", "PRIMARY", "UNIQUE", "CHECK", "FOREIGN") ? put({ o: "addc", c: this.cons() }) : put({ o: "add", c: this.coldef() })); }
      else if (this.eat("MODIFY")) list(() => put({ o: "mod", c: this.coldef(true) }));
      else if (this.eat("DROP")) { if (this.eat("CONSTRAINT")) put({ o: "dropc", n: this.name(), cas: cas() }); else if (this.eat("PRIMARY")) { this.need("KEY"); put({ o: "dropc", pk: 1, cas: cas() }); } else if (this.eat("UNUSED")) { this.need("COLUMNS"); put({ o: "dropun" }); } else if (!this.is("COLUMN") && !this.op("(")) ora(905, "missing keyword (expected COLUMN)", this.c.p); else put({ o: "dropcol", l: one(), cas: cas() }); }
      else if (this.eat("SET")) { this.need("UNUSED"); put({ o: "unused", l: one(), cas: cas() }); }
      else if (this.eat("RENAME")) { const o = this.eat("COLUMN") ? "renc" : this.eat("CONSTRAINT") ? "renk" : "ren", a = o === "ren" ? null : this.name(); this.need("TO"); put({ o, a, b: this.name() }); }
      else if (this.any("DISABLE", "ENABLE")) { const o = this.c.v === "DISABLE" ? "dis" : "en"; this.i++; if (this.eat("PRIMARY")) { this.need("KEY"); put({ o, pk: 1, cas: cas() }); } else { this.need("CONSTRAINT"); put({ o, n: this.name(), cas: cas() }); } }
      else if (this.eat("READ")) { const ro = this.eat("ONLY"); if (!ro) this.need("WRITE"); put({ o: "ro", v: ro }); } else ora(1735, "invalid ALTER TABLE option", this.c.p);
    }
    if (!s.ops.length) ora(1735, "invalid ALTER TABLE option", this.c.p); return s;
  }
  grant() {
    const v = this.c.v, to = v === "GRANT" ? "TO" : "FROM"; this.i++; const s = { k: "grant", v, p: this.c.p, pr: [], to: [] }; let cur = [];
    while (!this.is("ON") && !this.is(to) && this.c.t !== "eof") { if (this.op(",")) { s.pr.push(cur.join(" ")); cur = []; } else if (this.op("(")) while (!this.op(")") && this.c.t !== "eof") this.i++; else cur.push(this.c.v); this.i++; } s.pr.push(cur.join(" "));
    if (this.eat("ON")) s.on = this.oname(); this.need(to); s.to = this.list(() => { if (this.c.t !== "id") ora(987, "missing or invalid username(s)", this.c.p); this.i++; return this.pk(-1).v; });
    if (this.eat("WITH")) { if (this.eat("ADMIN")) s.adm = 1; else { this.need("GRANT"); s.gro = 1; } this.need("OPTION"); } if (this.eat("CASCADE")) this.need("CONSTRAINTS"); return s;
  }
}
Object.assign(OL, { lex, split, P, AGG, WIN, RES, PAIR });
}
