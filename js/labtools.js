/* Tools for the SQL Lab: table diagram, join writer, and the choice of tasks for the timed SQL test */
{
const { esc, C, ADV, PROJ } = OL;
const fks = d => [...d.T.values()].flatMap(t => t.cs.filter(c => c.ty === "R" && d.T.has(c.rt)).map(c => ({ t: t.n, c: c.cols, rt: c.rt, rc: c.rc || d.T.get(c.rt).cs.find(k => k.ty === "P")?.cols || [] })));
const PLACE = { LOCATIONS: 0, JOB_GRADES: 0, DEPARTMENTS: 1, JOBS: 1, EMPLOYEES: 2, JOB_HISTORY: 2, CUSTOMERS: 0, ORDERS: 1, ORDER_ITEMS: 2, PRODUCTS: 1, TEACHERS: 0, COURSES: 1, ENROLMENTS: 2, STUDENTS: 1 };
OL.PLACE = PLACE; OL.fks = fks;
function diagram(d) {
  const W = 172, G = 58, R = 21, y = [8, 8, 8], box = {}, F = fks(d); let s = "", lines = "";
  for (const t of d.T.values()) { const k = PLACE[t.n] ?? y.indexOf(Math.min(...y)), h = 32 + t.cols.length * R + 6; box[t.n] = { k, x: 8 + k * (W + G), y: y[k], h, t }; y[k] += h + 34; }
  for (const b of Object.values(box)) { const pk = b.t.cs.find(c => c.ty === "P")?.cols || [], fk = new Set(F.filter(f => f.t === b.t.n).flatMap(f => f.c)); s += `<g><rect class="eb" x="${b.x}" y="${b.y}" width="${W}" height="${b.h}" rx="9"/><text class="et" x="${b.x + 12}" y="${b.y + 21}">${esc(b.t.n)}</text>${b.t.cols.map((c, i) => `<text class="ec${pk.includes(c.n) ? " ep" : ""}" x="${b.x + 12}" y="${b.y + 46 + i * R}">${esc(c.n.toLowerCase())}</text>${pk.includes(c.n) || fk.has(c.n) ? `<text class="ek" text-anchor="end" x="${b.x + W - 10}" y="${b.y + 46 + i * R}">${[pk.includes(c.n) ? "PK" : "", fk.has(c.n) ? "FK" : ""].filter(Boolean).join(" ")}</text>` : ""}`).join("")}</g>`; }
  F.forEach((f, n) => {
    const a = box[f.t], b = box[f.rt], py = (o, c) => o.y + 42 + Math.max(0, o.t.cols.findIndex(x => x.n === c)) * R, y1 = py(a, f.c[0]), y2 = py(b, f.rc[0]); let p;
    if (a.k === b.k) { const x = a.x + W, o = x + 26 + n * 5; p = `M${x} ${y1}C${o} ${y1} ${o} ${y2} ${x + 7} ${y2}`; } else { const r = a.k > b.k, x1 = r ? a.x : a.x + W, x2 = r ? b.x + W + 7 : b.x - 7, m = (x1 + x2) / 2; p = `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`; }
    lines += `<path class="el" marker-end="url(#ar)" d="${p}"><title>${esc(f.t)}.${esc(f.c.join(", "))} points to ${esc(f.rt)}</title></path>`;
  });
  const H = Math.max(...y) - 20, TW = 3 * W + 2 * G + 76;
  return `<div class="m3" id="map3"><div class="mbar"><div class="ms" role="status"></div></div></div><details class="rel flat"><summary>Show the flat diagram and the join conditions</summary><div class="res"><div class="src">Table diagram</div><div class="scroll erd"><svg viewBox="0 0 ${TW} ${H}" width="${TW}" height="${H}" role="img" aria-label="Diagram of the tables and their foreign keys. The list below has the same links."><defs><marker id="ar" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="ea"/></marker></defs>${lines}${s}</svg></div><p class="note">Each arrow goes from a foreign key (FK) to the primary key (PK) it points to.</p><details class="rel"><summary>The same links as join conditions</summary><ul>${F.map(f => `<li><code>${esc(f.c.map((c, i) => `${f.t}.${c} = ${f.rt}.${f.rc[i]}`).join(" AND ").toLowerCase())}</code></li>`).join("")}</ul></details></div></details>`;
}
/* shortest way between two tables through the foreign keys, written as joins */
function joinSql(d, A, B) {
  const F = fks(d).filter(f => f.t !== f.rt).sort((a, b) => (b.c[0] === b.rc[0]) - (a.c[0] === a.rc[0])), way = { [A]: null }, q = [A];
  while (q.length && !(B in way)) { const n = q.shift(); for (const f of F) { const o = f.t === n ? f.rt : f.rt === n ? f.t : null; if (o && !(o in way)) { way[o] = [n, f]; q.push(o); } } }
  if (!(B in way) || A === B) return null; const path = []; for (let n = B; n; n = way[n]?.[0]) path.unshift(n); const al = {}, used = new Set();
  path.forEach(n => { const w = n.toLowerCase().split("_").map(x => x[0]).join(""); let a = w, i = 2; while (used.has(a) || OL.RES.has(a.toUpperCase())) a = w + i++; used.add(a); al[n] = a; });
  const pick = n => { const t = d.T.get(n), k = new Set(t.cs.filter(c => c.ty === "R" || c.ty === "P").flatMap(c => c.cols)), l = t.cols.filter(c => !k.has(c.n)); return (l.length ? l : t.cols).slice(0, 2).map(c => `${al[n]}.${c.n.toLowerCase()}`); };
  const sql = `SELECT ${[...pick(A), ...pick(B)].join(", ")}\nFROM   ${A.toLowerCase()} ${al[A]}` + path.slice(1).map(n => { const f = way[n][1]; return `\nJOIN   ${n.toLowerCase()} ${al[n]} ON ${f.c.map((c, i) => `${al[f.t]}.${c.toLowerCase()} = ${al[f.rt]}.${f.rc[i].toLowerCase()}`).join(" AND ")}`; }).join("");
  return { sql, path };
}
const KINDS = { exam: ["Exam topics", 10, 30, "3 easy, 5 medium and 2 hard tasks, each from a different day where possible."], quick: ["Quick test", 5, 12, "5 tasks on the exam topics, for a short break."], extra: ["Extra topics", 6, 25, "Ranking, totals, trees and pivots. These aren't in the exam syllabus."] };
const MIX = { exam: [3, 5, 2], quick: [2, 2, 1], extra: [2, 3, 1] };
function pickTest(kind, solved) {
  const pool = Object.keys(C).filter(d => !PROJ[d] && !!ADV[d] === (kind === "extra")).flatMap(d => C[d].map((c, i) => ({ d, i, l: c.l, w: Math.random() - (solved[`${d}-${i}`] ? 0 : .6), c }))).filter(x => !/&/.test(x.c.s)).sort((a, b) => a.w - b.w), out = [], days = {};
  MIX[kind].forEach((n, k) => { for (let j = 0; j < n; j++) { const l = pool.filter(x => x.l === k + 1 && !out.includes(x)).sort((a, b) => (days[a.d] || 0) - (days[b.d] || 0)); const x = l[0]; if (x) { out.push(x); days[x.d] = (days[x.d] || 0) + 1; } } });
  return out.map(x => [x.d, x.i]);
}
Object.assign(OL, { diagram, joinSql, pickTest, KINDS });
}
