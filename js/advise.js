/* Looks at a statement that runs, and points out traps and clearer ways to write it */
{
const dateish = t => t === "D" || t === "T";
OL.advise = (sql, db) => {
  const out = [], add = (r, t, w) => { if (!out.some(x => x.t === t)) out.push({ r, t, w }); }; let q; try { q = new OL.P(sql).stmt(); } catch (e) { return out; }
  const low = s => String(s).toLowerCase(), leaf = f => f.k === "join" ? [...leaf(f.l), ...leaf(f.r)] : [f], strip = e => e && e.k === "par" ? strip(e.e) : e;
  const cols = (e, l = []) => { if (!e || typeof e !== "object") return l; if (Array.isArray(e)) { e.forEach(x => cols(x, l)); return l; } if (e.k === "col") l.push(e); if (e.k === "query") return l; Object.entries(e).forEach(([k, v]) => { if (v && typeof v === "object" && k !== "p") cols(v, l); }); return l; }, agg = e => { let f = false; (function go(x) { if (!x || typeof x !== "object" || f) return; if (x.k === "agg") { f = true; return; } if (x.k === "query") return; Object.values(x).forEach(go); })(e); return f; };
  const conj = e => { e = strip(e); return !e ? [] : e.k === "and" ? [...conj(e.l), ...conj(e.r)] : [e]; };
  function block(s, Q) {
    const src = (s.from || []).flatMap(leaf), tab = {}; src.forEach(f => { if (f.k === "tab") { const t = db.T.get(db.real(f.n)); if (t) tab[f.a || f.n] = t; } });
    const look = c => { for (const [a, t] of Object.entries(tab)) { if (c.tb && c.tb !== a) continue; const x = t.cols.find(k => k.n === c.n); if (x) return { x, t, free: !db.nn(t, c.n) }; } return null; };
    const conds = [s.wh, s.h, ...(function on(l) { return l.flatMap(f => f.k === "join" ? [f.on, ...on([f.l, f.r])] : []); })(s.from || [])];
    const go = e => {
      if (!e || typeof e !== "object") return; if (Array.isArray(e)) return e.forEach(go); if (e.k === "query") return;
      if (e.k === "cmp") {
        for (const [a, b] of [[strip(e.l), strip(e.r)], [strip(e.r), strip(e.l)]]) {
          if (b?.k === "lit" && b.v === null) add(3, "Nothing is equal to NULL", "A comparison with NULL is never true. Use IS NULL or IS NOT NULL.");
          if (a?.k === "col" && b?.k === "lit" && typeof b.v === "string") { const c = look(a); if (c?.x.ty.c === "N") add(2, `${low(a.n)} is a number`, `Oracle has to convert '${b.v}'. Write ${b.v} without quotes.`); if (dateish(c?.x.ty.c)) add(3, `${low(a.n)} is a date`, `Comparing it with text depends on the date format of the session. Write DATE 'YYYY-MM-DD' or use TO_DATE.`); }
          if (a?.k === "fn" && b?.k === "lit" && /^(UPPER|LOWER|TO_CHAR|TRUNC|SUBSTR|NVL)$/.test(a.n) && a.a[0]?.k === "col") { const c = look(a.a[0]), d = dateish(c?.x.ty.c); if (c) add(1, `A function on ${low(a.a[0].n)}`, d ? `A normal index on ${low(a.a[0].n)} can't help here. Comparing the date itself, such as >= DATE '2016-01-01' AND < DATE '2017-01-01', is faster on big tables.` : `A normal index on ${low(a.a[0].n)} can't help here. On big tables you would create an index on ${a.n}(${low(a.a[0].n)}).`); }
          if (e.op === "<>" && a?.k === "col" && b?.k === "lit" && b.v !== null && look(a)?.free) add(1, `<> leaves out NULL`, `Rows with no ${low(a.n)} aren't returned. Add OR ${low(a.n)} IS NULL if you want them too.`);
        }
      }
      if (e.k === "like" && e.r?.k === "lit" && typeof e.r.v === "string" && !/[%_]/.test(e.r.v)) add(2, "LIKE without % or _", "This works like =. Use =, or add a wildcard such as 'S%'.");
      if (e.k === "btw" && strip(e.a)?.k === "lit" && strip(e.b)?.k === "lit" && typeof e.a.v === "number" && typeof e.b.v === "number" && e.a.v > e.b.v) add(3, "BETWEEN needs the lower value first", `BETWEEN ${e.a.v} AND ${e.b.v} is never true.`);
      if (e.k === "in" && e.n && e.r.q) { const s2 = e.r.q.b, it = s2.k === "sel" && s2.items[0]?.e, f = s2.k === "sel" && s2.from?.[0], t = f && f.k === "tab" && db.T.get(db.real(f.n)); if (it?.k === "col" && t && t.cols.some(c => c.n === it.n) && !db.nn(t, it.n) && !conj(s2.wh).some(x => x.k === "isnull" && x.n)) add(3, "NOT IN and NULL", `If the subquery returns one NULL ${low(it.n)}, you get no rows at all. Add WHERE ${low(it.n)} IS NOT NULL, or use NOT EXISTS.`); }
      if (e.k === "or" && [e.l, e.r].some(x => x.k === "and")) add(2, "AND comes before OR", "Put parentheses around the parts that belong together, so that nobody has to guess.");
      Object.entries(e).forEach(([k, v]) => { if (k !== "p") go(v); });
    }; conds.forEach(go);
    if ((s.from || []).length > 1) { if (!s.wh) add(3, "Every row with every row", "Tables separated by a comma, without a condition, give a Cartesian product."); else if (!/\(\+\)/.test(sql)) add(1, "Use JOIN ... ON", "It keeps the join conditions apart from the filters, so a missing one is easier to see."); }
    if (s.items?.some(i => i.star && !i.tb) && (s.from || []).some(f => !(f.k === "sub" || f.k === "pivot" || f.k === "unpivot" || f.lat))) add(0, "SELECT *", "Fine for a quick look. In a program, name the columns, because the table can change.");
    if (s.d && s.g) add(1, "DISTINCT with GROUP BY", "GROUP BY already gives one row for each group, so DISTINCT is often not needed.");
    if (s.h && s.g) conj(s.h).forEach(c => { if (!agg(c) && cols(c).length && c.k !== "grouping" && !/GROUPING/i.test(sql)) add(2, "This condition could be in WHERE", "HAVING has a condition without a group function. In WHERE, it removes the rows before they are grouped."); });
    /* a filter on the optional side of an outer join */
    const opt = new Set(); (function w(f) { if (f.k !== "join") return; w(f.l); w(f.r); if (f.ty === "LEFT" && !f.ap) leaf(f.r).forEach(x => opt.add(x.a || x.n)); if (f.ty === "RIGHT") leaf(f.l).forEach(x => opt.add(x.a || x.n)); })((s.from || [])[0] || {});
    if (opt.size) conj(s.wh).forEach(c => { if (!["cmp", "in", "like", "btw"].includes(c.k) || c.n) return; const k = cols(c).find(x => x.tb && opt.has(x.tb)); if (k && !/NVL|COALESCE|CASE|DECODE/i.test(JSON.stringify(c))) add(3, "The outer join has no effect", `The condition on ${low(k.tb)}.${low(k.n)} in WHERE removes the rows without a match. Move it into ON to keep them.`); });
    const lim = conds.some(c => c && /"k":"rownum"/.test(JSON.stringify(c))); if (Q?.f && !Q.o) add(2, "FETCH without ORDER BY", "Without an order, Oracle may return any rows."); if (lim && Q?.o && (s.from || []).length) add(3, "ROWNUM comes before ORDER BY", "The rows are numbered first and sorted afterwards. Sort in a subquery, or use FETCH FIRST.");
    if (Q?.o?.some(o => o.e.k === "lit" && typeof o.e.v === "number")) add(0, "Sorting by a position", "ORDER BY 2 is correct, but it sorts by something else as soon as the column list changes. A name is safer.");
  }
  (function walk(x, Q) { if (!x || typeof x !== "object") return; if (Array.isArray(x)) return x.forEach(y => walk(y, Q)); if (x.k === "query") { if (x.b.k === "sel") { block(x.b, x); Object.entries(x.b).forEach(([k, v]) => k !== "p" && walk(v)); } else walk(x.b); walk(x.w); walk(x.o); return; } if (x.k === "sel") block(x, null); if (x.k === "upd" || x.k === "del") block({ from: [{ k: "tab", n: x.t.n, a: x.t.a }], wh: x.wh, items: [] }, null); Object.entries(x).forEach(([k, v]) => k !== "p" && walk(v)); })(q);
  return out.sort((a, b) => b.r - a.r).slice(0, 3);
};
}
