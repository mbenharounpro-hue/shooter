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
};

// --- sol et enceinte
bx(-54, 78, -52, 54, -1, 0, 'floor');
bx(-55, 79, -53, -52, 0, 5, 'wall');
bx(-55, 79, 54, 55, 0, 5, 'wall');
bx(-55, -54, -52, 54, 0, 5, 'wall');
bx(78, 79, -52, 54, 0, 5, 'wall');

// --- hub
for (const [x, z] of [
  [-9.5, -7.5],
  [9, -7.5],
  [-9.5, 7],
  [9, 7],
])
  bx(x, x + 0.5, z, z + 0.5, 0, 4, 'block');
bx(-3, -1.5, 3, 3.6, 0, 1.2, 'low');
bx(1.5, 3, 3, 3.6, 0, 1.2, 'low');
// portique du hub, pour essayer le balancier
bx(-2, -1.6, -8.7, -8.3, 0, 3.2, 'high');
bx(1.6, 2, -8.7, -8.3, 0, 3.2, 'high');

// --- parcours (ouest puis nord, retour vers le hub)
bx(-38, -12, 4, 4.6, 0, 3.4, 'wall');
bx(-38, -12, -4.6, -4, 0, 3.4, 'wall');
bx(-20.5, -20, -4, 4, 0, 1, 'low');
bx(-25.5, -25, -4, 4, 0, 1.1, 'low');
bx(-32, -31, -4, 4, 1.2, 4, 'beam');
bx(-46, -38, -4, 4.6, 0, 2, 'plat'); // escalade
bx(-46.6, -46, -24, 4.6, 0, 7.5, 'run'); // wallrun
bx(-46, -38, -23, -15, 0, 2, 'plat');
bx(-38, -32, -23, -19, 0, 2, 'plat'); // puits de walljump
bx(-38, -32, -19.3, -18.7, 0, 8, 'run');
bx(-38, -32, -23.3, -22.7, 0, 8, 'run');
bx(-46.6, -38, -23.6, -23, 0, 5, 'wall');
bx(-32, -22, -24, -18, 0, 5.5, 'plat');
bx(-22.4, -22, -24, -18, 7.3, 8.6, 'beam'); // fenêtre à traverser en plongeon
bx(-22.4, -22, -24.6, -24, 5.5, 8.6, 'block');
bx(-22.4, -22, -18, -17.4, 5.5, 8.6, 'block');
bx(-16.4, -8, -24, -18, 0, 4.5, 'plat');

// --- couloir de couverts (nord-est)
bx(4.4, 5, -48, -15, 0, 4, 'wall');
bx(27, 27.6, -48, -15, 0, 4, 'wall');
bx(4.4, 27.6, -48.6, -48, 0, 4, 'wall');
bx(8, 12, -19.6, -19, 0, 1.2, 'low');
bx(19, 23, -20.6, -20, 0, 1.2, 'low');
bx(14.4, 15.8, -24, -22.4, 0, 2.3, 'high');
bx(7, 10, -27, -26.4, 0, 1.2, 'low');
bx(20, 21.4, -28, -26.4, 0, 2.3, 'high');
bx(12.5, 17, -30.6, -30, 0, 1.2, 'low');
bx(7, 8.4, -34, -32.4, 0, 2.3, 'high');
bx(20, 24, -34.6, -34, 0, 1.2, 'low');
bx(13.6, 15.2, -37, -36.4, 0, 1.2, 'low');
bx(7, 11, -42.6, -42, 0, 1.2, 'low');
bx(14, 18, -42.6, -42, 0, 1.2, 'low');
bx(21, 25, -42.6, -42, 0, 1.2, 'low');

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

// --- arène (sud), symétrique par rotation autour de (0, 33)
const AZ = 33,
  sy = (x1, x2, z1, z2, y1, y2, t) => {
    bx(x1, x2, AZ + z1, AZ + z2, y1, y2, t);
    bx(-x2, -x1, AZ - z2, AZ - z1, y1, y2, t);
  };
