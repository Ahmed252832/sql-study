/* Search and commands, opened with Ctrl + K, / or the button in the menu */
{
const { esc, $, PLAN, LESSONS, C, FIX, REF, ERR, ADV, tests } = OL, D = $("pal"); let ix = null, hit = [], at = 0;
const day = d => ADV[d] ? "Extra: " + ADV[d] : d === "P" ? "Shop project" : "Day " + d, lab = t => () => OL.openLab(null, t), go = h => () => { location.hash = h; };
function build() {
  const l = [], add = (g, t, s, f, k = "") => l.push({ g, t, s, f, k: `${t} ${s} ${k}`.toUpperCase(), u: t.toUpperCase() });
  add("Action", "Start today's session", "Go on with the next step", () => OL.session.next()); add("Action", "Take a full mock exam", "60 questions in 120 minutes", () => tests.start("full")); add("Action", "Practise weak areas", "15 questions", () => tests.start("smart")); add("Action", "Review flashcards", "", () => OL.practice.go("cards")); add("Action", "Output drill", "What does this query return?", () => OL.practice.go("drill")); add("Action", "SQL test", "Write queries against the clock", lab({ m: "test", i: 0 })); add("Action", "Switch between light and dark mode", "", () => $("lookbtn").click(), "theme night");
  [["plan", "Study plan"], ["practice", "Practice"], ["lab", "SQL Lab"], ["tests", "Mock tests"], ["progress", "Progress"], ["reference", "Reference"], ["syllabus", "Exam guide"], ["settings", "Settings"]].forEach(([h, t]) => add("Page", t, "", go("#" + h)));
  PLAN.forEach((p, i) => add("Day", `Day ${i + 1}: ${p.t}`, "", () => OL.openDay(i), p.study)); REF.forEach(([t, r]) => r.forEach(x => add("Reference", x[0], x[1], () => OL.reference.find(x[0]), t))); ERR.forEach(r => add("Error", String(r[0]), r[1], () => OL.reference.find(String(r[0]))));
  Object.entries(LESSONS).forEach(([d, s]) => s.forEach((x, i) => add("Lesson", x[0], day(d), lab({ m: "learn", d, i }), x[1]))); Object.entries(C).forEach(([d, s]) => s.forEach((x, i) => add("SQL task", x.q, day(d), lab(d === "P" ? { m: "shop", i } : { m: "task", d, i })))); FIX.forEach((x, i) => add("Broken query", x.q, "", lab({ m: "fix", i }))); return l;
}
function find(q) {
  ix = ix || build(); const w = q.toUpperCase().split(/\s+/).filter(Boolean); if (!w.length) return ix.slice(0, 15);
  return ix.map((x, i) => { if (!w.every(y => x.k.includes(y))) return null; const f = w.join(" "); return [x, (x.u.startsWith(f) ? 0 : w.every(y => x.u.includes(y)) ? 2 : 6) + (x.u.split(/\W+/).includes(w[0]) ? 0 : 1) + i / 1e4]; }).filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 30).map(x => x[0]);
}
function list() { const q = $("palq").value.trim(); $("pall").innerHTML = hit.map((x, i) => `<li role="option" id="po${i}" data-i="${i}" aria-selected="${i === at}"><div><b>${esc(x.t)}</b>${x.s ? `<span class="small">${esc(x.s)}</span>` : ""}</div><em>${x.g}</em></li>`).join("") || `<li class="no">Nothing found for “${esc(q)}”. Try a topic such as joins, a function, or an error number.</li>`; $("palq").setAttribute("aria-activedescendant", hit.length ? "po" + at : ""); $("po" + at)?.scrollIntoView({ block: "nearest" }); }
const run = i => { const x = hit[i]; if (!x) return; D.close(); x.f(); };
function open() { if (D.open) return; if (!$("palq")) { D.innerHTML = `<input type="search" id="palq" role="combobox" aria-expanded="true" aria-controls="pall" aria-label="Search the app" placeholder="Search topics, functions, tasks, errors" autocomplete="off" spellcheck="false"><ul id="pall" role="listbox" aria-label="Results"></ul><p class="small mute">Use the arrow keys and Enter. Esc closes the search.</p>`; $("palq").oninput = () => { at = 0; hit = find($("palq").value); list(); }; } $("palq").value = ""; at = 0; hit = find(""); D.showModal(); list(); $("palq").focus(); }
D.addEventListener("click", e => { if (e.target === D) return D.close(); const l = e.target.closest("[data-i]"); if (l) run(+l.dataset.i); });
D.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (hit.length) at = (at + (e.key === "ArrowDown" ? 1 : hit.length - 1)) % hit.length; list(); } else if (e.key === "Enter") { e.preventDefault(); run(at); } });
addEventListener("keydown", e => { const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName); if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); open(); } else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !D.open) { e.preventDefault(); open(); } });
$("searchbtn").onclick = e => { e.stopPropagation(); $("nav").classList.remove("open"); open(); }; OL.search = { open, find };
}
