/* Practice: weak areas, flashcards on a review schedule, and endless output drills checked by the SQL engine */
{
const { S, save, bump, esc, $, color, CARDS, SEC, tests } = OL, GAP = [0, 1, 2, 4, 7, 12], NEW = 15;
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), P = a => a[R(0, a.length - 1)], day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
let db = null, mode = "home", card = null, D = null, cat = "mix";

/* ---------- flashcards: box 0 to 5, the gap grows with each box ---------- */
const st = c => S.cards[c.id], due = () => { const t = day(), old = CARDS.filter(c => st(c) && st(c).d <= t), fresh = CARDS.filter(c => !st(c)), today = CARDS.filter(c => st(c) && st(c).n === t).length; return [...old, ...fresh.slice(0, Math.max(0, NEW - today))]; };
function grade(ok) { const c = card.q.shift(), o = st(c) || { b: 0, n: day() }, b = ok ? Math.min(5, o.b + 1) : 0; S.cards[c.id] = { b, d: day(GAP[b]), n: o.n }; if (!ok) card.q.splice(Math.min(3, card.q.length), 0, c); else card.ok++; card.open = 0; bump(); save("cards", 500); draw(); }
function cards() {
  if (!card) card = { q: due(), ok: 0, open: 0 }; const c = card.q[0];
  if (!c) return `<div class="quiz"><div class="result"><b>${card.ok}</b><div><strong>${card.ok ? "cards done for today" : "No cards are due today"}</strong><br>Cards you know come back later, and the others sooner.</div></div><div class="row"><button type="button" class="btn main" data-m="home">Back to practice</button>${CARDS.some(x => !st(x)) ? `<button type="button" class="btn" data-more>Learn 10 more new cards</button>` : ""}</div></div>`;
  return `<div class="quiz"><div class="qtop"><span>Flashcards</span><span class="mute small">${card.q.length} left</span><button type="button" class="btn" data-m="home">Stop</button></div><div class="deck"><button type="button" class="flash${card.open ? " turned" : ""}" data-flip aria-expanded="${!!card.open}"><span class="side1" ${card.open ? `aria-hidden="true"` : ""}><small>${esc(SEC[c.s - 1][0])}</small><strong>${esc(c.f)}</strong><small>Say the answer, then press to turn the card (Space)</small></span>${card.open ? `<span class="side2"><small>${esc(c.f)}</small><strong>${esc(c.b)}</strong></span>` : ""}</button></div>
  ${card.open ? `<div class="row two"><button type="button" class="btn" data-g="0">Didn't know it (1)</button><button type="button" class="btn hi" data-g="1">Knew it (2)</button></div>` : ""}</div>`;
}

