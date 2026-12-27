import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { W, H, ROLES, SPECIALS, COLORS, MAPS, ARMY } from './data.js';
import * as G from './rules.js';
import { act, queue } from './ai.js';
import { A, load, texturesReady, plastic, buildProp, canvasTex } from './models.js';
import { buildRoom, lightRoom } from './room.js';
import { Post, QUALITY } from './render.js';
import { FX } from './fx.js';
import { sfx, sound, unlock } from './audio.js';

const $ = s => document.querySelector(s), el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('peloton.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('peloton.' + k) : localStorage.setItem('peloton.' + k, JSON.stringify(v)); } catch { /* geen opslag beschikbaar */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const opts = { mode: 'cpu', level: 'normaal', map: 'kleed', c0: 'groen', c1: 'zand', ...store.get('opts', {}) };
const prefs = { sound: true, quality: null, fast: false, ...store.get('prefs', {}) }; sound.on = prefs.sound;

// ---------- wereld
const canvas = $('#view'), renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .5, 220), ctl = new OrbitControls(cam, canvas), post = new Post(renderer);
ctl.enableDamping = true; ctl.dampingFactor = .09; ctl.minPolarAngle = .22; ctl.maxPolarAngle = 1.43; ctl.minDistance = 6; ctl.maxDistance = 34; ctl.zoomSpeed = .8; ctl.rotateSpeed = .7; ctl.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN }; ctl.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
let quality = prefs.quality ?? (matchMedia('(pointer: coarse)').matches ? 1 : 2), room, lights, propsG, fx, S = null, view = new Map(), mats = [], busy = false, screen = 'load', token = 0;
const wx = x => x - (W - 1) / 2, wz = y => y - (H - 1) / 2, top = (x, y) => S ? G.at(S, x, y).h : 0;
const world = { ground(x, z) { const a = Math.round(x + (W - 1) / 2), b = Math.round(z + (H - 1) / 2); return S && G.inside(a, b) ? G.at(S, a, b).h : 0; }, clack: v => sfx.clack(v) };
let dirty = 3; const shadows = (n = 2) => { dirty = Math.max(dirty, n); };

// ---------- animatie
const tweens = new Set(); let speed = 1;
const tween = (d, f, ease = k => k) => new Promise(r => tweens.add({ t: 0, d: Math.max(.001, d), f, ease, r }));
const sleep = d => tween(d, () => {}), eo = k => 1 - (1 - k) ** 3, eio = k => k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
let camMove = null;
function flyTo(target, { az, pol, dist, d = .9 } = {}) {
  const o = cam.position.clone().sub(ctl.target), s0 = new T.Spherical().setFromVector3(o), t0 = ctl.target.clone(), s1 = s0.clone(); if (az !== undefined) { let da = (az - s0.theta) % (Math.PI * 2); if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; s1.theta = s0.theta + da; } if (pol !== undefined) s1.phi = pol; if (dist !== undefined) s1.radius = dist;
  if (calm) d = .01; camMove = { t: 0, d, f: k => { ctl.target.lerpVectors(t0, target, k); const s = new T.Spherical(T.MathUtils.lerp(s0.radius, s1.radius, k), T.MathUtils.lerp(s0.phi, s1.phi, k), T.MathUtils.lerp(s0.theta, s1.theta, k)); cam.position.setFromSpherical(s).add(ctl.target); } };
}
const follow = u => { const p = new T.Vector3(wx(u.x) * .6, 0, wz(u.y) * .6); if (p.distanceTo(ctl.target) > 1.2) flyTo(p, { d: .6 }); };
ctl.addEventListener('start', () => { camMove = null; });

// ---------- plek opbouwen
let builtMap = null;
function buildMapView(id) {
  if (builtMap !== id) {
    if (room) { scene.remove(room.g); room.g.traverse(o => { if (o.isMesh && !o.userData.keep) o.geometry.dispose?.(); }); } if (lights) { scene.remove(lights.L); lights.key.shadow.map?.dispose(); }
    room = buildRoom(id); scene.add(room.g); lights = lightRoom(scene, id, QUALITY[quality].shadow); const g = lights.grade; post.grade.exposure = g.exposure; post.grade.sat = g.sat; post.grade.lift = g.lift; post.grade.vig = g.vig; post.grade.tint.setRGB(...g.tint); builtMap = id;
  }
  if (propsG) scene.remove(propsG); propsG = new T.Group(); for (const p of S.props) if (!S.broken.includes(p.id)) propsG.add(buildProp(p, id)); scene.add(propsG); shadows(4); texturesReady().then(() => shadows(4));
}
function pose(v) {
  const u = v.u, n = ROLES[u.role].mesh, name = u.def && A.sold[n + '_d'] ? n + '_d' : n; if (v.mesh.geometry !== A.sold[name]) v.mesh.geometry = A.sold[name]; v.bags.visible = u.def && !u.dead;
}
function spawn() {
  for (const v of view.values()) { scene.remove(v.g); v.tag.remove(); } view.clear(); mats = [plastic(COLORS[S.opts.c0].hex), plastic(COLORS[S.opts.c1].hex)];
  for (const u of S.units) {
    const g = new T.Group(), body = new T.Group(), R = ROLES[u.role], m = new T.Mesh(A.sold[R.mesh], mats[u.team]); m.scale.setScalar(R.scale); m.castShadow = m.receiveShadow = true; m.position.y = .06 * R.scale; if (u.role === 'sniper') m.position.z = .06; body.add(m);
    const bags = new T.Mesh(A.sold.sandbags, mats[u.team]); bags.scale.setScalar(.72); bags.castShadow = bags.receiveShadow = true; bags.position.z = -.12; bags.visible = false; g.add(body, bags); g.position.set(wx(u.x), top(u.x, u.y), wz(u.y)); g.rotation.y = u.team ? -Math.PI / 2 : Math.PI / 2; g.userData.id = u.id; m.userData.id = u.id; scene.add(g);
    const tag = el('div', 'tag'); tag.style.setProperty('--c', COLORS[u.team ? S.opts.c1 : S.opts.c0].ui); $('#tags').append(tag); const v = { u, g, body, mesh: m, bags, tag, hp: u.hp }; view.set(u.id, v); pose(v); if (u.dead) layAside(v, true); drawTag(v);
  } shadows(3);
}
function drawTag(v) { const u = v.u, R = ROLES[u.role]; v.tag.innerHTML = `<b>${Array.from({ length: R.hp }, (_, i) => `<i${i < v.hp ? '' : ' class="o"'}></i>`).join('')}</b>${u.marked ? '<em>gemarkeerd</em>' : ''}${u.watch ? '<em>op wacht</em>' : ''}`; v.tag.classList.toggle('gone', v.hp <= 0); v.tag.dataset.state = u.marked ? 'mark' : ''; }
const fallen = [0, 0];
function layAside(v, now) { const i = fallen[v.u.team]++, side = v.u.team ? 1 : -1, x = side * (3.6 + (i % 4) * 1.15) * (S.map === 'nacht' ? -1 : 1), z = 6.1 + (i / 4 | 0) * .9, y = 0; const put = k => { v.g.position.set(x, y + .2, z); v.g.rotation.set(-Math.PI / 2, 0, i * 1.7, 'YXZ'); v.body.rotation.set(0, 0, 0); }; if (now) { put(); return; } return { x, y: .2, z, r: i * 1.7 }; }

