// Map d'entraînement : tout est en boîtes alignées (mètres), plus simples à régler et à rejouer à l'identique côté serveur.
// x = est, z = sud, y = haut. Le hub est au centre.
export const B = [];
const bx = (x1, x2, z1, z2, y1, y2, t, o = {}) => {
  const b = { x1, x2, z1, z2, y1, y2, t, ...o };
  B.push(b);
  return b;
};
// Frutiger Aero : blanc laqué, bleus d'eau, vert herbe. L'orange et le rouge sont réservés aux adversaires, le vert vif aux alliés.
export const COL = {
  passage: '#ffdf5e', // sous ce panneau, on glisse
  floor: '#58b4ea',
  wall: '#d6effb',
  block: '#f7fdff',
  low: '#27bfd9',
  high: '#f2fbff',
  run: '#a8e02c',
  plat: '#e4f5fd',
  stair: '#d3edf9',
  beam: '#ffd943',
  roof: '#fbfeff',
  counter: '#1a73c4',
  cloison: '#2c86d6',
  ecran: '#8fdcf2',
  herbe: '#78cc2c',
  mur: '#f4fbff',
  dalle: '#ffffff',
  toitA: '#ffcfa6',
  toitB: '#a6e6d3',
  toitC: '#ffb3c1',
  kiosque: '#bfe6fb',
};

// --- sol et enceinte
const SUD = 65; // fond du camp
bx(-54, 78, -52, SUD, -1, 0, 'floor');
bx(-55, 79, -53, -52, 0, 5, 'wall');
bx(-55, 79, SUD, SUD + 1, 0, 5, 'wall');
bx(-55, -54, -52, SUD, 0, 5, 'wall');
bx(78, 79, -52, SUD, 0, 5, 'wall');

// ---- outils de construction ----
export const GLASS0 = []; // vitres du camp
/* Mur percé, épais de 40 cm, posé à la hauteur y. trous : [début, fin, 'p' porte ou 'f' fenêtre vitrée]. ax : le sens du mur. */
const mur = (ax, at, a, e, y, h, trous = [], c = 'mur', put = bx) => {
  const w = (u, v, y1, y2, t) => {
    if (v - u < 0.05 || y2 - y1 < 0.05) return;
    const q = ax === 'x' ? [u, v, at - 0.2, at + 0.2] : [at - 0.2, at + 0.2, u, v];
    if (t === 'glass') GLASS0.push(ax === 'x' ? { x1: u, x2: v, z1: at - 0.02, z2: at + 0.02, y1, y2 } : { x1: at - 0.02, x2: at + 0.02, z1: u, z2: v, y1, y2 });
    else put(...q, y1, y2, t, { c });
  };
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
  w(u, e, y, y + h, 'block');
};
const dalle = (x1, x2, z1, z2, y, c = 'dalle') => bx(x1, x2, z1, z2, y - 0.3, y, 'plat', { c });
// immeuble plein : on ne va que sur son toit. Rebord bas facultatif
/* Agrandit un terrain sans grossir ce qui sert à bouger. Chaque axe est étiré par une fonction croissante : ce qui se touchait
   se touche toujours, mais les murs fins, murets et vitres gardent presque leur épaisseur (sinon on ne passerait plus par-dessus),
   et c'est l'espace libre qui prend tout le reste. garde : intervalles [axe, de, à] à laisser tels quels (sauts et barres réglés au plus juste).
   Terrain symétrique autour de 0 ; hors de ±hx, ±hz, on décale seulement. */
export function etire(L, hx, hz, k, garde = []) {
  const axe = (a, b, n, h) => {
    const I = garde.filter((g) => g[0] === n).flatMap(([, p, q]) => [[p, q, 1], [-q, -p, 1]]); // prettier-ignore
    for (const o of L) if (o.t !== 'stair' && o[b] - o[a] <= 0.95) I.push([o[a], o[b], 1.12], [-o[b], -o[a], 1.12]);
    // découpe de 0 à h, pente la plus faible demandée sur chaque morceau
    const P = [...new Set([0, h, ...I.flatMap(([p, q]) => [p, q])].filter((v) => v >= 0 && v <= h))].sort((u, v) => u - v),
      S = [];
    let fixe = 0,
      libre = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const c = (P[i] + P[i + 1]) / 2,
        s = Math.min(9, ...I.filter(([p, q]) => c > p && c < q).map((q) => q[2]));
      S.push(s);
      s < 9 ? (fixe += (P[i + 1] - P[i]) * s) : (libre += P[i + 1] - P[i]);
    }
    const s = Math.min(1.75, Math.max(1, (k * h - fixe) / (libre || 1))),
      Y = [0];
    S.forEach((q, i) => Y.push(Y[i] + (P[i + 1] - P[i]) * (q < 9 ? q : s)));
    return (v) => {
      const u = Math.abs(v);
      if (u >= h) return Math.sign(v) * (Y.at(-1) + u - h);
      let i = P.findIndex((p) => p > u) - 1;
      return Math.sign(v) * (Y[i] + ((u - P[i]) * (Y[i + 1] - Y[i])) / (P[i + 1] - P[i] || 1));
    };
  };
  const X = axe('x1', 'x2', 'x', hx),
    Z = axe('z1', 'z2', 'z', hz);
  return { X, Z, boite: (b) => ({ ...b, x1: X(b.x1), x2: X(b.x2), z1: Z(b.z1), z2: Z(b.z2) }) };
}
export const FACADES = []; // immeubles à fenêtres : décor seul, sans collision
const immeuble = (x1, x2, z1, z2, y, c) => FACADES.push(bx(x1, x2, z1, z2, 0, y, 'roof', { c }));
const potence = (x, z, y) => bx(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 0, y, 'high');

