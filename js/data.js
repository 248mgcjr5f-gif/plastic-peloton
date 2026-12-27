// Alles wat je aan het spel kunt bijstellen zonder code te lezen: rollen, legers en slagvelden.
export const W = 14, H = 10;

export const ROLES = {
  rifle:   { name: 'Geweerschutter', short: 'Schutter', mesh: 'rifle', hp: 8, move: 4, range: 7, min: 0, dmg: [3, 4], acc: 85, special: null, scale: .8,
             text: 'De ruggengraat van het peloton. Doet alles redelijk goed.' },
  charge:  { name: 'Stormsoldaat', short: 'Stormer', mesh: 'charge', hp: 9, move: 5, range: 4, min: 0, dmg: [4, 5], acc: 90, special: null, scale: .8,
             text: 'Snel en hard van dichtbij, waardeloos van veraf.' },
  officer: { name: 'Officier', short: 'Officier', mesh: 'officer', hp: 8, move: 4, range: 4, min: 0, dmg: [2, 3], acc: 80, special: 'order', scale: .8,
             text: 'Geeft een teamgenoot die al klaar was een nieuwe beurt.' },
  scout:   { name: 'Verkenner', short: 'Verkenner', mesh: 'scout', hp: 6, move: 6, range: 4, min: 0, dmg: [2, 3], acc: 80, special: 'mark', scale: .8,
             text: 'Rent ver vooruit en markeert vijanden met de verrekijker.' },
  sniper:  { name: 'Scherpschutter', short: 'Sniper', mesh: 'sniper', hp: 5, move: 3, range: 12, min: 0, dmg: [5, 6], acc: 95, special: null, scale: .62, steady: true,
             text: 'Raakt alles, maar kan niet lopen én schieten in één beurt.' },
  bazooka: { name: 'Bazookaman', short: 'Bazooka', mesh: 'bazooka', hp: 7, move: 3, range: 7, min: 2, dmg: [5, 5], splash: 2, acc: 80, reload: 2, special: null, scale: .8,
             text: 'Knalt een groep uiteen en blaast dekking weg. Moet daarna herladen.' },
  radio:   { name: 'Radioman', short: 'Radio', mesh: 'radio', hp: 6, move: 4, range: 3, min: 0, dmg: [2, 3], acc: 75, special: 'marbles', scale: .8,
             text: 'Roept een knikkerregen op die een beurt later neerkomt.' },
  medic:   { name: 'Hospik', short: 'Hospik', mesh: 'medic', hp: 7, move: 5, range: 3, min: 0, dmg: [2, 3], acc: 75, special: 'heal', scale: .8,
             text: 'Lijmt gewonde soldaatjes weer aan elkaar.' },
};
export const SPECIALS = {
  order:   { name: 'Bevel', cd: 2, range: 5, ally: true, hint: 'Kies een teamgenoot die al iets gedaan heeft. Die mag opnieuw bewegen en handelen.' },
  mark:    { name: 'Markeren', cd: 1, range: 11, hint: 'Kies een vijand in zicht. Je team raakt die deze beurt vaker (+25%) en harder (+1).' },
  marbles: { name: 'Knikkerregen', cd: 3, range: 10, tile: true, hint: 'Kies een vak. Aan het begin van je volgende beurt vallen daar knikkers, op 3 bij 3 vakken.' },
  heal:    { name: 'Lijmen', cd: 1, range: 1.5, ally: true, hint: 'Kies een gewonde teamgenoot naast je. Die krijgt 4 levens terug.' },
};
export const ARMY = ['officer', 'rifle', 'charge', 'scout', 'sniper', 'bazooka', 'radio', 'medic'];

export const COLORS = {
  groen: { name: 'Groen', hex: '#2f7a3a', ui: '#2c6e36' },
  zand:  { name: 'Zand', hex: '#c79a58', ui: '#9a6c2c' },
  rood:  { name: 'Rood', hex: '#b8281f', ui: '#a8241c' },
  blauw: { name: 'Blauw', hex: '#2455a8', ui: '#23509c' },
  grijs: { name: 'Grijs', hex: '#6d757c', ui: '#555d64' },
};