/* ---------- output drill: s is shown, r is run if it differs, g is given data, w is the rule ---------- */
const W = ["ORACLE", "DATABASE", "MISSISSIPPI", "CONSTRAINT", "SEQUENCE", "BANANA", "SCHEMA", "TRANSACTION"], MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const dt = (y, m, d) => `DATE '${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}'`, rd = () => dt(R(2024, 2028), R(1, 12), R(1, 28)), q1 = e => `SELECT ${e} FROM dual`;
const vals = (n, nul) => { const a = Array.from({ length: n }, () => R(1, 4)); if (nul) a[R(0, n - 1)] = null; return a.sort((x, y) => (x ?? 9) - (y ?? 9)); }, say = a => a.map(x => x ?? "NULL").join(", "), cte = (n, a) => `${n} AS (${a.map((x, i) => `SELECT ${x ?? "TO_NUMBER(NULL)"}${i ? "" : " x"} FROM dual`).join(" UNION ALL ")})`;
const ab = (s, w, nul) => { const a = vals(4, nul), b = vals(3, nul && Math.random() < .5); return { g: `Table A has x = ${say(a)}. Table B has x = ${say(b)}.`, s, r: `WITH ${cte("a", a)}, ${cte("b", b)} ${s}`, w }; };
const one = (s, w) => { const a = Array.from({ length: 4 }, () => P([10, 20, 30, 40])); a[R(0, 3)] = null; return { g: `Table T has x = ${say(a)}.`, s, r: `WITH ${cte("t", a)} ${s}`, w }; };
const G = {
  text: ["Text functions", [
    () => { const w = P(W), a = R(1, 4) * P([1, -1]); return { s: q1(`SUBSTR('${w}', ${a < 0 ? a - 1 : a}, ${R(2, 3)})`), w: "SUBSTR(text, start, length). A negative start counts from the end of the text." }; },
    () => { const w = P(["MISSISSIPPI", "BANANA", "TRANSACTION", "DATABASE"]), c = P(["A", "S", "N", "I"]); return { s: q1(`INSTR('${w}', '${c}', ${R(1, 4)}, ${R(1, 2)})`), w: "INSTR(text, search, start, occurrence). The position is counted from the first character, and 0 means not found." }; },
    () => { const w = P(["SQL", "Oracle", "27", "admin"]), f = P(["LPAD", "RPAD"]); return { s: q1(`${f}('${w}', ${R(2, 8)}, '${P(["*", "0", "-"])}')`), w: "The second argument is the final length. A longer text is cut from the right." }; },
    () => { const w = P(["BANANA", "MISSISSIPPI", "TATTOO"]), a = w.slice(1, R(2, 3)); return { s: q1(`REPLACE('${w}', '${a}', '${P(["X", "", "--"])}')`), w: "REPLACE changes every occurrence. An empty replacement removes the text." }; },
    () => ({ s: q1(`INITCAP('${P(["oracle sql exam", "north-east region", "o''neil and sons", "data_base admin"])}')`), w: "INITCAP starts a new word after any character that isn't a letter or digit." }),
    () => { const w = P(W); return { s: q1(`LENGTH(SUBSTR('${w}', ${R(2, 6)}))`), w: "Without a length, SUBSTR goes to the end of the text. Work from the inside out." }; } ]],
  num: ["Number functions", [
    () => { const n = R(1000, 9999) + R(11, 99) / 100; return { s: q1(`${P(["ROUND", "TRUNC"])}(${n}, ${P([1, 0, -1, -2])})`), w: "ROUND goes to the nearest value and TRUNC just cuts. A negative precision works left of the decimal point." }; },
    () => ({ s: q1(`MOD(${R(5, 40) * P([1, 1, -1])}, ${R(3, 9)})`), w: "MOD gives the remainder, with the sign of the first argument." }),
    () => { const n = -(R(1, 9) + R(1, 9) / 10); return { s: q1(`${P(["CEIL", "FLOOR", "TRUNC", "ROUND"])}(${P([n, -n])})`), w: "CEIL goes up and FLOOR goes down on the number line. TRUNC goes towards zero. ROUND sends .5 away from zero." }; },
    () => ({ s: q1(`${R(2, 9)} + ${R(2, 9)} * ${R(2, 5)} - ${R(1, 9)}`), w: "Multiplication and division come before addition and subtraction." }) ]],
  date: ["Date functions", [
    () => { const m = R(1, 12), y = R(2024, 2028), l = new Date(y, m, 0).getDate(); return { s: q1(`ADD_MONTHS(${dt(y, m, P([l, l, 15, 30 > l ? l : 30]))}, ${P([1, -1, 2, 6])})`), w: "The day is kept if it exists. The last day of a month always goes to the last day of the new month." }; },
    () => { const d = rd(); return { s: q1(`LAST_DAY(${d})`), w: "2024 and 2028 are leap years, so February has 29 days." }; },
    () => ({ s: q1(`${P(["ROUND", "TRUNC"])}(${dt(R(2024, 2028), R(1, 12), P([1, 15, 16, 28]))}, '${P(["MONTH", "YEAR"])}')`), w: "ROUND to MONTH goes up from day 16, and ROUND to YEAR from 1 July. TRUNC always goes to the start." }),
    () => { const y = R(2024, 2028), m = R(1, 11), d = R(1, 20); return { s: q1(`${dt(y, m, d + R(1, 8))} - ${dt(y, m, d)}`), w: "A date minus a date is a number of days." }; },
    () => { const d = R(1, 28), y = R(2024, 2027); return { s: q1(`MONTHS_BETWEEN(${dt(y, R(1, 12), d)}, ${dt(y + R(0, 1), R(1, 12), d)})`), w: "The result is negative if the first date is earlier, and whole if both fall on the same day of the month." }; } ]],
  conv: ["Conversion and formats", [
    () => { const d = dt(R(2024, 2028), R(1, 12), R(1, 9)); return { s: q1(`TO_CHAR(${d}, '${P(["DD/MM/YY", "fmDD Month YYYY", "YYYY-MM", "DD-MON-YYYY", "fmDDth \"of\" Month", "Q"])}')`), w: "fm removes padding and leading zeros, TH adds the ending, Q is the quarter, and the case of the element sets the case of the output." }; },
    () => { const n = P([R(1, 9) / 10, R(100, 9999), R(1000, 9999) + .5]); return { s: q1(`TO_CHAR(${n}, '${P(["FM9,999.00", "FM0000", "FM$9,990.0", "FM999"])}')`), w: "9 shows a digit only if needed, and 0 always shows one. If the whole part doesn't fit, you get # signs." }; },
    () => ({ s: q1(`'${R(2, 30)}' ${P(["+", "||", "*"])} ${R(2, 9)}`), w: "Arithmetic converts text to a number. || converts numbers to text." }),
    () => ({ s: q1(`TO_CHAR(TO_DATE('${String(R(10, 99))}', 'RR'), 'YYYY')`), w: "With RR, 00 to 49 mean 2000 to 2049, and 50 to 99 mean 1950 to 1999." }) ]],
  nul: ["NULL handling", [
    () => { const a = P(["NULL", R(1, 9)]); return { s: q1(`NVL2(${a}, ${R(10, 19)}, ${R(20, 29)})`), w: "NVL2(a, b, c): b if a is not NULL, otherwise c." }; },
    () => { const a = R(3, 5), b = R(3, 5); return { s: q1(`NVL(NULLIF(${a}, ${b}), 0)`), w: "NULLIF gives NULL if the two are equal, otherwise the first value. NVL then replaces a NULL." }; },
    () => ({ s: q1(`COALESCE(NULL, ${P(["NULL", R(1, 5)])}, ${R(6, 9)}) ${P(["+ NULL", "* 2", "+ 1"])}`), w: "COALESCE gives the first value that isn't NULL. Arithmetic with NULL gives NULL." }),
    () => ({ s: q1(`'${P(["A", "X"])}' || NULL || ${R(1, 9)}`), w: "Concatenation ignores NULL." }),
    () => one(`SELECT ${P(["COUNT(*)", "COUNT(x)", "COUNT(DISTINCT x)", "SUM(x)", "AVG(x)", "MAX(x)"])} FROM t`, "COUNT(*) counts all rows. All other group functions ignore NULL, and AVG divides by the number of non-null values."),
    () => one(`SELECT COUNT(*) FROM t WHERE x ${P(["<> 10", "NOT IN (10, 20)", "NOT IN (10, NULL)", "> 10 OR x IS NULL", "= NULL"])}`, "A comparison with NULL is unknown, so the row isn't returned. NOT IN with a NULL in the list returns nothing.") ]],
  rows: ["Joins and sets: count the rows", [
    () => ab(`SELECT COUNT(*) FROM a ${P(["JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL JOIN"])} b ON a.x = b.x`, "Each match makes a row, so duplicates multiply. NULL matches nothing. Outer joins add the unmatched rows.", 1),
    () => ab(`SELECT COUNT(*) FROM (SELECT x FROM a ${P(["UNION", "UNION ALL", "INTERSECT", "MINUS"])} SELECT x FROM b)`, "Only UNION ALL keeps duplicates. For set operators two NULLs are equal.", 1),
    () => ab(`SELECT COUNT(*) FROM a WHERE x ${P(["IN", "NOT IN"])} (SELECT x FROM b)`, "If B contains a NULL, NOT IN returns no rows.", 1),
    () => ab(`SELECT COUNT(*) FROM a WHERE x > ${P(["ALL", "ANY"])} (SELECT x FROM b)`, "> ALL means more than the maximum, and > ANY more than the minimum."),
    () => ab("SELECT COUNT(*) FROM a CROSS JOIN b", "A cross join pairs every row with every row.") ]],
};
function next() {
  db = db || new OL.DB(); for (let k = 0; k < 30; k++) { const c = cat === "mix" ? P(Object.keys(G)) : cat, x = P(G[c][1])(), r = db.script(x.r || x.s)[0]; if (r.kind !== "rows" || x.s === D?.s || /\.\d{3}/.test(OL.show(r.rows[0][0]) || "")) continue; D = { ...x, c, v: OL.show(r.rows[0][0]), ty: r.cols[0].ty, n: D?.n || 0, ok: D?.ok || 0, run: D?.run || 0 }; return; }
}
const same = a => { a = a.trim(); const v = D.v; if (v === null) return /^(null|)$/i.test(a) && a !== ""; if (D.ty === "N") return a !== "" && Number(a) === Number(v); return D.ty === "C" ? a === v.trim() : a.toUpperCase() === v.toUpperCase(); };
function answer(a) { D.a = a; D.right = same(a); D.near = !D.right && D.v !== null && a.trim().toUpperCase() === D.v.trim().toUpperCase(); D.n++; if (D.right) { D.ok++; D.run++; } else D.run = 0; const s = S.drill[D.c] || [0, 0]; S.drill[D.c] = [s[0] + (D.right ? 1 : 0), s[1] + 1]; bump(); save("drill", 1500); draw(); }
function drill() {
  if (!D) next(); const done = D.a !== undefined;
  return `<div class="quiz"><div class="qtop"><span>What does it return?</span><span class="mute small">${D.ok} of ${D.n} right${D.run > 2 ? `, ${D.run} in a row` : ""}</span><button type="button" class="btn" data-m="home">Stop</button></div>
  <label class="row" style="margin-top:14px"><span class="mute small">Topic</span><select id="dcat"><option value="mix">All topics mixed</option>${Object.entries(G).map(([k, g]) => `<option value="${k}" ${cat === k ? "selected" : ""}>${g[0]}</option>`).join("")}</select></label>${D.g ? `<p class="q" style="font-size:17px">${esc(D.g)}</p>` : ""}<pre class="sql" style="margin-top:16px;font-size:17px">${color(D.s)}</pre>
  <form id="df" class="row"><input type="text" id="da" aria-label="Your answer" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the exact result, or NULL" value="${done ? esc(D.a) : ""}" ${done ? "readonly" : ""} style="flex:1 1 240px"><button class="btn main">${done ? "Next" : "Check"}</button>${done ? "" : `<button type="button" class="btn" data-idk>I don't know</button>`}</form><p class="mute small" style="margin-top:8px">${D.ty === "D" ? "Write dates like 05-JAN-27." : D.ty === "C" ? "Capital and small letters count." : "&nbsp;"}</p>
  ${done ? `<div class="why ${D.right ? "good" : "miss"}" role="status"><strong>${D.right ? "Correct" : D.near ? "Right letters, wrong case" : "Not quite"}</strong>${D.right ? "" : `The result is <code><b>${D.v === null ? "NULL" : esc(D.v.trim())}</b></code>. `}${esc(D.w)}</div>` : ""}</div>`;
}

/* ---------- start page ---------- */
function home() {
  const n = due().length, known = CARDS.filter(c => st(c)?.b >= 3).length, r = tests.ready(), dr = Object.entries(G).map(([k, g]) => [g[0], S.drill[k]]).filter(x => x[1]);
  return `<div class="head"><div><h1>Practice</h1><p class="mute">Short sessions for spare time. Ten minutes a day keeps old topics fresh.</p></div></div>
  <div class="cards big3"><div class="test"><h3>Weak areas</h3><p class="mute small">Up to 15 questions chosen from your weakest sections and past mistakes, on topics you have started.</p>${r.weak.length ? `<p class="small">Focus: <b>${esc(SEC[r.weak[0] - 1][0])}</b></p>` : ""}<button type="button" class="btn main" data-smart>Start</button></div>
  <div class="test"><h3>Flashcards</h3><p class="mute small">${CARDS.length} cards with the facts and traps of the exam, repeated after longer and longer gaps.</p><p class="small"><b>${n}</b> for today, ${known} known well</p><button type="button" class="btn main" data-m="cards">${n ? "Review cards" : "Open cards"}</button></div>
  <div class="test"><h3>What does it return?</h3><p class="mute small">Endless small queries. Work out the result in your head, as you have to in the exam.</p>${dr.length ? `<p class="small">${dr.reduce((a, x) => a + x[1][0], 0)} of ${dr.reduce((a, x) => a + x[1][1], 0)} right so far</p>` : ""}<button type="button" class="btn main" data-m="drill">Start</button></div></div>
  ${dr.length ? `<h2>Your results by drill topic</h2><div class="bars">${dr.map(([t, [a, b]]) => `<div><span>${esc(t)}</span><i><b style="width:${a / b * 100}%"></b></i><span>${a} of ${b}</span></div>`).join("")}</div>` : ""}`;
}
function draw() { const el = $("v-practice"); el.innerHTML = mode === "cards" ? cards() : mode === "drill" ? drill() : home(); const f = mode === "drill" ? $("da") : mode === "cards" ? el.querySelector("[data-g='1'],[data-flip]") : null; if (f) f.focus({ preventScroll: true }); }
const go = m => { mode = m; if (m === "cards") card = null; if (m === "drill") D = null; draw(); scrollTo(0, 0); };
$("v-practice").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if (d.m) go(d.m); else if ("smart" in d) tests.start("smart"); else if ("flip" in d) { card.open = card.open ? 0 : 1; draw(); } else if (d.g) grade(+d.g); else if ("more" in d) { card = { q: CARDS.filter(c => !st(c)).slice(0, 10), ok: 0, open: 0 }; draw(); } else if ("idk" in d) answer(""); });
$("v-practice").addEventListener("submit", e => { e.preventDefault(); if (D.a !== undefined) { next(); return draw(); } const a = $("da").value; if (a.trim()) answer(a); });
$("v-practice").addEventListener("change", e => { if (e.target.id === "dcat") { cat = e.target.value; next(); draw(); } });
addEventListener("keydown", e => { if (location.hash !== "#practice" || mode !== "cards" || !card?.q.length || !card.open) return; if (e.key === "1" || e.key === "2") { e.preventDefault(); grade(e.key === "2"); } });
OL.practice = { draw, go: m => { mode = m; card = D = null; location.hash === "#practice" ? draw() : location.hash = "#practice"; }, due: () => due().length, busy: () => mode !== "home", G, test: { next: c => { cat = c; next(); return D; } } };
}