// --- hub : une place, quatre pavillons, un kiosque à deux étages au centre
for (const sx of [-1, 1])
  for (const sz of [-1, 1]) {
    const X = (p, q) => (sx > 0 ? [p, q] : [-q, -p]),
      Z = (p, q) => (sz > 0 ? [p, q] : [-q, -p]),
      c = sx * sz > 0 ? 'toitA' : 'toitB';
    dalle(...X(6, 12), ...Z(6, 12), 3, c);
    // deux murs pleins en angle vers la place, le reste ouvert
    bx(...X(6, 6.4), ...Z(6, 8.6), 0, 2.7, 'block', { c: 'mur' });
    bx(...X(6.4, 8.6), ...Z(6, 6.4), 0, 2.7, 'block', { c: 'mur' });
    bx(...X(11.6, 12), ...Z(6, 6.4), 0, 2.7, 'block', { c: 'mur' });
    bx(...X(6, 6.4), ...Z(11.6, 12), 0, 2.7, 'block', { c: 'mur' });
    bx(...X(11.6, 12), ...Z(11.6, 12), 0, 2.7, 'block', { c: 'mur' });
    bx(...X(8.8, 11), ...Z(11.5, 11.9), 3, 4.1, 'low');
  }
bx(-0.9, 0.9, -0.9, 0.9, 0, 6, 'high', { c: 'kiosque' });
dalle(-3, 3, -3, 3, 3);
dalle(-1.9, 1.9, -1.9, 1.9, 6);
for (const [x, z] of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8]]) bx(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 0, 2.7, 'high'); // prettier-ignore
for (let i = 0; i < 9; i++) bx(3 + i * 0.42, 3 + (i + 1) * 0.42, 0.9, 3, 0, 3 - (i + 1) * 0.31, 'stair');
// portique de la porte nord : barre orange entre les deux pavillons
potence(0, -11, 6.1);
potence(0, -7, 6.1);
dalle(-6, -3.8, -10.4, -7.6, 3); // plongeoirs : on saute de là vers la barre
dalle(3.8, 6, -10.4, -7.6, 3);

// --- parcours : la rue des murets, puis une boucle sur les toits, retour par la porte nord
immeuble(-35, -14, -8, -4, 3.4, 'toitB');
immeuble(-35, -14, 4, 8, 3.4, 'toitA');
bx(-18.5, -18, -4, 4, 0, 1, 'low');
bx(-23, -22.5, -4, 4, 0, 1.1, 'low');
bx(-27.5, -27, -4, 4, 0, 1, 'low');
bx(-32.6, -31.6, -4, 4, 1.2, 2.3, 'beam');
immeuble(-48, -37, -8, 8, 3, 'toitA');
bx(-48.6, -48, -26, 8, 0, 8.4, 'run');
immeuble(-48, -38, -32, -20, 3, 'toitC');
bx(-42, -39.5, -31.6, -31.2, 3, 4.2, 'low');
potence(-33, -28.4, 6.1);
potence(-33, -23.6, 6.1);
dalle(-38, -36.6, -28, -24, 3);
immeuble(-28, -17, -32, -20, 4.5, 'toitB');
immeuble(-17, -8, -33, -23, 8.4, 'toitC');
immeuble(-5, 2, -34, -27, 6, 'toitA');
FACADES.push(bx(2, 6.5, -37, -26, 0, 10.5, 'block', { c: 'mur' })); // la tour à contourner
immeuble(7.6, 18, -26, -18, 4.5, 'toitB');
mur('z', 17.8, -26, -18, 4.5, 3.2, [[-24.6, -19.4, 'f']]);
immeuble(22, 30, -27, -17, 3, 'toitA');
bx(-9.5, -9, -19, -14, 0, 1.1, 'low');
bx(2, 2.5, -17.6, -14, 0, 1.1, 'low');

// --- atelier : un module par mouvement (nord-est)
bx(33, 60.6, -45.6, -45, 0, 5, 'wall');
bx(60, 60.6, -45, -15, 0, 5, 'wall');
for (const x of [35, 38, 41]) bx(x, x + 0.5, -20, -16, 0, 1.1, 'low'); // speed vault
bx(46, 47, -20.5, -15.5, 1.2, 2.3, 'beam'); // glissade
bx(51, 51.5, -20, -16, 0, 2.3, 'high');
bx(36, 39, -31, -27.5, 0, 3, 'plat'); // wallrun
bx(36, 48, -31.8, -31, 0, 6, 'run');
bx(47, 50, -31, -27.5, 0, 3, 'plat');
immeuble(53, 59, -31, -25, 3, 'toitA'); // barres : rouge à l'angle, orange devant
potence(53.9, -22.6, 3.3);
potence(58.1, -22.6, 3.3);
bx(34, 38, -44, -40, 0, 2.2, 'plat'); // grimpe : trois hauteurs
bx(38, 42, -44, -40, 0, 4.6, 'plat');
bx(42, 46, -44, -40, 0, 8.6, 'plat');
bx(47.6, 53.2, -44.8, -44.2, 0, 5, 'run'); // salto mural
mur('z', 54.4, -42.4, -36.4, 0, 3.2, [[-41.4, -37.4, 'f']]); // vitre : coup de pied ou plongeon