// ---------- vakmarkeringen
const TILE = 160, mk = (draw) => canvasTex(128, 128, (c, S) => draw(c, S));
const tileMap = mk((c, S) => { c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.roundRect(9, 9, S - 18, S - 18, 20); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke(); });
const ringMap = canvasTex(256, 256, (c, S) => { c.strokeStyle = '#fff'; c.lineWidth = 17; c.beginPath(); c.arc(S / 2, S / 2, 100, 0, 7); c.stroke(); c.globalAlpha = .25; c.fillStyle = '#fff'; c.fill(); });
const aimMap = canvasTex(256, 256, (c, S) => { c.strokeStyle = '#fff'; c.lineWidth = 18; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(128, 128, 98, i * Math.PI / 2 + .3, i * Math.PI / 2 + 1.27); c.stroke(); c.beginPath(); c.moveTo(128 + Math.cos(i * Math.PI / 2) * 72, 128 + Math.sin(i * Math.PI / 2) * 72); c.lineTo(128 + Math.cos(i * Math.PI / 2) * 118, 128 + Math.sin(i * Math.PI / 2) * 118); c.stroke(); } });
const ov = (map, n) => { const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; };
const tilesO = ov(tileMap, TILE), rings = ov(ringMap, 24), aims = ov(aimMap, 24), o3 = new T.Object3D(), col = new T.Color();
function put(m, x, y, c, s = 1, lift = .035, power = 1.6) { const i = m.count++; o3.position.set(wx(x), top(x, y) + lift, wz(y)); o3.scale.setScalar(s); o3.rotation.set(0, 0, 0); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); m.setColorAt(i, col.set(c).multiplyScalar(power)); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
const pathM = new T.InstancedMesh(new T.CircleGeometry(.09, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color('#fff').multiplyScalar(2.2), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }), 60); pathM.count = 0; pathM.frustumCulled = false; pathM.renderOrder = 3; scene.add(pathM);

// ---------- bediening
let sel = null, aim = null, mode = null, reachM = null, hover = null, undo = null, idle = null;
const mine = u => u && u.team === S.turn && !u.dead && human(S.turn), human = t => S.opts.mode === 'duo' || t === 0;
function select(u, quiet) { sel = u; aim = null; mode = null; if (u && !quiet) sfx.pick(); refresh(); }
function refresh() {
  tilesO.count = rings.count = aims.count = pathM.count = 0; reachM = null; const gfx = COLORS[S.turn ? S.opts.c1 : S.opts.c0];
  for (const k of S.strikes) for (let y = k.y - 1; y <= k.y + 1; y++) for (let x = k.x - 1; x <= k.x + 1; x++) if (G.inside(x, y) && !G.at(S, x, y).ob) put(tilesO, x, y, '#ff5a2a', .9, .03, 1.3);
  if (screen === 'play' && !busy && human(S.turn)) {
    for (const u of G.alive(S, S.turn)) if (u !== sel && !G.spent(u)) put(rings, u.x, u.y, '#ffffff', .86, .03, .75);
    if (sel) {
      put(rings, sel.x, sel.y, '#ffd23f', 1.12, .045, 2.2); const sp = ROLES[sel.role].special;
      if (mode === 'special') { const D = SPECIALS[sp]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (G.specialOk(S, sel, x, y)) D.tile ? !G.at(S, x, y).ob && put(tilesO, x, y, '#ff9a3d', .84, .035, 1) : put(aims, x, y, D.ally ? '#7dffb0' : '#ffd23f', 1.1, .05, 2); }
      else {
        if (!sel.moved) { reachM = G.reach(S, sel); for (const k of reachM.keys()) put(tilesO, k % W, k / W | 0, '#8fd6ff', .9, .035, 1.5); }
        if (G.canAttack(S, sel)) for (const t of G.targets(S, sel)) put(aims, t.x, t.y, t === aim ? '#ffffff' : '#ff4a35', t === aim ? 1.3 : 1.08, .05, 2.2);
      }
      drawHover();
    }
  }
  hud();
}
function drawHover() {
  pathM.count = 0; const n = tilesO.userData.base ?? null; if (!hover || !sel) return; const [x, y] = hover;
  if (mode === 'special' && SPECIALS[ROLES[sel.role].special].tile) { if (G.specialOk(S, sel, x, y)) for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (G.inside(a, b)) dot(a, b, 2.6); }
  else if (reachM?.has(y * W + x)) { let px = sel.x, py = sel.y; for (const [a, b] of reachM.path(y * W + x)) { dot((px + a) / 2, (py + b) / 2, .7, Math.max(top(px, py), top(a, b))); dot(a, b, a === x && b === y ? 2.4 : 1.1); px = a; py = b; } }
}
function dot(x, y, s, h = top(Math.round(x), Math.round(y))) { o3.position.set(wx(x), h + .05, wz(y)); o3.scale.setScalar(s); o3.rotation.set(0, 0, 0); o3.updateMatrix(); pathM.setMatrixAt(pathM.count++, o3.matrix); pathM.instanceMatrix.needsUpdate = true; }

