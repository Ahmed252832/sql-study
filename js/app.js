/* Study plan, syllabus, navigation, and the desktop app */
{
const { S, save, esc, $, PLAN, SEC, C, Q, tests } = OL, HRS = 4; let sel = null;
const pd = s => { const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c); }, today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }, gap = (a, b) => Math.round((a - b) / 864e5);
const fmt = d => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }), dateOf = i => { const d = pd(S.start); d.setDate(d.getDate() + i); return d; }, dayNow = () => Math.max(0, Math.min(19, gap(today(), pd(S.start)))), st = i => S.days[i + 1] || {};
const upd = (i, p, wait) => { S.days[i + 1] = { ...st(i), ...p }; save("d" + (i + 1), wait); };
const { session } = OL;

function stats() {
  const done = PLAN.filter((_, i) => st(i).done).length, left = gap(pd(S.exam), today()), rd = tests.ready(), sk = OL.streak(), due = OL.practice.due();
  return `<div class="stats"><div class="stat key"><b>${left > 0 ? left : left === 0 ? "Today" : "Past"}</b><span>${left > 0 ? `day${left === 1 ? "" : "s"} to your exam` : left === 0 ? "is exam day" : "exam date: set a new one"}</span></div><div class="stat"><b>${done} of 20</b><span>days done</span></div><div class="stat"><b>${rd.est === null ? "No tests yet" : rd.est + "%"}</b><span>estimated exam score</span></div><div class="stat"><b>${sk} day${sk === 1 ? "" : "s"}</b><span>study streak</span></div></div><div class="bar"><i style="width:${done * 5}%"></i></div><div class="row" style="margin-top:14px">${due ? `<button type="button" class="btn" data-p="cards">Review ${due} flashcards</button>` : ""}<button type="button" class="btn" data-p="drill">Output drill</button>${rd.weak.length ? `<button type="button" class="btn" data-test="smart">Practise weak areas</button>` : ""}</div>`;
}
function detail() {
  const i = sel, d = PLAN[i], s = st(i);
  return `<span class="tag">${i === dayNow() && gap(today(), pd(S.start)) >= 0 ? "Today, day" : "Day"} ${i + 1} of 20</span><h2 class="title">${esc(d.t)}</h2><p class="mute">${esc(fmt(dateOf(i)))}, ${HRS} hours${d.sec.length ? `, syllabus section${d.sec.length > 1 ? "s" : ""} ${d.sec.join(", ")}` : ""}</p>
  <div class="plan2"><div>${session.html(i)}</div><div class="about"><h3>Study</h3><p>${esc(d.study)}</p><h3>Hands-on practice</h3><p>${esc(d.lab)}</p><h3>Video lessons</h3>${d.v.length ? `<div class="links">${d.v.map(v => `<a href="${esc(v[1])}" target="_blank" rel="noopener">${esc(v[0])}</a>`).join("")}</div>` : `<p>No new videos today. Watch the lessons for your weakest sections again.</p>`}</div></div>
  <div class="log"><label class="chk"><input type="checkbox" id="done" ${s.done ? "checked" : ""}> Mark day ${i + 1} as done</label><label class="row"><span class="mute">Practice score</span><input type="number" id="score" min="0" max="100" inputmode="numeric" value="${s.score == null ? "" : Number(s.score)}"> %</label><div class="row"><button type="button" class="btn" data-go="${i - 1}" ${i ? "" : "disabled"}>Previous</button><button type="button" class="btn" data-go="${i + 1}" ${i < 19 ? "" : "disabled"}>Next day</button></div><textarea id="note" aria-label="Notes for day ${i + 1}" placeholder="Notes: traps you got wrong, things to revise">${esc(s.note || "")}</textarea></div>`;
}
const days = () => PLAN.map((d, i) => `<button type="button" class="day${st(i).done ? " done" : ""}${i === sel ? " sel" : ""}${i === dayNow() ? " now" : ""}" data-go="${i}"><small>Day ${i + 1}, ${esc(fmt(dateOf(i)))}</small><strong>${esc(d.t)}</strong>${st(i).done ? `<small class="ok">Done${st(i).score != null ? `, ${Number(st(i).score)}%` : ""}</small>` : ""}</button>`).join("");
function plan() {
  if (sel === null) sel = dayNow();
  $("v-plan").innerHTML = `<div class="head"><div><h1>Your 20-day plan</h1><p class="mute">Oracle AI Database SQL Associate, ${HRS} hours a day</p></div><a class="btn" href="#settings">Change the dates</a></div><div id="stats">${stats()}</div><div class="today" id="detail">${detail()}</div><h2>All 20 days</h2><div class="days" id="days">${days()}</div>`;
}
OL.redrawPlan = () => { const a = document.activeElement; if (a?.id === "note") return; plan(); }; OL.openDay = i => { sel = i; location.hash === "#plan" ? plan() : location.hash = "#plan"; setTimeout(() => $("detail").scrollIntoView({ block: "start" }), 60); };
const light = () => { $("stats").innerHTML = stats(); $("days").innerHTML = days(); };
$("v-plan").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if (d.step) return session.begin(sel, d.step); if (d.go !== undefined) { sel = +d.go; $("detail").innerHTML = detail(); $("days").innerHTML = days(); if (b.classList.contains("day")) $("detail").scrollIntoView({ block: "start" }); } else if (d.p) OL.practice.go(d.p); else if (d.test) tests.start(d.test); else if (d.lesson) OL.openLab(null, { m: "learn", d: d.lesson, i: 0 }); else if (d.lab) { const l = C[d.lab], k = l.findIndex((_, j) => !S.task[d.lab + "-" + j]); OL.openLab("", { m: "task", d: d.lab, i: Math.max(0, k) }); } });
$("v-plan").addEventListener("change", e => { const t = e.target, v = t.value; if (t.dataset.sk) { session.mark(sel + 1, t.dataset.sk, t.checked); const k = t.dataset.sk; $("detail").innerHTML = detail(); $("detail").querySelector(`[data-sk="${k}"]`).focus(); } else if (t.id === "done") { upd(sel, { done: t.checked }); light(); } else if (t.id === "score") { upd(sel, { score: v === "" ? null : Math.max(0, Math.min(100, Math.round(Number(v) || 0))) }); light(); } else if (t.id === "start" && v) { S.start = v; save("settings"); sel = dayNow(); plan(); } else if (t.id === "exam" && v) { S.exam = v; save("settings"); $("stats").innerHTML = stats(); } });
$("v-plan").addEventListener("input", e => { if (e.target.id === "note") upd(sel, { note: e.target.value }, 800); });

