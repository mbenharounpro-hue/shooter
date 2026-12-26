/* Cartes de match pensées pour le 5 contre 5, centrées en (0, 0). Trois voies par carte, reliées par des passages nets.
   Chaque pièce est posée deux fois, par rotation de 180° : les deux équipes ont exactement le même terrain.
   Pour les petits formats, des cloisons resserrent la carte autour de son centre. */
import { etire, prep } from './level.js';
// demi-largeur (x) et demi-longueur (z) jouables par format : joueurs par équipe
export const SIZE = {
  // du 1 contre 1 au 3 contre 3 : le même terrain. Plus petit, on se marchait dessus et les murs mangeaient tous les élans.
  1: [17.5, 24.5],
  2: [17.5, 24.5],
  3: [17.5, 24.5],
  5: [24, 30.5],
};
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
    s(x1, x2, z1, z2, 1.1, 2.4, 'glass');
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
        if (k === 'f') {
          w(p, q, y, y + 1.1, 'low');
          w(p, q, y + 1.1, y + 2.4, 'glass');
        }
        w(p, q, y + 2.4, y + h, 'beam');
        u = q;
      }
      w(u, b, y, y + h, 'block');
    };
  const wx = percé((z, u, v, y1, y2, t, o) => s(u, v, z - 0.25, z + 0.25, y1, y2, t, o)),
    wz = percé((x, u, v, y1, y2, t, o) => s(x - 0.25, x + 0.25, u, v, y1, y2, t, o));
  /* Toit débordant : on ne peut ni s'y accrocher par-dessous, ni se poster sur ce qu'il couvre. */
  const cap = (x1, x2, z1, z2, y, d = 0.7, o) => s(x1 - d, x2 + d, z1 - d, z2 + d, y, y + 0.25, 'plat', { c: 'toit', cap: 1, ...o });
  /* Cabine de guet au sommet d'une pile : un toit et une cloison au milieu. Le poste reste bon, mais il ne regarde plus que
     d'un côté à la fois. axe : sens de la cloison. */
  const guet = (x1, x2, z1, z2, y, axe, c, o) => {
    const x = (x1 + x2) / 2,
      z = (z1 + z2) / 2;
    if (axe === 'z') s(x - 0.2, x + 0.2, z1, z2, y, y + 2.3, 'block', { c, ...o });
    else s(x1, x2, z - 0.2, z + 0.2, y, y + 2.3, 'block', { c, ...o });
    cap(x1, x2, z1, z2, y + 2.3, 0.25, o);
  };
  const Z = [];
  // repère de carte : nom affiché à l'écran, et son jumeau de l'autre côté
  const lieu = (n, m, x1, x2, z1, z2, y = -1) => {
    Z.push([n, x1, x2, z1, z2, y]);
    if (m) Z.push([m, -x2, -x1, -z2, -z1, y]);
  };
  return {
    L,
    Z,
    one,
    s,
    low,
    high,
    stairs,
    win,
    mur,
    dalle,
    cap,
    guet,
    wx,
    wz,
    lieu,
    grp: () => 'g' + ++g,
  };
}