// --- stand de tir (est)
bx(13, 74, -13.6, -13, 0, 3.4, 'wall');
bx(13, 74, 13, 13.6, 0, 3.4, 'wall');
bx(73.4, 74, -13, 13, 0, 5, 'wall');
for (const z of [-10, -5, 0, 5, 10]) bx(18, 18.6, z - 1.7, z + 1.7, 0, 1.2, 'counter');
for (const z of [-7.5, -2.5, 2.5, 7.5]) bx(16, 19, z - 0.12, z + 0.12, 0, 2.4, 'block');
for (const [x, z] of [
  [40, -4],
  [40, 6],
  [55, 1],
])
  bx(x, x + 0.6, z - 1.5, z + 1.5, 0, 0.9, 'block');

// --- arène (sud), symétrique par rotation autour de (0, 33) : trois voies, trois hauteurs (sol, 3,2 m, 6,2 m, tours à 9 m)
const arene0 = B.length,
  vitres0 = GLASS0.length;
const AZ = 33,
  sy = (x1, x2, z1, z2, y1, y2, t, o) => {
    bx(x1, x2, AZ + z1, AZ + z2, y1, y2, t, o);
    bx(-x2, -x1, AZ - z2, AZ - z1, y1, y2, t, o);
  },
  // le même mur percé, posé deux fois
  sm = (ax, at, a, e, y, h, tr = [], c) => {
    mur(ax, ax === 'x' ? AZ + at : at, ax === 'x' ? a : AZ + a, ax === 'x' ? e : AZ + e, y, h, ax === 'x' ? tr : tr.map(([p, q, k]) => [AZ + p, AZ + q, k]), c);
    mur(ax, ax === 'x' ? AZ - at : -at, ax === 'x' ? -e : AZ - e, ax === 'x' ? -a : AZ - a, y, h, tr.map(([p, q, k]) => (ax === 'x' ? [-q, -p, k] : [AZ - q, AZ - p, k])), c); // prettier-ignore
  };
bx(-22.6, -3, 14.4, 15, 0, 9, 'wall');
bx(3, 22.6, 14.4, 15, 0, 9, 'wall');
bx(-22.6, 22.6, 51, 51.6, 0, 9, 'wall');
bx(-22.6, -22, 15, 51, 0, 9, 'wall');
bx(22, 22.6, 15, 51, 0, 9, 'wall');
// bâtiment central : rez-de-chaussée ouvert, étage vitré, toit
sm('x', -4.8, -6, 6, 0, 2.9, [[-4.4, -2, 'f'], [2, 4.4, 'p']], 'kiosque');
sm('z', -5.8, -4.6, 4.6, 0, 2.9, [[-1.2, 1.2, 'p']], 'kiosque');
bx(-0.8, 0.8, AZ - 0.8, AZ + 0.8, 0, 6.2, 'high', { c: 'mur' });
bx(-6, 6, AZ - 8, AZ + 8, 2.9, 3.2, 'plat', { c: 'dalle' }); // le plancher déborde en balcon au nord et au sud
sm('x', -4.8, -6, 6, 3.2, 2.7, [[-4.8, -2.4, 'p'], [0.6, 3.4, 'f']], 'mur');
sm('z', -5.8, -4.6, 4.6, 3.2, 2.7, [[2, 4.2, 'p']], 'mur');
bx(-6, 6, AZ - 5, AZ + 5, 5.9, 6.2, 'plat', { c: 'toitB' });
sy(-5.5, -2.6, -4.9, -4.5, 6.2, 7.3, 'low');
for (const x of [-5.8, 5.8]) sy(x - 0.2, x + 0.2, -7.9, -7.5, 0, 2.9, 'high');
// escalier du sol au balcon
for (let i = 0; i < 9; i++) sy(-6 - (i + 1) * 0.42, -6 - i * 0.42, -8, -6, 0, 3.2 - (i + 1) * 0.31, 'stair');
// maison de l'est (et sa jumelle à l'ouest) : toit à 3,2 m, passerelle vers le centre, tour à 6,2 puis 9 m
sm('z', 12.2, 1, 13, 0, 2.9, [[2.4, 4.6, 'p'], [7, 9.4, 'f']], 'mur');
sm('x', 1.2, 12, 22, 0, 2.9, [[15.4, 17.6, 'p']], 'mur');
sm('x', 12.8, 12, 22, 0, 2.9, [[17, 19.4, 'f']], 'mur');
sy(12, 22, 1, 13, 2.9, 3.2, 'plat', { c: 'toitA' });
sy(6, 12, 2, 4.4, 2.9, 3.2, 'plat', { c: 'dalle' });
sy(16.5, 22, 7.5, 13, 3.2, 6.2, 'roof', { c: 'toitC' });
sy(19, 22, 10, 13, 6.2, 9, 'roof', { c: 'toitA' });
sy(12, 14.6, 12.4, 12.8, 3.2, 4.3, 'low');
// immeuble plein du nord-est (et jumeau) : 3,2 m, avec un étage de plus au fond
sy(12.4, 22, -14, -6, 0, 3.2, 'roof', { c: 'toitB' });
sy(17.5, 22, -14, -10, 3.2, 6.2, 'roof', { c: 'toitA' });
sy(12.4, 12.8, -12.6, -9.8, 3.2, 4.3, 'low');
// voie centrale : mur à courir et murets
sy(3.4, 4, -17.9, -12, 0, 6.2, 'run');
sy(-9, -6, -13.4, -12.8, 0, 1.2, 'low');
sy(-2.4, 0.6, -11.2, -10.6, 0, 1.2, 'low');
sy(8.4, 9, -3.4, -0.6, 0, 1.2, 'low');
sy(16, 19, -3.4, -2.8, 0, 1.2, 'low');
sy(8, 9.2, 8.6, 10, 0, 2.3, 'high');
// portiques des barres orange, entre le balcon et l'immeuble
sy(9, 9.4, -9.1, -8.7, 0, 6.5, 'high');
sy(9, 9.4, -5.6, -5.2, 0, 6.5, 'high');
/* Dessinée à l'échelle 1, puis agrandie comme les cartes de match, sans bouger sa porte nord (z = 15). Les écarts des barres
   orange et de la passerelle restent réglés sur la portée d'un saut. */
