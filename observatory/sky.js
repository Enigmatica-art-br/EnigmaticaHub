(() => {
'use strict';
const K = [0x5a, 0x13, 0x9c, 0x27, 0xe1];
const D = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(window.SKY), (c, i) => c.charCodeAt(0) ^ K[i % 5])));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const deep = $('deep'), cv = $('sky'), g = cv.getContext('2d');
const elName = $('name');
const MID = 342.5, RIM = 462, ROAM = 400;
const VIEW = 88, VIEW_MIN = 34, VIEW_MAX = 250;      // raio de ceu visivel na luneta
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

let seed = 90721;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- estrelas ---------- */
const stars = D.s.map(([x, y, r], i) => ({ x, y, r, i, fake: i >= D.d, loose: i >= D.d && i < D.d + 2, con: -1, ph: rnd() * 6.28 }));
D.c.forEach((c, ci) => { for (let k = 0; k < c.s[1]; k++) stars[c.s[0] + k].con = ci; });
const key = (a, b) => a < b ? a + '-' + b : b + '-' + a;
const cons = D.c.map(c => {
  const list = stars.slice(c.s[0], c.s[0] + c.s[1]);
  const xs = list.map(s => s.x), ys = list.map(s => s.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
  return { name: c.n, after: c.q, hold: c.q ? 7600 : 5200, label: c.l, x, y, rad: Math.max(...list.map(s => Math.hypot(s.x - x, s.y - y))),
    req: c.r.map(gp => gp.map(p => key(p[0], p[1]))), ok: new Set(c.r.flat().map(p => key(p[0], p[1]))), solved: 0 };
});
const via = new Map(D.c.flatMap(c => c.v.map(v => [key(v[0], v[1]), v[2]])));

/* ---------- linhas e progresso ---------- */
const edges = new Map();
const SAVE = 'sky-lines-3';
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify([...edges.keys()])); } catch (e) {} };
function judge(ci, now, quiet) {
  const c = cons[ci];
  if (c.solved) return;
  const all = c.req.every(gp => gp.some(k => edges.has(k)));
  let extra = false;
  for (const e of edges.values()) {
    if (stars[e.a].con !== ci && stars[e.b].con !== ci) continue;
    const bad = !c.ok.has(e.k);
    if (bad) extra = true;
    if (!e.bad || !bad) e.bad = all && bad ? now : 0;
  }
  if (!all || extra) return;
  c.solved = quiet ? -1e5 : now;
  if (!quiet) reveal(c, now);
}
function addEdge(a, b, now, quiet) {
  const m = via.get(key(a, b));
  if (m !== undefined) { addEdge(a, m, now, quiet); addEdge(m, b, now, quiet); return; }
  const k = key(a, b);
  if (!edges.has(k)) edges.set(k, { k, a, b, t: now, bad: 0 });
}
const judgeBoth = (a, b, now) => { for (const ci of new Set([stars[a].con, stars[b].con])) if (ci >= 0) judge(ci, now); };
function link(a, b) {
  const now = performance.now(), k = key(a, b);
  if (edges.has(k)) edges.delete(k); else addEdge(a, b, now);
  judgeBoth(a, b, now); save();
}
function cut(e) { edges.delete(e.k); judgeBoth(e.a, e.b, performance.now()); save(); }
const locked = i => stars[i].con >= 0 && cons[stars[i].con].solved;
try {
  for (const k of JSON.parse(localStorage.getItem(SAVE) || '[]')) {
    const [a, b] = String(k).split('-').map(Number);
    if (a !== b && stars[a] && stars[b] && !stars[a].fake && !stars[b].fake) addEdge(a, b, -1e5, true);
  }
  cons.forEach((c, i) => judge(i, 0, true));
} catch (e) {}