function syllabus() {
  const acc = i => { const [a, n] = tests.acc(i + 1); return n ? Math.round(a / n * 100) : null; };
  $("v-syllabus").innerHTML = `<div class="head"><div><h1>Exam syllabus</h1><p class="mute">Oracle AI Database SQL Associate (1Z0-171), also listed as Oracle Database 23ai SQL Associate</p></div><a class="btn" href="https://mylearn.oracle.com/ou/exam/oracle-database-23ai-sql-associate-1z0-171/38560/138638/219330" target="_blank" rel="noopener">Official exam page</a></div>
  <dl class="facts"><div><dt>Questions</dt><dd>60</dd></div><div><dt>Time</dt><dd>120 minutes</dd></div><div><dt>Pass mark</dt><dd>65%</dd></div><div><dt>Format</dt><dd>Multiple choice</dd></div><div><dt>Fee</dt><dd>US$245</dd></div></dl>
  ${SEC.map(([n, w, l, d], i) => { const a = acc(i); return `<div class="sec"><div><h3>${i + 1}. ${esc(n)}</h3><div class="w"><i style="width:${w * 2.4}%"></i>${w}%</div><p class="small" style="margin-top:6px">${d.map(x => `<a href="#plan" data-day="${x}">Day ${x}</a>`).join(", ")}</p></div><ul>${l.map(x => `<li>${esc(x)}</li>`).join("")}</ul><div class="me">${a === null ? `<span class="mute small">No answers yet</span>` : `<span class="score ${a >= 65 ? "pass" : "fail"}" style="font-size:22px">${a}%</span><br><span class="mute small">right recently</span>`}</div></div>`; }).join("")}
  <p class="mute small" style="margin-top:20px">The facts and section shares come from third-party exam guides, checked on 1 January 2027. Compare them with the official page before you book.</p>${check()}`;
}
$("v-syllabus").addEventListener("click", e => { const a = e.target.closest("[data-day]"); if (a) { sel = a.dataset.day - 1; if (location.hash === "#plan") route(); } });

