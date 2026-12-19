/* Cartes de match : quatre cartes pensées pour le 5 contre 5, centrées en (0, 0).
   Chaque pièce est posée deux fois, par rotation de 180° : les deux équipes ont exactement le même terrain.
   Pour les petits formats, des cloisons resserrent la carte autour de son centre. */
import { prep } from './level.js';
// demi-largeur (x) et demi-longueur (z) jouables par format : joueurs par équipe
export const SIZE = { 1: [10, 16], 2: [13.5, 20], 3: [17.5, 24.5], 5: [24, 30.5] };
export const FORMATS = [1, 2, 3, 5];
const END = 6; // profondeur réservée à l'apparition, à chaque bout

function kit() {
  const L = [];
  let g = 0;
  const put = (x1, x2, z1, z2, y1, y2, t, o) => L.push({ x1, x2, z1, z2, y1, y2, t, ...o });
  const one = (x1, x2, z1, z2, y1, y2, t, o = {}) => put(x1, x2, z1, z2, y1, y2, t, o);
  // pièce et sa jumelle
  const s = (x1, x2, z1, z2, y1, y2, t, o = {}) => {
    put(x1, x2, z1, z2, y1, y2, t, o.g ? { ...o, g: o.g + 'a' } : o);
    put(-x2, -x1, -z2, -z1, y1, y2, t, o.g ? { ...o, g: o.g + 'b' } : o);
  };
  const low = (x1, x2, z1, z2, h = 1.2, o) => s(x1, x2, z1, z2, 0, h, 'low', o),
    high = (x1, x2, z1, z2, h = 2.4, o) => s(x1, x2, z1, z2, 0, h, 'high', o);
  // marches qui descendent depuis x, vers dir (+1 ou -1)
  const stairs = (x, dir, z1, z2, top, o) => {
    const n = Math.ceil(top / 0.31 - 1e-6) - 1;
    for (let i = 0; i < n; i++) {
      const a = x + dir * i * 0.42,
        b = x + dir * (i + 1) * 0.42;
      s(Math.min(a, b), Math.max(a, b), z1, z2, 0, top - (i + 1) * 0.31, 'stair', o);
    }
  };
  // mur avec fenêtre : on tire ou on plonge au travers
  const win = (x1, x2, z1, z2) => {
    s(x1, x2, z1, z2, 0, 1.1, 'low', { c: 'mur' });
    s(x1, x2, z1, z2, 2.4, 3.4, 'beam', { c: 'mur' });
  };
  const mur = (x1, x2, z1, z2) => s(x1, x2, z1, z2, 0, 3.4, 'block', { c: 'mur' });
  return { L, one, s, low, high, stairs, win, mur, grp: () => 'g' + ++g };
}