export const MAPS = [
  {
    id: 'marche',
    n: 'Marché',
    d: 'Une halle à étage au centre, un circuit par les toits tout autour',
    h: 10,
    fen: ['etage', 'etage2', 'wall'], // façades à fenêtres : les étages pleins et l'enceinte, qui devient un rang d'immeubles
    col: {
      floor: '#79c8f0',
      low: '#27bfd9',
      high: '#f6fdff',
      roof: '#ffcfa6',
      roof2: '#a6e6d3',
      etage: '#ff9fb0',
      etage2: '#8fd0f0',
      mur: '#ffe3c8',
      mur2: '#cdf3e6',
      dalle: '#ffffff',
      stair: '#d3edf9',
      planter: '#7fcb35',
      pont: '#ffb35c',
      kiosque: '#ffd84a',
      beam: '#ffffff',
      wall: '#cdeaf8',
    },
    /* Centre : la halle, deux niveaux ouverts sur un puits de lumière, et un toit. Autour : quatre bâtiments où l'on entre.
       En haut, un circuit fait le tour : maison, balcon de la halle, galerie, pont coupé, puis la même chose de l'autre côté.
       Chaque toit a au moins deux sorties. Hauteurs : sol, 3,2 m, 6,2 m. */
    make({ one, s, low, high, stairs, dalle, wx, wz, lieu }, f) {
      // --- la halle
      wx(-4.25, -6, 6, 0, [[-4.8, -2.4, 'p'], [2.2, 4.6, 'p']], 2.9); // prettier-ignore
      wz(-5.75, -4, 4, 0, [[-1.4, 1.4, 'p']], 2.9);
      one(-1.3, 1.3, -0.9, 0.9, 0, 1.15, 'low', { c: 'planter' });
      const anneau = (y, c, o = {}) => {
        s(-6, 6, -4.5, -1.7, y - 0.3, y, 'plat', { c, ...o });
        s(-6, -2.3, -1.7, 1.7, y - 0.3, y, 'plat', { c, ...o });
      };
      anneau(3.2, 'dalle');
      wx(-4.25, -6, 6, 3.2, [[-4.8, -2.4, 'p'], [0.8, 3.2, 'f']], 2.7); // prettier-ignore
      wz(-5.75, -4, 4, 3.2, [[-3.4, -1.2, 'f'], [0.8, 3.2, 'p']], 2.7); // prettier-ignore
      anneau(6.2, 'roof');
      s(-5.6, -2.8, -4.5, -4.1, 6.2, 7.3, 'low');
      // balcon au nord (et au sud), son escalier dans la rue
      s(-5, 5, -7, -4.5, 2.9, 3.2, 'plat', { c: 'dalle' });
      stairs(4.6, -1, -8.6, -7, 3.2);
      // --- la maison (nord-est) : on y entre, terrasse à 3,2 m, étage plein à 6,2 m
      if (f === 1) s(9, 18, -17, -6, 0, 3.2, 'roof');
      else {
        wz(9.25, -17, -6, 0, [[-15.6, -13.4, 'f'], [-9.8, -7.6, 'p']], 2.9); // prettier-ignore
        wx(-6.25, 9.5, 17.5, 0, [[13.4, 15.6, 'p']], 2.9); // prettier-ignore
        wx(-16.75, 9.5, 17.5, 0, [[10.6, 12.8, 'p'], [14.4, 16.4, 'f']], 2.9); // prettier-ignore
        wz(17.75, -17, -6, 0, [[-12.6, -10.4, 'p']], 2.9); // prettier-ignore
        s(13, 13.5, -14.4, -10.4, 0, 2.9, 'block', { c: 'mur' });
        s(9, 18, -17, -6, 2.9, 3.2, 'plat', { c: 'roof' });
        s(13.5, 18, -17, -11.4, 3.2, 6.2, 'roof', { c: 'etage' });
        s(9, 9.4, -15, -12.2, 3.2, 4.3, 'low');
        s(14.6, 17.4, -6.4, -6, 3.2, 4.3, 'low');
      }
      stairs(18, 1, -8, -6.4, 3.2);
      // --- la galerie (nord-ouest) : longue, traversée de part en part, tour au coin
      if (f === 1) s(-20, -9, -17, -8, 0, 3.2, 'roof');
      else {
        wz(-9.25, -17, -8, 0, [[-12.6, -10.4, 'p']], 2.9); // prettier-ignore
        wx(-8.25, -19.5, -9.5, 0, [[-18.2, -16, 'f'], [-13, -10.8, 'p']], 2.9); // prettier-ignore
        wx(-16.75, -19.5, -9.5, 0, [[-16.2, -14, 'p']], 2.9); // prettier-ignore
        wz(-19.75, -17, -8, 0, [[-13, -10.8, 'p']], 2.9); // prettier-ignore
        s(-15.6, -15.1, -14.6, -10.6, 0, 2.9, 'block', { c: 'mur' });
        s(-20, -9, -17, -8, 2.9, 3.2, 'plat', { c: 'roof' });
        s(-20, -16.2, -17, -13.2, 3.2, 6.2, 'roof', { c: 'etage' });
        s(-18.4, -15.6, -8.4, -8, 3.2, 4.3, 'low');
        s(-13.6, -12.4, -14, -12.8, 3.2, 5.4, 'high');
      }
      // --- ponts coupés à l'est et à l'ouest, avec une barre orange au milieu du vide
      s(11, 13.5, -6, -1.6, 2.9, 3.2, 'plat', { c: 'pont' });
      s(11, 13.5, 3.2, 8, 2.9, 3.2, 'plat', { c: 'pont' });
      s(10.4, 10.8, 0.6, 1, 0, 6.7, 'high');
      s(13.7, 14.1, 0.6, 1, 0, 6.7, 'high');
      // --- le marché, à l'est et à l'ouest : l'échoppe et ses étals
      s(20.4, 24, -3.6, 1, 0, 3.2, 'roof', { c: 'kiosque' });
      low(15.4, 18.2, -2.8, -2.2);
      low(15.4, 18.2, 3, 3.6);
      high(16.2, 17.4, 5.6, 6.8, 2.3);
      low(8, 8.6, -3.6, -0.8);
      // --- rues : une chicane par rue, on ne voit jamais d'un bout à l'autre
      s(5.4, 9, -12.8, -11.8, 0, 3, 'block', { c: 'mur' });
      s(-24, -21.8, -11.6, -10.6, 0, 3, 'block', { c: 'mur' });
      low(-7.4, -4.6, -11, -10.4);
      low(-1.6, 1.2, -15.6, -15);
      low(20.4, 23.2, -13.4, -12.8);
      // --- entrées : une façade, quatre portes nettes
      s(-24, -12.6, -20.8, -19.8, 0, 3, 'block', { c: 'mur' });
      s(-5.6, 4.4, -20.8, -19.8, 0, 3, 'block', { c: 'mur' });
      s(10.4, 18.4, -20.8, -19.8, 0, 3, 'block', { c: 'mur' });
      low(-3.4, -1.2, -22, -20.8);
      low(-21.4, -19.2, -22, -20.8);
      lieu('Toit de la halle', null, -6.2, 6.2, -4.7, 4.7, 6);
      lieu('Étage de la halle', null, -6.2, 6.2, -7.2, 7.2, 3);
      lieu('Halle', null, -6.2, 6.2, -4.7, 4.7);
      lieu('Pont est', 'Pont ouest', 10.8, 13.8, -6, 8, 3);
      lieu('Terrasse nord', 'Terrasse sud', 8.8, 18.2, -17.2, -5.8, 3);
      lieu('Toit nord', 'Toit sud', -20.2, -8.8, -17.2, -7.8, 3);
      lieu('Maison nord', 'Maison sud', 8.8, 18.2, -17.2, -5.8);
      lieu('Galerie nord', 'Galerie sud', -20.2, -8.8, -17.2, -7.8);
      lieu('Marché est', 'Marché ouest', 13.8, 24, -6, 8);
      lieu('Rue nord', 'Rue sud', -8.8, 8.8, -19, -7);
    },
  },
  {
    id: 'depot',
    n: 'Dépôt',
    d: 'Couloirs de conteneurs à remonter de mur en mur',
    h: 10,
    col: {
      floor: '#4a9fe0',
      low: '#bfeaf8',
      high: '#f2fbff',
      plat: '#e4f5fd',
      mur: '#ffd8b4',
      mur2: '#cdeafa',
      cA: '#1c6fd2',
      cB: '#1fb9cf',
      toit: '#3d6f9e',
      cC: '#f4fcff',
      cD: '#ffb35c',
      dock: '#d6effb',
      wall: '#c3e4f6',
    },
    /* Centre : le portique, pile de conteneurs en croix. Est et ouest : une moitié « couloir » (deux piles à 3 m l'une de l'autre,
       on monte de mur en mur), une moitié « quai » (plateforme et caisses, portée plus longue). */
    make({ one, s, low, high, wx, guet, grp, lieu }) {
      const ct = (x1, x2, z1, z2, c, y = 0, o) => s(x1, x2, z1, z2, y, y + 2.6, 'plat', { c, ...o }),
        pile = (x1, x2, z1, z2, c) => s(x1, x2, z1, z2, 0, 5.2, 'plat', { c }),
        cr = (x, z, y = 0, o) => s(x - 0.6, x + 0.6, z - 0.6, z + 0.6, y, y + 1.2, 'low', o);
      // --- le portique
      one(-3.1, 3.1, -1.25, 1.25, 0, 2.6, 'plat', { c: 'cD' });
      one(-1.25, 1.25, -1.25, 1.25, 2.6, 5.2, 'plat', { c: 'cA' });
      one(-1.5, 1.5, -1.5, 1.5, 7.5, 7.75, 'plat', { c: 'toit', cap: 1 });
      one(-0.45, 0.45, -0.45, 0.45, 5.2, 7.5, 'block', { c: 'cD' }); // le pied du portique : là-haut, on ne voit qu'un côté
      s(-3.1, -2.6, -1.25, 0.2, 2.6, 3.7, 'low');
      low(-6.6, -4, -4.4, -3.8);
      low(4.8, 5.4, -7.4, -4.6);
      // --- fond du centre : mur de conteneurs accroché aux piles. On passe à l'ouest au nord, à l'est au sud : un grand S
      ct(-2.6, 2.2, -14.6, -12.1, 'cC');
      ct(2.2, 7, -14.6, -12.1, 'cD');
      cr(-3.2, -12.8);
      wx(-6.75, -9.5, -5.6, 0, [[-8.6, -6.6, 'f']], 3); // prettier-ignore
      // --- couloir (nord-est) : deux piles de 5,2 m, 3 m d'écart
      pile(7, 9.5, -16.6, -10.2, 'cA');
      pile(7, 9.5, -8.4, -2.2, 'cB');
      guet(7, 9.5, -8.4, -2.2, 5.2, 'z', 'cB');
      pile(12.6, 15.1, -16.6, -4.2, 'cC');
      ct(9.5, 12.6, -17.2, -14.7, 'cD', 0);
      cr(11, -8.4);
      s(9.5, 12.6, -6.6, -4.6, 4.9, 5.2, 'plat', { c: 'dock' });
      // --- cour est : une allée libre de 6 m, abris en quinconce accrochés aux bords
      s(15.1, 17.7, -14, -13.4, 0, 1.15, 'low', { g: grp() }); // absent en 3v3 : il fermait la poche
      ct(21.5, 24, -12.6, -6.4, 'cB');
      low(18.9, 21.5, -9.4, -8.8);
      low(15.1, 17.7, -5.6, -5);
      s(17.8, 24, -1.8, -0.8, 0, 3, 'block', { c: 'mur' });
      // --- quai (nord-ouest) : plateforme à 1,2 m et toit de wagons
      const q = { g: grp() };
      s(-24, -16.6, -15.4, -5, 0, 1.2, 'plat', { c: 'dock', ...q });
      cr(-18.2, -13.4, 1.2, q);
      s(-22.6, -19.4, -11, -8.6, 1.2, 3.8, 'plat', { c: 'cB', ...q });
      cr(-18.4, -7.2, 1.2, q);
      pile(-12, -9.5, -15.4, -9.2, 'cB');
      guet(-12, -9.5, -15.4, -9.2, 5.2, 'z', 'cB');
      ct(-12, -9.5, -7, -0.8, 'cA');
      ct(-16.6, -14.1, -12.4, -6.2, 'cC');
      cr(-15.3, -5.6);
      // --- entrées : une façade de conteneurs, trois portes
      ct(-24, -17.8, -21.5, -19, 'cD');
      ct(-17.8, -11.6, -21.5, -19, 'cA');
      ct(-6.4, -0.2, -21.5, -19, 'cB');
      ct(5.6, 11.8, -21.5, -19, 'cC');
      ct(11.8, 18, -21.5, -19, 'cA');
      cr(-11, -20.2);
      cr(-7, -20.2);
      cr(18.6, -20.2);
      lieu('Portique', null, -3.4, 3.4, -1.6, 1.6, 2);
      lieu('Centre', null, -6.8, 6.8, -8, 8);
      lieu('Couloir nord', 'Couloir sud', 9.3, 12.8, -17, -2);
      lieu('Piles nord', 'Piles sud', 6.8, 15.3, -17, -2, 4);
      lieu('Cour est', 'Cour ouest', 15.1, 24, -17, -3);
      lieu('Quai nord', 'Quai sud', -24, -13.8, -16, -4, 1);
      lieu('Wagons nord', 'Wagons sud', -12.2, -9.3, -16, -0.6, 2);
    },
  },
  {
    id: 'villa',
    n: 'Villa',
    d: 'Portes, fenêtres et terrasses autour d’un patio',
    h: 9,
    col: {
      floor: '#d9f1fb',
      low: '#2fb0e8',
      high: '#a9e2f4',
      mur: '#ffdcc0',
      mur2: '#c4dcff',
      rose: '#ffb9cd',
      rose2: '#bfeec9',
      dalle: '#ffffff',
      haie: '#6fc02e',
      eau: '#49d3ee',
      beam: '#ffffff',
      stair: '#d3edf9',
      block: '#ffffff',
      wall: '#bfe3f5',
    },
    /* Centre : le patio, entouré de deux ailes qu'on traverse par les portes et les fenêtres. Est et ouest : une moitié jardin
       (haies, portée moyenne), une moitié orangerie (pièce serrée). Les terrasses relient le tout par le haut. */
    make({ one, s, low, high, stairs, dalle, wx, wz, grp, lieu }, f) {
      const hedge = { c: 'haie' };
      // --- patio : bassin et arbre
      one(-2.4, 2.4, -2.4, 2.4, 0, 0.9, 'low', { c: 'eau' });
      one(-0.8, 0.8, -0.8, 0.8, 0.9, 5, 'high', { c: 'haie' });
      low(-6, -3.4, -5, -4.4);
      low(4.8, 5.4, -4.6, -2);
      // --- aile nord : trois pièces, une terrasse dessus
      const g = {};
      const doors = [[-9.2, -7.4, 'p'], [1.4, 4, 'p']]; // prettier-ignore
      if (f !== 2) doors.splice(1, 0, [-5, -2.6, 'f']); // en 2v2 elle donnait sur le camp d'en face
      wx(-7.25, -10, 10, 0, doors, 3.1, g);
      wx(-14.75, -10, 10, 0, [[-8.6, -6.6, 'f'], [-4.4, -2.4, 'f'], [1.4, 4, 'p'], [6.8, 8.8, 'f']], 3.1, g); // prettier-ignore
      wz(-9.75, -14.5, -7.5, 0, [[-12.2, -10, 'p']], 3.1, g);
      wz(9.75, -14.5, -7.5, 0, [[-11.6, -9.4, 'p']], 3.1, g);
      wz(-1.75, -14.5, -7.5, 0, [[-11.8, -9.6, 'p']], 3.1, g);
      wz(5.75, -14.5, -7.5, 0, [[-13.6, -11.6, 'p']], 3.1, g);
      dalle(-10, 10, -15, -7, 3.4, g);
      s(-8, -5, -11.6, -10.8, 0, 3.1, 'block', { c: 'mur' });
      low(-1.5, 0.5, -9.6, -9); // le grand couloir, lui, reste libre
      s(-10, -6.4, -7.5, -7, 3.4, 4.5, 'low');
      s(-2.6, 1.8, -7.5, -7, 3.4, 4.5, 'low');
      s(6, 10, -7.5, -7, 3.4, 4.5, 'low');
      s(3.2, 4.4, -12, -10.8, 3.4, 5.7, 'high');
      s(-6, -3.4, -11.8, -11.2, 3.4, 4.6, 'low');
      // --- passage latéral du patio, et pergola haute au-dessus
      wz(9.75, -4.8, 4.8, 0, [[-3.6, -1.6, 'f'], [0.6, 2.8, 'p']], 3.4); // prettier-ignore
      s(11.6, 13.2, -10.4, -4, 3.1, 3.4, 'plat', { c: 'dalle' });
      s(11.6, 13.2, 0.8, 7, 3.1, 3.4, 'plat', { c: 'dalle' });
      s(10, 11.6, -10.4, -9, 3.1, 3.4, 'plat', { c: 'dalle' });
      for (const z of [-10.2, -4.6]) s(12.1, 12.7, z, z + 0.6, 0, 3.1, 'high');
      // --- jardin (nord-est)
      low(13.8, 17, -13.4, -12.8, 1.2, hedge);
      low(20.8, 24, -10.6, -10, 1.2, hedge);
      low(14.8, 18, -7.8, -7.2, 1.2, hedge);
      s(17.4, 21, -4.8, -1.4, 0, 3, 'block', { c: 'haie' }); // bosquet : il ferme l'allée
      // --- orangerie (nord-ouest)
      const r = { g: grp(), c: 'rose' };
      wx(-5.75, -21.5, -14.5, 0, [[-20.6, -18.6, 'f'], [-17, -15.2, 'p']], 3.1, r); // prettier-ignore
      wx(-13.75, -21.5, -14.5, 0, [[-20.4, -18.4, 'p'], [-17, -15.2, 'f']], 3.1, r); // prettier-ignore
      wz(-14.75, -13.5, -6, 0, [[-8.8, -7, 'p']], 3.1, r);
      wz(-21.25, -13.5, -6, 0, [[-9, -7, 'f']], 3.1, r);
      dalle(-21.5, -14.5, -14, -5.5, 3.4, { g: r.g });
      s(-18.4, -15, -10.6, -9.8, 0, 3.1, 'block', { g: r.g, c: 'rose' });
      s(-18.6, -17.4, -10.4, -9.2, 3.4, 5.7, 'high', { g: r.g });
      s(-21.5, -18.6, -6, -5.5, 3.4, 4.5, 'low', { g: r.g });
      s(-15, -14.5, -10, -6.6, 3.4, 4.5, 'low', { g: r.g });
      // --- entrées : trois portes dans le mur d'enceinte
      s(-24, -12.2, -20.6, -19.6, 0, 3, 'block', { c: 'mur' });
      s(-5.2, 5.6, -20.6, -19.6, 0, 3, 'block', { c: 'mur' });
      s(11.6, 18.6, -20.6, -19.6, 0, 3, 'block', { c: 'mur' });
      low(-3, -0.6, -21.8, -20.6, 1.2, hedge);
      low(-21, -18.6, -21.8, -20.6, 1.2, hedge);
      low(-10.6, -7.8, -17.8, -17.2, 1.2, hedge);
      lieu('Patio', null, -9, 9, -7, 7);
      lieu('Terrasse nord', 'Terrasse sud', -10.2, 10.2, -15.2, -6.8, 3);
      lieu('Salon', 'Bibliothèque', -10, -1.6, -15, -7);
      lieu('Cuisine', 'Atelier', -1.6, 5.8, -15, -7);
      lieu('Bureau', 'Cellier', 5.8, 10, -15, -7);
      lieu('Pergola est', 'Pergola ouest', 9.8, 13.4, -10.6, 7.2, 3);
      lieu('Jardin nord', 'Jardin sud', 13.6, 24, -16, -2);
      lieu('Toit de l’orangerie', 'Toit de la serre', -21.6, -14.4, -14.2, -5.4, 3);
      lieu('Orangerie', 'Serre', -21.6, -14.4, -14.2, -5.4);
    },
  },
  {
    id: 'chantier',
    n: 'Chantier',
    d: 'Deux dalles séparées par un vide : panneaux à courir',
    h: 11,
    col: {
      floor: '#64b9ea',
      low: '#22c0cf',
      high: '#eef9fe',
      plat: '#fbfeff',
      dalle: '#fbfeff',
      mur: '#ffd49c',
      mur2: '#b6ebe4',
      run: '#a8e02c',
      stair: '#d3edf9',
      toit: '#3d6f9e',
      beam: '#ffd943',
      grue: '#ffb35c',
      block: '#eef9fe',
      wall: '#c7e7f7',
    },
    /* Centre : la grue, au milieu d'une fosse à découvert. Est et ouest : deux dalles à 3,4 m que l'on relie en courant sur les panneaux
       verts, au-dessus du vide. Dessous, les parkings : couverts et piliers. */
    make({ one, s, low, high, stairs, dalle, cap, grp, lieu }) {
      // --- la grue
      one(-1.3, 1.3, -1.3, 1.3, 0, 6.8, 'block', { c: 'grue' });
      one(-1.55, 1.55, -1.55, 1.55, 9.1, 9.35, 'plat', { c: 'toit', cap: 1 });
      one(-0.55, 0.55, -0.55, 0.55, 6.8, 9.1, 'block', { c: 'grue' }); // le mât : du haut de la grue, on ne voit plus qu'un côté
      one(-3.6, 3.6, -3.6, 3.6, 3.1, 3.4, 'plat', { c: 'dalle' });
      s(-3.6, -1, -3.6, -3.3, 3.4, 4.5, 'low');
      s(-3.6, -3, -3.6, -3, 0, 3.1, 'high');
      s(3, 3.6, -3.6, -3, 0, 3.1, 'high');
      stairs(3.6, 1, -3.4, -1.8, 3.4);
      low(-6.6, -4, -6.6, -6);
      s(5, 5.8, -8.8, -5.6, 0, 3, 'block', { c: 'mur' }); // la fosse était trop à découvert
      // --- mur de coffrage, accroché aux gradins : on passe à l'est au nord, à l'ouest au sud
      s(-9.4, 1.4, -12, -11.2, 0, 3, 'block', { c: 'mur' });
      low(2.8, 5.6, -15.6, -15);
      // --- dalle nord-est, sur piliers
      const d = {};
      s(8.4, 17.4, -17, -8, 3.1, 3.4, 'plat', { c: 'dalle', ...d });
      s(8.4, 9.4, -17, -13, 0, 3.1, 'block', { c: 'mur', ...d });
      s(8.4, 9.4, -10.4, -8, 0, 3.1, 'block', { c: 'mur', ...d });
      s(13.6, 14.4, -13.4, -10.2, 0, 3.1, 'block', { c: 'mur', ...d });
      s(14.4, 16.8, -12.4, -11.6, 0, 3.1, 'block', { c: 'mur', ...d });
      s(16.6, 17.4, -17, -15, 0, 3.1, 'block', { c: 'mur', ...d });
      s(16.6, 17.4, -9.6, -8, 0, 3.1, 'block', { c: 'mur', ...d });
      s(8.4, 8.9, -15, -11.6, 3.4, 4.5, 'low');
      s(11.6, 15, -8.5, -8, 3.4, 4.5, 'low');
      s(11, 12.2, -13.4, -12.2, 3.4, 5.7, 'high');
      low(10.6, 12.4, -11.6, -11);
      // --- panneaux à courir au-dessus du vide, entre les deux dalles d'un même côté
      s(9.4, 9.9, -7, 3.6, 2.4, 6.6, 'run');
      cap(9.4, 9.9, -7, 3.6, 6.6); // on y court, on ne s'y poste pas
      s(13.8, 16.2, -3, -0.6, 3.1, 3.4, 'plat', { c: 'dalle' });
      s(14.4, 15.6, -2.4, -1.2, 0, 3.1, 'high');
      // le panneau descend jusqu'au sol à ses deux bouts : la fosse a une vraie porte de chaque côté
      s(9.4, 9.9, -7, -3.2, 0, 2.4, 'block', { c: 'mur' });
      s(9.4, 9.9, 0.4, 3.6, 0, 2.4, 'block', { c: 'mur' });
      // --- dalle nord-ouest, plus basse, en escalier
      const w = { g: grp() };
      s(-17.4, -9.4, -15, -7, 0, 1.6, 'plat', w);
      s(-17.4, -13.4, -15, -9.8, 1.6, 3.4, 'plat', w);
      s(-12.4, -9.8, -7.5, -7, 1.6, 2.7, 'low', w);
      s(-9.9, -9.4, -13.4, -10.4, 1.6, 2.7, 'low', w);
      s(-17.4, -16.9, -13.6, -10.6, 3.4, 4.5, 'low', w);
      // l'abri du haut des gradins : couvert côté fosse, ouvert sur les côtés
      cap(-16.4, -13.9, -13.8, -11, 5.7, 0.25, w);
      s(-14, -13.6, -13.8, -11, 3.4, 5.7, 'block', { c: 'mur', ...w });
      s(-16.4, -16, -13.8, -13.4, 3.4, 5.7, 'block', { c: 'mur', ...w });
      // --- parkings du bord
      low(17.4, 20, -14, -13.4);
      low(21.4, 24, -10.4, -9.8);
      s(18.8, 22, -5.4, -2.2, 0, 3, 'block', { c: 'mur' });
      s(-20.4, -19.8, -15.6, -7.4, 0, 5, 'run');
      low(-24, -21.8, -11.6, -11);
      // --- entrées : trois portes
      s(-24, -12.8, -20.8, -19.8, 0, 3, 'block', { c: 'mur' });
      s(-6, 3.8, -20.8, -19.8, 0, 3, 'block', { c: 'mur' });
      s(10.2, 18.4, -20.8, -19.8, 0, 3, 'block', { c: 'mur' });
      low(-3.6, -1.2, -22, -20.8);
      low(-21, -18.6, -22, -20.8);
      lieu('Grue', null, -3.8, 3.8, -3.8, 3.8, 3);
      lieu('Fosse', null, -8, 8, -11, 11);
      lieu('Dalle nord', 'Dalle sud', 8.2, 17.6, -17.2, -7.8, 3);
      lieu('Parking nord', 'Parking sud', 8.2, 17.6, -17.2, -7.8);
      lieu('Gradins nord', 'Gradins sud', -17.6, -9.2, -15.2, -6.8, 1);
      lieu('Panneaux est', 'Panneaux ouest', 8.2, 17.6, -7.8, 7.8, 2);
      lieu('Bord est', 'Bord ouest', 17.6, 24, -18, -2);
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
      mur: '#ffdcc0',
      mur2: '#d6ecff',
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
      // --- abords : la porte du rempart au milieu, un abri de chaque côté
      low(-7.6, -4.8, -9, -8.4);
      low(8.4, 9, -9.8, -7.2);
      low(-20.4, -17.6, -4, -3.4);
      // --- entrées : trois portes
      s(-24, -13, -20.6, -19.6, 0, 3, 'block', { c: 'mur' });
      s(-6.2, 4, -20.6, -19.6, 0, 3, 'block', { c: 'mur' });
      s(10, 18.4, -20.6, -19.6, 0, 3, 'block', { c: 'mur' });
      s(-3.4, 1.4, -16.4, -15.4, 0, 3, 'block', { c: 'mur' });
      low(-4, -1.6, -21.8, -20.6);
      low(-21, -18.6, -21.8, -20.6);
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
      mur: '#ffdcc0',
      mur2: '#d4f1ea',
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
      low(10, 12.6, -20.2, -19.6, 1.2, hedge);
      low(-1.4, 1.4, -22.8, -22.2, 1.2, hedge);
      low(18, 20.6, -19.2, -18.6, 1.2, hedge);
      low(21.4, 24, -13.4, -12.8, 1.2, hedge);
      low(16, 18.6, -1.6, -1, 1.2, hedge);
      low(21.4, 24, 10.4, 11, 1.2, hedge);
      // écrans : l'allée extérieure et l'enfilade des salles ne se voient plus d'un bout à l'autre
      s(-24, -19, -6.5, -5.5, 0, 3, 'block', { c: 'mur' });
      s(-2.8, 2.2, -14.4, -13.4, 0, 3.1, 'block', { c: 'mur' });
      s(8.4, 11.4, -9.3, -8.3, 0, 3.1, 'block', { c: 'mur' });
      s(16, 18.8, -11.3, -10.3, 0, 3, 'block', { c: 'mur' });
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
      mur: '#ffcfdb',
      mur2: '#cbe0ff',
      rose: '#dcc6ff',
      stair: '#c9ecfa',
      toit: '#3d6f9e',
      beam: '#ffffff',
      bois: '#2fb7c9',
      haie: '#74c52f',
      wall: '#bfe6f6',
    },
    make({ one, s, low, high, stairs, dalle, guet, wx, wz, grp, lieu }, f, inz, hx) {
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
      s(-1.7, -1.3, -3, 0.4, Q, Q + 1, 'low');
      s(-1.7, -1.3, 0.4, 1.9, Q, Q + 2.4, 'high'); // un pare-vue de chaque côté : le pont se traverse sans être vu de tout le canal
      // sous le pont central, il faut glisser ; de part et d'autre, deux murs dans l'eau à remonter de l'un à l'autre
      one(-0.8, 0.8, -3.6, 3.6, 1.15, Q - 0.3, 'plat', { c: 'passage' });
      for (const z of [-2.2, 1.4]) s(3.6, 8.2, z, z + 0.8, 0, 3.2, 'block', { c: 'mur', ...keep });
      if (f === 1) wx(-6.4, -4.2, 2.4, Q, [[-2, 0.2, 'f']], 3);
      const p = { g: grp() };
      s(13.4, 16, -3.6, 3.6, Q - 0.3, Q, 'plat', { c: 'dalle', ...p });
      s(15.75, 16, -2.6, 1, Q, Q + 1, 'low', p);
      // --- maison haute : deux niveaux et un balcon sur le canal
      const a = { g: grp(), c: 'mur' };
      const A = f === 5 ? 0 : 3.6; // terrain étroit : la maison se rapproche, sinon elle disparaissait et laissait le quai nu
      const wxa = (z, y, trous, h) => wx(z, A - 21, A - 11, y, trous.map(([p, q, k]) => [p + A, q + A, k]), h, a);
      wxa(-14.75, Q, [[-18.8, -17, 'p'], [-14.6, -12.6, 'f']], 3.4); // prettier-ignore
      wxa(-7.25, Q, [[-19.8, -17.8, 'f'], [-14.4, -12.4, 'p']], 3.4); // prettier-ignore
      wz(A - 20.75, -14.5, -7.5, Q, [[-12, -10, 'f']], 3.4, a);
      wz(A - 11.25, -14.5, -7.5, Q, [[-11.4, -9.4, 'p']], 3.4, a);
      const ga = { g: a.g };
      stairs(A - 16.4, 1, -14.5, -12.9, E, ga, Q);
      dalle(A - 20.5, A - 11.5, -12.9, -7.5, E, ga);
      dalle(A - 20.5, A - 16.4, -14.5, -12.9, E, ga);
      wxa(-7.25, E, [[-20, -18, 'f'], [-16.8, -14.8, 'p'], [-13.4, -11.8, 'f']], 2.9); // prettier-ignore
      wxa(-14.75, E, [[-19.6, -17.4, 'f'], [-14.6, -12.6, 'f']], 2.9); // prettier-ignore
      wz(A - 20.75, -14.5, -7.5, E, [[-12.2, -9.8, 'f']], 2.9, a);
      wz(A - 11.25, -14.5, -7.5, E, [[-12.2, -10.4, 'p']], 2.9, a);
      dalle(A - 19.4, A - 12.4, -7, -5, E, ga);
      on(A - 19.4, A - 17, -5.4, -5, 1.1, E, ga);
      on(A - 14.8, A - 12.4, -5.4, -5, 1.1, E, ga);
      on(A - 17.2, A - 14.6, -10.6, -10, 1.2, Q, ga);
      on(A - 19.4, A - 16.8, -10.4, -9.8, 1.2, E, ga);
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
      guet(6.6, 9.8, -12.4 + dz, -10.2 + dz, E, 'x', 'rose', gb); // la terrasse se partage : côté canal ou côté arrière, pas les deux
      on(7.4, 10, -11.6 + dz, -11 + dz, 1.2, Q, gb);
      f === 2 ? stairs(4.5, -1, -13.9, -12.3, E, gb, Q) : stairs(12.5, 1, -14.5, -12.9, E, { g: grp() }, Q);
      // --- passerelle coupée entre les deux toits : il faut la sauter
      const w = { g: a.g, c: 'bois' };
      s(A - 11, -5.6, -12.2, -10.6, E - 0.3, E, 'plat', w);
      s(-1.8, 4.5, -12.2, -10.6, E - 0.3, E, 'plat', { g: b.g, c: 'bois' });
      // --- quai
      on(-7.4, -4.8, -9.2, -8.6, 1.2);
      on(-3, -1.8, -7, -5.8, 2.3);
      on(1.2, 3.8, -6.4, -5.8, 1.2);
      on(-8.6, -8, -6.6, -4.4, 1.2);
      on(8.4, 11, -6.2, -5.6, 1.2);
      if (f !== 5) {
        // terrain étroit : deux pare-vue de plus au bord de l'eau
        s(-6.8, -4, -4.9, -4.3, Q, Q + 2.4, 'high');
        s(12.2, 12.8, -8.2, -5.4, Q, Q + 2.4, 'high');
      }
      on(-2.4, 0.4, -14.6, -14, 1.2);
      on(15.4, 18, -9.8, -9.2, 1.2);
      on(19.8, 21, -12.6, -11.4, 2.3);
      on(19.6, 22.2, -6, -5.4, 1.2);
      if (f === 5) on(-9.8, -8.6, -15.6, -14.4, 2.3);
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
      lieu('Balcon nord', 'Balcon sud', A - 19.5, A - 12.3, -7, -4.9, 5);
      lieu('Chambre nord', 'Chambre sud', A - 21, A - 11, -15, -7, 5);
      lieu('Maison nord', 'Maison sud', A - 21, A - 11, -15, -7, 2);
      lieu('Toit-terrasse nord', 'Toit-terrasse sud', 4.4, 12.6, -14.5, -8, 5);
      lieu('Atelier nord', 'Atelier sud', 4.4, 12.6, -14.5, -8, 2);
      lieu('Passerelle nord', 'Passerelle sud', -11, 4.5, -12.4, -10.4, 5);
      lieu('Quai nord', 'Quai sud', -24, 24, -17, -3.6, 2);
    },
  },
];