const AR = etire(
    B.slice(arene0).map((b) => ({ ...b, z1: b.z1 - AZ, z2: b.z2 - AZ })),
    22, 18, 1.28, [['z', -9.1, -5.2]], // prettier-ignore
  ),
  az = (z) => 15 + AR.Z(18) + AR.Z(z - AZ);
for (const b of [...B.slice(arene0), ...GLASS0.slice(vitres0)]) Object.assign(b, { x1: AR.X(b.x1), x2: AR.X(b.x2), z1: az(b.z1), z2: az(b.z2) });
for (const b of GLASS0.slice(vitres0)) {
  // une vitre reste une vitre : 4 cm, au milieu du mur
  const k = b.x2 - b.x1 < b.z2 - b.z1 ? 'x' : 'z',
    c = (b[k + '1'] + b[k + '2']) / 2;
  b[k + '1'] = c - 0.02;
  b[k + '2'] = c + 0.02;
}
export const ARENE = { hx: AR.X(22), z1: 15, z2: az(51), x: AR.X, z: az };

/* Calcule ce qui dépend des voisins : murs où l'on peut courir, sens de montée des marches. */
export function prep(L) {
  for (const b of L)
    b.run = b.t === 'run' || ((b.t === 'block' || b.t === 'wall' || b.t === 'plat' || b.t === 'roof') && b.y2 - b.y1 >= 3);
  // deux conteneurs empilés forment un seul grand mur
  for (const a of L)
    if (a.t === 'plat')
      for (const b of L)
        if (b.t === 'plat' && a !== b && Math.abs(a.y2 - b.y1) < 0.02 && Math.abs(a.x1 - b.x1) + Math.abs(a.x2 - b.x2) + Math.abs(a.z1 - b.z1) + Math.abs(a.z2 - b.z2) < 0.1) a.run = b.run = true; // prettier-ignore
  const S = L.filter((b) => b.t === 'stair'),
    beside = (q, b) => Math.abs(q.z1 - b.z1) < 0.01 && Math.min(Math.abs(q.x1 - b.x2), Math.abs(q.x2 - b.x1)) < 0.01;
  for (const b of S) {
    const n = S.find((q) => Math.abs(q.y2 - b.y2 - 0.31) < 0.01 && beside(q, b)),
      m = n || S.find((q) => Math.abs(b.y2 - q.y2 - 0.31) < 0.01 && beside(q, b));
    b.up = m ? Math.sign((m.x1 - b.x1) * (n ? 1 : -1)) : 0; // vers la marche voisine plus haute
  }
}
for (const b of B) if (b.z1 > 15 && b.z2 < ARENE.z2 && b.t === 'roof') FACADES.push(b);
prep(B);
// Un seul terrain actif à la fois : le camp d'entraînement ou une carte de match
export const BASE = B.slice();
const BLIM = { x1: -53.6, x2: 77.6, z1: -51.6, z2: SUD - 0.4 };
export const LIM = { ...BLIM };
// barres où se balancer : axe 'x' ou 'z', milieu (x, z), hauteur y, demi-longueur h
export const BARS0 = [
  { ax: 'z', x: 0, z: -9, y: 5.8, h: 1.85 }, // hub, porte nord
  { ax: 'z', x: -33, z: -26, y: 5.9, h: 2.25 }, // parcours
  { ax: 'x', x: 56, z: -22.6, y: 2.95, h: 1.95 }, // atelier
  { ax: 'z', x: ARENE.x(9.2), z: ARENE.z(33 - 7.15), y: 6.1, h: 1.6 }, // arène
  { ax: 'z', x: ARENE.x(-9.2), z: ARENE.z(33 + 7.15), y: 6.1, h: 1.6 },
];
export const BARS = [...BARS0];
export function setWorld(map) {
  BARS.length = 0;
  BARS.push(...(map ? map.bars || [] : BARS0));
  ANGLES.length = 0;
  ANGLES.push(...(map ? map.angles || [] : ANG0));
  B.length = 0;
  B.push(...(map ? map.boxes : BASE));
  Object.assign(LIM, map ? { x1: map.lim.x1 + 0.4, x2: map.lim.x2 - 0.4, z1: map.lim.z1 + 0.4, z2: map.lim.z2 - 0.4 } : BLIM);
}

export const ZONES = [
  { id: 'stand', name: 'Stand de tir', x1: 12, x2: 74, z1: -13.6, z2: 13.6, prompt: '{KeyT} · série de 30 s' },
  { id: 'parcours', name: 'Parcours', x1: -54, x2: -12.4, z1: -14, z2: 10, prompt: '{KeyT} · reprendre au départ' },
  { id: 'parcours', name: 'Parcours', x1: -54, x2: 31, z1: -44, z2: -13.6, prompt: '{KeyT} · reprendre au départ' },
  { id: 'atelier', name: 'Atelier', x1: 31, x2: 61, z1: -46, z2: -13.6, prompt: 'Un module par mouvement' },
  { id: 'arene', name: 'Arène', x1: -ARENE.hx - 1, x2: ARENE.hx + 1, z1: 14, z2: ARENE.z2 + 1, prompt: '{KeyT} · nombre de bots' },
];
export const zoneAt = (p) =>
  ZONES.find((z) => p.x > z.x1 && p.x < z.x2 && p.z > z.z1 && p.z < z.z2) || { id: 'hub', name: 'Hub', prompt: '' };