export const MAPS = [
  {
    id: 'marche',
    n: 'Marché',
    d: 'Place ouverte, étals et toits',
    col: {
      floor: '#79c8f0',
      low: '#27bfd9',
      high: '#f6fdff',
      roof: '#ffffff',
      stair: '#d3edf9',
      planter: '#7fcb35',
      wall: '#cdeaf8',
    },
    make({ one, s, low, high, stairs, L, grp }) {
      one(-1.8, 1.8, -1.8, 1.8, 0, 1.1, 'low', { c: 'planter' });
      one(-0.7, 0.7, -0.7, 0.7, 1.1, 3.4, 'high');
      low(-6.6, -3.6, -5.6, -5);
      low(4, 7, -7.8, -7.2);
      low(-9.1, -8.5, -8.8, -5.8);
      low(5.6, 6.2, -3.4, -0.6);
      high(-5.2, -4, -1.7, -0.5);
      high(8.2, 9.4, -5, -3.8);
      low(-1.4, 1.4, -8.9, -8.3);
      low(11, 14, -10.2, -9.6);
      low(-14.4, -11.4, -4.4, -3.8);
      high(-12.4, -11.2, -12.6, -11.4);
      low(11.8, 12.4, -5.6, -2.8);
      low(2, 5, -12.8, -12.2);
      low(-6, -3.4, -12.6, -12);
      low(-16.6, -16, -10.4, -7.4);
      high(7.4, 8.6, -16.8, -15.6);
      low(-9.6, -6.6, -16.8, -16.2);
      low(-1.2, 1.4, -17.2, -16.6);
      const g = grp(),
        o = { g };
      s(18, 24, -16, -6, 0, 3.4, 'roof', o);
      stairs(18, -1, -8.4, -6, 3.4, o);
      s(18, 18.5, -15.4, -12.4, 3.4, 4.5, 'low', o);
      s(20, 23, -6.5, -6, 3.4, 4.5, 'low', o);
      low(-22, -18.8, -20.4, -19.8);
      high(-21.4, -20.2, -12.4, -11.2);
      low(-20.6, -20, -6, -3.2);
      low(20.4, 21, -3.4, -0.6);
      low(12.6, 15.6, -21.6, -21);
      high(-14.2, -13, -19.6, -18.4);
      low(-3.4, -0.4, -22, -21.4);
    },
  },
  {
    id: 'depot',
    n: 'Dépôt',
    d: 'Conteneurs à escalader, allées étroites',
    col: {
      floor: '#4a9fe0',
      low: '#bfeaf8',
      high: '#f2fbff',
      plat: '#e4f5fd',
      cA: '#1c6fd2',
      cB: '#1fb9cf',
      cC: '#f4fcff',
      dock: '#d6effb',
      wall: '#c3e4f6',
    },
    make({ one, s, low }) {
      const ct = (x1, x2, z1, z2, c, y = 0) => s(x1, x2, z1, z2, y, y + 2.6, 'plat', { c }),
        cr = (x, z, y = 0) => s(x - 0.6, x + 0.6, z - 0.6, z + 0.6, y, y + 1.2, 'low');
      one(-3.1, 3.1, -1.25, 1.25, 0, 2.6, 'plat', { c: 'cA' });
      one(-0.6, 0.6, -0.6, 0.6, 2.6, 3.7, 'low');
      ct(-8.7, -6.2, -8.4, -2.2, 'cB');
      cr(5, -4.4);
      cr(-1.8, -5);
      cr(-4, -8.4);
      cr(8.8, -2);
      ct(1.8, 8, -9.8, -7.3, 'cC');
      low(-1.6, 0, -8.6, -8, 1.2);
      ct(11, 13.5, -13.8, -7.6, 'cA');
      ct(11, 13.5, -13.8, -7.6, 'cB', 2.6);
      cr(-12.4, -5.4);
      ct(-14.8, -12.3, -14.8, -8.6, 'cC');
      cr(15.4, -3.8);
      cr(-10, -11.6);
      ct(-3.4, 2.8, -15.2, -12.7, 'cB');
      cr(6.4, -13);
      cr(-7, -16.4);
      s(18, 24, -14, -4, 0, 1.2, 'plat', { c: 'dock' });
      cr(19.8, -11.4, 1.2);
      cr(21.8, -6.4, 1.2);
      ct(-20.8, -18.3, -12.4, -6.2, 'cA');
      cr(-22.2, -3);
      cr(-18.8, -17);
      ct(12.4, 18.6, -21.4, -18.9, 'cC');
      ct(-17, -10.8, -22.4, -19.9, 'cB');
      cr(-2, -20.4);
      cr(4.6, -21.6);
      cr(16.8, -16);
      cr(21.6, -17.4);
    },
  },
  {
    id: 'villa',
    n: 'Villa',
    d: 'Pièces, portes et fenêtres à traverser',
    col: {
      floor: '#d9f1fb',
      low: '#2fb0e8',
      high: '#a9e2f4',
      mur: '#ffffff',
      haie: '#6fc02e',
      beam: '#ffffff',
      wall: '#bfe3f5',
    },
    make({ one, s, low, high, win, mur }) {
      const T = 0.2,
        rx = (f, a, b, z) => f(a, b, z - T, z + T),
        rz = (f, x, a, b) => f(x - T, x + T, a, b),
        hedge = { c: 'haie' };
      one(-1.1, 1.1, -1.1, 1.1, 0, 2.6, 'high');
      low(-4.8, -2.6, -4.2, -3.6);
      low(3.6, 4.2, -3.6, -1);
      low(-7.6, -7, -2.6, -0.2);
      // façade de la cour
      rx(mur, -10.2, -6.4, -7);
      rx(win, -3.8, -0.6, -7);
      rx(mur, -0.6, 1.8, -7);
      rx(mur, 4.4, 6.6, -7);
      rx(win, 6.6, 9.2, -7);
      rx(mur, 11.8, 15.2, -7);
      rx(mur, -15.2, -12.6, -7);
      rz(mur, 10, -6.8, -3.6);
      rz(win, 10, -1.1, 1.1);
      rz(mur, 10, 3.6, 6.8);
      // pièces du fond
      rx(mur, -15.2, -11.2, -13.4);
      rx(mur, -8.6, -5.2, -13.4);
      rx(win, -5.2, -2.4, -13.4);
      rx(mur, -2.4, 0.4, -13.4);
      rx(mur, 3, 6.8, -13.4);
      rx(mur, 9.4, 15.2, -13.4);
      rz(mur, 15, -13.2, -10.4);
      rz(mur, 15, -7.6, -3.4);
      rz(win, 15, -3.4, -0.8);
      rz(mur, 15, -0.8, 2);
      rz(mur, 15, 4.6, 8.6);
      rz(win, 15, 8.6, 11);
      rz(mur, 15, 11, 13.2);
      low(-8.2, -6, -10.8, -10.2);
      low(4.6, 6.8, -10.4, -9.8);
      high(0.2, 1.4, -10.8, -9.6);
      low(12.2, 12.8, -11.6, -9);
      low(-13.4, -11.4, -10.6, -10);
      // jardins
      low(18, 21, -10, -9.4, 1.2, hedge);
      low(-21, -18, -16, -15.4, 1.2, hedge);
      high(19.4, 20.6, -3.4, -2.2);
      high(-21.4, -20.2, -9, -7.8);
      low(-19, -18.4, -4.4, -1.6, 1.2, hedge);
      low(6, 9, -18.4, -17.8, 1.2, hedge);
      low(-9.4, -6.4, -18.6, -18, 1.2, hedge);
      high(-1.6, -0.4, -18.2, -17);
      low(15, 18, -20.6, -20, 1.2, hedge);
      high(-15.8, -14.6, -21.6, -20.4);
      low(20.4, 21, -17.4, -14.6, 1.2, hedge);
      low(1.6, 4.2, -22.4, -21.8, 1.2, hedge);
      low(-9, -6.4, -22.6, -22, 1.2, hedge);
    },
  },
  {
    id: 'chantier',
    n: 'Chantier',
    d: 'Dalles en hauteur, murs à courir',
    col: {
      floor: '#64b9ea',
      low: '#22c0cf',
      high: '#eef9fe',
      plat: '#fbfeff',
      run: '#a8e02c',
      stair: '#d3edf9',
      beam: '#ffd943',
      wall: '#c7e7f7',
    },
    make({ one, s, low, high, stairs, grp }) {
      one(-4, 4, -3, 3, 0, 1.4, 'plat');
      one(-0.9, 0.9, -0.9, 0.9, 1.4, 4, 'high');
      s(-4, -1.4, -3, -2.5, 1.4, 2.5, 'low');
      stairs(4, 1, -3, -1, 1.4);
      low(-8.6, -6, -6.8, -6.2);
      low(6.8, 7.4, -8.6, -5.8);
      high(2.2, 3.4, -8.2, -7);
      low(-3.4, -0.6, -8.8, -8.2);
      high(-9.4, -8.2, -2.4, -1.2);
      low(8.4, 9, -2.6, 0);
      s(-13.2, -12.7, -12.4, -4.4, 0, 4.6, 'run');
      const g = { g: grp() };
      s(11.6, 17.2, -16, -10, 0, 2.8, 'plat', g);
      stairs(11.6, -1, -12, -10, 2.8, g);
      s(11.6, 12.1, -15.6, -12.8, 2.8, 3.9, 'low', g);
      s(13.4, 16.4, -10.5, -10, 2.8, 3.9, 'low', g);
      low(10.6, 13.2, -5.6, -5);
      low(-10.4, -7.8, -12.6, -12);
      high(-4.4, -3.2, -14.6, -13.4);
      low(1.2, 4.2, -13, -12.4);
      high(-16.6, -15.4, -10, -8.8);
      low(-16, -15.4, -4.2, -1.6);
      low(14.2, 16.8, -3.4, -2.8);
      low(-1.4, 1.2, -17.4, -16.8);
      s(20, 24, -13, -3, 0, 1.4, 'plat');
      s(20, 20.5, -10, -7, 1.4, 2.5, 'low');
      s(21.6, 24, -5.4, -4.9, 1.4, 2.5, 'low');
      low(-21.8, -19, -7.4, -6.8);
      high(-19.6, -18.4, -14.2, -13);
      low(-23, -20.4, -18.8, -18.2);
      low(7.6, 10.4, -20.4, -19.8);
      high(-9.2, -8, -20, -18.8);
      high(15.4, 16.6, -22, -20.8);
      low(-15, -12.2, -21, -20.4);
      low(-2.2, 0.8, -22.4, -21.8);
      low(19.2, 21.8, -18.8, -18.2);
    },
  },
];