/* ---------- camera ---------- */
let W = 1, H = 1, dpr = 1, R = 1, far = 1;
const cam = { x: MID, y: MID, s: 1 }, aim = { x: MID, y: MID, view: VIEW };
let push = 0, near = false, lens = 0, show = null, vx = 0, vy = 0;
const aimS = () => near ? R / aim.view : far;
function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = W * dpr; cv.height = H * dpr;
  R = Math.min(W * .478, H * .455);
  far = Math.min(W, H) / (2 * RIM + 22);
  if (W < H) far = Math.min(W / (2 * 432), H / (2 * RIM + 22));
  if (!lens) cam.s = aimS();
  sizeDeep();
}
const toX = x => (x - cam.x) * cam.s + W / 2, toY = y => (y - cam.y) * cam.s + H / 2;
const unX = x => (x - W / 2) / cam.s + cam.x, unY = y => (y - H / 2) / cam.s + cam.y;
function hold() {
  const dx = aim.x - MID, dy = aim.y - MID, d = Math.hypot(dx, dy);
  if (d > ROAM) { aim.x = MID + dx / d * ROAM; aim.y = MID + dy / d * ROAM; }
}
function enter(x, y, view = VIEW) { near = true; aim.x = x; aim.y = y; aim.view = view; push = 0; vx = vy = 0; hold(); }
function leave() { near = false; elName.classList.remove('on'); show = null; aim.x = aim.y = MID; armed = -1; drag = null; vx = vy = 0; }
function reveal(c, now) {
  armed = -1; drag = null; vx = vy = 0;
  aim.x = c.x; aim.y = c.y; aim.view = Math.max(62, c.rad * 1.18 + 8);
  show = { c, until: now + c.hold };
  elName.textContent = c.name.join(' ');
  elName.style.animationName = c.after && !calm ? 'saylong' : ''; elName.style.animationDuration = c.after ? '7.8s' : '';
  if (c.after) {
    const w = document.createElement('span'); w.className = 'after';
    [...c.after].forEach((ch, i) => { const q = document.createElement('i'); q.textContent = ch; q.style.animationDelay = 2.9 + i * .45 + 's'; w.append(q); });
    elName.append(w);
  }
  elName.style.top = (H / 2 + R * .56) + 'px';
  elName.classList.remove('on'); void elName.offsetWidth; elName.classList.add('on');
}
function endShow() { if (show) { show = null; aim.view = Math.min(aim.view, VIEW_MAX); } }