bx(-22.6, -3, 14.4, 15, 0, 5, 'wall');
bx(3, 22.6, 14.4, 15, 0, 5, 'wall');
bx(-22.6, 22.6, 51, 51.6, 0, 5, 'wall');
bx(-22.6, -22, 15, 51, 0, 5, 'wall');
bx(22, 22.6, 15, 51, 0, 5, 'wall');
sy(6, 15, -14, -8, 0, 3.4, 'roof');
for (let i = 0; i < 10; i++) sy(6 - (i + 1) * 0.42, 6 - i * 0.42, -10.4, -8, 0, 3.4 - (i + 1) * 0.31, 'stair');
sy(6.2, 9, -8.5, -8, 3.4, 4.6, 'low');
sy(13, 15, -8.5, -8, 3.4, 4.6, 'low');
sy(-13, -5, -5.4, -4.9, 0, 4.6, 'run');
bx(-0.9, 0.9, AZ - 0.9, AZ + 0.9, 0, 2.3, 'high');
sy(-5, -2, -12, -11.4, 0, 1.2, 'low');
sy(-17, -14, -11, -10.4, 0, 1.2, 'low');
sy(3.5, 6.5, -3, -2.4, 0, 1.2, 'low');
sy(10, 11.4, -3.6, -2, 0, 2.3, 'high');
sy(16.5, 17.1, -5, -2, 0, 1.2, 'low');
sy(-19, -17.6, -4, -2.4, 0, 2.3, 'high');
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
prep(B);
// Un seul terrain actif à la fois : le camp d'entraînement ou une carte de match
export const BASE = B.slice();
const BLIM = { x1: -53.6, x2: 77.6, z1: -51.6, z2: 53.6 };
export const LIM = { ...BLIM };
// barres où se balancer : axe 'x' ou 'z', milieu (x, z), hauteur y, demi-longueur h
export const BARS0 = [{ ax: 'x', x: 0, z: -8.5, y: 2.95, h: 1.6 }]; // celle du hub
export const BARS = [...BARS0];
export function setWorld(map) {
  BARS.length = 0;
  BARS.push(...(map ? map.bars || [] : BARS0));
  B.length = 0;
  B.push(...(map ? map.boxes : BASE));
  Object.assign(LIM, map ? { x1: map.lim.x1 + 0.4, x2: map.lim.x2 - 0.4, z1: map.lim.z1 + 0.4, z2: map.lim.z2 - 0.4 } : BLIM);
}

export const ZONES = [
  { id: 'stand', name: 'Stand de tir', x1: 12, x2: 74, z1: -13.6, z2: 13.6, prompt: '{KeyT} · série de 30 s' },
  { id: 'parcours', name: 'Parcours', x1: -54, x2: -12, z1: -26, z2: 6, prompt: '{KeyT} · reprendre au départ' },
  { id: 'parcours', name: 'Parcours', x1: -22, x2: -1, z1: -26, z2: -14, prompt: '{KeyT} · reprendre au départ' },
  { id: 'couvert', name: 'Couloir de couverts', x1: 4, x2: 28, z1: -49, z2: -14, prompt: '{KeyT} · relancer les sentinelles' },
  { id: 'arene', name: 'Arène', x1: -23, x2: 23, z1: 14, z2: 52, prompt: '{KeyT} · nombre de bots' },
];
export const zoneAt = (p) =>
  ZONES.find((z) => p.x > z.x1 && p.x < z.x2 && p.z > z.z1 && p.z < z.z2) || { id: 'hub', name: 'Hub', prompt: '' };

