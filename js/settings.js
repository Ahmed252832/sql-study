/* Settings: look of the app, size of the SQL text, study dates */
{
const { S, save, esc, $, color } = OL, mq = matchMedia("(prefers-color-scheme: dark)"), root = document.documentElement;
const dark = () => S.look === "dark" || (S.look === "auto" && (root.dataset.theme ? root.dataset.theme === "dark" : mq.matches));
function applyLook() {
  if (S.look === "auto") delete root.dataset.look; else root.dataset.look = S.look; if (S.code === "normal") delete root.dataset.code; else root.dataset.code = S.code;
  const b = $("lookbtn"); b.textContent = dark() ? "Light mode" : "Dark mode"; b.setAttribute("aria-label", `Switch to ${dark() ? "light" : "dark"} mode`); const r = document.querySelector(`#v-settings [name=look][value=${S.look}]`); if (r) r.checked = true;
}
const set = (k, v) => { S[k] = v; save("settings"); applyLook(); };
$("lookbtn").onclick = () => set("look", dark() ? "light" : "dark"); mq.addEventListener("change", applyLook); new MutationObserver(applyLook).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
function draw() {
  const pv = c => `<div class="pv ${c}" aria-hidden="true"><div><i class="p1"></i><i></i></div><div><i class="p2"></i><i></i><i></i></div></div>`;
  $("v-settings").innerHTML = `<div class="head"><div><h1>Settings</h1><p class="mute">Changes are saved at once.</p></div></div>
  <div class="set"><div><h2 id="s1">Appearance</h2><p class="mute small">Automatic follows your computer or phone.</p></div><fieldset aria-labelledby="s1"><div class="looks">${[["auto", "Automatic", "auto"], ["light", "Light", ""], ["dark", "Dark", "d"]].map(([v, t, c]) => `<label>${pv(c)}<span><input type="radio" name="look" value="${v}" ${S.look === v ? "checked" : ""}>${t}</span></label>`).join("")}</div></fieldset></div>
  <div class="set"><div><h2 id="s2">SQL text size</h2><p class="mute small">For the editor in the SQL Lab.</p></div><fieldset aria-labelledby="s2"><div class="pick">${[["small", "Small"], ["normal", "Normal"], ["large", "Large"]].map(([v, t]) => `<label class="chk"><input type="radio" name="code" value="${v}" ${S.code === v ? "checked" : ""}>${t}</label>`).join("")}</div><div class="ed" style="margin-top:8px"><pre style="min-height:0">${color("SELECT last_name, salary\nFROM   employees\nWHERE  job_id = 'IT_PROG'")}</pre></div></fieldset></div>
  <div class="set"><div><h2>Study dates</h2><p class="mute small">The study plan and the days left to your exam use these.</p></div><div class="dates"><label>First study day<input type="date" id="sstart" value="${esc(S.start)}"></label><label>Exam day<input type="date" id="sexam" value="${esc(S.exam)}"></label></div></div>
  <div class="set"><div><h2>Backup</h2><p class="mute small">Your progress is saved in this browser. Clearing the browser data deletes it, so save a backup each week. To use the same progress on another device, copy your progress link and open it there.</p></div><div><div class="row"><button type="button" class="btn" id="bsave">Save a backup</button><button type="button" class="btn" id="bopen">Restore from a backup</button><button type="button" class="btn" id="blink">Copy my progress link</button><input type="file" id="bfile" accept=".json,application/json" hidden></div><div class="small" id="bmsg" role="status" style="margin-top:10px"></div></div></div>
  <div class="set"><div><h2>Keyboard</h2></div><dl class="keys">${[["Ctrl K or /", "Search the app"], ["Ctrl Enter", "Run your SQL"], ["Alt Shift F", "Format your SQL"], ["Tab", "Accept a suggestion in the editor"], ["1 to 4, Enter", "Answer a test question and go on"]].map(([k, t]) => `<div><dt><kbd>${k}</kbd></dt><dd>${t}</dd></div>`).join("")}</dl></div>`;
}
let file = null;
$("v-settings").addEventListener("click", async e => {
  const b = e.target.closest("button"), m = $("bmsg"); if (!b) return;
  if (b.id === "bsave") { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([OL.backup()], { type: "application/json" })); a.href = u; a.download = `sql-study-backup-${OL.iso(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); m.textContent = "Your browser is saving the backup file."; }
  else if (b.id === "bopen") $("bfile").click(); else if (b.id === "bno") { file = null; m.textContent = ""; } else if (b.id === "byes") { try { OL.restore(file); draw(); $("bmsg").textContent = "Your progress is back."; } catch (x) { m.textContent = "This file isn't a backup of this app. Nothing was changed."; } file = null; }
});
$("v-settings").addEventListener("change", async e => { const t = e.target; if (t.id === "bfile") { const f = t.files[0]; t.value = ""; if (!f) return; file = await f.text(); let d = null; try { const o = JSON.parse(file); if (o.app === "1z0-171-study-planner") d = new Date(o.saved); } catch (x) { } if (!d || isNaN(d)) { $("bmsg").textContent = "This file isn't a backup of this app. Nothing was changed."; return; } $("bmsg").innerHTML = `<p>Replace your progress with the backup of ${esc(d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}? What you did after that day will be lost.</p><div class="row" style="margin-top:8px"><button type="button" class="btn main" id="byes">Replace</button><button type="button" class="btn" id="bno">Cancel</button></div>`; return; } if (t.name === "look" || t.name === "code") set(t.name, t.value); else if (t.value && t.id === "sstart") set("start", t.value); else if (t.value && t.id === "sexam") set("exam", t.value); });
OL.applyLook = applyLook; OL.settings = { draw }; applyLook();
}