// Écrans de 3 m ajoutés selon le format, pour que personne ne se voie dans les premières secondes : [x1, x2, z1, z2], et leur jumeau
export const ECRANS = {
  marche: {
    1: [
      [-10, -5, -8.2, -7.2],
      [0.8, 5.8, -9.8, -8.8],
    ],
    2: [
      [-11.5, -5.5, -8.2, -7.2],
      [-13.5, -9.5, -5.2, -4.2],
    ],
    3: [
      [-13.1, -9.1, -5.7, -4.7],
      [-5.6, -1.6, -8.2, -7.2],
    ],
    5: [[-7.2, -2.2, -8.4, -7.4]],
  },
  depot: {
    1: [
      [0.8, 4.8, -6, -5],
      [-10, -4, -8, -7],
      [-4, -1, -4.4, -3.4],
    ],
    2: [
      [-9.5, -5.5, -10, -9],
      [-13.5, -12.2, -7.4, -6.4],
    ],
  },
  villa: {
    1: [[0.8, 4.8, -5.2, -4.2]],
    2: [
      [0.5, 3.5, -10.4, -9.4],
      [-11.7, -10, -4.5, -3.5],
      [-9.5, -4.5, -4.4, -3.4],
    ],
    3: [
      [-17.5, -12.5, -6.5, -5.5],
      [-13.9, -11.9, -10.5, -8.5],
      [0.5, 3.5, -10.5, -9.5],
    ],
    5: [[-16, -10, -3.7, -2.7]],
  },
  chantier: {
    1: [
      [-9.4, -8, 0.8, 1.8],
      [-7.6, -1.6, -7.6, -6.6],
      [-1.6, 2.4, -6.8, -5.8],
      [5.6, 6.6, -8.8, -5.8],
    ],
    2: [
      [-13.5, -8.5, -6.8, -5.8],
      [-1.9, 3.1, -6.4, -5.4],
      [4.5, 8.5, -13.2, -12.2],
    ],
  },
  observatoire: {
    1: [
      [-2, 4, -8.8, -7.8],
      [-10, -8, -6.4, -4.4],
      [-0.8, 1.2, -6, -4],
    ],
    2: [
      [-13.5, -7.5, -5.6, -4.6],
      [-5.1, -1.1, -4.8, -3.8],
      [1.3, 5.3, -8.8, -7.8],
    ],
    3: [
      [-15.5, -9.5, -3.3, -2.3],
      [14.5, 17.5, -10.5, -9.5],
      [-11.9, -7.9, -6.5, -5.5],
    ],
    5: [[-11.6, -8.6, -3.7, -2.7]],
  },
  atrium: {
    1: [
      [-1.6, 2.4, -8.8, -7.8],
      [-3.2, -1.2, -6, -4],
    ],
    2: [
      [-3.1, -1.1, -6, -4],
      [0.5, 2.5, -13.6, -11.6],
      [-3.1, -1.1, -8, -6],
    ],
    3: [
      [-3.1, -1.1, -8.1, -6.1],
      [-10.3, -7.3, -4.1, -3.1],
      [-9.5, -5.5, -14.5, -13.5],
    ],
  },
};