const built = new Map();
/* Carte prête à jouer pour un format : { boxes, lim, spawns: [équipe 0, équipe 1], extra } */
export function buildMap(i, f) {
  const k = i + ':' + f;
  if (built.has(k)) return built.get(k);
  const M = MAPS[i],
    [hx, hz] = SIZE[f],
    K = kit();
  M.make(K);
  const inz = hz - END,
    full = f === 5;
  let L = K.L;
  if (!full) {
    const out = (b) => b.x1 < -hx + 0.05 || b.x2 > hx - 0.05 || b.z1 < -inz - 0.05 || b.z2 > inz + 0.05,
      bad = new Set(L.filter((b) => b.g && out(b)).map((b) => b.g));
    L = L.filter((b) => !b.g || !bad.has(b.g))
      .map((b) => ({ ...b, x1: Math.max(b.x1, -hx), x2: Math.min(b.x2, hx), z1: Math.max(b.z1, -inz), z2: Math.min(b.z2, inz) }))
      .filter((b) => b.x2 - b.x1 > 0.35 && b.z2 - b.z1 > 0.35);
  }
  // écrans devant l'apparition : on ne voit jamais un joueur qui revient depuis le milieu
  const sc = { 1: [[-6.6, -1.8], [3.2, 7.8]], 2: [[-9.5, -4.5], [-1.6, 3], [6, 10.6]], 3: [[-14, -9], [-5.6, -0.6], [3, 8], [11.4, 15.6]], 5: [[-21, -15.6], [-11.6, -6.4], [-2.6, 2.6], [6.4, 11.6], [15.6, 21]] }[f]; // prettier-ignore
  const scr = [];
  for (const [a, b] of sc) {
    scr.push({ x1: a, x2: b, z1: -hz + 4, z2: -hz + 4.5, y1: 0, y2: 2.6, t: 'high', c: 'ecran' });
    scr.push({ x1: -b, x2: -a, z1: hz - 4.5, z2: hz - 4, y1: 0, y2: 2.6, t: 'high', c: 'ecran' });
  }
  const e = 0.6,
    H = 6.5,
    c = full ? 'wall' : 'cloison',
    W = [
      [-hx - e, hx + e, -hz - e, -hz],
      [-hx - e, hx + e, hz, hz + e],
      [-hx - e, -hx, -hz, hz],
      [hx, hx + e, -hz, hz],
    ].map(([x1, x2, z1, z2]) => ({ x1, x2, z1, z2, y1: 0, y2: H, t: 'wall', c }));
  const boxes = [{ x1: -hx - e, x2: hx + e, z1: -hz - e, z2: hz + e, y1: -1, y2: 0, t: 'floor' }, ...W, ...scr, ...L];
  prep(boxes);
  const clear = (x, z) =>
    !boxes.some((b) => b.t !== 'floor' && x > b.x1 - 0.55 && x < b.x2 + 0.55 && z > b.z1 - 0.55 && z < b.z2 + 0.55 && b.y1 < 1.9);
  // cinq places derrière les écrans, de la plus centrale à la plus excentrée
  const sp = [];
  for (const [a, b] of sc) for (const u of b - a > 3 ? [0.25, 0.75] : [0.5]) sp.push([a + (b - a) * u, 0, -hz + 2.2, Math.PI]);
  sp.sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]));
  const A = sp.filter((p) => clear(p[0], p[2])),
    R = A.map(([x, y, z]) => [-x, y, -z, 0]),
    extra = [];
  // points de retour sur les côtés, pour la mêlée
  for (const z of [0, hz * 0.3, hz * 0.55])
    for (const sx of [1, -1])
      for (const sz of z ? [1, -1] : [1]) {
        const x = sx * (hx - 1.2);
        if (clear(x, sz * z)) extra.push([x, 0, sz * z, (sx * Math.PI) / 2]);
      }
  const o = { i, f, boxes, lim: { x1: -hx, x2: hx, z1: -hz, z2: hz }, spawns: [A, R], extra, col: M.col, n: M.n };
  built.set(k, o);
  return o;
}
