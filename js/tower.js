/* The study tower: a database cylinder with one step for each of the 20 days. Plain WebGL, no library.
   Yellow steps are done, the cylinder fills with every finished day, and the ball marks the open day. */
{
const { S, PLAN } = OL, N = 20, STEP = Math.PI / 5, RISE = .215, R0 = 1, RD = .68, RP = R0 + RD * .78, HD = .3, Y0 = .42, TOP = Y0 + N * RISE + .28, TAU = Math.PI * 2;
const VS = `attribute vec3 p;attribute vec3 n;uniform mat4 uM;uniform vec3 uC;uniform vec3 uS;uniform float uF,uT;uniform int uK;varying vec3 P,Nn,Lp;
void main(){vec3 q=p*uS,m=normalize(n/uS);float c=cos(uF),s=sin(uF);q.yz=mat2(c,s,-s,c)*q.yz;m.yz=mat2(c,s,-s,c)*m.yz;
if(uK==3){float a=p.x*5.-uT*5.;q.z+=sin(a)*.1*p.x;m=normalize(vec3(-cos(a)*.5*p.x,.15,1.));}
Lp=p;P=q+uC;Nn=m;gl_Position=uM*vec4(P,1.);}`;
const FS = `precision highp float;precision highp int;varying vec3 P,Nn,Lp;uniform vec3 uC,uA,uB,uI,uE,uN,uO;uniform float uX,uY,uL,uG,uSh;uniform int uK;uniform sampler2D uTx;uniform vec2 uU;
vec3 li(vec3 c){return pow(c,vec3(2.2));}
void main(){
if(uK==4){float d=length(Lp.xz);gl_FragColor=vec4(0.,0.,0.,uSh*pow(max(0.,1.-d),1.6));return;}
vec3 n=normalize(Nn),v=normalize(uE-P),l=normalize(vec3(-.5,1.,.62));vec3 c=li(mix(uA,uB,uX));float ao=1.;
if(uK==1){float r=length(P.xz);ao*=mix(.62,1.,smoothstep(${R0.toFixed(2)},${(R0 + .55).toFixed(2)},r));
 if(n.y>.5){vec2 o=P.xz-uN.xz+l.xz*(uN.y-P.y-.15)*.6;ao*=mix(1.,mix(.62,1.,smoothstep(${(RD * .72).toFixed(2)},${(RD * 1.12).toFixed(2)},length(o))),step(.5,uL));
 float h=max(0.,uO.y-P.y);ao*=mix(mix(.5,.9,clamp(h*1.4,0.,1.)),1.,smoothstep(.06,.26+h*.3,length(P.xz-uO.xz)));}}
if(uK==0){float m=smoothstep(uL+.012,uL-.012,P.y);c=mix(li(uA),li(uB),m);float a=mod(atan(P.z,P.x)-uY,${TAU.toFixed(5)})/${STEP.toFixed(5)};float k=1.;for(int i=0;i<3;i++){float s=a+float(i)*10.;if(s<${(N - .5).toFixed(1)}){float b=${(Y0 - HD / 2).toFixed(3)}+s*${RISE.toFixed(3)}-P.y;if(b>-.2)k=min(k,mix(.55,1.,smoothstep(0.,.75,b)));}}ao*=k;}
if(uK==5)ao*=mix(.66,1.,smoothstep(1.,1.75,length(P.xz)));
if(uK==0&&n.y<.9&&length(P.xz)<.985)ao*=.5;if(uK==1&&n.y<.9&&length(Lp.xz)<.668&&abs(Lp.y)<.1)ao*=.5;float ink=0.;if(uK==1&&Lp.y>.49&&n.y>.5){vec2 t=(P.xz-uC.xz)/${RD.toFixed(2)};t=(t-normalize(uC.xz)*.16)*vec2(.66,.36)+.5;if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.)ink=texture2D(uTx,(uU+vec2(t.x,t.y))*vec2(.2,.25)).a;}
if(uK==3){ink=texture2D(uTx,vec2(Lp.x,.5-Lp.y)).a;if(n.z<0.)n=-n;}
c=mix(c,li(uI),ink);
float df=max(0.,dot(n,l)),sky=n.y*.5+.5;vec3 h=normalize(l+v);float sp=pow(max(0.,dot(n,h)),48.)*(uK==2?.9:.28),fr=pow(1.-max(0.,dot(n,v)),4.);
vec3 o=c*(mix(vec3(.4,.44,.54),vec3(.66,.69,.76),sky)+vec3(.5,.47,.4)*df)*ao+vec3(1.,.97,.9)*sp*ao+vec3(.5,.62,.8)*fr*.16*uG;
gl_FragColor=vec4(pow(min(o,vec3(1.)),vec3(1./2.2)),1.);}`;
/* a ring of points turned around the axis; neighbouring sides share their normal when the corner is soft */
function lathe(pr, seg = 56) {
  const V = [], m = pr.length, e = []; for (let i = 0; i < m - 1; i++) { const a = pr[i], b = pr[i + 1], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; e.push([x / l, y / l]); }
  const nr = (i, j) => { const o = e[j]; if (!o) return e[i]; if (o[0] * e[i][0] + o[1] * e[i][1] < .7) return e[i]; const x = o[0] + e[i][0], y = o[1] + e[i][1], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let i = 0; i < m - 1; i++) { const a = pr[i], b = pr[i + 1], na = nr(i, i - 1), nb = nr(i, i + 1); for (let s = 0; s < seg; s++) { const A = s / seg * TAU, B = (s + 1) / seg * TAU, q = (p, n, t) => [p[0] * Math.cos(t), p[1], p[0] * Math.sin(t), n[0] * Math.cos(t), n[1], n[0] * Math.sin(t)]; V.push(...q(a, na, A), ...q(b, nb, A), ...q(b, nb, B), ...q(a, na, A), ...q(b, nb, B), ...q(a, na, B)); } }
  return new Float32Array(V);
}
const arc = (x, y, r, a, b, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x + r * Math.cos(t), y + r * Math.sin(t)]; }), H = Math.PI / 2;
const slab = (r, h, b, cuts = []) => [[0, 0], ...arc(r - b, b, b, -H, 0), ...cuts.flatMap(y => [[r, y - .022], [r - .035, y - .01], [r - .035, y + .01], [r, y + .022]]), ...arc(r - b, h - b, b, 0, H), [0, h]];
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), ease = (a, b, k) => a + (b - a) * k;

