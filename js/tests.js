/* Mock tests: one per topic with instant feedback, two reviews, a timed 60-question exam, and a mistakes drill */
{
const { S, save, esc, $, color, Q, PLAN, SEC } = OL, RK = "oz171-run", PASS = 65;
const ALL = Object.entries(Q).flatMap(([d, l]) => l.map((q, i) => ({ id: d + "-" + i, day: +d, ...q }))), BY = Object.fromEntries(ALL.map(q => [q.id, q]));
const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.floor(Math.random() * i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/* questions you have met go to the back of the queue */
const pick = (l, n) => shuffle(l).sort((a, b) => (S.seen[a.id] || 0) - (S.seen[b.id] || 0)).slice(0, n);
const bySec = (secs, per) => secs.flatMap(s => pick(ALL.filter(q => q.d === s), Math.round(SEC[s - 1][1] * per)));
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
const SPECS = {
  full: { t: "Full mock exam", n: 60, min: 120, day: [18, 19], get: () => bySec([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], .6) },
  rev1: { t: "Review test 1: sections 1 to 3", n: 27, min: 54, day: [8], get: () => bySec([1, 2, 3], .6) },
  rev2: { t: "Review test 2: sections 1 to 6", n: 39, min: 78, day: [12], get: () => bySec([1, 2, 3, 4, 5, 6], .6) },
  smart: { t: "Weak areas", get: smart },
  miss: { t: "My mistakes", get: () => pick(ALL.filter(q => S.miss[q.id]), 20) },
};
const spec = id => SPECS[id] || { t: `Day ${id}: ${PLAN[id - 1].t.replace(/ \+ practice.*/, "")}`, day: [+id], topic: 1, get: () => pick(ALL.filter(q => q.day === +id), 10) };
const count = id => id === "miss" ? Object.keys(S.miss).filter(k => BY[k]).length : id === "smart" ? 15 : SPECS[id] ? SPECS[id].n : Math.min(10, Q[id].length);
let R = null, tick = null;
try { const r = JSON.parse(localStorage.getItem(RK)); if (r && r.q && r.q.every(x => BY[x.id])) R = r; } catch (e) { }
const keep = () => { try { R ? localStorage.setItem(RK, JSON.stringify(R)) : localStorage.removeItem(RK); } catch (e) { } };
const right = x => { const a = BY[x.id].a; return x.a.length === a.length && a.every(i => x.a.includes(i)); };
const pct = r => Math.round(r.right / r.n * 100), sc = p => `<span class="score ${p >= PASS ? "pass" : "fail"}">${p}%</span>`;

function start(id) {
  const s = spec(id), l = s.get(); if (!l.length) return; l.forEach(q => { S.seen[q.id] = (S.seen[q.id] || 0) + 1; });
  R = { id, i: 0, q: shuffle(l).map(q => ({ id: q.id, o: shuffle(q.c.map((_, i) => i)), a: [], f: 0, done: 0 })), end: s.min ? Date.now() + s.min * 6e4 : 0, min: s.min, over: 0, t0: Date.now() }; save("stats"); keep(); location.hash === "#tests" ? draw() : location.hash = "#tests"; scrollTo(0, 0);
}
const lap = () => { const x = R.q[R.i], n = Date.now(); x.ms = (x.ms || 0) + Math.min(n - (R.t0 || n), 6e5); R.t0 = n; };
function finish() {
  if (!R.over) lap();
  const l = R.end || R.over ? R.q : R.q.filter(x => x.done), ok = l.filter(right).length; clearInterval(tick); R.over = 1; R.right = ok; R.n = l.length; if (!R.n) { R = null; keep(); return draw(); }
  l.forEach(x => { const s = BY[x.id].d, c = S.sec[s] || [0, 0]; S.sec[s] = [c[0] + (right(x) ? 1 : 0), c[1] + 1]; S.rec[s] = ((S.rec[s] || "") + (right(x) ? "1" : "0")).slice(-20); if (right(x)) delete S.miss[x.id]; else S.miss[x.id] = 1; }); OL.bump(l.length); save("stats");
  S.runs[R.id] = [...(S.runs[R.id] || []), { at: Date.now(), right: ok, n: R.n }].slice(-12); save("t-" + R.id);
  const s = spec(R.id); if (s.day) { const d = s.day.find(x => S.days[x]?.score == null) || s.day[s.day.length - 1]; S.days[d] = { ...S.days[d], score: Math.max(pct(R), Number(S.days[d]?.score) || 0) }; save("d" + d); } keep(); draw(); scrollTo(0, 0);
}
const opts = (x, show) => { const q = BY[x.id]; return x.o.map(i => { const on = x.a.includes(i), ok = q.a.includes(i); return `<button type="button" class="opt${q.a.length > 1 ? " multi" : ""}${on ? " on" : ""}${show ? ok ? " right" : on ? " wrong" : "" : ""}" data-o="${i}" aria-pressed="${on}" ${show ? "disabled" : ""}><span>${esc(q.c[i])}</span>${show && ok ? "<b>Correct</b>" : show && on ? "<b>Your answer</b>" : ""}</button>`; }).join(""); };
const stem = q => `<p class="q">${esc(q.q)}${q.a.length > 1 ? ` <span class="mute">(Choose ${q.a.length}.)</span>` : ""}</p>${q.s ? `<pre class="sql">${color(q.s)}</pre>` : ""}`;
const why = x => { const q = BY[x.id], ok = right(x); return `<div class="why ${ok ? "good" : "miss"}"><strong>${ok ? "Correct" : x.a.length ? "Not quite" : "Not answered"}</strong>${esc(q.e)}${q.t ? ` <a href="#lab" data-try="${q.id}">Try the SQL in the lab</a>` : ""}${OL.sample && !ok ? `<div style="margin-top:10px"><button type="button" class="btn" data-ask="${q.id}">Ask Claude to explain</button></div><div class="aitext" role="status"></div>` : ""}</div>`; };

function readyBox() {
  const r = ready(), f = (S.runs.full || []).slice(-8); if (r.est === null) return "";
  return `<div class="ready"><div><p class="small">Estimated exam score</p><b>${r.est}%</b><p class="small">${r.known < 11 ? `From ${r.known} of 11 sections. It becomes reliable once all are tested.` : r.est >= 75 ? "Above the 75% target. Keep it there with full mocks." : r.est >= PASS ? "Around the pass mark. Push your weakest sections." : "Below the 65% pass mark for now."}</p></div><div><p class="small"><b>Work on these first</b></p>${r.weak.slice(0, 3).map(s => { const [a, n] = acc(s); return `<p>${esc(SEC[s - 1][0])} <span class="mute small nowrap">${a} of ${n} right, ${SEC[s - 1][1]}% of the exam</span></p>`; }).join("") || "<p>No weak section so far.</p>"}<button type="button" class="btn main" data-start="smart" style="margin-top:10px">Practise weak areas</button></div>${f.length > 1 ? `<div class="hist"><p class="small"><b>Full mock exams</b>, line at ${PASS}%</p><div>${f.map(x => `<i style="height:${Math.max(2, pct(x))}%"><span>${pct(x)}</span></i>`).join("")}</div></div>` : ""}</div>`;
}
function home() {
  const card = (id, big, sub) => { const s = spec(id), r = S.runs[id] || [], n = count(id), b = r.length ? Math.max(...r.map(pct)) : null; return `<div class="test${big ? " big" : ""}"><h3>${esc(s.t)}</h3><p class="mute small">${sub || `${s.topic && Q[id].length > n ? `${n} of ${Q[id].length} questions, new ones first` : `${n} questions`}${s.min ? `, ${s.min} minutes` : ""}`}</p>${r.length ? `<p class="small">Best ${big ? `<b>${b}%</b>` : sc(b)}, last ${pct(r[r.length - 1])}%</p>` : ""}<button type="button" class="btn" data-start="${id}" ${n ? "" : "disabled"}>${r.length ? "Take again" : "Start"}</button></div>`; };
  $("v-tests").innerHTML = `<div class="head"><div><h1>Mock tests</h1><p class="mute">The pass mark is ${PASS}%. Aim for 75% or more before you book.</p></div></div>
  ${readyBox()}<h2>Exam practice</h2><div class="cards">${card("full", 1, "60 questions in 120 minutes, in the same mix of sections as the exam")}${card("rev1")}${card("rev2")}${card("miss", 0, count("miss") ? `${count("miss")} to work through. A right answer clears it.` : "Questions you get wrong collect here")}</div>
  <h2>After each topic</h2><div class="cards">${Object.keys(Q).map(d => card(d)).join("")}</div><p class="mute small">All ${ALL.length} questions were written for this app. They follow the syllabus but are not real exam questions. In a test, keys 1 to 4 choose an answer and Enter goes on.</p>`;
}
function quiz() {
  const x = R.q[R.i], q = BY[x.id], timed = !!R.end, last = R.i === R.q.length - 1, left = R.q.filter(y => !y.a.length).length;
  $("v-tests").innerHTML = `<div class="quiz"><div class="qtop"><span>${esc(spec(R.id).t)}</span>${timed ? `<span class="timer" id="timer"></span>` : ""}<button type="button" class="btn" data-quit>${timed ? "Leave" : "End test"}</button></div>
  <div class="bar"><i style="width:${(R.i + (x.done ? 1 : 0)) / R.q.length * 100}%"></i></div><p class="mute small" style="margin-top:10px">Question ${R.i + 1} of ${R.q.length}</p>${stem(q)}<div class="opts">${opts(x, !timed && x.done)}</div>${!timed && x.done ? why(x) : ""}
  <div class="row" style="margin-top:18px">${timed ? `<button type="button" class="btn" data-go="${R.i - 1}" ${R.i ? "" : "disabled"}>Back</button><button type="button" class="btn main" data-go="${R.i + 1}" ${last ? "disabled" : ""}>Next</button><button type="button" class="btn" data-flag>${x.f ? "Remove mark" : "Mark for review"}</button><button type="button" class="btn hi" data-end style="margin-left:auto">${R.ask ? (left ? `Submit with ${left} unanswered?` : "Submit now?") : "Finish exam"}</button>` : x.done ? `<button type="button" class="btn main" data-next>${last ? "See result" : "Next question"}</button>` : `<button type="button" class="btn main" data-check ${x.a.length === q.a.length ? "" : "disabled"}>Check answer</button>`}</div>
  ${timed ? `<div class="grid">${R.q.map((y, i) => `<button type="button" data-go="${i}" class="${y.f ? "flag" : y.a.length ? "ans" : ""}${i === R.i ? " cur" : ""}" aria-label="Question ${i + 1}${y.a.length ? ", answered" : ""}${y.f ? ", marked" : ""}">${i + 1}</button>`).join("")}</div>` : ""}</div>`;
  clearInterval(tick); if (timed) { const t = () => { const s = Math.max(0, Math.round((R.end - Date.now()) / 1e3)), el = $("timer"); if (!s) return finish(); if (el) { el.textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; el.classList.toggle("low", s < 600); } }; tick = setInterval(t, 1000); t(); }
}
const pace = l => { const a = l.filter(x => x.a.length), av = a.length ? Math.round(a.reduce((s, x) => s + (x.ms || 0), 0) / a.length / 1e3) : 0, lim = Math.round(R.min * 60 / R.q.length), un = l.length - a.length; return a.length ? `<p style="margin-bottom:18px">You took <b>${av} seconds</b> for each answered question. The exam allows about ${lim}.${un ? ` You left ${un} unanswered: always guess, because a blank can't score.` : ""}</p>` : ""; };
function result() {
  const p = pct(R), l = R.q.filter(x => R.end || x.done), by = {}; l.forEach(x => { const s = BY[x.id].d; by[s] = by[s] || [0, 0]; by[s][1]++; if (right(x)) by[s][0]++; }); const wrong = l.filter(x => !right(x)), good = l.filter(right);
  $("v-tests").innerHTML = `<div class="quiz"><h1>${esc(spec(R.id).t)}</h1><div class="result"><b>${p}%</b><div><strong>${p >= 75 ? "Ready at this level" : p >= PASS ? "A pass, with little to spare" : "Below the pass mark"}</strong><br>${R.right} of ${R.n} correct</div></div>
  ${R.min ? pace(l) : ""}
  <div class="row"><button type="button" class="btn main" data-start="${R.id}">${R.id === "miss" ? "Next round" : "Take again"}</button><button type="button" class="btn" data-home>All tests</button></div>
  ${Object.keys(by).length > 1 ? `<h2 style="margin:28px 0 8px">By section</h2><div class="scroll"><table><tbody>${Object.entries(by).map(([s, [a, n]]) => `<tr><td style="font-family:inherit;font-size:15px;white-space:normal">${esc(SEC[s - 1][0])}</td><td class="n">${a} of ${n}</td></tr>`).join("")}</tbody></table></div>` : ""}
  ${wrong.length ? `<h2 style="margin:28px 0 12px">To review</h2>${wrong.map(x => `<div class="review">${stem(BY[x.id])}<div class="opts">${opts(x, 1)}</div>${why(x)}</div>`).join("")}` : ""}
  ${good.length ? `<details style="margin-top:18px"><summary class="btn">Show the ${good.length} you got right</summary>${good.map(x => `<div class="review">${stem(BY[x.id])}<div class="opts">${opts(x, 1)}</div>${why(x)}</div>`).join("")}</details>` : ""}</div>`;
}
function draw() { clearInterval(tick); if (!R) home(); else if (R.over) result(); else quiz(); }
$("v-tests").addEventListener("click", e => {
  const b = e.target.closest("button,a"); if (!b) return; const d = b.dataset;
  if (d.start) return start(d.start); if ("home" in d) { R = null; keep(); return draw(); } if (d.try) return OL.openLab(BY[d.try].t[0]); if (d.ask) return ask(b, BY[d.ask]); if (!R || R.over) return;
  if (d.go !== undefined || "next" in d) lap();
  const x = R.q[R.i], q = BY[x.id];
  if (d.o !== undefined) { const i = +d.o; if (q.a.length > 1) { x.a = x.a.includes(i) ? x.a.filter(y => y !== i) : [...x.a, i].slice(-q.a.length); } else x.a = [i]; }
  else if ("check" in d) x.done = 1; else if ("next" in d) { if (R.i === R.q.length - 1) return finish(); R.i++; } else if (d.go !== undefined) R.i = Math.max(0, Math.min(R.q.length - 1, +d.go)); else if ("flag" in d) x.f = x.f ? 0 : 1;
  else if ("end" in d) { if (R.ask) return finish(); R.ask = 1; } else if ("quit" in d) { if (!R.end) return finish(); if (b.dataset.sure) { R = null; keep(); return draw(); } b.dataset.sure = 1; b.textContent = "Leave without a score?"; return; }
  if (!("end" in d)) R.ask = 0; keep(); draw(); const f = d.o !== undefined ? $("v-tests").querySelector(`[data-o="${d.o}"]`) : $("v-tests").querySelector("[data-next]"); if (f) f.focus({ preventScroll: true });
});
async function ask(b, q) {
  const box = b.parentNode.nextElementSibling, x = R.q.find(y => y.id === q.id); b.disabled = true; box.textContent = "Thinking…";
  try { const r = await OL.sample(`Explain an Oracle SQL practice question to a learner whose first language isn't English. Plain text without Markdown, simple words, at most 130 words. Say why the right answer is right, why the learner's answer is wrong, and give one tiny example or memory tip.\n\nQuestion: ${q.q}\n${q.s ? "SQL: " + q.s + "\n" : ""}Choices: ${q.c.join(" | ")}\nRight: ${q.a.map(i => q.c[i]).join(" | ")}\nLearner chose: ${x.a.map(i => q.c[i]).join(" | ") || "nothing"}\nShort explanation: ${q.e}`, { onText: ({ text }) => { box.textContent = text; } }); box.textContent = r.text; b.hidden = true; }
  catch (e) { box.textContent = e?.code === "rate_limited" ? "Claude is busy right now. Try again in a few minutes." : "Claude couldn't answer this time."; b.disabled = false; }
}
addEventListener("keydown", e => {
  if (location.hash !== "#tests" || !R || R.over || e.ctrlKey || e.metaKey || e.altKey) return; const v = $("v-tests"), hit = s => { const b = v.querySelector(s); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  if (/^[1-4]$/.test(e.key)) { const b = v.querySelectorAll(".opt")[e.key - 1]; if (b && !b.disabled) b.click(); } else if (e.key === "Enter" && !(document.activeElement.matches?.("button:not(.opt),a"))) hit("[data-check],[data-next],.main[data-go]"); else if (R.end && e.key === "ArrowRight") hit(".main[data-go]"); else if (R.end && e.key === "ArrowLeft") hit(".row>[data-go]");
});
OL.tests = { ready, acc, draw, start, stop: () => clearInterval(tick), best: id => S.runs[id]?.length ? Math.max(...S.runs[id].map(pct)) : null, count, running: () => R && !R.over };
}
