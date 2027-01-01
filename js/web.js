/* Runs first. Notes a first visit and a progress link, and saves backup files as normal downloads */
window.firstStart = (() => { try { return localStorage.getItem("oz171-planner-v1") === null; } catch (e) { return true; } })();
window.progressLink = location.hash.startsWith("#p=") ? location.hash.slice(3) : null;
if (window.progressLink) history.replaceState(null, "", location.pathname + "#plan");
addEventListener("hashchange", () => { if (location.hash.startsWith("#p=")) location.reload(); });
window.claude = { use: async name => name !== "downloads" ? null : { save: async ({ filename, data }) => { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([data], { type: "application/json" })); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); return { status: "saved" }; } } };
