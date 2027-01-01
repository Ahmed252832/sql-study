/* Saved state: this device first (localStorage), then the person's private area of the artifact database.
   Documents: settings, d1..d20 (done, score, note), t-<test id> (runs), and those in DOCS. */
{
const KEY = "oz171-planner-v1", S = { start: "2027-01-02", exam: "2027-01-24", look: "auto", code: "normal", days: {}, runs: {}, sec: {}, miss: {}, task: {}, rec: {}, seen: {}, cards: {}, drill: {}, act: {}, list: {}, saved: {}, again: {}, sqlt: {}, step: {}, time: {} };
const DOCS = { stats: ["sec", "miss", "task", "rec", "seen"], cards: ["cards"], drill: ["drill", "act"], check: ["list"], lab: ["saved", "again", "sqlt"], time: ["step", "time"] };
const merge = o => { if (!o) return; for (const k of ["start", "exam"]) if (/^\d{4}-\d\d-\d\d$/.test(o[k])) S[k] = o[k]; if (/^(auto|light|dark)$/.test(o.look)) S.look = o.look; if (/^(small|normal|large)$/.test(o.code)) S.code = o.code; for (const k of ["days", "runs", ...Object.values(DOCS).flat()]) if (o[k] && typeof o[k] === "object") S[k] = { ...o[k] }; };
try { merge(JSON.parse(localStorage.getItem(KEY))); } catch (e) { }
let db = null, uid = null, ready = false; const touched = new Set(), chain = {}, timers = {};
const flag = t => { document.getElementById("saveState").textContent = t; };
const body = id => id === "settings" ? { start: S.start, exam: S.exam, look: S.look, code: S.code } : DOCS[id] ? Object.fromEntries(DOCS[id].map(k => [k, S[k]])) : id.startsWith("t-") ? { runs: S.runs[id.slice(2)] || [] } : { ...S.days[id.slice(1)] };
const push = id => { chain[id] = (chain[id] || Promise.resolve()).then(async () => { try { await db.doc("data/users/" + uid + "/" + id).set(JSON.parse(JSON.stringify(body(id)))); flag("Saved to your account"); } catch (e) { flag("Saved in this browser"); } }); };
function save(id, wait = 0) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); flag("Saved in this browser"); } catch (e) { flag("This browser can't save your progress. Leave private mode, or free some space."); }
  touched.add(id); if (!ready) return; flag("Saving…"); clearTimeout(timers[id]); timers[id] = setTimeout(() => push(id), wait);
}
async function connect(redraw) {
  const slow = setTimeout(() => flag("Saved in this browser"), 10000);
  try {
    if (!window.claude?.use) return; const [d, u] = await Promise.all([claude.use("db"), claude.use("user")]); if (!d || !u) return; uid = await u.id(); if (!uid) return; db = d;
    const snap = await db.collection("data/users/" + uid).get(), have = new Set();
    snap.docs.forEach(x => {
      const v = x.data(), id = x.id; have.add(id); if (touched.has(id)) return;
      if (id === "settings") { merge({ start: v.start, exam: v.exam, look: v.look, code: v.code }); OL.applyLook(); } else if (DOCS[id]) merge(Object.fromEntries(DOCS[id].map(k => [k, v[k]])));
      else if (/^d\d+$/.test(id)) S.days[id.slice(1)] = { done: !!v.done, score: v.score ?? null, note: String(v.note ?? "") }; else if (id.startsWith("t-") && Array.isArray(v.runs)) S.runs[id.slice(2)] = v.runs.map(r => ({ ...r }));
    });
    ready = true; clearTimeout(slow);
    if (!snap.metadata?.fromCache) { Object.keys(S.days).forEach(k => have.has("d" + k) || touched.add("d" + k)); Object.keys(S.runs).forEach(k => have.has("t-" + k) || touched.add("t-" + k)); Object.keys(DOCS).forEach(k => { if (!have.has(k) && DOCS[k].some(x => Object.keys(S[x]).length)) touched.add(k); }); }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } flag("Synced with your account"); touched.forEach(push); redraw();
  } catch (e) { flag("Saved in this browser"); } finally { clearTimeout(slow); if (!ready) flag("Saved in this browser"); }
}
/* backup file */
const backup = () => JSON.stringify({ app: "1z0-171-study-planner", version: 1, saved: new Date().toISOString(), data: S });
function restore(text) { const o = JSON.parse(text); if (o?.app !== "1z0-171-study-planner" || !o.data || typeof o.data !== "object") throw new Error("not a backup"); merge(o.data); ["settings", ...Object.keys(DOCS), ...Object.keys(S.days).filter(k => /^\d+$/.test(k)).map(k => "d" + k), ...Object.keys(S.runs).map(k => "t-" + k)].forEach(k => save(k)); OL.applyLook(); }
/* study days, for the streak */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function bump(n = 1) { const t = iso(new Date()); S.act[t] = (S.act[t] || 0) + n; save("drill", 1500); }
function streak() { const d = new Date(); let n = 0; if (!S.act[iso(d)]) d.setDate(d.getDate() - 1); while (S.act[iso(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = id => document.getElementById(id);
/* SQL coloring, shared by the editor and the questions. mark: character position to underline */
OL.isFn = x => !!OL.FN[x] || OL.AGG.has(x) || OL.WIN.has(x) || /^(GROUPING(_ID)?|SYS_CONNECT_BY_PATH)$/.test(x);
const KW = new Set([...OL.RES, ..."OVER PARTITION RANGE UNBOUNDED PRECEDING FOLLOWING ROLLUP CUBE SETS SIBLINGS NOCYCLE PIVOT UNPIVOT CONNECT_BY_ROOT CONNECT_BY_ISLEAF JOIN INNER LEFT RIGHT FULL OUTER CROSS NATURAL USING CASE WHEN END FETCH FIRST NEXT OFFSET ONLY TIES NULLS LAST MERGE MATCHED COMMIT ROLLBACK SAVEPOINT TRUNCATE SEQUENCE CONSTRAINT PRIMARY FOREIGN KEY REFERENCES CASCADE INTERVAL TIMESTAMP YEAR MONTH DAY SECOND ESCAPE REPLACE TEMPORARY GLOBAL PRESERVE READ UNUSED MAXVALUE CACHE CYCLE ROLE ADMIN FLASHBACK BEFORE PURGE".split(" ")]);
function color(src, mark = -1) {
  let out = "", i = 0, m; const re = /(--[^\n]*|\/\*[^]*?(?:\*\/|$))|('(?:[^']|'')*'?)|([A-Za-z][\w$#]*)|(\s+)|([^])/g;
  while (m = re.exec(src)) { const t = esc(m[0]), up = m[0].toUpperCase(); let h = m[1] ? `<span class="c">${t}</span>` : m[2] ? `<span class="s">${t}</span>` : m[3] ? KW.has(up) ? `<span class="k">${t}</span>` : OL.isFn(up) ? `<span class="f">${t}</span>` : t : t; if (mark >= i && mark < i + m[0].length && !m[4]) h = `<mark>${t}</mark>`; out += h; i += m[0].length; }
  return out;
}
Object.assign(OL, { KW, S, merge, save, backup, restore, bump, streak, iso, connect, esc, $, color, flag });
}