const ray = new T.Raycaster(), mp = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitP = new T.Vector3();
function pick(e) {
  const r = canvas.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mp, cam); let best = null;
  for (const v of view.values()) if (!v.u.dead) { const c = v.g.position, low = v.u.role === 'sniper', b = new T.Box3(new T.Vector3(c.x - .42, c.y, c.z - .42), new T.Vector3(c.x + .42, c.y + (low ? .6 : 1.5), c.z + .42)), p = ray.ray.intersectBox(b, hitP); if (p) { const d = p.distanceTo(cam.position); if (!best || d < best.d) best = { d, u: v.u }; } }
  let tile = null, td = 1e9; for (const h of [...new Set(S.cell.map(c => c.h))]) { plane.constant = -h; if (ray.ray.intersectPlane(plane, hitP)) { const x = Math.round(hitP.x + (W - 1) / 2), y = Math.round(hitP.z + (H - 1) / 2), d = hitP.distanceTo(cam.position); if (G.inside(x, y) && G.at(S, x, y).h === h && d < td) { tile = [x, y]; td = d; } } }
  return { u: best?.u ?? (tile && G.unitAt(S, ...tile)) ?? null, tile: best ? [best.u.x, best.u.y] : tile };
}
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, performance.now()]; unlock(); });
canvas.addEventListener('pointermove', e => { if (screen !== 'play' || !S || e.buttons) return; const p = pick(e), k = p.tile && p.tile.join(); if (k !== (hover && hover.join())) { hover = p.tile; drawHover(); } tip(p, e); canvas.style.cursor = p.u || (p.tile && reachM?.has(p.tile[1] * W + p.tile[0])) ? 'pointer' : ''; });
canvas.addEventListener('pointerleave', () => { hover = null; drawHover(); $('#tip').hidden = true; });
canvas.addEventListener('pointerup', e => { if (!down || e.button > 0) return; const m = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (m > 7 || screen !== 'play' || busy || !human(S.turn)) return; tap(pick(e)); });
function tap({ u, tile }) {
  if (sel && mode === 'special') { if (tile && G.specialOk(S, sel, ...tile)) return go(() => G.doSpecial(S, sel, ...tile)); mode = null; refresh(); return; }
  if (mine(u)) return u === sel ? select(null) : select(u);
  if (u && sel && G.canAttack(S, sel) && G.odds(S, sel, u).ok) { if (aim === u) return shoot(); aim = u; sfx.mark(); face(sel, u); refresh(); return; }
  if (u && sel) { const w = !G.canAttack(S, sel) ? (sel.acted ? 'Dit soldaatje heeft al gehandeld' : ROLES[sel.role].steady && sel.moved ? 'De scherpschutter kan niet schieten na het lopen' : 'De bazooka moet nog herladen') : G.odds(S, sel, u).why; toast(w); return; }
  if (tile && sel && reachM?.has(tile[1] * W + tile[0])) { const path = reachM.path(tile[1] * W + tile[0]), old = { id: sel.id, x: sel.x, y: sel.y }; return go(() => { const ev = G.doMove(S, sel, path); undo = ev.every(e => e.e === 'step') ? old : null; return ev; }, true); }
  select(null, true);
}
const shoot = () => { const t = aim; if (sel && t) go(() => G.doAttack(S, sel, t)); };
async function go(f, keep) { if (busy) return; const my = token; if (!keep) undo = null; busy = true; aim = null; mode = null; const ev = f(); refresh(); await play(ev); if (my !== token) return; busy = false; save(); if (S.winner !== null) return; if (sel && (sel.dead || G.spent(sel))) { const n = next(sel); sel = n && human(S.turn) ? n : null; } refresh(); if (!G.alive(S, S.turn).some(u => !G.spent(u))) toast('Iedereen is klaar. Beëindig je beurt.'); }
const next = (from) => { const l = G.alive(S, S.turn).filter(u => !G.spent(u)); if (!l.length) return null; const i = from ? l.findIndex(u => u.id > from.id) : 0; return l[i < 0 ? 0 : i]; };
function act1(a) {
  if (!sel || busy) return; sfx.ui();
  if (a === 'fire') { if (aim) return shoot(); const t = G.canAttack(S, sel) ? G.targets(S, sel).sort((p, q) => G.odds(S, sel, q).p - G.odds(S, sel, p).p)[0] : null; if (t) { aim = t; face(sel, t); refresh(); } else toast('Geen vijand in bereik'); }
  if (a === 'def' && !sel.acted) go(() => G.doDefend(S, sel)); if (a === 'watch' && G.canAttack(S, sel)) go(() => G.doWatch(S, sel));
  if (a === 'special' && !sel.acted && !sel.cd) { mode = mode === 'special' ? null : 'special'; aim = null; refresh(); if (mode && !aims.count && !tilesO.count) { mode = null; toast(ROLES[sel.role].special === 'order' ? 'Niemand in de buurt die een bevel nodig heeft' : ROLES[sel.role].special === 'heal' ? 'Geen gewonde teamgenoot naast je' : 'Geen doel in bereik'); refresh(); } }
  if (a === 'undo' && undo) { const u = S.units[undo.id]; u.x = undo.x; u.y = undo.y; u.moved = false; undo = null; const v = view.get(u.id); v.g.position.set(wx(u.x), top(u.x, u.y), wz(u.y)); shadows(3); sel = u; refresh(); save(); }
}
async function finishTurn() { if (busy || screen !== 'play' || !human(S.turn)) return; const my = token; busy = true; undo = null; sel = aim = mode = null; refresh(); await play(G.endTurn(S)); if (my !== token) return; busy = false; save(); if (S.winner !== null) return; startTurn(); }
async function startTurn() {
  if (S.winner !== null) return; const my = token;
  if (human(S.turn)) { if (S.opts.mode === 'duo') { busy = true; await handover(); if (my !== token) return; busy = false; } home(.9); sel = next(); refresh(); return; }
  busy = true; refresh(); await sleep(.35);
  for (const id of queue(S, S.turn)) { if (my !== token) return; const u = S.units[id]; if (u.dead) continue; await act(S, id, async ev => { if (my !== token || !ev.length) return; follow(u); hud(); await play(ev); await sleep(.12); }); if (S.winner !== null || my !== token) return; }
  await play(G.endTurn(S)); if (my !== token) return; busy = false; save(); startTurn();
}
const home = (d = 1) => { const wide = cam.aspect > 1.05; flyTo(new T.Vector3(wide ? 0 : (S.turn && S.opts.mode === 'duo' ? 1 : -1), 0, wide ? .3 : 0), { az: S.opts.mode === 'duo' && S.turn ? (wide ? .62 : Math.PI / 2 - .1) : (wide ? -.62 : -Math.PI / 2 + .1), pol: wide ? .93 : .78, dist: wide ? 20.4 : Math.min(33, Math.max(23.5, 14.5 / Math.max(.42, cam.aspect) + 1)), d }); };
function handover() { return new Promise(r => { const n = COLORS[S.turn ? S.opts.c1 : S.opts.c0]; const d = $('#swap'); d.querySelector('h2').textContent = `Leger ${n.name.toLowerCase()} is aan zet`; d.style.setProperty('--team', n.ui); d.hidden = false; const b = d.querySelector('button'); b.focus(); b.onclick = () => { d.hidden = true; sfx.ui(); r(); }; }); }

