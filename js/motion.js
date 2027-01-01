/* Movement: how much of it, tilting blocks, turning panels, and flying discs when something goes well */
{
const { S, $ } = OL, root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)"), fine = matchMedia("(hover: hover) and (pointer: fine)");
const on = OL.moves = () => S.fx !== "calm" && !calm.matches;
/* blocks lean towards the pointer */
let el = null; const SEL = ".day,.test,.flash", flat = () => { if (el) { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); el = null; } };
addEventListener("pointermove", e => {
  const t = fine.matches && on() && e.target.closest ? e.target.closest(SEL) : null; if (t !== el) flat(); if (!t) return; el = t;
  const r = t.getBoundingClientRect(), k = Math.min(18, 3600 / r.width); t.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - .5) * k}deg`); t.style.setProperty("--rx", `${(.5 - (e.clientY - r.top) / r.height) * k}deg`);
}, { passive: true }); document.addEventListener("pointerleave", flat);
/* a panel swings down when its content changes */
OL.swing = (x, ms = 340) => { if (x && on() && x.animate) x.animate([{ transform: "perspective(1500px) rotateX(-16deg)", transformOrigin: "50% 0", opacity: .35 }, { transform: "perspective(1500px) rotateX(0deg)", transformOrigin: "50% 0", opacity: 1 }], { duration: ms, easing: "cubic-bezier(.2,.9,.3,1.15)" }); };
/* a page or a question comes in like the next side of a cube */
OL.turn = (x, dir = 1, ms = 520) => { if (!x || !on() || !x.animate) return; const r = Math.min(x.clientWidth || 900, 1200) / 2, f = a => `perspective(1700px) translateZ(${-r}px) rotateY(${a}deg) translateZ(${r}px)`; x.animate([{ transform: f(62 * dir), opacity: .2 }, { transform: f(0), opacity: 1 }], { duration: ms, easing: "cubic-bezier(.2,.85,.25,1)" }); };
/* small database discs fly up from an element */
let cv = null, P = [], run = 0; const C = [["#ffd84a", "#c99b00"], ["#2f7bea", "#0b4aa8"], ["#ffffff", "#aebfd6"], ["#ffd84a", "#c99b00"]];
function frame(t) {
  const x = cv.getContext("2d"), d = Math.min(2, devicePixelRatio || 1), dt = Math.min(.04, (t - run) / 1000 || .016); run = t; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, innerWidth, innerHeight);
  P = P.filter(p => p.y < innerHeight + 40 && p.l > 0); for (const p of P) {
    p.l -= dt; p.vy += 1500 * dt; p.vx *= 1 - 1.1 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.z += p.vz * dt; const c = Math.cos(p.a), f = Math.max(.08, Math.abs(c)), h = p.r * .5 * Math.sqrt(1 - c * c);
    x.save(); x.globalAlpha = Math.min(1, p.l * 2.5); x.translate(p.x, p.y); x.rotate(p.z); x.fillStyle = p.c[1]; x.beginPath(); x.ellipse(0, h, p.r, p.r * f, 0, 0, 7); x.rect(-p.r, 0, 2 * p.r, h); x.fill(); x.fillStyle = p.c[0]; x.beginPath(); x.ellipse(0, 0, p.r, p.r * f, 0, 0, 7); x.fill(); x.restore();
  }
  if (P.length) requestAnimationFrame(frame); else { cv.remove(); cv = null; }
}
OL.cheer = (from, n = 46) => {
  if (!on()) return; const r = from?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }, R = (a, b) => a + Math.random() * (b - a), X = r.left + Math.min(r.width, 900) / 2, Y = Math.max(60, Math.min(innerHeight - 60, r.top + r.height / 2));
  for (let i = 0; i < n; i++) P.push({ x: X + R(-r.width / 3, r.width / 3), y: Y, vx: R(-420, 420), vy: R(-980, -420), a: R(0, 6), va: R(-11, 11), z: R(-.6, .6), vz: R(-3, 3), r: R(6, 12), l: R(1.3, 2.1), c: C[i % 4] });
  if (!cv) { cv = document.createElement("canvas"); cv.className = "fly"; cv.setAttribute("aria-hidden", "true"); const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; document.body.append(cv); run = performance.now(); requestAnimationFrame(frame); }
};
OL.applyMoves = () => { if (on()) delete root.dataset.fx; else { root.dataset.fx = "calm"; flat(); } OL.tower?.wake(); }; calm.addEventListener("change", OL.applyMoves); OL.applyMoves();
}