/* Passages ajoutés pour que chaque mouvement serve sur chaque carte et à chaque taille (test/ajouts.mjs).
   p : mur existant percé, [x1, x2, z1, z2, sorte, début, fin], sorte 'b' passage bas où glisser, 'f' vitre.
   m : mur ajouté face à un autre, pour sauter de l'un à l'autre. l : muret. x : écran retiré. Chacun a son jumeau. */
export const PLUS = {
  marche: {
    1: { p: [[-2.4, 2.2, -4.5, -4, 'b', -1, 0.8]] },
    2: {
      p: [[5.5, 11.5, 7.2, 8.2, 'b', 7.3, 9.1]],
      m: [
        [-0.5, 0.5, -13, -8.6],
        [3.3, 4.3, -13, -8.6],
      ],
    },
    3: {
      p: [
        [-2.4, 2.2, -4.5, -4, 'b', -1, 0.8],
        [-13.1, -9.1, -5.7, -4.7, 'b', -12.1, -10.3],
      ],
      m: [
        [-2, 2.4, -15, -14],
        [-2, 2.4, -11.2, -10.2],
      ],
    },
    5: {
      p: [
        [-24, -12.6, -20.8, -19.8, 'b', -19, -17.2],
        [-5.6, 4.4, -20.8, -19.8, 'b', -1.2, 0.6],
      ],
      m: [
        [-20.8, -19.8, -6.65, -2.25],
        [-2, 2.4, -16.6, -15.6],
      ],
    },
  },
  depot: {
    1: {
      p: [[0.8, 4.8, -6, -5, 'b', 1.8, 3.6]],
      m: [
        [-4, -3, -10, -5.6],
        [-0.2, 0.8, -10, -5.6],
      ],
      l: [[0.5, 2.9, -3.5, -2.9]],
    },
    2: {
      p: [[-0.2, 0.8, -7, -2.6, 'b', -5.6, -3.8]],
      m: [
        [-4, -3, -7, -2.6],
        [-0.2, 0.8, -7, -2.6],
      ],
    },
    3: {
      p: [[11, 15.2, -1.5, -0.7, 'b', 12.2, 14]],
      m: [[11, 15.2, -1.5, -0.7]],
    },
    5: { p: [[17.8, 24, -1.8, -0.8, 'b', 19.4, 21.2]] },
  },
  villa: {
    1: {
      p: [[4, 10, -7.5, -7, 'b', 6.2, 8]],
      m: [
        [3.5, 7.9, -2, -1],
        [3.5, 7.9, 1.8, 2.8],
      ],
    },
    2: { p: [[4, 10, -7.5, -7, 'b', 6.2, 8]], m: [[-1.8, 2.6, -3.4, -2.4]] },
    3: { p: [[4, 10, -7.5, -7, 'b', 6.2, 8]], m: [[-14.3, -13.3, -2.2, 2.2]] },
    5: { p: [[-24, -12.2, -20.6, -19.6, 'b', -17.6, -15.8]] },
  },
  chantier: {
    1: {
      p: [
        [1.6, 7.6, 6.6, 7.6, 'b', 2.2, 4],
        [-1.6, 2.4, -6.8, -5.8, 'f', -0.6, 1.4],
      ],
      m: [
        [-8, -3.6, -3, -2],
        [-8, -3.6, 0.8, 1.8],
      ],
      l: [[-1.3, 1.1, -3.5, -2.9]],
    },
    2: {
      p: [
        [-9.4, 1.4, -12, -11.2, 'b', -4.8, -3],
        [4.5, 8.5, -13.2, -12.2, 'f', 5.5, 7.5],
      ],
    },
    3: {
      p: [
        [-9.4, 1.4, -12, -11.2, 'b', -4.4, -2.6],
        [8.4, 9.4, -17, -13, 'f', -16, -14],
      ],
      m: [[-14.3, -13.3, -4.5, -0.1]],
    },
    5: {
      p: [
        [-9.4, 1.4, -12, -11.2, 'b', -4.4, -2.6],
        [8.4, 9.4, -17, -13, 'f', -16, -14],
      ],
    },
  },
  observatoire: {
    1: {
      p: [
        [-2, 4, -8.8, -7.8, 'b', 0.2, 2],
        [5.1, 5.6, 1.4, 4.8, 'f', 2, 4],
      ],
      m: [
        [4, 5, -3, 1.4],
        [7.8, 8.8, -3, 1.4],
      ],
    },
    2: {
      p: [
        [-13.5, -7.5, -5.6, -4.6, 'b', -11.3, -9.5],
        [-5.1, -1.1, -4.8, -3.8, 'f', -4.1, -2.1],
      ],
    },
    3: {
      p: [
        [-15.5, -9.5, -3.3, -2.3, 'b', -13.3, -11.5],
        [-3.4, 1.4, -16.4, -15.4, 'f', -2, 0],
      ],
    },
    5: {
      p: [
        [-5.6, -5.1, -4.8, -1.4, 'b', -4.2, -2.4],
        [-24, -13, -20.6, -19.6, 'b', -17.6, -15.8],
      ],
    },
  },
  atrium: {
    1: {
      p: [[5, 10, 6, 6.5, 'b', 6.8, 8.6]],
      m: [[6.6, 7.2, 0.55, 4.75]],
      l: [
        [2.9, 3.5, -2.9, -0.5],
        [4.1, 6.5, -9.5, -8.9],
      ],
    },
    2: {
      p: [[-9.4, -5, -6.5, -6, 'b', -8, -6.2]],
      m: [
        [-11, -6.6, -4, -3],
        [-11, -6.6, -0.2, 0.8],
      ],
    },
    3: {
      p: [
        [11, 15.5, -6.5, -6, 'b', 12.4, 14.2],
        [-9.4, -5, -6.5, -6, 'b', -8, -6.2],
      ],
      m: [[-1.4, -0.4, -10.2, -5.8]],
      x: [0, 2],
    },
    5: {
      p: [
        [-16, -15.5, -16.5, -9.8, 'b', -13.9, -12.1],
        [-16, -15.5, -1.6, 3, 'b', -0.2, 1.6],
      ],
      m: [[-21.2, -20.2, -2.2, 2.2]],
    },
  },
};
/* Retouches des petits formats : obstacles qui laissaient moins de deux mètres pour passer (test/plans.mjs).
   [x1, z1 de la pièce, puis 0 pour l'enlever, ou décalage en x et en z]. La jumelle suit. */
