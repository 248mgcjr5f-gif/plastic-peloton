// Laadt de geboetseerde soldaatjes en de voorwerpen, en bouwt het overige speelgoed in code.
import * as T from 'three';
import { RoundedBoxGeometry as RBox } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
export const A = { sold: {}, props: {}, env: null, tex: {} };
const TL = new T.TextureLoader(), wait = []; let aniso = 8;
export function tex(n, { srgb = false, rep = null } = {}) {
  const k = n + srgb + rep; if (A.tex[k]) return A.tex[k];
  let ok; wait.push(new Promise(r => ok = r));
  const t = TL.load(`assets/tex/${n}.jpg`, ok, undefined, ok); t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(...rep); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return A.tex[k] = t;
}
export async function load(renderer, progress) {
  aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const files = [['soldiers', 2975891], ['props', 1400000], ['env', 180000]], got = [0, 0, 0], all = files.reduce((a, f) => a + f[1], 0);
  const [S, P, E] = await Promise.all(files.map(async ([f], i) => {
    const r = await fetch(`assets/${f}.json`); if (!r.ok) throw Error(`${f}.json: ${r.status}`); if (!r.body) return r.json();
    const rd = r.body.getReader(), ch = []; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); got[i] += value.length; progress(Math.min(.97, got.reduce((a, b) => a + b) / all)); }
    return JSON.parse(await new Blob(ch).text());
  }));
  for (const n in S) {
    const d = S[n], g = new T.BufferGeometry(), q = new Uint16Array(bytes(d.pos)), m = new Int8Array(bytes(d.nor)), p = new Float32Array(d.nv * 3), N = new Float32Array(d.nv * 3), a = new Float32Array(d.nv);
    for (let i = 0; i < d.nv; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = d.lo[k] + q[i * 3 + k] / 65535 * d.size[k]; N[i * 3 + k] = m[i * 4 + k] / 127; } a[i] = m[i * 4 + 3] / 127; }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('ao', new T.BufferAttribute(a, 1)); g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(d.idx)), 1)); A.sold[n] = g;
  }
  for (const n in P) {
    const d = P[n]; A.props[n] = { size: d.hi.map((h, i) => h - d.lo[i]), parts: d.parts.map(q => {
      const g = new T.BufferGeometry(), P = new Uint16Array(bytes(q.pos)), M = new Int8Array(bytes(q.nor)), p = new Float32Array(q.n * 3), N = new Float32Array(q.n * 3);
      // oorsprong: midden van de onderkant
      for (let i = 0; i < q.n * 3; i++) { const k = i % 3; p[i] = P[i] / 65535 * (d.hi[k] - d.lo[k]) - (k === 1 ? 0 : (d.hi[k] - d.lo[k]) / 2); N[i] = M[i] / 127; }
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(bytes(q.uv)), 2)); g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(q.idx)), 1));
      return { g, q };
    }) };
  }
  const px = new Uint8Array(bytes(E.rgbe)), F = new Float32Array(E.w * E.h * 4);
  for (let i = 0; i < E.w * E.h; i++) { const e = 2 ** (px[i * 4 + 3] - 128) / 255, y = E.h - 1 - (i / E.w | 0), j = (y * E.w + i % E.w) * 4; for (let k = 0; k < 3; k++) F[j + k] = Math.min(60, px[i * 4 + k] * e); F[j + 3] = 1; }
  const et = new T.DataTexture(F, E.w, E.h, T.RGBAFormat, T.FloatType); et.mapping = T.EquirectangularReflectionMapping; et.needsUpdate = true; et.minFilter = et.magFilter = T.LinearFilter;
  const pm = new T.PMREMGenerator(renderer); A.env = pm.fromEquirectangular(et).texture; pm.dispose(); et.dispose();
}
export const texturesReady = () => Promise.all(wait);

