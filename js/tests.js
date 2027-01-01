/* Mock tests: topic tests, reviews, the timed exam, your own tests, questions made from SQL tasks, results, earlier tests and the question bank */
{
const { S, save, esc, $, color, Q, PLAN, SEC } = OL, RK = "oz171-run", PASS = 65, PACE = 120;
const ALL = Object.entries(Q).flatMap(([d, l]) => l.map((q, i) => ({ id: d + "-" + i, day: +d, ...q }))), BY = Object.fromEntries(ALL.map(q => [q.id, q])), QQ = x => x.g || BY[x.id];
const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.floor(Math.random() * i--); [a[i], a[j]] = [a[j], a[i]]; } return a; }, pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
/* questions you have met go to the back of the queue */
const pick = (l, n) => shuffle(l).sort((a, b) => (S.seen[a.id] || 0) - (S.seen[b.id] || 0)).slice(0, n);
/* n questions shared over the sections by their weight in the exam */
function quota(pool, secs, n) {
  const sum = secs.reduce((a, s) => a + SEC[s - 1][1], 0), want = secs.map(s => { const x = n * SEC[s - 1][1] / sum; return { s, k: Math.floor(x), r: x % 1 }; }); let left = n - want.reduce((a, x) => a + x.k, 0); [...want].sort((a, b) => b.r - a.r).forEach(x => { if (left-- > 0) x.k++; });
  const out = want.flatMap(x => pick(pool.filter(q => q.d === x.s), x.k)), has = new Set(out.map(q => q.id)); return [...out, ...pick(pool.filter(q => !has.has(q.id)), n - out.length)];
}
const ALLS = SEC.map((_, i) => i + 1);
/* recent answers per section (last 20), a score estimate, and the sections that would gain most */
const acc = s => { const r = S.rec[s] || ""; if (r) return [[...r].filter(c => c === "1").length, r.length]; return S.sec[s] || [0, 0]; };
function ready() {
  const l = SEC.map(([, w], i) => { const [a, n] = acc(i + 1); return { s: i + 1, w, n, p: n ? a / n : null }; }), k = l.filter(x => x.n >= 3), cw = k.reduce((a, x) => a + x.w, 0);
  return { known: k.length, est: k.length ? Math.round(k.reduce((a, x) => a + x.w * x.p, 0) / cw * 100) : null, weak: k.filter(x => x.p < .85).sort((a, b) => b.w * (1 - b.p) - a.w * (1 - a.p)).map(x => x.s) };
}
function smart() {
  const t = Math.max(1, Math.min(20, Math.round((new Date().setHours(0, 0, 0, 0) - new Date(S.start + "T00:00")) / 864e5) + 1)), on = new Set(Object.keys(Q).filter(d => S.runs.full || +d <= t || S.days[d]?.done || S.runs[d]));
  const w = q => { const [a, n] = acc(q.d); return (SEC[q.d - 1][1] / 5 * (1.1 - (n ? a / n : .5)) + (S.miss[q.id] ? 3 : 0)) / (1 + (S.seen[q.id] || 0) * .5); }, out = [], c = {}; let pool = ALL.filter(q => on.has(String(q.day)));
  while (out.length < 15 && pool.length) { let x = Math.random() * pool.reduce((a, q) => a + w(q), 0), i = 0; while (i < pool.length - 1 && (x -= w(pool[i])) > 0) i++; const q = pool.splice(i, 1)[0]; c[q.d] = (c[q.d] || 0) + 1; if (c[q.d] === 6) { const r = pool.filter(z => z.d !== q.d); if (r.length + out.length >= 14) pool = r; } out.push(q); } return out;
}
const stars = () => ALL.filter(q => S.star[q.id]), SPECS = {
  full: { t: "Full mock exam", n: 60, min: 120, day: [18, 19], get: () => quota(ALL, ALLS, 60) },
  rev1: { t: "Review test 1: sections 1 to 3", n: 27, min: 54, day: [8], get: () => quota(ALL.filter(q => q.d <= 3), [1, 2, 3], 27) },
  rev2: { t: "Review test 2: sections 1 to 6", n: 39, min: 78, day: [12], get: () => quota(ALL.filter(q => q.d <= 6), [1, 2, 3, 4, 5, 6], 39) },
  smart: { t: "Weak areas", get: smart }, miss: { t: "My mistakes", get: () => pick(ALL.filter(q => S.miss[q.id]), 20) }, star: { t: "Bookmarked questions", get: () => pick(stars(), 20) },
  query: { t: "Which query is right?", get: () => OL.gen(10) }, custom: { t: "My own test" },
};
/* ---------- your own test ---------- */
const SRC = { all: ["All questions", () => true], new: ["Only new to me", q => !S.seen[q.id]], miss: ["Wrong or guessed before", q => S.miss[q.id]], star: ["Bookmarked", q => S.star[q.id]], multi: ["More than one right answer", q => q.a.length > 1], sql: ["With SQL to read", q => q.s || q.c.some(c => /^(SELECT|CREATE|ALTER|INSERT|GRANT|DROP)\b/.test(c))] };
const cfg = () => ({ n: 20, src: "all", pace: 0, fb: 1, g: 1, ...S.cfg, s: Array.isArray(S.cfg.s) && S.cfg.s.length ? S.cfg.s.filter(s => SEC[s - 1]) : ALLS });
const poolOf = c => ALL.filter(q => c.s.includes(q.d) && SRC[c.src][1](q)), genOk = c => c.g && c.src === "all" && c.s.some(s => OL.genSections().includes(s));
function own(c) { if (c.ids) return shuffle(c.ids.map(i => BY[i]).filter(Boolean)); const g = genOk(c) ? OL.gen(Math.round(c.n * .25), c.s) : []; return [...g, ...quota(poolOf(c), c.s, c.n - g.length)]; }