/* ---------- entrada ---------- */
const ptr = new Map();
let armed = -1, drag = null, pinch = 0, squeeze = 0, hover = -1, hoverEdge = null, mouse = null;
function starAt(px, py, touch, from = -1) {
  let best = -1, bd = 1e9;
  for (const s of stars) {
    if (s.fake || s.i === from || locked(s.i)) continue;
    const d = Math.hypot(toX(s.x) - px, toY(s.y) - py);
    if (d < (touch ? 28 : 19) && d < bd) { bd = d; best = s.i; }
  }
  return best;
}
function edgeAt(px, py, touch) {
  let best = null, bd = touch ? 14 : 8;
  for (const e of edges.values()) {
    if (locked(e.a) || locked(e.b)) continue;
    const ax = toX(stars[e.a].x), ay = toY(stars[e.a].y), bx = toX(stars[e.b].x) - ax, by = toY(stars[e.b].y) - ay;
    const t = clamp(((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by), 0, 1);
    const d = Math.hypot(ax + bx * t - px, ay + by * t - py);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
const inLens = (x, y) => Math.hypot(x - W / 2, y - H / 2) < R;
function scaleAt(px, py, view) {
  const s0 = R / aim.view; view = clamp(view, VIEW_MIN, VIEW_MAX); const s1 = R / view;
  aim.x += (px - W / 2) * (1 / s0 - 1 / s1); aim.y += (py - H / 2) * (1 / s0 - 1 / s1);
  aim.view = view; hold();
}
cv.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  mouse = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
  if (!near && ptr.size === 2) { const [a, b] = [...ptr.values()]; enter(unX((a.x + b.x) / 2), unY((a.y + b.y) / 2)); pinch = squeeze = 0; drag = { kind: 'pinch' }; return; }
  if (!near) { drag = { kind: 'pick', x: e.clientX, y: e.clientY }; return; }
  endShow(); vx = vy = 0;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); squeeze = 0; drag = { kind: 'pinch' }; return; }
  const s = inLens(e.clientX, e.clientY) ? starAt(e.clientX, e.clientY, mouse.touch) : -1;
  drag = { kind: s >= 0 ? 'link' : 'pan', from: s, x: e.clientX, y: e.clientY, moved: false, t: e.timeStamp };
});
cv.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId), touch = e.pointerType === 'touch';
  mouse = { x: e.clientX, y: e.clientY, touch };
  if (!p) {
    hover = near && inLens(e.clientX, e.clientY) ? starAt(e.clientX, e.clientY, touch) : -1;
    hoverEdge = near && hover < 0 && armed < 0 ? edgeAt(e.clientX, e.clientY, touch) : null;
    cv.style.cursor = !near ? 'zoom-in' : hover >= 0 || hoverEdge ? 'pointer' : 'grab';
    return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (!drag || !near) return;
  if (drag.kind === 'pinch' && ptr.size === 2) {
    const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    aim.x -= dx / 2 / cam.s; aim.y -= dy / 2 / cam.s;
    if (pinch && d < pinch && aim.view >= VIEW_MAX - .5 && lens > .97) { squeeze += pinch - d; if (squeeze > 90) { leave(); return; } } else if (d > pinch) squeeze = 0;
    if (pinch) scaleAt((a.x + b.x) / 2, (a.y + b.y) / 2, aim.view * pinch / Math.max(d, 1));
    pinch = d; return;
  }
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > (touch ? 9 : 5)) drag.moved = true;
  if (drag.kind === 'pan' && drag.moved) {
    aim.x -= dx / cam.s; aim.y -= dy / cam.s; hold();
    const dt = Math.max(e.timeStamp - drag.t, 4);
    vx = mix(vx, -dx / cam.s / dt, .35); vy = mix(vy, -dy / cam.s / dt, .35); cv.style.cursor = 'grabbing';
  }
  drag.t = e.timeStamp;
  if (drag.kind === 'link') hover = starAt(e.clientX, e.clientY, touch, drag.from);
});
function up(e) {
  if (!ptr.delete(e.pointerId)) return;
  const d = drag, touch = e.pointerType === 'touch';
  if (d && d.kind === 'pinch') { drag = ptr.size ? d : null; pinch = 0; return; }
  drag = null;
  if (!d || e.type === 'pointercancel') { vx = vy = 0; return; }
  if (d.kind === 'pick') { if (!near && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 14) enter(unX(e.clientX), unY(e.clientY)); return; }
  if (d.kind === 'link') {
    vx = vy = 0;
    if (d.moved) { const to = starAt(e.clientX, e.clientY, touch, d.from); armed = -1; if (to >= 0) link(d.from, to); }
    else if (armed === d.from) armed = -1;
    else if (armed >= 0) { const a = armed; armed = d.from; link(a, d.from); if (locked(d.from)) armed = -1; }
    else armed = d.from;
  } else {
    if (e.timeStamp - d.t > 90 || calm) vx = vy = 0;
    if (!d.moved) { vx = vy = 0; if (armed >= 0) armed = -1; else { const l = edgeAt(e.clientX, e.clientY, touch); if (l) cut(l); } }
    cv.style.cursor = 'grab';
  }
  if (touch) { hover = -1; hoverEdge = null; mouse = null; }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { if (!ptr.size) { mouse = null; hover = -1; hoverEdge = null; } });
