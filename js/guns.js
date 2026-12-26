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
/* ---------- viseur holographique du fusil ----------
   Le réticule est dessiné dans la vitre, pas sur l'écran : il n'existe que là où l'œil voit à travers la fenêtre, il apparaît
   quand le viseur arrive en place et ne peut pas en sortir. Vu de dehors, ce n'est qu'une vitre à peine teintée.
   OPT.c : centre de la fenêtre devant l'œil (repère de la caméra) et sa demi-largeur, 0 quand personne ne vise ; tout ce qui,
   sur l'arme, passerait devant l'image (rail, guidon, canon) est effacé dans ce rectangle. */
export const OEIL = { y: 0.1205, z: 0.0135, w: 0.0196, h: 0.0165 };
export const OPT = { c: { value: new THREE.Vector4(0, 0, -1, 0) }, a: { value: 0 }, r: { value: new THREE.Vector2(1, 0) } }; // r : inclinaison de la fenêtre
let vitre = null;
const oeilMat = () =>
  (vitre ||= Object.assign(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uA: OPT.a },
      vertexShader: `
varying vec3 vV; varying vec2 vL; varying vec3 vC; varying vec3 vD;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vV = p.xyz;
  vL = (position.xy - vec2(0.0, ${OEIL.y.toFixed(4)})) / vec2(${OEIL.w.toFixed(4)}, ${OEIL.h.toFixed(4)});
  vC = (modelViewMatrix * vec4(0.0, ${OEIL.y.toFixed(4)}, ${OEIL.z.toFixed(4)}, 1.0)).xyz;
  vD = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  gl_Position = projectionMatrix * p;
}`,
      fragmentShader: `
uniform float uA; varying vec3 vV; varying vec2 vL; varying vec3 vC; varying vec3 vD;
void main() {
  vec2 a = vV.xy / -vV.z;                       // direction du regard ; 0 : centre de l'écran
  float px = max(fwidth(a.x), 1e-5);
  vec2 c = abs(vC.xy) / vec2(${OEIL.w.toFixed(4)}, ${OEIL.h.toFixed(4)}), e = abs(vL);
  float mien = step(vC.z, 0.0) * step(-0.35, vC.z) * smoothstep(0.97, 0.996, vD.z) * uA,
    place = mien * (1.0 - smoothstep(0.45, 0.85, max(c.x, c.y)));
  // vitre : presque invisible au milieu, un liseré froid au bord, un reflet en biais très léger
  float bord = smoothstep(0.86, 1.0, max(e.x, e.y)), reflet = smoothstep(0.24, 0.0, abs(vL.x * 0.8 - vL.y * 0.5 + 0.62));
  vec3 col = mix(vec3(0.66, 0.9, 1.0), vec3(0.1, 0.35, 0.6), bord);
  float al = mix(0.16, 0.025, mien) + bord * 0.22 + reflet * 0.07;
  // hologramme : un cercle, un point, trois repères courts à gauche, à droite et en bas
  float d = length(a), r = max(0.0027, px * 1.7), T = max(0.0013, px * 0.95), Q = 0.024;
  vec2 q = abs(a);
  float n = 1.0 - smoothstep(T - px * 0.5, T + px * 0.5, abs(d - Q));
  float tr = step(Q, d) * step(d, Q + 0.0068);
  n = max(n, tr * (1.0 - smoothstep(T - px * 0.5, T + px * 0.5, q.y)));
  n = max(n, tr * step(a.y, 0.0) * (1.0 - smoothstep(T - px * 0.5, T + px * 0.5, q.x)));
  n = max(n, 1.0 - smoothstep(r - px * 0.5, r + px * 0.5, d)) * place;
  float halo = (exp(-pow((d - Q) / 0.0036, 2.0)) * 0.34 + exp(-pow(d / 0.0062, 2.0)) * 0.5) * place;
  float k = max(n * 0.96, halo);
  col = mix(col, mix(vec3(0.75, 0.0, 0.0), vec3(1.6, 0.03, 0.02), n), smoothstep(0.0, 0.12, k));
  al = max(al, k);
  gl_FragColor = vec4(col, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
    { userData: { keep: true } },
  ));
// efface ce qui passerait devant l'image, dans la fenêtre du viseur (sert aussi aux mains, voir body.js)
export const FENETRE = `if (uOpt.w > 0.0) { vec3 vq = -vViewPosition; vec2 vk = vq.xy * (uOpt.z / vq.z) - uOpt.xy;
  if (vq.z < uOpt.z - 0.002 && vq.z > -1.1 && all(lessThan(abs(vec2(dot(vk, uOptR), dot(vk, vec2(-uOptR.y, uOptR.x)))), vec2(uOpt.w, uOpt.w * ${(OEIL.h / OEIL.w).toFixed(4)})))) discard; }
`;
const degage = (mat) => {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uOpt = OPT.c;
    s.uniforms.uOptR = OPT.r;
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform vec4 uOpt; uniform vec2 uOptR;\nvoid main() {')
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n' + FENETRE,
      );
  };
  mat.customProgramCacheKey = () => 'optique';
};
export function finishMats(id, i) {
  const k = id === 'fusil' ? 'fusil' + (i || '') : i || id; // le fusil a ses matières à lui (viseur)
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
    lens: std('#3f8fc2', 0.04, 0.4, { emissive: '#123c58' }),
    gold: std('#f0b13c', 0.28, 0.75),
    rub: std('#23292f', 0.86, 0.02), // caoutchouc et polymère mat
    verre: std('#bfeaff', 0.05, 0.1, { transparent: true, opacity: 0.13, depthWrite: false }),
  };
  if (id === 'fusil') {
    for (const q of Object.values(m)) degage(q);
    m.oeil = oeilMat();
  }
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
      bev = Math.min(bev, w * 0.46);
      const g = new THREE.ExtrudeGeometry(sh, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: bev > 0.4 ? 3 : bev > 0.12 ? 2 : 1, curveSegments: 6 }); // prettier-ignore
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
    // profil tourné autour de l'axe du canon : points [f, rayon], de l'arrière vers l'avant
    la(slot, pts, y, { x = 0, n = 22 } = {}) {
      const g = new THREE.LatheGeometry(pts.map(([f, r]) => new THREE.Vector2(Math.max(r, 0.001), f)), n);
      g.rotateX(-Math.PI / 2);
      g.translate(x, y, 0);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
    },
    // section [x, y] tirée le long du canon, arêtes cassées
    xs(slot, pts, f1, f2, { bev = 0.2 } = {}) {
      const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))),
        g = new THREE.ExtrudeGeometry(sh, { depth: f2 - f1 - bev * 2, bevelEnabled: bev > 0, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 1 }); // prettier-ignore
      g.translate(0, 0, -f2 + bev);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
    },
    // vis à tête fendue, sur un flanc ou sur les deux
    vis(f, y, x, r = 0.34) {
      for (const s of [-1, 1]) {
        K.pin('steel', r, f, y, 0.16, { x: s * x });
        K.bx('dark', f - r * 0.75, f + r * 0.75, y - 0.06, y + 0.06, 0.06, { x: s * (x + 0.07), bev: 0.01 });
      }
    },
    bx(slot, f1, f2, y1, y2, w, o) {
      K.ex(slot, [[f1, y1], [f2, y1], [f2, y2], [f1, y2]], w, o); // prettier-ignore
    },
    // vitre en travers du canon, tournée vers l'œil
    vitre(slot, f, x, y1, y2) {
      const g = new THREE.PlaneGeometry(x * 2, y2 - y1);
      g.translate(0, (y1 + y2) / 2, -f);
      g.scale(0.01, 0.01, 0.01);
      put(slot, g);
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
  K.xs('dark', [[-w / 2 + 0.3, y - 0.3], [w / 2 - 0.3, y - 0.3], [w / 2 - 0.3, y + 0.05], [w / 2, y + 0.3], [-w / 2, y + 0.3], [-w / 2 + 0.3, y + 0.05]], f1, f2, { bev: 0.03 }); // prettier-ignore
  for (let f = f1 + 0.1; f < f2 - 0.9; f += 1.6)
    K.xs('dark', [[-w / 2, y + 0.25], [w / 2, y + 0.25], [w / 2 - 0.22, y + 0.72], [-w / 2 + 0.22, y + 0.72]], f, f + 0.95, { bev: 0.05 }); // prettier-ignore
};
// poignée pistolet : dos arrondi, repose-doigts, plaquettes quadrillées, bouchon
const grip = (K, slot) => {
  K.ex(slot, [[2.4, 0.9], [2, -1.6], [1.1, -3.6], [0.9, -5], [-0.2, -6.4], [-0.5, -8], [-1.7, -10.6], [-2.2, -11.7], [-6.6, -10.7], [-6.2, -8.8], [-4.6, -5.4], [-3.9, -2.8], [-4.4, -0.6], [-3.6, 0.9]], 3.1, { bev: 0.95 }); // prettier-ignore
  K.ex('rub', [[0.4, -2.6], [-3, -2.6], [-3.5, -4.4], [-5.2, -8.6], [-5.5, -9.8], [-2.5, -10.5], [-1.3, -7.8], [-0.4, -5.2]], 3.3, { bev: 0.12 }); // prettier-ignore
  for (let i = 0; i < 6; i++) K.ex(slot, [[0.1 - i * 0.44, -3.4 - i * 1.15], [-2.9 - i * 0.46, -2.85 - i * 1.15], [-3 - i * 0.46, -3.1 - i * 1.15], [0 - i * 0.44, -3.65 - i * 1.15]], 3.4, { bev: 0.03 }); // prettier-ignore
  K.ex('dark', [[-1.9, -11.3], [-6.4, -10.3], [-6.7, -11.2], [-2.3, -12.3]], 2.9, { bev: 0.3 }); // prettier-ignore
};
const guard = (K, f1, f2) =>
  K.ex('dark', [[f1, 0.6], [f2, 0.6], [f2, -2.6], [f2 - 0.9, -3.4], [f1 + 0.9, -3.4], [f1 - 0.2, -2.4]], 1.2, { holes: [[[f1 + 0.7, 0], [f2 - 0.7, 0], [f2 - 0.7, -2.2], [f2 - 1.3, -2.7], [f1 + 1.2, -2.7], [f1 + 0.6, -2]]], bev: 0.2 }); // prettier-ignore
const detente = (K, f, y = 0.2, slot = 'steel') => {
  K.in('trig');
  K.ex(slot, [[f, y + 0.33], [f - 0.9, y + 0.33], [f - 0.85, y - 1], [f - 0.4, y - 2], [f + 0.45, y - 2.45], [f + 0.3, y - 1.9], [f - 0.05, y - 1]], 0.75, { bev: 0.14 }); // prettier-ignore
  K.in('fixe');
};
const MAKE = {
  pistolet(K) {
    /* Glissière en trois tronçons : au milieu, la fenêtre d'éjection est ouverte sur le dessus et à droite.
       Quand la glissière recule, on voit la chambre et le canon qui, eux, ne bougent pas. */
    K.in('slide');
    const S = (f1, f2) => K.xs('skin', [[-1.5, 3.2], [1.5, 3.2], [1.5, 6.3], [1.02, 7.25], [-1.02, 7.25], [-1.5, 6.3]], f1, f2, { bev: 0.14 }); // prettier-ignore
    S(-5.3, 2.2);
    S(8, 18.4);
    K.xs('skin', [[-1.5, 3.2], [-0.72, 3.2], [-0.72, 7.25], [-1.02, 7.25], [-1.5, 6.3]], 2, 8.2, { bev: 0.05 }); // prettier-ignore
    K.xs('skin', [[0.7, 3.2], [1.5, 3.2], [1.5, 5], [0.7, 5]], 2, 8.2, { bev: 0.05 }); // prettier-ignore
    for (let i = 0; i < 7; i++) K.ex('dark', [[-4.7 + i * 0.8, 3.7], [-4.4 + i * 0.8, 3.7], [-3.9 + i * 0.8, 6.3], [-4.2 + i * 0.8, 6.3]], 3.1, { bev: 0.03 }); // prettier-ignore
    for (let i = 0; i < 5; i++) K.ex('dark', [[13 + i * 0.8, 3.7], [13.3 + i * 0.8, 3.7], [13.8 + i * 0.8, 6.3], [13.5 + i * 0.8, 6.3]], 3.1, { bev: 0.03 }); // prettier-ignore
    // allègements sur le dessus, extracteur, liseré
    for (const f of [9.6, 11.4, 13.2]) K.xs('dark', [[-0.55, 7.1], [0.55, 7.1], [0.55, 7.3], [-0.55, 7.3]], f, f + 1.1, { bev: 0.04 }); // prettier-ignore
    K.bx('steel', 0.2, 2.6, 5.5, 5.95, 0.3, { x: 1.42, bev: 0.05 });
    K.bx('acc', -5, 18, 3.3, 3.48, 3.06, { bev: 0.02 });
    // cran de mire et guidon, points clairs
    for (const x of [-0.78, 0.78]) K.ex('dark', [[-4.8, 7.1], [-2.8, 7.1], [-3.3, 8.2], [-4.8, 8.2]], 0.74, { x, bev: 0.08 }); // prettier-ignore
    K.bx('dark', -4.8, -2.8, 7.1, 7.45, 2.3, { bev: 0.06 });
    K.ex('dark', [[16, 7.1], [17.5, 7.1], [17.1, 8.1], [16.5, 8.1]], 0.6, { bev: 0.08 }); // prettier-ignore
    for (const x of [-0.8, 0.8]) K.ball('acc', 0.2, -4.85, 7.8, x);
    K.ball('acc', 0.19, 16.42, 7.72, 0);
    K.pin('dark', 0.55, -5.32, 5.2, 0.12, {}); // plaque arrière
    K.in('fixe');
    // canon : bloc de chambre visible par la fenêtre, bouche fraisée
    K.bx('steel', 2.3, 7.92, 4.4, 6.95, 2, { x: 0.25, bev: 0.25 });
    K.bx('dark', 2.6, 4.6, 6.2, 7, 0.5, { x: 0.2, bev: 0.05 });
    K.la('steel', [[7.8, 0], [7.8, 0.82], [18.9, 0.82], [19.4, 0.74], [19.4, 0.48], [18.62, 0.45], [18.62, 0]], 5.3);
    K.la('dark', [[18.72, 0.44], [18.68, 0]], 5.3);
    K.la('steel', [[9, 0.5], [18.2, 0.5], [18.5, 0.42], [18.5, 0]], 3.75, { n: 12 }); // guide du ressort
    // carcasse, pontet et poignée d'une seule pièce
    K.ex('sub', [[-6.9, 3.15], [17.9, 3.15], [17.9, 1.4], [17.2, 0.9], [10.2, 0.8], [9.9, -2.3], [9.4, -3], [8.6, -3.4], [3.9, -3.2], [2.4, -4], [2, -5.2], [1.1, -6.6], [0.9, -8], [-0.6, -11.4], [-0.9, -12.6], [-6.8, -11.4], [-6.4, -9.6], [-4.6, -4.6], [-4.4, -1.6], [-5.4, 0.8], [-7.4, 2.3]], 2.95, { holes: [[[9, 0.6], [8.9, -2], [8.3, -2.6], [4, -2.3], [3.1, -1], [3, 0.6]]], bev: 0.62 }); // prettier-ignore
    for (const f of [11.4, 13.2, 15]) K.xs('dark', [[-1.25, 0.6], [1.25, 0.6], [1.25, 1.1], [-1.25, 1.1]], f, f + 1, { bev: 0.05 }); // prettier-ignore
    // plaquettes de poignée : relief en losanges
    K.ex('rub', [[1, -5.2], [-3.6, -4.4], [-4.4, -6.8], [-5.8, -10.4], [-1.6, -11.2], [-0.1, -7.8]], 3.12, { bev: 0.1 }); // prettier-ignore
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) K.pin('sub', 0.3, -1 - i * 0.42 - j * 1.15, -5.9 - i * 1.08 + j * 0.24, 3.24); // prettier-ignore
    // commandes : arrêtoir, bouton de chargeur, goupilles
    K.ex('dark', [[-0.4, 2.3], [4.4, 2.5], [4.6, 3], [-0.4, 3.2], [-0.9, 2.8]], 0.4, { x: -1.55, bev: 0.08 }); // prettier-ignore
    K.pin('dark', 0.55, 2.3, -2.4, 3.2);
    K.vis(6.4, 1.9, 1.46, 0.3);
    K.vis(-3.4, 1.4, 1.4, 0.26);
    detente(K, 5.8, 0.5);
    K.in('mag');
    K.ex('steel', [[1.6, 2], [-2, 2], [-4.2, -6.4], [-1, -7.1]], 1.9, { bev: 0.15 }); // prettier-ignore
    for (const y of [0, -2, -4]) K.pin('gold', 0.3, -1.1 + y * 0.34, y, 1.96);
    K.la('gold', [[-1.6, 0.42], [0.6, 0.42], [1.4, 0.3], [1.9, 0]], 2.2, { n: 10 });
    K.ex('acc', [[-0.3, -7], [-6, -5.8], [-6.4, -7], [-6.1, -7.5], [-0.8, -8.6], [-0.4, -8.2]], 3.05, { bev: 0.4 }); // prettier-ignore
    return { muzzle: -0.2, fore: null, my: 0.053, mag0: [-0.05, 0.02], magB: [0, -0.082, 0.035], port: [0.02, 0.066, -0.05], course: 0.043 };
  },
  fusil(K) {
    /* Boîtier haut : une âme sombre entre deux flancs. Celui de droite est percé de la fenêtre d'éjection, celui de gauche
       de la fente du levier d'armement. La culasse coulisse entre les deux et entraîne le levier. */
    K.xs('dark', [[-1.3, 2.2], [1.3, 2.2], [1.3, 7.6], [-1.3, 7.6]], -8.5, 12.1, { bev: 0.05 }); // prettier-ignore
    const flanc = [[-9, 2.6], [-8.4, 2], [12.4, 2], [12.4, 7.1], [-8, 7.1], [-9, 6.4]]; // prettier-ignore
    K.ex('skin', flanc, 0.85, { x: 1.72, bev: 0.22, holes: [[[1.2, 4], [8, 4], [8, 6.3], [1.2, 6.3]]] }); // prettier-ignore
    K.ex('skin', flanc, 0.85, { x: -1.72, bev: 0.22, holes: [[[-3.4, 5.7], [6.6, 5.7], [6.6, 6.5], [-3.4, 6.5]]] }); // prettier-ignore
    K.xs('skin', [[-2.12, 6.8], [2.12, 6.8], [1.25, 7.95], [-1.25, 7.95]], -8.8, 12.4, { bev: 0.12 }); // prettier-ignore
    K.ex('dark', [[1.1, 3], [8.2, 3], [8, 3.9], [1.3, 3.9]], 0.4, { x: 2.2, bev: 0.08 }); // volet rabattu
    K.ex('skin', [[-1.6, 4.1], [0.7, 4.3], [0.7, 6.1], [-1, 6.1]], 0.9, { x: 2.1, bev: 0.3 }); // déflecteur
    // boîtier bas, puits de chargeur évasé, commandes
    K.ex('sub', [[-8.6, 2.3], [12, 2.3], [11.9, -1.2], [11.2, -2.6], [4.4, -2.2], [4.2, -0.2], [-2.6, -0.2], [-5.8, 0.7], [-8.6, 1.2]], 3.8, { bev: 0.4 }); // prettier-ignore
    K.ex('sub', [[4, -1.6], [11.8, -2], [12.1, -3.1], [3.8, -2.7]], 4.2, { bev: 0.3 }); // prettier-ignore
    grip(K, 'sub');
    guard(K, 0.6, 5.2);
    K.pin('acc', 0.62, -1.2, 1.1, 4.1);
    for (const x of [-2.1, 2.1]) K.ex('dark', [[-1.6, 0.8], [1, 1.5], [1.1, 1.9], [-1.5, 1.5]], 0.3, { x, bev: 0.06 }); // sélecteur
    K.pin('dark', 0.6, 5.4, 0.7, 4.3);
    K.ex('dark', [[4.7, 1.5], [8, 1.6], [8, 2.2], [4.7, 2.1]], 0.35, { x: -2, bev: 0.08 }); // arrêtoir
    K.vis(-7.4, 1.8, 1.96, 0.4);
    K.vis(10.6, 1.4, 1.96, 0.4);
    // garde-main à huit pans, ajouré, tube et canon visibles dedans
    const g8 = [[-2.35, 3], [-1.35, 1.7], [1.35, 1.7], [2.35, 3], [2.35, 6.2], [1.35, 7.6], [-1.35, 7.6], [-2.35, 6.2]]; // prettier-ignore
    K.xs('skin', g8, 12.5, 15.4, { bev: 0.16 });
    K.xs('skin', g8, 35.6, 39.2, { bev: 0.3 });
    K.xs('skin', [[-1.35, 1.7], [1.35, 1.7], [1.35, 2.3], [-1.35, 2.3]], 15, 36, { bev: 0.08 }); // prettier-ignore
    K.xs('skin', [[-1.35, 7], [1.35, 7], [1.35, 7.6], [-1.35, 7.6]], 15, 36, { bev: 0.08 }); // prettier-ignore
    for (const x of [-2.1, 2.1]) K.ex('skin', [[15.2, 2.2], [35.8, 2.2], [35.8, 7.1], [15.2, 7.1]], 0.5, { x, bev: 0.14, holes: [16.4, 21.2, 26, 30.8].map((f) => [[f, 3.5], [f + 3.2, 3.5], [f + 4, 4.7], [f + 3.2, 5.9], [f, 5.9], [f - 0.8 + 0.8, 4.7]]) }); // prettier-ignore
    K.la('dark', [[12.4, 1.5], [39, 1.5]], 4.8);
    K.bx('acc', 36.2, 38.4, 4.3, 5.1, 4.86, { bev: 0.06 });
    K.vis(14, 4.7, 2.36, 0.36);
    // poignée avant courte, sous le garde-main
    K.ex('rub', [[27, 1.8], [33.6, 1.8], [32.4, 0.2], [29.6, -1.9], [28.2, -1.7], [28.4, 0.2]], 2.3, { bev: 0.55 }); // prettier-ignore
    rail(K, -7.8, 38.6, 7.95);
    // canon, bloc de gaz, frein de bouche à évents
    K.la('dark', [[38, 0.95], [46, 0.95], [46.4, 0.8], [58, 0.8]], 5);
    K.la('steel', [[42.4, 0.9], [42.6, 1.35], [45.6, 1.35], [46, 0.9]], 5);
    K.la('steel', [[36, 0.4], [43.2, 0.4], [43.4, 0]], 6.6, { n: 10 });
    K.la('sub', [[57.4, 0.9], [57.9, 1.4], [64.9, 1.4], [66, 1.2], [66, 0.62], [64.4, 0.55], [64.4, 0]], 5);
    K.la('dark', [[64.5, 0.6], [64.4, 0]], 5);
    for (const f of [59, 61, 63]) for (const s of [-1, 1]) K.ex('dark', [[f, 4.3], [f + 0.8, 4.3], [f + 1.2, 5.7], [f + 0.4, 5.7]], 0.12, { x: s * 1.36, bev: 0.02 }); // prettier-ignore
    for (const f of [59.4, 61.4, 63.4]) K.xs('dark', [[-0.5, 6.3], [0.5, 6.3], [0.5, 6.44], [-0.5, 6.44]], f, f + 0.9, { bev: 0.02 }); // prettier-ignore
    /* Viseur holographique d'une seule pièce : corps bas arrondi vers l'avant, grande fenêtre sous un capot mince,
       réglages en bas sur le socle. */
    K.ex('dark', [[-1.8, 8.6], [9.6, 8.6], [9.2, 9.7], [-1.4, 9.7]], 3.1, { bev: 0.25 }); // prettier-ignore
    for (const f of [0.6, 5.4]) {
      K.pin('steel', 0.7, f, 9.1, 4.1);
      K.pin('dark', 0.38, f, 9.1, 4.26);
    }
    K.ex('skin', [[-1.8, 9.4], [9.8, 9.4], [11, 9.9], [11.6, 10.6], [11.2, 11.4], [10.2, 11.8], [6, 11.8], [4.6, 11.3], [3.8, 10.2], [-1.8, 10.2]], 4.2, { bev: 0.4 }); // prettier-ignore
    K.xs('dark', [[-2.06, 9.8], [2.06, 9.8], [2.06, 10.36], [-2.06, 10.36]], -1.9, 3, { bev: 0.08 }); // prettier-ignore
    for (const x of [-2.1, 2.1]) K.ex('sub', [[-1.2, 9.5], [5.2, 9.5], [4.6, 10.9], [3, 12.6], [2.2, 13.95], [-1.9, 13.95], [-1.6, 12.8]], 0.28, { x, bev: 0.12 }); // prettier-ignore
    K.xs('sub', [[-2.24, 13.72], [2.24, 13.72], [2, 14.04], [-2, 14.04]], -1.9, 2.2, { bev: 0.08 }); // prettier-ignore
    for (const s of [-1, 1]) K.xs('rub', s < 0 ? [[-1.99, 13.44], [-1.69, 13.74], [-1.99, 13.74]] : [[1.99, 13.44], [1.99, 13.74], [1.69, 13.74]], -1.6, 2, { bev: 0.02 }); // prettier-ignore
    K.bx('acc', -0.9, 4.4, 9.9, 10.15, 4.56, { bev: 0.04 });
    for (const f of [7.2, 8.8]) K.pin('acc', 0.42, f, 10.7, 4.4);
    K.vitre('oeil', -1.35, 1.98, 10.38, 13.72);
    K.ex('dark', [[34.2, 8.5], [36.8, 8.5], [36, 11.4], [35.2, 11.4]], 0.9, { bev: 0.1 }); // prettier-ignore
    // tube et crosse réglable
    K.la('dark', [[-19, 0], [-19, 1.4], [-10, 1.4], [-9.8, 1.75], [-8.8, 1.75]], 5);
    for (const f of [-11.6, -13.2, -14.8]) K.bx('steel', f, f + 0.5, 3.5, 3.8, 0.7, { bev: 0.05 });
    K.ex('skin', [[-12.6, 7.1], [-12.4, 3.2], [-14.8, 2.6], [-20.5, -0.6], [-24.8, -3.9], [-27.2, -4.2], [-27.2, 7.4], [-25.6, 7.9], [-14, 7.6]], 3.5, { holes: [[[-17.4, 2.7], [-24.2, -1.2], [-24.2, 2.7]]], bev: 0.6 }); // prettier-ignore
    K.ex('sub', [[-13.6, 7.4], [-24.8, 7.6], [-24.4, 8.4], [-14.4, 8.2]], 2.9, { bev: 0.35 }); // appui-joue
    K.ex('rub', [[-27, -4.6], [-28.7, -4.2], [-29.1, 1.6], [-29, 7], [-27, 7.9]], 3.9, { bev: 0.5 }); // prettier-ignore
    for (let y = -3; y < 7; y += 1.5) K.bx('dark', -29.16, -28.7, y, y + 0.5, 3.4, { bev: 0.05 });
    K.pin('steel', 0.5, -24.9, 0.6, 3.7);
    detente(K, 3.6);
    K.in('slide'); // culasse et levier
    K.bx('steel', 0.4, 8.4, 4.1, 6.2, 0.5, { x: 1.4, bev: 0.14 });
    K.bx('dark', 5.4, 7.9, 4.6, 5.2, 0.1, { x: 1.68, bev: 0.02 });
    K.bx('gold', 6, 7.8, 5.35, 5.8, 0.1, { x: 1.67, bev: 0.02 });
    K.bx('steel', 3.8, 6.2, 5.85, 6.35, 1.2, { x: -2.1, bev: 0.12 });
    K.ex('dark', [[3.4, 5.5], [5.4, 5.6], [6.4, 6.1], [5.4, 6.7], [3.4, 6.7]], 1.4, { x: -2.85, bev: 0.35 }); // prettier-ignore
    K.in('mag');
    K.ex('sub', [[-2.9, 3.4], [2.7, 3.4], [3.3, -2.6], [4.4, -7], [5.4, -10.4], [4.8, -11.2], [-0.6, -11.9], [-1.2, -11], [-2.2, -6.4], [-2.7, -2.6]], 2.6, { bev: 0.35 }); // prettier-ignore
    K.ex('acc', [[-1.1, -10.6], [5.1, -10], [5, -11.6], [4.4, -12], [-0.7, -12.6], [-1.2, -12]], 3, { bev: 0.3 }); // prettier-ignore
    for (const y of [-1.4, -3.6, -5.8, -8]) K.ex('dark', [[-2 - y * 0.09, y], [2.8 - y * 0.2, y + 0.45], [2.85 - y * 0.2, y - 0.05], [-1.95 - y * 0.09, y - 0.5]], 2.72, { bev: 0.04 }); // prettier-ignore
    K.la('gold', [[-2.2, 0.52], [1, 0.52], [1.6, 0.34], [2.4, 0]], 3.6, { n: 10 });
    return { muzzle: -0.66, fore: -0.225, fy: 0.017, my: 0.05, mag0: [-0.035, -0.076], magB: [0, -0.12, -0.022], port: [0.026, 0.052, -0.045], course: 0.052 };
  },
  pompe(K) {
    // boîtier arrondi, fenêtre d'éjection à droite, culasse visible
    K.xs('dark', [[-1.3, 1], [1.3, 1], [1.3, 7.2], [-1.3, 7.2]], -7, 12.6, { bev: 0.05 }); // prettier-ignore
    const flanc = [[-8.6, 2], [-7.6, 0.8], [-3, 0.5], [5.4, 0.3], [13, 1.2], [13, 6.6], [-6.6, 6.6], [-8.6, 5.4]]; // prettier-ignore
    K.ex('skin', flanc, 0.95, { x: 1.72, bev: 0.18, holes: [[[0.4, 3.7], [8.6, 3.7], [8.6, 5.7], [0.4, 5.7]]] }); // prettier-ignore
    K.ex('skin', flanc, 0.95, { x: -1.72, bev: 0.18 });
    K.xs('skin', [[-2.15, 6.2], [2.15, 6.2], [1.7, 7.2], [0.8, 7.9], [-0.8, 7.9], [-1.7, 7.2]], -6.8, 13, { bev: 0.16 }); // prettier-ignore
    K.xs('skin', [[-2.1, 0.4], [2.1, 0.4], [2.1, 1.2], [-2.1, 1.2]], -5, 2.6, { bev: 0.1 }); // prettier-ignore
    K.xs('skin', [[-2.1, 0.7], [2.1, 0.7], [2.1, 1.4], [-2.1, 1.4]], 11, 13, { bev: 0.1 }); // prettier-ignore
    K.bx('steel', 3.4, 10.6, 1.1, 1.5, 2.2, { bev: 0.08 }); // élévateur, sous la trappe
    for (const f of [-5.6, -4.8, -4]) K.bx('dark', f, f + 0.3, 1.6, 5.6, 4.47, { bev: 0.02 });
    grip(K, 'sub');
    guard(K, 0.6, 5.4);
    K.pin('acc', 0.5, 6.4, 0.9, 4);
    K.vis(-2, 2.2, 2.2, 0.42);
    K.vis(10.4, 2.4, 2.2, 0.42);
    // visée : œilleton à l'arrière, plot clair à l'avant
    rail(K, -5.6, 11, 7.9, 1.8);
    K.la('dark', [[-4, 0.95], [-4, 1.35], [-3.1, 1.35], [-3.1, 0.95], [-4, 0.95]], 10.45);
    K.bx('dark', -4.6, -2.4, 8.5, 9.3, 1.5, { bev: 0.15 });
    for (const x of [-1.05, 1.05]) K.ex('dark', [[-4.8, 8.6], [-2.2, 8.6], [-2.8, 10.6], [-4.2, 10.6]], 0.35, { x: x * 1.45, bev: 0.1 }); // prettier-ignore
    // canon, carénage percé, bouche crantée, tube à cartouches
    K.la('dark', [[12, 1.35], [57.5, 1.3], [58, 1.65], [62.6, 1.65], [63.2, 1.45], [63.2, 0.95], [61, 0.9], [61, 0]], 5.9);
    K.la('dark', [[61.1, 0.95], [61, 0]], 5.9);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      K.bx('steel', 59, 61.8, 5.9 + Math.sin(a) * 1.62 - 0.12, 5.9 + Math.sin(a) * 1.62 + 0.12, 0.24, { x: Math.cos(a) * 1.62, bev: 0.03 });
    }
    K.xs('sub', [[-1.75, 5.6], [-1.45, 5.6], [-1.2, 7], [0, 7.5], [1.2, 7], [1.45, 5.6], [1.75, 5.6], [1.5, 7.2], [0, 7.95], [-1.5, 7.2]], 14, 40, { bev: 0.05 }); // prettier-ignore
    for (let f = 16; f < 38; f += 3.6) for (const s of [-1, 1]) K.pin('dark', 0.55, f, 6.6, 0.12, { x: s * 1.56 }); // prettier-ignore
    K.la('sub', [[12, 1.45], [51.6, 1.45]], 2.7);
    K.la('steel', [[51, 1.45], [51.2, 1.7], [53, 1.7], [53.6, 1.2], [53.6, 0]], 2.7);
    K.ex('dark', [[46.6, 1], [49.6, 1], [49.6, 7.7], [46.6, 7.7]], 3.6, { bev: 0.6 }); // prettier-ignore
    K.vis(48.1, 4.3, 1.8, 0.4);
    K.ex('dark', [[56.4, 7.1], [59.6, 7.1], [58.6, 10.1], [57.8, 10.1]], 0.7, { bev: 0.1 }); // prettier-ignore
    K.ball('acc', 0.42, 57.9, 10.35, 0);
    // crosse : plaque de couche en caoutchouc, cartouchière sur le flanc
    K.ex('skin', [[-8, 6.6], [-8, 1.6], [-13, 1.1], [-18, -1.4], [-24.6, -4.6], [-27.2, -4.8], [-27.2, 6.2], [-24.6, 6.9], [-13, 6.9]], 3.6, { bev: 1 }); // prettier-ignore
    K.ex('sub', [[-13, 6.6], [-25, 6.6], [-24.2, 7.7], [-14, 7.7]], 2.8, { bev: 0.45 }); // prettier-ignore
    K.ex('rub', [[-27, -5.1], [-28.9, -4.7], [-29.3, 0.6], [-29.1, 6], [-27, 6.7]], 4, { bev: 0.6 }); // prettier-ignore
    for (let y = -3.6; y < 5.6; y += 1.5) K.bx('dark', -29.3, -28.9, y, y + 0.5, 3.4, { bev: 0.05 });
    K.ex('rub', [[-23.6, -0.4], [-12.4, 2.4], [-12.4, 5.4], [-23.6, 4.6]], 0.6, { x: -1.95, bev: 0.1 }); // prettier-ignore
    for (let i = 0; i < 5; i++) {
      K.pin('acc', 0.88, -13.6 - i * 2.15, 3.9 - i * 0.3, 3.9, { x: -2.85, up: true });
      K.pin('gold', 0.94, -13.6 - i * 2.15, 1.75 - i * 0.3, 0.8, { x: -2.85, up: true });
    }
    detente(K, 3.7);
    K.in('slide');
    K.bx('steel', 0.2, 8.8, 3.7, 5.8, 0.5, { x: 1.42, bev: 0.16 });
    K.bx('dark', 1, 2.6, 4.4, 5.6, 0.1, { x: 1.7, bev: 0.02 });
    K.bx('dark', 6.2, 8.6, 4.8, 5.3, 0.1, { x: 1.7, bev: 0.02 });
    K.in('pump');
    const fu = [[-2.3, 0.6], [-1.5, -0.5], [1.5, -0.5], [2.3, 0.6], [2.3, 3.6], [1.75, 4.6], [-1.75, 4.6], [-2.3, 3.6]]; // prettier-ignore
    K.xs('sub', fu, 20, 37.2, { bev: 0.5 });
    for (let i = 0; i < 7; i++) K.xs('rub', fu.map(([x, y]) => [x * 1.07, 2.05 + (y - 2.05) * 1.07]), 21.6 + i * 2, 22.7 + i * 2, { bev: 0.18 }); // prettier-ignore
    for (const x of [-1.9, 1.9]) K.bx('steel', 9, 20.4, 2.4, 3.1, 0.3, { x, bev: 0.05 }); // tringles
    K.in('mag'); // cartouche tenue pendant la recharge
    K.la('acc', [[-1.4, 0.9], [3.6, 0.9], [3.8, 0.6], [3.8, 0]], 0, { n: 16 });
    K.la('gold', [[-2.6, 0], [-2.6, 1], [-2.3, 1], [-2.3, 0.94], [-1.3, 0.94]], 0, { n: 16 });
    return { muzzle: -0.63, fore: -0.285, fy: -0.007, my: 0.059, mag0: [-0.02, -0.07], port: [0.026, 0.05, -0.045], course: 0.075 };
  },
  sniper(K) {
    // châssis long, évidé sous le canon
    K.ex('skin', [[-8.4, 0.8], [-8.4, 4.1], [19, 4.4], [41.6, 3.8], [44, 2.6], [43.4, 1], [40, 0], [20, -1.4], [12, -2], [8.4, -2], [5.4, -0.4], [-4, -0.2]], 4.3, { holes: [21, 27, 33].map((f) => [[f, 0.4], [f + 3.6, 0.7], [f + 4.4, 2.8], [f + 0.8, 2.7]]), bev: 0.75 }); // prettier-ignore
    for (const s of [-1, 1]) K.ex('sub', [[6, 1.4], [18, 1.6], [18.6, 3.2], [6.6, 3]], 0.16, { x: s * 2.16, bev: 0.05 }); // prettier-ignore
    K.bx('acc', 40.4, 42.2, 1.4, 3, 4.36, { bev: 0.05 });
    // boîtier rond, fenêtre à droite : la culasse coulisse dedans
    K.la('steel', [[-9, 0], [-9, 1.7], [-8.6, 1.95], [0.8, 1.95], [0.8, 1.2]], 5.3);
    K.la('steel', [[10.4, 1.2], [10.4, 1.95], [16.8, 1.95], [17.2, 1.7], [17.2, 1.2]], 5.3);
    K.xs('steel', [[-1.9, 4.2], [-0.4, 3.6], [0.4, 3.6], [0.4, 4], [-1.2, 5], [-1, 6.4], [0.3, 7], [0.2, 7.25], [-1.2, 6.8], [-1.95, 5.6]], 0.6, 10.6, { bev: 0.03 }); // prettier-ignore
    K.la('dark', [[0.6, 0.9], [10.6, 0.9]], 5.3);
    grip(K, 'sub');
    guard(K, 0.8, 5.6);
    K.vis(-5.8, 2, 2.16, 0.45);
    K.vis(13, 0.4, 2.16, 0.45);
    // canon cannelé, frein de bouche à deux chambres
    K.la('dark', [[17, 1.4], [40, 1.25], [89, 0.95]], 5.2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      K.bx('steel', 45, 82, 5.2 + Math.sin(a) * 1.04 - 0.08, 5.2 + Math.sin(a) * 1.04 + 0.08, 0.18, { x: Math.cos(a) * 1.04, bev: 0.02 });
    }
    K.la('sub', [[88, 1], [88.6, 1.6], [90.6, 1.6], [91, 1.2], [91.3, 1.2]], 5.2);
    K.ex('sub', [[91, 3.5], [92.6, 3.3], [93.4, 7.1], [91.4, 6.9]], 3.9, { bev: 0.4 }); // prettier-ignore
    K.ex('sub', [[94.4, 3.4], [96, 3.3], [96.9, 7.1], [94.9, 7]], 3.9, { bev: 0.4 }); // prettier-ignore
    K.la('sub', [[90, 1.05], [98.4, 1.05], [99, 1.3], [99, 0.6], [97, 0.55], [97, 0]], 5.2);
    K.la('dark', [[97.1, 0.6], [97, 0]], 5.2);
    // lunette : tube, bagues, tourelles crantées, verres
    rail(K, -6, 20, 7.1, 2);
    for (const f of [1.2, 13.6]) {
      K.ex('dark', [[f, 7.5], [f + 2.6, 7.5], [f + 2.6, 13], [f, 13]], 3.6, { bev: 0.6 }); // prettier-ignore
      for (const s of [-1, 1]) K.pin('steel', 0.35, f + 1.3, 9, 0.2, { x: s * 1.85 });
    }
    K.la('sub', [[-8, 1.75], [-8.2, 2.05], [-7.8, 2.2], [-4, 2.1], [-2, 1.6], [18.6, 1.6], [22.4, 2.55], [23, 2.65], [30, 2.65], [30.4, 2.5], [30.2, 2.25]], 11.2, { n: 26 }); // prettier-ignore
    K.la('rub', [[-6.8, 2.22], [-6.6, 2.36], [-4.4, 2.32], [-4.2, 2.1]], 11.2, { n: 26 });
    K.la('skin', [[26, 2.66], [26.2, 2.78], [28.8, 2.78], [29, 2.66]], 11.2, { n: 26 });
    K.cy('lens', 2.25, 30, 30.1, 11.2);
    K.cy('lens', 1.72, -8.06, -8, 11.2);
    K.pin('dark', 1.15, 8.6, 13.3, 1.9, { up: true });
    K.pin('dark', 1.05, 8.6, 11.2, 1.9, { x: 2.1 });
    K.pin('acc', 1.2, 8.6, 13.9, 0.35, { up: true });
    for (let i = 0; i < 10; i++) K.bx('steel', 8.6 + Math.cos(i * 0.628) * 1.12 - 0.07, 8.6 + Math.cos(i * 0.628) * 1.12 + 0.07, 12.9, 13.6, 0.14, { x: Math.sin(i * 0.628) * 1.12, bev: 0.02 }); // prettier-ignore
    // crosse percée, appui-joue réglable, talon
    K.ex('skin', [[-8, 4.9], [-8, 0.6], [-14, 0.2], [-20, -2.6], [-28, -5.8], [-30.4, -6], [-30.4, 6.6], [-27.6, 7.2], [-14.6, 7.2], [-12, 5]], 3.6, { holes: [[[-15, 4.4], [-26, 4.4], [-26, -1.8], [-16.4, 1.8]]], bev: 0.75 }); // prettier-ignore
    for (const f of [-17, -23]) K.pin('steel', 0.45, f, 7.4, 1.6, { up: true });
    K.ex('sub', [[-25.8, 7.4], [-14.6, 7.4], [-15.6, 9.2], [-25, 9.2]], 3.4, { bev: 0.8 }); // prettier-ignore
    K.ex('rub', [[-30.2, -6.4], [-32.2, -6], [-32.7, 0.6], [-32.4, 6.3], [-30.2, 7.1]], 4, { bev: 0.6 }); // prettier-ignore
    for (let y = -5; y < 6; y += 1.5) K.bx('dark', -32.7, -32.2, y, y + 0.5, 3.4, { bev: 0.05 });
    // bipied replié
    K.ex('dark', [[40.6, 0.6], [43.4, 0.9], [43, -1.1], [41, -1.1]], 3, { bev: 0.3 }); // prettier-ignore
    for (const x of [-1.75, 1.75]) {
      K.la('dark', [[23.6, 0.45], [34, 0.45], [34.2, 0.62], [42, 0.62]], -0.9, { x, n: 12 });
      K.ball('rub', 0.8, 23.8, -0.9, x);
    }
    detente(K, 3.9, 0.2, 'acc');
    K.in('bolt'); // origine : l'axe du boîtier
    K.la('steel', [[-13.5, 0], [-13.5, 0.75], [-12.6, 1.1], [-9, 1.1], [-8.8, 0.95], [6.2, 0.95], [6.4, 0]], 0);
    for (let i = 0; i < 3; i++) K.pin('dark', 0.16, -1 + i * 2.2, 0.55, 1.7);
    K.ex('steel', [[-8.6, -0.5], [-7, -0.5], [-7, 0.5], [-8.6, 0.5]], 3.4, { x: 1.7, bev: 0.2 }); // prettier-ignore
    K.la('steel', [[-8.3, 0.42], [-7.3, 0.42]], 0, { x: 3.6, n: 10 });
    K.ball('sub', 1.15, -8, -0.3, 4.4);
    return { muzzle: -0.99, fore: -0.3, fy: -0.004, my: 0.052, bolt0: [0.053, 0], port: [0.026, 0.056, -0.05] };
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
      m.castShadow = s !== 'oeil' && s !== 'verre';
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
  if (id === 'pompe') u.mag.visible = false; // la cartouche n'apparaît que dans la main, pendant la recharge
  return g;
}
// change la finition sans reconstruire l'arme
export function paintGun(g, id, fin) {
  if (g.userData.fin === fin) return;
  g.userData.fin = fin;
  const M = finishMats(id, fin);
  g.traverse((o) => o.isMesh && (o.material = M[o.userData.slot]));
}