/* Étapes du parcours. box : volume à traverser, rue comprise. y : hauteur attendue ; passé plus bas, c'est la rue et 3 s de plus.
   g : le portique dessiné. at : départ d'essai. */
const HA = 14,
  pas = (n, x1, x2, z1, z2, y, g, tip) => ({ n, box: [x1, x2, z1, z2, 0, HA], y, g, tip });
export const COURSE = [
  { n: 'Départ', box: [-14.6, -13.2, -4, 4, 0, 3], y: 0, g: [-14.6, -13.2, -4, 4, 0, 3], at: [-12.3, 0, 0, Math.PI / 2], tip: 'Sprinte : {ShiftLeft}' },
  pas('Murets', -30.5, -29, -4, 4, 0, [-30.5, -29, -4, 4, 0, 3], 'Garde {ShiftLeft} : les murets se passent en speed vault'),
  pas('Poutre', -36.6, -35, -8, 8, 0, [-36.6, -35, -4, 4, 0, 3], 'Glisse dessous avec {KeyC}, ou passe par-dessus'),
  pas('Climb up', -48, -30, -12, -6.5, 3, [-48, -37.5, -8.6, -7.6, 3, 6], 'Climb up : {ShiftLeft} et {KeyE} face au mur, puis vise le mur vert'),
  pas('Wallrun', -54, -30, -24, -21, 3, [-48, -38.4, -23, -21, 3, 6], 'Saute contre le mur vert et garde la direction'),
  pas('Barre orange', -27.5, -25.5, -40, -9, 4.5, [-27.5, -25.5, -32, -20, 4.5, 7.5], 'Saute vers la barre orange, elle te lance'),
  pas('Course verticale', -15.5, -13.5, -40, -9, 8.4, [-15.5, -13.5, -33, -23, 8.4, 11.4], 'Cours droit dans le mur et maintiens {KeyE}'),
  pas('Corner swing', 8.4, 10, -40, -14, 4.5, [8.4, 10, -26, -18, 4.5, 7.5], 'Descends, saute vers la barre rouge, puis {KeyE} pour te lancer'),
  pas('Plongeon', 22.4, 24.4, -40, -14, 3, [22.4, 24.4, -27, -17, 3, 6], 'Sprinte dans la vitre : le pied la casse. {Space} pour plonger en tirant'),
  pas('Arrivée', -4.5, 4.5, -16.4, -14.2, 0, [-4.5, 4.5, -16.4, -14.2, 0, 3], 'Descends et sprinte jusqu’à la porte nord du hub'),
];

// --- collisions du personnage
export const R = 0.32;
const hit = (p, h, b, e = 0.01) =>
  p.x - R < b.x2 && p.x + R > b.x1 && p.y + e < b.y2 && p.y + h > b.y1 && p.z - R < b.z2 && p.z + R > b.z1;
