/* Cartes de match pensées pour le 5 contre 5, centrées en (0, 0). Les trois dernières ont des étages.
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
  const stairs = (x, dir, z1, z2, top, o, base = 0) => {
    const n = Math.ceil((top - base) / 0.31 - 1e-6) - 1;
    for (let i = 0; i < n; i++) {
      const a = x + dir * i * 0.42,
        b = x + dir * (i + 1) * 0.42;
      s(Math.min(a, b), Math.max(a, b), z1, z2, base, top - (i + 1) * 0.31, 'stair', o);
    }
  };
  // mur avec fenêtre : on tire ou on plonge au travers
  const win = (x1, x2, z1, z2) => {
    s(x1, x2, z1, z2, 0, 1.1, 'low', { c: 'mur' });
    s(x1, x2, z1, z2, 2.4, 3.4, 'beam', { c: 'mur' });
  };
  const mur = (x1, x2, z1, z2) => s(x1, x2, z1, z2, 0, 3.4, 'block', { c: 'mur' });
  // étages : dalle de 30 cm dont le dessus est à y
  const dalle = (x1, x2, z1, z2, y, o) => s(x1, x2, z1, z2, y - 0.3, y, 'plat', { c: 'dalle', ...o });
  /* Mur percé, épais de 50 cm, posé à la hauteur y. trous : [début, fin, 'p' porte ou 'f' fenêtre].
     On court dessus, on tire et on plonge par les fenêtres. */
  const percé =
    (place) =>
    (at, a, b, y, trous = [], h = 3.4, o = {}) => {
      const w = (u, v, y1, y2, t) => v - u > 0.05 && y2 - y1 > 0.05 && place(at, u, v, y1, y2, t, { c: 'mur', ...o });
      let u = a;
      for (const [p, q, k] of [...trous].sort((m, n) => m[0] - n[0])) {
        w(u, p, y, y + h, 'block');
        if (k === 'f') w(p, q, y, y + 1.1, 'low');
        w(p, q, y + 2.4, y + h, 'beam');
        u = q;
      }
      w(u, b, y, y + h, 'block');
    };
  const wx = percé((z, u, v, y1, y2, t, o) => s(u, v, z - 0.25, z + 0.25, y1, y2, t, o)),
    wz = percé((x, u, v, y1, y2, t, o) => s(x - 0.25, x + 0.25, u, v, y1, y2, t, o));
  const Z = [];
  // repère de carte : nom affiché à l'écran, et son jumeau de l'autre côté
  const lieu = (n, m, x1, x2, z1, z2, y = -1) => {
    Z.push([n, x1, x2, z1, z2, y]);
    if (m) Z.push([m, -x2, -x1, -z2, -z1, y]);
  };
  return { L, Z, one, s, low, high, stairs, win, mur, dalle, wx, wz, lieu, grp: () => 'g' + ++g };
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
  {
    id: 'observatoire',
    n: 'Observatoire',
    d: 'Une tour à trois niveaux, deux bibliothèques reliées par des ponts',
    h: 11,
    col: {
      floor: '#a7dcf3',
      low: '#25b8d6',
      high: '#f2fbff',
      plat: '#e9f7fd',
      dalle: '#ffffff',
      mur: '#f7fdff',
      tour: '#ff9aa8',
      run: '#a8e02c',
      stair: '#d3edf9',
      beam: '#ffffff',
      haie: '#74c52f',
      wall: '#c9e8f7',
    },
    make({ one, s, low, high, stairs, dalle, wx, wz, grp, lieu }) {
      const T = { c: 'tour' },
        R = (x1, x2, z1, z2, y, h = 1.1) => s(x1, x2, z1, z2, y, y + h, 'low');
      // --- la tour : rez-de-chaussée ouvert, galerie, terrasse
      one(-1, 1, -1, 1, 0, 3.1, 'block', T);
      one(-5.6, 5.6, -6, 6, 3.1, 3.4, 'plat', { c: 'dalle' });
      one(-1, 1, -1, 1, 3.4, 6.5, 'block', T);
      s(-5.6, -4.4, -6, -4.8, 0, 3.1, 'block', T);
      s(4.4, 5.6, -6, -4.8, 0, 3.1, 'block', T);
      s(-5.6, -5.1, -4.8, -1.4, 0, 3.1, 'block', T);
      low(1.2, 3.4, -5.9, -5.3);
      stairs(5.6, 1, -6, -4.5, 3.4);
      R(-5.6, -1.6, -6, -5.7, 3.4);
      R(1.8, 5.6, -6, -5.7, 3.4);
      R(-5.6, -5.3, -5.7, -1.8, 3.4);
      stairs(0.2, 1, -3.9, -2.1, 6.8, {}, 3.4);
      one(-3.4, 3.4, -1.9, 1.9, 6.5, 6.8, 'plat', { c: 'dalle' });
      dalle(-3.4, 0.2, -3.9, -1.9, 6.8);
      one(-0.6, 0.6, -0.6, 0.6, 6.8, 8, 'low');
      R(-3.4, -0.8, -3.9, -3.6, 6.8);
      R(3.1, 3.4, -1.9, 0.5, 6.8);
      // --- bibliothèque : deux niveaux, quatre entrées, un pont vers la tour
      const g = { g: grp() };
      wx(-14.75, 12.5, 22.5, 0, [[15, 17, 'f'], [19.6, 21.4, 'p']], 3.4, g); // prettier-ignore
      wx(-2.25, 12.5, 22.5, 0, [[14, 16, 'f'], [19, 20.8, 'p']], 3.4, g); // prettier-ignore
      wz(12.75, -14.5, -2.5, 0, [[-9.4, -7.4, 'p'], [-5.8, -3.8, 'f']], 3.4, g); // prettier-ignore
      wz(22.25, -14.5, -2.5, 0, [[-12, -10, 'f'], [-6.8, -5, 'p']], 3.4, g); // prettier-ignore
      stairs(19, -1, -14.5, -12.8, 3.4, g);
      dalle(13, 22, -12.8, -2.5, 3.4, g);
      dalle(19, 22, -14.5, -12.8, 3.4, g);
      dalle(13, 14.4, -14.5, -12.8, 3.4, g);
      s(16, 18.6, -8.4, -7.8, 0, 1.2, 'low', g);
      s(18.6, 19.8, -5.8, -4.6, 0, 2.4, 'high', g);
      s(15, 16.2, -11.6, -10.4, 0, 2.4, 'high', g);
      wz(12.75, -15, -2, 3.4, [[-12.8, -11.2, 'p'], [-9.4, -7.4, 'f'], [-4.4, -2.6, 'p']], 2.9, g); // prettier-ignore
      wx(-14.75, 13, 22.5, 3.4, [[14, 16, 'f'], [18.4, 20.6, 'f']], 2.9, g); // prettier-ignore
      s(22, 22.5, -14.5, -2, 3.4, 4.5, 'low', g);
      s(13, 16.8, -2.5, -2, 3.4, 4.5, 'low', g);
      s(18.8, 22, -2.5, -2, 3.4, 4.5, 'low', g);
      s(17, 18.2, -10.2, -9, 3.4, 5.7, 'high', g);
      s(15, 17.6, -6.2, -5.6, 3.4, 4.6, 'low', g);
      s(20, 20.6, -8.4, -5.8, 3.4, 4.6, 'low', g);
      dalle(5.6, 12.5, -4.4, -2.6, 3.4, g);
      s(6.6, 11.6, -4.4, -4.15, 3.4, 4.4, 'low', g);
      // --- rempart et passerelle haute
      s(-9, -3.4, -12.8, -11.4, 0, 3.4, 'block');
      s(0.4, 7.4, -12.8, -11.4, 0, 3.4, 'block');
      dalle(7.4, 12.5, -12.8, -11.4, 3.4, g);
      s(-6.6, -4.4, -11.7, -11.4, 3.4, 4.4, 'low');
      s(2, 4.4, -12.8, -12.5, 3.4, 4.4, 'low');
      // --- jardin en terrasse, kiosque et grand mur à courir
      const j = { g: grp() };
      s(-21, -14, -14, -7, 0, 1.7, 'plat', { c: 'haie', ...j });
      stairs(-14, 1, -9, -7.2, 1.7, j);
      for (const [x, z] of [[-19.8, -13], [-16, -13], [-19.8, -9.4], [-16, -9.4]]) s(x, x + 0.5, z, z + 0.5, 1.7, 4.3, 'high', j); // prettier-ignore
      dalle(-20.2, -15.1, -13.4, -8.5, 4.6, j);
      s(-18.8, -16.6, -7.7, -7.1, 1.7, 2.9, 'low', j);
      s(-12.4, -11.9, -14.4, -5.6, 0, 5.2, 'run');
      // --- abords
      low(-7.4, -4.8, -9, -8.4);
      low(8.4, 9, -9.8, -7.2);
      high(0.6, 1.8, -9.6, -8.4);
      low(-1.8, 1, -15.6, -15);
      low(6, 8.6, -16.6, -16);
      high(-7, -5.8, -17, -15.8);
      low(-11, -8.4, -19.8, -19.2);
      low(1, 3.6, -20.6, -20);
      high(9.6, 10.8, -20.8, -19.6);
      low(15, 17.6, -19.4, -18.8);
      low(-18.6, -16, -18.8, -18.2);
      high(-22.4, -21.2, -20.6, -19.4);
      low(-22.6, -22, -5.4, -2.8);
      high(-17.2, -16, -3.6, -2.4);
      lieu('Terrasse', null, -3.6, 3.6, -4, 4, 6);
      lieu('Galerie', null, -5.8, 5.8, -6.2, 6.2, 3);
      lieu('Tour', null, -5.8, 5.8, -6.2, 6.2);
      lieu('Pont nord', 'Pont sud', 5.6, 12.5, -4.6, -2.4, 3);
      lieu('Étage des livres', 'Étage des cartes', 12.5, 22.6, -15, -2, 3);
      lieu('Bibliothèque', 'Salle des cartes', 12.5, 22.6, -15, -2);
      lieu('Kiosque', 'Pergola', -21, -14, -14, -7);
      lieu('Rempart nord', 'Rempart sud', -9, 12.5, -13, -11.2, 3);
      lieu('Porte nord', 'Porte sud', -3.6, 0.6, -13, -11);
    },
  },
  {
    id: 'atrium',
    n: 'Atrium',
    d: 'Tout en intérieur : deux étages de salles autour d’un grand vide',
    h: 9.5,
    col: {
      floor: '#ffe3b0',
      low: '#1fa9dd',
      high: '#e6f7fd',
      plat: '#e9f7fd',
      dalle: '#ffffff',
      mur: '#fbfeff',
      stair: '#cfeefb',
      beam: '#ffffff',
      haie: '#74c52f',
      eau: '#49d3ee',
      wall: '#bfe6f6',
    },
    make({ one, s, low, high, stairs, dalle, wx, wz, lieu }) {
      const R = (x1, x2, z1, z2, y = 3.4) => s(x1, x2, z1, z2, y, y + 1.1, 'low'),
        U = 3.1, // sous une dalle
        hedge = { c: 'haie' };
      // --- le vide central : bassin, deux escaliers, un pont
      one(-1.5, 1.5, -1.5, 1.5, 0, 0.9, 'low', { c: 'eau' });
      one(-5, 5, -1, 1, 3.1, 3.4, 'plat', { c: 'dalle' });
      stairs(5, -1, -6, -4.3, 3.4);
      low(-4.6, -2.4, -4, -3.4);
      R(-2.6, 1.4, -1, -0.75);
      // --- dalle de l'étage, en anneau autour du vide
      dalle(-15.5, 15.5, -16.5, -6, 3.4);
      dalle(5, 15.5, -6, 6, 3.4);
      // --- façades du rez-de-chaussée
      wx(-16.75, -16, 16, 0, [[-12.4, -10.4, 'p'], [-7.6, -5.6, 'f'], [-1.4, 1.4, 'p'], [6, 8, 'f'], [11, 13, 'p']]); // prettier-ignore
      wz(-15.75, -16.5, 16.5, 0, [[-9.8, -7.8, 'p'], [-3.6, -1.6, 'f'], [3, 5, 'p'], [8.4, 10.4, 'f']]); // prettier-ignore
      // --- salles du rez-de-chaussée
      wx(-6.25, -15.5, -5, 0, [[-11.4, -9.4, 'p']], U);
      wx(-6.25, 5.5, 15.5, 0, [[9, 11, 'p']], U);
      wz(5.25, -4.2, 6, 0, [[-1.6, 1.6, 'p'], [3, 4.8, 'f']], U); // prettier-ignore
      wz(-5.25, -16.5, -6.5, 0, [[-12.6, -10.6, 'p']], U);
      wz(5.25, -16.5, -6.5, 0, [[-9.4, -7.4, 'p'], [-14.6, -12.6, 'f']], U); // prettier-ignore
      high(-0.7, 0.7, -11.6, -10.2);
      low(-11.8, -9.2, -11.2, -10.6);
      low(9, 11.6, -12.6, -12);
      low(8.6, 9.2, -3.6, -0.8);
      high(12.2, 13.4, 1.4, 2.6);
      // --- façades et salles de l'étage
      wx(-16.75, -16, 16, 3.4, [[-12.6, -10, 'f'], [-6.6, -4.2, 'f'], [-1.4, 1.4, 'p'], [5, 7.4, 'f'], [10.4, 13, 'f']], 3); // prettier-ignore
      wz(-15.75, -16.5, 16.5, 3.4, [[-16.2, -14.5, 'p'], [-10.4, -8, 'f'], [-4, -1.6, 'f'], [3, 5.4, 'f'], [9, 11.4, 'f']], 3); // prettier-ignore
      wz(-2.75, -16.5, -9.4, 3.4, [[-13, -11, 'p']], 3);
      wx(-6.9, 8.2, 15.5, 3.4, [[11, 13, 'p']], 3);
      R(-5, -1.6, -6.3, -6);
      R(1.4, 5, -6.3, -6);
      R(5, 5.3, -4.2, -1.2);
      R(5, 5.3, 1.2, 5.8);
      s(-9.4, -8.2, -11.8, -10.6, 3.4, 5.7, 'high');
      s(5.6, 8.2, -12, -11.4, 3.4, 4.6, 'low');
      s(11, 11.6, -3.2, -0.6, 3.4, 4.6, 'low');
      s(8.6, 9.8, 2.6, 3.8, 3.4, 5.7, 'high');
      s(-13.4, -11, -7.6, -7, 3.4, 4.6, 'low');
      // --- balcon au-dessus de l'entrée, escalier extérieur
      dalle(-4, 4, -19, -17, 3.4);
      R(-4, -1.4, -19, -18.7);
      R(1.4, 4, -19, -18.7);
      stairs(-16, -1, -16.2, -14.5, 3.4);
      // --- jardins
      low(-9.4, -6.8, -21.4, -20.8, 1.2, hedge);
      high(5.6, 6.8, -21.8, -20.6);
      low(10, 12.6, -20.2, -19.6, 1.2, hedge);
      low(-15.8, -13.2, -20.8, -20.2, 1.2, hedge);
      low(-1.4, 1.4, -22.8, -22.2, 1.2, hedge);
      low(18, 20.6, -19.2, -18.6, 1.2, hedge);
      high(-21.4, -20.2, -20.6, -19.4);
      low(19, 21.6, -11.4, -10.8, 1.2, hedge);
      high(20, 21.2, -4.6, -3.4);
      low(18.4, 19, 1, 3.6, 1.2, hedge);
      low(20.4, 23, 8.4, 9, 1.2, hedge);
      high(18, 19.2, 13.4, 14.6);
      lieu('Pont', null, -5, 5, -1.2, 1.2, 3);
      lieu('Vide', null, -5, 5, -6, 6);
      lieu('Balcon nord', 'Balcon sud', -4, 4, -19.2, -17, 3);
      lieu('Galerie nord', 'Galerie sud', -16, 16, -17, -6, 3);
      lieu('Salon est', 'Salon ouest', 5, 16, -6, 6, 3);
      lieu('Hall nord', 'Hall sud', -5, 5, -17, -6);
      lieu('Vestiaire', 'Cuisine', -16, -5, -17, -6);
      lieu('Musée', 'Boutique', 5, 16, -17, -6);
      lieu('Aile est', 'Aile ouest', 5, 16, -6, 6);
      lieu('Allée est', 'Allée ouest', 16, 24, -17, 17);
    },
  },
  {
    id: 'canaux',
    n: 'Canaux',
    d: 'Un canal en contrebas, des ponts, des maisons à balcon et une passerelle coupée',
    h: 12,
    col: {
      floor: '#3fb4e6',
      low: '#1fb4dc',
      high: '#ff9ab4',
      plat: '#e4f6fd',
      quai: '#d9f0fa',
      dalle: '#ffffff',
      mur: '#ffd6e0',
      rose: '#dcc6ff',
      stair: '#c9ecfa',
      beam: '#ffffff',
      bois: '#2fb7c9',
      haie: '#74c52f',
      wall: '#bfe6f6',
    },
    make({ one, s, low, high, stairs, dalle, wx, wz, grp, lieu }, f, inz, hx) {
      const Q = 2.4, // niveau des quais
        E = 5.8, // premier étage
        zb = f === 5 ? 17 : inz, // dos du quai
        keep = { keep: 1 },
        on = (x1, x2, z1, z2, h, y = Q, o) => s(x1, x2, z1, z2, y, y + h, h > 1.5 ? 'high' : 'low', o);
      s(-24, 24, -zb, -3.6, 0, Q, 'plat', { c: 'quai' });
      // --- monter sur le quai depuis l'arrière, et depuis le canal
      for (const x of f === 5 ? [-17, -3, 14] : f === 3 ? [-13, 3, 9] : f === 2 ? [-9, 5] : [-5, 1])
        stairs(x, 1, -zb - 1.7, -zb, Q, keep);
      stairs(f === 1 ? -6 : -9.5, 1, -3.6, -2.2, Q);
      stairs(f === 1 ? 9.4 : 12.6, -1, -3.6, -2.2, Q);
      // --- ponts
      one(-1.7, 1.7, -3.6, 3.6, Q - 0.3, Q, 'plat', { c: 'dalle' });
      s(-1.7, -1.45, -3, 0.4, Q, Q + 1, 'low');
      const p = { g: grp() };
      s(13.4, 16, -3.6, 3.6, Q - 0.3, Q, 'plat', { c: 'dalle', ...p });
      s(15.75, 16, -2.6, 1, Q, Q + 1, 'low', p);
      // --- maison haute : deux niveaux et un balcon sur le canal
      const a = { g: grp(), c: 'mur' };
      wx(-14.75, -21, -11, Q, [[-18.8, -17, 'p'], [-14.6, -12.6, 'f']], 3.4, a); // prettier-ignore
      wx(-7.25, -21, -11, Q, [[-19.8, -17.8, 'f'], [-14.4, -12.4, 'p']], 3.4, a); // prettier-ignore
      wz(-20.75, -14.5, -7.5, Q, [[-12, -10, 'f']], 3.4, a);
      wz(-11.25, -14.5, -7.5, Q, [[-11.4, -9.4, 'p']], 3.4, a);
      const ga = { g: a.g };
      stairs(-16.4, 1, -14.5, -12.9, E, ga, Q);
      dalle(-20.5, -11.5, -12.9, -7.5, E, ga);
      dalle(-20.5, -16.4, -14.5, -12.9, E, ga);
      wx(-7.25, -21, -11, E, [[-20, -18, 'f'], [-16.8, -14.8, 'p'], [-13.4, -11.8, 'f']], 2.9, a); // prettier-ignore
      wx(-14.75, -21, -11, E, [[-19.6, -17.4, 'f'], [-14.6, -12.6, 'f']], 2.9, a); // prettier-ignore
      wz(-20.75, -14.5, -7.5, E, [[-12.2, -9.8, 'f']], 2.9, a);
      wz(-11.25, -14.5, -7.5, E, [[-12.2, -10.4, 'p']], 2.9, a);
      dalle(-19.4, -12.4, -7, -5, E, ga);
      on(-19.4, -17, -5.3, -5, 1.1, E, ga);
      on(-14.8, -12.4, -5.3, -5, 1.1, E, ga);
      on(-17.2, -14.6, -10.6, -10, 1.2, Q, ga);
      on(-19.4, -16.8, -10.4, -9.8, 1.2, E, ga);
      // --- atelier : un niveau, toit-terrasse
      const b = { g: grp(), c: 'rose' },
        gb = { g: b.g },
        dz = f === 2 ? 0.6 : 0; // un peu avancé en 2 contre 2, pour tenir entre les cloisons
      wx(-14.25 + dz, 4.5, 12.5, Q, [[6.2, 8.2, 'f'], [10, 11.8, 'p']], 3.4, b); // prettier-ignore
      wx(-8.25 + dz, 4.5, 12.5, Q, [[6, 8.4, 'f']], 3.4, b);
      wz(4.75, -14 + dz, -8.5 + dz, Q, [[-12.4 + dz, -10.6 + dz, 'p']], 3.4, b);
      wz(12.25, -14 + dz, -8.5 + dz, Q, [[-10.8 + dz, -9 + dz, 'p']], 3.4, b);
      dalle(5, 12, -14 + dz, -8.5 + dz, E, gb);
      on(5, 8.4, -8.5 + dz, -8 + dz, 1.1, E, gb);
      on(10.2, 12.5, -8.5 + dz, -8 + dz, 1.1, E, gb);
      on(7.6, 8.8, -12.2 + dz, -11 + dz, 2.2, E, gb);
      on(7.4, 10, -11.6 + dz, -11 + dz, 1.2, Q, gb);
      f === 2 ? stairs(4.5, -1, -13.9, -12.3, E, gb, Q) : stairs(12.5, 1, -14.5, -12.9, E, { g: grp() }, Q);
      // --- passerelle coupée entre les deux toits : il faut la sauter
      const w = { g: a.g, c: 'bois' };
      s(-11, -5.6, -12.2, -10.6, E - 0.3, E, 'plat', w);
      s(-1.8, 4.5, -12.2, -10.6, E - 0.3, E, 'plat', { g: b.g, c: 'bois' });
      // --- quai
      on(-7.4, -4.8, -9.2, -8.6, 1.2);
      on(-3, -1.8, -7, -5.8, 2.3);
      on(1.2, 3.8, -6.4, -5.8, 1.2);
      on(-8.6, -8, -6.6, -4.4, 1.2);
      on(8.4, 11, -6.2, -5.6, 1.2);
      on(-2.4, 0.4, -14.6, -14, 1.2);
      on(15.4, 18, -9.8, -9.2, 1.2);
      on(19.8, 21, -12.6, -11.4, 2.3);
      on(19.6, 22.2, -6, -5.4, 1.2);
      on(-9.8, -8.6, -15.6, -14.4, 2.3);
      on(17.8, 20.4, -15.8, -15.2, 1.2);
      if (f === 1) {
        // abri à étage du 1 contre 1 : on grimpe par la caisse ou en courant sur le pan
        for (const [x, z] of [[4, -9.6], [8.6, -9.6], [8.6, -6]]) on(x, x + 0.6, z, z + 0.6, 2.9); // prettier-ignore
        s(4, 4.6, -7.8, -5.4, Q, Q + 2.9, 'block', { c: 'rose' });
        dalle(4, 9.2, -9.6, -5.4, Q + 3.2);
        on(4, 6.4, -5.7, -5.4, 1.1, Q + 3.2);
        on(2.6, 4, -9.6, -8.2, 1.7);
      }
      // --- fond du canal : barques et caisses
      low(4, 6.8, -1.2, -0.3);
      high(8.8, 10, 0.4, 1.6);
      low(18.4, 21, -1.8, -1.2);
      low(20.6, 21.2, 0.6, 2.8);
      // --- arrière
      if (f === 5) {
        low(-8.6, -6, -21.6, -21);
        high(6.4, 7.6, -21.8, -20.6);
        low(11, 13.6, -21.2, -20.6);
        high(-21.6, -20.4, -21.6, -20.4);
        low(-13.4, -10.8, -21.8, -21.2);
        low(18.4, 21, -20.4, -19.8);
        low(0.6, 3.2, -21.8, -21.2);
        // caisses contre le quai : un appui pour monter sans l'escalier
        low(-10.4, -8.4, -18.2, -17);
        low(6.2, 8.2, -18.2, -17);
        low(21, 23, -18.2, -17);
      }
      lieu('Grand pont', null, -1.9, 1.9, -3.8, 3.8, 2);
      lieu('Pont est', 'Pont ouest', 13.2, 16.2, -3.8, 3.8, 2);
      lieu('Canal', null, -24, 24, -3.6, 3.6);
      lieu('Balcon nord', 'Balcon sud', -19.5, -12.3, -7, -4.9, 5);
      lieu('Chambre nord', 'Chambre sud', -21, -11, -15, -7, 5);
      lieu('Maison nord', 'Maison sud', -21, -11, -15, -7, 2);
      lieu('Toit-terrasse nord', 'Toit-terrasse sud', 4.4, 12.6, -14.5, -8, 5);
      lieu('Atelier nord', 'Atelier sud', 4.4, 12.6, -14.5, -8, 2);
      lieu('Passerelle nord', 'Passerelle sud', -11, 4.5, -12.4, -10.4, 5);
      lieu('Quai nord', 'Quai sud', -24, 24, -17, -3.6, 2);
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
  const inz = hz - END,
    full = f === 5;
  M.make(K, f, inz, hx);
  let L = K.L;
  if (!full) {
    const out = (b) => b.x1 < -hx + 0.05 || b.x2 > hx - 0.05 || b.z1 < -inz - 0.05 || b.z2 > inz + 0.05,
      bad = new Set(L.filter((b) => b.g && out(b)).map((b) => b.g));
    L = L.filter((b) => !b.g || !bad.has(b.g))
      .map((b) =>
        b.keep ? b : { ...b, x1: Math.max(b.x1, -hx), x2: Math.min(b.x2, hx), z1: Math.max(b.z1, -inz), z2: Math.min(b.z2, inz) },
      )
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
    H = M.h || 6.5,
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
  // lieux nommés : seulement ceux qui existent en entier dans ce format
  const zones = K.Z.filter((z) => full || z[2] - z[1] > 40 || (z[1] >= -hx && z[2] <= hx && z[3] >= -inz && z[4] <= inz));
  const o = { i, f, boxes, lim: { x1: -hx, x2: hx, z1: -hz, z2: hz }, spawns: [A, R], extra, col: M.col, n: M.n, zones };
  built.set(k, o);
  return o;
}