// ---------- gebeurtenissen afspelen
const pos = (u, h = .9) => { const g = view.get(u.id).g.position; return new T.Vector3(g.x, g.y + (u.role === 'sniper' ? .4 : h), g.z); };
function face(u, t, d = .16) { const v = view.get(u.id), a = Math.atan2(wx(t.x) - v.g.position.x, wz(t.y) - v.g.position.z), r0 = v.g.rotation.y; let da = (a - r0) % (Math.PI * 2); if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; if (Math.abs(da) < .02) return Promise.resolve(); return tween(d, k => { v.g.rotation.y = r0 + da * k; shadows(); }, eio); }
function float(p, text, c = '') { const e = el('div', 'float ' + c); e.textContent = text; $('#tags').append(e); floats.push({ e, p: p.clone(), t: 0 }); } const floats = [];
const muzzle = v => { const u = v.u, a = v.g.rotation.y, R = { rifle: [.62, 1.2], charge: [.72, .82], officer: [.62, 1.15], sniper: [1.0, .33], bazooka: [.6, .9] }[u.role] || [.4, .9]; return new T.Vector3(v.g.position.x + Math.sin(a) * R[0], v.g.position.y + R[1] * (u.def && u.role !== 'sniper' && u.role !== 'bazooka' ? .72 : 1), v.g.position.z + Math.cos(a) * R[0]); };
async function play(ev) {
  const my = token; let pend = [];
  for (const e of ev) {
    if (my !== token) return; const v = e.id !== undefined ? view.get(e.id) : null, u = v?.u;
    switch (e.e) {
      case 'step': {
        pose(v); drawTag(v); const p0 = v.g.position.clone(), p1 = new T.Vector3(wx(e.x), top(e.x, e.y), wz(e.y)), a = Math.atan2(p1.x - p0.x, p1.z - p0.z), r0 = v.g.rotation.y; let da = (a - r0) % (Math.PI * 2); if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; const s = v.hop = -(v.hop || 1);
        await tween(.2, k => { v.g.position.lerpVectors(p0, p1, k); v.g.position.y = T.MathUtils.lerp(p0.y, p1.y, k) + Math.sin(k * Math.PI) * (.3 + Math.max(0, p1.y - p0.y) * .5); v.g.rotation.y = r0 + da * Math.min(1, k * 1.8); v.body.rotation.z = Math.sin(k * Math.PI) * .13 * s; v.body.rotation.x = Math.sin(k * Math.PI) * .1; shadows(); }); v.body.rotation.set(0, 0, 0); sfx.step(); break;
      }
      case 'aim': await face(u, e); break;
      case 'react': toast(`${ROLES[u.role].name} stond op wacht!`); await sleep(.15); drawTag(v); break;
      case 'shot': {
        const t = view.get(e.target); await face(u, { x: t.g.position.x + (W - 1) / 2, y: t.g.position.z + (H - 1) / 2 }, .12); const n = u.role === 'charge' ? 4 : u.role === 'rifle' ? 3 : 1;
        for (let i = 0; i < n; i++) { const m = muzzle(v), q = pos(t.u, .85); if (!e.hit || i < n - 1 && Math.random() < .4) q.add(new T.Vector3((Math.random() - .5) * 1.3, .25 + Math.random() * .5, (Math.random() - .5) * 1.3)).add(q.clone().sub(m).setY(0).normalize().multiplyScalar(1.6)); u.role === 'sniper' ? sfx.snipe() : sfx.shot(); fx.flash(m, .7); fx.puff(m, 2, .4, '#f3efe6', .5, .4); fx.pellet.visible = true; tween(.12, k => { v.body.rotation.x = -.13 * Math.sin(k * Math.PI); shadows(); }); await tween(Math.min(.16, m.distanceTo(q) * .014 + .03), k => fx.pellet.position.lerpVectors(m, q, k)); fx.pellet.visible = false; if (n > 1) await sleep(.05); }
        if (!e.hit) { sfx.miss(); float(pos(t.u, 1.6), 'Mis'); await sleep(.25); } break;
      }
      case 'rocket': {
        const m = muzzle(v), q = new T.Vector3(wx(e.x), top(e.x, e.y) + .35, wz(e.y)), L = m.distanceTo(q); fx.flash(m, 1); fx.puff(new T.Vector3(2 * v.g.position.x - m.x, m.y, 2 * v.g.position.z - m.z), 8, .8, '#efe9dd', .5, 1.4); sfx.rocket(); fx.rocket.visible = true; const last = m.clone(); tween(.3, k => { v.body.rotation.x = -.16 * Math.sin(k * Math.PI); shadows(); });
        await tween(L * .055 + .12, k => { const p = fx.rocket.position; p.lerpVectors(m, q, k); p.y += Math.sin(k * Math.PI) * L * .06; fx.rocket.lookAt(p.clone().multiplyScalar(2).sub(last)); last.copy(p); if (Math.random() < .7) fx.puff(p, 1, .3, '#efe9dd', .1, .2); shadows(); }); fx.rocket.visible = false; fx.boom(q); sfx.boom(); fx.burst(q, 18, 'mix', 4, .09); if (!e.hit) float(q.clone().setY(q.y + 1.3), 'Mis'); await sleep(.12); break;
      }
      case 'hurt': { v.hp = e.hp; drawTag(v); sfx.hit(); const c = COLORS[u.team ? S.opts.c1 : S.opts.c0].hex; fx.burst(pos(u, .8), 9, c, 2.4, .055); float(pos(u, 1.6), '−' + e.n, 'dmg'); if (e.hp > 0) pend.push(tween(.4, k => { v.body.rotation.z = Math.sin(k * 22) * .2 * (1 - k); shadows(); })); else await sleep(.05); break; }
      case 'die': pend.push(die(v)); break;
      case 'break': { const o = propsG.children.find(c => c.userData.prop.id === e.prop); if (!o) break; const p = o.position.clone(); p.y += .4; fx.burst(p, 26, S.props[e.prop].k === 'domino' ? '#f4eee0' : 'mix', 4.4, .14); propsG.remove(o); shadows(4); break; }
      case 'defend': { pose(v); drawTag(v); sfx.shield(); v.bags.scale.set(.72, .01, .72); fx.puff(v.g.position.clone(), 5, .5, '#e8dcc4', .3, 1.2); await tween(.26, k => { v.bags.scale.set(.72, .72 * (k + Math.sin(k * Math.PI) * .25), .72); v.body.scale.set(1 + .1 * Math.sin(k * Math.PI), 1 - .14 * Math.sin(k * Math.PI), 1 + .1 * Math.sin(k * Math.PI)); shadows(); }, eo); break; }
      case 'watch': drawTag(v); sfx.watch(); float(pos(u, 1.6), 'Op wacht', 'good'); await tween(.3, k => { v.g.position.y = top(u.x, u.y) + Math.sin(k * Math.PI) * .14; shadows(); }); break;
      case 'order': { sfx.order(); const t = view.get(e.target); pose(t); drawTag(t); float(pos(t.u, 1.6), 'Voorwaarts!', 'good'); await tween(.45, k => { t.g.position.y = top(t.u.x, t.u.y) + Math.abs(Math.sin(k * Math.PI * 2)) * .25; shadows(); }); break; }
      case 'mark': { sfx.mark(); const t = view.get(e.target); drawTag(t); float(pos(t.u, 1.6), 'Gemarkeerd', 'dmg'); await sleep(.4); break; }
      case 'heal': { sfx.heal(); const t = view.get(e.target); t.hp = e.hp; drawTag(t); float(pos(t.u, 1.6), '+' + e.n, 'good'); fx.puff(pos(t.u, .7), 6, .5, '#c9ffd8', .9, .7); await sleep(.45); break; }
      case 'call': sfx.radio(); refresh(); float(new T.Vector3(wx(e.x), top(e.x, e.y) + 1, wz(e.y)), 'Knikkers onderweg', 'dmg'); await sleep(.6); break;
      case 'marbles': { flyTo(new T.Vector3(wx(e.x) * .7, 0, wz(e.y) * .7), { d: .4 }); await sleep(.3); refresh(); let first; const hit = new Promise(r => first = r); setTimeout(() => first(), 1800); for (let i = 0; i < 9; i++) fx.drop(wx(e.x) + (i % 3 - 1) * .8 + (Math.random() - .5) * .4, wz(e.y) + ((i / 3 | 0) - 1) * .8 + (Math.random() - .5) * .4, 0, .24 + Math.random() * .18, () => { if (i === 4) { fx.boom(new T.Vector3(wx(e.x), top(e.x, e.y) + .2, wz(e.y)), .9); sfx.boom(); } first(); }); await hit; await sleep(.12); break; }
      case 'turn': { banner(e); sfx.turn(); for (const w of view.values()) if (!w.u.dead) drawTag(w); hud(); await sleep(.75); break; }
      case 'ready': await Promise.all(pend); pend = []; for (const w of view.values()) if (!w.u.dead) { const was = w.bags.visible; pose(w); drawTag(w); if (was !== w.bags.visible) shadows(3); } break;
      case 'win': await Promise.all(pend); pend = []; await sleep(.5); if (my === token) finish(e.team); return;
    }
  }
  await Promise.all(pend); hud();
}
async function die(v) {
  const u = v.u; v.bags.visible = false; v.tag.classList.add('gone'); const a = Math.random() * 6.28, dx = Math.cos(a) * .3, dz = Math.sin(a) * .3, p0 = v.g.position.clone(), ax = new T.Vector3(Math.cos(a), 0, -Math.sin(a)); sfx.fall();
  await tween(.55, k => { const f = Math.min(1, k * 1.5), ang = Math.PI / 2 * (f < 1 ? f * f : 1 - Math.sin((k - .667) * 9.4) * .12 * (1 - k)); v.body.rotation.x = -ang; v.g.position.set(p0.x + dx * k, p0.y + Math.sin(Math.min(1, k * 1.5) * Math.PI) * .35 + .12 * f, p0.z + dz * k); shadows(); }); fx.puff(v.g.position.clone(), 5, .5, '#e8dcc4', .3, 1); await sleep(.25);
  const to = layAside(v), q0 = v.g.position.clone(), r0 = v.g.rotation.y, b0 = v.body.rotation.x; tween(.8, k => { v.g.position.set(T.MathUtils.lerp(q0.x, to.x, k), T.MathUtils.lerp(q0.y, to.y, k) + Math.sin(k * Math.PI) * 2.6, T.MathUtils.lerp(q0.z, to.z, k)); v.g.rotation.y = T.MathUtils.lerp(r0, to.r, k); v.body.rotation.x = b0 + Math.PI * 2 * k; shadows(3); }, eio).then(() => { v.body.rotation.x = -Math.PI / 2; sfx.step(); shadows(3); });
}

