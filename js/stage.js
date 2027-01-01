/* One 3D stage: light, shadows, reflections, a camera you can turn and zoom, full screen, and rules for slow computers.
   three.js (three.min.js) is loaded the first time a stage is needed. */
{
const KEY = ["light", "dark"]; let T = null, wait = null, off = false;
const probe = () => { try { const c = document.createElement("canvas"), g = c.getContext("webgl2"); g?.getExtension("WEBGL_lose_context")?.loseContext(); return !!g; } catch (e) { return false; } };
const load = () => wait ||= new Promise(ok => { if (!probe()) { off = true; return ok(null); } const s = document.createElement("script"); s.src = "js/three.min.js"; s.onload = async () => { T = window.THREE; try { await Promise.race([Promise.all([document.fonts.load("800 60px Manrope"), document.fonts.load("600 30px Manrope")]), new Promise(r => setTimeout(r, 2500))]); } catch (e) { } ok(T); }; s.onerror = () => { off = true; ok(null); }; document.head.append(s); });
const sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), lerp = (a, b, k) => a + (b - a) * k, near = (a, t) => t + Math.atan2(Math.sin(a - t), Math.cos(a - t));
class Stage {
  constructor(o) {
    this.o = o; const box = this.box = document.createElement("div"); box.className = `stage ${o.cls || ""}`; box.innerHTML = `<canvas role="img"></canvas><div class="sbtn"><button type="button" data-z="1" aria-label="Zoom in">+</button><button type="button" data-z="-1" aria-label="Zoom out">&minus;</button><button type="button" data-full>Full screen</button></div>`;
    const cv = this.cv = box.firstChild, R = this.r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NeutralToneMapping;
    this.s = new T.Scene(); this.cam = new T.PerspectiveCamera(o.fov || 32, 1, .5, 220); const g = new T.PMREMGenerator(R); this.s.environment = g.fromScene(new T.RoomEnvironment(), .03).texture; g.dispose();
    const L = this.sun = new T.DirectionalLight(0xfff4e0, 2.6), b = o.span || 9; L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -.0004; L.shadow.normalBias = .03; Object.assign(L.shadow.camera, { left: -b, right: b, top: b, bottom: -b, near: 1, far: 90 }); this.s.add(L, L.target); this.hemi = new T.HemisphereLight(0xdfeaff, 0x8fa0b8, .55); this.s.add(this.hemi);
    this.c = { yaw: 0, pitch: .4, dist: 16, x: 0, y: 0, z: 0, ox: 0, oy: 0, ...o.cam }; this.g = { ...this.c }; this.speed = o.speed || 4; this.sharp = 1; this.cost = 0; this.seen = true; this.pt = new Map(); this.rc = new T.Raycaster(); this.v2 = new T.Vector2(); this.age = 0; this.listen();
  }
  get live() { return OL.moves() && !this.still; }
  listen() {
    const cv = this.cv, P = this.pt; cv.addEventListener("pointerdown", e => { if (e.button) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 1) { this.drag = { x: e.clientX, y: e.clientY, m: 0 }; this.vel = 0; } else this.pin = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) { } this.o.touch?.(); this.wake(); });
    cv.addEventListener("pointermove", e => {
      const q = P.get(e.pointerId); if (!q) { if (e.pointerType !== "touch") this.over(e); return; } const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; const d = this.drag, g = this.g;
      if (P.size > 1) { const [a, b] = [...P.values()], l = Math.hypot(a.x - b.x, a.y - b.y); if (this.pin) this.zoom(this.pin / l, 1); this.pin = l; if (d) d.m = 99; } else if (d) { d.m = Math.max(d.m, Math.hypot(e.clientX - d.x, e.clientY - d.y)); if (d.m > 5) { g.yaw -= dx * .008; this.vel = -dx * .008; if (e.pointerType !== "touch" || this.full) g.pitch = Math.max(this.o.low ?? .05, Math.min(1.45, g.pitch + dy * .006)); this.c.yaw = g.yaw; } } this.wake();
    });
    const up = e => { const d = this.drag, one = P.size === 1; P.delete(e.pointerId); this.pin = 0; if (!one) return; this.drag = null; if (e.type === "pointerup" && d && d.m <= 5) { const h = this.pick(e); if (h) this.o.press?.(h); } if (!this.live) this.vel = 0; this.wake(); }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", () => { if (this.hv) { this.hv = null; this.o.hover?.(null); this.wake(); } });
    cv.addEventListener("wheel", e => { if (!e.ctrlKey && !this.full) return; e.preventDefault(); this.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004)); }, { passive: false });
    cv.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; this.slot?.classList.add("none"); });
    this.box.addEventListener("click", e => { const b = e.target.closest(".sbtn button"); if (!b) return; b.dataset.z ? this.zoom(b.dataset.z > 0 ? .8 : 1.25) : this.fill(!this.full); });
    document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && this.full) this.fill(false); }); addEventListener("keydown", e => { if (e.key === "Escape" && this.full) this.fill(false); });
    new IntersectionObserver(l => { this.seen = l[l.length - 1].isIntersecting; if (this.seen) this.wake(); }).observe(cv); new ResizeObserver(() => this.wake()).observe(cv); document.addEventListener("visibilitychange", () => this.wake()); addEventListener("hashchange", () => { if (this.full) this.fill(false); });
  }
  fill(v) { this.full = v; const b = this.box, f = b.querySelector("[data-full]"); b.classList.toggle("full", v); document.documentElement.classList.toggle("nofollow", v); f.textContent = v ? "Close" : "Full screen"; if (v) b.requestFullscreen?.().catch(() => { }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); this.o.fill?.(v); f.focus({ preventScroll: true }); this.wake(); }
  zoom(k, now) { const [a, b] = this.o.range || [5, 40]; this.g.dist = Math.max(a, Math.min(b, this.g.dist * k)); if (now) this.c.dist = this.g.dist; this.o.zoomed?.(); this.wake(); }
  go(g, now) { if (g.yaw !== undefined) this.c.yaw = near(this.c.yaw, g.yaw); Object.assign(this.g, g); this.vel = 0; if (now || !this.live) Object.assign(this.c, this.g); this.wake(); }
  ray(e) { const r = this.cv.getBoundingClientRect(); this.v2.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); this.rc.setFromCamera(this.v2, this.cam); }
  pick(e) { const l = this.o.targets?.(); if (!l?.length) return null; this.ray(e); return this.o.hit(this.rc.intersectObjects(l, false)) ?? null; }
  over(e) { const h = this.pick(e), k = JSON.stringify(h); if (k === this.hk) return; this.hk = k; this.hv = h; this.cv.style.cursor = h ? "pointer" : ""; this.o.hover?.(h); this.wake(); }
  mount(slot) { this.slot = slot; slot.prepend(this.box); this.wake(); }
  wake() { if (!this.raf && !this.lost) this.raf = requestAnimationFrame(t => { if (!this.last || t - this.last > 120) this.last = t - 16; this.frame(t); }); }
  frame(t) {
    this.raf = 0; const cv = this.cv; if (!this.slot?.isConnected || !this.seen || document.hidden || !cv.clientWidth || this.lost) return; const ms = t - this.last, dt = Math.min(.09, ms / 1000), live = this.live, c = this.c, g = this.g; this.last = t; this.age += dt; let busy = !!this.drag;
    if (!this.drag && this.vel && live) { g.yaw += this.vel * dt * 60; c.yaw = g.yaw; this.vel *= Math.exp(-dt * 3); if (Math.abs(this.vel) < .0004) this.vel = 0; busy = true; }
    const k = live ? 1 - Math.exp(-dt * this.speed) : 1; for (const i in g) { if (Math.abs(g[i] - c[i]) > .0008) { c[i] = lerp(c[i], g[i], k); busy = true; } else c[i] = g[i]; }
    const D = !!OL.isDark?.(); if (D !== this.lit) { this.lit = this.D = D; this.s.environmentIntensity = D ? .45 : .8; this.sun.intensity = D ? 2.2 : (this.o.sun || 2.9); this.hemi.intensity = D ? .45 : (this.o.sky || .9); this.box.classList.toggle("night", D); this.o.theme?.(D); }
    if (this.o.tick?.(dt, live, this)) busy = true;
    /* a slow computer first gets fewer pixels, then no shadows, and last a still picture */
    if (live && ms < 500 && this.age > .8) { this.cost = this.cost ? this.cost * .92 + ms * .08 : 17; if (this.cost > 46) { this.cost = 17; if (this.sharp > .55) this.sharp -= .25; else if (this.r.shadowMap.enabled) { this.r.shadowMap.enabled = false; this.s.traverse(x => { if (x.material) x.material.needsUpdate = true; }); } else if (!this.slow) this.slow = 1; else if (ms > 90) this.still = true; } }
    const w = cv.clientWidth, h = cv.clientHeight, pr = Math.min(2, devicePixelRatio || 1) * this.sharp; if (this.w !== w || this.h !== h || this.pr !== pr) { this.w = w; this.h = h; this.pr = pr; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.o.size?.(w, h, this); }
    const C = this.cam, a = w / h; C.aspect = a; if (Math.abs(c.ox) + Math.abs(c.oy) > .001) C.setViewOffset(w, h, -c.ox * w, c.oy * h, w, h); else C.clearViewOffset(); const q = Math.cos(c.pitch) * c.dist; C.position.set(c.x + Math.sin(c.yaw) * q, c.y + Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * q); C.lookAt(c.x, c.y, c.z); C.updateProjectionMatrix();
    this.r.render(this.s, C); this.drawn = (this.drawn || 0) + 1; if (busy || (live && this.o.idle)) this.wake();
  }
  /* drawing helpers */
  mat(c, o) { return new T.MeshStandardMaterial({ color: c, roughness: .42, metalness: 0, ...o }); }
  add(geo, mat, p = [0, 0, 0], to = this.s, sh = 3) { const m = new T.Mesh(geo, mat); m.position.set(...p); m.castShadow = !!(sh & 1); m.receiveShadow = !!(sh & 2); to.add(m); return m; }
  tex(w, h, f) { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); f(x, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.redo = f => { x.clearRect(0, 0, w, h); f(x, w, h); t.needsUpdate = true; this.wake(); }; return t; }
  label(w, h, f, k = 100) { const t = this.tex(w, h, f), m = new T.Mesh(new T.PlaneGeometry(w / k, h / k), new T.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false })); m.t = t; return m; }
  platter(r, h, b = .05, n = 64) { const arc = (x, y, a, z) => Array.from({ length: 6 }, (_, i) => { const t = a + (z - a) * i / 5; return new T.Vector2(x + b * Math.cos(t), y + b * Math.sin(t)); }), H = Math.PI / 2; return new T.LatheGeometry([new T.Vector2(0, 0), ...arc(r - b, b, -H, 0), ...arc(r - b, h - b, 0, H), new T.Vector2(0, h)], n); }
  ground(r, y = 0) { const a = this.tex(256, 256, x => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, "#fff"); g.addColorStop(.55, "#bbb"); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }); a.colorSpace = ""; const m = this.add(new T.CircleGeometry(r, 64), this.mat("#fff", { roughness: .9, transparent: true, alphaMap: a, depthWrite: false }), [0, y, 0], this.s, 2); m.rotation.x = -Math.PI / 2; m.renderOrder = -1; return m; }
}
OL.gl = { load, Stage, sm, lerp, near, get off() { return off; }, get T() { return T; }, font: (s, w = 800) => `${w} ${s}px Manrope, system-ui, sans-serif`,
  fit(x, t, max, s, w = 800) { do { x.font = OL.gl.font(s, w); } while (x.measureText(t).width > max && --s > 9); return s; } };
}