// Étapes du parcours : volume à traverser, point de reprise, consigne
export const COURSE = [
  { n: 'Départ', box: [-15, -13.6, -4, 4, 0, 3], at: [-12.5, 0, 0, Math.PI / 2], tip: 'Sprinte : {ShiftLeft}' },
  {
    n: 'Franchissement',
    box: [-27.5, -26, -4, 4, 0, 4],
    at: [-27, 0, 0, Math.PI / 2],
    tip: 'Garde le sprint, les murets se passent tout seuls',
  },
  {
    n: 'Glissade',
    box: [-34.5, -33, -4, 4, 0, 4],
    at: [-34, 0, 0, Math.PI / 2],
    tip: 'Sprint puis {KeyC} pour glisser sous la poutre',
  },
  { n: 'Escalade', box: [-46, -38, -4, 4, 1.9, 5], at: [-43, 2, 1, 0], tip: '{KeyE} face au mur pour grimper' },
  {
    n: 'Wallrun',
    box: [-46, -38, -23, -15, 1.9, 6],
    at: [-42, 2, -17, 0],
    tip: 'Saute contre le mur vert en sprintant, garde la direction, puis {KeyE} pour te détacher, ou pour basculer par-dessus si le haut est à portée',
  },
  {
    n: 'Walljump',
    box: [-32, -28, -24, -18, 5.4, 9],
    at: [-30, 5.5, -21, -Math.PI / 2],
    tip: '{KeyE} contre un mur, puis {KeyE} contre l’autre',
  },
  {
    n: 'Plongeon',
    box: [-16.4, -8, -24, -18, 4.4, 8],
    at: [-13, 4.5, -21, -Math.PI / 2],
    tip: '{Space} : plonge à travers la vitre et tire les cibles en vol, garde-le enfoncé pour glisser',
  },
  {
    n: 'Arrivée',
    box: [-5, -2, -25, -17, 0, 4],
    at: [-1, 0, -21, -Math.PI / 2],
    tip: 'Plonge du toit : la chute finit en roulade',
  },
];
// Zones de chute du parcours : retour au dernier point de passage
export const PITS = [
  [-46, -38, -15, -4],
  [-38, -32, -18.7, -5],
  [-22, -16.4, -24, -18],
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
  for (let i = 0; i < n; i++) {
    p.x += v.x * d;
    pushOut(o, 'x', wasG);
    p.z += v.z * d;
    pushOut(o, 'z', wasG);
    const y0 = p.y;
    p.y += v.y * d;
    for (const b of B)
      if (b !== o.skip && hit(p, o.h, b, 0)) {
        if (v.y <= 0 ? b.y2 - y0 > 0.5 : y0 + o.h - b.y1 > 0.5) eject(o, b, y0);
        else if (v.y <= 0) {
          p.y = b.y2;
          v.y = 0;
          o.g = true;
        } else {
          p.y = b.y1 - o.h;
          v.y = 0;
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
   Les murs d'enceinte ne se grimpent pas, et un escalier ne se grimpe que par le côté. */
export function ledge(p, dir, maxRel, reach = 0.45, wall = false) {
  const qx = p.x + dir.x * (R + reach),
    qz = p.z + dir.z * (R + reach),
    u = under(p),
    onStair = u?.t === 'stair';
  let best = null;
  const col = [];
  for (const b of B) {
    if (b.t === 'wall' || (b.t === 'run' && !wall) || b.t === 'beam' || b.t === 'floor') continue;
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
export const inside = (p, b) => p.x - R < b.x2 && p.x + R > b.x1 && p.z - R < b.z2 && p.z + R > b.z1;
/* Angle sortant d'un mur à portée de main, dans le sens de la course (v), quand on veut tourner autour (w).
   n1, t1 : face longée et sens de la course ; n2, t2 : l'autre face. lat : distance à la face, al : chemin jusqu'à l'angle. */
export function cornerAt(p, v, w, { lat = 1.1, al = 1.2, turn = 0.2, y = 1.35 } = {}) {
  let best = null;
  for (const b of B) {
    if (b.t === 'floor' || b.t === 'stair' || b.y1 > p.y + 0.9 || b.y2 < p.y + y + 0.25) continue;
    for (const sx of [1, -1])
      for (const sz of [1, -1]) {
        const x = sx > 0 ? b.x2 : b.x1,
          z = sz > 0 ? b.z2 : b.z1,
          dx = p.x - x,
          dz = p.z - z;
        if (Math.abs(dx) > 1.6 || Math.abs(dz) > 1.6) continue;
        for (const [n1, t1] of [
          [{ x: sx, z: 0 }, { x: 0, z: sz }],
          [{ x: 0, z: sz }, { x: sx, z: 0 }],
        ]) {
          const l = dx * n1.x + dz * n1.z,
            a = -(dx * t1.x + dz * t1.z);
          if (l < R - 0.04 || l > lat || a < -0.35 || a > al) continue;
          if (v.x * t1.x + v.z * t1.z < 0.68) continue;
          const t2 = { x: -n1.x, z: -n1.z };
          if (w.x * t2.x + w.z * t2.z < turn) continue;
          if (best && Math.abs(a) + l >= best.al + best.lat) continue;
          // le tour doit être libre : l'arc autour de l'angle, puis un pas sur l'autre face
          let ok = true;
          for (const k of [0, 0.5, 1, 1.5708]) {
            const c = Math.cos(k) * 0.66,
              s = Math.sin(k) * 0.66;
            if (!free(x + n1.x * c + t1.x * s, p.y + 0.12, z + n1.z * c + t1.z * s, 1.6)) ok = false;
          }
          if (ok && !free(x + t1.x * 0.66 + t2.x * 0.35, p.y + 0.12, z + t1.z * 0.66 + t2.z * 0.35, 1.6)) ok = false;
          if (ok && !free(x + t1.x * 0.7 + t2.x * 1.1, p.y + 0.5, z + t1.z * 0.7 + t2.z * 1.1, 1.2)) ok = false; // de quoi repartir
          if (ok) best = { x, z, b, n1, t1, n2: t1, t2, lat: l, al: a };
        }
      }
  }
  return best;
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