export function free(x, y, z, h) {
  const p = { x, y, z };
  for (const b of B) if (hit(p, h, b)) return false;
  return true;
}
function pushOut(o, ax, wasG) {
  const p = o.p,
    v = o.v;
  for (const b of B) {
    if (b === o.skip || !hit(p, o.h, b)) continue;
    if (wasG && b.y2 - p.y <= 0.46 && free(p.x, b.y2, p.z, o.h)) {
      p.y = b.y2;
      continue;
    }
    const lo = b[ax + '1'],
      hi = b[ax + '2'],
      to = v[ax] > 0 || (v[ax] === 0 && p[ax] < (lo + hi) / 2) ? lo - R - 1e-4 : hi + R + 1e-4;
    if (Math.abs(to - p[ax]) > 0.6) continue; // il n'est pas entré par ce côté : l'étape verticale s'en charge
    p[ax] = to;
    v[ax] = 0;
  }
}
// Corps pris dans le flanc d'un bloc : il ressort par le côté le plus proche, jamais par le dessous ni d'un bond jusqu'au sommet
function eject(o, b, y0) {
  const p = o.p,
    y = p.y;
  // on cherche autour, de plus en plus loin mais jamais au-delà d'un pas ; à défaut on ne bouge pas
  const L = [
    ['x', b.x1 - R - 1e-4],
    ['x', b.x2 + R + 1e-4],
    ['z', b.z1 - R - 1e-4],
    ['z', b.z2 + R + 1e-4],
  ]
    .map(([k, v]) => [k, v, Math.abs(v - p[k])])
    .filter((a) => a[2] < 0.7)
    .sort((a, c) => a[2] - c[2]);
  const to = L.find(([k, v]) => free(k === 'x' ? v : p.x, y, k === 'z' ? v : p.z, Math.min(o.h, 1)));
  if (to) {
    p[to[0]] = to[1];
    o.v[to[0]] = 0;
  } else {
    p.y = y0;
    o.v.y = 0;
    if (!free(p.x, y0, p.z, 0.5) && b.y2 - y0 < 1.3 && free(p.x, b.y2 + 0.01, p.z, 0.5)) p.y = b.y2 + 0.01; // enfoncé dans le bloc : il remonte dessus
  }
}
export function move(o, dt) {
  const p = o.p,
    v = o.v,
    wasG = o.g;
  o.g = false;
  const n = Math.max(1, Math.ceil((Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt) / 0.25)),
    d = dt / n;
  /* La gravité vient d'être ajoutée à la vitesse pour tout le pas : on avance avec la vitesse moyenne du pas (dv).
     Sans ça, on sautait 5 cm plus haut à 240 images par seconde qu'à 60. */
  let w = v.y + (o.dv || 0);
  o.dv = 0;
  for (let i = 0; i < n; i++) {
    p.x += v.x * d;
    pushOut(o, 'x', wasG);
    p.z += v.z * d;
    pushOut(o, 'z', wasG);
    const y0 = p.y;
    p.y += w * d;
    for (const b of B)
      if (b !== o.skip && hit(p, o.h, b, 0)) {
        if (w <= 0 ? b.y2 - y0 > 0.5 : y0 + o.h - b.y1 > 0.5) {
          eject(o, b, y0);
          w = v.y;
        } else if (w <= 0) {
          p.y = b.y2;
          w = v.y = 0;
          o.g = true;
        } else {
          p.y = b.y1 - o.h;
          w = v.y = 0;
        }
      }
  }
  p.x = Math.max(LIM.x1, Math.min(LIM.x2, p.x));
  p.z = Math.max(LIM.z1, Math.min(LIM.z2, p.z)); // limite invisible de la map
  if (!o.g && v.y <= 0) {
    // colle au sol dans les escaliers
    const down = wasG ? 0.42 : 0.05;
    let best = -1e9;
    for (const b of B)
      if (
        b !== o.skip &&
        p.x - R < b.x2 &&
        p.x + R > b.x1 &&
        p.z - R < b.z2 &&
        p.z + R > b.z1 &&
        b.y2 <= p.y + 0.011 &&
        b.y2 > p.y - down &&
        b.y2 > best
      )
        best = b.y2;
    if (best > -1e8) {
      p.y = best;
      v.y = 0;
      o.g = true;
    }
  }
}
// debout sur un toit débordant : direction du bord le plus proche, pour en glisser
export function surToit(p) {
  const b = B.find((q) => q.cap && Math.abs(q.y2 - p.y) < 0.05 && p.x > q.x1 - R && p.x < q.x2 + R && p.z > q.z1 - R && p.z < q.z2 + R);
  if (!b) return null;
  const d = [p.x - b.x1, b.x2 - p.x, p.z - b.z1, b.z2 - p.z],
    i = d.indexOf(Math.min(...d));
  return { x: [-1, 1, 0, 0][i], z: [0, 0, -1, 1][i] };
}
export function groundAt(x, z, top) {
  let y = -1e9;
  for (const b of B) if (x > b.x1 && x < b.x2 && z > b.z1 && z < b.z2 && b.y2 <= top && b.y2 > y) y = b.y2;
  return y;
}

// --- rayons
export function rayBox(o, d, b) {
  let a = 0,
    c = 1e9;
  for (const [k, lo, hi] of [
    ['x', b.x1, b.x2],
    ['y', b.y1, b.y2],
    ['z', b.z1, b.z2],
  ]) {
    const q = o[k],
      e = d[k];
    if (Math.abs(e) < 1e-9) {
      if (q < lo || q > hi) return null;
      continue;
    }
    let t1 = (lo - q) / e,
      t2 = (hi - q) / e;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > a) a = t1;
    if (t2 < c) c = t2;
    if (a > c) return null;
  }
  return a;
}
export function ray(o, d, max) {
  let t = max,
    box = null;
  for (const b of B) {
    const r = rayBox(o, d, b);
    if (r !== null && r < t) {
      t = r;
      box = b;
    }
  }
  return { t, box };
}
export function los(a, b) {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
    l = Math.hypot(d.x, d.y, d.z) || 1;
  d.x /= l;
  d.y /= l;
  d.z /= l;
  return ray(a, d, l).t >= l - 0.02;
}
export function boxNormal(p, b) {
  let best = 1e9,
    n = [0, 1, 0];
  for (const [d, m] of [
    [Math.abs(p.x - b.x1), [-1, 0, 0]],
    [Math.abs(p.x - b.x2), [1, 0, 0]],
    [Math.abs(p.y - b.y1), [0, -1, 0]],
    [Math.abs(p.y - b.y2), [0, 1, 0]],
    [Math.abs(p.z - b.z1), [0, 0, -1]],
    [Math.abs(p.z - b.z2), [0, 0, 1]],
  ])
    if (d < best) {
      best = d;
      n = m;
    }
  return n;
}
// Normale horizontale du côté de la boîte le plus proche du personnage
export function sideNormal(p, b) {
  const cx = Math.max(b.x1, Math.min(b.x2, p.x)),
    cz = Math.max(b.z1, Math.min(b.z2, p.z));
  const nx = p.x - cx,
    nz = p.z - cz;
  if (Math.abs(nx) < 1e-4 && Math.abs(nz) < 1e-4) return null;
  return Math.abs(nx) > Math.abs(nz) ? { x: Math.sign(nx), z: 0 } : { x: 0, z: Math.sign(nz) };
}
export function wallAt(p, dx, dz, dist, runOnly) {
  const qx = p.x + dx * (R + dist),
    qz = p.z + dz * (R + dist),
    qy = p.y + 1;
  for (const b of B) {
    if (qx < b.x1 || qx > b.x2 || qz < b.z1 || qz > b.z2 || qy < b.y1 || qy > b.y2) continue;
    if (runOnly ? !b.run : b.y2 - p.y < 1.6) continue;
    const n = sideNormal(p, b);
    if (n && n.x * dx + n.z * dz < -0.5) return { n, b };
  }
  return null;
}
const under = (p) => {
  let b = null;
  for (const q of B) if (p.x > q.x1 && p.x < q.x2 && p.z > q.z1 && p.z < q.z2 && q.y2 <= p.y + 0.4 && (!b || q.y2 > b.y2)) b = q;
  return b;
};
/* Rebord à escalader. Renvoie { b, y, d } : boîte, hauteur d'arrivée, distance à la face.
   Les murs d'enceinte et les toits débordants (cap) ne se grimpent pas, et un escalier ne se grimpe que par le côté. */