const RETOUCHES = {
  marche: [[-15.6, -14.6, 0], [8, -3.6, 1.1, 0], [-17.5, -6.8, 0]],
  depot: [[10.4, -9, 0], [4.8, -7.4, -1.4, 0], [-15.9, -6.2, -1.6, 0], [-12.2, 0.7, 0, 0.55], [-14, 0.7, 0, 0.55], [-15.2, 0.7, 0, 0.55]],
  villa: [[-13.9, -10.5, -0.6, -0.8], [-1.5, -9.6, 0, -0.8], [-6, -5, 0, 1]],
  chantier: [[10.6, -11.6, -0.9, 0]],
  atrium: [[-10.3, -4.1, 0, 1]],
  canaux: [[8.4, -6.2, 0, 0.9]],
}; // prettier-ignore
// demi-largeur propre à une carte, quand le bâtiment central mangeait les côtés
const LARGE = { atrium: { 3: 19.6 } };
// perce un mur plein sur sa longueur
/* Barres où se balancer, tendues entre deux murs : [axe, x, z, hauteur]. Leur jumelle est de l'autre côté.
   Chacune sert à quelque chose : passer d'une ruelle à un toit d'un seul élan, ou relancer une longue ligne. */
export const BARRES = {
  marche: [['x', 12.25, 0.8, 6.3]],
  depot: [['x', 11.05, -6.4, 2.95]],
  villa: [['x', 11.05, -4.45, 2.95]],
  chantier: [['x', 12.15, -1.9, 2.95]],
  observatoire: [['x', 10.45, 12.05, 2.95]],
};
/* Barres d'angle, pour le corner swing : [x, z de l'angle, côté du vide]. Une seule par moitié de carte, exprès :
   un lieu à connaître et à surveiller, pas un geste possible à chaque coin de rue.
   Le premier emplacement qui existe dans le format joué est retenu, les suivants ne servent que de secours. */