cv.addEventListener('contextmenu', e => e.preventDefault());
let pushT = 0;
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const dy = e.deltaY * (e.deltaMode === 1 ? 24 : 1);
  if (!near) { if (dy < 0) enter(unX(e.clientX), unY(e.clientY), 190); return; }
  endShow();
  // so sai da luneta se insistir bastante depois de chegar no limite
  if (dy > 0 && aim.view >= VIEW_MAX - .5) { push = (e.timeStamp - pushT > 1500 ? 0 : push) + Math.min(dy, 120); pushT = e.timeStamp; if (push >= 480) leave(); return; }
  push = 0;
  scaleAt(e.clientX, e.clientY, aim.view * Math.exp(clamp(dy, -120, 120) * .0012));
}, { passive: false });
const keys = new Set();
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && near) { if (armed >= 0) armed = -1; else leave(); }
  if (/^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(e.code) && near) { endShow(); keys.add(e.code); e.preventDefault(); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
$('reset').addEventListener('click', () => {
  edges.clear(); cons.forEach(c => { c.solved = 0; }); endShow(); armed = -1; drag = null; hover = -1; hoverEdge = null;
  elName.classList.remove('on'); save();
});
addEventListener('resize', resize);

/* ---------- espaco profundo (WebGL) ---------- */
const gl = deep.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
let neb, pts, blit, tex, fbo, nw = 1, nh = 1, nPts = 0, gs = 1;
function program(vs, fs, attrs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
function initDeep() {
  if (!gl) return;
  neb = program('attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', `
precision highp float;
uniform vec2 res,cam;uniform float s,cut,t;
float h(vec2 p){p=fract(p*vec2(.1031,.1030)+vec2(.13705,.27305));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*1.7);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
const mat2 M=mat2(1.6,1.2,-1.2,1.6);
float f5(vec2 p){float a=.5,v=0.;for(int i=0;i<6;i++){v+=a*n(p);p=M*p+7.3;a*=.5;}return v;}
float f3(vec2 p){float a=.5,v=0.;for(int i=0;i<3;i++){v+=a*n(p);p=M*p+3.1;a*=.5;}return v/.875;}
void main(){
 vec2 d=gl_FragCoord.xy-res*.5;d.y=-d.y;
 if(length(d)>cut){gl_FragColor=vec4(.010,.014,.030,1.);return;}
 vec2 w=(d/s+cam-342.5)/300.;
 vec2 q=w*1.5+40.;
 vec2 k=vec2(f3(q+vec2(0.,t)),f3(q+vec2(5.2,1.3)-t));
 float a=f5(q+1.7*k),b=f5(q*1.9+2.1*k+11.);
 vec2 r=vec2(w.x*.80+w.y*.60,-w.x*.60+w.y*.80);
 float band=exp(-pow((r.y-.10+.34*(k.x-.5))*1.75,2.));
 float gas=smoothstep(.34,.86,a),dust=smoothstep(.42,.72,b);
 vec3 c=vec3(.015,.025,.056);
 c+=vec3(.018,.050,.105)*gas*2.1;
 c+=band*gas*mix(vec3(.06,.15,.27),vec3(.30,.21,.23),smoothstep(.38,.74,k.y))*1.35;
 c+=band*pow(max(a-.38,0.),2.)*vec3(1.15,.82,.60)*1.5;
 c+=vec3(.02,.13,.15)*pow(smoothstep(.45,.85,b),2.)*(1.-band*.6);
 c*=1.-.78*dust*band;
 float l=length(w);
 c*=mix(1.,.45,smoothstep(1.6,2.6,l));
 gl_FragColor=vec4(sqrt(max(c,0.)),1.);
}`, ['a']);
  pts = program(`
attribute vec4 a;attribute vec4 c;
uniform vec2 res,cam;uniform float s,t,px,cut;varying vec4 v;
void main(){
 vec2 p=(a.xy-(cam-342.5)*c.w)*s;
 float on=step(length(p),cut+4.);
 float tw=1.+.32*sin(t*(.6+a.w*1.9)+a.w*70.);
 float z=a.z*px*(.62+.50*sqrt(s));
 float dim=min(1.,z*z/2.2);z=max(z,1.5);
 v=vec4(c.rgb*tw*dim,1.);
 gl_Position=vec4(p.x/res.x*2.,-p.y/res.y*2.,on>0.?0.:9.,1.);gl_PointSize=z*2.6;
}`, `
precision mediump float;varying vec4 v;
void main(){float d=length(gl_PointCoord-.5)*2.;float g=exp(-d*d*7.)+.16*max(0.,1.-d);gl_FragColor=vec4(v.rgb*g,1.);}`, ['a', 'c']);
  blit = program('attribute vec2 a;varying vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}', `
precision highp float;varying vec2 u;uniform sampler2D m;uniform vec2 res;uniform float cut;
void main(){vec2 p=gl_FragCoord.xy;float g=fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));
 vec3 c=length(p-res*.5)>cut?vec3(.010,.014,.030):texture2D(m,u).rgb*texture2D(m,u).rgb;gl_FragColor=vec4(c+(g-.5)/170.,1.);}`, ['a']);
  if (!neb || !pts || !blit) { neb = null; return; }
  tex = gl.createTexture(); fbo = gl.createFramebuffer(); nw = 0;
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); neb.b = quad;
  seed = 4411;
  const N = Math.min(screen.width, screen.height) < 600 ? 13000 : 24000, a = [];
  for (let i = 0; i < N; i++) {
    let x, y;
    if (rnd() < .46) {                               // faixa da via lactea
      const u = (rnd() * 2 - 1) * 1000, w = (rnd() + rnd() + rnd() + rnd() - 2) * 175 + 30;
      x = u * .8 - w * .6; y = u * .6 + w * .8;
    } else { x = (rnd() * 2 - 1) * 980; y = (rnd() * 2 - 1) * 640; }
    const m = Math.pow(rnd(), 9), z = .55 + m * 1.35, b = .30 + .34 * rnd() + m * .3, k = rnd();
    const c = k < .2 ? [1, .80, .62] : k < .5 ? [1, .96, .90] : [.70, .83, 1];
    a.push(x, y, z, rnd(), c[0] * b, c[1] * b, c[2] * b, .80 + .16 * rnd() * (1 - m));
  }
  nPts = N; pts.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pts.b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
}
function sizeDeep() {
  gs = Math.min(dpr, 1.5);
  deep.width = Math.round(W * gs); deep.height = Math.round(H * gs);
}
function drawDeep(now, cut) {
  if (!neb) return;
  const t = calm ? 0 : now / 1000, w = deep.width, h = deep.height;
  const set = q => { gl.useProgram(q.p); gl.uniform2f(q.u.res, w, h); gl.uniform2f(q.u.cam, cam.x, cam.y); gl.uniform1f(q.u.s, cam.s * gs); gl.uniform1f(q.u.cut, cut * gs); };
  gl.disable(gl.BLEND);
  // a nebulosa e macia: calcula em meia resolucao e amplia
  const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (hw !== nw || hh !== nh) {
    nw = hw; nh = hh;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nw, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.viewport(0, 0, nw, nh);
  set(neb); gl.uniform2f(neb.u.res, nw, nh); gl.uniform1f(neb.u.s, cam.s * gs * nw / w); gl.uniform1f(neb.u.cut, cut * gs * .5 + 6); gl.uniform1f(neb.u.t, t * .0035);
  gl.bindBuffer(gl.ARRAY_BUFFER, neb.b); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
  gl.useProgram(blit.p); gl.uniform2f(blit.u.res, w, h); gl.uniform1f(blit.u.cut, cut * gs); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  set(pts); gl.uniform1f(pts.u.t, t); gl.uniform1f(pts.u.px, gs);
  gl.bindBuffer(gl.ARRAY_BUFFER, pts.b); gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
  gl.drawArrays(gl.POINTS, 0, nPts);
}
deep.addEventListener('webglcontextlost', e => { e.preventDefault(); neb = null; });
deep.addEventListener('webglcontextrestored', initDeep);

/* ---------- carta e luneta (2D) ---------- */
const glow = (r, gg, b) => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const q = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of [[0, .95], [.10, .55], [.24, .20], [.5, .06], [1, 0]]) q.addColorStop(p, `rgba(${r},${gg},${b},${a})`);
  x.fillStyle = q; x.fillRect(0, 0, 128, 128); return c;
};
const GLOW = { cold: glow(150, 190, 255), gold: glow(255, 196, 92) };
const coreOf = s => Math.max(.85, s.r * .60 * Math.pow(cam.s, .55));
const FACE = '"IM Fell Double Pica","Palatino Linotype",serif';

