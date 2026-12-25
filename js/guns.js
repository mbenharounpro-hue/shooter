/* Armes : modèles taillés dans des silhouettes, et finitions peintes par le programme.
   Tout est dessiné ici, rien n'est repris d'un autre jeu. Une finition ne change que l'apparence. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- finitions ----------
// r : 0 d'origine, 1 commune, 2 rare, 3 épique, 4 légendaire. sub : seconde couleur, acc : détails
export const RARITY = [
  { n: 'Origine', c: '#7fa6c4' },
  { n: 'Commune', c: '#5fb4e8', odds: 62, back: 15 },
  { n: 'Rare', c: '#4f7bff', odds: 26, back: 30 },
  { n: 'Épique', c: '#b04dff', odds: 9, back: 60 },
  { n: 'Légendaire', c: '#ffc21f', odds: 3, back: 200 },
];
const W = 1024,
  H = 512; // une image couvre 50 cm sur 25
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const fill = (x, c) => {
  x.fillStyle = c;
  x.fillRect(0, 0, W, H);
};
const grad = (x, a, b, c, d, stops) => {
  const g = x.createLinearGradient(a, b, c, d);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
const plain = (c, l) => (x) => {
  fill(x, c);
  // deux filets fins : la pièce ne paraît pas vide
  x.fillStyle = l;
  for (const y of [150, 162]) x.fillRect(0, y, W, 4);
};
// lignes de niveau d'un relief doux, sans couture sur les bords
const topo = (x, lines, width, n, seed) => {
  const r = rng(seed),
    k = [...Array(7)].map(() => [1 + Math.floor(r() * 3), 1 + Math.floor(r() * 3), r() * 6.28, 0.5 + r()]),
    f = (u, v) => k.reduce((s, [a, b, p, w]) => s + w * Math.sin(6.2832 * (a * u + b * v) + p), 0);
  const im = x.getImageData(0, 0, W, H),
    c = new THREE.Color(lines),
    L = [c.r, c.g, c.b].map((v) => Math.round(255 * Math.pow(v, 1 / 2.2)));
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const v = f(i / W, j / H) * n,
        gx = (f((i + 1) / W, j / H) - f(i / W, j / H)) * n,
        gy = (f(i / W, (j + 1) / H) - f(i / W, j / H)) * n,
        d = Math.abs(v - Math.round(v)) / (Math.hypot(gx, gy) + 1e-5),
        a = Math.max(0, Math.min(1, width - d)),
        o = (j * W + i) * 4;
      for (let q = 0; q < 3; q++) im.data[o + q] += (L[q] - im.data[o + q]) * a;
    }
  x.putImageData(im, 0, 0);
};
// rinceau gravé : une tige qui s'enroule, des rejets de chaque côté
const scroll = (x, px, py, a, size, turn, depth) => {
  x.beginPath();
  x.moveTo(px, py);
  const n = 46,
    out = [];
  let w = 0.02 * turn;
  for (let i = 0; i < n; i++) {
    a += w;
    w *= 1.055;
    const s = size * (1 - i / n) * 0.12 + 0.6;
    px += Math.cos(a) * s;
    py += Math.sin(a) * s;
    x.lineTo(px, py);
    if (i === 8 || i === 17) out.push([px, py, a]);
  }
  x.lineWidth = 1.5 + depth * 1.9;
  x.stroke();
  x.beginPath();
  x.arc(px, py, 2 + depth * 1.6, 0, 7);
  x.fill();
  if (depth > 0) out.forEach(([u, v, b], i) => scroll(x, u, v, b - turn * 0.9, size * (0.66 - i * 0.12), -turn, depth - 1));
};
export const FINISH = [
  { n: 'Usine', r: 0 },
  { n: 'Menthe', r: 1, sub: '#0e5f7a', acc: '#e9fff8', draw: plain('#7fe6cf', '#e9fff8') },
  { n: 'Lilas', r: 1, sub: '#4a3a8c', acc: '#ffffff', draw: plain('#b9a2ff', '#f2ecff') },
  { n: 'Ardoise', r: 1, sub: '#20262e', acc: '#8fd6f7', draw: plain('#566779', '#8fd6f7') },
  { n: 'Citron', r: 1, sub: '#2f4a1c', acc: '#ffffff', draw: plain('#dff04a', '#ffffff') },
  { n: 'Pêche', r: 1, sub: '#8a4d5f', acc: '#ffffff', draw: plain('#ffc9b0', '#ffffff') },
  {
    n: 'Vitesse',
    r: 2,
    sub: '#123a7a',
    acc: '#ffffff',
    metal: 0.45,
    draw(x) {
      fill(x, grad(x, 0, 0, W, 0, ['#1d6fe0', '#38b6ff', '#1d6fe0']));
      x.transform(1, 0, -0.75, 1, 0, 0);
      for (const [a, w, c] of [
        [120, 90, '#0b2f74'],
        [226, 26, '#ffffff'],
        [268, 12, '#ffffff'],
        [520, 150, '#0b2f74'],
        [690, 40, '#bdf4ff'],
        [744, 18, '#ffffff'],
        [900, 60, '#0b2f74'],
        [976, 14, '#ffffff'],
      ])
        for (const o of [0, W]) {
          x.fillStyle = c;
          x.fillRect(a + o, 0, w, H);
        }
    },
  },
  {
    n: 'Vagues',
    r: 2,
    sub: '#0c3f78',
    acc: '#dff8ff',
    draw(x) {
      fill(x, '#dff8ff');
      const C = ['#9fe6f2', '#45c4dd', '#1b8fd0', '#12599f', '#0b3266'];
      for (let i = 0; i < 10; i++) {
        x.beginPath();
        x.moveTo(0, H);
        for (let u = 0; u <= W; u += 6)
          x.lineTo(
            u,
            20 +
              i * 52 +
              Math.sin((u / W) * 6.2832 * (2 + (i % 2)) + i * 1.9) * (20 - (i % 3) * 4) +
              Math.sin((u / W) * 6.2832 * 5 + i) * 5,
          );
        x.lineTo(W, H);
        x.fillStyle = C[i % 5];
        x.fill();
        x.strokeStyle = '#ffffff';
        x.lineWidth = 5;
        x.stroke();
      }
    },
  },
  {
    n: 'Losanges',
    r: 2,
    sub: '#16324f',
    acc: '#ffd84a',
    draw(x) {
      fill(x, '#f6fbff');
      for (let j = -1; j < 9; j++)
        for (let i = -1; i < 17; i++) {
          const cx = i * 64 + (j % 2 ? 32 : 0),
            cy = j * 64;
          x.beginPath();
          x.moveTo(cx, cy - 62);
          x.lineTo(cx + 30, cy);
          x.lineTo(cx, cy + 62);
          x.lineTo(cx - 30, cy);
          x.fillStyle = j % 2 ? '#1fb6a8' : (i + 16) % 4 === 1 ? '#ffd84a' : '#16567c';
          x.fill();
        }
    },
  },
  {
    n: 'Pastilles',
    r: 2,
    sub: '#5b2a86',
    acc: '#ffffff',
    draw(x) {
      fill(x, '#ff7ac6');
      for (let j = 0; j < 17; j++)
        for (let i = 0; i < 34; i++) {
          const u = i * 32 + (j % 2) * 16,
            v = j * 32;
          x.fillStyle = (i + j * 3) % 7 ? '#ffffff' : '#ffe25a';
          x.beginPath();
          x.arc(u, v, 3 + 9.5 * (0.5 + 0.5 * Math.sin((u / W) * 6.2832 * 2 + v * 0.011)), 0, 7);
          x.fill();
        }
    },
  },
  {
    n: 'Carbone',
    r: 2,
    sub: '#0f1318',
    acc: '#37e0ff',
    metal: 0.35,
    rough: 0.34,
    draw(x) {
      fill(x, '#14181d');
      for (let j = 0; j < 32; j++)
        for (let i = 0; i < 64; i++) {
          const o = (i + j) % 4 < 2;
          x.fillStyle = grad(x, i * 16, j * 16, i * 16 + (o ? 16 : 0), j * 16 + (o ? 0 : 16), [
            '#20262d',
            o ? '#4a545f' : '#323a44',
            '#20262d',
          ]);
          x.fillRect(i * 16, j * 16, 16, 16);
        }
      x.fillStyle = '#37e0ff';
      x.fillRect(0, 168, W, 8);
    },
  },
  {
    n: 'Circuit',
    r: 3,
    sub: '#06231f',
    acc: '#5dffc0',
    metal: 0.3,
    glow: 1.5,
    draw(x, g) {
      if (!g) {
        fill(x, '#0a3b34');
        x.fillStyle = '#0d4a41';
        for (let i = 0; i < 40; i++) x.fillRect((i * 173) % W, (i * 97) % H, 60 + ((i * 31) % 90), 26);
      }
      const r = rng(77);
      x.strokeStyle = x.fillStyle = '#5dffc0';
      x.lineWidth = 4;
      for (let k = 0; k < 60; k++) {
        let a = Math.floor(r() * 64) * 16,
          b = Math.floor(r() * 32) * 16,
          d = Math.floor(r() * 8);
        x.beginPath();
        x.moveTo(a, b);
        for (let i = 0; i < 4; i++) {
          d += r() < 0.5 ? 1 : -1;
          const l = 16 * (1 + Math.floor(r() * 5));
          a += Math.round(Math.cos((d * Math.PI) / 4)) * l;
          b += Math.round(Math.sin((d * Math.PI) / 4)) * l;
          x.lineTo(a, b);
        }
        x.stroke();
        x.beginPath();
        x.arc(a, b, 8, 0, 7);
        x.fill();
        if (!g) {
          x.fillStyle = '#0a3b34';
          x.beginPath();
          x.arc(a, b, 3.5, 0, 7);
          x.fill();
          x.fillStyle = '#5dffc0';
        }
      }
    },
  },
  {
    n: 'Écailles',
    r: 3,
    sub: '#23104f',
    acc: '#ffe9a8',
    metal: 0.5,
    rough: 0.2,
    draw(x) {
      fill(x, '#23104f');
      for (let j = 17; j >= -1; j--)
        for (let i = -1; i < 23; i++) {
          const cx = i * 46.55 + (j % 2 ? 23.27 : 0),
            cy = j * 32,
            t = 0.5 + 0.5 * Math.sin((cx / W) * 6.2832 + j * 0.4),
            g = x.createRadialGradient(cx, cy + 4, 4, cx, cy, 31);
          g.addColorStop(0, `hsl(${168 + t * 110},78%,62%)`);
          g.addColorStop(0.78, `hsl(${178 + t * 110},72%,36%)`);
          g.addColorStop(0.86, '#ffe9a8');
          g.addColorStop(1, '#ffe9a800');
          x.fillStyle = g;
          x.beginPath();
          x.arc(cx, cy, 31, 0, 7);
          x.fill();
        }
    },
  },
  {
    n: 'Relief',
    r: 3,
    sub: '#f4fbff',
    acc: '#1f9d8f',
    draw(x) {
      fill(x, grad(x, 0, 0, W, 0, ['#eafff6', '#bff3e4', '#eafff6']));
      topo(x, '#0f8f86', 2.4, 1.7, 5);
    },
  },
  {
    n: 'Cubes',
    r: 3,
    sub: '#27124d',
    acc: '#ffffff',
    draw(x) {
      const s = 36.95;
      for (let j = -1; j < 10; j++)
        for (let i = -1; i < 17; i++) {
          const cx = i * 64 + (j % 2 ? 32 : 0),
            cy = j * 55.5,
            p = (...q) => {
              x.beginPath();
              q.forEach(([a, b], k) => (k ? x.lineTo(cx + a, cy + b) : x.moveTo(cx + a, cy + b)));
              x.closePath();
              x.fill();
            },
            v = ((i + 16) * 5 + j * 3) % 4;
          x.fillStyle = ['#ffe25a', '#8df0ff', '#ff9ad5', '#ffffff'][v];
          p([0, -s], [32.2, -s / 2], [0, 0], [-32.2, -s / 2]);
          x.fillStyle = ['#d39b12', '#1f9fd6', '#c03a94', '#a9b6d6'][v];
          p([-32.2, -s / 2], [0, 0], [0, s], [-32.2, s / 2]);
          x.fillStyle = ['#8a5a08', '#12508f', '#6f1c6b', '#5a638f'][v];
          p([32.2, -s / 2], [0, 0], [0, s], [32.2, s / 2]);
        }
    },
  },
  {
    n: 'Prisme',
    r: 4,
    sub: '#ffffff',
    acc: '#ffffff',
    metal: 0.65,
    rough: 0.08,
    irid: 1,
    draw(x) {
      const g = x.createLinearGradient(0, 0, W, 0);
      for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${150 + (i % 12) * 30},88%,72%)`);
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      const r = rng(19);
      for (let i = 0; i < 90; i++) {
        const a = r() * W,
          b = r() * H,
          s = 60 + r() * 130;
        x.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.2})`;
        x.beginPath();
        for (let k = 0; k < 3; k++) x.lineTo(a + Math.cos(r() * 6.28) * s, b + Math.sin(r() * 6.28) * s);
        x.fill();
      }
    },
  },
  {
    n: 'Dorure',
    r: 4,
    sub: '#0d1b3a',
    acc: '#ffd36b',
    metal: 0.55,
    rough: 0.2,
    draw(x) {
      fill(x, '#10244f');
      x.strokeStyle = x.fillStyle = '#ffd36b';
      x.lineCap = 'round';
      const r = rng(41);
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 6; i++) {
          const a = i * 171 + (j % 2) * 85,
            b = 85 + j * 171,
            t = (i + j) % 2 ? 1 : -1;
          for (const o of [0, -W, W]) scroll(x, a + o, b, r() * 0 + (t > 0 ? -0.6 : 2.6), 150, t, 2);
        }
      for (const y of [4, 170, 341, 508]) x.fillRect(0, y - 1.5, W, 3);
    },
  },
  {
    n: 'Abysse',
    r: 4,
    sub: '#020b22',
    acc: '#59f0ff',
    metal: 0.25,
    rough: 0.12,
    glow: 1.9,
    draw(x, g) {
      if (!g) fill(x, grad(x, 0, 0, 0, H, ['#0b4c8f', '#082a66', '#040f33', '#082a66', '#0b4c8f']));
      const r = rng(9);
      // méduses lumineuses et plancton
      for (let i = 0; i < 9; i++) {
        const a = (i + 0.5) * 113 + r() * 30,
          b = 70 + r() * 330,
          s = 20 + r() * 26,
          c = i % 3 ? '89,240,255' : '255,130,235';
        x.fillStyle = grad(x, a, b - s, a, b + s * 0.3, [`rgba(${c},.95)`, `rgba(${c},.12)`]);
        x.beginPath();
        x.ellipse(a, b, s, s * 0.95, 0, Math.PI, 0);
        for (let k = 0; k < 4; k++) x.quadraticCurveTo(a + s - ((k + 0.5) * s) / 2, b + s * 0.28, a + s - ((k + 1) * s) / 2, b);
        x.fill();
        x.strokeStyle = `rgba(${c},.6)`;
        x.lineWidth = 2.5;
        for (let k = -2; k < 3; k++) {
          x.beginPath();
          x.moveTo(a + k * s * 0.33, b);
          for (let q = 1; q < 14; q++) x.lineTo(a + k * s * 0.33 + Math.sin(q * 0.8 + k + i) * 5, b + q * s * 0.2);
          x.stroke();
        }
      }
      for (let i = 0; i < 260; i++) {
        x.fillStyle = `rgba(190,250,255,${0.25 + r() * 0.75})`;
        x.beginPath();
        x.arc(r() * W, r() * H, 0.8 + r() * r() * 4, 0, 7);
        x.fill();
      }
    },
  },
];
const DEFAULT = {
  pistolet: { skin: '#2a2f36', sub: '#15181c', acc: '#ffffff', metal: 0.6, rough: 0.34 },
  fusil: { skin: '#f4fbff', sub: '#1b3f6b', acc: '#38cdf2' },
  pompe: { skin: '#ffd24a', sub: '#1b3f6b', acc: '#ffffff' },
  sniper: { skin: '#8fe04a', sub: '#1b3f6b', acc: '#ffffff' },
};
const tex = (f, glow) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  if (glow) fill(x, '#000');
  x.save();
  f.draw(x, glow);
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
// Matières partagées par tous les joueurs : une finition n'est peinte qu'une fois
const mats = new Map();
const std = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
export function finishMats(id, i) {
  const k = i ? i : id;
  if (mats.has(k)) return mats.get(k);
  const f = FINISH[i] || FINISH[0],
    d = DEFAULT[id],
    o = {
      color: i ? '#ffffff' : d.skin,
      roughness: f.rough ?? d.rough ?? 0.24,
      metalness: (i ? f.metal : d.metal) ?? 0.06,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    };
  if (i) o.map = tex(f);
  if (f.glow) Object.assign(o, { emissive: '#ffffff', emissiveMap: tex(f, true), emissiveIntensity: f.glow });
  if (f.irid) Object.assign(o, { iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 520] });
  const m = {
    skin: new THREE.MeshPhysicalMaterial(o),
    sub: std(i ? f.sub : d.sub, 0.34, 0.25),
    acc: std(i ? f.acc : d.acc, 0.25, 0.1, f.glow ? { emissive: f.acc, emissiveIntensity: 0.8 } : {}),
    dark: std('#1a1f26', 0.48, 0.35),
    steel: std('#b4c0ca', 0.26, 0.85),
    lens: std('#7fd4ff', 0.04, 0.4, { emissive: '#2a6f95' }),
  };
  for (const q of Object.values(m)) q.userData.keep = true;
  mats.set(k, m);
  return m;
}

// ---------- modèles ----------
/* Repère : f = vers l'avant, y = vers le haut, en centimètres ; l'origine est la main droite.
   Chaque arme est un jeu de silhouettes épaissies et biseautées, fusionnées par matière. */
