// Pure spelregels: geen three.js en geen DOM. Elke actie past de toestand aan en geeft
// een lijst gebeurtenissen terug die de weergave één voor één afspeelt.
import { W, H, ROLES, SPECIALS, ARMY, buildMap } from './data.js';

export const at = (s, x, y) => s.cell[y * W + x];
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const unitAt = (s, x, y) => s.units.find(u => !u.dead && u.x === x && u.y === y);
export const alive = (s, t) => s.units.filter(u => !u.dead && u.team === t);
const roll = (s, [a, b]) => a + Math.floor(s.rng() * (b - a + 1));

export function newGame(opts, rng = Math.random) {
  const map = buildMap(opts.map);
  const s = { opts, map: opts.map, props: map.props, cell: map.cell, units: [], strikes: [], broken: [], turn: opts.first ?? 0, round: 1, winner: null, stats: [{ dmg: 0, shots: 0, hits: 0 }, { dmg: 0, shots: 0, hits: 0 }], rng };
  const slots = [[0, 1], [0, 3], [1, 4], [1, 2], [0, 5], [0, 7], [0, 8], [1, 6]];
  const order = ['sniper', 'rifle', 'charge', 'scout', 'officer', 'bazooka', 'radio', 'medic'];
  for (const team of [0, 1]) ARMY.forEach((role, i) => {
    let [x, y] = slots[order.indexOf(role)];
    if (at(s, x, y).ob) { const o = [[0, 0], [0, 9], [0, 2], [0, 4], [0, 6], [1, 5]].find(([a, b]) => !at(s, a, b).ob && !s.units.some(u => u.team === 0 && u.x === a && u.y === b) && !slots.some(q => q[0] === a && q[1] === b)); [x, y] = o; }
    if (team) { x = W - 1 - x; y = H - 1 - y; }
    s.units.push({ id: team * 8 + i, team, role, x, y, hp: ROLES[role].hp, face: team ? -1 : 1, moved: false, acted: false, def: false, watch: false, cd: 0, marked: false, dead: false });
  });
  return s;
}
export function serialize(s) { const { rng, props, cell, ...rest } = s; return JSON.stringify(rest); }
export function restore(json, rng = Math.random) {
  const s = typeof json === 'string' ? JSON.parse(json) : json, m = buildMap(s.map);
  s.props = m.props; s.cell = m.cell; s.rng = rng; s.broken.forEach(id => clearProp(s, id)); return s;
}
function clearProp(s, id) { for (const c of s.cell) if (c.prop === id) { c.ob = 0; c.frag = false; c.prop = -1; } }

// ---- bewegen
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function reach(s, u, extra = 0) {
  const max = ROLES[u.role].move + extra, best = new Map([[u.y * W + u.x, { c: 0, p: -1 }]]), q = [[0, u.x, u.y]];
  const open = (x, y) => inside(x, y) && !at(s, x, y).ob;
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]); const [c, x, y] = q.shift(), k = y * W + x; if (best.get(k).c < c) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (!open(nx, ny)) continue;
      const o = unitAt(s, nx, ny); if (o && o.team !== u.team) continue;
      const dh = at(s, nx, ny).h - at(s, x, y).h; if (Math.abs(dh) > .6) continue;
      if (dx && dy && (!open(x + dx, y) || !open(x, y + dy))) continue;
      const nc = c + (dx && dy ? 1.5 : 1) + (dh > .2 ? .5 : 0), nk = ny * W + nx;
      if (nc <= max + 1e-6 && !(best.get(nk)?.c <= nc)) { best.set(nk, { c: nc, p: k }); q.push([nc, nx, ny]); }
    }
  }
  const out = new Map();
  for (const [k, v] of best) if (v.c > 0 && !unitAt(s, k % W, k / W | 0)) out.set(k, v.c);
  out.path = k => { const r = []; while (best.get(k)?.p >= 0) { r.unshift([k % W, k / W | 0]); k = best.get(k).p; } return r; };
  return out;
}

