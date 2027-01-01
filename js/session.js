/* Guided session for a study day: steps that add up to 4 hours, and a study timer that stays on screen */
{
const { S, save, esc, $, C, Q, PLAN, LESSONS, tests, iso } = OL, FK = "oz171-focus", TMIN = { rev1: 55, rev2: 80, full: 120, miss: 30 };
const testsOf = i => i === 7 ? ["rev1"] : i === 11 ? ["12", "rev2"] : i === 17 || i === 18 ? ["full"] : i === 19 ? ["miss"] : Q[i + 1] ? [String(i + 1)] : [];
const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, hm = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
const dayNow = () => { const [y, m, d] = S.start.split("-").map(Number); return Math.round((new Date().setHours(0, 0, 0, 0) - new Date(y, m - 1, d)) / 864e5); }, today = () => Math.max(0, Math.min(19, dayNow()));
const goto = h => { if (location.hash !== h) location.hash = h; };

function steps(i) {
  const d = i + 1, p = PLAN[i], ts = testsOf(i), c = C[d], le = LESSONS[d], big = ts.some(t => TMIN[t] && t !== "miss"), l = [], add = (k, t, s, min, auto, go) => l.push({ k, t, s, min, auto, go });
  const due = OL.practice.due(); add("cards", "Warm up with flashcards", due ? `${pl(due, "card")} to review` : "No cards are due now", 15, i === today() && !due && Object.keys(S.cards).length > 0, due ? () => OL.practice.go("cards") : null);
  if (p.v.length) add("video", p.v.length > 1 ? "Watch the video lessons" : "Watch the video lesson", "The links are on this page. Write down what is new to you", 0, false, null);
  if (i >= 18) add("weak", "Practise your weak areas", "15 questions from your weakest sections. Take it twice if you can", i === 19 ? 60 : 0, false, () => tests.start("smart"));
  if (i === 19) add("read", "Read your notes and the quick reference", "Every note from the 20 days, then the common errors", 0, false, () => goto("#reference"));
  if (le) add("lesson", "Do the SQL lesson", `${le.filter((_, j) => S.task[`l-${d}-${j}`]).length} of ${pl(le.length, "step")} done`, 30, le.every((_, j) => S.task[`l-${d}-${j}`]), () => { const j = le.findIndex((_, j) => !S.task[`l-${d}-${j}`]); OL.openLab(null, { m: "learn", d: String(d), i: Math.max(0, j) }); });
  if (c) { const n = c.filter((_, j) => S.task[`${d}-${j}`]).length, goal = Math.min(5, c.length); add("sql", `Solve ${pl(goal, "SQL task")} or more`, `${n} of ${c.length} solved`, 0, n >= goal, () => { const j = c.findIndex((_, j) => !S.task[`${d}-${j}`]); OL.openLab(null, { m: "task", d: String(d), i: Math.max(0, j) }); }); }
  ts.forEach(t => { const n = (S.runs[t] || []).length, b = tests.best(t); add("t-" + t, { rev1: "Take review test 1", rev2: "Take review test 2", full: "Take the full mock exam", miss: "Work on your mistakes" }[t] || "Take the topic test", `${t === "miss" && !tests.count(t) ? "No mistakes to repeat" : pl(tests.count(t), "question")}${b === null ? "" : `, best score ${b}%`}`, TMIN[t] || 25, t === "miss" ? false : n >= (i === 18 ? 2 : 1), tests.count(t) ? () => tests.start(t) : null); });
  if (big) add("mist", "Go through your mistakes", tests.count("miss") ? `${pl(tests.count("miss"), "question")} to repeat` : "Read why each wrong answer was wrong", 0, false, tests.count("miss") ? () => tests.start("miss") : null);
  add("notes", "Write your notes", "The traps you fell for, in your own words", 15, !!(S.days[d]?.note || "").trim(), () => { goto("#plan"); setTimeout(() => $("note")?.focus(), 80); });
  const flex = l.filter(x => !x.min); let left = 240 - l.reduce((a, x) => a + x.min, 0); flex.forEach((x, j) => { x.min = j === flex.length - 1 ? left : Math.round(left / (flex.length - j) / 5) * 5; left -= x.min; }); if (!flex.length && left) l[l.length - 2].min += left;
  l.forEach(x => { x.done = S.step[`${d}-${x.k}`] === undefined ? !!x.auto : !!S.step[`${d}-${x.k}`]; }); return l;
}
const html = i => {
  const l = steps(i), n = l.filter(x => x.done).length, nx = l.find(x => !x.done);
  return `<div class="sh"><h3>${i === today() && dayNow() >= 0 ? "Today's session" : "Session"}</h3><span class="mute small">${n} of ${l.length} steps done</span></div><ol class="steps">${l.map(x => `<li class="${x.done ? "done" : x === nx ? "nx" : ""}"><input type="checkbox" data-sk="${x.k}" aria-label="${esc(x.t)}: done" ${x.done ? "checked" : ""}><div><b>${esc(x.t)}</b><span class="small mute">${esc(x.s)}</span></div><span class="mn">${hm(x.min)}</span><button type="button" class="btn${x === nx ? " hi" : ""}" data-step="${x.k}" aria-label="${x.done ? "Repeat" : "Start"}: ${esc(x.t)}">${x.done ? "Repeat" : "Start"}</button></li>`).join("")}</ol>`;
};
const mark = (d, k, v) => { S.step[`${d}-${k}`] = v ? 1 : 0; save("time", 800); };

/* ---------- timer ---------- */
let F = null, tick = null; try { F = JSON.parse(localStorage.getItem(FK)); if (!F || !PLAN[F.d - 1] || !(F.plan > 0)) F = null; } catch (e) { }
const keep = () => { try { F ? localStorage.setItem(FK, JSON.stringify(F)) : localStorage.removeItem(FK); } catch (e) { } };
const used = () => Math.min(F.plan, F.acc + (F.t0 ? (Date.now() - F.t0) / 1000 : 0));
/* study time is counted per day, never beyond the planned time of a step */
function credit(all) { const u = used(), x = Math.floor(u - F.cred); if (x >= 60 || (all && x > 0)) { const t = iso(new Date()); S.time[t] = (S.time[t] || 0) + x; F.cred += x; save("time", 3000); keep(); } }
function pause() { if (!F?.t0) return; F.acc = used(); F.t0 = null; credit(1); keep(); }
function begin(i, k) { const s = steps(i).find(x => x.k === k); if (!s) return; pause(); F = { d: i + 1, k, t: s.t, plan: s.min * 60, acc: 0, cred: 0, t0: Date.now() }; keep(); bar(); s.go ? s.go() : goto("#plan"); }
function bar() {
  const b = $("focus"); clearInterval(tick); document.body.classList.toggle("timed", !!F); b.hidden = !F; if (!F) return;
  if (F.end) { const nx = steps(F.d - 1).find(x => !x.done), dd = S.days[F.d]?.done; b.innerHTML = `<div class="ft"><b>${nx ? "Step done" : `Day ${F.d}: every step is done`}</b><span class="small">${nx ? `Next: ${esc(nx.t)}, ${hm(nx.min)}` : dd ? "Well done. See you tomorrow." : "Well done."}</span></div>${nx ? `<button type="button" class="btn hi" data-f="next">Start</button>` : dd ? "" : `<button type="button" class="btn hi" data-f="day">Mark the day as done</button>`}<button type="button" class="btn" data-f="close">Close</button>`; return; }
  b.innerHTML = `<div class="ft"><b>${esc(F.t)}</b><span class="small"><span id="fl" role="timer"></span></span></div><button type="button" class="btn" data-f="${F.t0 ? "pause" : "go"}">${F.t0 ? "Pause" : "Continue"}</button><button type="button" class="btn hi" data-f="done">Done</button><button type="button" class="btn ic" data-f="close" aria-label="Stop the timer">✕</button><i id="fb"></i>`; paint(); if (F.t0) tick = setInterval(paint, 1000);
}
function paint() {
  if (!F || F.end || !$("fl")) return clearInterval(tick); const u = used(), r = Math.round(F.plan - u); credit(); $("fb").style.width = u / F.plan * 100 + "%";
  $("fl").textContent = r > 0 ? `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")} left${F.t0 ? "" : ", paused"}` : "The time is up. Press Done, or go on without the timer."; if (r <= 0 && F.t0) { pause(); bar(); }
}
const redraw = () => { if ((location.hash || "#plan") === "#plan") OL.redrawPlan?.(); };
$("focus").addEventListener("click", e => {
  const f = e.target.closest("[data-f]")?.dataset.f; if (!f || !F) return;
  if (f === "pause") pause(); else if (f === "go") { F.t0 = Date.now(); if (used() >= F.plan) { F.acc = F.cred = 0; } keep(); } else if (f === "done") { pause(); mark(F.d, F.k, 1); OL.bump(1); F.end = 1; keep(); redraw(); } else if (f === "close") { pause(); F = null; keep(); } else if (f === "next") { const d = F.d, nx = steps(d - 1).find(x => !x.done); if (nx) return begin(d - 1, nx.k); } else if (f === "day") { S.days[F.d] = { ...S.days[F.d], done: true }; save("d" + F.d); F = null; keep(); redraw(); } bar();
});
addEventListener("pagehide", () => { if (F?.t0) { credit(1); keep(); } });
OL.session = { testsOf, steps, html, mark, begin, hm, dayNow, today, next: () => { const i = today(), l = steps(i); begin(i, (l.find(x => !x.done) || l[0]).k); }, minutes: t => Math.round((S.time[t] || 0) / 60) }; bar();
}
