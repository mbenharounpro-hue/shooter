/* Le corps : une seule table décrit chaque volume. Elle sert deux fois : à fabriquer la peau visible,
   et à dire ce que les balles touchent. Ce que l'on voit est donc ce que l'on touche, dans toutes les poses. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OPT, FENETRE } from './guns.js';
export const LEN = { pelvis: 0.15, spine: 0.14, chest: 0.34, head: 0.24, ua: 0.28, fa: 0.25, th: 0.44, sh: 0.43 };
export const BONES = ['pelvis', 'spine', 'chest', 'head', 'uaL', 'uaR', 'faL', 'faR', 'haL', 'haR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR', 'neck', 'clL', 'clR', 'toL', 'toR', 'knL', 'knR', 'elL', 'elR']; // prettier-ignore
/* Os de détail (cou, clavicules, orteils) : ils ne portent que la peau et les vêtements, jamais les zones touchées. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/* os, bout A, bout B, rayon en A, rayon en B, zone touchée.
   Ce sont les volumes que les balles touchent, les mêmes pour toutes les tenues ; la peau et les vêtements les épousent. */
const T = [
  ['pelvis', [-0.056, 0, 0], [0.056, 0, 0], 0.125, 0.125, 'belly'],
  ['spine', [-0.048, 0.04, 0], [0.048, 0.04, 0], 0.122, 0.122, 'belly'],
  ['chest', [-0.058, 0.07, 0], [0.058, 0.07, 0], 0.13, 0.13, 'body'],
  ['chest', [-0.08, 0.2, 0], [0.08, 0.2, 0], 0.132, 0.132, 'body'],
  ['chest', [0, 0.28, 0], [0, 0.335, 0], 0.085, 0.076, 'body'],
  ['head', [0, 0.121, 0.002], [0, 0.131, 0.002], 0.126, 0.126, 'head'],
];
for (const s of ['L', 'R'])
  T.push(
    ['ua' + s, [0, 0, 0], [0, LEN.ua, 0], 0.069, 0.06, 'arm'],
    ['fa' + s, [0, 0, 0], [0, 0.22, 0], 0.059, 0.054, 'arm'],
    ['ha' + s, [0, 0.012, 0], [0, 0.066, 0], 0.049, 0.047, 'arm'],
    ['th' + s, [0, 0.02, 0], [0, LEN.th, 0], 0.09, 0.073, 'leg'],
    ['sh' + s, [0, 0, 0], [0, 0.08, 0], 0.071, 0.071, 'leg'],
    ['sh' + s, [0, 0.17, 0], [0, 0.37, 0], 0.097, 0.09, 'leg'],
    ['ft' + s, [0, -0.018, 0.028], [0, -0.022, -0.14], 0.08, 0.082, 'leg'],
  );
// Zones touchées : la même table, un rayon moyen par volume
export const HB = T.map(([n, a, b, r1, r2, zone]) => [n, ...a, ...b, (r1 + r2) / 2, zone]);

// ---------- peau ----------
const up = V(0, 1, 0);
// pose de fabrication : debout, bras le long du corps ; chaque os a un repère (haut = le long de l'os, avant = -z)
const frame = (pos, dir, front) => {
  const y = dir.clone().normalize(),
    z = front.clone().negate().addScaledVector(y, front.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z).setPosition(pos);
};
const REST = (() => {
  const o = {},
    F = V(0, 0, -1),
    dn = V(0, -1, 0);
  o.pelvis = frame(V(0, 0.95, 0), up, F);
  o.spine = frame(V(0, 1.05, 0), up, F);
  o.chest = frame(V(0, 1.19, 0), up, F);
  o.head = frame(V(0, 1.56, 0), up, F);
  o.neck = frame(V(0, 1.49, 0), up, F);
  for (const [s, k] of [
    ['L', -1],
    ['R', 1],
  ]) {
    // prettier-ignore
    const x = 0.2 * k,
      h = 0.095 * k;
    o['ua' + s] = frame(V(x, 1.44, 0), dn, V(0, 0, 1));
    o['fa' + s] = frame(V(x, 1.44 - LEN.ua, 0), dn, V(0, 0, 1));
    o['ha' + s] = frame(V(x, 1.44 - LEN.ua - LEN.fa, 0), dn, F);
    o['th' + s] = frame(V(h, 0.93, 0), dn, F);
    o['sh' + s] = frame(V(h, 0.93 - LEN.th, 0), dn, F);
    o['ft' + s] = frame(V(h, 0.93 - LEN.th - LEN.sh, 0), up, F);
    o['to' + s] = frame(V(h, 0.93 - LEN.th - LEN.sh - 0.025, -0.07), up, F); // à l'articulation des orteils
    o['kn' + s] = o['sh' + s].clone(); // rotule et coude : à mi-chemin des deux os, la peau reste ronde même pliée à fond
    o['el' + s] = o['fa' + s].clone();
    o['cl' + s] = frame(V(0.03 * k, 1.43, 0), V(k, 0, 0), F); // du sternum vers l'épaule
  }
  return o;
})();
const cone = (p, c) => {
  const t = Math.max(0, Math.min(1, ((p.x - c.a.x) * c.d.x + (p.y - c.a.y) * c.d.y + (p.z - c.a.z) * c.d.z) / c.l2));
  return Math.hypot(p.x - c.a.x - c.d.x * t, p.y - c.a.y - c.d.y * t, p.z - c.a.z - c.d.z * t) - (c.r1 + (c.r2 - c.r1) * t);
};
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k),
  len = Math.hypot,
  HY = REST.head.elements[13] + 0.126, // centre de la tête
  SOL = REST.ftL.elements[13] - 0.085, // dessous de semelle
  TOP = REST.shL.elements[13] - 0.105, // haut de botte
  CUFF = REST.faL.elements[13] - 0.165,
  SHORT = REST.uaL.elements[13] - 0.125,
  HEM = REST.pelvis.elements[13] - 0.012;
