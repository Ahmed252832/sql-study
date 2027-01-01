/* Quick reference with a search box. Results are worked out by the SQL engine when the page opens. */
{
const { esc, $, color, REF, ERR } = OL; let out = null, term = "";
function results() { const db = new OL.DB(); out = REF.map(([, l]) => l.map(([, , s]) => { db.reset(); const r = db.script(s).pop(); return r.kind === "rows" ? r.rows.slice(0, 3).map(x => x.map(v => OL.show(v) ?? "NULL").join("   ")).join("\n") + (r.rows.length > 3 ? `\n${r.rows.length - 3} more` : "") : r.msg; })); }
function list() {
  const w = term.toUpperCase().split(/\s+/).filter(Boolean), hit = s => w.every(x => s.toUpperCase().includes(x));
  const a = REF.map(([t, l], i) => { const k = l.map((r, j) => [r, j]).filter(([r]) => !w.length || hit(t + " " + r.join(" "))); return k.length ? `<h2 class="reft">${esc(t)}</h2>${k.map(([[c, m, s], j]) => `<div class="ref"><div><code><b>${esc(c)}</b></code><p class="small">${esc(m)}</p></div><div><pre>${color(s.replace(/; /g, ";\n"))}</pre><pre class="ro">${esc(out[i][j])}</pre></div><button type="button" class="btn" data-i="${i}" data-j="${j}" aria-label="Try ${esc(c)} in the lab">Try it</button></div>`).join("")}` : ""; }).join("");
  const e = ERR.filter(r => !w.length || hit("error " + r.join(" "))), b = e.length ? `<h2 class="reft">Common errors</h2><div class="scroll" style="max-height:none"><table class="errs"><tbody>${e.map(r => `<tr><td><b>${r[0]}</b></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table></div>` : "";
  $("reflist").innerHTML = a + b || `<p class="mute" style="padding:20px 0">Nothing found for “${esc(term)}”. Try a function name, such as INSTR, or an error number.</p>`;
}
$("v-reference").addEventListener("input", e => { if (e.target.id === "refq") { term = e.target.value.trim(); list(); } });
$("v-reference").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) OL.openLab(REF[b.dataset.i][1][b.dataset.j][2].replace(/; /g, ";\n") + ";"); });
OL.reference = { find(t) { term = t; if ($("refq")) $("refq").value = t; location.hash === "#reference" ? this.draw() : location.hash = "#reference"; scrollTo(0, 0); }, draw() { if (!out) results(); if (!$("refq")) $("v-reference").innerHTML = `<div class="head"><div><h1>Quick reference</h1><p class="mute">Each example shows its result on the practice tables.</p></div><input type="search" id="refq" aria-label="Search the reference" placeholder="Search: INSTR, outer join, 00979"></div><div id="reflist"></div>`; if ($("refq").value.trim() !== term) $("refq").value = term; list(); } };
}