let box, cv, gl, pr, U = {}, B = {}, T1, T2, dead = false, slot = null, pick = null, raf = 0, last = 0, seen = true, flagText = "", sharp = 1, cost = 0, still = false;
let yaw = 0, aim = 0, vel = 0, ball = 0, goal = 0, hov = -1, born = 0, clock = 0, level = 0, sel = 0, drag = null, first = true; const lift = Array(N).fill(0), mix = Array(N).fill(0), spin = Array(N).fill(0);
const done = i => !!S.days[i + 1]?.done, face = i => Math.PI / 2 - i * STEP, dark = () => OL.isDark?.();
function init() {
  box = document.createElement("div"); box.className = "tbox"; box.innerHTML = `<canvas role="img"></canvas><p class="tcap"><b></b><span class="mute small">Drag to turn it. Press a step to open that day.</span></p>`; cv = box.firstChild;
  gl = cv.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: false }); if (!gl) { dead = true; return; }
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(pr, 0, "p"); gl.bindAttribLocation(pr, 1, "n"); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
  for (let i = 0, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(pr, i).name; U[u] = gl.getUniformLocation(pr, u); }
  const buf = (k, d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); B[k] = [b, d.length / 6]; };
  buf("drum", lathe(slab(RD, HD, .05, [HD / 2]).map(([x, y]) => [x / RD, y / HD - .5]))); buf("col", lathe(slab(R0, TOP, .07, [1, 2, 3, 4].map(k => TOP * k / 5)), 96)); buf("base", lathe(slab(2.3, .2, .06), 96)); buf("ball", lathe(arc(0, 0, .24, -H, H, 18), 36)); buf("pole", lathe(slab(.035, 1.05, .02), 14));
  const g = []; for (let i = 0; i < 18; i++) for (let j = 0; j < 4; j++) { const q = (a, b) => [a / 18, b / 4 - .5, 0, 0, 0, 1]; g.push(...q(i, j), ...q(i + 1, j), ...q(i + 1, j + 1), ...q(i, j), ...q(i + 1, j + 1), ...q(i, j + 1)); } buf("flag", new Float32Array(g));
  buf("floor", new Float32Array([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => [x, 0, z, 0, 1, 0])));
  T1 = gl.createTexture(); T2 = gl.createTexture(); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  numbers(); document.fonts?.load?.("800 90px Manrope").then(() => { numbers(); flagText = ""; wake(); }, () => { });
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); dead = true; cancelAnimationFrame(raf); raf = 0; slot?.classList.add("none"); });
  cv.addEventListener("pointerdown", e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, l: e.clientX, m: 0 }; vel = 0; cv.setPointerCapture(e.pointerId); wake(); });
  cv.addEventListener("pointermove", e => { if (drag) { const d = e.clientX - drag.l; drag.l = e.clientX; drag.m = Math.max(drag.m, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (drag.m > 5) { yaw -= d * .011; aim = yaw; vel = -d * .011; } } else { const h = hit(e); if (h !== hov) { hov = h; cv.style.cursor = h < 0 ? "grab" : "pointer"; caption(); } } wake(); });
  cv.addEventListener("pointerup", e => { const d = drag; drag = null; if (d && d.m <= 5) { const h = hit(e); if (h >= 0) pick?.(h); } if (!OL.moves()) vel = 0; wake(); }); cv.addEventListener("pointercancel", () => { drag = null; });
  cv.addEventListener("pointerleave", () => { hov = -1; caption(); wake(); });
  new IntersectionObserver(l => { seen = l[l.length - 1].isIntersecting; if (seen) wake(); }).observe(cv); document.addEventListener("visibilitychange", wake); addEventListener("resize", wake);
}
function tex(t, c) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const x = gl.getExtension("EXT_texture_filter_anisotropic"); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
const pen = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = f; return [c, x]; };
function numbers() { const [c, x] = pen(1024, 1024, "800 132px Manrope, sans-serif"); for (let i = 0; i < N; i++) x.fillText(i + 1, (i % 5 + .5) * 204.8, (Math.floor(i / 5) + .54) * 256); tex(T1, c); }
function flag() { const [y, m, d] = S.exam.split("-").map(Number), t = new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); if (t === flagText) return; flagText = t; const [c, x] = pen(512, 256, "800 96px Manrope, sans-serif"); x.font = "700 62px Manrope, sans-serif"; x.fillText("Exam", 256, 74); x.font = "800 104px Manrope, sans-serif"; x.fillText(t, 256, 168); tex(T2, c); }
/* camera: looks slightly down on the whole tower */
let cam = null; function view() {
  const a = cv.clientWidth / cv.clientHeight, pit = .47, fov = .46, hh = 3.72, D = Math.max(hh / Math.tan(fov / 2), 2.62 / Math.tan(fov / 2) / a), mid = 2.56, E = [0, mid + D * Math.sin(pit), D * Math.cos(pit)], f = 1 / Math.tan(fov / 2), n = 1, z = 60, s = Math.sin(pit), c = Math.cos(pit);
  cam = { a, E, f, s, c }; const V = new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, -(c * E[1] - s * E[2]), -(s * E[1] + c * E[2]), 1]), Pm = new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); return mul(Pm, V);
}
const pos = i => { const a = i * STEP + yaw; return [RP * Math.cos(a), Y0 + i * RISE, RP * Math.sin(a)]; };
function hit(e) {
  if (!cam) return -1; const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * 2 - 1) * cam.a / cam.f, y = (1 - (e.clientY - r.top) / r.height * 2) / cam.f, { c, s, E } = cam, d = [x, c * y - s, -s * y - c]; let best = -1, bt = 1e9;
  const tube = (cx, cz, R, lo, hi) => { let t = 1e9; const k = (hi - E[1]) / d[1]; if (k > 0 && Math.hypot(E[0] + d[0] * k - cx, E[2] + d[2] * k - cz) < R) t = k; const ox = E[0] - cx, oz = E[2] - cz, A = d[0] ** 2 + d[2] ** 2, b = ox * d[0] + oz * d[2], q = b * b - A * (ox * ox + oz * oz - R * R); if (q > 0) { const u = (-b - Math.sqrt(q)) / A, h = E[1] + d[1] * u; if (u > 0 && h > lo && h < hi) t = Math.min(t, u); } return t; };
  for (let i = 0; i < N; i++) { const p = pos(i), t = tube(p[0], p[2], RD * 1.05, p[1] - HD / 2, p[1] + HD / 2 + lift[i]); if (t < bt) { bt = t; best = i; } } return tube(0, 0, R0, 0, TOP) < bt ? -1 : best;
}
function caption() { const i = hov >= 0 ? hov : sel; box.querySelector(".tcap b").textContent = `Day ${i + 1}: ${PLAN[i].t}`; const n = PLAN.filter((_, k) => done(k)).length; cv.setAttribute("aria-label", `A tower with 20 steps, one for each study day. ${n} of 20 are done. The same days are in the list below.`); }
function draw(t) {
  const live = OL.moves() && !still, gapMs = t - last, dt = Math.min(.05, (t - last) / 1000 || .016); last = t; clock += live ? dt : 0; raf = 0; if (!slot?.isConnected || !seen || document.hidden || !cv.clientWidth || dead) return;
  const k = live ? 1 - Math.exp(-dt * 9) : 1, near = (a, b) => Math.abs(a - b) < .002; let busy = !!drag;
  if (!drag) { if (Math.abs(vel) > .0005 && live) { yaw += vel * dt * 60; vel *= Math.exp(-dt * 3.2); aim = yaw; busy = true; } else if (!near(yaw, aim)) { yaw = ease(yaw, aim, live ? 1 - Math.exp(-dt * 5) : 1); busy = true; } }
  if (ball !== goal) { const far = Math.abs(goal - ball), v = Math.max(3.4, far * 2.6) * dt, was = ball; ball = live ? ball + Math.sign(goal - ball) * Math.min(v, far) : goal; if (live && Math.sign(Math.round(was) - was) !== Math.sign(Math.round(was) - ball)) lift[Math.round(was)] -= .05; busy = true; }
  let n = 0; for (let i = 0; i < N; i++) { const L = i === hov ? .11 : 0, M = done(i) ? 1 : 0; n += M; if (!near(lift[i], L) || !near(mix[i], M) || spin[i] > .002) busy = true; lift[i] = ease(lift[i], L, k); mix[i] = ease(mix[i], M, k * .8); spin[i] = live ? ease(spin[i], 0, k * .42) : 0; }
  const want = n ? Y0 - .05 + (TOP - Y0 + .05) * n / N : -.1; if (!near(level, want)) { level = ease(level, want, k * .5); busy = true; } if (live) born += dt; else born = 9;
  /* slow computer: draw fewer pixels first, and if that isn't enough, move only after a press */
  if (live && (busy || born < 2) && born > .3 && gapMs < 400) { cost = cost ? cost * .9 + gapMs * .1 : 17; if (cost > 48) { if (sharp > .5) { sharp -= .25; cost = 17; } else if (cost > 75) { still = true; yaw = aim; } } }
  const d = Math.min(2, devicePixelRatio || 1) * sharp, w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  flag(); const D = dark(), M = view(), u3 = (k, v) => gl.uniform3f(U[k], v[0], v[1], v[2]), u1 = (k, v) => gl.uniform1f(U[k], v), YEL = rgb("#ffd84a"), TODO = rgb(D ? "#5d6e84" : "#ffffff"), INK = rgb("#101418");
  gl.uniformMatrix4fv(U.uM, false, M); u3("uE", cam.E); u1("uY", yaw); u1("uT", clock); u1("uG", D ? .5 : 1); u1("uF", 0); u1("uX", 0); u1("uL", 0); u1("uSh", D ? .75 : .34); gl.uniform1i(U.uTx, 0);
  const put = (kind, name, C, A, s = [1, 1, 1]) => { gl.uniform1i(U.uK, kind); u3("uC", C); u3("uS", s); u3("uA", A); const [b, c] = B[name]; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); gl.drawArrays(gl.TRIANGLES, 0, c); };
  gl.depthMask(false); put(4, "floor", [.12, -.02, .05], INK, [3.1, 1, 3.1]); gl.depthMask(true);
  /* the ball sits on, or hops between, two steps */
  const f0 = Math.floor(ball), fr = ball - f0, p0 = pos(f0), p1 = pos(Math.min(N - 1, f0 + 1)), A = ball * STEP + yaw, moving = ball !== goal, rest = live && !moving ? Math.abs(Math.sin(clock * 3.1)) : 0, sq = live && !moving ? 1 - .2 * Math.max(0, 1 - rest * 5) : 1, drop = Math.max(0, 1 - Math.max(0, born - 1.15) * 2.6);
  const by = ease(p0[1] + lift[f0], p1[1], fr) + HD / 2 + .24 * sq + (moving ? Math.sin(fr * Math.PI) * .42 : rest * .2) + drop * drop * 3, bp = [RP * Math.cos(A), by, RP * Math.sin(A)]; u3("uO", [bp[0], by - .24 * sq, bp[2]]);
  put(5, "base", [0, 0, 0], rgb(D ? "#39485a" : "#d3dfef")); u3("uB", YEL); u1("uL", level); put(0, "col", [0, .1, 0], rgb(D ? "#52637a" : "#f4f8ff")); u1("uL", 1);
  gl.bindTexture(gl.TEXTURE_2D, T1); for (let i = 0; i < N; i++) { const q = Math.max(0, Math.min(1, (born - i * .035) * 2.4)), up = (1 - q) ** 3 * 2.2, p = pos(i), x = pos(i + 1); if (q <= 0) continue; u1("uL", i < N - 1 ? 1 : 0); u1("uX", mix[i]); u1("uF", spin[i]); u3("uN", x); u3("uI", D && mix[i] < .5 ? [1, 1, 1] : INK); gl.uniform2f(U.uU, i % 5, Math.floor(i / 5)); put(1, "drum", [p[0], p[1] + lift[i] + up + Math.sin(Math.min(Math.PI, spin[i])) * .5, p[2]], TODO, [RD, HD, RD]); }
  u1("uX", 0); u1("uF", 0); u1("uL", 0); if (born > 1.1) put(2, "ball", bp, rgb("#1768dc"), [2 - sq > 1 ? 1 + (1 - sq) * .5 : 1, sq, 2 - sq > 1 ? 1 + (1 - sq) * .5 : 1]);
  put(6, "pole", [0, TOP + .08, 0], rgb(D ? "#c6d2df" : "#56616d")); gl.bindTexture(gl.TEXTURE_2D, T2); u3("uI", [1, 1, 1]); put(3, "flag", [.03, TOP + .85, 0], rgb("#1768dc"), [1.15, .56, 1]);
  if (live || busy || born < 2) raf = requestAnimationFrame(live && !busy && born > 2 ? () => { raf = requestAnimationFrame(draw); } : draw);
}
function wake() { if (!raf && slot && !dead) raf = requestAnimationFrame(t => { if (t - last > 100) last = t - 16; draw(t); }); }
OL.tower = {
  wake, mount(x, go) { if (dead) { x.classList.add("none"); return; } if (!gl) try { init(); } catch (e) { dead = true; console.warn(e); } if (dead) { x.classList.add("none"); return; } slot = x; pick = go; x.append(box); wake(); },
  /* s: the open day. A day that was just finished turns over once */
  show(s) { if (!gl || dead) return; sel = s; const t = face(s); aim = yaw + Math.atan2(Math.sin(t - yaw), Math.cos(t - yaw)); vel = 0; if (first) { first = false; yaw = aim - (OL.moves() ? 1.1 : 0); ball = s; for (let i = 0; i < N; i++) mix[i] = done(i) ? 1 : 0; } goal = s; caption(); wake(); },
  finish(i) { if (OL.moves()) spin[i] = Math.PI * 2; caption(); wake(); }
};
}