export function ledge(p, dir, maxRel, reach = 0.45, wall = false) {
  const qx = p.x + dir.x * (R + reach),
    qz = p.z + dir.z * (R + reach),
    u = under(p),
    onStair = u?.t === 'stair';
  let best = null;
  const col = [];
  for (const b of B) {
    if (b.cap || b.t === 'wall' || (b.t === 'run' && !wall) || b.t === 'beam' || b.t === 'floor') continue;
    if (qx < b.x1 || qx > b.x2 || qz < b.z1 || qz > b.z2) continue;
    if (b.t === 'stair' && (onStair || Math.abs(dir.x * b.up) > 0.75)) continue;
    if (onStair && b.t !== 'stair' && dir.x * u.up > 0.2 && p.y - u.y2 < 1.6) continue; // en haut des marches, on continue à marcher
    col.push(b);
    if (!best || b.y2 > best.y2 + 0.001 || (b.y2 > best.y2 - 0.001 && b.y1 < best.y1)) best = b;
  }
  if (!best) return null;
  /* Fenêtre : l'allège a de la place au-dessus d'elle, c'est elle le rebord, pas le linteau qui la surmonte.
     Sur un mur plein, la pièce du bas est couverte par celle du haut et n'est jamais libre. */
  if (best.t !== 'stair')
    for (const b of col.sort((a, c) => a.y2 - c.y2))
      if (b !== best && b.y2 - p.y > 0.47 && b.y2 < best.y2 - 0.5 && free(qx, b.y2 + 0.02, qz, 1.05)) {
        best = b;
        break;
      }
  let y = best.y2,
    foot = best.y1; // un mur et la dalle posée dessus ne font qu'un
  for (let again = true; again; ) {
    again = false;
    for (const b of B)
      if (b.y1 < foot - 0.01 && b.y2 > foot - 0.05 && b.t !== 'wall' && qx > b.x1 && qx < b.x2 && qz > b.z1 && qz < b.z2) {
        foot = b.y1;
        again = true;
      }
  }
  if (best.t === 'stair')
    for (const b of B)
      if (b.t === 'stair' && qx - R < b.x2 && qx + R > b.x1 && qz - R < b.z2 && qz + R > b.z1) y = Math.max(y, b.y2); // à cheval sur deux marches : la plus haute
  /* Sous une dalle ou un plafond : son bord n'est pas à portée, il faudrait passer au travers.
     À peine engagé dessous, on se tient encore à l'aplomb de l'arête : là, elle s'attrape. */
  for (const b of B)
    if (b.y1 > p.y + 0.9 && b.y1 < y - 0.02 && p.x > b.x1 && p.x < b.x2 && p.z > b.z1 && p.z < b.z2) {
      const e = Math.min(
        Math.abs(dir.x) > 0.3 ? (dir.x > 0 ? p.x - b.x1 : b.x2 - p.x) : 9,
        Math.abs(dir.z) > 0.3 ? (dir.z > 0 ? p.z - b.z1 : b.z2 - p.z) : 9,
      );
      if (e > 0.2) return null;
    }
  const rel = y - p.y;
  if (rel <= 0.47 || rel > maxRel || foot > p.y + 1.7 || !free(qx, y + 0.02, qz, 1.05)) return null;
  const n = sideNormal(p, best),
    d = !n ? 0 : n.x ? (n.x > 0 ? p.x - best.x2 : best.x1 - p.x) : n.z > 0 ? p.z - best.z2 : best.z1 - p.z;
  return { b: best, y, rel, d: Math.max(0.1, d) };
}
// Couvert au contact : bas (on tire par-dessus) ou haut (on sort par le côté)
export function coverAt(p, reach = 0.32) {
  let best = null,
    bg = reach;
  for (const b of B) {
    if (b.t === 'floor' || b.t === 'stair' || b.t === 'beam') continue;
    const rel = b.y2 - p.y;
    if (rel < 0.85 || b.y1 > p.y + 0.3) continue;
    const g = Math.max(b.x1 - (p.x + R), p.x - R - b.x2, b.z1 - (p.z + R), p.z - R - b.z2);
    if (g >= bg || g < -0.1) continue;
    const n = sideNormal(p, b);
    if (!n) continue;
    bg = g;
    best = { low: rel < 1.45, n, b };
  }
  return best;
}