// ---- zicht en dekking
export function los(s, a, b, low = false) {
  const ha = at(s, a.x, a.y).h + 1.15, hb = at(s, b.x, b.y).h + (low ? .6 : .85), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
  if (L < 1.5) return true;
  const n = Math.ceil(L * 5);
  for (const off of [0, .28, -.28]) {
    let ok = true;
    for (let i = 1; i < n && ok; i++) {
      const t = i / n, w = Math.min(1, Math.min(t, 1 - t) * 4), px = a.x + dx * t - dy / L * off * w, py = a.y + dy * t + dx / L * off * w, x = Math.round(px), y = Math.round(py);
      if ((x === a.x && y === a.y) || (x === b.x && y === b.y) || !inside(x, y)) continue;
      const c = at(s, x, y); if (c.h + c.ob > ha + (hb - ha) * t) ok = false;
    }
    if (ok) return true;
  }
  return false;
}
/** 0 = geen, 1 = half, 2 = vol. from = waar het schot vandaan komt, p = waar het doel staat. */
export function cover(s, from, p) {
  const dx = from.x - p.x, dy = from.y - p.y, L = Math.hypot(dx, dy); if (L < 1.5) return 0;
  const h = at(s, p.x, p.y).h; let best = 0;
  for (const [x, y, w] of [[Math.sign(dx), 0, Math.abs(dx)], [0, Math.sign(dy), Math.abs(dy)]]) {
    if (w / L < .42 || (!x && !y) || !inside(p.x + x, p.y + y)) continue;
    const c = at(s, p.x + x, p.y + y), t = c.h + c.ob - h; best = Math.max(best, t >= .75 ? 2 : t >= .35 ? 1 : 0);
  }
  return best;
}
/** Voorspelling van een schot; from mag een ander vak zijn dan waar u staat. */
export function odds(s, u, t, from = u, tp = t) {
  const R = ROLES[u.role], d = dist(from, tp), parts = [];
  if (d > R.range + .01) return { ok: false, why: 'Te ver weg' };
  if (d < R.min) return { ok: false, why: 'Te dichtbij' };
  if (!los(s, from, tp, t.def)) return { ok: false, why: 'Geen vrij zicht' };
  let p = R.acc; parts.push(['Basis', R.acc]);
  const far = -Math.round(Math.max(0, d - R.range / 2) * (R.steady ? 3 : 7)); if (far) parts.push(['Afstand', far]);
  const cv = cover(s, from, tp), dh = at(s, from.x, from.y).h - at(s, tp.x, tp.y).h, cp = cv ? -(cv === 2 ? 40 : 20) : 0; if (cp) parts.push([cv === 2 ? 'Volle dekking' : 'Halve dekking', cp]);
  if (dh > .35) parts.push(['Hoger terrein', 15]); else if (dh < -.35) parts.push(['Lager terrein', -10]);
  if (t.def) parts.push(['Verdedigt', -15]);
  if (t.marked) parts.push(['Gemarkeerd', 25]);
  p = Math.max(5, Math.min(95, parts.reduce((a, b) => a + b[1], 0)));
  let dm = [...R.dmg]; if (t.marked) dm = dm.map(x => x + 1); if (t.def) dm = dm.map(x => Math.ceil(x / 2));
  return { ok: true, p, dmg: dm, parts, cover: cv, d };
}
export function canAttack(s, u) { const R = ROLES[u.role]; return !u.dead && !u.acted && !(R.steady && u.moved) && !(R.reload && u.cd > 0); }
export function targets(s, u, from = u) { return s.units.filter(t => !t.dead && t.team !== u.team && odds(s, u, t, from).ok); }