const mats = {};
export function prop(n, scale = 25) {
  const g = new T.Group(); for (const { g: geo, q } of A.props[n].parts) {
    const k = q.T.join() + q.al; const m = mats[k] ??= new T.MeshStandardMaterial({ map: q.al ? null : tex(q.T[0].replace('.jpg', ''), { srgb: true }), normalMap: q.T[1] ? glt(q.T[1]) : null, roughnessMap: q.T[2] ? glt(q.T[2]) : null, roughness: q.al ? .05 : 1, metalness: 0, transparent: !!q.al, opacity: q.al ? .18 : 1 });
    const o = new T.Mesh(geo, m); o.castShadow = !q.al; o.receiveShadow = true; g.add(o);
  } for (const o of g.children) if (o.material.map) flipFix(o.material); g.scale.setScalar(scale); return g;
}
const glt = f => tex(f.replace('.jpg', ''));
function flipFix(m) { for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.flipY = false; }

// ---- soldaatjes
export function plastic(hex) {
  const m = new T.MeshPhysicalMaterial({ color: hex, roughness: .43, clearcoat: .35, clearcoatRoughness: .32, specularIntensity: .8 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao;varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;')
      // dun plastic laat aan de randen een beetje licht door
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim=1.-abs(dot(normal,normalize(vViewPosition)));totalEmissiveRadiance+=diffuseColor.rgb*(.05+.22*rim*rim*rim)*vAo;')
      .replace('#include <aomap_fragment>', `float A1=smoothstep(.05,.95,vAo);reflectedLight.indirectDiffuse*=A1;reflectedLight.directDiffuse*=mix(.45,1.,A1);reflectedLight.directSpecular*=A1*A1;reflectedLight.indirectSpecular*=A1*A1;
        #ifdef USE_CLEARCOAT\nclearcoatSpecularDirect*=A1*A1;clearcoatSpecularIndirect*=A1*A1;\n#endif`);
  };
  return m;
}

// ---- hulpjes voor zelfgebouwd speelgoed
export const M = {
  gloss: (c, r = .28) => new T.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: .4, clearcoatRoughness: .2 }),
  matte: (c, r = .75) => new T.MeshStandardMaterial({ color: c, roughness: r }),
};
const memo = {}; const once = (k, f) => memo[k] ??= f();
export function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return t; }
export const mesh = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };
const grp = (...o) => { const g = new T.Group(); g.add(...o); return g; };
export const rng = s => () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 2 ** 32);
const PAL = ['#d6352b', '#f0b41c', '#2b6fc4', '#2f9a57', '#e8752a', '#7d4bb0'];

