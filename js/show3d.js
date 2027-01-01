/* Chooses the 3D picture for what you just ran: the steps of a query, a table before and after a change, or the table diagram */
{
const { esc } = OL, pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, noc = s => s.replace(/--[^\n]*|\/\*[^]*?\*\//g, " ").trim(), HIDE = "This statement doesn't read or change any rows, so there is nothing to show in 3D.";
/* rows that stayed, rows that changed, new rows and deleted rows */
function change(t, from, to, verbs, sql) {
  const at = new Map(from.map((r, i) => [r, i])), stay = new Set(to), pk = t.cs.find(c => c.ty === "P")?.cols.map(c => t.cols.findIndex(x => x.n === c)), key = r => OL.rkey(pk.map(i => r[i])), old = pk ? new Map(from.map((r, i) => [r, i]).filter(([r]) => !stay.has(r)).map(([r, i]) => [key(r), i])) : new Map(), place = verbs.every(v => v === "UPDATE") && from.length === to.length, mark = []; let add = 0, mod = 0; const src = new Set();
  const p = to.map((r, i) => { let k = at.get(r); if (k === undefined) { mark.push(i); k = place ? i : pk ? old.get(key(r)) : undefined; if (k === undefined) { add++; return []; } mod++; } src.add(k); return [k]; }), gone = from.length - src.size, c = new Set(verbs).size === 1 ? verbs[0] : "Changes", cols = t.cols.filter(x => !x.inv), ix = cols.map(x => t.cols.indexOf(x)), cut = l => l.slice(0, 50).map(r => ix.map(i => r[i]));
  const parts = [add && `${pl(add, "new row")}`, mod && `${pl(mod, "changed row")}`, gone && `${pl(gone, "deleted row")}`].filter(Boolean);
  return { sql, steps: [{ c: t.n + " before", n: from.length, cols, rows: cut(from), say: `The table has ${pl(from.length, "row")} before the change.` }, { c, n: to.length, cols, rows: cut(to), p: p.slice(0, 50), mark, was: from.length, say: parts.length ? `${parts.join(", ")}. Gold blocks are new or changed, and red blocks are deleted.` : "No row matched, so nothing changed." }] };
}
function one(d, l, i) {
  const r = l[i], s = noc(r.sql), name = n => n && d.T.has(n.toUpperCase()) ? n.toUpperCase() : null; let m;
  if (r.kind === "rows") {
    if ((m = /^DESC(?:RIBE)?\s+"?([\w$#]+)/i.exec(s)) && name(m[1])) return { map: name(m[1]) }; let st = null; if (/^[\s(]*(SELECT|WITH)\b/i.test(s) && !/NEXTVAL/i.test(s)) try { st = d.trace(r.sql); } catch (e) { }
    return { sql: r.sql, steps: st?.length ? st : [{ c: "Result", n: r.rows.length, cols: r.cols, rows: r.rows.slice(0, 50), say: `The result has ${pl(r.rows.length, "row")}.` }] };
  }
  if (m = /^(?:CREATE\s+(?:(?:GLOBAL|PRIVATE)\s+TEMPORARY\s+)?TABLE|ALTER\s+TABLE)\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?"?([\w$#]+)/i.exec(s)) return { map: name(m[1]) };
  if (/^(DROP|RENAME|FLASHBACK)\b.*(TABLE|\bTO\b)/is.test(s)) return { map: null };
  if ((m = /^CREATE\s+(?:UNIQUE\s+|BITMAP\s+)?INDEX\b.*?\bON\s+"?([\w$#]+)/is.exec(s) || /^CREATE\s+(?:OR\s+REPLACE\s+)?(?:PUBLIC\s+)?SYNONYM\b.*?\bFOR\s+"?([\w$#]+)/is.exec(s) || /^(?:GRANT|REVOKE)\b.*?\bON\s+"?([\w$#]+)/is.exec(s)) && name(m[1])) return { map: name(m[1]) };
  if (m = /^(?:CREATE|ALTER)\s+SEQUENCE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([\w$#]+)/i.exec(s)) { const q = `SELECT ${m[1]}.NEXTVAL FROM dual`, keep = new Map([...d.Q].map(([k, v]) => [k, { ...v }])), rows = []; try { for (let i = 0; i < 6; i++) { const x = d.exec(q); if (x.kind !== "rows") break; rows.push(x.rows[0]); } } catch (e) { } d.Q = keep; if (rows.length) return { sql: q, steps: [{ c: "Next numbers", n: rows.length, cols: [{ n: "NEXTVAL", ty: "N" }], rows, say: `The next ${rows.length === 1 ? "number" : `${rows.length} numbers`} this sequence will give. They aren't used up yet.` }] }; }
  if (r.ch?.length) { const V = x => (/^\s*(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|ROLLBACK)/i.exec(noc(x.sql)) || [, "Change"])[1].toUpperCase(), c = r.ch.find(x => new RegExp(`\\b${x.t.n.replace(/\$/g, "\\$")}\\b`, "i").test(s)) || r.ch[0]; let a = i, from = c.from; const verbs = [V(r)]; if (!/^(ROLLBACK|TRUNCATE)$/.test(verbs[0])) while (a > 0) { const q = l[a - 1], k = q.ch?.find(x => x.t === c.t); if (!k || /^(ROLLBACK|TRUNCATE)$/.test(V(q))) break; from = k.from; verbs.unshift(V(q)); a--; } return change(c.t, from, c.to, verbs, l.slice(a, i + 1).map(x => x.sql).join(" ")); }
  if (m = /^CREATE\s+(?:OR\s+REPLACE\s+)?(?:(?:NO\s*)?FORCE\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([\w$#]+)/i.exec(s)) { const q = `SELECT * FROM ${m[1]}`; try { const st = d.trace(q); if (st?.length) return { sql: q, steps: st }; } catch (e) { } }
  return null;
}
/* d: the database after the statements, l: their results. The last one that can be drawn counts */
OL.view3 = (d, l) => { if (!l?.length || l.some(r => r.kind === "err" || r.kind === "vars")) return null; for (let i = l.length - 1; i >= 0; i--) { let v = null; try { v = one(d, l, i); } catch (e) { console.warn(e); } if (v) return { ...v, d }; if (l[i].kind === "rows") break; } return { none: HIDE }; };
/* draws it into an empty element */
OL.show3 = (x, v, head = "In 3D") => {
  if (!v || OL.gl.off) return x.remove(); x.className = "show3"; if (v.none) { x.innerHTML = `<p class="mute small">${v.none}</p>`; return; }
  if ("map" in v) { x.innerHTML = `<h3>${esc(head)}</h3><div class="m3 map3d"><div class="mbar"><div class="ms" role="status"></div></div></div>`; return OL.map3(x.querySelector(".m3"), v.d, v.map); }
  x.innerHTML = `<h3>${esc(head)}</h3>${OL.machine.html()}`; OL.machine.open(x.querySelector(".m3"), v.steps, v.sql, OL.SAY, () => x.remove());
};
}
