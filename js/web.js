/* Runs first. Notes a first visit and a progress link */
window.firstStart = (() => { try { return localStorage.getItem("oz171-planner-v1") === null; } catch (e) { return true; } })();
window.progressLink = location.hash.startsWith("#p=") ? location.hash.slice(3) : null;
if (window.progressLink) history.replaceState(null, "", location.pathname + "#plan");
addEventListener("hashchange", () => { if (location.hash.startsWith("#p=")) location.reload(); });