const spec = id => SPECS[id] || { t: `Day ${id}: ${PLAN[id - 1].t.replace(/ \+ practice.*/, "")}`, day: [+id], topic: 1, get: () => pick(ALL.filter(q => q.day === +id), 10) };
const count = id => id === "miss" ? Object.keys(S.miss).filter(k => BY[k]).length : id === "star" ? stars().length : id === "smart" ? 15 : id === "query" ? 10 : SPECS[id] ? SPECS[id].n || 0 : Math.min(10, Q[id].length);
let R = null, tick = null, rf = "wrong", bank = null;
try { const r = JSON.parse(localStorage.getItem(RK)); if (r && r.q && r.q.every(QQ)) { R = r; if (R.fb === undefined) R.fb = R.end ? 0 : 1; } } catch (e) { }
const keep = () => { try { R ? localStorage.setItem(RK, JSON.stringify(R)) : localStorage.removeItem(RK); } catch (e) { } };
const fits = (a, k) => a.length === k.length && k.every(i => a.includes(i)), right = x => fits(x.a, QQ(x).a), pct = r => Math.round(r.right / r.n * 100), sc = p => `<span class="score ${p >= PASS ? "pass" : "fail"}">${p}%</span>`, title = r => r.t || spec(r.id).t;

function start(id, c) {
  const s = spec(id), l = id === "custom" ? own(c = c || cfg()) : s.get(); if (!l.length) return; l.forEach(q => { if (!q.g) S.seen[q.id] = (S.seen[q.id] || 0) + 1; }); const min = id === "custom" ? c.pace ? Math.ceil(l.length * c.pace / 60) : 0 : s.min || 0; bank = null; rf = "wrong";
  R = { id, t: c?.t, i: 0, q: shuffle(l).map(q => ({ id: q.id, ...(q.g ? { g: q } : {}), o: shuffle(q.c.map((_, i) => i)), a: [], f: 0, done: 0 })), min, end: min ? Date.now() + min * 6e4 : 0, fb: min ? 0 : id === "custom" ? +c.fb : 1, over: 0, t0: Date.now() };
  save("stats"); keep(); location.hash === "#tests" ? draw() : location.hash = "#tests"; scrollTo(0, 0);
}
const lap = () => { const x = R.q[R.i], n = Date.now(); x.ms = (x.ms || 0) + Math.min(n - (R.t0 || n), 6e5); R.t0 = n; };
const scored = r => r.fb ? r.q.filter(x => x.done) : r.q;
function finish() {
  if (!R.over) lap(); const l = scored(R), ok = l.filter(right).length; clearInterval(tick); R.over = 1; R.rv = 0; R.right = ok; R.n = l.length; if (!R.n) { R = null; keep(); return draw(); }
  l.forEach(x => { const s = QQ(x).d, r = right(x), c = S.sec[s] || [0, 0]; S.sec[s] = [c[0] + (r ? 1 : 0), c[1] + 1]; S.rec[s] = ((S.rec[s] || "") + (r ? "1" : "0")).slice(-20); if (x.g) return; if (!r) S.miss[x.id] = 1; else if (x.u) S.miss[x.id] = 2; else delete S.miss[x.id]; }); OL.bump(l.length); save("stats");
  S.runs[R.id] = [...(S.runs[R.id] || []), { at: Date.now(), right: ok, n: R.n }].slice(-12); save("t-" + R.id);
  if (R.n >= 5) { S.att["a" + Date.now()] = { id: R.id, t: R.t || "", right: ok, n: R.n, min: R.min, fb: R.fb, q: l.filter(x => !x.g).map(x => [x.id, x.a.join(""), Math.round((x.ms || 0) / 1e3), x.u ? 1 : 0, x.f ? 1 : 0, (x.h || []).join("")]) }; Object.keys(S.att).sort().slice(0, -8).forEach(k => delete S.att[k]); save("bank"); }
  const s = spec(R.id); if (s.day) { const d = s.day.find(x => S.days[x]?.score == null) || s.day[s.day.length - 1]; S.days[d] = { ...S.days[d], score: Math.max(pct(R), Number(S.days[d]?.score) || 0) }; save("d" + d); } keep(); rf = l.some(x => !right(x)) ? "wrong" : "all"; draw(); scrollTo(0, 0);
}