// boudins d'une doudoune : 0 sur le boudin, 1 dans le creux de la couture
const roll = (y, p) => Math.max(0, 1.02 - Math.sqrt(Math.sin((Math.PI * y) / p) ** 2 + 0.02)) ** 2.2;
/* Pièces d'une tenue. id : matière et motif (voir la peinture) ; L : volumes ; f : retouche de la forme ; g : creux à ombrer.
   Corps lisse dessous, vrais vêtements par-dessus. */
const ring = (n, y0, y1, rx, rz, r) =>
  Array.from({ length: 8 }, (_, i) => {
    const q = (j) => {
      const a = (j / 8) * Math.PI * 2;
      return [Math.sin(a) * rx, y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(a)), -Math.cos(a) * rz];
    };
    return [n, q(i), q(i + 1), r, r];
  });
function parts(o, g, lo = 1) {
  const P = [],
    puff = o === 1,
    add = (id, h, k, L, f, gr, side = '') => P.push({ id, h: side === 'gear' ? h : h * lo, k, L, f, gr, side });
  // --- corps
  add(1, 0.0125, 0.03, [['head', [0, 0.121, 0.002], [0, 0.131, 0.002], 0.126, 0.126]]);
  add(3, 0.02, 0.03, [['neck', [0, 0.01, 0], [0, 0.09, 0], 0.048, 0.046]]);
  if (o === 2)
    // short : un bassin de tissu
    add(10, 0.0165, 0.03, [['pelvis', [-0.056, 0, 0], [0.056, 0, 0], 0.126, 0.126]]);
  else add(4, 0.0175, 0.03, [['pelvis', [-0.056, -0.002, 0], [0.056, -0.002, 0], 0.12, 0.12]]);
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? 1 : -1,
      arm = [['fa' + s, [0, o < 2 ? 0.12 : 0, 0], [0, LEN.fa, 0], 0.052, 0.05]];
    if (o > 1) arm.unshift(['ua' + s, [0, o === 2 ? 0.06 : 0, 0], [0, LEN.ua, 0], o === 2 ? 0.06 : 0.067, 0.055]);
    add(3, 0.0135, 0.035, arm);
    // la main tourne librement sur le poignet : pièce à part, sinon la peau se vrille
    /* Main gantée. Repère : y le long des doigts, -z côté pouce, `q` côté paume. Les doigts sont refermés :
       à droite autour d'une poignée, l'index allongé vers la détente ; à gauche en coupe, sous un garde-main. */
    const q = -k,
      H_ = 'ha' + s,
      doigt = (...p) => p.slice(1).map((b, i) => [H_, p[i].slice(0, 3), b.slice(0, 3), p[i][3], b[3]]),
      Z = [-0.031, -0.0105, 0.01, 0.029];
    add(3, 0.0088, 0.022, [
      [H_, [0, 0.002, 0], [0, 0.02, 0], 0.041, 0.04],
      [H_, [0, 0.02, -0.014], [q * -0.004, 0.062, -0.018], 0.033, 0.0265],
      [H_, [0, 0.02, 0.014], [q * -0.004, 0.06, 0.018], 0.033, 0.0255],
    ]);
    add(3, 0.0064, 0.008, [
      ...Z.flatMap((z, i) =>
        k < 0
          ? i
            ? doigt([q * -0.004, 0.062, z, 0.0165], [q * 0.022, 0.092 - i * 0.003, z, 0.0155], [q * 0.05, 0.084 - i * 0.003, z, 0.0145], [q * 0.058, 0.056, z, 0.0135]) // prettier-ignore
            : doigt([q * -0.004, 0.064, z, 0.0165], [q * 0.0, 0.1, z - 0.007, 0.0145], [q * 0.018, 0.127, z - 0.008, 0.0125])
          : doigt([q * -0.004, 0.062, z, 0.0165], [q * 0.008, 0.1 - Math.abs(i - 1) * 0.004, z * 1.06, 0.0155], [q * 0.036, 0.122 - Math.abs(i - 1) * 0.005, z * 1.08, 0.0145], [q * 0.066, 0.115 - Math.abs(i - 1) * 0.006, z * 1.06, 0.013]), // prettier-ignore
      ),
      ...(k < 0
        ? doigt([q * 0.014, 0.012, -0.03, 0.02], [q * 0.04, 0.045, -0.047, 0.0175], [q * 0.046, 0.082, -0.046, 0.0145])
        : doigt([q * 0.014, 0.012, -0.03, 0.02], [q * 0.042, 0.04, -0.05, 0.0175], [q * 0.062, 0.068, -0.058, 0.0145])),
    ]);
    add(5, 0.016, 0.04, [
      ['th' + s, [0, o === 2 ? 0.1 : 0.02, 0], [0, LEN.th, 0], o === 2 ? 0.08 : 0.087, 0.071],
      ['sh' + s, [0, 0, 0], [0, 0.18, 0], 0.07, 0.066],
    ]);
    // bottes : tige large, bout rond, semelle épaisse
    const foot = (e) => [
      ['ft' + s, [0, -0.02, 0.03], [0, -0.022, -0.06], 0.073 + e, 0.074 + e],
      ['to' + s, [0, 0.003, 0.0], [0, 0.003, -0.03], 0.073 + e, 0.072 + e],
      ['to' + s, [-0.016, -0.005, 0.01], [-0.02, 0.001, -0.078], 0.06 + e, 0.068 + e],
      ['to' + s, [0.016, -0.005, 0.01], [0.02, 0.001, -0.078], 0.06 + e, 0.068 + e],
    ];
    add(
      6,
      0.015,
      0.05,
      [['sh' + s, [0, 0.11, 0], [0, 0.37, 0], 0.093, 0.085], ...foot(0)],
      (p, d) => {
        const c = Math.max(0, 1 - ((p.y - TOP + 0.02) / 0.02) ** 2), // bourrelet du haut
          pli = roll(p.y - TOP, 0.085) * 0.004 * (p.y > SOL + 0.13 && p.y < TOP - 0.05);
        return smax(smax(d - 0.007 * c + pli, p.y - TOP, 0.012), SOL + 0.02 - p.y, 0.004);
      },
      (p) => Math.max(0, 1 - Math.abs(p.y - TOP + 0.045) / 0.012),
    );
    add(9, 0.014, 0.04, foot(0.011), (p, d) => smax(smax(d, p.y - SOL - 0.05, 0.014), SOL - p.y, 0.012));
    // manches
    if (o < 2)
      add(
        2,
        puff ? 0.0135 : 0.016,
        0.04,
        [
          ['ua' + s, [0, 0, 0], [0, LEN.ua, 0], 0.071, 0.065],
          ['fa' + s, [0, 0, 0], [0, 0.19, 0], 0.064, 0.063],
        ],
        (p, d) => {
          const c = p.y - CUFF < 0.032; // poignet côtelé, plus serré
          const v = puff ? d - 0.006 + roll(p.y - CUFF - 0.032, 0.072) * 0.017 : d;
          return smax(c ? d + 0.004 : v, CUFF - p.y, 0.008);
        },
        (p) =>
          puff && p.y - CUFF > 0.03 ? roll(p.y - CUFF - 0.032, 0.072) : Math.max(0, 1 - Math.abs(p.y - CUFF - 0.034) / 0.01),
      );
    if (o === 2) {
      add(2, 0.0155, 0.03, [['ua' + s, [0, 0, 0], [0, 0.16, 0], 0.071, 0.077]], (p, d) => smax(d, SHORT - p.y, 0.014));
      add(10, 0.016, 0.03, [['th' + s, [0, 0.01, 0], [0, 0.24, 0], 0.094, 0.099]], (p, d) =>
        smax(d, REST.thL.elements[13] - 0.2 - p.y, 0.008),
      );
    }
  }
  // --- haut
  add(
    0,
    puff ? 0.0135 : 0.016,
    0.06,
    [
      ['pelvis', [-0.052, 0.03, 0], [0.052, 0.03, 0], 0.129, 0.129],
      ['spine', [-0.048, 0.04, 0], [0.048, 0.04, 0], 0.123, 0.123],
      ['chest', [-0.058, 0.07, 0], [0.058, 0.07, 0], 0.13, 0.13],
      ['chest', [-0.08, 0.2, 0], [0.08, 0.2, 0], 0.132, 0.132],
      ['chest', [0, 0.28, 0], [0, o === 2 ? 0.28 : puff ? 0.33 : 0.31, 0], puff ? 0.088 : 0.08, puff ? 0.085 : 0.074],
      ['clL', [0, 0.06, 0], [0, 0.15, 0], 0.074, 0.07],
      ['clR', [0, 0.06, 0], [0, 0.15, 0], 0.074, 0.07],
    ],
    (p, d) => {
      const y = p.y - HEM;
      let v = d;
      if (puff) v = d - 0.005 + roll(y - 0.03, 0.084) * 0.02 * (y > 0.03);
      else if (o === 0 && y < 0.045)
        v = d + 0.006; // bord côtelé
      else if (o === 2) v = d - 0.006 * Math.max(0, 1 - y / 0.08);
      else if (o === 3) {
        // gilet : deux poches en relief
        const b = len(Math.max(0, Math.abs(Math.abs(p.x) - 0.072) - 0.03), Math.max(0, Math.abs(p.y - 1.12) - 0.03));
        if (p.z < 0) v = d - 0.011 * Math.max(0, 1 - b / 0.012);
      }
      return smax(v, -y, 0.018);
    },
    (p) =>
      puff && p.y - HEM > 0.02
        ? roll(p.y - HEM - 0.03, 0.084)
        : o === 0
          ? Math.max(0, 1 - Math.abs(p.y - HEM - 0.047) / 0.01)
          : 0,
  );
  if (o === 0)
    // capuche rabattue
    add(8, 0.0155, 0.045, [
      ...ring('chest', 0.285, 0.325, 0.084, 0.082, 0.03),
      ['chest', [-0.05, 0.285, 0.088], [0.05, 0.285, 0.088], 0.044, 0.044],
      ['chest', [-0.02, 0.215, 0.104], [0.02, 0.215, 0.104], 0.038, 0.038],
    ]);
  // --- tête : formes calculées, collées au crâne
  const R = 0.126,
    cap = (off, cut) => (x, y, z) => smax(len(x, y, z) - R - off, -cut(x, y, z), 0.014);
  const G = [
    null,
    // casque audio
    (x, y, z) => {
      const band = len(Math.max(0, Math.abs(len(x, y) - R - 0.013) - 0.002), Math.max(0, Math.abs(z - 0.012) - 0.012)) - 0.009,
        q0 = len(y + 0.004, z - 0.012) - 0.031,
        q1 = Math.abs(Math.abs(x) - R - 0.002) - 0.008,
        cup = len(Math.max(q0, 0), Math.max(q1, 0)) + Math.min(Math.max(q0, q1), 0) - 0.011;
      return smin(smax(band, -y, 0.004), cup, 0.012);
    },
    // bonnet
    (x, y, z) => {
      const e = y - 0.018 + z * 0.27,
        rib = 0.0016 * Math.cos(Math.atan2(x, z) * 26),
        d = smin(len(x, y, z) - R - 0.009, len(x, y - 0.112, z - 0.02) - 0.034, 0.05) + rib * (e > 0.04 ? 0.6 : 1),
        cuff = smax(d - 0.009, Math.abs(e - 0.02) - 0.017, 0.012);
      return Math.min(smax(d, -e, 0.006), cuff);
    },
    // casquette, visière vers l'arrière
    (x, y, z) => {
      const d = cap(0.011, (_, b, c) => b - 0.026 + c * 0.16)(x, y, z),
        w = y - 0.018 + (z - 0.1) * 0.32 + x * x * 3.2,
        q0 = (len(x / 0.092, (z - 0.085) / 0.1) - 1) * 0.09,
        q1 = Math.abs(w) - 0.005,
        brim = len(Math.max(q0, 0), Math.max(q1, 0)) + Math.min(Math.max(q0, q1), 0) - 0.007;
      return smin(smin(d, brim, 0.016), len(x, y - R - 0.01, z) - 0.012, 0.006);
    },
    // bandeau noué derrière
    (x, y, z) => {
      const e = y - 0.052 + z * 0.22,
        seg = (ax, ay, az, bx, by, bz, r) => {
          const dx = bx - ax,
            dy = by - ay,
            dz = bz - az,
            t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
          return len(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - r;
        };
      return Math.min(
        smax(len(x, y, z) - R - 0.01, Math.abs(e) - 0.023, 0.014),
        smin(len(x, y - 0.026, z - R - 0.004) - 0.02, Math.min(seg(0.01, 0.02, R, 0.034, -0.05, R + 0.016, 0.013), seg(-0.01, 0.02, R, -0.022, -0.062, R + 0.012, 0.013)), 0.02), // prettier-ignore
      );
    },
    // crête de mousse
    (x, y, z) => {
      const a = Math.atan2(y, -z), // 0 devant, π/2 au sommet, π derrière
        u = Math.max(0, Math.min(1, (a - 0.62) / 2.1)),
        hh = y > -0.06 ? 0.03 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.05)) ** 0.5 + 0.006 * Math.cos(a * 11) : 0,
        q0 = Math.abs(len(y, z) - R) - Math.max(0, hh),
        q1 = Math.abs(x) - 0.009;
      return smax(len(Math.max(q0, 0), Math.max(q1, 0)) + Math.min(Math.max(q0, q1), 0) - 0.009, (0.55 - a) * R, 0.01);
    },
  ][g];
  if (G)
    add(
      7,
      0.0088,
      0.03,
      [['head', [0, 0.126, 0.01], [0, 0.127, 0.01], R, R]],
      (p) => G(p.x, p.y - HY, p.z - 0.002),
      null,
      'gear',
    );
  return P;
}
/* Surface continue d'une pièce, par la méthode des « surface nets » :
   un sommet par petite case traversée par la surface, posé au plus près d'elle. */