const shapes = new Map();
function builder() {
  const parts = {}; // groupe -> matière -> géométries
  let grp = 'fixe';
  const put = (slot, g) => {
    g = g.index ? g.toNonIndexed() : g;
    // projection des motifs : de profil sur les flancs, de dessus sur le reste
    const p = g.attributes.position,
      n = g.attributes.normal,
      u = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      u[i * 2] = -p.getZ(i) / 0.5;
      u[i * 2 + 1] = (p.getY(i) + (Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(p.getX(i)))) / 0.25;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    ((parts[grp] ||= {})[slot] ||= []).push(g);
  };
  const K = {
    in: (n) => (grp = n),
    // silhouette : points [f, y], épaisseur w, trous
    ex(slot, pts, w, { holes = [], x = 0, bev = 0.28 } = {}) {
      const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
      for (const h of holes) sh.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b))));
      bev = Math.min(bev, w * 0.3);
      const g = new THREE.ExtrudeGeometry(sh, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 6 }); // prettier-ignore
      g.translate(0, 0, -w / 2 + bev);
      g.rotateY(Math.PI / 2);
      g.translate(x, 0, 0);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
    },
    // cylindre le long du canon, de f1 à f2 ; r2 : rayon à l'avant
    cy(slot, r, f1, f2, y, { x = 0, r2 = r, open = false, n = 20 } = {}) {
      const g = new THREE.CylinderGeometry(r2, r, f2 - f1, n, 1, open);
      g.rotateX(-Math.PI / 2);
      g.translate(x, y, -(f1 + f2) / 2);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
    },
    // cylindre en travers (axes, molettes) ou debout
    pin(slot, r, f, y, w, { x = 0, up = false } = {}) {
      const g = new THREE.CylinderGeometry(r, r, w, 18);
      if (!up) g.rotateZ(Math.PI / 2);
      g.translate(x, y, -f);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
    },
    bx(slot, f1, f2, y1, y2, w, o) {
      K.ex(slot, [[f1, y1], [f2, y1], [f2, y2], [f1, y2]], w, o); // prettier-ignore
    },
    ball(slot, r, f, y, x) {
      const g = new THREE.SphereGeometry(r, 14, 10);
      g.translate(x, y, -f);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
    },
    done() {
      const o = {};
      for (const g in parts) {
        o[g] = {};
        for (const s in parts[g]) o[g][s] = mergeGeometries(parts[g][s]);
      }
      return o;
    },
  };
  return K;
}
// rail à crans, commun aux armes longues
const rail = (K, f1, f2, y, w = 2.1) => {
  const p = [[f1, y - 0.2]];
  p.push([f2, y - 0.2], [f2, y + 0.75]);
  for (let f = f2; f > f1 + 1.2; f -= 1.7)
    p.push([f - 0.95, y + 0.75], [f - 0.95, y + 0.32], [f - 1.7, y + 0.32], [f - 1.7, y + 0.75]);
  p.push([f1, y + 0.75]);
  K.ex('dark', p, w, { bev: 0.1 });
};
const grip = (K, slot) =>
  K.ex(slot, [[2.4, 0.6], [1.2, -3.4], [-1.9, -11.2], [-2.6, -12], [-6.6, -10.9], [-6.5, -9.8], [-3.7, -3.2], [-3.4, 0.6]], 3.1, { bev: 0.7 }); // prettier-ignore