/* ---------- one question ---------- */
const opts = (x, show) => { const q = QQ(x); return x.o.map((i, n) => { const on = x.a.includes(i), ok = q.a.includes(i), out = !show && x.x?.includes(i), code = q.g || /^(SELECT|CREATE|ALTER|INSERT|GRANT|DROP|WITH|DELETE|UPDATE|MERGE)\b/.test(q.c[i]); return `<div class="ow${out ? " out" : ""}"><button type="button" class="opt${q.a.length > 1 ? " multi" : ""}${on ? " on" : ""}${show ? ok ? " right" : on ? " wrong" : "" : ""}" data-o="${i}" aria-pressed="${on}" ${show ? "disabled" : ""}><span>${q.g ? `<pre>${color(q.c[i])}</pre>` : code ? `<code>${color(q.c[i])}</code>` : esc(q.c[i])}${show && q.w ? `<small>${esc(q.w[i])}</small>` : ""}</span>${show && ok ? "<b>Correct</b>" : show && on ? "<b>Your answer</b>" : ""}</button>${show ? "" : `<button type="button" class="xo" data-x="${i}" aria-pressed="${!!out}" aria-label="${out ? "Bring back" : "Cross out"} choice ${n + 1}" title="Cross out">✕</button>`}</div>`; }).join(""); };
const stem = q => `<p class="q">${q.g ? `<span class="mute small" style="display:block;font-weight:600">Which query is right? ${{ shop: "Shop", uni: "University" }[q.set] || "HR"} tables</span>` : ""}${esc(q.q)}${q.a.length > 1 ? ` <span class="mute">(Choose ${q.a.length}.)</span>` : ""}</p>${q.s ? `<pre class="sql">${color(q.s)}</pre>` : ""}`;
const star = x => x.g ? "" : `<button type="button" class="btn" data-star="${x.id}" aria-pressed="${!!S.star[x.id]}">${S.star[x.id] ? "★ Bookmarked" : "☆ Bookmark"}</button>`;
const why = (x, plain) => { const q = QQ(x), ok = right(x), link = q.t ? `<a href="#lab" data-try="${q.id}">Try the SQL in the lab</a>` : q.g ? `<a href="#lab" data-task="${q.id.slice(2)}">Write it yourself in the lab</a>` : "", d3 = plain || !sql3(q) || OL.gl.off ? "" : `<div class="row" style="margin-top:10px"><button type="button" class="btn" data-v3="${q.id}">Show in 3D</button></div>`; return `<div class="why ${plain ? "" : ok ? "good" : "miss"}">${plain ? "" : `<strong>${ok ? x.u ? "Correct, but you weren't sure" : "Correct" : x.a.length ? "Not quite" : "Not answered"}</strong>`}${esc(q.e)} ${link}${d3}</div>`; };
/* the SQL of a question in 3D: the right query, or the one you chose */
const sql3 = q => q.g ? q.c[q.a[0]] : q.t ? q.t[0] : null;
function show3(box, q, x) { box.innerHTML = `<div></div>`; const mine = q.g && x && x.a.length && x.a[0] !== q.a[0] ? q.c[x.a[0]] : null, go = (s, h) => { const d = new OL.DB(q.g ? q.set || "hr" : "hr"); box.lastElementChild.replaceWith(document.createElement("div")); OL.show3(box.lastElementChild, OL.view3(d, d.script(s)), h); }; if (mine) { box.innerHTML = `<div class="seg" style="margin-top:22px"><button type="button" aria-pressed="true">Right query</button><button type="button" aria-pressed="false">Your query</button></div><div></div>`; const [a, b] = box.querySelectorAll(".seg button"), set = k => { a.setAttribute("aria-pressed", !k); b.setAttribute("aria-pressed", !!k); k ? go(mine, "Your query in 3D") : go(sql3(q), "The right query in 3D"); }; a.onclick = e => { e.stopPropagation(); set(0); }; b.onclick = e => { e.stopPropagation(); set(1); }; } go(sql3(q), q.g ? "The right query in 3D" : "This SQL in 3D"); }
const full = x => `<div class="review">${stem(QQ(x))}<div class="opts">${opts(x, 1)}</div>${why(x)}<div class="row small" style="margin-top:10px">${star(x)}<span class="mute">${esc(SEC[QQ(x).d - 1][0])}${x.ms ? `, ${Math.round(x.ms / 1e3)} seconds` : ""}</span></div></div>`;