const _jp = V(),
  _js = V(),
  _jq = new THREE.Quaternion(),
  _jr = new THREE.Quaternion();
const JOINT = [
  ['th', 'sh', 'kn'],
  ['ua', 'fa', 'el'],
];
function skin({ id, h, k: soft, L: src, f: shape, gr, side }) {
  const L = src.map(([n, a, b, r1, r2]) => {
    const A = V(...a).applyMatrix4(REST[n]),
      B = V(...b).applyMatrix4(REST[n]),
      d = B.clone().sub(A);
    return { n, a: A, d, l2: Math.max(d.lengthSq(), 1e-9), r1, r2, B };
  });
  const f = (p) => {
    let v = 9;
    if (side !== 'gear') for (const c of L) v = smin(v, cone(p, c), soft);
    return shape ? shape(p, v) : v;
  };
  const lo = V(9, 9, 9),
    hi = V(-9, -9, -9);
  for (const c of L)
    for (const q of [c.a, c.B]) {
      const r = Math.max(c.r1, c.r2) + h * 2.5 + (side === 'gear' ? 0.075 : 0.012);
      lo.min(q.clone().subScalar(r));
      hi.max(q.clone().addScalar(r));
    }
  const N = ['x', 'y', 'z'].map((k) => Math.ceil((hi[k] - lo[k]) / h) + 1),
    at = (i, j, k) => i + N[0] * (j + N[1] * k),
    val = new Float32Array(N[0] * N[1] * N[2]),
    p = V();
  for (let k = 0; k < N[2]; k++)
    for (let j = 0; j < N[1]; j++)
      for (let i = 0; i < N[0]; i++) val[at(i, j, k)] = f(p.set(lo.x + i * h, lo.y + j * h, lo.z + k * h));
  const vid = new Int32Array(val.length).fill(-1),
    P = [],
    ix = [];
  for (let k = 0; k < N[2] - 1; k++)
    for (let j = 0; j < N[1] - 1; j++)
      for (let i = 0; i < N[0] - 1; i++) {
        let n = 0,
          x = 0,
          y = 0,
          z = 0;
        const c = [];
        for (let q = 0; q < 8; q++) c.push(val[at(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1))]);
        for (const [a, b] of [
          [0, 1],
          [2, 3],
          [4, 5],
          [6, 7],
          [0, 2],
          [1, 3],
          [4, 6],
          [5, 7],
          [0, 4],
          [1, 5],
          [2, 6],
          [3, 7],
        ]) {
          // prettier-ignore
          if (c[a] < 0 === c[b] < 0) continue;
          const t = c[a] / (c[a] - c[b]);
          x += (a & 1) + t * ((b & 1) - (a & 1));
          y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
          z += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1));
          n++;
        }
        if (!n) continue;
        vid[at(i, j, k)] = P.length;
        P.push(V(lo.x + (i + x / n) * h, lo.y + (j + y / n) * h, lo.z + (k + z / n) * h));
      }
  for (let k = 1; k < N[2] - 1; k++)
    for (let j = 1; j < N[1] - 1; j++)
      for (let i = 1; i < N[0] - 1; i++) {
        const a = val[at(i, j, k)] < 0;
        for (const [di, dj, dk] of [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ]) {
          // prettier-ignore
          if (a === val[at(i + di, j + dj, k + dk)] < 0) continue;
          const u = di ? [0, 1, 0] : dj ? [0, 0, 1] : [1, 0, 0],
            w = di ? [0, 0, 1] : dj ? [1, 0, 0] : [0, 1, 0],
            q = (m, n) => vid[at(i - m * u[0] - n * w[0], j - m * u[1] - n * w[1], k - m * u[2] - n * w[2])],
            [A, B, C, D] = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)];
          a ? ix.push(A, B, C, A, C, D) : ix.push(A, C, B, A, D, C);
        }
      }
  const n = P.length,
    pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    si = new Uint16Array(n * 4),
    sw = new Float32Array(n * 4),
    ed = new Float32Array(n),
    pid = new Float32Array(n).fill(id),
    e = 0.0015,
    g = V();
  P.forEach((v, i) => {
    for (let q = 0; q < 4; q++) {
      const d = f(v);
      g.set(f(p.copy(v).setX(v.x + e)) - f(p.copy(v).setX(v.x - e)), f(p.copy(v).setY(v.y + e)) - f(p.copy(v).setY(v.y - e)), f(p.copy(v).setZ(v.z + e)) - f(p.copy(v).setZ(v.z - e))); // prettier-ignore
      const gl = Math.max(0.35, g.length() / (2 * e)); // pente réelle : les bords fins tombent juste
      if (g.lengthSq() > 1e-12) g.normalize();
      v.addScaledVector(g, -Math.max(-h / 2, Math.min(h / 2, d / gl)));
    }
    v.toArray(pos, i * 3);
    g.toArray(nor, i * 3);
    const W = {};
    for (const c of L) W[c.n] = Math.min(W[c.n] ?? 9, cone(v, c));
    ed[i] = gr ? gr(v) : 0;
    for (const [up_, lw, mid] of JOINT)
      for (const s of ['L', 'R'])
        if (W[up_ + s] != null && W[lw + s] != null) {
          // pli : au-dessus l'os du haut, en dessous celui du bas, au milieu l'articulation
          const t = Math.max(-1, Math.min(1, (v.y - REST[lw + s].elements[13]) / 0.075)),
            a = 1 - t * t * (3 - 2 * Math.abs(t)),
            m0 = Math.min(W[up_ + s], W[lw + s]);
          delete W[up_ + s];
          delete W[lw + s];
          const put = (n, w_) => w_ > 0.002 && (W[n] = m0 - 0.016 * Math.log(w_));
          put(mid + s, a);
          put((t > 0 ? up_ : lw) + s, 1 - a);
        }
    const m = Math.min(...Object.values(W)),
      w = Object.entries(W)
        .map(([k, d]) => [BONES.indexOf(k), Math.exp(-(d - m) / 0.016)])
        .sort((x, y) => y[1] - x[1])
        .slice(0, 4),
      S = w.reduce((x, y) => x + y[1], 0);
    w.forEach(([b_, k], q) => {
      si[i * 4 + q] = b_;
      sw[i * 4 + q] = k / S;
    });
  });
  // au creux d'un pli, une normale peut pointer vers l'intérieur : elle suit alors les faces voisines, sinon le pixel étincelle
  const fn = new Float32Array(n * 3),
    A_ = V(),
    B_ = V(),
    C_ = V();
  for (let i = 0; i < ix.length; i += 3) {
    A_.fromArray(pos, ix[i] * 3);
    B_.fromArray(pos, ix[i + 1] * 3).sub(A_);
    C_.fromArray(pos, ix[i + 2] * 3).sub(A_);
    B_.cross(C_);
    for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) fn[ix[i + q] * 3 + c] += B_.getComponent(c);
  }
  for (let i = 0; i < n; i++) {
    A_.fromArray(fn, i * 3).normalize();
    B_.fromArray(nor, i * 3);
    if (A_.dot(B_) < 0.75)
      A_.add(B_.multiplyScalar(0.35))
        .normalize()
        .toArray(nor, i * 3);
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  G.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  G.setAttribute('ed', new THREE.BufferAttribute(ed, 1));
  G.setAttribute('pid', new THREE.BufferAttribute(pid, 1));
  G.setIndex(ix);
  return G;
}
const geos = {},
  made = (k, f) => (geos[k] ||= f());