export const COINS = {
  marche: [[9, -6, -1, 1]],
  depot: [[7, -2.2, -1, 1]],
  villa: [[14.5, 5.5, -1, -1], [10, 7, 1, -1], [9.5, -4.8, -1, -1]],
  chantier: [[22, -2.2, 1, 1], [9.4, -13, 1, 1], [3, 3.6, -1, 1]],
  observatoire: [[12.5, -2, -1, 1], [9, 11.4, 1, -1], [5.6, 6, 1, 1]],
}; // prettier-ignore
/* Garde une barre seulement si deux murs la tiennent vraiment dans ce format, et que le passage est libre. */
function tendre(boxes, [ax, x, z, y]) {
  const at = (k) => (ax === 'x' ? [x + k, z] : [x, z + k]),
    dans = (px, pz, a, b) => boxes.some((q) => q.t !== 'floor' && px > q.x1 && px < q.x2 && pz > q.z1 && pz < q.z2 && q.y1 < b && q.y2 > a);
  const bout = (s) => {
    for (let k = 0; k < 3.2; k += 0.02) if (dans(...at(k * s), y - 0.05, y + 0.05)) return k;
    return null;
  };
  if (dans(x, z, 0.5, y + 0.6)) return null;
  const a = bout(-1),
    b = bout(1);
  if (a == null || b == null || a + b < 1.3) return null;
  const c = at((b - a) / 2);
  return { ax, x: c[0], z: c[1], y, h: (a + b) / 2 };
}
function perce(b, k, u, v) {
  const x = b.x2 - b.x1 > b.z2 - b.z1,
    part = (p, q, y1, y2, t) => ({
      ...b,
      ...(x ? { x1: p, x2: q } : { z1: p, z2: q }),
      y1,
      y2,
      t,
    }),
    lo = x ? b.x1 : b.z1,
    hi = x ? b.x2 : b.z2,
    top = k === 'b' ? 1.15 : 2.4;
  return [
    part(lo, u, b.y1, b.y2, b.t),
    part(v, hi, b.y1, b.y2, b.t),
    {
      ...part(u, v, b.y1 + top, b.y2, 'block'),
      ...(k === 'b' && { c: 'passage' }),
    }, // jaune : ça se passe en glissant
    ...(k === 'f' ? [part(u, v, b.y1, b.y1 + 1.1, 'low'), part(u, v, b.y1 + 1.1, b.y1 + 2.4, 'glass')] : []),
  ].map((q) => (q.t === 'low' ? { ...q, c: b.c || b.t } : q));
}