/* ---------- start page ---------- */
function readyBox() {
  const r = ready(), f = (S.runs.full || []).slice(-8); if (r.est === null) return "";
  return `<div class="ready"><div><p class="small">Estimated exam score</p><b>${r.est}%</b><p class="small">${r.known < 11 ? `From ${r.known} of 11 sections. It becomes reliable once all are tested.` : r.est >= 75 ? "Above the 75% target. Keep it there with full mocks." : r.est >= PASS ? "Around the pass mark. Push your weakest sections." : "Below the 65% pass mark for now."}</p></div><div><p class="small"><b>Work on these first</b></p>${r.weak.slice(0, 3).map(s => { const [a, n] = acc(s); return `<p>${esc(SEC[s - 1][0])} <span class="mute small nowrap">${a} of ${n} right, ${SEC[s - 1][1]}% of the exam</span></p>`; }).join("") || "<p>No weak section so far.</p>"}<button type="button" class="btn main" data-start="smart" style="margin-top:10px">Practise weak areas</button></div>${f.length > 1 ? `<div class="hist"><p class="small"><b>Full mock exams</b>, line at ${PASS}%</p><div>${f.map(x => `<i style="height:${Math.max(2, pct(x))}%"><span>${pct(x)}</span></i>`).join("")}</div></div>` : ""}</div>`;
}
const avail = () => { const c = cfg(), n = poolOf(c).length, k = Math.min(c.n, n + (genOk(c) ? Math.round(c.n * .25) : 0)); return [k, `${k ? pl(k, "question") : "No questions fit this choice"}${k && c.pace ? ` in ${pl(Math.ceil(k * c.pace / 60), "minute")}` : ""}${k && k < c.n ? `, all there are` : ""}`]; };
function builder() {
  const c = cfg(), sel = (k, l) => `<select data-c="${k}">${l.map(([v, t]) => `<option value="${v}" ${String(c[k]) === String(v) ? "selected" : ""}>${t}</option>`).join("")}</select>`, [k, t] = avail();
  return `<section class="build" id="build"><h2>Build your own test</h2><fieldset><legend class="small">Sections</legend><div class="secs">${SEC.map(([n, w], i) => `<label class="chk"><input type="checkbox" data-cs="${i + 1}" ${c.s.includes(i + 1) ? "checked" : ""}><span>${esc(n)} <span class="mute small">${w}%</span></span></label>`).join("")}</div><button type="button" class="pill" data-csall>${c.s.length === SEC.length ? "Clear all" : "Choose all"}</button></fieldset>
  <div class="bopts"><label><span>Questions</span>${sel("n", [5, 10, 15, 20, 30, 40, 60].map(n => [n, n]))}</label><label><span>From</span>${sel("src", Object.entries(SRC).map(([v, x]) => [v, x[0]]))}</label><label><span>Time</span>${sel("pace", [[0, "No limit"], [120, "Exam pace, 2 minutes each"], [90, "Faster, 90 seconds each"], [60, "Very fast, 1 minute each"]])}</label><label><span>Answers</span>${c.pace ? `<select disabled><option>At the end</option></select>` : sel("fb", [[1, "After each question"], [0, "At the end"]])}</label></div>
  <label class="chk"><input type="checkbox" data-c="g" ${c.g ? "checked" : ""} ${c.src === "all" ? "" : "disabled"}><span>Add some "Which query is right?" questions</span></label><div class="row" style="margin-top:12px"><button type="button" class="btn main" data-start="custom" ${k ? "" : "disabled"}>Start my test</button><span class="mute small" role="status">${t}</span></div></section>`;
}
function home() {
  const card = (id, big, sub) => { const s = spec(id), r = S.runs[id] || [], n = count(id), b = r.length ? Math.max(...r.map(pct)) : null; return `<div class="test${big ? " big" : ""}"><h3>${esc(s.t)}</h3><p class="mute small">${sub || `${s.topic && Q[id].length > n ? `${n} of ${Q[id].length} questions, new ones first` : `${n} questions`}${s.min ? `, ${s.min} minutes` : ""}`}</p>${r.length ? `<p class="small">Best ${big ? `<b>${b}%</b>` : sc(b)}, last ${pct(r[r.length - 1])}%</p>` : ""}<button type="button" class="btn" data-start="${id}" ${n ? "" : "disabled"}>${r.length ? "Take again" : "Start"}</button></div>`; }, at = Object.keys(S.att).sort().reverse();
  $("v-tests").innerHTML = `<div class="head"><div><h1>Mock tests</h1><p class="mute">The pass mark is ${PASS}%. Aim for 75% or more before you book.</p></div><button type="button" class="btn" data-bank>Browse all ${ALL.length} questions</button></div>
  ${readyBox()}<h2>Exam practice</h2><div class="cards">${card("full", 1, "60 questions in 120 minutes, in the same mix of sections as the exam")}${card("rev1")}${card("rev2")}${card("query", 0, "10 tasks with 4 queries each. Only one is right, and the wrong ones change every time")}${card("miss", 0, count("miss") ? `${count("miss")} that you got wrong or guessed. A sure, right answer clears it` : "Questions you get wrong or guess collect here")}${count("star") ? card("star", 0, `${count("star")} that you marked with a star`) : ""}</div>
  ${builder()}<h2>After each topic</h2><div class="cards">${Object.keys(Q).map(d => card(d)).join("")}</div>
  ${at.length ? `<h2>Look back at earlier tests</h2><ul class="againl" style="margin-bottom:28px">${at.map(k => { const a = S.att[k]; return `<li><button type="button" data-att="${k}"><b>${esc(a.t || spec(SPECS[a.id] || Q[a.id] ? a.id : "custom").t)}</b><span class="small mute">${new Date(+k.slice(1)).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, ${+a.right} of ${+a.n} right (${pct(a)}%)</span></button></li>`; }).join("")}</ul>` : ""}
  <p class="mute small">All questions were written for this app. They follow the syllabus but are not real exam questions. Keys 1 to 6 choose an answer, Enter goes on, U means not sure and M marks a question for review.</p>`;
}