const torso = (o, lo) => made('o' + o + ',' + lo, () => mergeGeometries(parts(o, 0, lo).map(skin))),
  gear = (g) => made('g' + g, () => skin(parts(0, g).at(-1)));
const shared = (o, g, lo = 1) => (g ? made([o, g, lo].join(), () => mergeGeometries([torso(o, lo), gear(g)])) : torso(o, lo));
/* De loin, le corps passe sur un maillage trois fois plus léger ; l'écart entre les deux seuils évite les allers-retours. */
const bodies = new WeakMap();
export function lod(m, d) {
  const b = bodies.get(m.A);
  if (!b) return;
  const lo = d > (b.lo ? 13 : 16);
  if (lo === !!b.lo) return;
  b.lo = lo;
  b.me.geometry = shared(b.o, b.g, lo ? 1.75 : 1);
}
/* Fabrique toutes les tenues à temps perdu, une à la fois : aucune saccade quand un joueur arrive en pleine partie. */
export function warm() {
  const L = [];
  for (let g = 1; g < 6; g++) L.push(() => gear(g));
  for (const lo of [1, 1.75]) for (let o = 0; o < 4; o++) L.push(() => torso(o, lo));
  const idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 60));
  const next = () => {
    const q = L.shift();
    if (!q) return;
    q();
    idle(next, { timeout: 400 });
  };
  idle(next, { timeout: 400 });
}