// Mesures utiles à l'animation : distance à la paroi, hauteur du couvert, distance aux deux bords
export function coverInfo(p, c) {
  const { b, n } = c,
    d = n.x ? (n.x > 0 ? p.x - b.x2 : b.x1 - p.x) : n.z > 0 ? p.z - b.z2 : b.z1 - p.z,
    tx = -n.z,
    tz = n.x,
    hi = tx ? (tx > 0 ? b.x2 - p.x : p.x - b.x1) : tz > 0 ? b.z2 - p.z : p.z - b.z1,
    lo = tx ? (tx > 0 ? p.x - b.x1 : b.x2 - p.x) : tz > 0 ? p.z - b.z1 : b.z2 - p.z;
  return { low: c.low, n, b, d, top: b.y2 - p.y, hi, lo, tx, tz };
}

// Obstacle bas sur la trajectoire d'un plongeon : distances d'entrée et de sortie, ou rien si on ne peut pas passer
export function lowAhead(p, dir, reach) {
  let best = null;
  for (const b of B) {
    const rel = b.y2 - p.y;
    if (b.t === 'floor' || b.t === 'stair' || rel < 0.3 || rel > 1.45 || b.y1 > p.y + 0.3) continue;
    let a = 0,
      c = 1e9;
    for (const [o, d, lo, hi] of [
      [p.x, dir.x, b.x1 - R, b.x2 + R],
      [p.z, dir.z, b.z1 - R, b.z2 + R],
    ]) {
      if (Math.abs(d) < 1e-6) {
        if (o <= lo || o >= hi) c = -1;
        continue;
      }
      const t1 = (lo - o) / d,
        t2 = (hi - o) / d;
      a = Math.max(a, Math.min(t1, t2));
      c = Math.min(c, Math.max(t1, t2));
    }
    if (c <= a + 0.02 || a > reach || c - a > 2.6) continue;
    if (!best || a < best.d1) best = { b, rel, d1: a, d2: c };
  }
  if (!best) return null;
  // la place doit être libre au-dessus et juste derrière
  const y = best.b.y2 + 0.03;
  for (let t = best.d1; t <= best.d2 + 0.3; t += 0.2) if (!free(p.x + dir.x * t, y, p.z + dir.z * t, 0.75)) return null;
  return best;
}
// linteau juste au-dessus du point d'appui : ce muret est l'allège d'une fenêtre
export const lintel = (x, y, z) => B.some((q) => q.y1 > y + 0.9 && q.y1 < y + 1.8 && x > q.x1 - 0.3 && x < q.x2 + 0.3 && z > q.z1 - 0.3 && z < q.z2 + 0.3);
export const inside = (p, b) => p.x - R < b.x2 && p.x + R > b.x1 && p.z - R < b.z2 && p.z + R > b.z1;
/* Barres d'angle : une barre rouge en biais devant l'angle d'un bâtiment. (x, z) l'angle, sx et sz le côté du vide.
   Le corner swing ne se fait que là. Prise en l'air, des deux côtés. */
export const ANG0 = [
  { x: 6, z: -6, sx: -1, sz: 1, y: 2.6 }, // hub : deux pavillons opposés
  { x: -6, z: 6, sx: 1, sz: -1, y: 2.6 },
  { x: 2, z: -26, sx: -1, sz: 1, y: 8.4 }, // parcours : la tour
  { x: 53, z: -25, sx: -1, sz: 1, y: 2.6 }, // atelier
  // arène : au sol à l'angle des maisons, à l'étage à l'angle du bâtiment central
  { x: ARENE.x(12), z: ARENE.z(33 + 1), sx: -1, sz: -1, y: 2.6 },
  { x: ARENE.x(-12), z: ARENE.z(33 - 1), sx: 1, sz: 1, y: 2.6 },
  { x: ARENE.x(6), z: ARENE.z(33 - 5), sx: 1, sz: -1, y: 5.8 },
  { x: ARENE.x(-6), z: ARENE.z(33 + 5), sx: -1, sz: 1, y: 5.8 },
];
export const ANGLES = [...ANG0];
export const AO = 0.46; // de l'angle au bout de la barre
export function angleAt(p, v) {
  for (const b of ANGLES) {
    const dx = p.x - b.x,
      dz = p.z - b.z,
      up = b.y - p.y;
    if (Math.abs(dx) > 1.7 || Math.abs(dz) > 1.7 || up < 1.05 || up > 2.45) continue;
    for (const [n1, t1] of [
      [{ x: b.sx, z: 0 }, { x: 0, z: b.sz }],
      [{ x: 0, z: b.sz }, { x: b.sx, z: 0 }],
    ]) {
      const lat = dx * n1.x + dz * n1.z,
        al = -(dx * t1.x + dz * t1.z);
      if (lat < R - 0.04 || lat > 1.35 || al < -0.25 || al > 0.75 || v.x * t1.x + v.z * t1.z < 0.6) continue;
      return { x: b.x, z: b.z, b, n1, t1, n2: t1, t2: { x: -n1.x, z: -n1.z }, lat, al };
    }
  }
  return null;
}
// barre à portée des mains pour qui la traverse en l'air
export function barAt(p, v) {
  for (const b of BARS) {
    const X = b.ax === 'x',
      side = X ? p.z - b.z : p.x - b.x,
      along = X ? p.x - b.x : p.z - b.z,
      s = X ? v.z : v.x,
      up = b.y - p.y;
    if (Math.abs(along) > b.h - 0.1 || Math.abs(s) < 2.4 || up < 1.45 || up > 2.5) continue;
    const d = -side * Math.sign(s); // positif : la barre est devant
    if (d < -0.15 || d > 0.85) continue;
    return { b, d: X ? { x: 0, z: Math.sign(s) } : { x: Math.sign(s), z: 0 }, x: X ? p.x : b.x, z: X ? b.z : p.z, s: Math.abs(s), back: d };
  }
  return null;
}