/* ---------- during a test ---------- */
const clock = () => { clearInterval(tick); if (!R.end) return; const t = () => { const s = Math.max(0, Math.round((R.end - Date.now()) / 1e3)), el = $("timer"); if (!s) return finish(); if (el) { el.textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; el.classList.toggle("low", s < 600); } }; tick = setInterval(t, 1000); t(); };
const top = () => `<div class="qtop"><span>${esc(title(R))}</span>${R.end ? `<span class="timer" id="timer" role="timer"></span>` : ""}<div class="row"><button type="button" class="btn" data-wb aria-expanded="${!!R.wb}">Whiteboard</button><button type="button" class="btn" data-quit>${R.fb ? "End test" : "Leave"}</button></div></div>${R.wb ? `<textarea class="wb" id="wb" rows="5" spellcheck="false" aria-label="Whiteboard" placeholder="Notes for this test, as on the digital whiteboard in the exam">${esc(R.note || "")}</textarea>` : ""}`;
const nums = l => `<div class="grid">${l.map(i => { const y = R.q[i]; return `<button type="button" data-go="${i}" class="${y.f ? "flag" : y.a.length ? "ans" : ""}${i === R.i && !R.rv ? " cur" : ""}" aria-label="Question ${i + 1}${y.a.length ? ", answered" : ", not answered"}${y.f ? ", marked" : ""}${y.u ? ", not sure" : ""}">${i + 1}${y.u ? "?" : ""}</button>`; }).join("")}</div>`;
let shown = {};
function quiz() {
  const x = R.q[R.i], q = QQ(x), fb = R.fb, last = R.i === R.q.length - 1, enough = x.a.length === q.a.length;
  if (R.rv) return overview();
  $("v-tests").innerHTML = `<div class="quiz">${top()}<div class="bar"><i style="width:${(R.i + (x.done ? 1 : 0)) / R.q.length * 100}%"></i></div><p class="mute small" style="margin-top:10px">Question ${R.i + 1} of ${R.q.length}</p>${stem(q)}<div class="opts">${opts(x, fb && x.done)}</div>${!fb && x.a.length && !enough ? `<p class="small mute" style="margin-top:10px">Choose ${q.a.length - x.a.length} more.</p>` : ""}${fb && x.done ? why(x) : ""}
  <div class="row" style="margin-top:18px">${fb ? x.done ? `<button type="button" class="btn main" data-next>${last ? "See result" : "Next question"}</button>${star(x)}` : `<button type="button" class="btn main" data-check ${enough ? "" : "disabled"}>Check answer</button><button type="button" class="btn" data-u aria-pressed="${!!x.u}">${x.u ? "Not sure ✓" : "I'm not sure"}</button>` : `<button type="button" class="btn" data-go="${R.i - 1}" ${R.i ? "" : "disabled"}>Back</button><button type="button" class="btn main" ${last ? "data-rv" : `data-go="${R.i + 1}"`}>${last ? "Review answers" : "Next"}</button><button type="button" class="btn" data-u aria-pressed="${!!x.u}">${x.u ? "Not sure ✓" : "I'm not sure"}</button><button type="button" class="btn" data-flag aria-pressed="${!!x.f}">${x.f ? "Remove mark" : "Mark for review"}</button>${last ? "" : `<button type="button" class="btn hi" data-rv style="margin-left:auto">Finish</button>`}`}</div>
  ${fb ? "" : nums(R.q.map((_, i) => i))}</div>`; clock(); if (fb && x.done && S.auto3 !== "off" && sql3(q)) { const b = document.createElement("div"); b.className = "after3"; $("v-tests").firstElementChild.append(b); $("v-tests").querySelector("[data-v3]")?.parentElement.remove(); show3(b, q, x); } if (shown.r === R && shown.i !== R.i) OL.turn($("v-tests").firstElementChild, R.i > shown.i ? 1 : -1, 420); shown = { r: R, i: R.i };
}
/* the last look before you submit */
function overview() {
  const at = f => R.q.map((x, i) => f(x) ? i : -1).filter(i => i >= 0), un = at(x => x.a.length < QQ(x).a.length), mk = at(x => x.f), us = at(x => x.u && !x.f), box = (t, p, l) => l.length ? `<h3>${t} <span class="mute small">${l.length}</span></h3><p class="mute small">${p}</p>${nums(l)}` : "";
  $("v-tests").innerHTML = `<div class="quiz">${top()}<h1 style="margin-top:20px">Before you finish</h1><p class="mute">${R.q.length - un.length} of ${R.q.length} questions have a full answer.</p>${box("Without a full answer", "A blank can't score, so always choose something.", un)}${box("Marked for review", "Press a number to go back to the question.", mk)}${box("Not sure", "Change an answer only if you have a good reason.", us)}<div class="row" style="margin-top:24px"><button type="button" class="btn" data-go="${R.i}">Back to the questions</button><button type="button" class="btn main" data-end>${un.length ? `Submit with ${un.length} unfinished` : "Submit"}</button></div></div>`; clock();
}