function drawGrid() {
  const cx = toX(MID), cy = toY(MID), s = cam.s;
  g.lineCap = 'butt'; g.lineWidth = mix(1, 1.4, lens);
  g.strokeStyle = 'rgba(96,160,214,' + mix(.42, .40, lens) + ')';
  g.setLineDash([1.2, mix(3.8, 6.5, lens)]);
  g.beginPath();
  for (const r of [70, 130, 190, 250, 310, 380, 450]) { g.moveTo(cx + r * s, cy); g.arc(cx, cy, r * s, 0, 6.2832); }
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, r0 = i % 2 ? 130 : i % 6 ? 70 : 14;
    g.moveTo(cx + Math.cos(a) * r0 * s, cy + Math.sin(a) * r0 * s); g.lineTo(cx + Math.cos(a) * 450 * s, cy + Math.sin(a) * 450 * s);
  }
  g.stroke(); g.setLineDash([]);
  g.lineCap = 'butt'; g.lineWidth = 1; g.strokeStyle = 'rgba(150,190,230,.34)';
  g.beginPath();
  g.arc(cx, cy, 450 * s, 0, 6.2832); g.moveTo(cx + RIM * s, cy); g.arc(cx, cy, RIM * s, 0, 6.2832);
  for (let i = 0; i < 360; i += 2) {
    const a = i * Math.PI / 180, r0 = i % 10 ? 456 : 450, c = Math.cos(a), n = Math.sin(a);
    g.moveTo(cx + c * r0 * s, cy + n * r0 * s); g.lineTo(cx + c * RIM * s, cy + n * RIM * s);
  }
  g.stroke();
}
function drawEdge(e, now) {
  const a = stars[e.a], b = stars[e.b], ax = toX(a.x), ay = toY(a.y), bx = toX(b.x), by = toY(b.y);
  const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len, room = len * .28;
  const ga = Math.min(coreOf(a) + mix(2, 5, lens), room), gb = Math.min(coreOf(b) + mix(2, 5, lens), room);
  const p = ease((now - e.t) / 320), end = ga + (len - ga - gb) * p;
  const c = a.con >= 0 && a.con === b.con ? cons[a.con] : null, won = c && c.solved;
  const w = mix(1.05, 1.5, lens);
  g.beginPath(); g.moveTo(ax + ux * ga, ay + uy * ga); g.lineTo(ax + ux * end, ay + uy * end);
  if (won) {
    const f = Math.max(0, 1 - (now - c.solved) / 2600), k = 1 - Math.pow(1 - f, 2);
    g.strokeStyle = `rgba(255,190,84,${.16 + .34 * k})`; g.lineWidth = w * (4 + 5 * k); g.stroke();
    g.strokeStyle = 'rgba(250,216,146,.95)'; g.lineWidth = w * (1 + .6 * k); g.stroke();
  } else if (e.bad) {
    g.strokeStyle = `rgba(232,132,98,${.62 + .3 * Math.sin((now - e.bad) / 260)})`; g.lineWidth = w; g.stroke();
  } else {
    g.strokeStyle = 'rgba(120,170,240,.14)'; g.lineWidth = w * 4; g.stroke();
    g.strokeStyle = hoverEdge === e ? 'rgba(240,170,140,.95)' : 'rgba(216,229,252,.86)'; g.lineWidth = w; g.stroke();
  }
}
function drawStar(s, now) {
  const x = toX(s.x), y = toY(s.y);
  if (x < -60 || y < -60 || x > W + 60 || y > H + 60) return;
  const c = s.con >= 0 ? cons[s.con] : null, won = c && c.solved, bg = s.fake && !s.loose, r = coreOf(s) * (bg ? 1.15 : 1);
  const f = won ? Math.max(0, 1 - (now - c.solved) / 2600) : 0;
  const tw = calm ? 1 : 1 + .13 * Math.sin(now / 640 + s.ph) * Math.sin(now / 1130 + s.ph * 2);
  const q = r * (bg ? 7 : 9.5) * tw * (1 + f * 1.2);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = bg ? .9 : 1;
  g.drawImage(won ? GLOW.gold : GLOW.cold, x - q, y - q, q * 2, q * 2);
  if (s.r > 3 && !s.fake && lens > .02) {
    const L = r * (s.r > 5 ? 6.2 : 4) * tw, sp = g.createLinearGradient(x - L, 0, x + L, 0), sv = g.createLinearGradient(0, y - L, 0, y + L);
    for (const z of [sp, sv]) { z.addColorStop(0, won ? 'rgba(255,214,140,0)' : 'rgba(190,215,255,0)'); z.addColorStop(.5, `rgba(${won ? '255,232,186' : '225,235,255'},${.62 * lens})`); z.addColorStop(1, won ? 'rgba(255,214,140,0)' : 'rgba(190,215,255,0)'); }
    g.fillStyle = sp; g.fillRect(x - L, y - .5, L * 2, 1); g.fillStyle = sv; g.fillRect(x - .5, y - L, 1, L * 2);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = bg ? .95 : 1;
  g.fillStyle = won ? '#ffe2a0' : '#f6f9ff';
  g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); g.globalAlpha = 1;
}
function ring(i, now, strong) {
  const s = stars[i], r = coreOf(s) + 9 + (strong && !calm ? Math.sin(now / 240) * 1.2 : 0);
  g.strokeStyle = strong ? 'rgba(248,216,146,.95)' : 'rgba(214,228,252,.7)'; g.lineWidth = 1.2;
  g.beginPath(); g.arc(toX(s.x), toY(s.y), r, 0, 6.2832); g.stroke();
}
function drawLabels(now) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = clamp(15.5 * cam.s, 11, Math.min(32, R * .11)); g.font = size + 'px ' + FACE;
  if ('letterSpacing' in g) g.letterSpacing = size * .09 + 'px';
  for (const c of cons) {
    if (!c.solved) continue;
    const a = show && show.c === c ? 0 : clamp((now - c.solved - c.hold + 200) / 900, 0, 1);
    if (!a) continue;
    g.globalAlpha = a; g.shadowColor = '#04060d'; g.shadowBlur = 8; g.fillStyle = '#ecc877';
    c.name.forEach((l, i) => g.fillText(i === c.name.length - 1 ? l + c.after : l, toX(c.label[0]), toY(c.label[1]) + (i - (c.name.length - 1) / 2) * size * 1.12));
    g.shadowBlur = 0; g.globalAlpha = 1;
  }
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}
function drawLens(cut) {
  const x = W / 2, y = H / 2;
  g.fillStyle = `rgba(3,4,9,${clamp(lens * 1.6, 0, 1)})`;
  g.beginPath(); g.rect(0, 0, W, H); g.moveTo(x + cut, y); g.arc(x, y, cut, 0, 6.2832, true); g.fill();
  const v = g.createRadialGradient(x, y, cut * .66, x, y, cut);
  v.addColorStop(0, 'rgba(3,4,9,0)'); v.addColorStop(.7, `rgba(3,4,9,${.30 * lens})`); v.addColorStop(1, `rgba(3,4,9,${.92 * lens})`);
  g.fillStyle = v; g.beginPath(); g.arc(x, y, cut + 1, 0, 6.2832); g.fill();
  g.globalAlpha = lens;
  const m = g.createLinearGradient(x - cut, y - cut, x + cut, y + cut);
  m.addColorStop(0, '#8f7a4e'); m.addColorStop(.3, '#4c412c'); m.addColorStop(.55, '#a88f5a'); m.addColorStop(.8, '#3c3424'); m.addColorStop(1, '#7d6a43');
  g.strokeStyle = m; g.lineWidth = 2; g.beginPath(); g.arc(x, y, cut + 1, 0, 6.2832); g.stroke();
  g.lineWidth = 1; g.strokeStyle = 'rgba(190,165,110,.55)'; g.beginPath();
  const turn = Math.atan2(cam.y - MID, cam.x - MID) * .5;   // a escala gira conforme voce anda
  for (let i = 0; i < 180; i++) {
    const a = i * Math.PI / 90 + turn, l = i % 15 ? i % 5 ? 4 : 7 : 12, c = Math.cos(a), n = Math.sin(a);
    g.moveTo(x + c * (cut + 6), y + n * (cut + 6)); g.lineTo(x + c * (cut + 6 + l), y + n * (cut + 6 + l));
  }
  g.stroke();
  // onde a luneta aponta
  const r = W < 641 ? 30 : 44, mx = r + (W < 641 ? 20 : 30), my = mx, k = r / RIM;
  g.strokeStyle = 'rgba(150,180,220,.45)'; g.beginPath(); g.arc(mx, my, r, 0, 6.2832); g.stroke();
  for (const c of cons) if (c.solved) { g.fillStyle = '#ecc877'; g.beginPath(); g.arc(mx + (c.x - MID) * k, my + (c.y - MID) * k, 1.8, 0, 6.2832); g.fill(); }
  g.strokeStyle = '#ecc877'; g.beginPath(); g.arc(mx + (cam.x - MID) * k, my + (cam.y - MID) * k, Math.max(3, R / cam.s * k), 0, 6.2832); g.stroke();
  g.globalAlpha = 1;
}

