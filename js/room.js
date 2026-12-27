// De kinderkamer rond het bord. Eén kamer, drie plekken: het kleed, het bureau en de vloer bij nacht.
import * as T from 'three';
import { RoundedBoxGeometry as RBox } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tex, prop, mesh, canvasTex, book, toyCar, crayon, marble, rng, M, A } from './models.js';

const std = o => new T.MeshStandardMaterial(o);
const sky = { kleed: ['#8ec5ee', '#eaf6ff', 5.5], bureau: ['#27346b', '#f0855a', 1.1], nacht: ['#0a1436', '#25407c', .5] };

function wallpaper(night) {
  return canvasTex(512, 512, (c, S) => {
    c.fillStyle = '#7fb0cf'; c.fillRect(0, 0, S, S); const r = rng(5);
    for (let i = 0; i < 9; i++) { const x = (i % 3) * 170 + 85 + (r() - .5) * 60, y = (i / 3 | 0) * 170 + 85 + (r() - .5) * 60; c.save(); c.translate(x, y); c.rotate((r() - .5) * .8); const s = 26 + r() * 16;
      if (i % 3 === 0) { c.fillStyle = '#f6efdc'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, R = k % 2 ? s * .45 : s; c.lineTo(Math.cos(a) * R, Math.sin(a) * R); } c.fill(); }
      else if (i % 3 === 1) { c.fillStyle = '#f6efdc'; c.beginPath(); c.moveTo(0, -s * 1.4); c.quadraticCurveTo(s * .75, -s * .4, s * .45, s * .8); c.lineTo(-s * .45, s * .8); c.quadraticCurveTo(-s * .75, -s * .4, 0, -s * 1.4); c.fill(); c.fillStyle = '#d9553f'; c.beginPath(); c.moveTo(-s * .45, s * .2); c.lineTo(-s * .95, s * 1.05); c.lineTo(-s * .4, s * .8); c.fill(); c.beginPath(); c.moveTo(s * .45, s * .2); c.lineTo(s * .95, s * 1.05); c.lineTo(s * .4, s * .8); c.fill(); c.fillStyle = '#7fb0cf'; c.beginPath(); c.arc(0, -s * .3, s * .24, 0, 7); c.fill(); }
      else { c.fillStyle = '#eec25a'; c.beginPath(); c.arc(0, 0, s * .6, 0, 7); c.fill(); c.strokeStyle = '#f6efdc'; c.lineWidth = 6; c.beginPath(); c.ellipse(0, 0, s * 1.15, s * .32, 0, 0, 7); c.stroke(); } c.restore(); }
  });
}
function drawing(i) {
  return canvasTex(384, 288, (c, W, H) => {
    c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, W, H); c.lineCap = 'round'; const L = (col, w, ...p) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); p.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
    for (let x = 0; x < W; x += 7) L('#58a14a', 6, [x, H - 30 - (x * 7 % 13)], [x + 4, H]);
    if (i % 3 === 0) { L('#c4392f', 9, [70, 230], [70, 130], [190, 130], [190, 230], [70, 230]); L('#7b4a25', 9, [55, 135], [130, 65], [205, 135]); L('#2f62b5', 8, [115, 230], [115, 180], [145, 180], [145, 230]); c.fillStyle = '#f5c21e'; c.beginPath(); c.arc(315, 60, 32, 0, 7); c.fill(); for (let a = 0; a < 6.3; a += .7) L('#f5c21e', 6, [315 + 42 * Math.cos(a), 60 + 42 * Math.sin(a)], [315 + 60 * Math.cos(a), 60 + 60 * Math.sin(a)]); }
    else if (i % 3 === 1) { L('#3d7c3b', 13, [100, 200], [250, 200], [250, 165], [100, 165], [100, 200]); L('#3d7c3b', 13, [140, 160], [205, 160], [205, 130], [140, 130], [140, 160]); L('#3d7c3b', 10, [205, 145], [300, 128]); for (let x = 115; x < 250; x += 32) { c.strokeStyle = '#333'; c.lineWidth = 7; c.beginPath(); c.arc(x, 214, 12, 0, 7); c.stroke(); } for (const [x, y] of [[330, 100], [350, 130], [318, 145]]) L('#e8752a', 8, [x - 12, y], [x + 12, y]); }
    else { for (let k = 0; k < 6; k++) { c.strokeStyle = ['#d6352b', '#e8852a', '#f0c41c', '#2f9a57', '#2b6fc4', '#7d4bb0'][k]; c.lineWidth = 12; c.beginPath(); c.arc(W / 2, H - 25, 175 - k * 14, Math.PI, 0); c.stroke(); } }
  });
}
function rugTex() {
  const U = 100, w = 18, h = 14; return canvasTex(w * U, h * U, (c, W, H) => {
    c.fillStyle = '#5f8fb8'; c.fillRect(0, 0, W, H); const r = rng(11);
    const blob = (x, y, a, b, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x * U, y * U, a * U, b * U, 0, 0, 7); c.fill(); };
    blob(4.6, 6.9, 1.5, 1.0, '#a9c98a'); blob(13.4, 7.1, 1.5, 1.0, '#a9c98a'); blob(9, 2.6, 2.2, .8, '#a9c98a'); blob(9, 11.4, 2.2, .8, '#a9c98a'); blob(9, 7, 1.5, 1.3, '#3f6f9e'); blob(9, 7, 1.25, 1.06, '#8fc1dd');
    const road = new Path2D(); road.roundRect(2.1 * U, 1.9 * U, 13.8 * U, 10.2 * U, 1.6 * U); road.moveTo(6.6 * U, 1.9 * U); road.lineTo(6.6 * U, 12.1 * U); road.moveTo(11.4 * U, 1.9 * U); road.lineTo(11.4 * U, 12.1 * U); road.moveTo(2.1 * U, 9.2 * U); road.lineTo(6.6 * U, 9.2 * U); road.moveTo(11.4 * U, 4.8 * U); road.lineTo(15.9 * U, 4.8 * U); road.moveTo(6.6 * U, 4.5 * U); road.lineTo(11.4 * U, 4.5 * U); road.moveTo(6.6 * U, 9.5 * U); road.lineTo(11.4 * U, 9.5 * U);
    c.lineJoin = 'round'; c.strokeStyle = '#efe8d6'; c.lineWidth = 1.16 * U; c.stroke(road); c.strokeStyle = '#75797f'; c.lineWidth = .98 * U; c.stroke(road); c.strokeStyle = '#f3ecd9'; c.lineWidth = .06 * U; c.setLineDash([.34 * U, .28 * U]); c.stroke(road); c.setLineDash([]);
    const house = (x, y, a, b, col, roof) => { c.fillStyle = 'rgba(30,40,60,.25)'; c.fillRect((x + .08) * U, (y + .1) * U, a * U, b * U); c.fillStyle = col; c.fillRect(x * U, y * U, a * U, b * U); c.fillStyle = roof; c.fillRect(x * U, y * U, a * U, b * .52 * U); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x * U, (y + b * .5) * U, a * U, .05 * U); c.fillStyle = '#f7edcf'; for (let i = 0; i < 3; i++) c.fillRect((x + a * (.14 + i * .28)) * U, (y + b * .66) * U, a * .15 * U, b * .2 * U); };
    house(3.2, 3.0, 1.3, .9, '#e6b04a', '#c4523b'); house(5, 3.1, .85, .8, '#eee0c4', '#456f9c'); house(3.1, 10.1, 1.1, .9, '#eee0c4', '#c4523b'); house(12.6, 2.9, 1.2, .9, '#eee0c4', '#c4523b'); house(12.7, 9.9, 1.4, 1, '#e6b04a', '#456f9c'); house(7.6, 5.3, .5, .5, '#eee0c4', '#c4523b'); house(14.5, 10, .7, .9, '#d88', '#7a3b4a');
    for (let i = 0; i < 26; i++) { const x = [4.6, 13.4, 9, 9][i % 4] + (r() - .5) * 2.4, y = [6.9, 7.1, 2.6, 11.4][i % 4] + (r() - .5) * 1.1; blob(x + .04, y + .06, .19, .19, 'rgba(20,50,30,.35)'); blob(x, y, .18, .18, '#4d8a4f'); blob(x - .04, y - .05, .09, .09, '#7bb06f'); }
    for (const [x, y, v] of [[6.6, 3.3, 1], [11.4, 10.6, 1], [4.2, 1.9, 0], [13.4, 12.1, 0]]) { c.fillStyle = '#f3ecd9'; for (let i = -2; i <= 2; i++) v ? c.fillRect((x + i * .18 - .05) * U, (y - .3) * U, .1 * U, .6 * U) : c.fillRect((x - .3) * U, (y + i * .18 - .05) * U, .6 * U, .1 * U); }
    c.strokeStyle = '#d95a40'; c.lineWidth = .5 * U; c.strokeRect(.25 * U, .25 * U, W - .5 * U, H - .5 * U); c.strokeStyle = '#f3ecd9'; c.lineWidth = .1 * U; c.strokeRect(.58 * U, .58 * U, W - 1.16 * U, H - 1.16 * U);
    for (let i = 0; i < 60000; i++) { c.fillStyle = r() < .5 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.065)'; c.fillRect(r() * W, r() * H, 3, 3); }
  });
}
const pileTex = () => tex('pile_n', { rep: [5, 4] });