// ---------- hud
const ICON = {
  fire: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>', def: '<path d="M12 3l8 3v5.5c0 5-3.4 8.200-8 9.500-4.600-1.300-8-4.500-8-9.500V6z"/>', watch: '<path d="M2 12s3.800-6.500 10-6.500S22 12 22 12s-3.800 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  order: '<path d="M4 10v4h4l7 5V5L8 10z"/><path d="M18.500 8.500a5 5 0 010 7"/>', mark: '<path d="M6 21V4M6 4h12l-3 4 3 4H6"/>', marbles: '<circle cx="8" cy="15" r="5"/><circle cx="17" cy="16.500" r="3.500"/><path d="M8 3v4M13 5v4M18 4v5"/>', heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>', undo: '<path d="M8 5L3.500 9.500 8 14M4 9.500h9.500a6 6 0 010 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', on: '<path d="M4 9.500v5h4l5 4.500V5L8 9.500zM16.500 8.500a5 5 0 010 7M19 6a8.500 8.500 0 010 12"/>', off: '<path d="M4 9.500v5h4l5 4.500V5L8 9.500zM17 9.500l5 5M22 9.500l-5 5"/>', help: '<path d="M8.500 9a3.500 3.500 0 117 0c0 2.500-3.500 2.700-3.500 5.500M12 18.500v.2"/>', cam: '<path d="M3 11l9-8 9 8M6 9v11h12V9"/>', fast: '<path d="M4 5l8 7-8 7zM12.500 5l8 7-8 7z"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`; document.querySelectorAll('[data-i]').forEach(e => e.insertAdjacentHTML('afterbegin', svg(e.dataset.i)));
let faces = {};
function portraits() {
  const key = S.opts.c0 + S.opts.c1; if (faces.key === key) return; faces = { key }; const w = 150, h = 190, rt = new T.WebGLRenderTarget(w, h, { samples: 4 }), s = new T.Scene(), c = new T.PerspectiveCamera(20, w / h, .1, 30), buf = new Uint8Array(w * h * 4), cv = el('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); s.environment = A.env; s.environmentIntensity = .7; const l = new T.DirectionalLight('#fff3dd', 3.4); l.position.set(-3, 4, 4); s.add(l); const old = renderer.getClearAlpha();
  for (const t of [0, 1]) for (const r of ARMY) { const m = new T.Mesh(A.sold[ROLES[r].mesh], mats[t]); m.rotation.y = r === 'sniper' ? .9 : t ? -.5 : .5; s.add(m); if (r === 'sniper') { c.position.set(0, 1.5, 7.2); c.lookAt(0, .3, .1); } else if (r === 'bazooka') { c.position.set(0, 1.3, 4.6); c.lookAt(0, .88, 0); } else { c.position.set(0, 1.75, 4.3); c.lookAt(0, 1.32, 0); } renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, c); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); const im = x.createImageData(w, h); for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const a = ((h - 1 - y) * w + i) * 4, b = (y * w + i) * 4; for (let k = 0; k < 3; k++) im.data[b + k] = 255 * Math.min(1, buf[a + k] / 255 * 1.25) ** (1 / 2.2); im.data[b + 3] = buf[a + 3]; } x.putImageData(im, 0, 0); faces[t + r] = cv.toDataURL(); s.remove(m); }
  renderer.setRenderTarget(null); renderer.setClearColor(0, old); rt.dispose();
}
function hud() {
  if (!S || screen === 'menu') return; const t = S.turn, me = human(t), C = COLORS[t ? S.opts.c1 : S.opts.c0]; document.documentElement.style.setProperty('--team', C.ui);
  $('#who').textContent = S.opts.mode === 'duo' ? `Leger ${C.name.toLowerCase()} is aan zet` : me ? 'Jij bent aan zet' : 'De computer denkt na'; $('#round').textContent = `Ronde ${S.round}`; for (const k of [0, 1]) { const e = $('#n' + k), n = COLORS[k ? S.opts.c1 : S.opts.c0]; e.style.setProperty('--c', n.ui); e.textContent = [...view.values()].filter(v => v.u.team === k && v.hp > 0).length; e.title = `Leger ${n.name.toLowerCase()}`; }
  const side = me ? t : 0; $('#squad').innerHTML = S.units.filter(u => u.team === side).map(u => { const hp = view.get(u.id)?.hp ?? u.hp, R = ROLES[u.role]; return `<button data-u="${u.id}" class="${u === sel ? 'sel ' : ''}${hp <= 0 ? 'dead ' : me && G.spent(u) ? 'done' : ''}" ${hp <= 0 ? 'disabled' : ''} aria-label="${R.name}, ${hp} van ${R.hp} levens"><img src="${faces[side + u.role]}" alt=""><span class="hp"><i style="width:${hp / R.hp * 100}%"></i></span><span class="ap"><i class="${u.moved ? 'x' : ''}"></i><i class="${u.acted ? 'x' : ''}"></i></span></button>`; }).join('');
  const P = $('#panel'); P.hidden = !(sel && me && screen === 'play'); $('#end').disabled = busy || !me; $('#end').classList.toggle('go', me && !busy && !G.alive(S, t).some(u => !G.spent(u)));
  if (!P.hidden) {
    const R = ROLES[sel.role], sp = SPECIALS[R.special], ca = G.canAttack(S, sel); $('#pname').textContent = R.name; $('#ptext').textContent = mode === 'special' ? sp.hint : ''; $('#pname').title = R.text; $('#pstat').innerHTML = `<span><b>${sel.hp}</b>/${R.hp} leven</span><span><b>${R.move}</b> stappen</span><span><b>${R.min ? R.min + '–' : ''}${R.range}</b> bereik</span><span><b>${R.dmg[0] === R.dmg[1] ? R.dmg[0] : R.dmg.join('–')}</b> schade</span>`;
    const why = sel.acted ? 'gedaan' : R.steady && sel.moved ? 'al gelopen' : R.reload && sel.cd ? 'herladen' : ''; const b = [['fire', aim ? 'Vuur!' : 'Aanvallen', ca, why, '1'], ['def', 'Verdedigen', !sel.acted, '', '2'], ['watch', 'Op wacht', ca, '', '3']]; if (sp) b.push(['special', sp.name, !sel.acted && !sel.cd, sel.cd ? `nog ${sel.cd} beurt${sel.cd > 1 ? 'en' : ''}` : '', '4', R.special]); if (undo && undo.id === sel.id) b.push(['undo', 'Stap terug', true, '', 'Z']);
    $('#acts').innerHTML = b.map(([k, n, ok, w, key, ic]) => `<button data-a="${k}" ${ok && !busy ? '' : 'disabled'} class="${(k === 'special' && mode === 'special') || (k === 'fire' && aim) ? 'on' : ''}">${svg(ic || k)}<span>${n}</span><small>${!ok && w ? w : key}</small></button>`).join('');
    const o = aim && ca && G.odds(S, sel, aim); $('#shot').hidden = !o?.ok; if (o?.ok) $('#shot').innerHTML = `<div class="pct"><b>${o.p}%</b><span>raakkans, ${o.dmg[0] === o.dmg[1] ? o.dmg[0] : o.dmg.join('–')} schade</span></div><ul>${o.parts.map(([n, v], i) => `<li>${n}<b>${i && v > 0 ? '+' : ''}${v}</b></li>`).join('')}</ul>`;
  }
}
function tip(p, e) {
  const T1 = $('#tip'); if (!p.tile || busy || e.pointerType === 'touch') { T1.hidden = true; return; } let h = '';
  if (p.u && p.u.team !== S.turn) { const R = ROLES[p.u.role]; h = `<b>${R.name}</b> ${p.u.hp}/${R.hp}`; if (sel && human(S.turn) && G.canAttack(S, sel)) { const o = G.odds(S, sel, p.u); h += o.ok ? `<br>${o.p}% raakkans` : `<br>${o.why}`; } }
  else if (p.u) h = `<b>${ROLES[p.u.role].name}</b> ${p.u.hp}/${ROLES[p.u.role].hp}`;
  else if (sel && reachM?.has(p.tile[1] * W + p.tile[0])) { const q = { x: p.tile[0], y: p.tile[1] }, foes = G.alive(S, 1 - S.turn), see = foes.filter(f => G.odds(S, f, sel, f, q).ok), cv = see.length ? Math.min(...see.map(f => G.cover(S, f, q))) : 0, sh = ROLES[sel.role].steady ? 0 : foes.filter(f => G.odds(S, sel, f, q).ok).length; h = see.length ? `${see.length} vijand${see.length > 1 ? 'en kunnen' : ' kan'} je hier raken<br>${['Geen dekking', 'Halve dekking', 'Volle dekking'][cv]}` : 'Buiten schot'; if (sh && !sel.acted) h += `<br>${sh} doel${sh > 1 ? 'en' : ''} in bereik`; }
  T1.hidden = !h; if (h) { T1.innerHTML = h; T1.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 210)}px,${Math.min(e.clientY + 16, innerHeight - 90)}px)`; }
}
let tt; function toast(s) { const e = $('#toast'); e.textContent = s; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2200); }
function banner(e) { const b = $('#banner'), C = COLORS[e.team ? S.opts.c1 : S.opts.c0]; b.textContent = S.opts.mode === 'duo' ? `Leger ${C.name.toLowerCase()}` : e.team ? 'Vijandelijke beurt' : 'Jouw beurt'; b.style.setProperty('--team', C.ui); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
function finish(t) {
  screen = 'end'; busy = false; store.set('save', null); sel = null; const C = COLORS[t ? S.opts.c1 : S.opts.c0], you = S.opts.mode === 'cpu'; (you && t ? sfx.lose : sfx.win)(); $('#over h2').textContent = you ? (t ? 'Je peloton ligt om' : 'Gewonnen!') : `Leger ${C.name.toLowerCase()} wint`; const A1 = S.stats[you ? 0 : t], left = G.alive(S, t).length;
  $('#over p').textContent = `${left} soldaatje${left === 1 ? '' : 's'} van leger ${C.name.toLowerCase()} ${left === 1 ? 'staat' : 'staan'} nog overeind na ${S.round} ronde${S.round === 1 ? '' : 's'}.`; $('#stats').innerHTML = [['schade uitgedeeld', A1.dmg], ['schoten gelost', A1.shots], ['schoten raak', A1.shots ? Math.round(A1.hits / A1.shots * 100) + '%' : '0%']].map(([n, v]) => `<div><b>${v}</b>${n}</div>`).join(''); $('#over').style.setProperty('--team', C.ui); refresh(); show('over'); for (const u of G.alive(S, t)) { const v = view.get(u.id); cheer(v); } flyTo(new T.Vector3(0, .5, 0), { dist: 15, pol: 1.1, d: 1.6 }); $('#again').focus();
}
async function cheer(v) { const my = token; await sleep(Math.random() * .5); while (my === token && screen === 'end') { await tween(.34, k => { v.g.position.y = top(v.u.x, v.u.y) + Math.sin(k * Math.PI) * .4; v.body.rotation.z = Math.sin(k * Math.PI * 2) * .1; shadows(); }); await sleep(.15 + Math.random() * .5); } }

// ---------- schermen
function show(s) { for (const k of ['menu', 'hud', 'over', 'help']) $('#' + k).hidden = !(k === s || (s === 'over' && k === 'hud')); $('#hud').classList.toggle('dim', s === 'over'); document.body.dataset.screen = s; }
function radios() { document.querySelectorAll('[data-opt]').forEach(g => g.querySelectorAll('button').forEach(b => { const on = opts[g.dataset.opt] === b.dataset.v; b.setAttribute('aria-pressed', on); b.disabled = (g.dataset.opt === 'c0' && opts.c1 === b.dataset.v) || (g.dataset.opt === 'c1' && opts.c0 === b.dataset.v); })); $('#levels').hidden = opts.mode !== 'cpu'; $('#mtext').textContent = MAPS[opts.map].text; $('#l0').textContent = opts.mode === 'cpu' ? 'Jouw leger' : 'Speler 1'; $('#l1').textContent = opts.mode === 'cpu' ? 'De vijand' : 'Speler 2'; const s = store.get('save'); $('#resume').hidden = !s; }
function menu() { token++; tweens.clear(); busy = false; screen = 'menu'; fallen[0] = fallen[1] = 0; S = G.newGame({ ...opts }); buildMapView(opts.map); spawn(); sel = null; refresh(); document.documentElement.style.setProperty('--team', COLORS[opts.c0].ui); $('#tags').classList.add('off'); show('menu'); radios(); menuCam(true); }
function menuCam(snap) { const w = cam.aspect > 1.05; ctl.target.set(w ? -4.4 : -2.2, w ? .85 : 0.2, w ? -.9 : 1.4); const s = new T.Spherical(w ? 10.5 : 15, w ? 1.33 : 1.16, w ? -1.02 : -1.1); cam.position.setFromSpherical(s).add(ctl.target); camMove = null; ctl.update(); const pn = Math.min(1, innerWidth / 1100); }
function begin(state) {
  token++; tweens.clear(); unlock(); fallen[0] = fallen[1] = 0; S = state || G.newGame({ ...opts, first: 0 }); store.set('opts', opts); buildMapView(S.map); spawn(); portraits(); $('#tags').classList.remove('off'); busy = false; screen = 'play'; sel = null; undo = null; hover = null; show('hud'); home(1.5); sfx.turn(); banner({ team: S.turn }); save(); if (human(S.turn)) { sel = next(); refresh(); if (!store.get('seen')) { store.set('seen', 1); help(); } } else startTurn();
}
const save = () => { if (S && screen === 'play' && S.winner === null) store.set('save', JSON.parse(G.serialize(S))); };
let back = 'menu'; function help() { back = screen === 'menu' ? 'menu' : 'hud'; $('#help').hidden = false; $('#help .close').focus(); }
$('#roles').innerHTML = ARMY.map(r => { const R = ROLES[r]; return `<div><h4>${R.name}</h4><p>${R.text}${R.special ? ` <b>${SPECIALS[R.special].name}:</b> ${SPECIALS[R.special].hint.replace(/^Kies /, 'kies ')}` : ''}</p></div>`; }).join('');
document.querySelectorAll('.sw').forEach(g => g.innerHTML = Object.entries(COLORS).map(([k, c]) => `<button data-v="${k}" style="--c:${c.hex}" aria-label="${c.name}" title="${c.name}"></button>`).join('')); $('[data-opt=map]').innerHTML = Object.entries(MAPS).map(([k, m]) => `<button data-v="${k}">${m.name}</button>`).join('');
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; unlock(); const o = b.closest('[data-opt]');
  if (o) { opts[o.dataset.opt] = b.dataset.v; store.set('opts', opts); sfx.ui(); if (['map', 'c0', 'c1'].includes(o.dataset.opt)) menu(); else radios(); return; }
  if (b.dataset.a) return act1(b.dataset.a); if (b.dataset.u) { const u = S.units[+b.dataset.u]; if (mine(u) && !busy) { select(u); const p = new T.Vector3(wx(u.x) * .55, 0, wz(u.y) * .55); flyTo(p, { d: .5 }); } return; }
  switch (b.id) { case 'start': sfx.ui(); begin(); break; case 'resume': { const s = store.get('save'); if (s) try { begin(G.restore(s)); } catch { store.set('save', null); radios(); } break; } case 'end': finishTurn(); break; case 'bhelp': case 'mhelp': sfx.ui(); help(); break; case 'bmenu': case 'tomenu': sfx.ui(); if ($('#swap').hidden) menu(); break; case 'again': sfx.ui(); begin(G.newGame({ ...S.opts, first: 1 - (S.opts.first ?? 0) })); break; case 'bcam': home(.7); break; case 'bsound': prefs.sound = sound.on = !sound.on; store.set('prefs', prefs); toggles(); sfx.ui(); break; case 'bfast': prefs.fast = !prefs.fast; store.set('prefs', prefs); toggles(); toast(prefs.fast ? 'Snelle animaties' : 'Normale animaties'); break; case 'bqual': setQ((quality + 1) % 4); prefs.quality = quality; store.set('prefs', prefs); toast(`Beeldkwaliteit: ${QUALITY[quality].name.toLowerCase()}`); break; }
  if (b.classList.contains('close')) { $('#help').hidden = true; sfx.ui(); }
});
function toggles() { speed = prefs.fast ? 2.2 : 1; $('#bsound').innerHTML = svg(sound.on ? 'on' : 'off'); $('#bsound').setAttribute('aria-label', sound.on ? 'Geluid uitzetten' : 'Geluid aanzetten'); $('#bfast').setAttribute('aria-pressed', prefs.fast); }
function setQ(q) { quality = q; post.set(q); $('#bqual').textContent = QUALITY[q].name; if (lights) { const s = lights.key.shadow; s.mapSize.set(QUALITY[q].shadow, QUALITY[q].shadow); s.map?.dispose(); s.map = null; } shadows(4); }
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (!$('#help').hidden) { if (e.key === 'Escape') $('#help').hidden = true; return; } if (screen !== 'play' || !$('#swap').hidden) return; const k = e.key.toLowerCase(), a = { 1: 'fire', 2: 'def', 3: 'watch', 4: 'special', z: 'undo' }[k]; if (a) return act1(a);
  if (k === 'tab' && !busy && human(S.turn)) { e.preventDefault(); const n = next(sel); if (n) { select(n); follow(n); } } else if (k === 'e') finishTurn(); else if (k === 'escape') { if (mode || aim) { mode = aim = null; refresh(); } else select(null, true); } else if (k === 'c') home(.7);
  else if (k.startsWith('arrow')) { e.preventDefault(); const f = new T.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize(); const r = new T.Vector3(-f.z, 0, f.x), d = { arrowup: f, arrowdown: f.clone().negate(), arrowright: r, arrowleft: r.clone().negate() }[k].multiplyScalar(1.1); camMove = null; ctl.target.add(d); cam.position.add(d); }
});