// Props: x,y = linkerbovenvak, w,d = vakken. ob = obstakelhoogte, h = platformhoogte, frag = kan kapot.
// 'half' wordt puntgespiegeld, zodat beide legers precies hetzelfde terrein hebben.
const P = (k, x, y, o = {}) => ({ k, x, y, w: 1, d: 1, ...o });
const block = (x, y, n = 1, o) => P('block', x, y, { ob: .9 * n, n, ...o });
const domino = (x, y, o) => P('domino', x, y, { ob: .6, frag: true, ...o });
const bricks = (x, y, w = 1, o) => P('bricks', x, y, { w, ob: .62, frag: true, ...o });
const crayons = (x, y, o) => P('crayons', x, y, { w: 2, ob: .52, frag: true, ...o });
const book = (x, y, w, d, o) => P('book', x, y, { w, d, h: .42, ...o });
const car = (x, y, o) => P('car', x, y, { w: 2, ob: .8, ...o });

export const MAPS = {
  kleed: {
    name: 'Speelkleed', when: 'Zaterdagochtend', text: 'Open terrein op het stratenkleed. Snelle soldaatjes zijn hier in het voordeel.',
    mid: [P('duck', 6, 4, { w: 2, d: 2, ob: 2.2 })],
    half: [block(3, 1), block(4, 1), domino(4, 4), domino(4, 5), bricks(2, 8, 2), book(5, 7, 3, 2), car(8, 2), crayons(7, 9), block(3, 6, 2)],
  },
  bureau: {
    name: 'Bureau', when: 'Huiswerktijd', text: 'Boeken vormen heuvels. Wie hoog staat, schiet raak.',
    mid: [P('sticky', 6, 4, { w: 2, d: 2, h: .5 })],
    half: [book(3, 5, 3, 3, {}), book(4, 6, 2, 2, {}), P('cup', 6, 0, { w: 2, d: 2, ob: 2.1 }), P('eraser', 3, 2, { w: 2, ob: .55 }), P('cube', 9, 2, { w: 2, d: 2, ob: 1.7 }), domino(2, 9), domino(2, 0), crayons(6, 7), bricks(1, 7)],
  },
  nacht: {
    name: 'Na bedtijd', when: 'Middernacht', text: 'Veel hoge muren in het licht van een zaklamp. Hinderlagen loeren overal.',
    mid: [P('baseball', 6, 4, { w: 2, d: 2, ob: 1.85 })],
    half: [block(3, 2, 2), block(4, 2), block(3, 3), P('train', 6, 1, { w: 4, ob: 1.0 }), bricks(4, 6, 2), domino(2, 6), block(4, 9, 2), car(9, 8), domino(6, 3), book(1, 0, 2, 2)],
  },
};
export function buildMap(id) {
  const m = MAPS[id], props = [];
  m.mid.forEach(p => props.push({ ...p, id: props.length, flip: false }));
  m.half.forEach(p => {
    props.push({ ...p, id: props.length, flip: false });
    props.push({ ...p, id: props.length, x: W - p.x - p.w, y: H - p.y - p.d, flip: true });
  });
  const cell = Array.from({ length: W * H }, () => ({ h: 0, ob: 0, prop: -1, frag: false }));
  for (const p of props) {
    p.base = Math.max(...tiles(p).map(([x, y]) => cell[y * W + x].h));
    for (const [x, y] of tiles(p)) {
      const c = cell[y * W + x];
      if (p.h) c.h = p.base + p.h;
      if (p.ob) { if (c.ob) throw Error(`overlap ${id} ${p.k} ${x},${y}`); c.ob = p.ob; c.prop = p.id; c.frag = !!p.frag; }
    }
  }
  return { id, props, cell };
}
export function tiles(p) { const r = []; for (let y = p.y; y < p.y + p.d; y++) for (let x = p.x; x < p.x + p.w; x++) r.push([x, y]); return r; }
