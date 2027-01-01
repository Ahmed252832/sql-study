/* Oracle-flavoured practice engine, part 3: binding, queries, DML, DDL. */
{
const { Ora, Lab, ora, lab, DT, IV, DAY, norm, roundN, tzName, TN, tyOf, badType, toStr: S, toNum: N, toDate, conv, cmp, vkey, rkey, addMonths, trimf, FN, FOREIGN, P, split, WIN, PAIR } = OL;
const DEFV = { def: 1 }, dt = t => t === "D" || t === "T", first = a => a.find(Boolean), esc = c => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const uniqRows = l => { const m = new Map(); l.forEach(r => { const q = rkey(r); if (!m.has(q)) m.set(q, r); }); return [...m.values()]; };
class Rel { constructor(cols, rows) { this.cols = cols; this.rows = rows; } } // cols: {t, n, ty, hid, used, inv}

/* visit expression nodes, without entering subqueries */
function kids(e) {
  switch (e.k) {
    case "and": case "or": case "cmp": case "bin": return [e.l, e.r]; case "like": return [e.l, e.r, e.esc];
    case "in": case "quant": return [e.l, ...(e.r.l || [])]; case "btw": return [e.e, e.a, e.b]; case "trim": return [e.c, e.e];
    case "not": case "isnull": case "isbool": case "neg": case "par": case "cast": case "extract": return [e.e];
    case "fn": case "grouping": return e.a; case "win": return [...e.a, ...e.pb, ...(e.ob || []).map(o => o.e), ...(e.o || []).map(o => o.e)]; case "prior": case "croot": case "cpath": return [e.e]; case "agg": return [...e.a, ...(e.o || []).map(o => o.e), ...(e.kp ? e.kp.o.map(o => o.e) : [])]; case "row": return e.l; case "case": return [e.e, ...e.w.flat(), e.el]; default: return [];
  }
}
function walk(e, f) { if (!e || f(e) === false) return; kids(e).forEach(x => walk(x, f)); }
const hasAgg = e => { let r = false; walk(e, x => { if (x.k === "agg") { r = true; return false; } }); return r; };
const aggDepth = e => { let m = 0; walk(e, x => { if (x.k === "agg") { m = Math.max(m, 1 + Math.max(0, ...x.a.map(aggDepth))); return false; } }); return m; };
const conj = e => !e ? [] : e.k === "and" ? [...conj(e.l), ...conj(e.r)] : e.k === "par" ? conj(e.e) : [e];
const ekey = e => JSON.stringify(e, (k, v) => k === "p" || k === "tb" || k === "gk" ? undefined : v && v.k === "par" ? v.e : v);
function ordcmp(a, b, o) { for (let i = 0; i < o.length; i++) { const x = a[i], y = b[i]; if (x === null && y === null) continue; if (x === null) return o[i].nf ? -1 : 1; if (y === null) return o[i].nf ? 1 : -1; const c = cmp(x, y); if (c) return o[i].d ? -c : c; } return 0; }

class DB {
  constructor(set = "hr") { this.set = set; this.reset(); }
  reset() { for (const k of ["T", "V", "Q", "I", "Y"]) this[k] = new Map(); this.bin = []; this.roles = new Set(); this.grants = []; this.def = {}; this.sn = 11000; this.sp = []; const r = this.script(OL.SEEDS ? OL.SEEDS[this.set] : OL.seed); const e = r.find(x => x.kind === "err"); if (e) throw new Error("seed: " + e.msg); this.commit(); }
  commit() { this.T.forEach(t => { if (t.tmp && t.oc !== "PRESERVE") t.rows = []; }); this.sp = []; this.base = this.snap(); this.dirty = false; }
  snap() { return [...this.T.values()].map(t => [t, t.rows]); }
  restore(s) { s.forEach(([t, r]) => { t.rows = r; }); }
  tick(n = 1) { this.ops += n; if (this.ops > 5e6) throw new Lab("This query does too much work for the lab. Check for a missing join condition, which makes a Cartesian product."); }
  step(c, n, cols, rows, x) { const v = cols.map((k, i) => k.hid || k.inv ? -1 : i).filter(i => i >= 0); this.tr.steps.push({ c, n, cols: v.map(i => cols[i]), rows: rows.slice(0, 50).map(r => v.map(i => r[i])), ...x }); this.tr.ref = rows; }
  /* for the 3D view: the rows of a source table, and the position of each row in an earlier list */
  plain(R) { const v = R.cols.map((k, i) => k.hid || k.inv ? -1 : i).filter(i => i >= 0); return { name: [...new Set(v.map(i => R.cols[i].t).filter(Boolean))].join(" + "), cols: v.map(i => R.cols[i]), n: R.rows.length, rows: R.rows.slice(0, 50).map(r => v.map(i => r[i])) }; }
  was(now, old) { const m = new Map(old.map((r, i) => [r, i])); return now.slice(0, 50).map(r => m.has(r) ? [m.get(r)] : []); }
  both(rows, L, R, off, nl, nr) { const ix = l => { const m = new Map(); l.forEach((r, i) => { const k = rkey(r); if (!m.has(k)) m.set(k, i); }); return m; }, a = ix(L.rows), b = ix(R.rows); return rows.slice(0, 50).map(r => [a.get(rkey(r.slice(off, off + nl))) ?? -1, nr ? b.get(rkey(r.slice(off + nl, off + nl + nr))) ?? -1 : -1]); }
  note(m) { if (!this.notes.includes(m)) this.notes.push(m); }
  real(n) { return !this.T.has(n) && !this.V.has(n) && this.Y.has(n) ? this.Y.get(n).t : n; }
  noTab(n, p) { ora(942, `table or view "HR"."${n}" does not exist`, p); }
  tabScope(t, a) { return { rel: new Rel(t.cols.map(c => ({ t: a || t.n, n: c.n, ty: c.ty ? c.ty.c : "N" })), null), parent: null }; }

  /* ---------- data dictionary ---------- */
  dict(n) {
    if (!/^(USER|ALL|DBA)_/.test(n) && !["ROLE_SYS_PRIVS", "ROLE_TAB_PRIVS", "DICTIONARY", "DICT", "TAB", "RECYCLEBIN"].includes(n)) return null;
    if (n === "ROLE_SYS_PRIVS") return new Rel(["ROLE", "PRIVILEGE", "ADMIN_OPTION"].map(n => ({ n, ty: "C" })), this.grants.filter(g => !g.on).map(g => [g.to, g.p, g.gro ? "YES" : "NO"])); if (n === "ROLE_TAB_PRIVS") return new Rel(["ROLE", "OWNER", "TABLE_NAME", "PRIVILEGE", "GRANTABLE"].map(n => ({ n, ty: "C" })), this.grants.filter(g => g.on).map(g => [g.to, "HR", g.on, g.p, g.gro ? "YES" : "NO"]));
    const own = /^(ALL|DBA)_/.test(n), b = n.replace(/^(USER|ALL|DBA)_/, ""), tabs = [...this.T.values()], all = m => [...m.values()], uc = tabs.flatMap(t => t.cs.map(c => [c, t])), keyed = uc.filter(([c]) => "PU".includes(c.ty) && !c.dis);
    const mk = (h, rows) => new Rel((own ? "OWNER " + h : h).split(" ").map(x => { const [q, t] = x.split(":"); return { n: q, ty: t || "C" }; }), own ? rows.map(r => ["HR", ...r]) : rows);
    switch (b) {
      case "TABLES": return mk("TABLE_NAME NUM_ROWS:N TEMPORARY READ_ONLY", tabs.map(t => [t.n, t.rows.length, t.tmp ? "Y" : "N", t.ro ? "YES" : "NO"]));
      case "TAB_COLUMNS": return mk("TABLE_NAME COLUMN_NAME DATA_TYPE DATA_LENGTH:N DATA_PRECISION:N DATA_SCALE:N NULLABLE COLUMN_ID:N DATA_DEFAULT", tabs.flatMap(t => t.cols.map((c, i) => [t.n, c.n, c.ty.n, c.ty.c === "C" ? c.ty.pr || 4000 : c.ty.c === "D" ? 7 : 22, c.ty.c === "N" ? c.ty.pr ?? null : null, c.ty.c === "N" ? c.ty.sc ?? null : null, this.nn(t, c.n) ? "N" : "Y", i + 1, c.deft || null])));
      case "CONSTRAINTS": return mk("CONSTRAINT_NAME CONSTRAINT_TYPE TABLE_NAME SEARCH_CONDITION R_CONSTRAINT_NAME DELETE_RULE STATUS", uc.map(([c, t]) => [c.n, c.ty === "N" ? "C" : c.ty, t.n, c.ty === "N" ? `"${c.cols[0]}" IS NOT NULL` : c.text || null, c.ty === "R" ? (this.T.get(c.rt).cs.find(k => "PU".includes(k.ty) && k.cols.join() === c.rc.join()) || {}).n || null : null, c.ty === "R" ? c.od || "NO ACTION" : null, c.dis ? "DISABLED" : "ENABLED"]));
      case "CONS_COLUMNS": return mk("CONSTRAINT_NAME TABLE_NAME COLUMN_NAME POSITION:N", uc.flatMap(([c, t]) => (c.cols || []).map((x, i) => [c.n, t.n, x, c.ty === "N" ? null : i + 1])));
      case "INDEXES": return mk("INDEX_NAME TABLE_NAME UNIQUENESS INDEX_TYPE VISIBILITY", [...keyed.map(([c, t]) => [c.n, t.n, "UNIQUE", "NORMAL", "VISIBLE"]), ...all(this.I).map(i => [i.n, i.t, i.uq ? "UNIQUE" : "NONUNIQUE", i.ex.some(x => x.e.k !== "col") ? "FUNCTION-BASED NORMAL" : "NORMAL", i.inv ? "INVISIBLE" : "VISIBLE"])]);
      case "IND_COLUMNS": return mk("INDEX_NAME TABLE_NAME COLUMN_NAME COLUMN_POSITION:N", [...keyed.flatMap(([c, t]) => c.cols.map((x, i) => [c.n, t.n, x, i + 1])), ...all(this.I).flatMap(i => i.ex.map((x, j) => [i.n, i.t, x.s, j + 1]))]);
      case "SEQUENCES": return mk("SEQUENCE_NAME MIN_VALUE:N MAX_VALUE:N INCREMENT_BY:N CYCLE_FLAG CACHE_SIZE:N LAST_NUMBER:N", all(this.Q).map(s => [s.n, s.min, s.max, s.inc, s.cyc ? "Y" : "N", s.cache, s.next]));
      case "VIEWS": return mk("VIEW_NAME TEXT_LENGTH:N TEXT READ_ONLY", all(this.V).map(v => [v.n, v.text.length, v.text, v.ro ? "Y" : "N"]));
      case "SYNONYMS": return mk("SYNONYM_NAME TABLE_OWNER TABLE_NAME", all(this.Y).filter(y => !y.pub || own).map(y => [y.n, "HR", y.t]));
      case "OBJECTS": return mk("OBJECT_NAME OBJECT_TYPE STATUS", [["TABLE", this.T], ["VIEW", this.V], ["SEQUENCE", this.Q], ["INDEX", this.I], ["SYNONYM", this.Y]].flatMap(([k, m]) => all(m).map(o => [o.n, k, "VALID"])));
      case "TAB_PRIVS": case "TAB_PRIVS_MADE": return mk("GRANTEE TABLE_NAME PRIVILEGE GRANTABLE", this.grants.filter(g => g.on).map(g => [g.to, g.on, g.p, g.gro ? "YES" : "NO"]));
      case "ROLE_PRIVS": case "SYS_PRIVS": if (!own && b === "SYS_PRIVS") return new Rel(["USERNAME", "PRIVILEGE", "ADMIN_OPTION"].map(n => ({ n, ty: "C" })), ["CREATE SESSION", "CREATE TABLE", "CREATE VIEW", "CREATE SEQUENCE", "CREATE SYNONYM"].map(p => ["HR", p, "NO"])); break;
      case "RECYCLEBIN": return mk("ORIGINAL_NAME TYPE", this.bin.map(x => [x.t.n, "TABLE"]));
      case "TAB": return mk("TNAME TABTYPE", [...tabs.map(t => [t.n, "TABLE"]), ...all(this.V).map(v => [v.n, "VIEW"])]);
      case "DICTIONARY": case "DICT": return mk("TABLE_NAME COMMENTS", "TABLES TAB_COLUMNS CONSTRAINTS CONS_COLUMNS INDEXES IND_COLUMNS SEQUENCES VIEWS SYNONYMS OBJECTS TAB_PRIVS".split(" ").flatMap(x => ["USER_", "ALL_", "DBA_"].map(q => [q + x, "Dictionary view"])));
    }
    lab(`the dictionary view ${n}`);
  }
  nn(t, n) { return t.cs.some(k => "NP".includes(k.ty) && k.cols.includes(n)); }

  rowid(r) { this.rids = this.rids || new WeakMap(); if (!this.rids.has(r)) this.rids.set(r, "AAAHRAAAFAAAA" + (this.ridn = (this.ridn || 46655) + 1).toString(36).toUpperCase().padStart(5, "0")); return this.rids.get(r); }

  /* ---------- FROM ---------- */
  source(r, sc) {
    let rel;
    if (r.k === "sub") rel = this.query(r.q, sc);
    else if (r.k === "pivot" || r.k === "unpivot") rel = this[r.k](r, sc);
    else if (r.k === "vals") { const e0 = { parent: sc }; r.rows.forEach(l => { if (l.length !== r.cols.length) ora(l.length > r.cols.length ? 913 : 947, l.length > r.cols.length ? "too many values" : "not enough values", r.p); l.forEach(e => this.bind(e, e0, "SELECT")); }); rel = new Rel(r.cols.map((n, i) => ({ n, ty: r.rows.map(l => this.ty(l[i])).find(Boolean) || null })), r.rows.map(l => l.map(e => this.ev(e, e0)))); }
    else {
      for (let s = sc; s && !rel; s = s.parent) if (s.cte && s.cte[r.n]) rel = s.cte[r.n];
      if (!rel) { const n = this.real(r.n), t = this.T.get(n), v = this.V.get(n); rel = t && this.rid ? new Rel([...t.cols.map(c => ({ n: c.n, ty: c.ty.c, inv: c.inv })), { n: "ROWID", ty: "C", inv: 1 }], t.rows.map(x => [...x, this.rowid(x)])) : t ? new Rel(t.cols.map(c => ({ n: c.n, ty: c.ty.c, inv: c.inv })), t.rows) : v ? (q => new Rel(q.cols.map((c, i) => ({ n: v.cols[i], ty: c.ty })), q.rows))(this.query(new P(v.text).query(), null)) : n === "DUAL" ? new Rel([{ n: "DUMMY", ty: "C" }], [["X"]]) : this.dict(n) || this.noTab(r.n, r.p); }
    }
    const t = r.a || (r.k === "tab" ? r.n : null); return new Rel(rel.cols.map(c => ({ t, n: c.n, ty: c.ty, inv: c.inv })), rel.rows);
  }
  pivot(r, sc) {
    const S0 = this.source(r.src, sc), s = { rel: S0, parent: sc }, fi = S0.cols.findIndex(c => c.n === r.f); if (fi < 0) ora(904, `"${r.f}": invalid identifier`, r.p); const used = new Set([fi]); r.ag.forEach(([e]) => { this.bind(e, s, "SELECT"); walk(e, x => { if (x.k === "col" && x.r.up === 0) used.add(x.r.i); }); });
    const keep = S0.cols.map((_, i) => i).filter(i => !used.has(i) && !S0.cols[i].hid), vs = r.l.map(([e, n]) => { this.bind(e, { parent: sc }, "SELECT"); return [this.ev(e, { parent: sc }), n]; }), g = new Map(); S0.rows.forEach(x => { this.tick(); const k = rkey(keep.map(i => x[i])); g.has(k) ? g.get(k).push(x) : g.set(k, [x]); }); if (!keep.length && !g.size) g.set("", []);
    return new Rel([...keep.map(i => S0.cols[i]), ...vs.flatMap(([, n]) => r.ag.map(([e, a]) => ({ n: a ? n + "_" + a : n, ty: this.ty(e) })))], [...g.values()].map(rows => [...keep.map(i => rows[0][i]), ...vs.flatMap(([v]) => { const sub = rows.filter(x => v !== null && x[fi] !== null && cmp(x[fi], v) === 0); return r.ag.map(([e]) => this.ev(e, { ...s, grp: sub, row: sub[0] || null })); })]));
  }
  unpivot(r, sc) {
    const S0 = this.source(r.src, sc), ix = r.l.map(([c]) => { const i = S0.cols.findIndex(x => x.n === c); return i < 0 ? ora(904, `"${c}": invalid identifier`, r.p) : i; }), keep = S0.cols.map((_, i) => i).filter(i => !ix.includes(i)); ix.forEach(i => { if (S0.cols[i].ty !== S0.cols[ix[0]].ty) ora(1790, "expression must have same datatype as corresponding expression", r.p); });
    return new Rel([...keep.map(i => S0.cols[i]), { n: r.f, ty: this.ty(r.l[0][1]) }, { n: r.v, ty: S0.cols[ix[0]].ty }], S0.rows.flatMap(x => ix.map((i, k) => [...keep.map(j => x[j]), r.l[k][1].v, x[i]]).filter(y => r.nulls || y[y.length - 1] !== null)));
  }
  /* CONNECT BY: walks the tree and adds hidden columns with the level, the leaf flag and the path of rows */
  tree(s, rel, sc) {
    if (s.from.length > 1) lab("CONNECT BY with several tables in FROM. Put the join in a subquery", s.p); const n = rel.cols.length, c = { rel: new Rel([...rel.cols, { n: "\u0001L", ty: "N", hid: 1 }, { n: "\u0001F", ty: "N", hid: 1 }, { n: "\u0001P", hid: 1 }], null), parent: sc.parent, cb: n, cte: sc.cte }, out = []; let pr = false; walk(s.cb, x => { if (x.k === "prior") pr = true; });
    if (s.sw) { this.bind(s.sw, c, "WHERE"); this.bool(s.sw); } this.bind(s.cb, c, "WHERE"); this.bool(s.cb); if (s.sib) s.sib.forEach(o => this.bind(o.e, c, "ORDER BY"));
    const ext = (r, l, p) => { const x = [...r, l, 1, null]; x[n + 2] = [...p, x]; x.src = r; return x; }, sort = l => { if (!s.sib) return l; const ks = new Map(l.map(x => { c.row = x; return [x, s.sib.map(o => this.ev(o.e, c))]; })); return l.sort((a, b) => ordcmp(ks.get(a), ks.get(b), s.sib)); };
    const go = x => { out.push(x); if (out.length > 20000 || x[n] > 2000) throw new Lab("This CONNECT BY makes too many rows for the lab. Check its condition."); const ch = []; rel.rows.forEach(r => { this.tick(); const y = ext(r, x[n] + 1, x[n + 2]); c.row = y; if (this.ev(s.cb, c) !== true) return; if (pr && x[n + 2].some(a => a.src === r)) { if (s.nc) return; ora(1436, "CONNECT BY loop in user data", s.cb.p); } ch.push(y); }); if (ch.length) x[n + 1] = 0; sort(ch).forEach(go); };
    sort(rel.rows.map(r => ext(r, 1, [])).filter(x => { c.row = x; return !s.sw || this.ev(s.sw, c) === true; })).forEach(go); c.rel.rows = out; return c.rel;
  }
  join(L, R, ty, on) {
    const out = [], hit = new Set(), LN = L.cols.map(() => null), RN = R.cols.map(() => null);
    for (const l of L.rows) { let m = false; R.rows.forEach((r, j) => { this.tick(); if (!on || on(l, r)) { m = true; hit.add(j); out.push(l.concat(r)); if (out.length > 2e5) this.tick(1e9); } }); if (!m && (ty === "LEFT" || ty === "FULL")) out.push(l.concat(RN)); }
    if (ty === "RIGHT" || ty === "FULL") R.rows.forEach((r, j) => { if (!hit.has(j)) out.push(LN.concat(r)); });
    return out;
  }
  from(f, sc) {
    if (f.k !== "join") return this.source(f, sc);
    if (f.r.lat) { /* LATERAL and APPLY: the right side runs once for every row on the left */
      const L = this.from(f.l, sc), s = { rel: new Rel(L.cols, null), parent: sc }, one = row => { s.row = row; return this.source(f.r, s); }, E = one(L.rows[0] || L.cols.map(() => null)), cols = [...L.cols, ...E.cols], s2 = { rel: new Rel(cols, null), parent: sc }; if (f.on) { this.bind(f.on, s2, "ON"); this.bool(f.on); }
      const rows = L.rows.flatMap(l => { this.tick(); const m = one(l).rows.map(x => l.concat(x)).filter(x => { if (!f.on) return true; s2.row = x; return this.ev(f.on, s2) === true; }); return m.length || f.ty !== "LEFT" ? m : [l.concat(E.cols.map(() => null))]; }); if (f.ty === "RIGHT" || f.ty === "FULL") ora(1799, "a lateral view can't be on this side of an outer join", f.p); return this.jstep({ ...f, ty: f.ap || f.ty }, sc, L, { rows: [] }, new Rel(cols, rows));
    }
    const L = this.from(f.l, sc), R = this.from(f.r, sc), nl = L.cols.length, cols = [...L.cols, ...R.cols]; let us = f.us;
    if (f.nat) us = L.cols.filter(c => !c.hid && c.n !== "ROWID" && R.cols.some(d => !d.hid && d.n === c.n)).map(c => c.n);
    if (us && us.length) {
      const find = (r, n) => { const h = r.cols.map((c, i) => c.n === n && !c.hid ? i : -1).filter(i => i >= 0); if (!h.length) ora(904, `"${n}": invalid identifier: USING needs the column in both tables`, f.p); if (h.length > 1) ora(918, `${n}: column ambiguously specified`, f.p); return h[0]; };
      const pr = us.map(n => [find(L, n), find(R, n)]), J = this.join(L, R, f.ty, (l, r) => pr.every(([i, j]) => l[i] !== null && r[j] !== null && cmp(l[i], r[j]) === 0)), hide = new Set(pr.flatMap(([i, j]) => [i, nl + j]));
      return this.jstep(f, sc, L, R, new Rel([...pr.map(([i], k) => ({ t: null, n: us[k], ty: L.cols[i].ty })), ...cols.map((c, i) => hide.has(i) ? { ...c, hid: 1, used: 1 } : c)], J.map(r => [...pr.map(([i, j]) => r[i] ?? r[nl + j]), ...r])));
    }
    let on; if (f.on) { const s = { rel: new Rel(cols, null), parent: sc }; this.bind(f.on, s, "ON"); this.bool(f.on); on = (l, r) => { s.row = l.concat(r); return this.ev(f.on, s) === true; }; }
    return this.jstep(f, sc, L, R, new Rel(cols, this.join(L, R, f.ty, on)));
  }
  jstep(f, sc, L, R, rel) { if (this.tr && this.tr.sc === sc) this.step((f.nat ? "NATURAL " : "") + (f.ap ? f.ap : f.ty === "INNER" ? "JOIN" : f.ty === "CROSS" ? "CROSS JOIN" : f.ty + " OUTER JOIN"), rel.rows.length, rel.cols, rel.rows, { l: L.rows.length, r: R.rows.length, link: this.tr.ref === L.rows, L: this.plain(L), R: R.cols ? this.plain(R) : null, j: this.both(rel.rows, L, R, R.cols ? rel.cols.length - L.cols.length - R.cols.length : 0, L.cols.length, R.cols?.length) }); return rel; }

  /* ---------- binding ---------- */
  res(e, sc) {
    let up = 0;
    for (let s = sc; s; s = s.parent, up++) {
      if (!s.rel) continue; const C = s.rel.cols, h = []; C.forEach((c, i) => { if (c.n === e.n && (e.tb ? c.t === e.tb : !c.hid)) h.push(i); });
      if (h.length > 1) ora(918, `${e.tb ? e.tb + "." : ""}${e.n}: column ambiguously specified${e.tb ? "" : ` - it appears in ${[...new Set(h.map(i => C[i].t).filter(Boolean))].join(" and ")}`}`, e.p);
      if (h.length) { if (C[h[0]].used) ora(25154, "column part of USING clause cannot have qualifier", e.p); return { up, i: h[0], ty: C[h[0]].ty }; }
    }
    return null;
  }
  bind(e, sc, where, al) {
    walk(e, x => {
      if (x.k === "col" && !x.r) {
        x.r = this.res(x, sc);
        if (!x.r) { if (al && !x.tb && al[x.n]) { const t = al[x.n]; Object.keys(x).forEach(k => delete x[k]); Object.assign(x, { k: "par", e: t }); return false; } ora(904, `${x.tb ? `"${x.tb}".` : ""}"${x.n}": invalid identifier${!x.tb && sc && sc.als && sc.als.includes(x.n) ? `. ${x.n} is a column alias, which the ${where} clause can't see` : ""}`, x.p); }
      }
      if (x.k === "win" && where && !["SELECT", "ORDER BY"].includes(where)) ora(30483, `window functions are not allowed here (${where}). Put the query in a subquery and filter outside`, x.p);
      if (x.k === "agg" && where && !["SELECT", "HAVING", "ORDER BY"].includes(where)) ora(934, `group function is not allowed here (${where})`, x.p);
      if (x.k === "fn") {
        const f = FN[x.n]; if (!f) { if (FOREIGN[x.n]) ora(904, `"${x.n}": invalid identifier. ${x.n} is not an Oracle function. ${FOREIGN[x.n]}`, x.p); if (/^(RANK|DENSE_RANK|ROW_NUMBER|LAG|LEAD|NTILE|GROUPING|COLLECT|JSON_\w+|XML\w+|SOUNDEX|NEW_TIME|WIDTH_BUCKET|BITAND|USERENV|SYS_\w+|TZ_OFFSET|TO_CLOB|TO_BOOLEAN|DUMP|VSIZE|LN|LOG|EXP|SIN|COS|TAN|REMAINDER|NANVL|REGEXP_INSTR|ANY_VALUE|TO_NCHAR|STANDARD_HASH|UNISTR|COMPOSE|DECOMPOSE|REGR_\w+|NLS_\w+|CUBE_\w+|CON_\w+|ORA_\w+|VECTOR\w*|POWERMULTISET|CARDINALITY|SCN_TO_TIMESTAMP|DEPTH|PATH|RAWTOHEX|HEXTORAW|CHARTOROWID|ORA_HASH)$/.test(x.n)) lab(`the function ${x.n}`, x.p); ora(904, `"${x.n}": invalid identifier. The lab doesn't know a function with this name`, x.p); }
        if (!f[1] && !x.np) ora(923, `${x.n} takes no parentheses`, x.p); if (x.a.length < f[0]) ora(938, `not enough arguments for function ${x.n}`, x.p); if (x.a.length > f[1]) ora(939, `too many arguments for function ${x.n}`, x.p);
      }
      if (x.k === "seq" && ["WHERE", "ON", "GROUP BY", "HAVING", "ORDER BY"].includes(where)) ora(2287, "sequence number not allowed here", x.p);
    });
  }
  ty(e) {
    switch (e.k) {
      case "lit": return tyOf(e.v); case "par": return this.ty(e.e); case "col": return e.r ? e.r.ty : null; case "rownum": case "seq": case "extract": case "level": case "leaf": case "grouping": return "N"; case "prior": case "croot": return this.ty(e.e); case "cpath": return "C"; case "win": return /^(LAG|LEAD|FIRST_VALUE|LAST_VALUE|NTH_VALUE)$/.test(e.n) ? this.ty(e.a[0]) : WIN.has(e.n) ? "N" : this.ty({ ...e, k: "agg" }); case "neg": { const t = this.ty(e.e); return t === "Y" || t === "S" ? t : "N"; }
      case "bin": {
        if (e.op === "||") return "C"; const a = this.ty(e.l), b = this.ty(e.r);
        if (dt(a) && dt(b)) { if (e.op === "+") ora(975, "date + date not allowed", e.p); if (e.op !== "-") badType(a, "NUMBER", e.p); return a === "T" || b === "T" ? "S" : "N"; }
        if (dt(a) || dt(b)) { if ("*/".includes(e.op)) badType(dt(a) ? a : b, "NUMBER", e.p); const o = dt(a) ? b : a; return o === "Y" || o === "S" ? (dt(a) ? a : b) : "D"; }
        return [a, b].find(t => t === "Y" || t === "S") || "N";
      }
      case "fn": { const f = FN[e.n], t = e.a.map(x => this.ty(x)); if (e.n === "COALESCE") this.same(t, e.a); return typeof f[2] === "function" ? f[2](t) || null : f[2]; }
      case "agg": { const t = e.a[0] ? this.ty(e.a[0]) : null; if (e.n === "COUNT") return "N"; if (e.n === "LISTAGG") return "C"; if (/^(MIN|MAX|ANY_VALUE|STATS_MODE|PERCENTILE_DISC)$/.test(e.n)) return t; if (dt(t)) badType(t, "NUMBER", e.p); return "N"; }
      case "case": { const l = [...e.w.map(w => w[1]), ...(e.el ? [e.el] : [])], t = l.map(x => this.ty(x)); this.same(t, l); return first(t) || null; }
      case "cast": return e.ty.c; case "trim": return "C"; case "scalar": return e.q.ty0 || null; case "row": case "def": return null; default: return "B";
    }
  }
  same(t, l) { const f = first(t); t.forEach((x, i) => { if (x && x !== f && !(dt(x) && dt(f))) badType(x, TN[f], l[i].p); }); }
  bool(e) { const u = e.k === "par" ? e.e : e; if (u.k === "and" || u.k === "or") { this.bool(u.l); this.bool(u.r); return; } if (u.k === "not") return this.bool(u.e); const t = this.ty(u); if (t !== "B" && t !== null) ora(920, "invalid relational operator", u.p); kids(u).forEach(x => x && this.ty(x)); }

  /* ---------- evaluation ---------- */
  at(p, f) { try { return f(); } catch (x) { if ((x.code || x.lab) && x.pos === undefined) x.pos = p; throw x; } }
  cmpv(op, a, b, p) { if (a === null || b === null) return null; const c = this.at(p, () => cmp(a, b)); return op === "=" ? c === 0 : op === "<>" ? c !== 0 : op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0; }
  evr(e, sc) { return e.k === "row" ? e.l.map(x => this.ev(x, sc)) : [this.ev(e, sc)]; }
  roweq(a, b, p) { let n = false; for (let i = 0; i < a.length; i++) { const q = this.cmpv("=", a[i], b[i], p); if (q === false) return false; if (q === null) n = true; } return n ? null : true; }
  width(q, n, p) { if (q.cols.length > n) ora(913, "too many values", p); if (q.cols.length < n) ora(947, "not enough values", p); }
  sub(q, sc, n, p) { const r = this.query(q, sc); this.width(r, n, p); if (r.rows.length > 1) ora(1427, "single-row subquery returns more than one row", p); return r.rows[0] || Array(n).fill(null); }
  hier(sc, p) { let s = sc; while (s && s.cb === undefined) s = s.parent; return s || ora(1788, "CONNECT BY clause required in this query block", p); }
  ev(e, sc) {
    if (e.gk && sc.off && sc.off.has(e.gk)) return null;
    switch (e.k) {
      case "lit": return e.v; case "par": return this.ev(e.e, sc);
      case "col": { let s = sc, u = e.r.up; while (u--) s = s.parent; return s.row ? s.row[e.r.i] ?? null : null; }
      case "and": { const a = this.ev(e.l, sc); if (a === false) return false; const b = this.ev(e.r, sc); return b === false ? false : a === null || b === null ? null : true; }
      case "or": { const a = this.ev(e.l, sc); if (a === true) return true; const b = this.ev(e.r, sc); return b === true ? true : a === null || b === null ? null : false; }
      case "not": { const a = this.ev(e.e, sc); return a === null ? null : !a; }
      case "cmp": { if (e.l.k !== "row") return this.cmpv(e.op, this.ev(e.l, sc), this.ev(e.r, sc), e.p); const a = this.evr(e.l, sc), q = this.roweq(a, e.r.k === "scalar" ? this.sub(e.r.q, sc, a.length, e.p) : this.evr(e.r, sc)); return q === null ? null : e.op === "=" ? q : !q; }
      case "isnull": return (this.ev(e.e, sc) === null) !== e.n; case "isbool": return (this.ev(e.e, sc) === e.v) !== e.n;
      case "btw": { const v = this.ev(e.e, sc), a = this.cmpv(">=", v, this.ev(e.a, sc), e.p), b = this.cmpv("<=", v, this.ev(e.b, sc), e.p); return a === false || b === false ? e.n : a === null || b === null ? null : !e.n; }
      case "like": {
        const a = S(this.ev(e.l, sc)), b = S(this.ev(e.r, sc)); if (a === null || b === null) return null; const x = e.esc ? S(this.ev(e.esc, sc)) : null; let r = "";
        for (let i = 0; i < b.length; i++) { const c = b[i]; if (c === x) { const n = b[++i]; if (n !== "%" && n !== "_" && n !== x) ora(1424, "missing or illegal character following the escape character", e.p); r += esc(n); } else r += c === "%" ? "[^]*" : c === "_" ? "[^]" : esc(c); }
        return new RegExp("^" + r + "$").test(a) !== e.n;
      }
      case "in": { const L = this.evr(e.l, sc); let rows; if (e.r.q) { const q = this.query(e.r.q, sc); this.width(q, L.length, e.r.q.p); rows = q.rows; } else rows = e.r.l.map(x => this.evr(x, sc)); let nul = false; for (const r of rows) { const q = this.roweq(L, r, e.p); if (q) return !e.n; if (q === null) nul = true; } return nul ? null : e.n; }
      case "quant": { const v = this.ev(e.l, sc); let l; if (e.r.q) { const q = this.query(e.r.q, sc); this.width(q, 1, e.r.q.p); l = q.rows.map(r => r[0]); } else l = e.r.l.map(x => this.ev(x, sc)); let nul = false; for (const x of l) { const q = this.cmpv(e.op, v, x, e.p); if (q === null) nul = true; else if (q !== e.all) return q; } return nul ? null : e.all; }
      case "exists": return this.query(e.q, sc).rows.length > 0; case "scalar": return this.sub(e.q, sc, 1, e.p)[0];
      case "neg": { const v = this.ev(e.e, sc); return v === null ? null : v instanceof IV ? new IV(v.k, -v.n) : -this.at(e.p, () => N(v)) || 0; }
      case "bin": return this.arith(e, sc);
      case "case": { const v = e.e ? this.ev(e.e, sc) : null; for (const [a, b] of e.w) { const x = this.ev(a, sc); if (e.e ? this.cmpv("=", v, x, e.p) : x === true) return this.ev(b, sc); } return e.el ? this.ev(e.el, sc) : null; }
      case "fn": {
        const f = FN[e.n], a = []; for (const x of e.a) { const v = this.ev(x, sc); a.push(v); if (e.n === "COALESCE" && v !== null) return v; } if (!f[4] && a.includes(null)) return null;
        return this.at(e.p, () => { if (e.n === "NVL" && typeof a[0] === "number") return a[0] === null ? N(a[1]) : (typeof a[1] === "string" && N(a[1]), a[0]); let r = f[3](...a); if (f[4] && r !== null && /^(NVL|NVL2|DECODE)$/.test(e.n)) { const t = this.ty(e); if (t && t !== tyOf(r)) r = conv(r, t); } return r === undefined || r === "" ? null : r; });
      }
      case "agg": return this.agg(e, sc);
      case "trim": { const s = S(this.ev(e.e, sc)), c = e.c ? S(this.ev(e.c, sc)) : " "; if (s === null || c === null) return null; if (c.length > 1) ora(30001, "trim set should have only one character", e.p); return trimf(s, c, e.m !== "TRAILING", e.m !== "LEADING"); }
      case "extract": {
        const v = this.ev(e.e, sc), t = Math.trunc; if (v === null) return null; if (v instanceof IV) return { YEAR: t(v.n / 12), MONTH: v.n % 12, DAY: t(v.n / DAY), HOUR: t(v.n / 36e5) % 24, MINUTE: t(v.n / 6e4) % 60, SECOND: v.n / 1e3 % 60 }[e.u];
        if (!(v instanceof DT) || (/HOUR|MINUTE|SECOND/.test(e.u) && !v.ts)) ora(30076, "invalid extract field for extract source: a DATE only gives YEAR, MONTH and DAY", e.p); const d = new Date(v.ms);
        return { YEAR: d.getUTCFullYear(), MONTH: d.getUTCMonth() + 1, DAY: d.getUTCDate(), HOUR: d.getUTCHours(), MINUTE: d.getUTCMinutes(), SECOND: d.getUTCSeconds() }[e.u] ?? lab(`EXTRACT(${e.u})`, e.p);
      }
      case "cast": return this.fit(this.ev(e.e, sc), { n: "CAST", ty: e.ty }, null, e.p);
      case "win": { let s = sc; while (s && !s.wv) s = s.parent; return s ? s.wv.get(e) ?? null : ora(30483, "window functions are not allowed here", e.p); }
      case "grouping": return e.a.reduce((a, x) => a * 2 + (sc.off && sc.off.has(ekey(x)) ? 1 : 0), 0);
      case "level": case "leaf": { const s = this.hier(sc, e.p); return s.row ? s.row[s.cb + (e.k === "leaf" ? 1 : 0)] : null; }
      case "prior": case "croot": case "cpath": { const s = this.hier(sc, e.p), A = s.row ? s.row[s.cb + 2] : [], at = x => this.ev(e.e, { ...s, row: x }); if (e.k === "prior") return A.length > 1 ? at(A[A.length - 2]) : null; if (e.k === "croot") return at(A[0]); const q = S(this.ev(e.sep, sc)); return A.map(x => q + (S(at(x)) ?? "")).join(""); }
      case "rownum": return sc.rn || 0; case "seq": return this.seqv(e, sc); case "def": return DEFV;
    }
    ora(907, "missing right parenthesis", e.p);
  }
  arith(e, sc) {
    const a = this.ev(e.l, sc), b = this.ev(e.r, sc); if (e.op === "||") return (S(a) ?? "") + (S(b) ?? "") || null; if (a === null || b === null) return null;
    return this.at(e.p, () => {
      const da = a instanceof DT, db = b instanceof DT, s = e.op === "-" ? -1 : 1;
      if (da && db) return a.ts || b.ts ? new IV("DS", a.ms - b.ms) : norm((a.ms - b.ms) / DAY);
      if (da || db) { if (db && s < 0) badType("D", "NUMBER"); const d = da ? a : b, o = da ? b : a; if (o instanceof IV) { if (o.k === "DS") return new DT(d.ms + s * o.n, d.ts, d.tz); const r = addMonths(d, s * o.n); if (r.dd > r.last) ora(1839, "date not valid for month specified"); return new DT(r.base + (r.dd - 1) * DAY, d.ts, d.tz); } return new DT(Math.round((d.ms + s * N(o) * DAY) / 1e3) * 1e3); }
      if (a instanceof IV && b instanceof IV) { if (a.k !== b.k || "*/".includes(e.op)) badType(tyOf(b), "INTERVAL"); return new IV(a.k, a.n + s * b.n); }
      if (a instanceof IV || b instanceof IV) { if (!"*/".includes(e.op)) badType(tyOf(a instanceof IV ? a : b), "NUMBER"); const i = a instanceof IV ? a : b, k = N(a instanceof IV ? b : a); return new IV(i.k, e.op === "*" ? i.n * k : i.n / k); }
      const x = N(a), y = N(b); if (e.op === "/" && y === 0) ora(1476, "divisor is equal to zero"); return norm(e.op === "+" ? x + y : e.op === "-" ? x - y : e.op === "*" ? x * y : x / y);
    });
  }
  agg(e, sc) {
    let s = sc; while (s && !s.grp) s = s.parent; if (!s) ora(934, "group function is not allowed here", e.p);
    if (s.groups) return this.fold(e, s.groups.map(g => this.ev(e.a[0], { ...s, grp: g, row: g[0], groups: null })), "");
    if (e.star) return s.grp.length; const s2 = { ...s, grp: null, off: null }; let rows = s.grp;
    if (e.kp) { const ks = new Map(rows.map(r => { s2.row = r; return [r, e.kp.o.map(o => this.ev(o.e, s2))]; })); let b = null; rows.forEach(r => { const c = b === null ? -1 : ordcmp(ks.get(r), b, e.kp.o); if (e.kp.last ? b === null || c > 0 : c < 0) b = ks.get(r); }); rows = rows.filter(r => ordcmp(ks.get(r), b, e.kp.o) === 0); }
    if (e.o) { const ks = new Map(rows.map(r => { s2.row = r; return [r, e.o.map(o => this.ev(o.e, s2))]; })); rows = [...rows].sort((a, b) => ordcmp(ks.get(a), ks.get(b), e.o)); }
    if (PAIR.test(e.n)) return this.pair(e, rows.map(r => { s2.row = r; return [this.ev(e.a[0], s2), this.ev(e.a[1], s2)]; }));
    return this.fold(e, rows.map(r => { this.tick(); s2.row = r; return this.ev(e.a[0], s2); }), e.a[1] ? S(this.ev(e.a[1], sc)) ?? "" : "");
  }
  pair(e, l) { l = l.filter(x => x[0] !== null && x[1] !== null).map(x => x.map(N)); const n = l.length, m = i => l.reduce((a, x) => a + x[i], 0) / n, [a, b] = [m(0), m(1)], c = l.reduce((s, x) => s + (x[0] - a) * (x[1] - b), 0), v = i => l.reduce((s, x) => s + (x[i] - (i ? b : a)) ** 2, 0); if (!n || (n < 2 && e.n !== "COVAR_POP")) return null; if (e.n === "CORR") { const d = Math.sqrt(v(0) * v(1)); return d ? norm(c / d) : null; } return norm(c / (e.n === "COVAR_POP" ? n : n - 1)); }
  fold(e, vs, sep) {
    vs = vs.filter(v => v !== null); if (e.d) vs = [...new Map(vs.map(v => [vkey(v), v])).values()]; const n = vs.length; if (e.n === "COUNT") return n; if (!n) return null;
    return this.at(e.p, () => {
      if (e.n === "MIN") return vs.reduce((a, b) => cmp(a, b) <= 0 ? a : b); if (e.n === "MAX") return vs.reduce((a, b) => cmp(a, b) >= 0 ? a : b); if (e.n === "LISTAGG") return vs.map(S).join(sep); if (e.n === "ANY_VALUE") return vs[0];
      if (e.n === "STATS_MODE") { const c = new Map(); vs.forEach(v => { const k = vkey(v); c.set(k, [(c.get(k) || [0])[0] + 1, v]); }); return [...c.values()].reduce((a, b) => b[0] > a[0] ? b : a)[1]; }
      if (/^PERCENTILE/.test(e.n)) { const q = Number(sep); if (!(q >= 0 && q <= 1)) ora(30495, "The percentile value should be a number between 0 and 1."); if (e.n === "PERCENTILE_DISC") return vs[Math.max(0, Math.ceil(q * n) - 1)]; const x = vs.map(N), i = q * (n - 1), lo = Math.floor(i); return norm(x[lo] + (i - lo) * ((x[lo + 1] ?? x[lo]) - x[lo])); }
      vs = vs.map(N); const sum = norm(vs.reduce((a, b) => a + b, 0)); if (e.n === "SUM") return sum; if (e.n === "AVG") return norm(sum / n); if (e.n === "MEDIAN") { vs.sort((a, b) => a - b); return n % 2 ? vs[n >> 1] : norm((vs[n / 2 - 1] + vs[n / 2]) / 2); }
      const po = /_POP$/.test(e.n); if (/_SAMP$/.test(e.n) && n < 2) return null; const v = n < 2 ? 0 : vs.reduce((a, b) => a + (b - sum / n) ** 2, 0) / (po ? n : n - 1); return norm(/^VAR/.test(e.n) ? v : Math.sqrt(v));
    });
  }
  seqv(e, sc) {
    const n = this.real(e.n), q = this.Q.get(n) || ora(2289, `sequence (HR.${e.n}) does not exist`, e.p); if (sc && !sc.seqs) sc.seqs = {};
    if (e.f === "CURRVAL") { if (q.cur === undefined) ora(8002, `sequence ${n}.CURRVAL is not yet defined in this session`, e.p); return q.cur; }
    return n in sc.seqs ? sc.seqs[n] : sc.seqs[n] = this.nextv(q, e.p);
  }
  nextv(q, p) { let v = q.next; if (v > q.max || v < q.min) { if (!q.cyc) ora(8004, `sequence ${q.n}.NEXTVAL exceeds ${v > q.max ? "MAXVALUE" : "goes below MINVALUE"} and cannot be instantiated`, p); v = q.inc > 0 ? q.min : q.max; } q.cur = v; q.next = v + q.inc; return v; }

  /* ---------- queries ---------- */
  query(q, parent) {
    this.tick(); const sc = { parent };
    if (q.w) { sc.cte = {}; for (const w of q.w) { const r = w.cols && w.q.b.k === "set" && w.q.b.op === "UNION" && w.q.b.all && JSON.stringify(w.q.b.r).includes(`"k":"tab","n":"${w.n}"`) ? this.recur(w, sc) : this.query(w.q, sc); if (w.cols && w.cols.length !== r.cols.length) ora(32038, "number of WITH clause column names does not match number of elements in select list", w.q.p); sc.cte[w.n] = new Rel(r.cols.map((c, i) => ({ n: w.cols ? w.cols[i] : c.n, ty: c.ty })), r.rows); } }
    let r;
    if (q.b.k === "sel") r = this.select(q.b, sc, q.o);
    else {
      r = q.b.k === "set" ? this.setop(q.b, sc) : this.query(q.b, sc);
      if (q.o) {
        const ix = q.o.map(({ e }) => { let i = e.k === "lit" ? e.v - 1 : e.k === "col" ? r.cols.findIndex(c => c.n === e.n) : -1; if (e.k === "col" && i < 0) ora(904, `"${e.n}": invalid identifier. With set operators, ORDER BY sees only the first query's column names or aliases, or a position`, e.p); if (!(i >= 0 && i < r.cols.length)) ora(1785, "ORDER BY item must be the number of a SELECT-list expression", e.p); return i; });
        const old = r.rows; r.rows = [...r.rows].sort((a, b) => ordcmp(ix.map(i => a[i]), ix.map(i => b[i]), q.o)); r.ks = r.rows.map(x => ix.map(i => x[i])); if (this.tr && this.tr.q === q) this.step("ORDER BY", r.rows.length, r.cols, r.rows, { p: this.was(r.rows, old) });
      }
    }
    if (q.off || q.f) { const lit = e => N(this.ev(e, sc)) || 0, a = q.off ? Math.max(0, lit(q.off)) : 0; let n = q.f ? Math.max(0, lit(q.f)) : Infinity; if (q.pct) n = Math.ceil(r.rows.length * n / 100); let z = a + n; if (q.ties && r.ks && n) while (z < r.rows.length && rkey(r.ks[z]) === rkey(r.ks[z - 1])) z++; const was = r.rows.length; r.rows = r.rows.slice(a, z); if (r.ks) r.ks = r.ks.slice(a, z); if (this.tr && this.tr.q === q) this.step(q.f ? q.off ? "OFFSET and FETCH" : "FETCH" : "OFFSET", r.rows.length, r.cols, r.rows, { was, p: r.rows.slice(0, 50).map((_, i) => [a + i]) }); }
    r.ordered = !!q.o; q.ty0 = r.cols[0].ty; return r;
  }
  recur(w, sc) {
    const b = w.q.b, side = x => x.k === "sel" ? this.select(x, sc) : this.query(x, sc), A = side(b.l); if (A.cols.length !== w.cols.length) ora(32038, "number of WITH clause column names does not match number of elements in select list", b.p); const cols = w.cols.map((n, i) => ({ n, ty: A.cols[i].ty })); let all = A.rows, last = A.rows; const seen = new Set(all.map(rkey));
    for (let k = 0; last.length; k++) { sc.cte[w.n] = new Rel(cols, last); const r = side(b.r); if (r.cols.length !== cols.length) ora(1789, "query block has incorrect number of result columns", b.p); last = r.rows; if (last.length && last.every(x => seen.has(rkey(x)))) ora(32044, "cycle detected while executing recursive WITH query", b.p); last.forEach(x => seen.add(rkey(x))); all = all.concat(last); if (k > 2000 || all.length > 50000) throw new Lab("This recursive query doesn't come to an end. Check its stop condition."); } return { cols: A.cols, rows: all };
  }
  /* analytic functions: one value for each row in cs, a list of row contexts */
  windows(ws, cs) {
    cs.forEach(c => { c.wv = new Map(); });
    for (const w of ws) {
      const part = new Map(), V = new Map(); cs.forEach(c => { this.tick(); const k = rkey(w.pb.map(e => this.ev(e, c))); V.set(c, { o: w.ob ? w.ob.map(o => this.ev(o.e, c)) : [], v: w.a[0] ? this.ev(w.a[0], c) : 1, z: w.o ? w.o.map(o => this.ev(o.e, c)) : null, s: w.o && w.a[1] ? S(this.ev(w.a[1], c)) ?? "" : "" }); part.has(k) ? part.get(k).push(c) : part.set(k, [c]); });
      for (const P1 of part.values()) {
        const l = w.ob ? P1.map((c, i) => [c, i]).sort((a, b) => ordcmp(V.get(a[0]).o, V.get(b[0]).o, w.ob) || a[1] - b[1]).map(x => x[0]) : P1, n = l.length, K = l.map(c => rkey(V.get(c).o)), lo = [], hi = []; for (let i = 0; i < n; i++) lo[i] = i && K[i] === K[i - 1] ? lo[i - 1] : i; for (let i = n - 1; i >= 0; i--) hi[i] = i < n - 1 && K[i] === K[i + 1] ? hi[i + 1] : i; let dr = 0;
        const num = (e, c, d) => e ? N(this.ev(e, c)) : d, val = i => i >= 0 && i < n ? V.get(l[i]).v : undefined, at = i => { const z = V.get(l[i]).o[0]; return z === null ? null : z instanceof DT ? z.ms / DAY : N(z); };
        /* first or last row of the frame, from [direction, distance] */
        const edge = ([d, e], i, end) => {
          if (d && !e) return d < 0 ? 0 : n - 1; if (!d) return w.fr[0] === "ROWS" ? i : end ? hi[i] : lo[i]; const k = num(e, l[i]); if (w.fr[0] === "ROWS") return i + d * k; if (w.ob.length > 1) ora(30486, "invalid window aggregation group in the window specification", w.p);
          const s = w.ob[0].d ? -1 : 1, me = at(i); if (me === null) return end ? hi[i] : lo[i]; const lim = s * (me + s * d * k); if (end) { let j = n - 1; while (j >= 0 && (at(j) === null || s * at(j) > lim)) j--; return j; } let j = 0; while (j < n && (at(j) === null || s * at(j) < lim)) j++; return j;
        };
        for (let i = 0; i < n; i++) {
          const c = l[i]; let r, a = 0, b = w.ob ? hi[i] : n - 1; if (lo[i] === i) dr++; if (w.fr) { a = Math.max(0, edge(w.fr[1], i, false)); b = Math.min(n - 1, edge(w.fr[2], i, true)); }
          switch (w.n) {
            case "ROW_NUMBER": r = i + 1; break; case "RANK": r = lo[i] + 1; break; case "DENSE_RANK": r = dr; break; case "PERCENT_RANK": r = n > 1 ? norm(lo[i] / (n - 1)) : 0; break; case "CUME_DIST": r = norm((hi[i] + 1) / n); break;
            case "NTILE": { const k = Math.max(1, Math.trunc(num(w.a[0], c))), q = Math.floor(n / k), m = n % k; r = i < m * (q + 1) ? Math.floor(i / (q + 1)) + 1 : m + Math.floor((i - m * (q + 1)) / (q || 1)) + 1; break; }
            case "LAG": case "LEAD": { const k = num(w.a[1], c, 1); const st = w.n === "LAG" ? -1 : 1; if (w.ig) { let j = i, m = k; while (m > 0) { j += st; if (j < 0 || j >= n) break; if (val(j) !== null) m--; } r = val(j); } else r = val(i + st * k); if (r === undefined) r = w.a[2] ? this.ev(w.a[2], c) : null; break; }
            case "FIRST_VALUE": case "LAST_VALUE": case "NTH_VALUE": { const q = []; for (let j = a; j <= b; j++) if (!w.ig || val(j) !== null) q.push(val(j)); r = w.n === "FIRST_VALUE" ? q[0] : w.n === "LAST_VALUE" ? q[q.length - 1] : q[num(w.a[1], c) - 1]; break; }
            case "RATIO_TO_REPORT": { const t = this.fold({ n: "SUM", p: w.p }, l.map(x => V.get(x).v), ""); r = t && V.get(c).v !== null ? norm(N(V.get(c).v) / t) : null; break; }
            default: { let q = []; for (let j = a; j <= b; j++) { this.tick(); q.push(j); } if (w.o) q.sort((x, y) => ordcmp(V.get(l[x]).z, V.get(l[y]).z, w.o) || x - y); r = w.star ? q.length : this.fold({ n: w.n, d: w.d, p: w.p }, q.map(val), V.get(c).s); }
          }
          c.wv.set(w, r ?? null);
        }
      }
    }
  }
  setop(b, sc) {
    const side = x => x.k === "sel" ? this.select(x, sc) : x.k === "set" ? this.setop(x, sc) : this.query(x, sc), L = side(b.l), R = side(b.r);
    if (L.cols.length !== R.cols.length) ora(1789, "query block has incorrect number of result columns", b.p);
    L.cols.forEach((c, i) => { const a = c.ty, d = R.cols[i].ty; if (a && d && a !== d && !(dt(a) && dt(d))) ora(1790, `expression must have same datatype as corresponding expression (column ${i + 1}: ${TN[a]} and ${TN[d]})`, b.p); });
    let rows; if (b.op === "UNION") rows = b.all ? L.rows.concat(R.rows) : uniqRows(L.rows.concat(R.rows));
    else { const m = new Map(); R.rows.forEach(r => m.set(rkey(r), (m.get(rkey(r)) || 0) + 1)); const I = b.op === "INTERSECT"; rows = b.all ? L.rows.filter(r => { const c = m.get(rkey(r)) || 0; if (c) m.set(rkey(r), c - 1); return I ? c : !c; }) : uniqRows(L.rows.filter(r => m.has(rkey(r)) === I)); }
    if (this.tr && this.tr.set.includes(b)) this.step(b.op + (b.all ? " ALL" : ""), rows.length, L.cols, rows, { l: L.rows.length, r: R.rows.length, link: this.tr.ref === L.rows, L: this.plain(L), R: this.plain(R), j: this.both(rows, L, R, 0, L.cols.length, 0).map((x, i) => [x[0], new Map(R.rows.map((r, k) => [rkey(r), k])).get(rkey(rows[i])) ?? -1]), set: 1 });
    return { cols: L.cols.map((c, i) => ({ n: c.n, ty: c.ty || R.cols[i].ty })), rows };
  }
  tables(s, sc) { // FROM list, with old-style (+) joins pulled out of WHERE
    if (!s.from.length) return [new Rel([], [[]]), s.wh];
    const rels = s.from.map(f => this.from(f, sc)), plus = new Map(); let rest = [];
    const mark = e => { let t = null; walk(e, x => { if (x.k === "col" && x.plus) { const o = rels.findIndex(r => r.cols.some(c => c.n === x.n && (!x.tb || c.t === x.tb))); if (t !== null && t !== o) ora(1468, "a predicate may reference only one outer-joined table", x.p); t = o; } }); return t; };
    conj(s.wh).forEach(e => { const t = mark(e); if (t === null) rest.push(e); else plus.set(t, [...(plus.get(t) || []), e]); });
    if (plus.size && s.from.some(f => f.k === "join")) ora(25156, "old style outer join (+) cannot be used with ANSI joins", s.p);
    let rel = null; rels.forEach((r, i) => { if (!plus.has(i)) rel = rel ? new Rel([...rel.cols, ...r.cols], this.join(rel, r, "INNER")) : r; }); if (!rel) ora(1416, "two tables cannot be outer-joined to each other", s.p);
    for (const [i, cs] of plus) { const C = [...rel.cols, ...rels[i].cols], s2 = { rel: new Rel(C, null), parent: sc }; cs.forEach(c => { walk(c, x => { delete x.r0; if (x.k === "col") delete x.r; }); this.bind(c, s2, "WHERE"); }); rel = new Rel(C, this.join(rel, rels[i], "LEFT", (a, b) => { s2.row = a.concat(b); return cs.every(c => this.ev(c, s2) === true); })); }
    return [rel, plus.size ? rest.reduce((a, b) => a ? { k: "and", l: a, r: b, p: b.p } : b, null) : s.wh];
  }
  select(s, parent, ord) {
    const sc = { parent }, TR = this.tr && this.tr.s === s; if (TR) this.tr.sc = sc; let [rel, wh] = this.tables(s, sc); if (TR) { this.tr.sc = null; if (s.from.length && !(s.from.length === 1 && s.from[0].k === "join")) this.step("FROM", rel.rows.length, rel.cols, rel.rows, { k: s.from.length }); } if (s.cb) { sc.cb = rel.cols.length; rel = this.tree(s, rel, sc); if (TR) this.step("CONNECT BY", rel.rows.length, rel.cols, rel.rows); }
    sc.rel = rel; sc.als = s.items.map(i => i.a).filter(Boolean);
    const items = s.items.flatMap(it => {
      if (!it.star) return [it]; if (it.tb && !rel.cols.some(c => c.t === it.tb)) ora(904, `"${it.tb}": invalid identifier`, it.p); if (it.tb && rel.cols.some(c => c.t === it.tb && c.used)) lab("alias.* together with USING or NATURAL JOIN", it.p);
      return rel.cols.map((c, i) => c.hid || c.inv || (it.tb && c.t !== it.tb) ? null : { e: { k: "col", n: c.n, tb: c.t, r: { up: 0, i, ty: c.ty }, p: it.p }, a: c.n, st: 1 }).filter(Boolean);
    });
    if (!items.length) ora(923, "FROM keyword not found where expected", s.p);
    if (wh) { this.bind(wh, sc, "WHERE"); this.bool(wh); }
    const al = {}; items.forEach(i => { this.bind(i.e, sc, "SELECT"); if (i.a && !i.st) al[i.a] = i.e; }); const ex = items.map(i => i.e);
    if (s.g) s.g.forEach(g => { if (g.k === "lit" && typeof g.v === "number") this.note(`GROUP BY ${g.v} groups by the constant ${g.v}, not by column ${g.v} (unless GROUP_BY_POSITION_ENABLED is set).`); this.bind(g, sc, "GROUP BY", al); if (hasAgg(g)) ora(934, "group function is not allowed here (GROUP BY)", g.p); });
    if (s.h) { this.bind(s.h, sc, "HAVING", al); this.bool(s.h); }
    const O = ord && ord.map(({ e }) => { if (e.k === "lit" && typeof e.v === "number") { if (e.v < 1 || e.v > items.length || e.v % 1) ora(1785, "ORDER BY item must be the number of a SELECT-list expression", e.p); return { ix: e.v - 1 }; } if (e.k === "col" && !e.tb) { const i = items.findIndex(x => x.a === e.n && !x.st); if (i >= 0) return { ix: i }; } this.bind(e, sc, "ORDER BY", al); this.ty(e); return { e }; });
    const cols = items.map(i => ({ n: i.a || (i.e.k === "col" ? i.e.n : i.src.replace(/\s+/g, "").toUpperCase()), ty: this.ty(i.e) }));
    let rows = rel.rows; if (wh) { let rn = 0; rows = rows.filter(r => { this.tick(); sc.row = r; sc.rn = rn + 1; const k = this.ev(wh, sc) === true; if (k) rn++; return k; }); if (TR) this.step("WHERE", rows.length, rel.cols, rows, { was: rel.rows.length, p: this.was(rows, rel.rows) }); }
    const wins = []; [...ex, ...(O || []).filter(o => o.e).map(o => o.e)].forEach(e => walk(e, x => { if (x.k === "win" && !wins.includes(x)) wins.push(x); })); const ctx = [], put = c => wins.length ? ctx.push(c) : emit(c), flush = () => { if (!wins.length) return; this.windows(wins, ctx); if (TR) this.step("ANALYTIC", ctx.length, rel.cols, ctx.map(c => c.row).filter(Boolean), { w: wins.length, p: ctx.slice(0, 50).map((_, i) => [i]) }); ctx.forEach(emit); };
    let out = [], ks = []; const emit = c => { c.seqs = {}; const r = ex.map(e => this.ev(e, c)); out.push(r); if (O) ks.push(O.map(o => "ix" in o ? r[o.ix] : this.ev(o.e, c))); };
    const oe = (O || []).filter(o => o.e).map(o => o.e);
    if (s.g || s.h || [...ex, ...oe].some(hasAgg)) {
      const gk = new Set((s.g || []).map(ekey)), all = [...ex, ...oe, ...(s.h ? [s.h] : [])], md = Math.max(...all.map(aggDepth)), nest = md === 2;
      if (md > 2) ora(935, "group function is nested too deeply", ex[0].p); if (nest && !s.g) ora(978, "nested group function without GROUP BY", ex[0].p);
      const chk = e => { if (!e) return; if (e.k === "agg") { if (nest && aggDepth(e) < 2) ora(937, "not a single-group group function", e.p); return; } if (!nest && gk.has(ekey(e))) return; if (e.k === "col" && e.r.up === 0) { if (s.g && !nest) ora(979, `"${e.tb ? e.tb + '"."' : ""}${e.n}": must appear in the GROUP BY clause or be used in an aggregate function`, e.p); ora(937, "not a single-group group function", e.p); } kids(e).forEach(chk); }; all.forEach(chk);
      const part = ix => { const m = new Map(); rows.forEach(r => { this.tick(); sc.row = r; const k = rkey(ix.map(i => this.ev(s.g[i], sc))); m.has(k) ? m.get(k).push(r) : m.set(k, [r]); }); return [...m.values()]; };
      let gs = [rows];
      if (s.gs) { /* grouping sets: columns outside the set become NULL */
        gs = s.gs.flatMap(ix => part(ix).map(g => { g = [...g]; g.off = new Set(s.g.map(ekey).filter((_, i) => !ix.includes(i))); return g; })); if (!ord) { const nl = s.g.map(() => ({ d: false, nf: false })), kv = new Map(gs.map(g => { sc.row = g[0]; return [g, s.g.map(e => g.off.has(ekey(e)) ? null : this.ev(e, sc))]; })); gs.sort((a, b) => ordcmp(kv.get(a), kv.get(b), nl) || a.off.size - b.off.size); }
        all.forEach(e => walk(e, x => { if (x.k === "agg") return false; const k = ekey(x); if (gk.has(k)) x.gk = k; }));
      } else if (s.g) gs = part(s.g.map((_, i) => i));
      if (TR && s.g) this.step("GROUP BY", gs.length, [...s.g.map(g => ({ n: g.k === "col" ? g.n : "GROUP KEY", ty: this.ty(g) })), { n: "ROWS IN GROUP", ty: "N" }], gs.map(g => { sc.row = g[0]; return [...s.g.map(x => g.off && g.off.has(ekey(x)) ? null : this.ev(x, sc)), g.length]; }), { was: rows.length, p: (m => gs.slice(0, 50).map(g => g.map(r => m.get(r)).filter(i => i !== undefined)))(new Map(rows.map((r, i) => [r, i]))) });
      const kept = []; if (nest) emit({ ...sc, groups: gs, grp: [], row: null }); else gs.forEach((g, gi) => { const c = { ...sc, grp: g, row: g[0] || null, off: g.off }; if (!s.h || this.ev(s.h, c) === true) { kept.push(gi); put(c); } }); if (!nest) flush(); if (TR && s.h) this.step("HAVING", out.length, cols, out, { was: gs.length, p: kept.slice(0, 50).map(i => [i]) }); if (TR && !s.g && !s.h) this.tr.all = gs.slice(0, 50).map(g => g.map(r => rows.indexOf(r)).filter(i => i >= 0)); if (TR && nest) this.tr.all = [gs.map((_, i) => i)];
    } else { let rn = 0; rows.forEach(r => { this.tick(); if (wins.length) return put({ ...sc, row: r, rn: ++rn }); sc.row = r; sc.rn = ++rn; emit(sc); }); flush(); }
    if (TR) this.step("SELECT", out.length, cols, out, { p: this.tr.all || out.slice(0, 50).map((_, i) => [i]) });
    if (s.d) { const was = out.length, xs = new Set(ex.map(ekey)); oe.forEach(e => { if (!xs.has(ekey(e))) ora(1791, "not a SELECTed expression: with DISTINCT, ORDER BY can only use selected expressions", e.p); }); const sn = new Set(), keep = out.map(r => { const k = rkey(r); return sn.has(k) ? false : sn.add(k); }); ks = ks.filter((_, i) => keep[i]); const old = out; out = out.filter((_, i) => keep[i]); if (TR) { const m = new Map(); old.forEach((r, i) => { const k = rkey(r); m.has(k) ? m.get(k).push(i) : m.set(k, [i]); }); this.step("DISTINCT", out.length, cols, out, { was, p: out.slice(0, 50).map(r => m.get(rkey(r))) }); } }
    if (O) { const ix = out.map((_, i) => i).sort((a, b) => ordcmp(ks[a], ks[b], ord) || a - b); out = ix.map(i => out[i]); ks = ix.map(i => ks[i]); if (TR) this.step("ORDER BY", out.length, cols, out, { p: ix.slice(0, 50).map(i => [i]) }); }
    return { cols, rows: out, ks: O ? ks : null };
  }

  /* ---------- DML ---------- */
  fit(v, c, t, p) {
    if (v === null) return null; const ty = c.ty;
    return this.at(p, () => {
      if (ty.c === "N") { let n = N(v); if (ty.sc !== undefined) { n = roundN(n, ty.sc); if (Math.abs(n) >= 10 ** ((ty.pr || 38) - ty.sc)) ora(1438, `value larger than specified precision (${ty.pr},${ty.sc}) allowed for column ${c.n}`); } return n; }
      if (ty.c === "C") { let s = S(v); if (/^N?CHAR$/.test(ty.n)) s = s.padEnd(ty.pr); if (ty.pr && s.length > ty.pr) { if (!t) return s.slice(0, ty.pr); ora(12899, `value too large for column "HR"."${t.n}"."${c.n}" (actual: ${s.length}, maximum: ${ty.pr})`); } return s; }
      if (ty.c === "D") return new DT(Math.floor(toDate(v).ms / 1e3) * 1e3); if (ty.c === "T") return new DT(toDate(v).ms, 1, ty.tz ? v.tz || tzName() : undefined);
      if (ty.c === "B" && typeof v !== "boolean") { const s = String(v).toLowerCase(); return ["true", "yes", "on", "1", "t", "y"].includes(s) ? true : ["false", "no", "off", "0", "f", "n"].includes(s) ? false : ora(61800, "invalid boolean literal"); } return v;
    });
  }
  target(t) { // a table, or a simple view over one
    const n = t.q ? null : this.real(t.n), b = this.T.get(n); if (b) { if (b.ro) ora(12081, `update operation not allowed on table "HR"."${n}"`, t.p); return { tab: b, map: Object.fromEntries(b.cols.map(c => [c.n, c.n])), vis: b.cols.filter(c => !c.inv).map(c => c.n) }; }
    const v = t.q ? {} : this.V.get(n); if (!v) { if (n === "DUAL" || this.dict(n)) ora(1031, "insufficient privileges", t.p); this.noTab(t.n, t.p); }
    if (v.ro) ora(42399, "cannot perform a DML operation on a read-only view", t.p); const q = t.q || new P(v.text).query(), s = q.b;
    if (s.k !== "sel" || s.d || s.g || s.h || q.f || s.items.some(i => i.e && hasAgg(i.e))) ora(1732, "data manipulation operation not legal on this view", t.p); if (s.from.length !== 1 || s.from[0].k !== "tab") lab("DML through a join view", t.p);
    const B = this.target(s.from[0]), map = {}; let i = 0; if (t.q) v.cols = s.items.flatMap(it => it.star ? B.vis : [it.a || (it.e.k === "col" ? it.e.n : "\u0001" + i)]); s.items.forEach(it => { if (it.star) B.vis.forEach(c => { map[v.cols[i++]] = B.map[c]; }); else map[v.cols[i++]] = it.e.k === "col" ? B.map[it.e.n] : null; });
    return { tab: B.tab, map, vis: [...v.cols], wh: s.wh, chk: v.chk, al: s.from[0].a || s.from[0].n };
  }
  col(G, n, p) { if (!(n in G.map)) ora(904, `"${n}": invalid identifier`, p); if (!G.map[n]) ora(1733, "virtual column not allowed here", p); return G.tab.cols.findIndex(c => c.n === G.map[n]); }
  seen(G, a) { const inv = Object.fromEntries(Object.entries(G.map).map(([k, v]) => [v, k])); return new Rel(G.tab.cols.map(c => ({ t: a, n: inv[c.n] || "\u0000", ty: c.ty.c })).concat(this.rid ? [{ t: a, n: "ROWID", ty: "C", inv: 1 }] : []), G.tab.rows); }
  inView(G, row) { if (!G.wh) return true; if (!G.ws) { G.ws = this.tabScope(G.tab, G.al); this.bind(G.wh, G.ws, "WHERE"); } G.ws.row = row; return this.ev(G.wh, G.ws) === true; }
  mkrow(G, cols, vals, p) {
    const t = G.tab, row = t.cols.map(() => undefined); cols.forEach((n, i) => { const k = this.col(G, n, p), c = t.cols[k], v = vals[i]; if (v === DEFV) return; if (c.virt) ora(54013, "INSERT operation disallowed on virtual columns", p); if (c.ga) ora(32795, "cannot insert into a generated always identity column", p); row[k] = this.fit(v, c, t, p); });
    t.cols.forEach((c, k) => { if (row[k] === undefined || (row[k] === null && c.don)) row[k] = c.idn ? this.nextv(c.seq, p) : c.def ? this.defv(c, t, p) : null; }); this.virt(t, row); return row;
  }
  defv(c, t, p) { return c.def ? this.fit(this.ev(c.def, { parent: null }), c, t, p) : null; }
  virt(t, row) { t.cols.forEach((c, k) => { if (c.virt) { const s = this.tabScope(t); s.row = row; this.bind(c.virt, s); row[k] = this.ev(c.virt, s); } }); }
  verify(t, rows, upd, p, cs = t.cs) {
    for (const c of cs) {
      if (c.dis) continue; const ix = (c.cols || []).map(n => t.cols.findIndex(x => x.n === n));
      if (c.ty === "N" || c.ty === "P") rows.forEach(r => ix.forEach(i => { if (r[i] === null) ora(upd ? 1407 : 1400, `cannot ${upd ? "update" : "insert NULL into"} ("HR"."${t.n}"."${t.cols[i].n}")${upd ? " to NULL" : ""}`, p); }));
      if (c.ty === "P" || c.ty === "U") this.uniq(t, r => ix.map(i => r[i]), c.n, c.cols, p);
      if (c.ty === "C") { const s = this.tabScope(t); this.bind(c.e, s, "CHECK"); rows.forEach(r => { s.row = r; if (this.ev(c.e, s) === false) ora(2290, `check constraint (HR.${c.n}) violated`, p); }); }
      if (c.ty === "R") { const pt = this.T.get(c.rt) || t, pi = c.rc.map(n => pt.cols.findIndex(x => x.n === n)), ks = new Set((pt.n === t.n ? t : pt).rows.map(r => rkey(pi.map(i => r[i])))); rows.forEach(r => { const k = ix.map(i => r[i]); if (!k.includes(null) && !ks.has(rkey(k))) ora(2291, `integrity constraint (HR.${c.n}) violated - parent key not found`, p); }); }
    }
    if (cs === t.cs) this.I.forEach(i => { if (i.uq && i.t === t.n) { const s = this.tabScope(t); i.ex.forEach(x => this.bind(x.e, s)); this.uniq(t, r => { s.row = r; return i.ex.map(x => this.ev(x.e, s)); }, i.n, i.ex.map(x => x.s), p); } });
  }
  uniq(t, f, n, cs, p) { const m = new Set(); t.rows.forEach(r => { const v = f(r); if (v.every(x => x === null)) return; const k = rkey(v); if (m.has(k)) ora(1, `unique constraint (HR.${n}) violated on table HR.${t.n} columns (${cs.join(", ")})`, p); m.add(k); }); }
  children(t, old, upd, p) { // rows in `old` lost or changed their key
    for (const ct of this.T.values()) for (const c of ct.cs) {
      if (c.ty !== "R" || c.dis || c.rt !== t.n) continue; const pi = c.rc.map(n => t.cols.findIndex(x => x.n === n)), ci = c.cols.map(n => ct.cols.findIndex(x => x.n === n)), pk = r => rkey(pi.map(i => r[i])), live = new Set(t.rows.map(pk)), ks = new Set(old.map(pk).filter(k => !live.has(k)));
      const H = new Set(ct.rows.filter(r => ci.every(i => r[i] !== null) && ks.has(rkey(ci.map(i => r[i]))))); if (!H.size) continue; if (!c.od || upd) ora(2292, `integrity constraint (HR.${c.n}) violated - child record found`, p);
      if (c.od === "CASCADE") { ct.rows = ct.rows.filter(r => !H.has(r)); this.children(ct, [...H], false, p); } else { const nw = []; ct.rows = ct.rows.map(r => { if (!H.has(r)) return r; const x = [...r]; ci.forEach(i => { x[i] = null; }); nw.push(x); return x; }); this.verify(ct, nw, true, p); }
    }
  }
  cnt(have, want, p) { if (have > want) ora(913, "too many values", p); if (have < want) ora(947, "not enough values", p); }
  viewChk(G, rows, p) { if (G.chk && rows.some(r => !this.inView(G, r))) ora(1402, "view WITH CHECK OPTION where-clause violation", p); }
  ins(s) {
    const G = this.target(s.t), cols = s.cols || G.vis, t = G.tab; let rows; if (s.cols) s.cols.forEach((c, i) => { this.col(G, c, s.p); if (s.cols.indexOf(c) !== i) ora(957, `${c}: duplicate column name`, s.p); });
    if (s.rows) rows = s.rows.map(v => { this.cnt(v.length, cols.length, s.p); const sc = { parent: null, seqs: {} }; v.forEach(e => { walk(e, x => { if (x.k === "col") ora(984, `"${x.n}": column not allowed here. Put text values in single quotes`, x.p); }); this.bind(e, sc, "VALUES"); }); return this.mkrow(G, cols, v.map(e => this.ev(e, sc)), v[0].p || s.p); });
    else { const q = this.query(s.q, null); this.cnt(q.cols.length, cols.length, s.q.p); rows = q.rows.map(r => this.mkrow(G, cols, r, s.q.p)); }
    t.rows = t.rows.concat(rows); this.verify(t, rows, false, s.p); this.viewChk(G, rows, s.p); return rows.length;
  }
  insall(s) {
    const q = this.query(s.q, null), sc = { rel: new Rel(q.cols.map(c => ({ t: null, n: c.n, ty: c.ty })), q.rows), parent: null }, add = new Map(); let n = 0;
    s.br.forEach(b => { if (b.c) { this.bind(b.c, sc, "WHEN"); this.bool(b.c); } b.l.forEach(x => { x.G = this.target(x.t); x.C = x.cols || x.G.vis; if (x.v) x.v.forEach(e => this.bind(e, sc, "VALUES")); this.cnt(x.v ? x.v.length : q.cols.length, x.C.length, x.p); }); });
    q.rows.forEach(r => { sc.row = r; sc.seqs = {}; let any = false; for (const b of s.br) { if (b.el ? any : b.c && this.ev(b.c, sc) !== true) continue; any = true; b.l.forEach(x => { const row = this.mkrow(x.G, x.C, x.v ? x.v.map(e => this.ev(e, sc)) : r, x.p); add.set(x.G.tab, [...(add.get(x.G.tab) || []), row]); n++; }); if (s.first) break; } });
    add.forEach((l, t) => { t.rows = t.rows.concat(l); }); add.forEach((l, t) => this.verify(t, l, false)); return n;
  }
  setter(G, sets, sc) {
    const t = G.tab, used = new Set(), key = (n, p) => { const k = this.col(G, n, p); if (used.has(k)) ora(957, `${n}: duplicate column name`, p); used.add(k); if (t.cols[k].virt) ora(54017, "UPDATE operation disallowed on virtual columns", p); if (t.cols[k].ga) ora(32796, "cannot update a generated always identity column", p); return k; };
    const fs = sets.map(x => { if (x.cs) { const ks = x.cs.map(c => key(c, x.p)); return n => { const v = this.sub(x.q, sc, ks.length, x.p); ks.forEach((k, i) => { n[k] = this.fit(v[i], t.cols[k], t, x.p); }); }; } const k = key(x.c, x.p), c = t.cols[k]; this.bind(x.e, sc, "SET"); return n => { const v = this.ev(x.e, sc); n[k] = v === DEFV ? this.defv(c, t, x.p) : this.fit(v, c, t, x.p); }; });
    return r => { const n = [...r]; fs.forEach(f => f(n)); this.virt(t, n); if (this.rids?.has(r)) this.rids.set(n, this.rids.get(r)); return n; };
  }
  hits(G, s, sc) { if (s.wh) { this.bind(s.wh, sc, "WHERE"); this.bool(s.wh); } return r => { this.tick(); sc.row = this.rid ? [...r, this.rowid(r)] : r; return this.inView(G, r) && (!s.wh || this.ev(s.wh, sc) === true); }; }
  upd(s) { const G = this.target(s.t), t = G.tab, sc = { rel: this.seen(G, s.t.a || s.t.n), parent: null }; if (s.fr) return this.updfrom(s, G, t, sc); const hit = this.hits(G, s, sc), f = this.setter(G, s.s, sc), old = [], nw = []; t.rows = t.rows.map(r => { if (!hit(r)) return r; const n = f(r); old.push(r); nw.push(n); return n; }); this.verify(t, nw, true, s.t.p); this.children(t, old, true, s.t.p); this.viewChk(G, nw, s.t.p); if (!s.wh) this.note("This UPDATE has no WHERE clause, so it changed every row."); return nw.length; }
  /* UPDATE ... FROM, new in 23ai */
  updfrom(s, G, t, T) {
    const F = s.fr.map(f => this.from(f, { parent: null })).reduce((a, b) => new Rel([...a.cols, ...b.cols], this.join(a, b, "INNER"))), sc = { rel: new Rel([...T.rel.cols, ...F.cols], null), parent: null }; if (s.wh) { this.bind(s.wh, sc, "WHERE"); this.bool(s.wh); } const f = this.setter(G, s.s, sc), old = [], nw = [];
    t.rows = t.rows.map(r => { if (!this.inView(G, r)) return r; let n = null; for (const x of F.rows) { this.tick(); sc.row = r.concat(x); if (s.wh && this.ev(s.wh, sc) !== true) continue; if (n) ora(30926, "unable to get a stable set of rows in the source tables", s.t.p); n = f(r); } if (!n) return r; old.push(r); nw.push(n); return n; });
    this.verify(t, nw, true, s.t.p); this.children(t, old, true, s.t.p); this.viewChk(G, nw, s.t.p); return nw.length;
  }
  del(s) { const G = this.target(s.t), t = G.tab, hit = this.hits(G, s, { rel: this.seen(G, s.t.a || s.t.n), parent: null }), gone = []; t.rows = t.rows.filter(r => { if (!hit(r)) return true; gone.push(r); return false; }); this.children(t, gone, false, s.t.p); if (!s.wh) this.note("This DELETE has no WHERE clause, so it removed every row."); return gone.length; }
  merge(s) {
    const G = this.target(s.t), t = G.tab, src = this.source(s.src, null), T = this.seen(G, s.t.a || s.t.n), nt = T.cols.length, sc = { rel: new Rel([...T.cols, ...src.cols], null), parent: null }, p = s.t.p; this.bind(s.on, sc, "ON"); this.bool(s.on);
    const { up, in: ins } = s; let f; if (up) { const on = new Set(); walk(s.on, x => { if (x.k === "col" && x.r.i < nt) on.add(x.r.i); }); up.s.forEach(x => (x.cs || [x.c]).forEach(c => { if (on.has(this.col(G, c, x.p))) ora(38104, `Columns referenced in the ON Clause cannot be updated: "${s.t.a || t.n}"."${c}"`, x.p); })); f = this.setter(G, up.s, sc); [up.wh, up.del].forEach(e => e && this.bind(e, sc, "WHERE")); }
    const ic = ins && (ins.cols || G.vis); if (ins) { this.cnt(ins.v.length, ic.length, p); [...ins.v, ins.wh].forEach(e => e && this.bind(e, sc, "VALUES")); }
    const ch = new Map(), gone = new Set(), add = [], NT = Array(nt).fill(null); let n = 0;
    for (const r of src.rows) {
      let m = false; for (const o of t.rows) { this.tick(); sc.row = o.concat(r); if (this.ev(s.on, sc) !== true) continue; m = true; if (!up || (up.wh && this.ev(up.wh, sc) !== true)) continue; if (ch.has(o)) ora(30926, "unable to get a stable set of rows in the source tables", p); const x = f(o); ch.set(o, x); n++; if (up.del) { sc.row = x.concat(r); if (this.ev(up.del, sc) === true) gone.add(o); } }
      if (!m && ins) { sc.row = NT.concat(r); sc.seqs = {}; if (ins.wh && this.ev(ins.wh, sc) !== true) continue; add.push(this.mkrow(G, ic, ins.v.map(e => this.ev(e, sc)), p)); n++; }
    }
    t.rows = t.rows.filter(r => !gone.has(r)).map(r => ch.get(r) || r).concat(add); this.verify(t, [...ch].filter(([o]) => !gone.has(o)).map(x => x[1]), true, p); this.verify(t, add, false, p); this.children(t, [...ch.keys()], !gone.size, p); return n;
  }

  /* ---------- DDL ---------- */
  free(n, p) { if (this.T.has(n) || this.V.has(n) || this.Q.has(n) || (this.Y.has(n) && !this.Y.get(n).pub)) ora(955, `name is already used by an existing object in schema "HR"`, p); }
  addcon(t, c, chk) {
    c = { ...c }; if (!c.n) c.n = "SYS_C00" + ++this.sn; else [...this.T.values(), t].forEach(x => { if (x.cs.some(k => k.n === c.n)) ora(2264, "name already used by an existing constraint", c.p); });
    (c.cols || []).forEach(n => { if (!t.cols.some(x => x.n === n)) ora(904, `"${n}": invalid identifier`, c.p); });
    if (c.ty === "P" && t.cs.some(k => k.ty === "P")) ora(2260, "table can have only one primary key", c.p); if (c.ty === "N" && t.cs.some(k => k.ty === "N" && k.cols[0] === c.cols[0])) ora(1442, "column to be modified to NOT NULL is already NOT NULL", c.p);
    if (c.ty === "C") { walk(c.e, x => { if (x.k === "scalar" || x.k === "exists" || ((x.k === "in" || x.k === "quant") && x.r.q)) ora(2251, "subquery not allowed here", x.p); if (x.k === "fn" && /^(SYSDATE|SYSTIMESTAMP|CURRENT_\w+|USER|UID)$/.test(x.n)) ora(2436, "date or system variable wrongly specified in CHECK constraint", x.p); if (x.k === "seq" || x.k === "rownum") ora(2287, "sequence number not allowed here", x.p); }); this.bind(c.e, this.tabScope(t), "CHECK"); this.bool(c.e); }
    if (c.ty === "R") {
      const q = c.rt === t.n ? t : this.T.get(c.rt) || this.noTab(c.rt, c.p), pk = q.cs.find(k => k.ty === "P"); if (!c.rc) c.rc = pk ? pk.cols : ora(2268, "referenced table does not have a primary key", c.p); if (!q.cs.some(k => "PU".includes(k.ty) && [...k.cols].sort().join() === [...c.rc].sort().join())) ora(2270, "no matching unique or primary key for this column-list", c.p); if (c.rc.length !== c.cols.length) ora(2256, "number of referencing columns must match referenced columns", c.p);
      c.cols.forEach((n, i) => { const a = t.cols.find(x => x.n === n), b = q.cols.find(x => x.n === c.rc[i]); if (a.auto) { a.ty = { ...b.ty }; a.auto = 0; } if (a.ty.c !== b.ty.c) ora(2267, "column type incompatible with referenced column type", c.p); });
    }
    if (chk && !c.dis) try { this.verify(t, t.rows, false, c.p, [c]); } catch (e) { const m = { 1400: c.ty === "P" ? [1449, "column contains NULL values; cannot alter to NOT NULL"] : [2296, `cannot enable (HR.${c.n}) - null values found`], 1: c.ty === "P" ? [2437, `cannot validate (HR.${c.n}) - primary key violated`] : [2299, `cannot validate (HR.${c.n}) - duplicate keys found`], 2290: [2293, `cannot validate (HR.${c.n}) - check constraint violated`], 2291: [2298, `cannot validate (HR.${c.n}) - parent keys not found`] }[e.code]; if (m) ora(m[0], m[1], c.p); throw e; }
    t.cs.push(c);
  }
  mkcol(c) { const x = { ...c, auto: !c.ty && !c.virt, ty: c.ty || { n: "NUMBER", c: "N" } }; if (c.def) { walk(c.def, y => { if (y.k === "col") ora(984, `"${y.n}": column not allowed here`, y.p); if (y.k === "seq" && !this.Q.has(y.n)) ora(2289, "sequence does not exist", y.p); }); this.bind(c.def, null, "DEFAULT"); } if (c.idn) x.seq = this.mkseq("ISEQ$$_" + ++this.sn, c.idn); return x; }
  mkseq(n, o) { const inc = o.inc || 1, s = { n, inc, min: o.min ?? (inc > 0 ? 1 : -1e27), max: o.max ?? (inc > 0 ? 1e28 : -1), cyc: !!o.cyc, cache: o.cache ?? 20 }; s.next = o.start ?? (inc > 0 ? s.min : s.max); if (s.min >= s.max) ora(4004, "MINVALUE must be less than MAXVALUE"); if (s.next < s.min) ora(4006, "START WITH cannot be less than MINVALUE"); if (s.next > s.max) ora(4008, "START WITH cannot be more than MAXVALUE"); if (o.cyc && inc > 0 && o.max === undefined) ora(4015, "ascending sequences that CYCLE must specify MAXVALUE"); return s; }
  name1(q, c, i) { const it = q.b.k === "sel" && q.b.items[i]; if (!/^[A-Z][\w$#]*$/i.test(c.n) && !(it && it.a)) ora(998, "must name this expression with a column alias", it && it.p); return c.n; }
  base1(q, i, n) { // the table column behind item i of a one-table query
    if (q.b.k !== "sel" || q.b.from.length !== 1 || q.b.from[0].k !== "tab") return null; const s = this.T.get(this.real(q.b.from[0].n)); if (!s) return null; const it = q.b.items.some(x => x.star) ? null : q.b.items[i]; if (it && it.e.k !== "col") return null; const nm = it ? it.e.n : n; return s.cols.some(c => c.n === nm) ? [s, s.cols.find(c => c.n === nm)] : null;
  }
  ddl(s) {
    const done = (k, v) => `${k} ${s.n} ${v}.`;
    switch (s.k) {
      case "ctab": {
        if (s.ine && (this.T.has(s.n) || this.V.has(s.n))) return "Table already exists, so nothing was created."; this.free(s.n, s.p); if (s.tmp === "P" && !s.n.startsWith("ORA$PTT_")) ora(903, "invalid table name: a private temporary table name must start with ORA$PTT_", s.p);
        const t = { n: s.n, cols: [], cs: [], rows: [], tmp: s.tmp, oc: s.oc }, dup = (n, p) => { if (t.cols.some(x => x.n === n)) ora(957, `${n}: duplicate column name`, p); };
        if (s.q) {
          const q = this.query(s.q, null), cs = s.cols; if (cs.length && cs.length !== q.cols.length) ora(1730, "invalid number of column names specified", s.p);
          q.cols.forEach((c, i) => { const n = cs.length ? cs[i].n : this.name1(s.q, c, i), b = this.base1(s.q, i, c.n); dup(n, s.p); t.cols.push({ n, ty: b ? { ...b[1].ty } : { n: { N: "NUMBER", D: "DATE", T: "TIMESTAMP", B: "BOOLEAN" }[c.ty] || "VARCHAR2", c: c.ty || "C", pr: c.ty === "C" ? 4000 : undefined } }); if (b && b[0].cs.some(k => k.ty === "N" && k.cols[0] === b[1].n)) t.cs.push({ ty: "N", cols: [n], n: "SYS_C00" + ++this.sn }); }); t.rows = q.rows; cs.forEach(c => c.cs.forEach(k => this.addcon(t, k, 1)));
        } else {
          s.cols.forEach(c => { dup(c.n, c.p); t.cols.push(this.mkcol(c)); });
          s.cols.forEach(c => { if (c.virt) { const sc = this.tabScope(t); this.bind(c.virt, sc); if (!c.ty) { const k = this.ty(c.virt); t.cols.find(x => x.n === c.n).ty = { n: TN[k] || "NUMBER", c: k || "N" }; } } c.cs.forEach(k => this.addcon(t, k)); if (c.idn && !this.nn(t, c.n)) this.addcon(t, { ty: "N", cols: [c.n] }); });
        }
        s.cs.forEach(c => this.addcon(t, c, 1)); this.T.set(s.n, t); return done(s.tmp ? "Temporary table" : "Table", "created");
      }
      case "cview": {
        const old = this.V.get(s.n); if (old && s.ine) return "View already exists, so nothing was created."; if (!old || !s.rep) this.free(s.n); let q; try { q = this.query(s.q, null); } catch (e) { if (s.force) lab("FORCE views that don't compile yet"); throw e; }
        if (s.cols && s.cols.length !== q.cols.length) ora(1730, "invalid number of column names specified"); const cols = s.cols || q.cols.map((c, i) => this.name1(s.q, c, i)), d = cols.find((c, i) => cols.indexOf(c) !== i); if (d) ora(957, `${d}: duplicate column name`); this.V.set(s.n, { n: s.n, cols, text: s.text, chk: s.chk, ro: s.ro }); return done("View", "created");
      }
      case "cseq": if (s.ine && this.Q.has(s.n)) return "Sequence already exists, so nothing was created."; this.free(s.n); this.Q.set(s.n, this.mkseq(s.n, s.o)); return done("Sequence", "created");
      case "aseq": { const q = this.Q.get(s.n) || ora(2289, "sequence does not exist"); Object.assign(q, Object.fromEntries(Object.entries(s.o).filter(([k]) => ["inc", "max", "min", "cyc", "cache"].includes(k)))); if (s.o.inc && q.cur !== undefined) q.next = q.cur + q.inc; if (s.o.restart) q.next = s.o.start ?? q.min; return done("Sequence", "altered"); }
      case "cidx": {
        if (this.I.has(s.n)) { if (s.ine) return "Index already exists, so nothing was created."; ora(955, `name is already used by an existing object in schema "HR"`); } const t = this.T.get(s.t) || this.noTab(s.t), sc = this.tabScope(t), nm = s.ex.map(x => x.s).join(); s.ex.forEach(x => this.bind(x.e, sc));
        if (!s.inv && (t.cs.some(c => "PU".includes(c.ty) && c.cols.join() === nm) || [...this.I.values()].some(i => i.t === s.t && !i.inv && i.ex.map(x => x.s).join() === nm))) ora(1408, "such column list already indexed"); if (s.uq) try { this.uniq(t, r => { sc.row = r; return s.ex.map(x => this.ev(x.e, sc)); }, s.n, []); } catch (e) { if (e.code === 1) ora(1452, "cannot CREATE UNIQUE INDEX; duplicate keys found"); throw e; } this.I.set(s.n, s); return done("Index", "created");
      }
      case "aidx": { const i = this.I.get(s.n) || ora(1418, "specified index does not exist"); if (s.ren) { this.I.delete(s.n); i.n = s.ren; this.I.set(s.ren, i); } else if (/VISIBLE/.test(s.v)) i.inv = s.v === "INVISIBLE"; return done("Index", "altered"); }
      case "csyn": if (this.Y.has(s.n) && !s.rep) { if (s.ine) return "Synonym already exists, so nothing was created."; ora(955, `name is already used by an existing object in schema "HR"`); } if (!s.pub && !s.rep) this.free(s.n); this.Y.set(s.n, s); return done(s.pub ? "Public synonym" : "Synonym", "created");
      case "drop": {
        const M = { TABLE: this.T, VIEW: this.V, SEQUENCE: this.Q, INDEX: this.I, SYNONYM: this.Y }[s.o], K = s.o[0] + s.o.slice(1).toLowerCase(); if (!M) { if (!this.roles.delete(s.n)) ora(s.o === "ROLE" ? 1919 : 1918, `${s.o.toLowerCase()} '${s.n}' does not exist`); return done(K, "dropped"); } const o = M.get(s.n);
        if (!o) { if (s.ife) return `${K} ${s.n} doesn't exist, so nothing was dropped.`; if (s.o === "INDEX") { if ([...this.T.values()].some(t => t.cs.some(c => "PU".includes(c.ty) && c.n === s.n))) ora(2429, "cannot drop index used for enforcement of unique/primary key"); ora(1418, "specified index does not exist"); } if (s.o === "SEQUENCE") ora(2289, "sequence does not exist"); if (s.o === "SYNONYM") ora(1434, "private synonym to be dropped does not exist"); this.noTab(s.n); }
        if (s.o === "TABLE") { const kids = [...this.T.values()].filter(t => t !== o && t.cs.some(c => c.rt === s.n)); if (kids.length && !s.cas) ora(2449, "unique/primary keys in table referenced by foreign keys"); kids.forEach(t => { t.cs = t.cs.filter(c => c.rt !== s.n); }); const ix = [...this.I.values()].filter(i => i.t === s.n); ix.forEach(i => this.I.delete(i.n)); if (!s.purge && !o.tmp) this.bin.push({ t: o, ix }); } M.delete(s.n); return done(K, "dropped");
      }
      case "trunc": { const t = this.T.get(s.n) || this.noTab(s.n); if (t.ro) ora(12081, `update operation not allowed on table "HR"."${s.n}"`); this.T.forEach(c => { if (c !== t && c.cs.some(k => k.rt === s.n && !k.dis)) ora(2266, "unique/primary keys in table referenced by enabled foreign keys"); }); t.rows = []; return done("Table", "truncated"); }
      case "rename": { const M = [this.T, this.V, this.Q].find(m => m.has(s.a)) || ora(4043, `object ${s.a} does not exist`); this.free(s.b); const o = M.get(s.a); M.delete(s.a); o.n = s.b; M.set(s.b, o); if (M === this.T) this.refs(s.a, s.b); return "Table renamed."; }
      case "flash": { const i = this.bin.findLastIndex(b => b.t.n === s.n); if (i < 0) ora(38305, "object not in RECYCLE BIN"); const n = s.r || s.n; if (this.T.has(n) || this.V.has(n)) ora(38312, "original name is used by an existing object"); const [b] = this.bin.splice(i, 1); b.t.n = n; this.T.set(n, b.t); b.ix.forEach(x => { x.t = n; this.I.set(x.n, x); }); return "Flashback succeeded."; }
      case "purge": if (s.n) { const i = this.bin.findIndex(b => b.t.n === s.n); if (i < 0) ora(38307, "object not in RECYCLE BIN"); this.bin.splice(i, 1); } else this.bin = []; return "Purged.";
      case "atab": return this.atab(s);
      case "role": this.roles.add(s.n); return done(s.u ? "User" : "Role", "created");
      case "grant": {
        const OBJ = ["SELECT", "INSERT", "UPDATE", "DELETE", "REFERENCES", "INDEX", "ALTER", "ALL", "ALL PRIVILEGES", "READ", "EXECUTE"]; if (s.on) { if (![this.T, this.V, this.Q, this.Y].some(m => m.has(s.on))) this.noTab(s.on, s.p); const b = s.pr.find(x => !OBJ.includes(x)); if (b) ora(990, `missing or invalid privilege: ${b} is not an object privilege`, s.p); if (s.adm) ora(993, "missing GRANT keyword: object privileges use WITH GRANT OPTION", s.p); }
        else { const b = s.pr.find(x => OBJ.includes(x) && !/^ALL/.test(x)); if (b) ora(990, `missing or invalid privilege: ${b} is an object privilege, so it needs ON object`, s.p); if (s.gro) ora(1939, "only the ADMIN OPTION can be specified: system privileges and roles use WITH ADMIN OPTION", s.p); const u = s.pr.find(x => !/ |^(CONNECT|RESOURCE|DBA)$/.test(x) && !this.roles.has(x)); if (u) ora(1919, `role '${u}' does not exist`, s.p); }
        const miss = s.to.find(x => x !== "PUBLIC" && !this.roles.has(x)); if (miss) ora(1917, `user or role '${miss}' does not exist. Create it first, for example CREATE ROLE ${miss}`, s.p);
        s.to.forEach(to => s.pr.forEach(p => { if (s.v === "GRANT") { this.grants.push({ to, p, on: s.on, gro: s.gro }); return; } const n = this.grants.length; this.grants = this.grants.filter(g => !(g.to === to && g.on === s.on && (g.p === p || p === "ALL"))); if (n === this.grants.length) ora(s.on ? 1927 : 1952, s.on ? "cannot REVOKE privileges you did not grant" : "system privileges not granted to that user", s.p); })); return s.v === "GRANT" ? "Grant succeeded." : "Revoke succeeded.";
      }
    }
  }
  refs(a, b) { this.T.forEach(t => t.cs.forEach(c => { if (c.rt === a) c.rt = b; })); this.I.forEach(i => { if (i.t === a) i.t = b; }); }
  unbind(t) { t.cs.forEach(c => c.e && walk(c.e, x => { if (x.k === "col") delete x.r; })); t.cols.forEach(c => c.virt && walk(c.virt, x => { if (x.k === "col") delete x.r; })); this.I.forEach(i => { if (i.t === t.n) i.ex.forEach(x => walk(x.e, y => { if (y.k === "col") delete y.r; })); }); }
  atab(s) {
    const t = this.T.get(s.n) || this.noTab(s.n), ci = (n, p) => { const i = t.cols.findIndex(c => c.n === n); return i < 0 ? ora(904, `"${n}": invalid identifier`, p) : i; };
    for (const o of s.ops) {
      const c = o.c; if (t.ro && !["ro", "ren", "dropc"].includes(o.o)) ora(12081, `update operation not allowed on table "HR"."${s.n}"`);
      if (o.o === "add") { if (t.cols.some(x => x.n === c.n)) ora(1430, "column being added already exists in table", c.p); if (t.rows.length && !c.def && !c.idn && c.cs.some(k => "NP".includes(k.ty))) ora(1758, "table must be empty to add mandatory (NOT NULL) column", c.p); const x = this.mkcol(c); if (c.virt) { this.bind(c.virt, this.tabScope(t)); if (!c.ty) { const k = this.ty(c.virt); x.ty = { n: TN[k], c: k }; } } t.cols.push(x); t.rows = t.rows.map(r => { const v = [...r, x.idn ? this.nextv(x.seq) : this.defv(x, t)]; this.virt(t, v); return v; }); c.cs.forEach(k => this.addcon(t, k, 1)); }
      else if (o.o === "addc") this.addcon(t, c, 1);
      else if (o.o === "mod") {
        const i = ci(c.n, c.p), x = t.cols[i]; if (c.ty) { const vs = t.rows.map(r => r[i]).filter(v => v !== null); if (vs.length) { if (c.ty.c !== x.ty.c) ora(1439, "column to be modified must be empty to change datatype", c.p); if (c.ty.c === "C" && vs.some(v => v.length > (c.ty.pr || 1e9))) ora(1441, "cannot decrease column length because some value is too big", c.p); if (c.ty.c === "N" && c.ty.pr && ((x.ty.pr || 38) > c.ty.pr || (x.ty.sc ?? 38) > c.ty.sc)) ora(1440, "column to be modified must be empty to decrease precision or scale", c.p); } x.ty = c.ty; }
        if (c.def) { x.def = c.def; x.deft = c.deft; this.bind(c.def, null, "DEFAULT"); } if (c.nul) t.cs = t.cs.filter(k => !(k.ty === "N" && k.cols[0] === c.n)); if (c.inv !== undefined) x.inv = c.inv; c.cs.forEach(k => this.addcon(t, k, 1));
      }
      else if (o.o === "dropcol" || o.o === "unused") o.l.forEach(n => {
        const i = ci(n); if (t.cols.length === 1) ora(12983, "cannot drop all columns in a table"); const uses = k => k.cols ? k.cols.includes(n) : (h => { walk(k.e, x => { if (x.k === "col" && x.n === n) h = 1; }); return h; })(0);
        if (!o.cas && t.cs.some(k => uses(k) && (k.cols ? k.cols.some(z => !o.l.includes(z)) : (h => { walk(k.e, x => { if (x.k === "col" && !o.l.includes(x.n)) h = 1; }); return h; })(0)))) ora(12991, "column is referenced in a multi-column constraint");
        this.T.forEach(r => { if (r.cs.some(k => k.ty === "R" && k.rt === t.n && k.rc.includes(n))) { if (!o.cas) ora(12992, "cannot drop parent key column"); r.cs = r.cs.filter(k => !(k.ty === "R" && k.rt === t.n && k.rc.includes(n))); } }); t.cs = t.cs.filter(k => !uses(k)); this.I.forEach((x, k) => { if (x.t === t.n && x.ex.some(z => z.s === n)) this.I.delete(k); }); t.cols.splice(i, 1); t.rows = t.rows.map(r => r.filter((_, j) => j !== i)); this.unbind(t);
      });
      else if (o.o === "renc") { const i = ci(o.a); if (t.cols.some(x => x.n === o.b)) ora(957, `${o.b}: duplicate column name`); t.cols[i].n = o.b; const m = l => l && l.map(x => x === o.a ? o.b : x); t.cs.forEach(k => { k.cols = m(k.cols); if (k.e) walk(k.e, x => { if (x.k === "col" && x.n === o.a) x.n = o.b; }); }); this.T.forEach(r => r.cs.forEach(k => { if (k.rt === t.n) k.rc = m(k.rc); })); this.I.forEach(x => { if (x.t === t.n) x.ex.forEach(z => { if (z.s === o.a) { z.s = o.b; z.e.n = o.b; } }); }); }
      else if (o.o === "renk") (t.cs.find(k => k.n === o.a) || ora(23292, "The constraint does not exist")).n = o.b;
      else if (o.o === "ren") { this.free(o.b); this.T.delete(t.n); this.refs(t.n, o.b); t.n = o.b; this.T.set(o.b, t); }
      else if (o.o === "ro") t.ro = o.v;
      else if (o.o !== "dropun") {
        const k = t.cs.find(x => o.pk ? x.ty === "P" : x.n === o.n), dr = o.o === "dropc"; if (!k) ora(dr ? 2443 : o.o === "en" ? 2430 : 2431, dr ? "Cannot drop constraint - nonexistent constraint" : "no such constraint");
        if (o.o === "en") { t.cs = t.cs.filter(x => x !== k); try { this.addcon(t, { ...k, dis: false }, 1); } catch (e) { t.cs.push(k); throw e; } continue; }
        if ("PU".includes(k.ty)) { const ch = [...this.T.values()].flatMap(r => r.cs.filter(x => x.ty === "R" && x.rt === t.n && x.rc.join() === k.cols.join() && !x.dis).map(x => [r, x])); if (ch.length && !o.cas) ora(dr ? 2273 : 2297, dr ? "this unique/primary key is referenced by some foreign keys" : "cannot disable constraint - dependencies exist"); ch.forEach(([r, x]) => { if (dr) r.cs = r.cs.filter(y => y !== x); else x.dis = true; }); } if (dr) t.cs = t.cs.filter(x => x !== k); else k.dis = true;
      }
    }
    return `Table ${s.n} altered.`;
  }
  tystr({ ty: t }) { return t.c === "N" ? t.n === "INTEGER" ? "NUMBER(38)" : t.pr ? `NUMBER(${t.pr}${t.sc ? "," + t.sc : ""})` : t.n : t.c === "C" && t.pr ? `${t.n}(${t.pr})` : t.c === "T" ? "TIMESTAMP(6)" + (t.tz ? " WITH TIME ZONE" : t.ltz ? " WITH LOCAL TIME ZONE" : "") : "YS".includes(t.c) ? TN[t.c] : t.n; }

  /* ---------- running ---------- */
  exec(src, opt = {}) {
    this.ops = 0; this.notes = []; let m; const msg = x => ({ kind: "msg", msg: x, notes: this.notes });
    if (m = /^\s*DEFINE\s+(\w+)\s*=\s*([^]*?)\s*$/i.exec(src)) { const n = m[1].toUpperCase(); this.def[n] = m[2].replace(/^(['"])(.*)\1$/, "$2"); return msg(`DEFINE ${n} = "${this.def[n]}"`); }
    if (m = /^\s*UNDEFINE\s+(\w+)/i.exec(src)) { delete this.def[m[1].toUpperCase()]; return msg(`${m[1].toUpperCase()} undefined.`); }
    if (/&\w/.test(src)) { const miss = new Set(); src = src.replace(/&(&?)(\w+)\.?/g, (q, d, n) => { n = n.toUpperCase(); const v = opt.vars && n in opt.vars ? opt.vars[n] : this.def[n]; if (v === undefined) miss.add(n); else if (d) this.def[n] = v; return v; }); if (miss.size) return { kind: "vars", vars: [...miss] }; }
    this.rid = /\bROWID\b/i.test(src); const s = new P(src).stmt(), snap = this.snap();
    try {
      if (s.k === "query") { const r = this.query(s, null); this.lint(s); return { kind: "rows", cols: r.cols, rows: r.rows, ordered: r.ordered, keys: r.ks, notes: this.notes }; }
      const V = { ins: "inserted", insall: "inserted", upd: "updated", del: "deleted", merge: "merged" }[s.k]; if (V) { const n = this[s.k](s); this.dirty = true; this.lint(s); return { ...msg(`${n} row${n === 1 ? "" : "s"} ${V}.`), kind: "dml", n }; }
      switch (s.k) {
        case "commit": this.commit(); return msg("Commit complete.");
        case "rollback": if (s.n) { const i = this.sp.findIndex(x => x.n === s.n); if (i < 0) ora(1086, `savepoint '${s.n}' never established in this session or is invalid`); this.restore(this.sp[i].s); this.sp.length = i + 1; } else { this.restore(this.base); this.sp = []; this.dirty = false; } return msg("Rollback complete.");
        case "save": this.sp = this.sp.filter(x => x.n !== s.n); this.sp.push({ n: s.n, s: this.snap() }); return msg("Savepoint created.");
        case "desc": { const t = this.T.get(this.real(s.n)), rows = t ? t.cols.map(c => [c.n, this.nn(t, c.n) ? "NOT NULL" : null, this.tystr(c)]) : this.source({ k: "tab", n: s.n }, null).cols.map(c => [c.n, null, { N: "NUMBER", C: "VARCHAR2" }[c.ty] || TN[c.ty] || null]); return { kind: "rows", cols: ["NAME", "NULL?", "TYPE"].map(n => ({ n, ty: "C" })), rows, notes: this.notes }; }
        case "ok": return msg(s.m);
      }
      const d = this.dirty; this.commit(); const r = this.ddl(s); this.base = this.snap(); if (d) this.note("DDL commits automatically, so your earlier changes are now permanent."); return msg(r);
    } catch (e) { this.restore(snap); throw e; }
  }
  /* run a query and record what each clause did, in the order Oracle evaluates them */
  trace(src) {
    this.ops = 0; this.notes = []; this.rid = /\bROWID\b/i.test(src); const q = new P(src.replace(/&&?(\w+)\.?/g, (m, n) => this.def[n.toUpperCase()] ?? m)).stmt(); if (q.k !== "query") return null; const set = [], first = b => { if (b.k === "set") { set.push(b); return first(b.l); } return b.k === "sel" ? b : null; };
    this.tr = { q, s: q.b.k === "set" ? null : q.b.k === "sel" ? q.b : null, set, steps: [], sc: null }; if (q.b.k === "set") first(q.b); try { this.query(q, null); return this.tr.steps; } finally { this.tr = null; }
  }
  lint(s) {
    const see = e => walk(e, x => {
      if (x.k === "cmp" && [x.l, x.r].some(y => y.k === "lit" && y.v === null)) this.note("Comparing with NULL using = or <> is never true. Use IS NULL or IS NOT NULL.");
      if (x.k === "in" && x.n) { let nul = !x.r.q && x.r.l.some(y => y.k === "lit" && y.v === null); if (x.r.q) try { nul = this.query(x.r.q, null).rows.some(r => r[0] === null); } catch (e) { } if (nul) this.note("The NOT IN list contains a NULL, so the condition is never true. Use NOT EXISTS, or filter out the NULLs."); }
      if (x.k === "col" && x.plus) this.note("(+) is Oracle's old outer-join syntax. It still works, but LEFT, RIGHT and FULL OUTER JOIN are clearer.");
    });
    if (s.wh) see(s.wh); if (s.k === "query" && s.b.k === "sel") { if (s.b.wh) see(s.b.wh); if (s.f && !s.o) this.note("FETCH FIRST without ORDER BY can return any rows, not the top ones."); if (!s.b.from.length) this.note("SELECT without FROM needs Oracle 23ai or later. Earlier versions need FROM DUAL."); }
  }
  script(text, opt = {}) {
    const out = [];
    for (const { sql, at } of split(text)) {
      const old = [...this.T.values()].map(t => [t, t.rows]); /* what changed, for the 3D view */
      try { const r = this.exec(sql, opt), ch = r.kind === "rows" ? [] : old.filter(([t, x]) => this.T.get(t.n) === t && t.rows !== x).map(([t, x]) => ({ t, from: x, to: t.rows })); out.push({ sql, at, ...r, ...(ch.length ? { ch } : {}) }); if (r.kind === "vars") break; }
      catch (e) { if (!e.code && !e.lab) { if (OL.debug) throw e; e = new Lab("The lab hit a problem with this statement. It may still be valid Oracle SQL."); } out.push({ sql, at, kind: "err", msg: e.message, code: e.code, lab: e.lab, pos: e.pos === undefined ? undefined : at + e.pos }); if (opt.stop) break; }
    }
    return out;
  }
}
OL.DB = DB; OL.show = v => v === null || v === undefined ? null : typeof v === "number" ? String(v) : S(v);
/* compare a learner's result with the reference result */
OL.compare = (u, r, ordered) => {
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, bad = why => ({ ok: false, why }); if (!u || u.kind !== "rows") return bad("Your last statement doesn't return rows. This task needs a SELECT.");
  if (u.cols.length !== r.cols.length) return bad(`Your query returns ${pl(u.cols.length, "column")}; the task needs ${r.cols.length}.`); if (u.rows.length !== r.rows.length) return bad(`Your query returns ${pl(u.rows.length, "row")}; the expected result has ${r.rows.length}.`);
  const k = x => rkey(x.map(v => typeof v === "number" ? Number(v.toPrecision(10)) : v)), a = u.rows.map(k), b = r.rows.map(k), bag = l => [...l].sort().join("\u0002");
  if (bag(a) !== bag(b)) { for (let i = 0; i < u.cols.length; i++) if (bag(u.rows.map(x => k([x[i]]))) !== bag(r.rows.map(x => k([x[i]])))) return bad(`The row count is right, but the values in column ${i + 1} (${u.cols[i].n}) differ from the expected result.`); return bad("Each column holds the right values, but they are matched to the wrong rows."); }
  /* rows that tie on the ORDER BY columns may come in any order */
  const ok = r.keys ? (m => a.every((x, i) => m.get(x) === rkey(r.keys[i])))(new Map(b.map((x, i) => [x, rkey(r.keys[i])]))) : a.join("\u0002") === b.join("\u0002");
  return ordered && !ok ? bad("The rows are right but in the wrong order. Check your ORDER BY.") : { ok: true };
};
}