function letterBlock(ch, col) {
  const paint = (c, S, relief) => {
    if (relief) { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); } else { c.fillStyle = '#ecd9b4'; c.fillRect(0, 0, S, S); c.globalAlpha = .55; c.strokeStyle = '#cfae7a'; for (let i = 0; i < 46; i++) { c.lineWidth = 1 + (i % 3); c.beginPath(); const y = i / 46 * S; c.moveTo(0, y); c.bezierCurveTo(S * .3, y + 9 * Math.sin(i), S * .6, y - 9 * Math.cos(i * 2), S, y + 4 * Math.sin(i * 3)); c.stroke(); } c.globalAlpha = 1; }
    c.strokeStyle = relief ? '#777' : col; c.lineWidth = S * .075; c.beginPath(); c.roundRect(S * .1, S * .1, S * .8, S * .8, S * .07); c.stroke();
    c.fillStyle = relief ? '#555' : col; c.font = `900 ${S * .62}px "Bowlby One",Impact,"Arial Black",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, S / 2, S * .54);
  };
  const map = canvasTex(256, 256, (c, S) => paint(c, S)), bump = canvasTex(256, 256, (c, S) => paint(c, S, 1), false);
  return mesh(once('blk', () => new RBox(.9, .9, .9, 4, .055)), new T.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: .55 }));
}
const LET = 'SPELTODOBANZRKMIGU';
function blockStack(p, r) {
  const g = new T.Group(); for (let i = 0; i < p.n; i++) { const k = p.id * 3 + i, b = letterBlock(LET[k % LET.length], PAL[(k * 5 + i) % PAL.length]); b.position.set(i * .05, .45 + i * .9, -i * .04); b.rotation.y = (r() - .5) * .35 + Math.floor(r() * 4) * Math.PI / 2; g.add(b); } return g;
}
function dominoes(p, r) {
  const g = new T.Group(), geo = once('dom', () => new RBox(.36, .66, .13, 3, .03));
  for (let i = 0; i < 4; i++) {
    const a = 1 + r() * 6 | 0, b = 1 + r() * 6 | 0; const map = once(`d${a}${b}`, () => canvasTex(128, 236, (c, w, h) => { c.fillStyle = '#f7f1e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c1a18'; c.fillRect(w * .12, h / 2 - 3, w * .76, 6); const pip = (n, oy) => { const D = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] }[n]; for (const [x, y] of D) { c.beginPath(); c.arc(w * (.25 + x * .25), oy + h * (.12 + y * .13), 10, 0, 7); c.fill(); } }; pip(a, 0); pip(b, h / 2); }));
    const o = mesh(geo, once(`dm${a}${b}`, () => new T.MeshPhysicalMaterial({ map, roughness: .3, clearcoat: .4 }))); o.position.set(-.05 + (r() - .5) * .16, .33, -.36 + i * .24); o.rotation.y = Math.PI / 2 + (r() - .5) * .3; g.add(o);
    o.rotation.order = 'YXZ'; const span = new T.Vector3((r() - .5) * .1, .33, -.345 + i * .23); o.position.copy(span); o.scale.set(1, .92 + r() * .02, 1); o.rotation.set((r() - .5) * .1, Math.PI / 2 + (r() - .5) * .25, 0);
  } return g;
}
function studBrick(w, d, h, col) {
  return once(`sb${w}${d}${h}${col}`, () => { const u = .24, gs = [new RBox(w * u - .012, h, d * u - .012, 2, .012)], s = new T.CylinderGeometry(.075, .078, .055, 14).toNonIndexed(); for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { const c = s.clone(); c.translate((i - (w - 1) / 2) * u, h / 2 + .025, (j - (d - 1) / 2) * u); gs.push(c); } return { g: mergeGeometries(gs), m: M.gloss(col, .22) }; });
}
function brickWall(p, r) {
  const g = new T.Group(), L = Math.round(p.w * 4), h = .275, u = .24; let k = p.id;
  for (let row = 0; row < 2; row++) { let x = row ? 1 : 0, end = row ? L - 1 - (r() * 2 | 0) : L; while (x < end) { const w = Math.min(end - x, [2, 4, 3][k++ % 3]), b = studBrick(w, 2, h, PAL[(k * 7 + row) % 5]); g.add(mesh(b.g, b.m, (x + w / 2 - L / 2) * u * (p.w * .98 / (L * u)), h / 2 + row * h, 0)); x += w; } }
  return g;
}
export function crayon(col, len = 1.8, r = .13) {
  const g = new T.Group(), m = once('cr' + col, () => new T.MeshPhysicalMaterial({ color: col, roughness: .55, sheen: .3 })), pm = once('crp' + col, () => new T.MeshStandardMaterial({ roughness: .8, map: canvasTex(256, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(w * .06, 0, 5, h); c.fillRect(w * .92, 0, 5, h); c.fillRect(w * .1, 0, 3, h); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.ellipse(w / 2, h / 2, 60, 18, 0, 0, 7); c.fill(); c.fillStyle = '#222'; c.font = 'bold 20px sans-serif'; c.textAlign = 'center'; c.fillText('KRIJT', w / 2, h / 2 + 7); }) }));
  pm.map.rotation = Math.PI / 2; pm.map.center.set(.5, .5);
  const b = new T.CylinderGeometry(r, r, len * .78, 22, 1); g.add(mesh(b, pm, 0, 0, 0, 0, 0, Math.PI / 2), mesh(new T.CylinderGeometry(r * .93, r * .93, len * .86, 22), m, 0, 0, 0, 0, 0, Math.PI / 2), mesh(new T.CylinderGeometry(r * .32, r * .84, len * .12, 22), m, len * .49, 0, 0, 0, 0, -Math.PI / 2)); return g;
}
function crayonPile(p, r) { const g = new T.Group(), R = .145; [[0, R, -.31], [0, R, 0], [0, R, .31], [0, R * 2.72, -.155], [0, R * 2.72, .155]].forEach(([, y, z], i) => { const c = crayon(PAL[(i + p.id) % 6], 1.75, R); c.position.set((r() - .5) * .16, y, z); c.rotation.set(r() * 6, (r() - .5) * .07 + (r() < .5 ? Math.PI : 0), 0, 'YXZ'); g.add(c); }); return g; }

const BOOKS = [['DINO\'S', '#2d7d6b', '#ffd34d'], ['ATLAS', '#234a86', '#f4efe2'], ['RIDDERS', '#a5322b', '#f3d9a0'], ['RUIMTE', '#2b2350', '#ff9d3c'], ['INSECTEN', '#5d7a26', '#fff4cf'], ['PIRATEN', '#23272e', '#e8483a']];
function bookCover([title, bg, fg], w, d) {
  return canvasTex(512, Math.round(512 * d / w), (c, W, Hh) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, Hh); for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},.035)`; c.fillRect(Math.random() * W, Math.random() * Hh, 14, 2); }
    c.strokeStyle = fg; c.lineWidth = 7; c.strokeRect(24, 24, W - 48, Hh - 48); c.fillStyle = fg; c.textAlign = 'center'; let s = 92; c.font = `900 ${s}px "Bowlby One",Impact,sans-serif`; while (c.measureText(title).width > W - 90) c.font = `900 ${s -= 4}px "Bowlby One",Impact,sans-serif`; c.fillText(title, W / 2, Hh * .3 + s * .3);
    c.save(); c.translate(W / 2, Hh * .66); const R = Math.min(W, Hh) * .2; c.beginPath();
    if (title === 'RUIMTE') { c.arc(0, 0, R * .7, 0, 7); c.fill(); c.lineWidth = 11; c.beginPath(); c.ellipse(0, 0, R * 1.35, R * .35, -.35, 0, 7); c.stroke(); }
    else if (title === 'ATLAS') { c.lineWidth = 6; c.arc(0, 0, R, 0, 7); c.stroke(); for (const k of [.35, .75]) { c.beginPath(); c.ellipse(0, 0, R * k, R, 0, 0, 7); c.stroke(); } for (const y of [-.5, 0, .5]) { c.beginPath(); const x = R * Math.sqrt(1 - y * y); c.moveTo(-x, y * R); c.lineTo(x, y * R); c.stroke(); } }
    else if (title === 'RIDDERS') { c.moveTo(-R * .8, -R); c.lineTo(R * .8, -R); c.lineTo(R * .8, 0); c.quadraticCurveTo(R * .7, R * .8, 0, R * 1.15); c.quadraticCurveTo(-R * .7, R * .8, -R * .8, 0); c.fill(); c.fillStyle = bg; c.fillRect(-R * .13, -R, R * .26, R * 2); c.fillRect(-R * .8, -R * .35, R * 1.6, R * .26); }
    else if (title === 'DINO\'S') { c.ellipse(0, R * .1, R * .85, R * .5, 0, 0, 7); c.fill(); c.lineWidth = R * .3; c.lineCap = 'round'; c.beginPath(); c.moveTo(R * .5, 0); c.quadraticCurveTo(R * 1.1, -R * .2, R * 1.05, -R); c.stroke(); c.beginPath(); c.moveTo(-R * .6, R * .1); c.quadraticCurveTo(-R * 1.4, R * .2, -R * 1.7, R * .75); c.stroke(); for (const x of [-.5, -.2, .25, .5]) { c.beginPath(); c.moveTo(x * R, R * .3); c.lineTo(x * R, R); c.stroke(); } c.beginPath(); c.ellipse(R * 1.2, -R, R * .32, R * .2, 0, 0, 7); c.fill(); }
    else if (title === 'INSECTEN') { c.ellipse(0, 0, R * .6, R * .8, 0, 0, 7); c.fill(); c.lineWidth = 8; for (const y of [-.4, 0, .4]) { c.beginPath(); c.moveTo(-R * 1.1, y * R * 1.6); c.lineTo(R * 1.1, y * R * 1.6); c.stroke(); } c.fillStyle = bg; c.fillRect(-4, -R * .8, 8, R * 1.6); }
    else { c.arc(0, -R * .2, R * .65, 0, 7); c.fill(); c.fillRect(-R * .35, R * .2, R * .7, R * .5); c.fillStyle = bg; c.beginPath(); c.arc(-R * .27, -R * .15, R * .17, 0, 7); c.arc(R * .27, -R * .15, R * .17, 0, 7); c.fill(); }
    c.restore();
  });
}
export function book(w, h, d, i) {
  const B = BOOKS[i % BOOKS.length], g = new T.Group(), cm = new T.MeshStandardMaterial({ color: B[1], roughness: .6 }), top = new T.MeshStandardMaterial({ map: bookCover(B, w, d), roughness: .52 }), t = .045;
  const pg = once('pages', () => new T.MeshStandardMaterial({ roughness: .9, map: canvasTex(64, 128, (c, W, Hh) => { for (let y = 0; y < Hh; y++) { const v = 205 + Math.random() * 40; c.fillStyle = `rgb(${v},${v * .96},${v * .86})`; c.fillRect(0, y, W, 1); } }) }));
  g.add(mesh(new T.BoxGeometry(w - .14, h - t * 2, d - .16), pg, .03, h / 2, 0), mesh(new RBox(w, t, d, 2, .02), cm, 0, t / 2, 0), mesh(new RBox(w, t, d, 2, .02), [cm, cm, top, cm, cm, cm], 0, h - t / 2, 0), mesh(new RBox(.09, h, d, 3, .04), cm, -w / 2 + .03, h / 2, 0)); return g;
}
export function toyCar(col) {
  const g = new T.Group(), body = new T.Shape(); body.moveTo(-.9, .14); body.lineTo(-.92, .36); body.quadraticCurveTo(-.9, .45, -.72, .46); body.lineTo(-.55, .48); body.quadraticCurveTo(-.36, .78, -.2, .79); body.lineTo(.2, .79); body.quadraticCurveTo(.36, .77, .5, .48); body.quadraticCurveTo(.86, .45, .9, .34); body.lineTo(.92, .14); body.closePath();
  const bg = once('carb', () => { const e = new T.ExtrudeGeometry(body, { depth: .56, bevelEnabled: true, bevelSize: .05, bevelThickness: .07, bevelSegments: 4, curveSegments: 10 }); e.translate(0, 0, -.28); return e; });
  const win = new T.Shape(); win.moveTo(-.46, .5); win.quadraticCurveTo(-.32, .73, -.2, .735); win.lineTo(.18, .735); win.quadraticCurveTo(.3, .72, .42, .5); win.closePath(); const wg = once('carw', () => { const e = new T.ExtrudeGeometry(win, { depth: .715, bevelEnabled: false }); e.translate(0, 0, -.3575); return e; });
  g.add(mesh(bg, M.gloss(col, .16)), mesh(wg, once('glass', () => M.gloss('#1a2630', .06)))); const st = once('chrome', () => new T.MeshStandardMaterial({ color: '#d9dde0', metalness: 1, roughness: .2 })), ty = once('tyre', () => M.matte('#17171a', .7));
  for (const x of [-.55, .56]) for (const z of [-.33, .33]) g.add(mesh(once('whl', () => new T.CylinderGeometry(.18, .18, .15, 24)), ty, x, .18, z, Math.PI / 2), mesh(once('hub', () => new T.CylinderGeometry(.1, .1, .16, 12)), st, x, .18, z, Math.PI / 2));
  g.add(mesh(new RBox(.06, .09, .62, 2, .02), st, .96, .2, 0), mesh(new RBox(.06, .09, .62, 2, .02), st, -.96, .2, 0)); const hl = once('hl', () => M.gloss('#fff6d2', .1)); for (const z of [-.2, .2]) g.add(mesh(once('hlg', () => new T.SphereGeometry(.055, 12, 8)), hl, .925, .34, z));
  g.add(mesh(new T.BoxGeometry(1.0, .004, .12), once('stripe', () => M.gloss('#fff')), 0, 0, 0)); g.children.at(-1).visible = false; return g;
}
function train() {
  const g = new T.Group(), w = c => once('tw' + c, () => new T.MeshPhysicalMaterial({ color: c, roughness: .4, clearcoat: .3 })), red = w('#c8352b'), blue = w('#2b62b0'), yel = w('#efb52a'), wood = once('twd', () => new T.MeshStandardMaterial({ map: tex('maple', { srgb: true }), roughness: .55 })), blk = w('#24242a');
  const cyl = (r, l) => new T.CylinderGeometry(r, r, l, 28);
  g.add(mesh(new RBox(1.7, .16, .62, 2, .04), wood, -1, .28, 0), mesh(cyl(.27, .95), red, -.72, .62, 0, 0, 0, Math.PI / 2), mesh(cyl(.285, .1), yel, -.55, .62, 0, 0, 0, Math.PI / 2), mesh(new RBox(.56, .62, .6, 2, .05), blue, -1.5, .67, 0), mesh(new RBox(.72, .09, .72, 2, .04), red, -1.5, 1.0, 0), mesh(new T.CylinderGeometry(.13, .085, .3, 20), blk, -.42, .98, 0), mesh(new T.SphereGeometry(.1, 16, 12), yel, -.83, .92, 0));
  for (const c of [0, 1]) { const x = .55 + c * .0; if (!c) g.add(mesh(new RBox(1.75, .16, .62, 2, .04), wood, 1.0, .28, 0), mesh(new RBox(1.7, .28, .07, 2, .02), yel, 1.0, .48, .28), mesh(new RBox(1.7, .28, .07, 2, .02), yel, 1.0, .48, -.28), mesh(new RBox(.07, .28, .6, 2, .02), yel, .18, .48, 0), mesh(new RBox(.07, .28, .6, 2, .02), yel, 1.82, .48, 0)); }
  for (const [x, z, c, s] of [[.5, .05, '#2f9a57', .34], [.95, -.06, '#e8752a', .36], [1.42, .04, '#7d4bb0', .33]]) g.add(mesh(new RBox(s, s, s, 2, .03), w(c), x, .55, z, 0, x * 3, 0));
  for (const x of [-1.6, -1.05, -.5, .45, 1.55]) for (const z of [-.33, .33]) g.add(mesh(cyl(.19, .11), x < 0 ? red : blue, x, .19, z, Math.PI / 2), mesh(cyl(.06, .14), wood, x, .19, z, Math.PI / 2));
  g.add(mesh(new T.SphereGeometry(.06, 12, 8), blk, .03, .28, 0)); return g;
}
function cube3() {
  const g = new T.Group(), r = rng(7), C = ['#d62c22', '#f5f3ec', '#1f58b8', '#f2c61b', '#1f9148', '#ee7420'], s = .56, core = once('ccore', () => M.gloss('#141416', .3)), geo = once('cc', () => new RBox(s * .985, s * .985, s * .985, 3, .05)), st = once('cst', () => new RBox(s * .82, s * .82, .02, 2, .01));
  for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) g.add(mesh(geo, core, x * s, y * s + 1.5 * s, z * s));
  for (let f = 0; f < 6; f++) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const o = mesh(st, once('cm' + (f + (r() * 6 | 0)) % 6, () => M.gloss(C[(f + (r() * 6 | 0)) % 6], .25))); const n = s * 1.5 + .002, q = [[a * s, b * s, n], [a * s, b * s, -n], [n, b * s, a * s], [-n, b * s, a * s], [a * s, n, b * s], [a * s, -n, b * s]][f]; o.position.set(q[0], q[1] + 1.5 * s, q[2]); if (f > 3) o.rotation.x = Math.PI / 2; else if (f > 1) o.rotation.y = Math.PI / 2; g.add(o); }
  return g;
}
export function marble(col, r = .4) {
  const map = once('mb' + col, () => canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#e4eef0'; c.fillRect(0, 0, w, h); c.lineWidth = 26; for (let i = 0; i < 4; i++) { c.strokeStyle = i % 2 ? '#fff' : col; c.beginPath(); for (let x = -20; x < w + 20; x += 8) c.lineTo(x, h * (.2 + i * .22) + 18 * Math.sin(x / w * 6.283 * 2 + i)); c.stroke(); } }));
  const o = mesh(once('ms', () => new T.SphereGeometry(1, 32, 24)), once('mm' + col, () => new T.MeshPhysicalMaterial({ map, roughness: .04, clearcoat: 1, clearcoatRoughness: .02 }))); o.scale.setScalar(r); return o;
}

/** Bouwt één voorwerp op het bord; de oorsprong is het midden van de vakken die het bezet. */
export function buildProp(p, map) {
  const r = rng(p.id * 97 + 13 + map.length); let o;
  switch (p.k) {
    case 'block': o = blockStack(p, r); break;
    case 'domino': o = dominoes(p, r); break;
    case 'bricks': o = brickWall(p, r); break;
    case 'crayons': o = crayonPile(p, r); break;
    case 'book': o = book(p.w * .985, p.h, p.d * .985, map === 'bureau' ? p.id + 1 : p.id); break;
    case 'car': o = toyCar(['#d23a2c', '#2a6cc0', '#e9a51f', '#2e8f55'][p.id % 4]); o.rotation.y = (r() - .5) * .16; break;
    case 'train': o = train(); break;
    case 'cube': o = grp(cube3()); o.children[0].rotation.y = .35; break;
    case 'duck': o = prop('duck', 7.6); o.rotation.y = .6; break;
    case 'baseball': o = prop('baseball', 25); o.rotation.y = .5; break;
    case 'eraser': o = prop('eraser', 42); o.scale.set(42, 52, 42); break;
    case 'sticky': o = prop('sticky', 27); o.scale.set(27, p.h / A.props.sticky.size[1], 27); break;
    case 'cup': { o = prop('cup', 23); const s = o.scale.x, ps = ['pencilA', 'pencilB', 'penB', 'penR', 'pencilA']; ps.forEach((n, i) => { const c = prop(n, 24), a = i / ps.length * 6.28 + .4, h = new T.Group(); c.rotation.z = Math.PI / 2 * (i % 2 ? 1 : -1); c.position.y = A.props[n].size[0] * 12 + .12; h.add(c); h.position.set(Math.cos(a) * .35, 0, Math.sin(a) * .35); h.rotation.set(Math.sin(a) * .16, 0, -Math.cos(a) * .16); h.scale.setScalar(1 / s); h.position.multiplyScalar(1 / s); o.add(h); }); break; }
  }
  const g = new T.Group(); g.add(o); if (p.flip) g.rotation.y = Math.PI; g.position.set(p.x + p.w / 2 - 7, p.base, p.y + p.d / 2 - 5); g.userData.prop = p; return g;
}
