/* Public web version: first start, progress link, two open tabs, install button, offline use */
{
const { S, save, esc, $, iso } = OL, APP = "1z0-171-study-planner", plus = (s, n) => { const [y, m, d] = s.split("-").map(Number); return iso(new Date(y, m - 1, d + n)); }, nice = d => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
let busy = false;
if (!window.firstStart) OL.flag("Saved in this browser");

/* ---------- progress link: the progress itself is packed into the part after #, which browsers never send to a server ---------- */
const pipe = async (bytes, t) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(t)).arrayBuffer());
const short = () => { const o = JSON.parse(OL.backup()); delete o.data.att; return JSON.stringify(o); }; /* the last tests, question by question, would make the link too long */
async function pack() { const b = await pipe(new TextEncoder().encode(short()), new CompressionStream("deflate-raw")); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return `${location.origin}${location.pathname}#p=${btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`; }
async function unpack(p) { const b = Uint8Array.from(atob(p.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)), t = new TextDecoder().decode(await pipe(b, new DecompressionStream("deflate-raw"))), o = JSON.parse(t); if (o.app !== APP || !o.data || isNaN(new Date(o.saved))) throw new Error("not progress"); return { text: t, saved: o.saved }; }
$("v-settings").addEventListener("click", async e => {
  if (!e.target.closest("#blink")) return; const m = $("bmsg");
  try { const u = await pack(); try { await navigator.clipboard.writeText(u); m.textContent = "Link copied. Open it on your other device to get the same progress there. Anyone with this link can see your progress and notes, so send it only to yourself."; } catch (x) { m.innerHTML = `<p>Copy this link and open it on your other device. Anyone with it can see your progress and notes.</p><textarea readonly rows="3" aria-label="Progress link" style="margin-top:8px;width:100%"></textarea>`; const a = m.querySelector("textarea"); a.value = u; a.select(); } } catch (x) { m.textContent = "This browser can't make the link. Use Save a backup instead."; }
});

/* ---------- dialogs ---------- */
function ask(html) { busy = true; const d = document.createElement("dialog"); d.id = "welcome"; d.setAttribute("aria-labelledby", "wt"); d.setAttribute("closedby", "none"); d.innerHTML = html; document.body.append(d); d.addEventListener("cancel", e => e.preventDefault()); d.addEventListener("close", () => { if (busy) d.showModal(); }); d.showModal(); return [d, () => { busy = false; d.close(); d.remove(); }]; }
const restart = () => { history.replaceState(null, "", location.pathname + "#plan"); location.reload(); };
function welcome() {
  const t = iso(new Date()); let moved = false;
  const [d, end] = ask(`<h1 id="wt">Welcome to SQL Study</h1><p class="mute">A free 20-day plan for the 1Z0-171 exam, with lessons, tests and an SQL lab. You don't need an account.</p>
  <form><div class="dates"><label>First study day<input type="date" id="ws" required value="${t}"></label><label>Exam day<input type="date" id="we" required value="${plus(t, 22)}"></label></div><p class="small mute">No exam day yet? Keep this one. You can change both later in Settings.</p><p class="small mute">Your progress is saved in this browser, on this device.</p><p class="small" id="wm" role="alert"></p><div class="row"><button class="btn main">Start</button><button type="button" class="btn" id="wfile">I have a backup file</button></div></form>`);
  $("we").oninput = () => { moved = true; }; $("ws").onchange = () => { if (!moved && $("ws").value) $("we").value = plus($("ws").value, 22); };
  d.querySelector("form").onsubmit = e => { e.preventDefault(); const a = $("ws").value, b = $("we").value; if (b <= a) { $("wm").textContent = "The exam day has to come after the first study day."; return; } S.start = a; S.exam = b; save("settings"); navigator.storage?.persist?.(); end(); restart(); };
  $("wfile").onclick = () => { S.start = t; S.exam = plus(t, 22); save("settings"); end(); location.hash = "#settings"; setTimeout(() => $("bopen").click(), 200); };
}
async function incoming(p) {
  let o = null; try { o = await unpack(p); } catch (e) { }
  if (!o) { const [d, end] = ask(`<h1 id="wt">This link doesn't work</h1><p>It may have been cut off when it was sent. Copy it again on your other device, or use a backup file.</p><form><div class="row"><button class="btn main">Continue</button></div></form>`); d.querySelector("form").onsubmit = e => { e.preventDefault(); end(); if (window.firstStart) welcome(); }; return; }
  const [d, end] = ask(`<h1 id="wt">Use the progress in this link?</h1><p>It was saved on <b>${esc(nice(o.saved))}</b>.${window.firstStart ? "" : " It replaces the progress in this browser."}</p><form><div class="row"><button class="btn main">Use this progress</button><button type="button" class="btn" id="wno">${window.firstStart ? "Start fresh" : "Keep what I have"}</button></div></form>`);
  d.querySelector("form").onsubmit = e => { e.preventDefault(); OL.restore(o.text); navigator.storage?.persist?.(); end(); restart(); }; $("wno").onclick = () => { end(); if (window.firstStart) welcome(); };
}
if (window.progressLink) incoming(window.progressLink); else if (window.firstStart) welcome();

/* a second open tab takes over what this one saves, and the other way round */
addEventListener("storage", e => { if (e.key !== "oz171-planner-v1" || !e.newValue) return; try { OL.merge(JSON.parse(e.newValue)); OL.applyLook(); } catch (x) { } });

/* ---------- install and offline ---------- */
let offer = null; const b = $("install"); addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e; b.hidden = false; b.textContent = "Install the app"; }); addEventListener("appinstalled", () => { offer = null; b.hidden = true; });
b.addEventListener("click", async () => { if (!offer) return; offer.prompt(); await offer.userChoice; offer = null; b.hidden = true; });
if ("serviceWorker" in navigator && /^https:$|^http:$/.test(location.protocol)) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
}