/* Les cartes sont dessinées à l'échelle 1, puis agrandies : un saut en sprint fait 6 m, un plongeon tenu 10 m, une course au
   mur 12 m, il faut la place de les poser. GARDE : écarts réglés sur la portée d'un saut, laissés tels quels. */
export const TAILLE = {
  // [petits formats, 5 contre 5] : les plus serrées grandissent le plus. Un peu moins en 1 et 2 contre 2, pour se trouver vite
  marche: [1.34, 1.32],
  depot: [1.34, 1.34],
  villa: [1.44, 1.32],
  chantier: [1.24, 1.22],
  observatoire: [1.2, 1.24],
  atrium: [1.5, 1.3],
  canaux: [1.24, 1.08],
};
const taille = (id, f) => TAILLE[id][full5(f)] * ({ 1: 0.93, 2: 0.96 }[f] || 1),
  full5 = (f) => +(f === 5);
const GARDE = {
  canaux: [['x', -5.6, -1.8], ['z', -1.4, 1.4]],
  chantier: [['z', -8, -3]],
  depot: [['x', -19.7, -16.9]],
  villa: [['x', -17.7, -13.4]],
}; // prettier-ignore
const built = new Map();
/* Carte prête à jouer pour un format : { boxes, lim, spawns: [équipe 0, équipe 1], extra } */
export function buildMap(i, f, plus) {
  const k = i + ':' + f;
  if (!plus && built.has(k)) return built.get(k);
  const M = MAPS[i],
    full = f === 5,
    tr = full ? 5 : 3, // terrain
    K = kit();
  let hx = LARGE[M.id]?.[tr] || SIZE[f][0],
    hz = SIZE[f][1],
    inz = hz - END;
  M.make(K, tr, inz, hx);
  let L = K.L;
  if (!full) {
    const out = (b) => b.x1 < -hx + 0.05 || b.x2 > hx - 0.05 || b.z1 < -inz - 0.05 || b.z2 > inz + 0.05,
      bad = new Set(L.filter((b) => b.g && out(b)).map((b) => b.g));
    L = L.filter((b) => !b.g || !bad.has(b.g))
      .map((b) => {
        if (b.keep) return b;
        const q = {
            ...b,
            x1: Math.max(b.x1, -hx),
            x2: Math.min(b.x2, hx),
            z1: Math.max(b.z1, -inz),
            z2: Math.min(b.z2, inz),
          },
          w = b.x2 - b.x1,
          d = b.z2 - b.z1,
          u = q.x2 - q.x1,
          v = q.z2 - q.z1;
        // morceau trop petit laissé par la cloison : on l'enlève
        if (
          u * v < w * d - 0.01 &&
          b.c !== 'dalle' &&
          ((Math.min(u, v) < 0.9 && Math.min(w, d) >= 0.9) || (u * v < w * d * 0.45 && w * d < 60))
        )
          q.x2 = q.x1; // prettier-ignore
        // fente trop étroite contre la cloison : on la bouche
        else if (!b.g && b.y1 < 0.1 && b.t !== 'stair') {
          if (q.x2 < hx && hx - q.x2 < 0.95) q.x2 = hx;
          if (q.x1 > -hx && q.x1 + hx < 0.95) q.x1 = -hx;
        }
        return q;
      })
      .filter((b) => b.x2 - b.x1 > 0.35 && b.z2 - b.z1 > 0.35);
  }
  const add = plus || PLUS[M.id]?.[tr] || {};
  for (const [x1, x2, z1, z2] of (ECRANS[M.id]?.[tr] || []).filter((_, j) => !add.x?.includes(j))) {
    L.push({ x1, x2, z1, z2, y1: 0, y2: 3, t: 'block', c: 'mur' });
    L.push({
      x1: -x2,
      x2: -x1,
      z1: -z2,
      z2: -z1,
      y1: 0,
      y2: 3,
      t: 'block',
      c: 'mur',
    });
  }
  const twin = ([a, b, c, d]) => [-b, -a, -d, -c];
  for (const q of add.m || [])
    for (const [x1, x2, z1, z2] of [q, twin(q)]) L.push({ x1, x2, z1, z2, y1: 0, y2: 3, t: 'block', c: 'mur' });
  for (const q of add.l || [])
    for (const [x1, x2, z1, z2] of [q, twin(q)]) L.push({ x1, x2, z1, z2, y1: 0, y2: 1.2, t: 'low' });
  for (const [x1, x2, z1, z2, kind, u, v] of add.p || [])
    for (const [q, a, b] of [
      [[x1, x2, z1, z2], u, v],
      [twin([x1, x2, z1, z2]), -v, -u],
    ]) {
      const j = L.findIndex((b) => b.y1 < 0.01 && Math.abs(b.x1 - q[0]) + Math.abs(b.x2 - q[1]) + Math.abs(b.z1 - q[2]) + Math.abs(b.z2 - q[3]) < 0.05 && (b.t === 'block' || b.t === 'high')); // prettier-ignore
      if (j >= 0) L.splice(j, 1, ...perce(L[j], kind, a, b));
    }
  if (!full)
    for (const [x, z, dx, dz = 0] of RETOUCHES[M.id] || []) {
      let n = 0;
      L = L.flatMap((b) => {
        const a = Math.abs(b.x1 - x) + Math.abs(b.z1 - z) < 0.06,
          t = Math.abs(b.x2 + x) + Math.abs(b.z2 + z) < 0.06;
        if (!a && !t) return [b];
        n++;
        if (!dx && !dz) return [];
        const s = a ? 1 : -1;
        return [{ ...b, x1: b.x1 + s * dx, x2: b.x2 + s * dx, z1: b.z1 + s * dz, z2: b.z2 + s * dz }];
      });
      if (n < 2 && globalThis.process) console.warn('retouche sans effet', M.id, x, z, n);
    }
  const V = etire(L, hx, inz, globalThis.__ECHELLE || taille(M.id, f), [...(GARDE[M.id] || []), ...(BARRES[M.id] || []).map(([ax, x, z]) => (ax === 'x' ? ['x', x - 1.9, x + 1.9] : ['z', z - 1.9, z + 1.9]))]); // prettier-ignore
  L = L.map(V.boite);
  hx = V.X(hx);
  hz = V.Z(hz);
  inz = V.Z(inz);
  // vitres des fenêtres restées entières : posées au milieu du mur, sans collision
  const glass = L.filter((b) => b.t === 'glass')
    .filter((b) =>
      L.some(
        (q) =>
          q.t === 'low' && Math.abs(q.y2 - b.y1) < 0.01 && q.x1 < b.x2 && q.x2 > b.x1 && q.z1 < b.z2 && q.z2 > b.z1,
      ),
    )
    .map(({ x1, x2, y1, y2, z1, z2 }) => {
      const x = (x1 + x2) / 2,
        z = (z1 + z2) / 2;
      return x2 - x1 < z2 - z1
        ? { x1: x - 0.02, x2: x + 0.02, y1, y2, z1, z2 }
        : { x1, x2, y1, y2, z1: z - 0.02, z2: z + 0.02 };
    });
  L = L.filter((b) => b.t !== 'glass');
  // moitié nord en teintes chaudes, moitié sud en teintes froides : on sait toujours de quel côté on se trouve
  for (const b of L) {
    const z = b.z1 + b.z2 || b.x1 + b.x2,
      c = (b.c || b.t) + '2';
    if (z > 0 && M.col[c]) b.c = c;
  }
  // écrans devant l'apparition : on ne voit jamais un joueur qui revient depuis le milieu
  const sc = { 1: [[-6.6, -1.8], [3.2, 7.8]], 2: [[-9.5, -4.5], [-1.6, 3], [6, 10.6]], 3: [[-14, -9], [-5.6, -0.6], [3, 8], [11.4, 15.6]], 5: [[-21, -15.6], [-11.6, -6.4], [-2.6, 2.6], [6.4, 11.6], [15.6, 21]] }[tr].map(([a, b]) => [V.X(a), V.X(b)]); // prettier-ignore
  const scr = [];
  for (const [a, b] of sc) {
    scr.push({
      x1: a,
      x2: b,
      z1: -hz + 4,
      z2: -hz + 4.5,
      y1: 0,
      y2: 2.6,
      t: 'high',
      c: 'ecran',
    });
    scr.push({
      x1: -b,
      x2: -a,
      z1: hz - 4.5,
      z2: hz - 4,
      y1: 0,
      y2: 2.6,
      t: 'high',
      c: 'ecran',
    });
  }
  const e = 0.6,
    H = M.h || 6.5,
    c = full ? 'wall' : 'cloison',
    W = [
      [-hx - e, hx + e, -hz - e, -hz],
      [-hx - e, hx + e, hz, hz + e],
      [-hx - e, -hx, -hz, hz],
      [hx, hx + e, -hz, hz],
    ].map(([x1, x2, z1, z2]) => ({
      x1,
      x2,
      z1,
      z2,
      y1: 0,
      y2: H,
      t: 'wall',
      c,
    }));
  const boxes = [
    {
      x1: -hx - e,
      x2: hx + e,
      z1: -hz - e,
      z2: hz + e,
      y1: -1,
      y2: 0,
      t: 'floor',
    },
    ...W,
    ...scr,
    ...L,
  ];
  prep(boxes);
  const bars = (BARRES[M.id] || [])
    .flatMap(([ax, x, z, y]) => [[ax, V.X(x), V.Z(z), y], [ax, -V.X(x), -V.Z(z), y]])
    .filter(([, x, z]) => Math.abs(x) < hx && Math.abs(z) < inz)
    .map((q) => tendre(boxes, q))
    .filter(Boolean); // prettier-ignore
  // une barre d'angle ne reste que si son mur existe dans ce format et que le tour est libre
  const plein = (x, z, y) => boxes.some((q) => q.t !== 'floor' && x > q.x1 && x < q.x2 && z > q.z1 && z < q.z2 && q.y1 < y && q.y2 > y),
    libre = ({ x, z, sx, sz }) =>
      [0.15, 2.2, 2.7].every((y) => plein(x - sx * 0.1, z - sz * 0.1, y)) &&
      [0.25, 0.7, 1.2].every((r) =>
        [0.5, 1.5, 2.8].every((y) => !plein(x + sx * r, z + sz * r, y) && !plein(x + sx * r, z - sz * 0.1, y) && !plein(x - sx * 0.1, z + sz * r, y)),
      ) &&
      [1, 2, 3].every((d) => !plein(x + sx * 0.9, z - sz * d, 0.5) && !plein(x - sx * d, z + sz * 0.9, 0.5)) &&
      Math.abs(x + sx) < hx && Math.abs(z + sz) < inz, // prettier-ignore
    angles =
      (COINS[M.id] || [])
        .map(([x, z, ...q]) => [V.X(x), V.Z(z), ...q])
        .map(([x, z, sx, sz]) => [{ x, z, sx, sz, y: 2.6 }, { x: -x, z: -z, sx: -sx, sz: -sz, y: 2.6 }])
        .find((q) => q.every(libre)) || [];
  const clear = (x, z) =>
    !boxes.some(
      (b) => b.t !== 'floor' && x > b.x1 - 0.55 && x < b.x2 + 0.55 && z > b.z1 - 0.55 && z < b.z2 + 0.55 && b.y1 < 1.9,
    );
  // cinq places derrière les écrans, de la plus centrale à la plus excentrée
  const sp = [];
  for (const [a, b] of sc)
    for (const u of b - a > 3 ? [0.25, 0.75] : [0.5]) sp.push([a + (b - a) * u, 0, -hz + 2.2, Math.PI]);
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
  const zones = K.Z.map(([n, x1, x2, z1, z2, y]) => [n, V.X(x1), V.X(x2), V.Z(z1), V.Z(z2), y]).filter(
    (z) => full || z[2] - z[1] > 40 || (z[1] >= -hx && z[2] <= hx && z[3] >= -inz && z[4] <= inz),
  );
  const o = {
    i,
    f,
    boxes,
    glass,
    lim: { x1: -hx, x2: hx, z1: -hz, z2: hz },
    spawns: [A, R],
    extra,
    bars,
    angles,
    col: M.col,
    fen: M.fen,
    n: M.n,
    zones,
  };
  let ffa;
  Object.defineProperty(o, 'ffa', { get: () => (ffa ||= eparpille(o, A[0])) });
  if (!plus) built.set(k, o);
  return o;
}
/* Départs du chacun pour soi : des coins du sol où l'on arrive à pied, peu exposés, loin les uns des autres et sans vue
   directe entre eux. Rangés du plus utile au moins utile : les premiers suffisent à une petite partie.
   Le calcul est le même chez tous les joueurs, sans rien échanger (que des opérations exactes, pas de Math.hypot). */
