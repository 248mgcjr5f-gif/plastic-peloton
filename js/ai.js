// De computer denkt per soldaatje: waar kan ik staan, wat kan ik daar raken, en wie kan mij daar raken?
import { W, ROLES } from './data.js';
import { at, dist, reach, odds, targets, canAttack, alive, specialOk, cover, doMove, doAttack, doDefend, doWatch, doSpecial, inside, unitAt } from './rules.js';

const ORDER = ['radio', 'scout', 'sniper', 'bazooka', 'rifle', 'charge', 'medic', 'officer'];
const LEVEL = { makkelijk: { noise: 4, fear: .05, special: .35, watch: .2, push: .3, kill: 2 }, normaal: { noise: 1.6, fear: .15, special: .8, watch: .5, push: .4, kill: 4 }, moeilijk: { noise: 0, fear: .2, special: 1, watch: .6, push: .55, kill: 7 } };
const VALUE = { officer: 1.5, medic: 1.4, sniper: 1.6, bazooka: 1.5, radio: 1.4, scout: 1.1, rifle: 1, charge: 1.2 };

export const queue = (s, team) => alive(s, team).sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role)).map(u => u.id);

function worth(s, u, t, from, L) {
  const o = odds(s, u, t, from); if (!o.ok) return null;
  const avg = (o.dmg[0] + o.dmg[1]) / 2, p = o.p / 100; let v = p * (Math.min(avg, t.hp) + (avg >= t.hp ? L.kill : 0) + (1 - t.hp / ROLES[t.role].hp) * L.kill * .25) * VALUE[t.role];
  const sp = ROLES[u.role].splash; if (sp) for (const x of s.units) if (!x.dead && x !== t && Math.max(Math.abs(x.x - t.x), Math.abs(x.y - t.y)) <= 1) v += (x.team === u.team ? -1.6 : 1) * sp;
  return v;
}
function bestShot(s, u, from, L = LEVEL.normaal) { let b = null; if (canAttack(s, u)) for (const t of targets(s, u, from)) { const v = worth(s, u, t, from, L); if (v > 0 && (!b || v > b.v)) b = { t, v }; } return b; }
const danger = (s, u, p) => s.strikes.some(k => k.team !== u.team && Math.max(Math.abs(k.x - p.x), Math.abs(k.y - p.y)) <= 1);