export function buildRoom(map) {
  const g = new T.Group(), add = (...o) => (g.add(...o), o[0]), desk = map === 'bureau', night = map === 'nacht', r = rng(3), fy = desk ? -18 : 0, bz = desk ? -10.5 : -33, fx = 46, fz = 46, anim = [];
  // vloer
  const floorM = std({ map: tex('floor', { srgb: true, rep: [3.2, 3.2] }), normalMap: tex('floor_n', { rep: [3.2, 3.2] }), roughnessMap: tex('floor_r', { rep: [3.2, 3.2] }), roughness: .8, color: '#d8b48c', envMapIntensity: .9 });
  const fl = mesh(new T.PlaneGeometry(110, 110), floorM, 0, fy - .005, 8, -Math.PI / 2); fl.castShadow = false; add(fl);
  // wanden
  const wt = wallpaper(); wt.wrapS = wt.wrapT = T.RepeatWrapping; wt.repeat.set(7, 3.4); const wallM = std({ map: wt, roughness: .95 }), white = std({ color: '#efe9dc', roughness: .5 }), cream = std({ color: '#e7dcc0', roughness: .55 });
  const wall = (x, z, ry, w) => { const o = new T.Group(); o.position.set(x, fy, z); o.rotation.y = ry; const p = mesh(new T.PlaneGeometry(w, 60), wallM, 0, 30, 0); p.castShadow = false; o.add(p, mesh(new RBox(w, 3.2, .7, 2, .2), white, 0, 1.6, .2)); if (!desk) { o.add(mesh(new T.BoxGeometry(w, 13, .25), white, 0, 8.5, .1), mesh(new RBox(w, .8, .9, 2, .2), white, 0, 15.2, .3)); for (let i = -w / 2 + 3; i < w / 2; i += 5.2) o.add(mesh(new RBox(4, 9, .3, 1, .1), cream, i, 9, .2)); } add(o); return o; };
  const back = wall(0, bz, 0, 110); wall(-fx, 8, Math.PI / 2, 110); wall(fx, 8, -Math.PI / 2, 110); const front = wall(0, fz, Math.PI, 110);
  // raam: licht paneel met roeden en gordijnen
  const [s0, s1, si] = sky[map]; const win = new T.Group(), sm = new T.MeshBasicMaterial({ map: canvasTex(256, 256, (c, S) => { const G = c.createLinearGradient(0, 0, 0, S); G.addColorStop(0, s0); G.addColorStop(1, s1); c.fillStyle = G; c.fillRect(0, 0, S, S); if (night) { c.fillStyle = '#fff'; for (let i = 0; i < 40; i++) c.fillRect(r() * S, r() * S * .8, 1.5, 1.5); c.beginPath(); c.arc(170, 70, 17, 0, 7); c.fill(); } else { c.fillStyle = desk ? '#1d2440' : '#7fae74'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(i * 34, S - 4, 26 + r() * 22, 0, 7); c.fill(); } } }), toneMapped: false }); sm.color.setScalar(si);
  win.add(mesh(new T.PlaneGeometry(24, 26), sm, 0, 0, .1)); win.children[0].castShadow = false; for (const x of [-12.5, 0, 12.5]) win.add(mesh(new RBox(x ? 1.6 : .8, 28, 1, 2, .1), white, x, 0, .6)); for (const y of [-13.5, 0, 13.5]) win.add(mesh(new RBox(y ? 27 : 24, y ? 1.6 : .7, y < 0 ? 3 : 1, 2, .1), white, 0, y, y < 0 ? 1.4 : .6));
  const cur = new T.PlaneGeometry(9, 33, 60, 1), cp = cur.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 4.4) * .55 + Math.sin(cp.getX(i) * 1.7) * .3); cur.computeVertexNormals(); const cm = std({ color: desk || night ? '#d8a13a' : '#e8b23f', roughness: .95, side: 2, normalMap: tex('wool_n', { rep: [4, 12] }) }); for (const x of [-16, 16]) win.add(mesh(cur, cm, x, -1.5, 2)); win.add(mesh(new T.CylinderGeometry(.35, .35, 46, 12), std({ color: '#8d5a34', roughness: .5 }), 0, 15.6, 2, 0, 0, Math.PI / 2));
  if (desk) { win.position.set(13, fy + 41, bz + .1); win.scale.setScalar(.8); } else { win.position.set(-fx + .1, fy + 32, -4); win.rotation.y = Math.PI / 2; } add(win);
  // deur in de voorste wand, met panelen
  const door = new T.Group(); door.add(mesh(new RBox(22, 50, .8, 2, .1), cream, 0, 25, 0), mesh(new RBox(25, 52, .5, 2, .1), white, 0, 26, -.3)); for (const x of [-5, 5]) for (const [y, h] of [[13, 18], [36, 20]]) door.add(mesh(new RBox(7.4, h, .5, 2, .2), white, x, y, .35)); door.add(mesh(new T.SphereGeometry(.9, 20, 16), std({ color: '#c9a24e', metalness: 1, roughness: .25 }), 9, 24, 1.4)); door.position.set(16, fy, fz - .6); door.rotation.y = Math.PI; add(door);
  // boekenplank in de hoek
  const shelf = new T.Group(), oak = std({ map: tex('oak', { srgb: true }), roughness: .6 }); for (const x of [-10, 10]) shelf.add(mesh(new T.BoxGeometry(.8, 40, 8), oak, x, 20, 0)); shelf.add(mesh(new T.BoxGeometry(20, 40, .4), oak, 0, 20, -4)); for (let i = 0; i < 5; i++) { shelf.add(mesh(new T.BoxGeometry(20, .8, 8), oak, 0, 1 + i * 9.6, 0)); if (i < 4) { let x = -9; while (x < (i % 2 ? 3 : 7)) { const w = .7 + r() * 1.1, h = 5 + r() * 2.8; shelf.add(mesh(new T.BoxGeometry(w * .94, h, 5.5), std({ color: ['#a5322b', '#234a86', '#2d7d6b', '#d99a2b', '#6b3f78', '#ded3bb', '#23272e'][r() * 7 | 0], roughness: .6 }), x + w / 2, 1.4 + i * 9.6 + h / 2, 0)); x += w; } } } shelf.position.set(-22, fy, fz - 5); shelf.rotation.y = Math.PI; add(shelf);

  if (!desk) {
    // bed langs de achterwand
    const bed = new T.Group(), bw = std({ map: tex('maple', { srgb: true }), color: '#e8cfa4', roughness: .5 }), W = 50, D = 23; bed.add(mesh(new RBox(W, 3.2, 1.2, 2, .3), bw, 0, 6.5, D / 2), mesh(new RBox(1.4, 22, D + 1, 3, .5), bw, W / 2, 11, 0), mesh(new RBox(1.4, 15, D + 1, 3, .5), bw, -W / 2, 7.5, 0)); for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) bed.add(mesh(new T.CylinderGeometry(.9, .8, 8, 20), bw, x, 4, z));
    const mat = mesh(new RBox(W - 2, 5, D - .6, 5, 1.2), std({ color: '#efeae0', roughness: .9, normalMap: tex('knit_n', { rep: [8, 4] }) }), 0, 10.2, 0); bed.add(mat);
    const bl = new T.PlaneGeometry(34, 34, 90, 90), P = bl.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), v = P.getY(i) + 17; let y = 13.1, z = -D / 2 + .5 + v; const over = z - (D / 2 + .3); if (over > 0) { z = D / 2 + .75 + Math.sin(x * 1.1 + Math.sin(x * .4) * 2) * .55 * Math.min(1, over / 5); y = 13.1 - over - .5 * Math.sin(x * .7) * Math.min(1, over / 6); } else { const e = Math.min(1, -over / 2); y += (Math.sin(x * .55 + z * .3) * .28 + Math.sin(z * .8 - x * .25) * .2) * e - (1 - e) * .15; } P.setXYZ(i, x, y, z); } bl.computeVertexNormals();
    const ck = tex('check', { srgb: true, rep: [4, 4] }); bed.add(mesh(bl, std({ map: ck, color: '#e9b1a4', roughness: .95, side: 2, normalMap: tex('wool_n', { rep: [9, 9] }) }), -6.5, 0, 0)); const pl = prop('pillow', 27); pl.position.set(17.5, 12.4, 1); pl.rotation.y = 1.35; bed.add(pl); bed.position.set(17, 0, bz + D / 2 + 1.3); add(bed);
    const st = prop('stand', 25); st.position.set(-16, 0, bz + 7.4); add(st); const cl = prop('clock', 25); cl.position.set(-13.5, 15.4, bz + 9.5); cl.rotation.y = .25; add(cl); const ap = prop('apple', 25); ap.position.set(-18.5, 15.4, bz + 10); add(ap);
    const bx = prop('box', 27); bx.position.set(-32, 0, -20); bx.rotation.y = .5; add(bx); for (let i = 0; i < 3; i++) { const c = toyCar(['#e9a51f', '#2e8f55', '#d23a2c'][i]); c.scale.setScalar(2.2); c.position.set(-20 + i * 5.4, 0, -13 - i * 1.7); c.rotation.y = .5 + i * .9; add(c); }
    const bt = prop('bootL', 25); bt.position.set(27, 0, 3); bt.rotation.y = -1; add(bt); const b2 = prop('bootL', 25); b2.scale.x = -25; b2.position.set(30.5, 0, 6); b2.rotation.y = -1.5; add(b2);
    for (let i = 0; i < 4; i++) { const b = book(6 - i * .5, .8, 8 - i * .4, i); b.position.set(-22, i * .8, 9); b.rotation.y = .3 + i * .23; add(b); }
    const gp = prop('gamepad', 25); gp.position.set(19, 0, 16); gp.rotation.y = 2.3; add(gp);
    ['#d6352b', '#2b6fc4', '#f0b41c', '#2f9a57', '#7d4bb0'].forEach((c, i) => { const k = crayon(c, 2.3, .16), a = [[-10.8, 6.4, .5], [-12, 5.1, 1.4], [10.4, -7.3, 2.1], [11.6, 6.7, -.4], [-11.3, -6.2, .2]][i]; k.position.set(a[0], .17, a[1]); k.rotation.y = a[2]; add(k); });
    [['#2b6fc4', 9.9, 7.9], ['#d6352b', 10.8, 8.3], ['#2f9a57', -10.6, -7.6], ['#e8752a', 12.4, -3.1], ['#7d4bb0', -12.2, 1.2]].forEach(([c, x, z]) => { const m = marble(c, .42); m.position.set(x, .42, z); m.rotation.set(x, z, 1); add(m); });
  }
  // tekeningen aan de muur
  const dz = bz + .5; (desk ? [[-22, 14, 0], [-13, 17, 1], [-4, 12.5, 2]] : [[-34, 27, 0], [-23, 30, 1], [8, 32, 2], [21, 28, 1], [33, 32, 0]]).forEach(([x, y, i], k) => { const o = mesh(new T.PlaneGeometry(8.4, 6.3), std({ map: drawing(i), roughness: .9 }), x, y, dz, 0, 0, (r() - .5) * .12); o.castShadow = false; add(o); for (const s of [-3.6, 3.6]) add(mesh(new T.PlaneGeometry(1.8, .7), std({ color: '#f0d26a', roughness: .6, transparent: true, opacity: .85 }), x + s, y + 2.9, dz + .05, 0, 0, s > 0 ? -.7 : .7)); });
  if (!desk) { const d = prop('dart', 25); d.position.set(-4, 21, bz + .4); add(d); }
  // slinger met lampjes
  const lampM = new T.MeshBasicMaterial({ toneMapped: false }), cols = ['#ff6a4d', '#ffc23d', '#62c7ff', '#7be07a', '#ff8fd0'], n = 34, I = new T.InstancedMesh(new T.SphereGeometry(.42, 12, 10), lampM, n), mt = new T.Matrix4(), cl = new T.Color(), pts = [];
  for (let i = 0; i < n; i++) { const x = -50 + i * 3.05, y = (desk ? 24 : 41) - Math.abs(Math.sin(i * Math.PI / 6.8)) * 3.6 + 3; pts.push(new T.Vector3(x, y + .5, bz + 1)); mt.makeTranslation(x, y, bz + 1.1); I.setMatrixAt(i, mt); cl.set(cols[i % 5]).multiplyScalar(night ? 3.6 : desk ? 3.4 : 1.5); I.setColorAt(i, cl); } add(I, mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 160, .07, 5), std({ color: '#2b3a2e' })));

  if (map === 'kleed') {
    const rug = mesh(new RBox(18, .3, 14, 3, .12), [0, 1, 2, 3, 4, 5].map(i => i === 2 ? std({ map: rugTex(), roughness: 1, normalMap: pileTex(), normalScale: new T.Vector2(1.6, 1.6) }) : std({ color: '#d95a40', roughness: 1 })), 0, -.15, 0); g.children.forEach(o => o !== rug && (o.position.y -= .3)); add(rug);
    const F = new T.InstancedMesh(new T.CylinderGeometry(.028, .02, 1, 5), std({ color: '#efe4cb', roughness: 1 }), 260), o = new T.Object3D(); for (let i = 0; i < 260; i++) { o.position.set((i % 2 ? 1 : -1) * 9.42, -.26, -6.9 + (i >> 1) * .1065); o.rotation.set((r() - .5) * .5, 0, Math.PI / 2 + (i % 2 ? -.12 : .12)); o.scale.y = .8 + r() * .35; o.updateMatrix(); F.setMatrixAt(i, o.matrix); } F.receiveShadow = true; add(F);
  }
  if (night) {
    const t = prop('torch', 27); t.position.set(-10.6, .05, 7.2); t.rotation.y = Math.PI / 2 + .62; add(t);
    const stars = new T.InstancedMesh(new T.CircleGeometry(.42, 5), new T.MeshBasicMaterial({ color: new T.Color('#b9ff9e').multiplyScalar(1.2), toneMapped: false }), 60), o = new T.Object3D(); for (let i = 0; i < 60; i++) { o.position.set(-44 + r() * 88, 20 + r() * 34, bz + .3); o.rotation.z = r() * 6; o.scale.setScalar(.5 + r() * .9); o.updateMatrix(); stars.setMatrixAt(i, o.matrix); } add(stars);
    for (let i = 0; i < 3; i++) { const b = book(5 - i * .5, .7, 6.5 - i * .5, i + 3); b.position.set(4, i * .7, 9.8); b.rotation.y = .3 + i * .3; add(b); }
  }
  if (desk) {
    const top = std({ map: tex('oak', { srgb: true, rep: [2.4, 1.2] }), normalMap: tex('oak_n', { rep: [2.4, 1.2] }), roughness: .42, color: '#e3b98a' }); add(mesh(new RBox(38, 1.1, 20, 3, .25), top, 1, -.55, -.4)); for (const x of [-16, 18]) for (const z of [-8, 7]) add(mesh(new T.BoxGeometry(1.4, 17, 1.4), oak, x, -9.4, z));
    const mat = mesh(new RBox(16.4, .06, 11.6, 2, .03), std({ roughness: .85, map: canvasTex(1640, 1160, (c, W, H) => { c.fillStyle = '#37505f'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(225,235,230,.32)'; c.lineWidth = 2; for (let i = 0; i <= 14; i++) { c.beginPath(); c.moveTo(120 + i * 100, 80); c.lineTo(120 + i * 100, 1080); c.stroke(); } for (let i = 0; i <= 10; i++) { c.beginPath(); c.moveTo(120, 80 + i * 100); c.lineTo(1520, 80 + i * 100); c.stroke(); } c.strokeStyle = 'rgba(240,245,240,.6)'; c.lineWidth = 5; c.strokeRect(120, 80, 1400, 1000); c.fillStyle = 'rgba(240,245,240,.75)'; c.font = '26px sans-serif'; for (let i = 0; i <= 14; i++) c.fillText(i, 114 + i * 100, 1112); }) }), 0, -.03, 0); add(mat); g.children.forEach(o => { if (o !== mat) o.position.y -= .06; });
    const l = prop('lamp', 21); l.position.set(-13.2, -.06, -7); l.rotation.y = .72; add(l); const cl = prop('clock', 23); cl.position.set(12.4, -.06, -8); cl.rotation.y = -.35; add(cl);
    const ap = prop('apple', 25); ap.position.set(12.6, -.06, 5.4); ap.rotation.y = 1; add(ap); const to = prop('torch', 25); to.position.set(-13, -.06, 5.6); to.rotation.y = .5; add(to); const gp = prop('gamepad', 20); gp.position.set(15.5, -.06, -1.8); gp.rotation.y = -1.9; add(gp);
    for (let i = 0; i < 4; i++) { const b = book(5.2 - i * .4, .8, 6.6 - i * .4, i + 2); b.position.set(4.5 + i * .1, -.06 + i * .8, -8.1); b.rotation.y = Math.PI / 2 + i * .12; add(b); }
    ['pencilA', 'penR', 'pencilB'].forEach((n, i) => { const p = prop(n, 25); p.position.set([-3, 4.6, 10.8][i], -.05, [7.4, 7.8, 8][i]); p.rotation.y = [.1, -.2, .7][i]; add(p); });
    const hand = std({ color: '#fbf8f0', roughness: .9, map: drawing(1) }); const pa = mesh(new T.PlaneGeometry(6.4, 4.8), hand, -12, .0, -.6, -Math.PI / 2, 0, .3); add(pa);
  }
  return { g, anim };
}

/** Licht per plek. Geeft de instellingen voor de kleurcorrectie terug. */
export function lightRoom(scene, map, shadow) {
  const L = new T.Group(), key = (l, r) => { l.castShadow = true; l.shadow.mapSize.set(shadow, shadow); l.shadow.radius = r; l.shadow.bias = -.0004; l.shadow.normalBias = .02; L.add(l, l.target); return l; };
  scene.environment = A.env; scene.background = new T.Color('#0b0d14');
  if (map === 'kleed') {
    scene.environmentIntensity = .72; const s = key(new T.DirectionalLight('#ffe2b4', 7.4), 3); s.position.set(-38, 33, -13); const c = s.shadow.camera; c.left = -24; c.right = 24; c.top = 20; c.bottom = -20; c.near = 5; c.far = 95; s.shadow.normalBias = .03;
    // onzichtbaar raamkozijn dat de zon in vlakken over het kleed laat vallen
    const inv = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), f = new T.Group(); for (const [x, y, w, h] of [[0, 0, .8, 40], [0, 1.5, 60, .7], [-25.5, 0, 16, 60], [25.5, 0, 16, 60], [0, 26, 60, 20], [0, -26, 60, 20]]) { const o = new T.Mesh(new T.BoxGeometry(w, h, .3), inv); o.position.set(x, y, 0); o.castShadow = true; f.add(o); } f.position.copy(s.position).multiplyScalar(.62); f.lookAt(0, 0, 0); L.add(f);
    const h = new T.HemisphereLight('#d9eaff', '#d8a274', .7); L.add(h); scene.add(L); return { L, grade: { exposure: 1.04, sat: 1.1, lift: .004, vig: .42, tint: [1.0, 1, .99] }, key: s };
  }
  if (map === 'bureau') {
    scene.environmentIntensity = .16; const s = key(new T.SpotLight('#ffd49a', 2600, 70, .82, .7, 2), 5); s.position.set(-8, 16.5, -3.4); s.target.position.set(1.2, 0, .6); s.shadow.camera.near = 4; s.shadow.camera.far = 45; const f = new T.DirectionalLight('#7088ff', .75); f.position.set(14, 14, -9); L.add(f); const w = new T.PointLight('#ff9a52', 90, 50, 2); w.position.set(12, 8, 12); L.add(w); L.add(new T.HemisphereLight('#6a7cc0', '#7a4c30', .5));
    scene.add(L); return { L, grade: { exposure: 1.0, sat: 1.1, lift: .01, vig: .7, tint: [1.02, 1, .99] }, key: s };
  }
  scene.environmentIntensity = .07; const s = key(new T.SpotLight('#ffe3b0', 88, 80, .6, .6, .85), 4); s.position.set(-9.2, 3.6, 6.2); s.target.position.set(3.4, -.6, -2.2); s.shadow.camera.near = 1; s.shadow.camera.far = 60;
  const m = new T.DirectionalLight('#7fa4ff', 1.15); m.position.set(-20, 30, -8); L.add(m); const p = new T.PointLight('#ff8f4d', 160, 60, 2); p.position.set(12, 9, -10); L.add(p); L.add(new T.HemisphereLight('#6d8ae0', '#3a3050', 1.15));
  scene.add(L); return { L, grade: { exposure: 1.12, sat: 1.05, lift: .014, vig: .7, tint: [.97, .99, 1.05] }, key: s };
}