/* before exam day: rules from Oracle's exam preparation page */
const LIST = [
["A week before", ["The first and last name in your MyLearn account exactly match your ID", "Your photo ID is valid and undamaged: passport, national ID card or driver's license", "Computer: Windows 10 or 11, or macOS 13 or later, with 8 GB memory and administrator rights", "The latest Chrome or Edge, and an English QWERTY keyboard", "Internet of at least 3 Mbps up and down. Mobile hotspots and VPNs aren't allowed", "Webcam and microphone tested, and only one screen connected"]],
["The day before", ["To move or cancel the exam, do it at least 24 hours before the start", "Prepare a quiet room where you will be alone", "Tip: charge the laptop and plan for a power cut, including the router", "Read your notes and mistakes once. No new topics"]],
["On the day", ["Clear the desk: no phone, watch, books, pen or paper. A digital whiteboard is provided", "Close every program and browser tab except the exam page", "Check in 30 minutes before the start", "Stay in view of the camera, and don't talk, read aloud or look away", "Use about 2 minutes a question. Mark the hard ones, move on, and answer every question"]],
];
const check = () => `<h2 style="margin:40px 0 4px">Before the exam at home</h2><p class="mute small">From <a href="https://www.oracle.com/education/certification/exam-prep/" target="_blank" rel="noopener">Oracle's exam preparation page</a>, read on 1 January 2027, with a few tips of ours. Look at the page again before your exam.</p><div class="check">${LIST.map(([t, l], i) => `<div><h3>${t}</h3>${l.map((x, j) => `<label class="chk"><input type="checkbox" data-c="${i}-${j}" ${S.list[i + "-" + j] ? "checked" : ""}><span>${esc(x)}</span></label>`).join("")}</div>`).join("")}</div>`;
$("v-syllabus").addEventListener("change", e => { const k = e.target.dataset.c; if (k) { if (e.target.checked) S.list[k] = 1; else delete S.list[k]; save("check"); } });
const V = { plan, practice: OL.practice.draw, reference: OL.reference.draw, lab: OL.lab.draw, tests: tests.draw, progress: OL.progress.draw, syllabus, settings: OL.settings.draw };
const more = v => { $("nav").classList.toggle("open", v); $("more").setAttribute("aria-expanded", v); }; $("more").onclick = () => more(!$("nav").classList.contains("open"));
addEventListener("click", e => { if (!e.target.closest("#nav")) more(false); }); addEventListener("keydown", e => { if (e.key === "Escape") more(false); });
function route() {
  const k = V[location.hash.slice(1)] ? location.hash.slice(1) : "plan"; Object.keys(V).forEach(x => { $("v-" + x).hidden = x !== k; });
  document.querySelectorAll("nav a").forEach(a => { const on = a.hash === "#" + k; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); }); if (k !== "tests") tests.stop(); more(false); $("more").classList.toggle("on", !!document.querySelector("nav a.on.x")); V[k]();
}
let prev = location.hash; addEventListener("hashchange", () => { if (prev !== location.hash) scrollTo(0, 0); prev = location.hash; route(); });
route();
OL.connect(() => { const a = document.activeElement; if (a && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) return; if (location.hash === "#lab" || tests.running() || (location.hash === "#practice" && OL.practice.busy())) return; route(); });

/* desktop app: icon and window there, an install button in the Claude desktop app */
(async () => {
  try {
    const dk = window.claude?.use ? await claude.use("desktop") : null; if (!dk) return;
    if (dk.app) { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); x.fillStyle = "#ffd84a"; x.beginPath(); x.roundRect(12, 12, 232, 232, 52); x.fill(); x.fillStyle = "#101418"; x.textAlign = "center"; x.font = "800 92px Manrope, sans-serif"; x.fillText("SQL", 128, 142); x.fillRect(58, 170, 140, 16); dk.app.dock.setIcon(c.toDataURL("image/png")).catch(() => { }); dk.window.setOptions({ width: 1240, height: 840, minWidth: 420, minHeight: 560 }).catch(() => { }); }
    const b = $("install"), show = s => { b.hidden = !(s === "available" || (s === "installed" && dk.install.open && !dk.app)); b.textContent = s === "installed" ? "Open desktop app" : "Install desktop app"; b.onclick = () => dk.install[s === "installed" ? "open" : "request"]().then(r => { if (r === "installed") show(r); }, () => { }); }; show(await dk.install.state());
  } catch (e) { }
})();
}