function placeScore(s, u, p, L, foes, still) {
  const R = ROLES[u.role]; let v = 0;
  if (danger(s, u, p)) v -= 9;
  for (const f of foes) { const o = odds(s, f, u, f, p); if (o.ok) v -= L.fear * o.p / 100 * Math.min(u.hp, (o.dmg[0] + o.dmg[1]) / 2) * (u.hp <= 4 ? 1.5 : 1); else if (dist(f, p) < 8 && cover(s, f, p)) v += .12; }
  const near = Math.min(...foes.map(f => dist(f, p))), want = s.round > 9 ? 2 : u.role === 'medic' || u.role === 'officer' ? 6 : Math.max(2, R.range * .7);
  v -= Math.max(0, near - want) * (L.push + s.round * .07); if (near < want * .5 && u.role !== 'charge') v -= .8;
  v += at(s, p.x, p.y).h * 1.2; if (still) v += .1;
  if (u.role === 'medic') { const hurt = alive(s, u.team).filter(a => a !== u && a.hp < ROLES[a.role].hp); for (const h of hurt) if (dist(h, p) < 1.5) v += Math.min(4, ROLES[h.role].hp - h.hp) * .9; }
  return v;
}
/** Eén soldaatje laten handelen. Geeft gebeurtenissen terug; `play` speelt ze af tussen bewegen en handelen. */
export async function act(s, id, play) {
  const u = s.units[id]; if (!u || u.dead || s.winner !== null) return;
  const L = LEVEL[s.opts.level] || LEVEL.normaal, foes = alive(s, 1 - u.team), noise = () => (s.rng() - .5) * 2 * L.noise;
  if (!foes.length) return;
  if (!u.acted && ROLES[u.role].special && s.rng() < L.special) { const sp = pickSpecial(s, u, false); if (sp) await play(doSpecial(s, u, ...sp)); }
  if (!u.moved && s.winner === null) {
    const here = { x: u.x, y: u.y }, r = reach(s, u); let best = null;
    const consider = (p, k) => {
      const moved = k !== null, shot = moved && ROLES[u.role].steady ? null : bestShot(s, u, p, L);
      const v = placeScore(s, u, p, L, foes, !moved) + (shot ? shot.v * 1.3 : 0) + noise(); if (!best || v > best.v) best = { v, k };
    };
    consider(here, null); for (const k of r.keys()) consider({ x: k % W, y: k / W | 0 }, k);
    // eerst schieten als dat vanaf hier al goed is en we daarna veiliger kunnen staan
    const now = bestShot(s, u, here, L);
    if (now && best.k !== null && L.noise < 2) { const p = { x: best.k % W, y: best.k / W | 0 }, later = bestShot(s, u, p, L); if (!later || now.v >= later.v) { await play(doAttack(s, u, now.t)); if (s.winner !== null) return; const r2 = reach(s, u); let b = { v: placeScore(s, u, here, L, foes.filter(f => !f.dead), true), k: null }; for (const k of r2.keys()) { const v = placeScore(s, u, { x: k % W, y: k / W | 0 }, L, foes.filter(f => !f.dead).length ? foes.filter(f => !f.dead) : foes, false); if (v > b.v + .4) b = { v, k }; } best = b; } }
    if (best.k !== null) { const path = reach(s, u).path(best.k); if (path.length) await play(doMove(s, u, path)); }
  }
  if (u.dead || u.acted || s.winner !== null) return;
  const sp = ROLES[u.role].special && s.rng() < L.special && pickSpecial(s, u, true), shot = bestShot(s, u, u, L);
  if (sp && (!shot || shot.v < 2.6)) return play(doSpecial(s, u, ...sp));
  if (shot) return play(doAttack(s, u, shot.t));
  const near = Math.min(...alive(s, 1 - u.team).map(f => dist(f, u)));
  if (canAttack(s, u) && near < ROLES[u.role].range + 5 && s.rng() < L.watch * .7) return play(doWatch(s, u));
  return play(doDefend(s, u));
}
function pickSpecial(s, u, after) {
  const k = ROLES[u.role].special, foes = alive(s, 1 - u.team), pals = alive(s, u.team).filter(a => a !== u);
  if (k === 'mark') { const c = foes.filter(t => specialOk(s, u, t.x, t.y)).map(t => [t, VALUE[t.role] * pals.filter(p => !p.acted && dist(p, t) < ROLES[p.role].range + ROLES[p.role].move * .6).length]).sort((a, b) => b[1] - a[1])[0]; return c && c[1] > 1 ? [c[0].x, c[0].y] : null; }
  if (k === 'heal') { const c = pals.filter(t => specialOk(s, u, t.x, t.y)).sort((a, b) => a.hp - ROLES[a.role].hp - (b.hp - ROLES[b.role].hp))[0]; return c && (ROLES[c.role].hp - c.hp >= 3 || after) ? [c.x, c.y] : null; }
  if (k === 'order') { const c = pals.filter(t => t.acted && specialOk(s, u, t.x, t.y)).map(t => { const a = t.acted, m = t.moved; t.acted = t.moved = false; const b = bestShot(s, t, t); t.acted = a; t.moved = m; return [t, b ? b.v : 0]; }).sort((a, b) => b[1] - a[1])[0]; return c && c[1] > 1.2 ? [c[0].x, c[0].y] : null; }
  if (k === 'marbles') {
    let b = null; for (const f of foes) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = f.x + dx, y = f.y + dy; if (!specialOk(s, u, x, y)) continue; let v = 0; for (const t of s.units) if (!t.dead && Math.max(Math.abs(t.x - x), Math.abs(t.y - y)) <= 1) v += t.team === u.team ? -4 : t.x === x && t.y === y ? 3 : 2; if (!b || v > b.v) b = { v, x, y }; }
    return b && b.v >= (after ? 3 : 4) ? [b.x, b.y] : null;
  }
  return null;
}