/* ---------- result ---------- */
let cheered = null;
function result(r = R, old) {
  const p = pct(r), l = scored(r), by = {}; l.forEach(x => { const s = QQ(x).d; by[s] = by[s] || [0, 0]; by[s][1]++; if (right(x)) by[s][0]++; }); const ans = l.filter(x => x.a.length), av = ans.length ? Math.round(ans.reduce((s, x) => s + (x.ms || 0), 0) / ans.length / 1e3) : 0, k = x => QQ(x).a;
  const G = { wrong: ["Wrong", l.filter(x => !right(x))], guess: ["Guessed right", l.filter(x => right(x) && x.u)], mark: ["Marked", l.filter(x => x.f)], slow: ["Over 2 minutes", l.filter(x => x.ms > PACE * 1e3)], all: ["All", l] }, show = G[rf]?.[1].length ? rf : G.wrong[1].length ? "wrong" : "all";
  const lost = l.filter(x => x.h?.length && fits(x.h, k(x)) && !right(x)).length, won = l.filter(x => x.h?.length && !fits(x.h, k(x)) && right(x)).length, un = l.length - ans.length, rep = [...new Set([...G.wrong[1], ...G.guess[1]].filter(x => !x.g).map(x => x.id))], note = [];
  if (ans.length) note.push(`<p><b>${av} seconds</b> for each answered question. The exam allows about ${PACE}.</p>`); if (un) note.push(`<p>You left <b>${un}</b> unanswered. Always guess, because a blank can't score.</p>`);
  if (lost || won) note.push(`<p>Changing your first answer won you <b>${won}</b> and lost you <b>${lost}</b>.${lost > won ? " Trust your first choice more." : ""}</p>`); if (G.guess[1].length) note.push(`<p><b>${G.guess[1].length}</b> right ${G.guess[1].length === 1 ? "answer was a guess" : "answers were guesses"}. Without ${G.guess[1].length === 1 ? "it" : "them"}, your score is ${Math.round((r.right - G.guess[1].length) / r.n * 100)}%.</p>`);
  $("v-tests").innerHTML = `<div class="quiz"><h1>${esc(title(r))}</h1><div class="result"><b>${p}%</b><div><strong>${p >= 75 ? "Ready at this level" : p >= PASS ? "A pass, with little to spare" : "Below the pass mark"}</strong><br>${r.right} of ${r.n} correct</div></div>
  <div class="row"><button type="button" class="btn ${old ? "" : "main"}" data-home>All tests</button>${rep.length ? `<button type="button" class="btn ${old ? "main" : ""}" data-rep="${rep.join(" ")}">Practise the ${rep.length} you missed or guessed</button>` : ""}${old || r.id === "custom" && r.t ? "" : `<button type="button" class="btn" data-start="${r.id}">${r.id === "miss" ? "Next round" : "Take again"}</button>`}</div>
  ${note.length ? `<div class="tfacts">${note.join("")}</div>` : ""}
  ${Object.keys(by).length > 1 ? `<h2 style="margin:28px 0 4px">By section</h2><div class="mast"><div class="mr mh"><span></span><div><em style="left:${PASS}%">Pass mark ${PASS}%</em></div><span></span></div>${Object.entries(by).map(([s, [a, n]]) => `<div class="mr"><span>${esc(SEC[s - 1][0])}</span><div><b></b>${a ? `<i style="width:${a / n * 100}%"></i>` : ""}<u style="left:${PASS}%"></u></div><strong>${a} of ${n}</strong></div>`).join("")}</div>` : ""}
  <h2 style="margin:28px 0 12px">Look at the questions</h2><div class="seg wrap">${Object.entries(G).filter(([, x]) => x[1].length).map(([id, [t, x]]) => `<button type="button" data-rf="${id}" aria-pressed="${id === show}">${t} (${x.length})</button>`).join("")}</div>${G[show][1].map(full).join("")}${old && r.n > l.length ? `<p class="mute small">${pl(r.n - l.length, "question")} made from SQL tasks ${r.n - l.length === 1 ? "isn't" : "aren't"} kept.</p>` : ""}</div>`; if (!old && cheered !== r) { cheered = r; if (p >= PASS && r.n > 4) OL.cheer($("v-tests").querySelector(".result"), 80); }
}
let back = null;
function lookback(k) { const a = S.att[k]; back = { id: SPECS[a.id] || Q[a.id] ? a.id : "custom", t: a.t, right: +a.right, n: +a.n, min: +a.min, fb: 0, q: a.q.filter(x => BY[x[0]]).map(([id, s, t, u, f, h]) => ({ id, o: BY[id].c.map((_, i) => i), a: [...String(s)].map(Number), ms: t * 1e3, u: +u, f: +f, h: [...String(h || "")].map(Number), done: 1 })) }; rf = "wrong"; result(back, 1); scrollTo(0, 0); }