// ---------- lus
function resize() { const w = innerWidth, h = innerHeight; cam.aspect = w / h; cam.fov = w / h < .8 ? 40 : 32; if (screen === 'menu' && w > 900) cam.setViewOffset(w, h, -w * .17, 0, w, h); else if (screen === 'menu') cam.setViewOffset(w, h, 0, h * .3, w, h); else if (screen === 'play') cam.setViewOffset(w, h, 0, h * (w / h < .8 ? .07 : .065), w, h); else if (screen === 'end') cam.setViewOffset(w, h, 0, h * .2, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); post.size(w, h); }
const v3 = new T.Vector3(); let last = 0, slow = 0, frames = 0, time = 0, vs = '';
function frame(dt, draw = true) {
  time += dt; const st = dt * speed; if (vs !== screen) { vs = screen; resize(); }
  for (const t of [...tweens]) { t.t += st; const k = Math.min(1, t.t / t.d); t.f(t.ease(k)); if (k >= 1) { tweens.delete(t); t.r(); } }
  if (camMove) { camMove.t += dt; const k = Math.min(1, camMove.t / camMove.d), m = camMove; m.f(eio(k)); if (k >= 1 && camMove === m) camMove = null; } else if (screen === 'menu' && !calm) { const a = Math.sin(time * .16) * .05, o = cam.position.clone().sub(ctl.target).applyAxisAngle(new T.Vector3(0, 1, 0), a - (frame.a || 0)); frame.a = a; cam.position.copy(ctl.target).add(o); }
  ctl.enabled = screen === 'play'; if (screen === 'play') { ctl.target.x = T.MathUtils.clamp(ctl.target.x, -7, 7); ctl.target.z = T.MathUtils.clamp(ctl.target.z, -5.5, 5.5); ctl.target.y = T.MathUtils.clamp(ctl.target.y, 0, 1.5); } if (screen !== 'menu') { frame.a = 0; ctl.update(st); } else cam.lookAt(ctl.target);
  fx.update(st); if (fx.busy) shadows(); const pulse = 1 + Math.sin(time * 5) * .12; aims.material.opacity = .82 + Math.sin(time * 5) * .18; rings.material.opacity = .85; tilesO.material.opacity = .62 + Math.sin(time * 2.2) * .05;
  if (fx.shake > .003 && !calm) { cam.position.x += (Math.random() - .5) * fx.shake * .5; cam.position.y += (Math.random() - .5) * fx.shake * .5; }
  cam.updateMatrixWorld(); const w = innerWidth, h = innerHeight, D = cam.position.distanceTo(ctl.target); post.focus += (D - post.focus) * Math.min(1, dt * 5 + (time < .2 ? 1 : 0)); post.aperture = screen === 'menu' ? 2.0 : 1.7;
  for (const v of view.values()) { if (screen === 'menu') break; v3.copy(v.g.position); v3.y += v.u.role === 'sniper' ? .85 : v.u.def ? 1.4 : v.u.role === 'radio' ? 1.95 : 1.72; v3.project(cam); const s = T.MathUtils.clamp(17 / D, .62, 1.2); v.tag.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * h).toFixed(1)}px) translate(-50%,-100%) scale(${s.toFixed(2)})`; }
  for (let i = floats.length; i--;) { const f = floats[i]; f.t += st; if (f.t > 1.2) { f.e.remove(); floats.splice(i, 1); continue; } v3.copy(f.p); v3.y += f.t * .7; v3.project(cam); f.e.style.transform = `translate(${(v3.x + 1) / 2 * w}px,${(1 - v3.y) / 2 * h}px) translate(-50%,-100%)`; f.e.style.opacity = Math.min(1, (1.2 - f.t) * 3); }
  if (dirty > 0) { renderer.shadowMap.needsUpdate = true; dirty--; } if (draw) post.render(scene, cam, time);
}
function loop(t) { requestAnimationFrame(loop); if (document.hidden) return; const dt = Math.min(.05, (t - last) / 1000 || .016), real = t - last; last = t; frame(dt); if (prefs.quality === null && time > 2) { frames++; if (real > 30) slow++; if (frames > 90) { if (slow > 55 && quality > 0) { setQ(quality - 1); } frames = slow = 0; } } }

// ---------- start
async function start(data) {
  try { await load(renderer, p => { $('#bar i').style.width = p * 100 + '%'; }); } catch (e) { $('#loadmsg').textContent = 'De speelgoeddoos ging niet open. Ververs de pagina om het opnieuw te proberen.'; console.error(e); return; }
  await Promise.race([document.fonts.load('40px "Bowlby One"').catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  fx = new FX(scene, world); setQ(quality); toggles(); menu(); resize(); if (data?.save) { try { begin(G.restore(data.save)); } catch { menu(); } } $('#load').classList.add('gone'); setTimeout(() => $('#load').remove(), 700); addEventListener('resize', () => { resize(); if (screen === 'menu') menuCam(); });
  if (window.__test) window.__test({ frame, G, get S() { return S; }, get busy() { return busy; }, begin, menu, opts, cam, ctl, act1, tap, finishTurn, select, post, setQ, scene, renderer, home, tick: n => { for (let i = 0; i < n; i++) frame(1 / 30, false); } }); else requestAnimationFrame(loop);
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ save: S && screen === 'play' && S.winner === null ? JSON.parse(G.serialize(S)) : null })); hot?.ready ? hot.ready(start) : start(hot?.data);