function eparpille({ boxes, lim }, from) {
  const S = 0.75,
    sur = (b, x, z, r) => x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r,
    sol = (x, z, top) => boxes.reduce((y, b) => (b.y2 <= top && b.y2 > y && sur(b, x, z, 0) ? b.y2 : y), -9),
    debout = (x, y, z, r, pas) => !boxes.some((b) => b.y1 < y + 1.9 && b.y2 > y + pas && sur(b, x, z, r)),
    murs = boxes.filter((b) => b.y2 > 1.5 && b.t !== 'stair'),
    // rien entre les yeux de deux joueurs debout en a et en b
    vue = (a, b) => {
      const o = [a[0], a[1] + 1.5, a[2]],
        d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      return !murs.some((w) => {
        let t0 = 0,
          t1 = 1;
        for (let k = 0; k < 3; k++) {
          const lo = k ? (k > 1 ? w.z1 : w.y1) : w.x1,
            hi = k ? (k > 1 ? w.z2 : w.y2) : w.x2;
          if (Math.abs(d[k]) < 1e-9) {
            if (o[k] < lo || o[k] > hi) return false;
            continue;
          }
          const u = (lo - o[k]) / d[k],
            v = (hi - o[k]) / d[k];
          t0 = Math.max(t0, Math.min(u, v));
          t1 = Math.min(t1, Math.max(u, v));
          if (t0 >= t1) return false;
        }
        return true;
      });
    };
  // tout ce qu'on atteint en marchant, escaliers compris, depuis un départ d'équipe
  const seen = new Set(),
    G = [],
    Q = [[Math.round(from[0] / S), Math.round(from[2] / S), 0]];
  while (Q.length) {
    const [i, j, y0] = Q.pop(),
      x = i * S,
      z = j * S;
    if (Math.abs(x) > lim.x2 - 0.8 || Math.abs(z) > lim.z2 - 0.8) continue;
    const y = sol(x, z, y0 + 0.65),
      id = i + ',' + j + ',' + Math.round(y * 2);
    if (y < y0 - 0.65 || seen.has(id)) continue;
    seen.add(id);
    if (!debout(x, y, z, 0.32, 0.65)) continue;
    G.push([x, y, z, i, j]);
    Q.push([i + 1, j, y], [i - 1, j, y], [i, j + 1, y], [i, j - 1, y]);
  }
  G.sort((a, b) => a[3] - b[3] || a[4] - b[4] || a[1] - b[1]);
  const un = (n) => (p) => p[3] % n === 0 && p[4] % n === 0,
    look = G.filter(un(6)),
    plat = (p) => p[1] < 2.6 && debout(p[0], p[1], p[2], 0.6, 0.05) && [-0.5, 0.5].every((q) => [-0.5, 0.5].every((s) => Math.abs(sol(p[0] + q, p[2] + s, p[1] + 0.1) - p[1]) < 0.01)),
    C = G.filter((p) => un(3)(p) && plat(p)).map((p) => ({ p, near: 1e9, vus: 0, open: look.filter((q) => vue(p, q)).length / look.length })),
    out = [];
  while (out.length < 20) {
    let c = null,
      bs = -1e9;
    for (const q of C) {
      const v = Math.min(24, Math.sqrt(q.near)) - q.open * 40 - q.vus * 9;
      if (q.near > 9 && v > bs) {
        bs = v;
        c = q;
      }
    }
    if (!c) break;
    const [x, y, z] = c.p;
    for (const q of C) {
      q.near = Math.min(q.near, (q.p[0] - x) ** 2 + (q.p[2] - z) ** 2);
      if (vue(q.p, c.p)) q.vus++;
    }
    // on regarde du côté le plus dégagé
    let yaw = 0,
      far = -1;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      let r = 1;
      while (r < 20 && vue(c.p, [x - Math.sin(a) * r, y, z - Math.cos(a) * r])) r++;
      if (r > far) {
        far = r;
        yaw = a;
      }
    }
    out.push([x, y, z, yaw]);
  }
  return out;
}