/* ---------- question bank ---------- */
const BF = { all: ["All", () => 1], new: ["New", q => !S.seen[q.id]], miss: ["Wrong or guessed", q => S.miss[q.id]], ok: ["Answered right", q => S.seen[q.id] && !S.miss[q.id]], star: ["Bookmarked", q => S.star[q.id]], multi: ["More than one answer", q => q.a.length > 1] };
function blist() {
  const w = bank.q.toUpperCase().split(/\s+/).filter(Boolean), l = ALL.filter(q => (!bank.s || q.d === bank.s) && BF[bank.f][1](q) && w.every(y => `${q.q} ${q.s || ""} ${q.c.join(" ")} ${q.e}`.toUpperCase().includes(y)));
  $("bl").innerHTML = `<p class="mute small" role="status">${pl(l.length, "question")}</p>${l.slice(0, bank.n).map(q => `<details class="tq" data-bq="${q.id}"><summary>${esc(q.q)} ${S.miss[q.id] ? `<span class="qtag bad">${S.miss[q.id] === 2 ? "Guessed" : "Wrong"}</span>` : S.seen[q.id] ? `<span class="qtag">Seen</span>` : ""}${S.star[q.id] ? ` <span class="qtag">★</span>` : ""}</summary><div></div></details>`).join("")}${l.length > bank.n ? `<button type="button" class="btn" data-bmore style="margin-top:14px">Show more</button>` : ""}`;
}
function bankview() {
  $("v-tests").innerHTML = `<div class="quiz wide"><div class="head"><div><h1>All questions</h1><p class="mute">Open a question to see its answer. Reading them doesn't change your scores.</p></div><button type="button" class="btn" data-home>Back to the tests</button></div><div class="bopts"><label><span>Search</span><input type="search" id="bq" value="${esc(bank.q)}" placeholder="Such as NVL or outer join"></label><label><span>Section</span><select id="bs"><option value="0">All sections</option>${SEC.map(([n], i) => `<option value="${i + 1}" ${bank.s === i + 1 ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label><label><span>Show</span><select id="bf">${Object.entries(BF).map(([k, [t]]) => `<option value="${k}" ${bank.f === k ? "selected" : ""}>${t}</option>`).join("")}</select></label></div><div id="bl" style="margin-top:16px"></div></div>`; blist();
}
function draw() { clearInterval(tick); if (bank) bankview(); else if (!R) home(); else if (R.over) result(); else quiz(); }

const V = $("v-tests");
V.addEventListener("click", e => {
  const b = e.target.closest("button,a"); if (!b) return; const d = b.dataset;
  if (d.start) return start(d.start); if (d.rep) return start("custom", { ids: d.rep.split(" "), t: "Questions to repeat", pace: 0, fb: 1 }); if ("home" in d) { if (!back && !bank) R = null; back = bank = null; keep(); draw(); return scrollTo(0, 0); } if (d.att) return lookback(d.att);
  if ("bank" in d) { bank = { q: "", s: 0, f: "all", n: 25 }; draw(); return scrollTo(0, 0); } if ("bmore" in d) { bank.n += 25; return blist(); } if (d.rf) { rf = d.rf; result(back || R, !!back); return V.querySelector(`[data-rf="${rf}"]`)?.focus(); }
  if ("csall" in d) { const c = cfg(); S.cfg = { ...S.cfg, s: c.s.length === SEC.length ? [1] : ALLS }; save("bank"); return rebuild("[data-csall]"); }
  if (d.star) { S.star[d.star] ? delete S.star[d.star] : S.star[d.star] = 1; save("bank"); b.setAttribute("aria-pressed", !!S.star[d.star]); b.textContent = S.star[d.star] ? "★ Bookmarked" : "☆ Bookmark"; return; }
  if (d.v3) { V.querySelectorAll(".after3").forEach(e => e.remove()); const r = b.closest(".review,.quiz,details"), e = document.createElement("div"); e.className = "after3"; b.closest(".why").after(e); const l = [...(R?.q || []), ...(back?.q || []), ...(OL.tests.last || [])], x = l.find(y => y.id === d.v3); show3(e, x ? QQ(x) : BY[d.v3], x); return; } if (d.try) return OL.openLab(BY[d.try].t[0]); if (d.task) { const j = d.task.lastIndexOf("-"), t = d.task.slice(0, j), i = +d.task.slice(j + 1); return OL.openLab("", OL.PROJ[t] ? { m: "shop", p: t, i } : { m: "task", d: t, i }); }
  if (!R || R.over) return; if ("wb" in d) { R.wb = !R.wb; keep(); draw(); return $("wb")?.focus(); }
  if (d.go !== undefined || "next" in d || "rv" in d) lap(); const x = R.q[R.i], q = QQ(x);
  if (d.o !== undefined) { const i = +d.o; if (q.a.length > 1) x.a = x.a.includes(i) ? x.a.filter(y => y !== i) : [...x.a, i].slice(-q.a.length); else x.a = [i]; x.x = (x.x || []).filter(y => y !== i); if (!x.h && x.a.length === q.a.length) x.h = [...x.a]; }
  else if (d.x !== undefined) { const i = +d.x; x.x = x.x?.includes(i) ? x.x.filter(y => y !== i) : [...(x.x || []), i]; x.a = x.a.filter(y => y !== i); }
  else if ("check" in d) { lap(); x.done = 1; } else if ("next" in d) { if (R.i === R.q.length - 1) return finish(); R.i++; } else if (d.go !== undefined) { R.i = Math.max(0, Math.min(R.q.length - 1, +d.go)); R.rv = 0; } else if ("u" in d) x.u = x.u ? 0 : 1; else if ("flag" in d) x.f = x.f ? 0 : 1; else if ("rv" in d) R.rv = 1;
  else if ("end" in d) return finish(); else if ("quit" in d) { if (R.fb) return finish(); if (d.sure) { R = null; keep(); return draw(); } b.dataset.sure = 1; b.textContent = "Leave without a score?"; return; }
  keep(); draw(); const f = V.querySelector(d.o !== undefined ? `[data-o="${d.o}"]` : d.x !== undefined ? `[data-x="${d.x}"]` : "u" in d ? "[data-u]" : "flag" in d ? "[data-flag]" : "[data-next]"); if (f) f.focus({ preventScroll: true }); if (d.go !== undefined || "next" in d || "rv" in d) scrollTo(0, 0);
});
const rebuild = s => { $("build").outerHTML = builder(); V.querySelector(s)?.focus(); };
V.addEventListener("change", e => {
  const t = e.target; if (t.dataset.cs) { const n = +t.dataset.cs, c = cfg(), s = c.s.includes(n) ? c.s.filter(x => x !== n) : [...c.s, n].sort((a, b) => a - b); S.cfg = { ...S.cfg, s: s.length ? s : [n] }; save("bank"); rebuild(`[data-cs="${n}"]`); }
  else if (t.dataset.c) { const k = t.dataset.c; S.cfg = { ...S.cfg, [k]: k === "g" ? +t.checked : k === "src" ? t.value : +t.value }; save("bank"); rebuild(`[data-c="${k}"]`); } else if (t.id === "bs") { bank.s = +t.value; bank.n = 25; blist(); } else if (t.id === "bf") { bank.f = t.value; bank.n = 25; blist(); }
});
V.addEventListener("input", e => { if (e.target.id === "wb") { R.note = e.target.value.slice(0, 5000); keep(); } else if (e.target.id === "bq") { bank.q = e.target.value; bank.n = 25; blist(); } });
V.addEventListener("toggle", e => { const t = e.target; if (!t.dataset?.bq || !t.open || t.lastElementChild.innerHTML) return; const q = BY[t.dataset.bq], x = { id: q.id, o: q.c.map((_, i) => i), a: q.a }; t.lastElementChild.innerHTML = `${q.s ? `<pre class="sql">${color(q.s)}</pre>` : ""}<div class="opts" style="margin-top:10px">${opts({ ...x, a: [] }, 1)}</div>${why(x, 1)}<div class="row small" style="margin:10px 0 14px">${star(x)}<span class="mute">${esc(SEC[q.d - 1][0])}</span></div>`; }, true);
addEventListener("keydown", e => {
  if (location.hash !== "#tests" || !R || R.over || bank || back || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const hit = s => { const b = V.querySelector(s); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  if (/^[1-6]$/.test(e.key)) { const b = V.querySelectorAll(".opt")[e.key - 1]; if (b && !b.disabled) b.click(); } else if (e.key === "Enter" && !(document.activeElement.matches?.("button:not(.opt),a"))) hit("[data-check],[data-next],.main[data-go],.main[data-rv]"); else if (/^u$/i.test(e.key)) hit("[data-u]"); else if (/^m$/i.test(e.key)) hit("[data-flag]"); else if (!R.fb && e.key === "ArrowRight") hit(".main[data-go]"); else if (!R.fb && !R.rv && e.key === "ArrowLeft") hit(".row>[data-go]");
});
OL.tests = { ready, acc, draw, start, stop: () => { clearInterval(tick); back = null; }, best: id => S.runs[id]?.length ? Math.max(...S.runs[id].map(pct)) : null, count, running: () => R && !R.over, bank: f => { bank = { q: "", s: 0, f: f || "all", n: 25 }; location.hash === "#tests" ? draw() : location.hash = "#tests"; }, build: () => { bank = back = null; if (R?.over) R = null; location.hash === "#tests" ? draw() : location.hash = "#tests"; setTimeout(() => $("build")?.scrollIntoView(), 80); } };
}