/* ---------- quadro ---------- */
let prev = performance.now();
function frame(now) {
  const dt = clamp(now - prev, 0, 200); prev = now;
  if (show && now > show.until) { show = null; aim.view = VIEW; }
  if (near) {
    let kx = 0, ky = 0;
    for (const k of keys) { if (k === 'ArrowLeft' || k === 'KeyA') kx--; if (k === 'ArrowRight' || k === 'KeyD') kx++; if (k === 'ArrowUp' || k === 'KeyW') ky--; if (k === 'ArrowDown' || k === 'KeyS') ky++; }
    aim.x += kx * dt * aim.view * .0011; aim.y += ky * dt * aim.view * .0011;
    if (drag && drag.kind === 'link' && drag.moved && mouse && hover < 0) {   // puxar linha ate a borda anda junto
      const dx = mouse.x - W / 2, dy = mouse.y - H / 2, d = Math.hypot(dx, dy), p = clamp((d / R - .87) / .13, 0, 1);
      if (p) { aim.x += dx / d * p * dt * aim.view * .0011; aim.y += dy / d * p * dt * aim.view * .0011; }
    }
    if (!drag && (vx || vy)) { aim.x += vx * dt; aim.y += vy * dt; const q = Math.exp(-dt / 260); vx *= q; vy *= q; if (Math.hypot(vx, vy) < .0004) vx = vy = 0; }
    hold();
  }
  const slow = show || lens < .97 && near || !near, q = calm ? 1 : 1 - Math.exp(-dt / (slow ? 300 : 55));
  cam.s = Math.exp(mix(Math.log(cam.s), Math.log(aimS()), q));
  cam.x = mix(cam.x, aim.x, q); cam.y = mix(cam.y, aim.y, q);
  lens = calm ? +near : mix(lens, +near, 1 - Math.exp(-dt / 230)); if (Math.abs(lens - +near) < .003) lens = +near;
  const cut = lens ? mix(Math.hypot(W, H) / 2 + 30, R, lens) : 1e5;

  drawDeep(now, cut);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  if (!neb) { g.fillStyle = '#070b18'; g.fillRect(0, 0, W, H); }
  g.save();
  if (lens) { g.beginPath(); g.arc(W / 2, H / 2, cut, 0, 6.2832); g.clip(); }
  drawGrid();
  for (const e of edges.values()) drawEdge(e, now);
  const from = drag && drag.kind === 'link' && drag.moved ? drag.from : armed;
  if (near && from >= 0 && mouse) {
    const a = stars[from], ax = toX(a.x), ay = toY(a.y), to = hover >= 0 && hover !== from ? stars[hover] : null;
    const bx = to ? toX(to.x) : mouse.x, by = to ? toY(to.y) : mouse.y, l = Math.hypot(bx - ax, by - ay), r = coreOf(a) + 10;
    if (l > r) {
      g.strokeStyle = 'rgba(248,216,146,.9)'; g.lineWidth = 1.4; g.setLineDash(to ? [] : [5, 6]);
      g.beginPath(); g.moveTo(ax + (bx - ax) * r / l, ay + (by - ay) * r / l); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
    }
  }
  for (const s of stars) drawStar(s, now);
  if (near) { if (hover >= 0 && !locked(hover)) ring(hover, now, false); if (from >= 0) ring(from, now, true); }
  drawLabels(now);
  g.restore();
  if (lens) drawLens(cut);
  else if (mouse && !mouse.touch) {
    g.strokeStyle = 'rgba(236,200,119,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(mouse.x, mouse.y, VIEW * cam.s, 0, 6.2832); g.stroke();
  }
  requestAnimationFrame(frame);
}
initDeep(); resize();
if (document.fonts) document.fonts.load('20px "IM Fell Double Pica"', 'ÓÊÔÃ').catch(() => {});
requestAnimationFrame(t => { prev = t; frame(t); document.body.classList.add('ready'); });
})();