// ---- handelen
function hurt(s, t, n, ev, by) {
  if (t.dead) return; n = Math.min(n, t.hp); t.hp -= n; if (by !== undefined && by !== t.team) s.stats[by].dmg += n;
  ev.push({ e: 'hurt', id: t.id, n, hp: t.hp }); if (t.hp <= 0) { t.dead = true; ev.push({ e: 'die', id: t.id }); }
}
function blast(s, x, y, dmg, edge, ev, by, skip) {
  for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (inside(xx, yy)) {
    const c = at(s, xx, yy); if (c.frag) { const id = c.prop; clearProp(s, id); s.broken.push(id); ev.push({ e: 'break', prop: id, x, y }); }
    const t = unitAt(s, xx, yy); if (t && t !== skip) { const n = xx === x && yy === y ? dmg : edge; hurt(s, t, t.def ? Math.ceil(n / 2) : n, ev, by); }
  }
}
function fire(s, u, t, ev, react) {
  const o = odds(s, u, t); if (!o.ok) return; const p = react ? Math.max(5, o.p - 10) : o.p, hit = s.rng() * 100 < p, R = ROLES[u.role];
  s.stats[u.team].shots++; if (hit) s.stats[u.team].hits++;
  let tx = t.x, ty = t.y;
  if (R.splash) {
    if (!hit) { const n = DIRS.map(([a, b]) => [t.x + a, t.y + b]).filter(([a, b]) => inside(a, b) && dist({ x: a, y: b }, u) >= 1.9); [tx, ty] = n[Math.floor(s.rng() * n.length)] || [tx, ty]; }
    ev.push({ e: 'rocket', id: u.id, x: tx, y: ty, hit, target: t.id });
    if (hit) hurt(s, t, roll(s, o.dmg), ev, u.team); blast(s, tx, ty, hit ? 0 : R.splash, R.splash, ev, u.team, hit ? t : null);
  } else { ev.push({ e: 'shot', id: u.id, target: t.id, hit, react }); if (hit) hurt(s, t, roll(s, o.dmg), ev, u.team); }
}
export function doMove(s, u, path) {
  const ev = []; u.moved = true; u.def = false; u.watch = false;
  for (const [x, y] of path) {
    u.x = x; u.y = y; ev.push({ e: 'step', id: u.id, x, y });
    if (unitAt2(s, u)) continue; // loopt langs een maatje, daar kan niet op gereageerd worden
    for (const w of s.units) if (!w.dead && w.team !== u.team && w.watch && odds(s, w, u).ok) { w.watch = false; ev.push({ e: 'react', id: w.id }); fire(s, w, u, ev, true); if (u.dead) return win(s, ev); }
  }
  return ev;
}
const unitAt2 = (s, u) => s.units.some(o => o !== u && !o.dead && o.x === u.x && o.y === u.y);
export function doAttack(s, u, t) { const ev = [{ e: 'aim', id: u.id, x: t.x, y: t.y }]; u.acted = true; if (ROLES[u.role].reload) u.cd = ROLES[u.role].reload; fire(s, u, t, ev); return win(s, ev); }
export function doDefend(s, u) { u.acted = u.moved = true; u.def = true; return [{ e: 'defend', id: u.id }]; }
export function doWatch(s, u) { u.acted = u.moved = true; u.watch = true; return [{ e: 'watch', id: u.id }]; }
export function specialOk(s, u, x, y) {
  const S = SPECIALS[ROLES[u.role].special]; if (!S || u.acted || u.cd > 0 || !inside(x, y)) return false;
  const d = dist(u, { x, y }), t = unitAt(s, x, y); if (d > S.range + .01) return false;
  switch (ROLES[u.role].special) {
    case 'order': return !!t && t !== u && t.team === u.team && (t.acted || t.moved);
    case 'heal': return !!t && t !== u && t.team === u.team && t.hp < ROLES[t.role].hp;
    case 'mark': return !!t && t.team !== u.team && !t.marked && los(s, u, t, t.def);
    case 'marbles': return d >= 2;
  }
}
export function doSpecial(s, u, x, y) {
  const k = ROLES[u.role].special, t = unitAt(s, x, y), ev = [{ e: 'aim', id: u.id, x, y }]; u.acted = true; u.cd = SPECIALS[k].cd + 1;
  if (k === 'order') { t.acted = t.moved = false; t.def = t.watch = false; ev.push({ e: 'order', id: u.id, target: t.id }); }
  if (k === 'heal') { const n = Math.min(4, ROLES[t.role].hp - t.hp); t.hp += n; ev.push({ e: 'heal', id: u.id, target: t.id, n, hp: t.hp }); }
  if (k === 'mark') { t.marked = true; ev.push({ e: 'mark', id: u.id, target: t.id }); }
  if (k === 'marbles') { s.strikes.push({ team: u.team, x, y }); ev.push({ e: 'call', id: u.id, x, y }); }
  return ev;
}
export function endTurn(s) {
  const ev = []; for (const u of s.units) if (u.team !== s.turn) u.marked = false;
  s.turn = 1 - s.turn; if (s.turn === (s.opts.first ?? 0)) s.round++;
  ev.push({ e: 'turn', team: s.turn, round: s.round });
  const mine = s.strikes.filter(k => k.team === s.turn); s.strikes = s.strikes.filter(k => k.team !== s.turn);
  for (const k of mine) { ev.push({ e: 'marbles', x: k.x, y: k.y }); blast(s, k.x, k.y, 5, 3, ev, s.turn); }
  for (const u of s.units) if (u.team === s.turn && !u.dead) { u.moved = u.acted = u.def = u.watch = false; if (u.cd) u.cd--; }
  ev.push({ e: 'ready', team: s.turn }); return win(s, ev);
}
function win(s, ev) {
  if (s.winner === null) { const a = alive(s, 0).length, b = alive(s, 1).length; if (!a || !b) { s.winner = a ? 0 : b ? 1 : 1 - s.turn; ev.push({ e: 'win', team: s.winner }); } }
  return ev;
}
export const spent = u => u.dead || (u.moved && u.acted);