const guard = (K, f1, f2) =>
  K.ex('dark', [[f1, 0.6], [f2, 0.6], [f2, -2.6], [f2 - 0.9, -3.4], [f1 + 0.9, -3.4], [f1 - 0.2, -2.4]], 1.1, { holes: [[[f1 + 0.7, 0], [f2 - 0.7, 0], [f2 - 0.7, -2.2], [f2 - 1.3, -2.7], [f1 + 1.2, -2.7], [f1 + 0.6, -2]]], bev: 0.15 }); // prettier-ignore
const MAKE = {
  pistolet(K) {
    K.in('slide');
    K.ex('skin', [[-5.3, 3.3], [-5.3, 6.6], [-4.7, 7.3], [17.6, 7.3], [18.4, 6.5], [18.4, 3.3]], 3, { bev: 0.35 }); // prettier-ignore
    for (let i = 0; i < 6; i++) K.ex('dark', [[-4.4 + i * 0.85, 3.8], [-4.1 + i * 0.85, 3.8], [-3.7 + i * 0.85, 6.9], [-4 + i * 0.85, 6.9]], 3.12, { bev: 0.03 }); // prettier-ignore
    for (let i = 0; i < 4; i++) K.ex('dark', [[13.4 + i * 0.85, 3.8], [13.7 + i * 0.85, 3.8], [14.1 + i * 0.85, 6.9], [13.8 + i * 0.85, 6.9]], 3.12, { bev: 0.03 }); // prettier-ignore
    K.bx('steel', 2.6, 8, 5.5, 7.4, 1.7, { x: 0.75, bev: 0.12 });
    for (const x of [-0.78, 0.78]) K.ex('dark', [[-4.8, 7.2], [-3, 7.2], [-3.4, 8.2], [-4.8, 8.2]], 0.74, { x, bev: 0.08 }); // cran de mire, ouvert au milieu
    K.ex('dark', [[16.2, 7.2], [17.4, 7.2], [17, 8.1], [16.5, 8.1]], 0.6, { bev: 0.08 }); // prettier-ignore
    for (const x of [-0.8, 0.8]) K.ball('acc', 0.2, -4.85, 7.8, x);
    K.in('fixe');
    K.cy('steel', 0.8, 10, 19.4, 5.3);
    K.cy('dark', 0.48, 19, 19.46, 5.3);
    // carcasse, pontet et poignée d'une seule pièce
    K.ex('sub', [[-6.6, 3.2], [17.9, 3.2], [17.9, 1.3], [10, 0.9], [9.6, -2.6], [8.7, -3.3], [3.7, -3.1], [2.4, -4.6], [-0.7, -12.1], [-1, -13], [-6.7, -11.9], [-6.5, -10.8], [-4.2, -3], [-4.4, -0.3], [-7, 2]], 2.9, { holes: [[[8.7, 0.6], [8.6, -2.1], [8.1, -2.5], [3.9, -2.2], [3, 0.5]]], bev: 0.45 }); // prettier-ignore
    for (const f of [12.2, 14, 15.8]) K.bx('dark', f, f + 0.7, 0.95, 1.6, 3, { bev: 0.05 });
    K.ex('steel', [[5.6, 0.7], [4.7, 0.7], [4.9, -1.6], [5.9, -2], [5.5, -0.8]], 0.7, { bev: 0.12 }); // prettier-ignore
    K.ex('skin', [[-0.6, -4.2], [-3, -4.2], [-5, -10], [-2, -10.6]], 3.15, { bev: 0.2 }); // prettier-ignore
    K.pin('steel', 0.35, 2.5, 2.2, 3.1);
    K.in('mag');
    K.ex('dark', [[1.6, 2], [-2, 2], [-4.2, -6.4], [-1, -7.1]], 2, { bev: 0.15 }); // prettier-ignore
    K.ex('acc', [[-0.4, -7], [-5.9, -5.9], [-6.2, -7.1], [-0.7, -8.3]], 3.1, { bev: 0.25 }); // prettier-ignore
    return { muzzle: -0.2, fore: null, my: 0.053, mag0: [-0.05, 0.02] };
  },
  fusil(K) {
    // boîtiers haut et bas
    K.ex('skin', [[-9, 2], [-9, 6.8], [-7.4, 8], [12.4, 8], [12.4, 2.2], [5, 1.5]], 4.3); // prettier-ignore
    K.ex('sub', [[-8.4, 2.2], [11.6, 2.4], [11.4, -1.4], [10.8, -2], [4.8, -1.8], [4.2, -0.3], [-2, -0.3], [-5.6, 0.6]], 3.7); // prettier-ignore
    grip(K, 'sub');
    guard(K, 0.6, 5.2);
    K.ex('steel', [[3.4, 0.2], [2.5, 0.2], [2.6, -1.9], [3.6, -2.2], [3.2, -0.9]], 0.7, { bev: 0.1 }); // prettier-ignore
    K.bx('dark', 1.6, 7.6, 4.2, 6.2, 1, { x: 1.85, bev: 0.1 });
    K.ex('steel', [[2, 4.5], [7.2, 4.5], [7.2, 5.9], [2, 5.9]], 0.9, { x: 1.95, bev: 0.1 }); // prettier-ignore
    K.pin('steel', 0.42, -5.6, 3.1, 4.5);
    K.pin('steel', 0.42, 9.8, 3.1, 4.5);
    K.pin('acc', 0.5, 0.2, 2.2, 4.2);
    // garde-main ajouré
    K.ex('skin', [[12.4, 1.8], [12.4, 7.6], [36.6, 7.4], [39.4, 6.2], [39.4, 3.2], [36.6, 1.6], [16, 1.2]], 4.6, { holes: [15, 21, 27, 33].map((f) => [[f, 3.4], [f + 3.4, 3.4], [f + 4.4, 5.8], [f + 1, 5.8]]) }); // prettier-ignore
    K.cy('dark', 1.5, 12, 39, 4.8);
    rail(K, -8, 38, 8);
    // canon et frein de bouche
    K.cy('dark', 0.85, 38, 59, 5);
    K.cy('steel', 1.25, 44, 46.4, 5);
    K.cy('sub', 1.45, 57.6, 66, 5);
    for (const f of [59.6, 61.8, 64]) K.bx('dark', f, f + 1, 4.2, 5.8, 3.1, { bev: 0.05 });
    // viseur à point : socle, tube, verres
    K.ex('dark', [[-1, 8.6], [8.6, 8.6], [7.8, 10.4], [-0.2, 10.4]], 2.8); // prettier-ignore
    // cadre ouvert : on voit la cible à travers
    for (const x of [-2.15, 2.15]) K.ex('sub', [[0.2, 10], [6.4, 10], [4.6, 14.6], [2, 14.6]], 0.5, { x, bev: 0.12 }); // prettier-ignore
    K.bx('sub', 2, 4.6, 14.4, 15, 4.8, { bev: 0.15 });
    K.bx('skin', -0.2, 7.4, 9.9, 10.5, 4.8, { bev: 0.15 });
    K.pin('dark', 0.55, 5.8, 10.9, 5.4);
    K.ex('dark', [[34.4, 8.6], [36.6, 8.6], [35.9, 11.6], [35.1, 11.6]], 0.9, { bev: 0.1 }); // prettier-ignore
    // crosse évidée
    K.cy('dark', 1.35, -19, -8.6, 5);
    K.ex('skin', [[-12.4, 7], [-12.4, 3], [-15, 2.6], [-24.6, -3.6], [-27.2, -4], [-27.2, 7.4], [-24.6, 7.8]], 3.5, { holes: [[[-16.8, 3.2], [-24, -1.2], [-24, 3.2]]], bev: 0.45 }); // prettier-ignore
    K.ex('dark', [[-27, -4.4], [-28.8, -4.1], [-29, 6.9], [-27, 7.7]], 3.9, { bev: 0.4 }); // prettier-ignore
    K.in('mag');
    K.ex('sub', [[-2.9, 3.4], [2.7, 3.4], [3.4, -3.4], [5.2, -10.4], [4.6, -11.2], [-0.6, -11.8], [-1.2, -11], [-2.4, -3.2]], 2.6); // prettier-ignore
    K.ex('acc', [[-0.9, -10.4], [4.7, -9.8], [4.5, -11.4], [-0.8, -12.1]], 2.9, { bev: 0.2 }); // prettier-ignore
    for (const y of [-2, -4.4, -6.8]) K.ex('dark', [[-1.8 - y * 0.07, y], [2.6 - y * 0.16, y + 0.4], [2.65 - y * 0.16, y - 0.1], [-1.75 - y * 0.07, y - 0.5]], 2.75, { bev: 0.04 }); // prettier-ignore
    return { muzzle: -0.66, fore: -0.3, my: 0.05, mag0: [-0.035, -0.076] };
  },
  pompe(K) {
    K.ex('skin', [[-8.6, 1.8], [-8.6, 6.4], [-6.4, 8], [9.6, 8], [13, 7], [13, 1.2], [5.4, 0.2], [-4, 0.4]], 4.4); // prettier-ignore
    K.bx('dark', 0.6, 8.4, 4.4, 6.8, 1, { x: 1.85, bev: 0.1 });
    K.cy('acc', 0.95, 1.4, 7.4, 5.6, { x: 1.75 });
    grip(K, 'sub');
    guard(K, 0.6, 5.4);
    K.ex('steel', [[3.5, 0.2], [2.6, 0.2], [2.7, -1.9], [3.7, -2.2], [3.3, -0.9]], 0.7, { bev: 0.1 }); // prettier-ignore
    K.pin('steel', 0.45, -4.4, 2.6, 4.6);
    // canon, tube à cartouches, bride
    K.cy('dark', 1.3, 12, 63, 5.9);
    K.cy('steel', 1.5, 60.4, 63, 5.9);
    K.cy('dark', 0.95, 62.8, 63.06, 5.9);
    K.cy('sub', 1.45, 12, 52, 2.7);
    K.cy('steel', 1.6, 51, 53, 2.7);
    K.ex('dark', [[47, 0.9], [49.4, 0.9], [49.4, 7.6], [47, 7.6]], 3.5, { bev: 0.4 }); // prettier-ignore
    K.ball('acc', 0.36, 58.4, 9.5, 0);
    K.bx('dark', 57.9, 58.9, 8.4, 9.2, 0.4, { bev: 0.05 });
    // bande ventilée au-dessus du canon
    for (let f = 14; f < 58; f += 5.5) K.bx('dark', f, f + 0.9, 7, 8.2, 0.7, { bev: 0.05 });
    K.bx('dark', 12.6, 59.4, 8.1, 8.5, 1, { bev: 0.08 });
    // crosse et cartouches de réserve sur le flanc
    K.ex('skin', [[-8, 6.8], [-8, 1.6], [-13, 1.2], [-24.6, -4.4], [-27.4, -4.6], [-27.4, 6.2], [-24.6, 6.8]], 3.7, { bev: 0.7 }); // prettier-ignore
    K.ex('dark', [[-27.2, -5], [-29, -4.7], [-29.2, 5.8], [-27.2, 6.5]], 4, { bev: 0.4 }); // prettier-ignore
    K.ex('dark', [[-22.4, 0.4], [-12.4, 2.8], [-12.4, 5.6], [-22.4, 5]], 0.7, { x: -2, bev: 0.08 }); // prettier-ignore
    for (let i = 0; i < 4; i++) {
      K.pin('acc', 0.85, -14.2 - i * 2.3, 3.6 - i * 0.3, 3.8, { x: -2.9, up: true });
      K.pin('steel', 0.9, -14.2 - i * 2.3, 1.6 - i * 0.3, 0.7, { x: -2.9, up: true });
    }
    K.in('pump');
    K.ex('sub', [[20, 0.2], [20, 4.9], [35.4, 4.9], [37.2, 3.8], [37.2, 0.6], [35.4, -0.6], [21.6, -0.6]], 5, { bev: 0.8 }); // prettier-ignore
    for (let i = 0; i < 6; i++) K.ex('skin', [[22 + i * 2.2, -0.75], [23.1 + i * 2.2, -0.75], [23.1 + i * 2.2, 4], [22 + i * 2.2, 4]], 5.35, { bev: 0.2 }); // prettier-ignore
    return { muzzle: -0.63, fore: -0.27, my: 0.059 };
  },
  sniper(K) {
    // châssis long, évidé sous le canon
    K.ex('skin', [[-8.4, 1], [-8.4, 4.4], [19, 4.6], [41.6, 3.8], [44, 2.6], [43.4, 1], [40, 0.2], [20, -1.2], [8.4, -1.8], [5.4, -0.4], [-4, -0.2]], 4.4, { holes: [21, 27, 33].map((f) => [[f, 0.6], [f + 3.6, 0.9], [f + 4.4, 2.9], [f + 0.8, 2.8]]), bev: 0.5 }); // prettier-ignore
    K.cy('steel', 1.95, -9, 17, 5.3);
    K.bx('dark', 1.4, 10, 5.4, 7, 1.4, { x: 1, bev: 0.15 });
    grip(K, 'sub');
    guard(K, 0.8, 5.6);
    K.ex('acc', [[3.7, 0.2], [2.8, 0.2], [2.9, -1.9], [3.9, -2.2], [3.5, -0.9]], 0.7, { bev: 0.1 }); // prettier-ignore
    // canon cannelé, frein de bouche
    K.cy('dark', 1.35, 17, 90, 5.2, { r2: 0.95 });
    for (let i = 0; i < 6; i++) K.cy('steel', 1.36 - i * 0.05, 46 + i * 6, 47.4 + i * 6, 5.2);
    K.cy('sub', 1.75, 89, 99, 5.2);
    for (const f of [91, 93.6, 96.2]) K.bx('dark', f, f + 1.3, 4.3, 6.1, 3.7, { bev: 0.05 });
    // lunette
    rail(K, -6, 20, 7.1, 2);
    for (const f of [1.2, 13.6]) K.ex('dark', [[f, 7.6], [f + 2.6, 7.6], [f + 2.6, 13], [f, 13]], 3.5, { bev: 0.4 }); // prettier-ignore
    K.cy('sub', 1.55, -4, 24, 11.2);
    K.cy('sub', 2.1, -8, -2, 11.2, { r2: 1.75 });
    K.cy('sub', 1.6, 19, 22.6, 11.2, { r2: 2.6 });
    K.cy('sub', 2.6, 22.6, 30, 11.2);
    K.cy('skin', 2.72, 26.4, 29, 11.2);
    K.cy('lens', 2.25, 30, 30.08, 11.2);
    K.cy('lens', 1.7, -8.06, -8, 11.2);
    K.pin('dark', 1.2, 8.6, 13.4, 2, { up: true });
    K.pin('dark', 1.1, 8.6, 11.2, 2, { x: 2.1 });
    K.pin('acc', 1.24, 8.6, 14, 0.4, { up: true });
    // crosse percée, appui-joue, talon
    K.ex('skin', [[-8, 5], [-8, 0.6], [-14, 0.2], [-28, -5.6], [-30.6, -5.8], [-30.6, 6.6], [-27.6, 7.2], [-14.6, 7.2], [-12, 5]], 3.7, { holes: [[[-15, 4.4], [-26, 4.4], [-26, -1.8], [-16.4, 1.8]]], bev: 0.5 }); // prettier-ignore
    K.ex('sub', [[-25.6, 7], [-14.8, 7], [-15.6, 8.8], [-25, 8.8]], 3.5, { bev: 0.6 }); // prettier-ignore
    K.ex('dark', [[-30.4, -6.2], [-32.4, -5.8], [-32.6, 6.2], [-30.4, 7]], 4, { bev: 0.4 }); // prettier-ignore
    // bipied replié
    for (const x of [-1.9, 1.9]) {
      K.cy('dark', 0.5, 24, 43.6, -0.4, { x });
      K.ball('sub', 0.75, 24, -0.4, x);
    }
    K.in('bolt');
    K.cy('steel', 1.1, -11, -4, 0);
    K.pin('steel', 0.5, -5.2, -0.4, 4, { x: 2.9 });
    K.ball('sub', 1.05, -5.2, -0.5, 5);
    return { muzzle: -0.99, fore: -0.36, my: 0.052, bolt0: [0.053, 0.02] };
  },
};
export function makeGun(id, fin = 0) {
  if (!shapes.has(id)) {
    const K = builder(),
      info = MAKE[id](K);
    shapes.set(id, { geo: K.done(), info });
  }
  const { geo, info } = shapes.get(id),
    M = finishMats(id, fin),
    g = new THREE.Group(),
    u = (g.userData = { ...info, fin });
  for (const n in geo) {
    const p = n === 'fixe' ? g : new THREE.Group();
    for (const s in geo[n]) {
      const m = new THREE.Mesh(geo[n][s], M[s]);
      m.castShadow = true;
      m.userData = { keep: true, slot: s }; // géométrie et matière partagées : jamais libérées avec un personnage
      p.add(m);
    }
    if (p !== g) {
      g.add(p);
      u[n] = p;
    }
  }
  if (u.mag) u.mag.position.set(0, ...u.mag0);
  if (u.bolt) u.bolt.position.set(0, ...u.bolt0);
  return g;
}
// change la finition sans reconstruire l'arme
export function paintGun(g, id, fin) {
  if (g.userData.fin === fin) return;
  g.userData.fin = fin;
  const M = finishMats(id, fin);
  g.traverse((o) => o.isMesh && (o.material = M[o.userData.slot]));
}