/* Matière : corps en vinyle brillant, vêtements mats. Coutures, lacets, visière et yeux sont calculés au pixel, donc nets de près. */
function paint({ shell, sub, boot = '#ffffff', accent, pat = 0, metal = 0.04, o = 0, g = 0 }) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: metal > 0.5 ? 0.2 : 0.26, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.17, emissive: '#000' }), // prettier-ignore
    c = (v) => ({ value: new THREE.Color(v) }),
    U = { uF: { value: 0 }, uA: c(shell), uB: c(sub), uC: c(boot), uK: c(accent), uP: { value: pat }, uO: { value: o }, uG: { value: g } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uOpt: OPT.c, uOptR: OPT.r });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float ed;attribute float pid;varying float vE;varying float vI;varying vec3 vB;varying vec3 vN0;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=ed;vI=pid;vB=position;vN0=normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uOpt;uniform vec2 uOptR;uniform vec3 uA,uB,uC,uK;uniform float uP,uO,uG,uF;varying float vE;varying float vI;varying vec3 vB;varying vec3 vN0;
        float glow=0.,glass=0.,cloth=0.;
        float line(float d,float w){float a=fwidth(d)+1e-5;return 1.-smoothstep(w-a,w+a,abs(d));}
        float inside(float d){float a=fwidth(d)+1e-5;return 1.-smoothstep(-a,a,d);}
        float rbox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
        float ribs(float a){return (.5+.5*cos(a))*(1.-smoothstep(1.2,3.,fwidth(a)));}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          int id=int(vI+.5),o=int(uO+.5);
          // à la première personne, le buste, le cou et la tête s'effacent : on voit ses bras, ses jambes, jamais l'intérieur du torse
          if(uF>.5&&(id==1||id==7||id==8||(id==0&&vB.y>1.03)||(id==3&&vB.y>1.44&&abs(vB.x)<.1)))discard;
          if(uF>.5){${FENETRE}}
          if(uF>1.5&&(id==0||id==4||id==5||id==6||id==9||id==10))discard; // en roulade, les jambes passeraient devant l'œil
          float front=smoothstep(.15,.35,-vN0.z),x=vB.x,y=vB.y;
          vec3 A=uA,C=uB,D=mix(uA,vec3(0.),.28);
          if(id==0||id==2||id==8||id==10||(id==7&&uG<2.5)){ // motifs du tissu
            if(uP>.5&&uP<1.5){float q=fract(y/.056);A=mix(A,uK,smoothstep(.0,.06,q)*(1.-smoothstep(.44,.5,q)));}
            if(uP>1.5&&uP<2.5&&id==0){A=mix(A,uK,inside(abs(x*.75+y-1.33)-.036));}
            if(uP>2.5&&uP<3.5){vec2 q=fract(vec2(atan(x-sign(x)*step(1.5,vI)*step(vI,2.5)*.2,vB.z)*.95,y/.06))-.5;A=mix(A,uK,inside(length(q)-.2));}
            if(uP>3.5){A=mix(uA,uK,smoothstep(1.05,1.5,y));}
            cloth=1.;C=A;
          }
          if(id==0){
            float h=y-${HEM.toFixed(4)},zip=front*line(x,.0045);
            if(o==0){
              float r=step(h,.045);C*=1.-.2*r*ribs(atan(x,vB.z)*70.);
              float p=rbox(vec2(x,y-1.08),vec2(.1+(1.08-y)*.35,.058),.018);C=mix(C,D,front*line(p,.0022));C=mix(C,D,.35*front*inside(p)*smoothstep(.07,.088,abs(x)));
              C=mix(C,uK,front*line(abs(x)-.03,.0045)*step(1.335,y)*step(y,1.49)); // cordons
              C=mix(C,uK,front*inside(length(vec2(abs(x)-.03,y-1.333))-.0075));
            }
            if(o==1){C=mix(C,uK,zip);C=mix(C,D,front*line(abs(x)-.0075,.0012));}
            if(o==2){ // maillot de sport : chevron et lisérés
              C=mix(C,uK,front*inside(abs(y-1.27-abs(x)*.55)-.02));C=mix(C,vec3(1.),front*inside(abs(y-1.222-abs(x)*.55)-.007));
              C=mix(C,uK,inside(h-.018));C=mix(C,uK,smoothstep(.96,.975,y/1.5)*inside(1.478-y));}
            if(o==3){C=mix(C,uK,zip);
              float p=rbox(vec2(abs(x)-.072,y-1.12),vec2(.042,.042),.012);C=mix(C,D,front*line(p,.0022));C=mix(C,D,front*line(y-1.138,.0018)*inside(p));
              C=mix(C,uK,inside(h-.014));C=mix(C,uK,step(vB.z,9.)*inside(abs(y-1.315)-.011)*(1.-front*step(abs(x),.012)));}
          }
          if(id==2){
            float h=y-(o==2?${SHORT.toFixed(4)}:${CUFF.toFixed(4)});
            if(o==2)C=mix(C,uK,inside(h-.014));
            else C*=1.-.2*step(h,.032)*ribs(atan(abs(x)-.2,vB.z)*34.);
            if(o==0&&uF<.5)C=mix(C,uK,inside(abs(y-1.335)-.012)*step(.205,abs(x)));
          }
          if(id==10){C=mix(uA,uK,.0);C=mix(C,uK,inside(abs(vB.z)-.013)*step(.12,abs(x)));}
          if(id==8)C*=.94;
          if(id==3&&y<1.){C=mix(C,uK,inside(abs(y-.938)-.009));C=mix(C,vec3(1.),inside(abs(y-.938)-.0025));} // bracelet
          if(id==6){ // bottes
            cloth=.55;C=uC;
            float lx=abs(x)-.095,t=y-(${SOL.toFixed(4)}),up=smoothstep(.25,.5,-vN0.z+vN0.y*.6);
            float q=abs(fract((t-vB.z*.35)/.04)-.5)*.04;
            float lace=up*inside(abs(lx)-.03)*step(.1,t-vB.z*.35)*step(t,.3)*step(-.115,vB.z);
            C=mix(C,mix(uC,vec3(0.),.2),lace*.5);C=mix(C,uK,lace*inside(abs(q-.02)-.0065));
            C=mix(C,uK,inside(abs(vB.z-.01-(t-.2)*.22)-.012)*step(.35,abs(vN0.x))*step(.09,t)*step(t,.27)); // bande
            C=mix(C,mix(uC,vec3(0.),.22),line(vB.z+.1-t*.4,.0025)*step(t,.14));
          }
          if(id==9){cloth=.5;float t=y-(${SOL.toFixed(4)});C=mix(uK,vec3(1.),.0);C=mix(C,vec3(1.),line(t-.03,.004));}
          if(id==7){
            cloth=uG<1.5?0.:1.;C=A;
            vec3 h=vB-vec3(0.,${HY.toFixed(4)},.002);
            if(uG<1.5){C=mix(vec3(1.),uK,step(length(h.yz-vec2(-.004,.01)),.03)*step(.13,abs(h.x)));C=mix(C,uA,step(.07,h.y));}
            else if(uG<2.5){float e=h.y-.018+h.z*.27;C=mix(C,uK,step(e,.0385)*inside(abs(e-.02)-.019));C*=1.-.16*ribs(atan(h.x,h.z)*26.);}
            else if(uG<3.5){float e=h.y-.026+h.z*.16;float b=step(.128,length(h))*step(0.,h.z)*step(h.y,.05);C=mix(uA,uK,max(b,inside(length(h.xz)-.013)));C=mix(C,D,(1.-b)*line(min(abs(h.x),abs(h.z-h.x*1.2)),.0012)*step(.01,e));}
            else if(uG<4.5){C=mix(uK,vec3(1.),line(h.y-.052+h.z*.22,.0035)*step(length(h),.133));}
            else C=uK;
          }
          C*=1.-.42*vE*cloth; // creux des coutures
          if(cloth>.8)C*=1.+.05*(sin(y*900.)*sin(atan(x,vB.z)*160.))*(1.-smoothstep(.3,1.,fwidth(y*900.)/3.14));
          if(id==1){
            vec3 h=vB-vec3(0.,${HY.toFixed(4)},.002);
            float a=atan(h.x,-h.z)*.121,f=step(h.z,.06);
            float d=rbox(vec2(a,h.y+.004),vec2(.1,.037),.034);
            glass=f*inside(d);
            float k=f*line(d-.004,.004);
            C=mix(C,vec3(.012,.05,.16)+vec3(.02,.12,.3)*smoothstep(-.03,.04,h.y),glass);
            vec2 e=vec2(abs(a)-.034,h.y+.004);
            glow=glass*inside(length(e*vec2(1.,.52))-.0115);
            C=mix(C,vec3(1.),k*(1.-glass));
            C=mix(C,uK,glow);
          }
          diffuseColor.rgb=C;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.78,cloth),.12,glass);',
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-cloth;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-cloth*.94;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {float f=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
         totalEmissiveRadiance+=(diffuseColor.rgb*.75+.1)*pow(max(f,0.),2.6)*mix(.5,.22,cloth)*(1.-glass*.6)+diffuseColor.rgb*.07*(1.-cloth)+uK*glow*.75;}`,
      );
  };
  m.customProgramCacheKey = () => 'corps3';
  m.userData.U = U;
  return m;
}
export function makeBody(root, bones, look) {
  const A = paint(look),
    me = new THREE.SkinnedMesh(shared(look.o | 0, look.g | 0), A),
    list = BONES.map((n) => bones[n]);
  me.castShadow = me.receiveShadow = true;
  me.frustumCulled = false;
  bodies.set(A, { me, o: look.o | 0, g: look.g | 0, lo: false });
  me.userData.skin = true;
  root.add(me);
  root.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(list, BONES.map((n) => REST[n].clone().invert())), // prettier-ignore
    upd = sk.update,
    mids = JOINT.flatMap(([u, l, j]) => ['L', 'R'].map((s) => [bones[u + s], bones[l + s], bones[j + s]]));
  sk.update = function () {
    // rotules et coudes : posés à mi-chemin des deux os, quel que soit ce qui les a bougés
    for (const [u, l, j] of mids) {
      u.matrixWorld.decompose(_jp, _jq, _js);
      l.matrixWorld.decompose(_jp, _jr, _js);
      j.matrixWorld.compose(_jp, _jq.slerp(_jr, 0.5), _js);
    }
    upd.call(this);
  };
  me.bind(sk, new THREE.Matrix4());
  return A;
}

/* Zones touchées affichées par-dessus le corps, pour vérifier en solo. Couleur : tête, buste, membres. */
const HC = { head: '#ffd21f', body: '#37e08a', belly: '#37e08a', arm: '#58c7ff', leg: '#58c7ff' };
const hm = {};
export function showHit(m, on) {
  if (!!m.hit === on) return;
  if (!on) {
    m.hit.forEach((q) => {
      q.removeFromParent();
      q.geometry.dispose();
    });
    m.hit = null;
    return;
  }
  m.hit = HB.map(([n, ax, ay, az, bx, by, bz, r, z]) => {
    const a = V(ax, ay, az),
      b = V(bx, by, bz),
      d = b.clone().sub(a),
      q = new THREE.Mesh(
        new THREE.CapsuleGeometry(r, d.length(), 5, 12),
        (hm[z] ||= new THREE.MeshBasicMaterial({
          color: HC[z],
          wireframe: true,
          transparent: true,
          opacity: 0.5,
          depthTest: false,
        })),
      );
    q.position.copy(a).lerp(b, 0.5);
    q.quaternion.setFromUnitVectors(up, d.normalize());
    q.renderOrder = 5;
    m.b[n].add(q);
    return q;
  });
}
