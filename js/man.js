// Mannequin animé sans aucun clip : chaque état calcule une pose (bassin, buste, pieds, mains),
// puis la cinématique inverse place coudes et genoux. Les transitions gardent l'élan par inertialisation.
import * as THREE from 'three';
import { groundAt } from './level.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  cl = (x, a, b) => Math.max(a, Math.min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  sm = (t) => {
    t = cl(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
const fwd = (y) => V(-Math.sin(y), 0, -Math.cos(y)),
  rgt = (y) => V(Math.cos(y), 0, -Math.sin(y)),
  yawOf = (v) => Math.atan2(-v.x, -v.z);
const _x = V(),
  _y = V(),
  _z = V(),
  _m = new THREE.Matrix4();
// quaternion dont +Y suit « up » et -Z suit « front »
function qUF(up, front, out = new THREE.Quaternion()) {
  _y.copy(up).normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(_y.y, _y.z, _y.x).addScaledVector(_y, -(_y.y * _y.x + _y.z * _y.y + _y.x * _y.z));
  _z.normalize().negate();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
export const LEN = { pelvis: 0.15, spine: 0.14, chest: 0.34, head: 0.24, ua: 0.28, fa: 0.25, th: 0.44, sh: 0.43 };
const BONES = [
  'pelvis',
  'spine',
  'chest',
  'head',
  'uaL',
  'uaR',
  'faL',
  'faR',
  'haL',
  'haR',
  'thL',
  'thR',
  'shL',
  'shR',
  'ftL',
  'ftR',
];

// --- modèles
const SPH = new THREE.SphereGeometry(1, 20, 14),
  cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
export function makeGun(id) {
  const g = new THREE.Group(),
    d = new THREE.MeshStandardMaterial({ color: '#1b3f6b', roughness: 0.2, metalness: 0.55 }),
    w = new THREE.MeshStandardMaterial({
      color: id === 'pompe' ? '#ffd24a' : id === 'sniper' ? '#8fe04a' : '#f4fbff',
      roughness: 0.22,
      metalness: 0.05,
    });
  const b = (x, y, z, sx, sy, sz, m = d) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    q.position.set(x, y, z);
    q.castShadow = true;
    g.add(q);
    return q;
  };
  if (id === 'pistolet') {
    // pistolet à carcasse polymère : culasse carrée, poignée inclinée, pas de chien
    const sm = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness }),
      steel = sm('#2a2f36', 0.34, 0.6),
      poly = sm('#15181c', 0.62, 0.05),
      bare = sm('#b9c2ca', 0.28, 0.8),
      dot = sm('#ffffff', 0.4, 0);
    const into = (p, ...q) => q.forEach((o) => p.add(o)),
      sl = new THREE.Group(),
      mg = new THREE.Group();
    into(
      sl,
      b(0, 0.05, -0.07, 0.032, 0.038, 0.232, steel),
      b(0, 0.071, -0.07, 0.022, 0.006, 0.228, steel),
      b(0.009, 0.0615, -0.06, 0.016, 0.02, 0.052, bare),
      b(0, 0.078, -0.172, 0.006, 0.009, 0.008, steel),
      b(0, 0.0795, -0.1675, 0.004, 0.004, 0.002, dot),
      b(0, 0.078, 0.032, 0.024, 0.009, 0.01, steel),
      b(-0.008, 0.079, 0.0375, 0.004, 0.004, 0.002, dot),
      b(0.008, 0.079, 0.0375, 0.004, 0.004, 0.002, dot),
    );
    for (let i = 0; i < 6; i++) into(sl, b(0, 0.05, 0.034 - i * 0.008, 0.0335, 0.03, 0.0025, poly));
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 14), bare);
    c.rotation.x = Math.PI / 2;
    c.position.set(0, 0.053, -0.181);
    b(0, 0.022, -0.072, 0.03, 0.02, 0.215, poly);
    b(0, 0.013, -0.145, 0.031, 0.004, 0.01, steel);
    b(0, -0.026, -0.052, 0.014, 0.006, 0.066, poly);
    b(0, -0.006, -0.083, 0.014, 0.042, 0.007, poly).rotation.x = -0.12;
    b(0, -0.004, -0.046, 0.007, 0.026, 0.007, steel).rotation.x = 0.25;
    b(0, -0.042, 0.02, 0.031, 0.128, 0.052, poly).rotation.x = -0.34;
    b(0, 0.018, 0.048, 0.026, 0.012, 0.03, poly);
    into(mg, b(0, 0.02, 0, 0.02, 0.13, 0.036, steel), b(0, -0.058, 0.001, 0.034, 0.014, 0.06, poly));
    mg.rotation.x = -0.34;
    mg.position.set(0, -0.05, 0.023);
    into(g, sl, mg, c);
    g.userData = { muzzle: -0.2, fore: null, my: 0.053, slide: sl, mag: mg };
  } else if (id === 'fusil') {
    b(0, 0.04, -0.14, 0.045, 0.075, 0.4);
    b(0, 0.045, -0.42, 0.036, 0.045, 0.2, w);
    b(0, 0.05, -0.58, 0.018, 0.018, 0.16);
    b(0, -0.05, 0.01, 0.035, 0.12, 0.05, w).rotation.x = -0.25;
    const m = b(0, -0.07, -0.16, 0.03, 0.17, 0.06);
    m.rotation.x = -0.15;
    b(0, 0.02, 0.17, 0.035, 0.09, 0.2, w);
    b(0, 0.1, -0.12, 0.02, 0.03, 0.16);
    g.userData = { muzzle: -0.66, fore: -0.36, my: 0.05, mag: m };
  } else if (id === 'sniper') {
    b(0, 0.035, -0.12, 0.042, 0.06, 0.36);
    b(0, 0.05, -0.62, 0.022, 0.022, 0.7);
    b(0, 0.05, -0.95, 0.034, 0.034, 0.07);
    b(0, 0.015, -0.34, 0.044, 0.045, 0.34, w);
    b(0, -0.045, 0.02, 0.035, 0.11, 0.05, w).rotation.x = -0.4;
    b(0, 0.015, 0.2, 0.04, 0.1, 0.28, w);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.27, 14), d);
    t.rotation.x = Math.PI / 2;
    t.position.set(0, 0.112, -0.1);
    t.castShadow = true;
    g.add(t);
    b(0, 0.08, -0.04, 0.014, 0.03, 0.02);
    b(0, 0.08, -0.17, 0.014, 0.03, 0.02);
    const k = new THREE.Mesh(
      new THREE.CircleGeometry(0.019, 14),
      new THREE.MeshStandardMaterial({ color: '#7fd4ff', roughness: 0.05, metalness: 0.4, emissive: '#2a6f95' }),
    );
    k.rotation.y = Math.PI;
    k.position.set(0, 0.112, -0.2365);
    g.add(k);
    g.userData = { muzzle: -0.99, fore: -0.38, my: 0.05, bolt: b(0.04, 0.05, 0.02, 0.05, 0.016, 0.016) };
  } else {
    b(0, 0.04, -0.1, 0.045, 0.07, 0.3);
    b(0, 0.055, -0.42, 0.026, 0.026, 0.42);
    b(0, 0.02, -0.36, 0.042, 0.045, 0.2, w);
    b(0, -0.045, 0.02, 0.035, 0.11, 0.05, w).rotation.x = -0.4;
    b(0, 0.01, 0.17, 0.038, 0.085, 0.22, w);
    g.userData = { muzzle: -0.63, fore: -0.34, my: 0.055 };
  }
  return g;
}
/* Personnage laqué : formes pleines et galbées, casque à visière de verre, anneaux lumineux.
   Les proportions suivent la zone touchée par les balles (hitSpheres) : changer l'allure ne change pas le jeu. */
const lathe = (...p) =>
    new THREE.LatheGeometry(
      p.map(([r, y]) => new THREE.Vector2(r, y)),
      24,
    ),
  SHAPE = {
    chest: lathe([0, -0.07], [0.11, -0.055], [0.142, 0], [0.168, 0.09], [0.192, 0.18], [0.192, 0.25], [0.15, 0.315], [0.07, 0.35], [0, 0.355]),
    belly: lathe([0, -0.07], [0.12, -0.055], [0.134, 0], [0.126, 0.07], [0.134, 0.15], [0.1, 0.19], [0, 0.2]),
    ua: lathe([0, -0.074], [0.045, -0.06], [0.071, -0.015], [0.072, 0.04], [0.06, 0.14], [0.05, 0.24], [0.03, 0.285], [0, 0.29]),
    fa: lathe([0, -0.052], [0.035, -0.04], [0.051, 0], [0.054, 0.07], [0.047, 0.16], [0.041, 0.21], [0, 0.235]),
    th: lathe([0, -0.088], [0.055, -0.072], [0.084, -0.02], [0.089, 0.06], [0.082, 0.17], [0.068, 0.29], [0.06, 0.38], [0.035, 0.44], [0, 0.45]),
    sh: lathe([0, -0.062], [0.042, -0.048], [0.06, 0], [0.067, 0.08], [0.062, 0.17], [0.049, 0.28], [0.045, 0.35], [0, 0.385]),
  }, // prettier-ignore
  RING = new THREE.TorusGeometry(1, 0.16, 10, 32);
// lueur de bord, comme une matière translucide éclairée par derrière
const rim = (m, k = 0.5) => {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {float f=1.-abs(dot(normalize(normal),normalize(vViewPosition)));totalEmissiveRadiance+=(diffuseColor.rgb*.75+.1)*pow(f,2.6)*${k.toFixed(2)};}`,
    );
  };
  m.customProgramCacheKey = () => 'rim' + k;
  return m;
};
export function makeMan(
  scene,
  { shell = '#2f9df0', sub = '#ffffff', accent = '#19c3e6', coat = null, head = null, hc = '#ffffff', metal = 0.04 } = {},
) {
  const gloss = (color, o = {}) => rim(new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 0.04, clearcoat: 1, clearcoatRoughness: 0.04, ...o })),
    A = gloss(shell, { metalness: metal, roughness: metal > 0.5 ? 0.12 : 0.22 }),
    S = gloss(sub),
    CT = coat ? gloss(coat, { roughness: 0.4 }) : A,
    G = new THREE.MeshPhysicalMaterial({ color: '#0a2c63', roughness: 0.03, metalness: 0.35, clearcoat: 1 }),
    K = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.2, emissive: accent, emissiveIntensity: 0.55 }); // prettier-ignore
  const b = {},
    root = new THREE.Group();
  scene.add(root);
  for (const n of BONES) {
    b[n] = new THREE.Group();
    root.add(b[n]);
  }
  const add = (n, g, m, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const q = new THREE.Mesh(g, m);
      q.position.set(x, y, z);
      q.scale.set(sx, sy, sz);
      q.castShadow = true;
      q.receiveShadow = true;
      b[n].add(q);
      return q;
    },
    ring = (n, y, r, m = K, sz = 1, t = 1) => {
      const q = add(n, RING, m, 0, y, 0, r, r * sz, r * t);
      q.rotation.x = Math.PI / 2;
      return q;
    };
  add('pelvis', SPH, A, 0, 0.005, 0, 0.162, 0.125, 0.128);
  ring('pelvis', 0.095, 0.138, K, 0.78, 0.7);
  add('spine', SHAPE.belly, S, 0, 0.03, 0, 1, 1, 0.76);
  add('chest', SHAPE.chest, CT, 0, 0, 0, 1, 1, 0.7);
  ring('chest', -0.028, 0.134, S, 0.72, 0.9); // couture nette entre buste et taille
  add('chest', SPH, CT, 0, 0.215, 0, 0.212, 0.115, 0.13);
  add('chest', new THREE.CylinderGeometry(0.044, 0.054, 0.12, 18), S, 0, 0.35, 0);
  // pastille lumineuse sur la poitrine, cerclée de blanc
  add('chest', SPH, K, 0, 0.165, -0.122, 0.034, 0.034, 0.016);
  add('chest', RING, coat || sub !== '#ffffff' ? S : A, 0, 0.165, -0.12, 0.042, 0.042, 0.05);
  if (coat) add('spine', new THREE.CylinderGeometry(0.152, 0.168, 0.22, 24), CT, 0, 0.05, 0.004, 1, 1, 0.82);
  else
    for (const x of [-0.06, 0.06]) {
      add('chest', cap(0.046, 0.13), S, x, 0.16, 0.128); // deux cartouches d'air dans le dos
      add('chest', SPH, K, x, 0.262, 0.128, 0.026, 0.02, 0.026);
    }
  add('head', SPH, A, 0, 0.12, 0, 0.101, 0.135, 0.118);
  add('head', SPH, G, 0, 0.122, -0.026, 0.092, 0.08, 0.101);
  for (const x of [-0.033, 0.033]) add('head', SPH, K, x, 0.128, -0.116, 0.011, 0.023, 0.012);
  for (const x of [-1, 1]) {
    add('head', new THREE.CylinderGeometry(0.036, 0.036, 0.02, 22), S, x * 0.1, 0.12, 0.012).rotation.z = Math.PI / 2;
    add('head', new THREE.CylinderGeometry(0.02, 0.02, 0.026, 18), K, x * 0.1, 0.12, 0.012).rotation.z = Math.PI / 2;
  }
  if (head) {
    // couvre-chef : simple décor, il ne compte pas dans la zone touchée
    const H = gloss(hc),
      cy = (a, b_, h) => new THREE.CylinderGeometry(a, b_, h, 28);
    if (head === 'casque') {
      const q = add('head', new THREE.TorusGeometry(0.122, 0.013, 10, 30, Math.PI), H, 0, 0.14, 0.012, 1, 1.08, 1.6);
      q.rotation.y = 0;
      for (const x of [-1, 1]) add('head', cy(0.05, 0.05, 0.04), H, x * 0.112, 0.12, 0.012).rotation.z = Math.PI / 2;
    } else if (head === 'halo') {
      const q = add(
        'head',
        RING,
        new THREE.MeshStandardMaterial({ color: hc, emissive: hc, emissiveIntensity: 0.7, roughness: 0.1 }),
        0,
        0.315,
        0.01,
        0.085,
        0.085,
        0.07,
      );
      q.rotation.x = Math.PI / 2 - 0.14;
    } else if (head === 'aileron') add('head', SPH, H, 0, 0.215, 0.035, 0.016, 0.085, 0.115).rotation.x = -0.3;
    else if (head === 'casquette') {
      add('head', SPH, H, 0, 0.168, 0.006, 0.107, 0.095, 0.124);
      add('head', SPH, H, 0, 0.185, -0.13, 0.078, 0.01, 0.085).rotation.x = 0.12;
    } else if (head === 'chapeau') {
      add('head', cy(0.172, 0.178, 0.012), H, 0, 0.19, 0, 1, 1, 1.12).rotation.x = -0.06;
      add('head', SPH, H, 0, 0.21, 0.004, 0.104, 0.095, 0.116);
      add('head', cy(0.109, 0.11, 0.02), K, 0, 0.205, 0.002, 1, 1, 1.12);
    } else if (head === 'antennes')
      for (const x of [-1, 1]) {
        add('head', cap(0.006, 0.07), H, x * 0.055, 0.275, 0.02).rotation.z = -x * 0.35;
        add('head', SPH, K, x * 0.07, 0.325, 0.02, 0.02, 0.02, 0.02);
      }
  }
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? 1 : -1;
    add('ua' + s, SHAPE.ua, CT, 0, 0, 0);
    add('fa' + s, SHAPE.fa, coat ? CT : S, 0, 0, 0);
    ring('fa' + s, 0.195, 0.043, K);
    add('ha' + s, SPH, coat ? S : A, 0, 0.05, 0, 0.042, 0.06, 0.034);
    add('ha' + s, SPH, coat ? S : A, x * 0.032, 0.035, -0.012, 0.016, 0.032, 0.017);
    add('th' + s, SHAPE.th, A, 0, 0, 0);
    add('sh' + s, SHAPE.sh, S, 0, 0, 0);
    add('sh' + s, SPH, A, 0, 0.012, -0.032, 0.046, 0.06, 0.036); // genouillère
    ring('sh' + s, 0.3, 0.051, K);
    // basket : semelle claire, chausson, bout arrondi
    add('ft' + s, SPH, A, 0, -0.022, -0.01, 0.05, 0.055, 0.085);
    add('ft' + s, SPH, A, 0, -0.036, -0.12, 0.051, 0.04, 0.095);
    add('ft' + s, SPH, S, 0, -0.062, -0.07, 0.056, 0.02, 0.155);
  }
  const m = {
    root,
    b,
    A,
    K,
    t: Math.random() * 9,
    ph: 0,
    amp: 0,
    yaw: null,
    fyaw: 0,
    stepT: 1,
    key: '',
    off: {},
    out: {},
    qoff: {},
    qout: {},
    rec: 0,
    flx: 0,
    flz: 0,
    fvx: 0,
    fvz: 0,
    pv: V(),
    lean: V(),
    land: 0,
    guns: {},
    wid: '',
    hid: [],
    rag: null,
    foot: 0,
    muzzle: [V(), V()],
    gunDir: V(0, 0, -1),
    hip: 0,
  };
  if (coat) m.cloth = makeCoat(root, coat); // manteau : seules certaines tenues en ont un
  return m;
}
export function setGun(m, w) {
  if (m.wid === w.id) return;
  m.wid = w.id;
  for (const k in m.guns) m.guns[k].forEach((g) => (g.visible = false));
  if (!m.guns[w.id]) {
    m.guns[w.id] = [makeGun(w.id)];
    m.guns[w.id].forEach((g) => m.root.add(g));
  }
  m.guns[w.id].forEach((g) => (g.visible = true));
  m.gun = m.guns[w.id];
  m.short = !!w.short;
}

// --- manteau : petite grille de points à intégration de Verlet
const CX = 8,
  CY = 6;
function makeCoat(root, color) {
  const g = new THREE.BufferGeometry(),
    pos = new Float32Array(CX * CY * 3),
    idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (let y = 0; y < CY - 1; y++)
    for (let x = 0; x < CX - 1; x++) {
      if (x === 3 && y > 1) continue;
      const a = y * CX + x;
      idx.push(a, a + CX, a + 1, a + 1, a + CX, a + CX + 1);
    }
  g.setIndex(idx);
  const me = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.38, side: THREE.DoubleSide }));
  me.castShadow = true;
  me.frustumCulled = false;
  root.add(me);
  return { me, pos, p: Array.from({ length: CX * CY }, () => V()), q: Array.from({ length: CX * CY }, () => V()), init: false };
}
const _a = V(),
  _b = V();
function coatStep(m, dt, floorY, wall) {
  const c = m.cloth,
    P = m.b.pelvis,
    rest = 0.118;
  for (let x = 0; x < CX; x++) {
    const a = mix(-1.95, 1.95, x / (CX - 1));
    c.p[x]
      .set(Math.sin(a) * 0.178, 0.13, Math.cos(a) * 0.145 + 0.005)
      .applyQuaternion(P.quaternion)
      .add(P.position);
  }
  if (!c.init) {
    c.init = true;
    for (let y = 1; y < CY; y++)
      for (let x = 0; x < CX; x++) {
        const i = y * CX + x;
        c.p[i].copy(c.p[x]);
        c.p[i].y -= y * rest;
        _a.copy(c.p[x]).sub(P.position);
        _a.y = 0;
        c.p[i].addScaledVector(_a, y * 0.12);
        c.q[i].copy(c.p[i]);
      }
  }
  if (dt > 0) {
    const n = 2,
      h = dt / n,
      cols = [
        [m.b.thL, LEN.th, 0.105],
        [m.b.thR, LEN.th, 0.105],
        [m.b.shL, LEN.sh, 0.085],
        [m.b.shR, LEN.sh, 0.085],
      ];
    for (let s = 0; s < n; s++) {
      for (let i = CX; i < CX * CY; i++) {
        const p = c.p[i],
          q = c.q[i];
        _a.copy(p).sub(q).multiplyScalar(0.925);
        if (_a.length() > 0.1) _a.setLength(0.1);
        q.copy(p);
        p.add(_a);
        p.y -= 26 * h * h;
      }
      for (let k = 0; k < 4; k++) {
        for (let y = 1; y < CY; y++)
          for (let x = 0; x < CX; x++) {
            const i = y * CX + x,
              p = c.p[i],
              u = c.p[i - CX];
            _a.copy(p).sub(u);
            let l = _a.length() || 1e-4;
            const e = (l - rest) / l;
            if (y === 1) p.addScaledVector(_a, -e);
            else {
              p.addScaledVector(_a, -e * 0.5);
              u.addScaledVector(_a, e * 0.5);
            }
            if (x && !(x === 4 && y > 1)) {
              const w = c.p[i - 1],
                wr = 0.085 + y * 0.02;
              _a.copy(p).sub(w);
              l = _a.length() || 1e-4;
              if (l > wr) {
                const f = ((l - wr) / l) * 0.5;
                p.addScaledVector(_a, -f);
                w.addScaledVector(_a, f);
              }
            }
          }
        for (const [bn, L, r] of cols) {
          _b.set(0, L, 0).applyQuaternion(bn.quaternion);
          for (let i = CX; i < CX * CY; i++) {
            const p = c.p[i];
            _a.copy(p).sub(bn.position);
            const t = cl(_a.dot(_b) / (L * L), 0, 1);
            _a.addScaledVector(_b, -t);
            const l = _a.length();
            if (l < r && l > 1e-4) p.addScaledVector(_a, (r - l) / l);
          }
        }
        for (let i = CX; i < CX * CY; i++) if (c.p[i].y < floorY + 0.02) c.p[i].y = floorY + 0.02;
        if (wall)
          for (let i = CX; i < CX * CY; i++) {
            const q = c.p[i],
              e = wall.x * q.x + wall.z * q.z - wall.k;
            if (e < 0.02) {
              q.x += wall.x * (0.02 - e);
              q.z += wall.z * (0.02 - e);
            }
          }
      }
    }
  }
  for (let i = 0; i < CX * CY; i++) c.p[i].toArray(c.pos, i * 3);
  c.me.geometry.attributes.position.needsUpdate = true;
  c.me.geometry.computeVertexNormals();
}

// --- os et cinématique inverse
function bone(g, a, dir, front) {
  g.position.copy(a);
  qUF(dir, front, g.quaternion);
}
const _d = V(),
  _p = V(),
  _e = V();
function limb(u, l, a, end, l1, l2, pole) {
  _d.copy(end).sub(a);
  let d = _d.length();
  const mx = (l1 + l2) * 0.9985;
  _d.normalize();
  if (d > mx) {
    d = mx;
    end.copy(a).addScaledVector(_d, d);
  }
  d = Math.max(d, Math.abs(l1 - l2) + 0.03);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-5) _p.set(0, 0, 1).addScaledVector(_d, -_d.z);
  _p.normalize();
  _e.copy(a).addScaledVector(_d, x).addScaledVector(_p, y);
  const f = _p.clone();
  const d1 = _e.clone().sub(a),
    d2 = end.clone().sub(_e);
  bone(u, a, d1, f);
  bone(l, _e, d2, f);
}
// Relâche l'écart entre l'ancienne et la nouvelle pose au lieu de figer le personnage pendant un fondu
function settle(m, T, dt, rate) {
  const fresh = m.key !== T.key;
  m.key = T.key;
  const k = Math.exp(-rate * dt);
  for (const n in T.v) {
    const t = T.v[n];
    if (!m.off[n]) {
      m.off[n] = V();
      m.out[n] = t.clone();
    }
    if (fresh) m.off[n].copy(m.out[n]).sub(t);
    else m.off[n].multiplyScalar(k);
    if (m.off[n].length() > 2) m.off[n].setLength(2);
    m.out[n].copy(t).add(m.off[n]);
  }
  for (const n in T.q) {
    const t = T.q[n];
    if (!m.qoff[n]) {
      m.qoff[n] = new THREE.Quaternion();
      m.qout[n] = t.clone();
    }
    if (fresh) m.qoff[n].copy(m.qout[n]).multiply(t.clone().invert());
    else m.qoff[n].slerp(ID, 1 - k);
    m.qout[n].copy(m.qoff[n]).multiply(t);
  }
}
const ID = new THREE.Quaternion();

/* s : { p, v, mode, aimYaw, pitch, combat, crouch, dd, n, side, prog, cover, blind, reload, sh, plant, air } */
// Ressort amorti : arrive vite, sans dépasser ni s'arrêter net
function ease(o, k, to, w, dt) {
  const vk = k + 'V',
    n = Math.max(1, Math.ceil(dt * 120)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    o[vk] = (o[vk] || 0) + (w * w * (to - o[k]) - 2 * w * (o[vk] || 0)) * h;
    o[k] += o[vk] * h;
  }
}
/* Canaux continus du couvert : psi (angle du corps par rapport à la paroi, 0 = face à elle), hd (main posée dessus), aw (sortie en visée),
   bw (tir à l'aveugle), mv (déplacement), ln (décalage latéral), slam (choc de l'arrivée). */
function coverState(m, s, dt, sp) {
  const c = s.cover,
    yN = Math.atan2(-c.n.x, -c.n.z),
    cs = s.cs || 1;
  let v = m.cv;
  if (!v || Math.abs(wrap(v.yN - yN)) > 0.1) {
    v = m.cv = {
      yN,
      psi: cl(wrap((m.yaw ?? yN) - yN - Math.PI), -2.4, 2.4), // il arrive face au muret et le reste : aucun demi-tour
      hd: 0,
      aw: v ? v.aw : s.combat && !s.blind ? 0.6 : 0,
      bw: 0,
      mv: cl(sp / 2, 0, 1),
      ln: 0,
      slam: 0,
      slamV: cl(m.inV || 0, 0, 8) * 1.6,
      sh: s.sh || 1,
      side: 0,
    };
  }
  v.yN = yN;
  const mv = sp > 0.5 ? 1 : 0;
  ease(v, 'mv', mv, 15, dt);
  ease(v, 'aw', s.combat && !s.blind ? 1 : 0, s.combat ? 25 : 17, dt);
  ease(v, 'bw', s.blind ? 1 : 0, s.blind ? 26 : 15, dt);
  ease(v, 'ln', s.lean || 0, 22, dt);
  ease(v, 'sh', s.sh || 1, 18, dt);
  ease(v, 'slam', 0, 11, dt);
  // le mode de sortie choisi est gardé jusqu'au retour complet, pour ne jamais se redresser en rentrant
  if (v.sw == null) v.sw = 0;
  if (s.combat && !s.blind) {
    if (v.aw < 0.15) v.sw = s.lean ? 1 : 0;
    else ease(v, 'sw', s.lean ? 1 : 0, 20, dt);
  } else v.swV = 0;
  if (Math.abs(v.ln) > 0.06) v.side = Math.sign(v.ln);
  else if (!s.lean && v.aw < 0.1) v.side = 0;
  ease(v, 'psi', -cs * (c.low ? mix(0.85, 1.2, v.mv) : mix(1.36, 1.4, v.mv)), 13, dt);
  ease(v, 'hd', s.combat || s.blind || s.reload > 0 || s.mel < 1 ? 0 : 1, 13, dt);
  v.cs = v.psi <= 0 ? 1 : -1;
  return v;
}
export function poseMan(m, s, dt) {
  if (m.rag) {
    if (m.cloth) coatStep(m, dt, groundAt(m.b.pelvis.position.x, m.b.pelvis.position.z, m.b.pelvis.position.y + 0.1));
    return;
  }
  m.t += dt;
  if (s.mode !== 'cover') m.inV = Math.hypot(s.v.x, s.v.z);
  // Dans un escalier la hauteur réelle saute de marche en marche : le corps suit la pente moyenne, les pieds les vraies marches.
  let ry = s.p.y,
    grade = 0;
  const walk = (s.mode === 'ground' || s.mode === 'cover') && s.g !== false;
  if (walk) {
    const l = Math.hypot(s.v.x, s.v.z),
      ux = l > 0.3 ? s.v.x / l : -Math.sin(m.yaw ?? s.aimYaw),
      uz = l > 0.3 ? s.v.z / l : -Math.cos(m.yaw ?? s.aimYaw),
      hs = [];
    for (let k = -3; k <= 3; k++)
      hs.push(cl(groundAt(s.p.x + ux * k * 0.15, s.p.z + uz * k * 0.15, s.p.y + 0.75), s.p.y - 0.8, s.p.y + 0.8));
    const steps = hs.slice(1).filter((h, i) => Math.abs(h - hs[i]) > 0.05 && Math.abs(h - hs[i]) < 0.42).length,
      big = hs.slice(1).some((h, i) => Math.abs(h - hs[i]) >= 0.42);
    if (steps && !big) {
      ry = hs.reduce((a, b) => a + b) / 7;
      grade = cl((hs[6] - hs[0]) / 0.9, -0.9, 0.9);
    }
  }
  if (m.ry == null || Math.abs(m.ry - s.p.y) > 0.7 || !walk)
    m.ry = walk && m.ry != null && Math.abs(m.ry - s.p.y) <= 0.7 ? m.ry : s.p.y;
  if (walk) m.ry += (ry - m.ry) * (1 - Math.exp(-30 * dt));
  m.gr = (m.gr || 0) + (grade - (m.gr || 0)) * (1 - Math.exp(-10 * dt));
  const p = V(s.p.x, walk ? m.ry : s.p.y, s.p.z),
    v = V(s.v.x, 0, s.v.z),
    sp = v.length(),
    aim = V(-Math.sin(s.aimYaw) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.aimYaw) * Math.cos(s.pitch));
  const mode = s.mode,
    sh = s.sh || 1,
    grounded = mode === 'ground' || mode === 'cover';
  // orientation : vers la visée en combat, sinon vers le déplacement. Le déplacement lui-même ne l'attend jamais.
  let want = s.combat ? s.aimYaw : sp > 0.6 ? yawOf(v) : (m.yaw ?? s.aimYaw);
  if (['dive', 'land', 'lroll', 'roll', 'slide', 'vault', 'mantle', 'wheel', 'getup'].includes(mode) && s.dd)
    want = yawOf(V(s.dd.x, 0, s.dd.z));
  // roulade vers l'arrière : on garde l'ennemi en face et on roule sur le dos
  if (mode === 'roll') {
    if (m.was !== 'roll') m.back = s.dd.x * -Math.sin(s.aimYaw) + s.dd.z * -Math.cos(s.aimYaw) < -0.5;
    if (m.back) want = wrap(want + Math.PI);
  }
  m.lt = mode === m.was ? (m.lt || 0) + dt : 0; // temps passé dans ce mouvement
  if (!['dive', 'land', 'lroll'].includes(mode)) m.pth = null;
  if (mode !== m.was) m.from = m.was;
  // réception : on sait à quelle vitesse on tombait, et sur quel pied on arrive
  if (mode === 'air' || mode === 'vault') m.vyA = s.v.y;
  else {
    if (mode === 'ground' && m.vyA < -2.5) m.land = Math.max(m.land, cl(-m.vyA / 13, 0, 1));
    if (mode === 'ground' && m.lt === 0 && sp > 2 && (m.was === 'air' || m.was === 'vault' || m.was === 'wheel'))
      m.ph = (m.was === 'vault' ? -1 : m.lead) > 0 ? 0.5 : 0;
    m.vyA = 0;
  }
  if (mode === 'air' && m.lt === 0) {
    // le pied déjà devant mène le saut ; en quittant un mur, c'est la jambe côté vide
    const d = sp > 0.5 ? v : fwd(m.yaw),
      o = m.out;
    m.jump = s.v.y > 2 ? 1 : 0;
    m.lead =
      m.was === 'wallrun' ? -m.wsd : o?.fL && o?.fR ? ((o.fR.x - o.fL.x) * d.x + (o.fR.z - o.fL.z) * d.z >= 0 ? 1 : -1) : 1;
    m.offWall = m.was === 'wallrun' && m.jump ? m.wn : null;
  }
  m.was = mode;
  // vitesse « attendue » : l'écart avec la vraie donne l'élan du départ, le freinage et l'inclinaison en virage
  m.vl ||= v.clone();
  if (mode === 'ground') m.vl.lerp(v, 1 - Math.exp(-dt / 0.27));
  else m.vl.copy(v);
  if (m.yaw == null) m.yaw = m.fyaw = want;
  const cv = mode === 'cover' ? coverState(m, s, dt, sp) : (m.cv = null);
  if (cv) m.yaw = wrap(cv.aw > 0.5 ? s.aimYaw : cv.yN + Math.PI + cv.psi);
  else m.yaw += wrap(want - m.yaw) * (1 - Math.exp(-(s.combat ? 26 : 13) * dt));
  m.yaw = wrap(m.yaw);
  // inclinaison due à l'accélération
  if (dt > 0) {
    const ac = v.clone().sub(m.pv).divideScalar(dt);
    if (ac.length() > 40) ac.setLength(40);
    m.pv.copy(v);
    m.lean.lerp(ac.multiplyScalar(0.0075), 1 - Math.exp(-9 * dt));
  }
  // encaissement des balles : ressort amorti sur le buste
  for (const a of ['x', 'z']) {
    const f = 'fl' + a,
      w = 'fv' + a;
    m[w] += (-m[f] * 160 - m[w] * 15) * dt;
    m[f] += m[w] * dt;
  }
  m.rec *= Math.exp(-13 * dt);
  m.land *= Math.exp(-8 * dt);
  m.hip *= Math.exp(-10 * dt);

  const T = {
    key: cv ? 'cover' + m.wid + (s.reload > 0 ? 'r' : '') : mode + (s.combat ? 'c' : '') + m.wid + (s.reload > 0 ? 'r' : '') + sh,
    v: {},
    q: {},
  };
  const F = fwd(m.yaw),
    Ri = rgt(m.yaw),
    L = {},
    up = UP.clone();
  let pel = V(),
    hipF = F.clone(),
    chU = UP.clone(),
    chF = F.clone(),
    kL = F.clone(),
    kR = F.clone(),
    ftL,
    ftR,
    rate = 14,
    pelUp = UP.clone(),
    legs = true,
    look = s.combat || mode === 'cover' || sp < 0.6 ? aim.clone() : F.clone().lerp(aim, 0.35);
  let footF = null,
    gp = null,
    gd = null,
    lp = null,
    lpk = 1,
    gu = UP.clone();

  // cycle de marche : pied au sol qui recule à la vitesse réelle (pas de patinage), puis retour en l'air
  const gait = (cr, frame, cb = s.combat) => {
    const dir = sp > 0.3 ? v.clone().divideScalar(sp) : F.clone(),
      rel = wrap(yawOf(dir) - (cb ? s.aimYaw : m.yaw));
    let hr = rel;
    if (Math.abs(rel) > 1.95) hr = wrap(rel + Math.PI);
    if (cb && sp > 0.4) {
      hipF = fwd(s.aimYaw + cl(hr, -1, 1) * 0.8 * cl(sp / 3, 0, 1));
    }
    const amp = cl(sp / 1.2, 0, 1);
    m.amp += (amp - m.amp) * (1 - Math.exp(-12 * dt));
    const rn = (cb || frame === 'wall' ? 0 : 1) * cl((sp - 2.6) / 2.6, 0, 1) * (1 - cr), // course franche
      fast = cl((sp - 5) / 3.5, 0, 1), // sprint
      stride = 1.0 + sp * 0.27 + Math.max(0, sp - 2.5) * 0.2,
      duty = mix(0.62, 0.27, cl((sp - 2) / 5.5, 0, 1));
    const p0 = m.ph;
    m.ph = (m.ph + (sp * dt) / stride) % 1;
    if (sp > 1 && Math.floor(p0 * 2) !== Math.floor(m.ph * 2)) m.foot = 1;
    if (sp < 0.4) {
      const d = wrap((cb ? s.aimYaw : m.yaw) - m.fyaw);
      if (Math.abs(d) > 0.75 && m.stepT >= 1) {
        m.stepT = 0;
        m.sy0 = m.fyaw;
        m.sy1 = m.fyaw + d;
      }
      if (m.stepT < 1) {
        m.stepT = Math.min(1, m.stepT + dt * 4.2);
        m.fyaw = mix(m.sy0, m.sy1, sm(m.stepT));
      }
    } else {
      m.fyaw = yawOf(hipF);
      m.stepT = 1;
    }
    const ff = sp > 0.4 ? hipF : fwd(m.fyaw),
      fr = V(-ff.z, 0, ff.x),
      out = [];
    const wide = mix(cb ? 0.16 : 0.12, 0.075, cl(sp / 7, 0, 1)) + cr * 0.05;
    for (const [i, si] of [
      [0, -1],
      [1, 1],
    ]) {
      const f = (m.ph + i * 0.5) % 1,
        half = stride * duty * 0.5;
      let al,
        y = 0,
        pt = 0;
      if (f < duty) {
        const u = f / duty;
        al = mix(half, -half, u);
        pt = u < 0.18 ? -0.35 * (1 - u / 0.18) : u > 0.7 ? (u - 0.7) * 1.6 : 0;
      } else {
        const u = (f - duty) / (1 - duty);
        al = mix(-half, half, mix(sm(u), sm(Math.pow(u, 1.18)), rn));
        y =
          mix(0.09, 0.36, cl((sp - 2) / 6, 0, 1)) *
          (1 - cr * 0.55) *
          Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.12)), 1) *
          (1 - u * 0.35);
        // en course, le talon remonte derrière puis le genou ramène la jambe devant
        y = mix(y, mix(0.34, 0.56, fast) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.66)), 1.25), rn);
        pt = mix(mix(0.9, 1.65, rn), -0.35, sm(u)) * cl(sp / 4, 0, 1);
      }
      const st = cb ? (si < 0 ? 0.13 : -0.11) * sh : 0;
      const q = V()
        .addScaledVector(fr, si * wide)
        .addScaledVector(dir, al * m.amp)
        .addScaledVector(ff, st * (1 - m.amp));
      q.y = y * m.amp + (m.stepT < 1 && i === (m.stepT < 0.5 ? 0 : 1) ? Math.sin((m.stepT * 2 * Math.PI) % Math.PI) * 0.07 : 0);
      if (frame !== 'wall') {
        m.fg ||= [];
        const gr = (x, z) => {
          const h = groundAt(x, z, s.p.y + 0.8) - p.y;
          return Math.abs(h) < 0.75 ? h : 0;
        };
        if (f < duty || m.amp < 0.3) {
          const h = gr(p.x + q.x, p.z + q.z),
            o = m.fg[i] ?? p.y;
          m.fg[i] = o + (p.y + h - o) * (1 - Math.exp(-40 * dt));
          q.y += cl(m.fg[i] - p.y, -0.6, 0.6);
        } else {
          const u = (f - duty) / (1 - duty),
            left = ((1 - u) * (1 - duty) * stride) / Math.max(sp, 0.1),
            lx = p.x + v.x * left + fr.x * si * wide + dir.x * half,
            lz = p.z + v.z * left + fr.z * si * wide + dir.z * half,
            g0 = cl((m.fg[i] ?? p.y) - p.y, -0.7, 0.7),
            g1 = gr(lx, lz),
            up = Math.max(0, g1 - g0);
          q.y += mix(g0, g1, sm(u * 1.5)) + up * 0.35 * Math.sin(Math.PI * u); // passe au-dessus du nez de marche
          if (u > 0.9) m.fg[i] = p.y + g1;
        }
      }
      out.push([q, ff.clone().applyAxisAngle(fr, -pt * m.amp)]);
    }
    // le bassin est au plus bas au milieu de l'appui, au plus haut en suspension
    const bob = -Math.cos((m.ph - duty / 2) * 4 * Math.PI) * mix(0.012, mix(0.034, 0.05, rn), cl(sp / 7, 0, 1)) * m.amp;
    pel = V(0, mix(0.93, 0.5, cr) - 0.035 * m.amp * cl(sp / 5, 0, 1) + bob - m.land * 0.34, 0);
    pel.y += Math.min(0, out[0][0].y, out[1][0].y) * 0.8;
    pel.addScaledVector(fr, Math.sin(m.ph * 2 * Math.PI) * 0.022 * m.amp);
    if (!cb) pel.addScaledVector(dir, 0.02 * sp * 0.3);
    const dv = v.clone().sub(m.vl),
      brake = dv.dot(m.vl) < 0 ? 0.5 : 1,
      push = dv.multiplyScalar(brake * (cb ? 0.03 : 0.088));
    if (push.length() > 0.62) push.setLength(0.62);
    const lean = V()
      .copy(m.lean)
      .multiplyScalar(cb ? 1 : 0.45)
      .add(push);
    lean.addScaledVector(dir, Math.min(cb ? 0.12 : 0.3, sp * (cb ? 0.011 : 0.036)) * (cr > 0.5 ? 0.5 : 1));
    pel.y -= push.length() * (cb ? 0.05 : 0.2);
    pel.addScaledVector(push, 0.12);
    if (rn > 0) hipF = hipF.clone().applyAxisAngle(UP, -Math.cos(m.ph * 2 * Math.PI) * 0.17 * rn * m.amp);
    chU = UP.clone()
      .add(lean)
      .addScaledVector(hipF, cr * 0.42 + m.land * 0.5);
    pelUp = UP.clone()
      .addScaledVector(lean, 0.55)
      .addScaledVector(hipF, cr * 0.2);
    chF = cb
      ? fwd(s.aimYaw - (m.short ? 0.14 : 0.42) * sh)
      : F.clone().applyAxisAngle(UP, Math.cos(m.ph * 2 * Math.PI) * (m.short ? 0.28 : 0.2) * m.amp * cl(sp / 5, 0, 1));
    kL = kR = hipF;
    [ftL, ftR] = out;
    // montée : buste vers l'avant ; descente : buste en arrière, appuis plus bas
    chU.addScaledVector(dir, m.gr * (m.gr > 0 ? 0.3 : 0.16));
    pelUp.addScaledVector(dir, m.gr * 0.1);
    pel.y -= Math.max(0, -m.gr) * 0.05;
    if (sp < 0.4) chU.addScaledVector(F, Math.sin(m.t * 1.9) * 0.012);
    return dir;
  };
  /* Corps allongé. Il pivote autour de son axe selon l'endroit visé :
     devant, à plat ventre sur les coudes ; sur le côté, en appui sur la hanche ; derrière, sur le dos, genoux relevés. */
  const lying = (climb) => {
    const A = V(s.dd.x, 0, s.dd.z).normalize(), // des pieds vers la tête
      r = V(-A.z, 0, A.x),
      th = Math.atan2(aim.x * r.x + aim.z * r.z, aim.x * A.x + aim.z * A.z);
    m.pth = m.pth == null ? th : wrap(m.pth + wrap(th - m.pth) * (1 - Math.exp(-13 * dt)));
    const a = Math.abs(m.pth),
      sg = m.pth < 0 ? -1 : 1,
      ro = (1.4 * sm((a - 0.35) / 1.15) + (Math.PI - 1.4) * sm((a - 1.75) / 0.8)) * sg,
      wB = sm((a - 1.8) / 0.75),
      wF = 1 - sm((a - 0.4) / 0.9),
      D = V(A.x, climb, A.z).normalize(),
      dnB = UP.clone().negate().addScaledVector(D, D.y).normalize(),
      face = (x) => dnB.clone().multiplyScalar(Math.cos(x)).addScaledVector(r, Math.sin(x));
    return { A, r, D, sg, ro, wB, wF, wS: Math.max(0, 1 - wF - wB), face };
  };
  const mix3 = (L, f, g, b) => f.clone().multiplyScalar(L.wF).addScaledVector(g, L.wS).addScaledVector(b, L.wB);

  if (mode === 'ground') {
    gait(s.crouch || 0);
  } else if (mode === 'cover') {
    rate = 13;
    const c = s.cover,
      N = V(c.n.x, 0, c.n.z),
      aw = sm(cv.aw),
      wm = sm(cv.mv),
      low = c.low,
      wall = (k) => N.clone().multiplyScalar(-(c.d - k)), // amène le corps à k mètres de la paroi
      lerpF = (a, b, t) => [a[0].clone().lerp(b[0], t), a[1].clone().lerp(b[1], t)],
      breath = Math.sin(m.t * 1.7) * 0.008;
    // allure : accroupie ou droite, le flanc le long du mur
    if (aw > 0.5) gait(low && !cv.side ? 0.26 : 0.1, null, true);
    else gait(low ? 1.22 : 0.1, null, false);
    const G = { pel, pelUp, hipF, chU, chF, L: ftL, R: ftR, kL, kR };
    for (const k of ['pel', 'pelUp', 'hipF', 'chU', 'chF', 'kL', 'kR']) G[k] = G[k].clone();
    /* Repos. Bas : ramassé face au muret, épaule contre lui, tête rentrée sous l'arête, appuis prêts à pousser.
       Haut : l'épaule porte sur le mur, le corps regarde vers le bord par où il va sortir. */
    const yW = cv.yN + Math.PI,
      f0 = fwd(yW + cv.psi),
      r0 = V(-f0.z, 0, f0.x),
      so = r0.dot(N) >= 0 ? 1 : -1, // côté extérieur
      I = {};
    if (low) {
      I.pel = V(0, cl(c.top - 0.76, 0.3, 0.46) + breath - cv.slam * 0.06, 0)
        .add(wall(0.36 - cv.slam * 0.04))
        .addScaledVector(f0, -0.1);
      I.pelUp = UP.clone().addScaledVector(f0, 0.42);
      I.hipF = f0.clone();
      I.chU = UP.clone()
        .addScaledVector(f0, 0.8 + cv.slam * 0.2 + breath * 2)
        .addScaledVector(N, -0.16);
      I.chF = fwd(yW + cv.psi * 0.8);
      const outer = [
          I.pel
            .clone()
            .setY(0)
            .addScaledVector(f0, 0.2)
            .addScaledVector(r0, so * 0.17),
          f0.clone().addScaledVector(r0, so * 0.25),
        ],
        inner = [
          I.pel
            .clone()
            .setY(0.05)
            .addScaledVector(f0, -0.26)
            .addScaledVector(r0, -so * 0.08),
          f0.clone().add(V(0, -0.95, 0)),
        ],
        kO = f0
          .clone()
          .addScaledVector(UP, 0.55)
          .addScaledVector(r0, so * 0.45),
        kI = f0.clone().addScaledVector(r0, -so * 0.1);
      [I.L, I.R, I.kL, I.kR] = so > 0 ? [inner, outer, kI, kO] : [outer, inner, kO, kI];
    } else {
      I.pel = V(0, 0.88 + breath * 0.6 - cv.slam * 0.06, 0).add(wall(0.25 - cv.slam * 0.03));
      I.pelUp = UP.clone().addScaledVector(N, -0.1).addScaledVector(f0, 0.06);
      I.hipF = f0.clone();
      I.chU = UP.clone()
        .addScaledVector(N, -0.13 + cv.slam * 0.1)
        .addScaledVector(f0, 0.14);
      I.chF = fwd(yW + cv.psi * 0.92);
      const ft = (si, a, e) => [
        I.pel
          .clone()
          .setY(0)
          .addScaledVector(r0, si * 0.1)
          .addScaledVector(f0, a)
          .addScaledVector(N, e),
        f0
          .clone()
          .addScaledVector(r0, si * 0.25)
          .normalize(),
      ];
      // jambe extérieure en arrière, qui pousse vers le mur ; l'autre avancée, détendue
      I.L = so < 0 ? ft(-1, -0.15, 0.08) : ft(-1, 0.17, 0.02);
      I.R = so > 0 ? ft(1, -0.15, 0.08) : ft(1, 0.17, 0.02);
      I.kL = f0.clone().addScaledVector(r0, -0.2);
      I.kR = f0.clone().addScaledVector(r0, 0.2);
    }
    // déplacement : même allure, ramenée contre la paroi
    const sh0 = wall(low ? 0.3 : 0.25);
    const M = G;
    if (aw <= 0.5) {
      M.pel.add(sh0);
      for (const f of [M.L, M.R]) {
        f[0] = f[0].clone().add(sh0);
      }
      M.chF = M.chF.clone().addScaledVector(N, -0.35).normalize();
      M.chU.addScaledVector(N, -0.1);
      if (low) M.chU.addScaledVector(f0, 0.34);
    }
    // sortie : par-dessus (appui contre le muret) ou sur le côté (jambe extérieure engagée, buste penché)
    const aF = fwd(s.aimYaw),
      aR = V(-aF.z, 0, aF.x),
      ln = cv.ln,
      sd = cv.side || 1,
      u = cl(cv.sw, 0, 1),
      A = {},
      hOver = cl(c.top - 0.235, 0.62, 0.92);
    A.pel = V(0, mix(low ? hOver : 0.9, low ? 0.58 : 0.885, u), 0)
      .add(wall(0.3).multiplyScalar(1 - u))
      .addScaledVector(aR, ln - sd * 0.34 * u);
    /* Au coin, l'épaule côté mur s'y appuie : la gauche en visant à droite, la droite en visant à gauche.
       Seuls la tête, l'autre épaule et l'arme passent l'arête. */
    const dy = wrap(s.aimYaw - yW),
      face = cl((Math.cos(dy) - 0.3) / 0.4, 0, 1) * u,
      blade = mix((m.short ? 0.14 : 0.42) * cv.sh, sd * cl(0.82 + sd * dy, 0.3, 1.05), face);
    A.pel.addScaledVector(N, (-(c.d - 0.27) - A.pel.dot(N)) * face);
    A.pelUp = UP.clone()
      .addScaledVector(aF, 0.1)
      .addScaledVector(aR, sd * u * 0.1);
    A.hipF = fwd(s.aimYaw - blade * 0.55);
    A.chU = UP.clone()
      .addScaledVector(aF, mix(low ? 0.2 : 0.06, low ? 0.16 : 0.07, u))
      .addScaledVector(aR, sd * u * 0.26);
    A.chF = fwd(s.aimYaw - blade);
    const over = (si, a) => [
        A.pel
          .clone()
          .setY(0)
          .addScaledVector(aR, si * 0.16)
          .addScaledVector(aF, a),
        aF
          .clone()
          .addScaledVector(aR, si * 0.25)
          .normalize(),
      ],
      out = [
        V()
          .addScaledVector(aR, ln - sd * 0.06)
          .addScaledVector(aF, -0.1),
        aF
          .clone()
          .addScaledVector(aR, sd * 0.3)
          .normalize(),
      ],
      inn = low
        ? [
            V(0, 0.035, 0)
              .addScaledVector(aR, ln - sd * 0.42)
              .addScaledVector(aF, -0.3),
            aF.clone().add(V(0, -1.4, 0)),
          ]
        : [
            V(0, 0.01, 0)
              .addScaledVector(aR, ln - sd * 0.46)
              .addScaledVector(aF, 0.1),
            aF
              .clone()
              .add(V(0, -0.25, 0))
              .normalize(),
          ];
    A.L = lerpF(over(-1, cv.sh > 0 ? 0.13 : -0.15), sd < 0 ? out : inn, u);
    A.R = lerpF(over(1, cv.sh > 0 ? -0.15 : 0.13), sd > 0 ? out : inn, u);
    A.kL = aF.clone().addScaledVector(aR, -0.2);
    A.kR = aF.clone().addScaledVector(aR, 0.2);
    if (aw > 0.5 && wm > 0.01) {
      // petits pas en visée
      A.pel.addScaledVector(M.pel.clone().setY(0), wm);
      A.L = lerpF(A.L, [M.L[0].clone().add(A.pel.clone().setY(0)), M.L[1]], wm);
      A.R = lerpF(A.R, [M.R[0].clone().add(A.pel.clone().setY(0)), M.R[1]], wm);
    }
    const base = aw > 0.5 ? I : null,
      b3 = (k) => (base ? I[k].clone() : I[k].clone().lerp(M[k], wm)).lerp(A[k], aw);
    pel = b3('pel');
    pel.y += Math.sin(Math.PI * aw) * 0.03;
    pelUp = b3('pelUp');
    chU = b3('chU');
    const turn = (k) => {
      const r = base ? yawOf(I[k]) : yawOf(I[k]) + wrap(yawOf(M[k]) - yawOf(I[k])) * wm;
      return fwd(yW + mix(wrap(r - yW), wrap(yawOf(A[k]) - yW), aw)); // déjà tourné vers le muret : il n'a qu'à se relever
    };
    hipF = turn('hipF');
    chF = turn('chF');
    kL = b3('kL');
    kR = b3('kR');
    const foot = (k) => {
      const r = base ? I[k] : lerpF(I[k], M[k], wm),
        f = lerpF(r, A[k], aw);
      f[0].y += Math.sin(Math.PI * aw) * Math.min(0.09, r[0].distanceTo(A[k][0]) * 0.22);
      const e = f[0].dot(N) + c.d - 0.1;
      if (e < 0 && u < 0.6) f[0].addScaledVector(N, -e);
      return f;
    };
    ftL = foot('L');
    ftR = foot('R');
    // tir à l'aveugle : le corps reste bas, seules les épaules se tournent
    if (cv.bw > 0.01) {
      const k = sm(cv.bw);
      pel.y += 0.01 * k;
      chU.addScaledVector(N, -0.12 * k);
      chF.lerp(fwd(yW + cv.psi * 0.4), k * 0.6);
      if (!low) {
        // l'épaule glisse vers l'arête sans la dépasser ; à gauche le bras croise, il faut s'en approcher davantage
        const x = Math.max(0, Math.abs(cv.ln) - (cv.ln > 0 ? 0.5 : 0.3)) * Math.sign(cv.ln) * k;
        pel.addScaledVector(aR, x);
        for (const q of [ftL, ftR]) q[0].addScaledVector(aR, x);
      }
    }
    const scan = V(-N.z, 0, N.x)
      .multiplyScalar(cv.cs)
      .addScaledVector(N, -0.1)
      .addScaledVector(aF, 0.55)
      .add(V(0, low ? 0.12 : 0, 0));
    look = scan.lerp(aim, Math.max(aw, cv.bw * 0.5));
  } else if (mode === 'wallrun') {
    /* Course sur le mur : les semelles poussent vraiment sur la paroi, le corps se couche côté vide.
       Arrivée amortie sur la première jambe, puis longues foulées. */
    const n = V(s.n.x, 0, s.n.z),
      dir = sp > 0.3 ? v.clone().divideScalar(sp) : F.clone(),
      k = sm(m.lt / 0.18),
      stride = 3.5,
      duty = 0.36,
      half = stride * duty * 0.5,
      p0 = m.ph;
    m.wn = n.clone();
    m.wsd = -n.x * -dir.z - n.z * dir.x > 0 ? 1 : -1; // 1 : mur à droite
    if (m.lt === 0) m.ph = m.wsd > 0 ? 0.5 : 0; // la jambe côté mur se pose la première
    m.ph = (m.ph + (Math.min(sp, 10) * dt) / stride) % 1;
    if (Math.floor(p0 * 2) !== Math.floor(m.ph * 2)) m.foot = 1;
    m.amp += (1 - m.amp) * (1 - Math.exp(-12 * dt));
    const leg = (i) => {
      const fz = (m.ph + i * 0.5) % 1,
        q = V();
      let toe, sole;
      if (fz < duty) {
        const u = fz / duty;
        q.addScaledVector(dir, mix(half, -half, u)).addScaledVector(n, -0.22);
        q.y = 0.3 - 0.1 * u;
        toe = dir
          .clone()
          .addScaledVector(UP, 0.22)
          .addScaledVector(n, u > 0.65 ? -(u - 0.65) * 1.6 : 0);
        sole = n.clone().addScaledVector(UP, 0.45);
      } else {
        const u = (fz - duty) / (1 - duty),
          a = Math.sin(Math.PI * u);
        q.addScaledVector(dir, mix(-half, half, sm(u))).addScaledVector(n, -0.22 + 0.3 * a);
        q.y = mix(0.2, 0.3, u) + 0.36 * Math.sin(Math.PI * Math.pow(u, 0.75));
        toe = dir.clone().addScaledVector(UP, mix(-1.3, 0.22, sm(u * 1.15)));
        sole = n
          .clone()
          .multiplyScalar(1 - a * 0.8)
          .addScaledVector(UP, 0.45 + a);
      }
      return [q, toe, sole];
    };
    ftL = leg(0);
    ftR = leg(1);
    const bob = -Math.cos((m.ph - duty / 2) * 4 * Math.PI) * 0.045;
    pel = V(0, 0.98 + bob - (1 - k) * 0.12, 0).addScaledVector(n, mix(-0.02, 0.16, k));
    pelUp = UP.clone()
      .addScaledVector(n, mix(0.12, 0.5, k))
      .addScaledVector(dir, 0.1);
    chU = UP.clone()
      .addScaledVector(n, mix(0.2, 0.36, k))
      .addScaledVector(dir, 0.3);
    hipF = dir.clone().applyAxisAngle(UP, -Math.cos(m.ph * 2 * Math.PI) * 0.14);
    if (!s.combat) {
      chF = dir.clone().applyAxisAngle(UP, Math.cos(m.ph * 2 * Math.PI) * 0.1);
      look = dir.clone().addScaledVector(n, 0.12);
      if (m.wsd < 0) {
        // main libre côté mur : elle frôle la paroi pour l'équilibre
        lp = V(0, 1.42 + bob, 0)
          .addScaledVector(n, -0.27)
          .addScaledVector(dir, 0.34 - Math.cos(m.ph * 2 * Math.PI) * 0.06);
        lpk = sm((m.lt - 0.05) / 0.18);
      }
    }
    kL = kR = dir.clone().addScaledVector(UP, 0.45).addScaledVector(n, 0.15);
    rate = 20;
  } else if (mode === 'air') {
    /* Saut : appel (jambe arrière tendue, genou avant haut), suspension groupée, puis les pieds cherchent le sol. */
    const dir = sp > 0.5 ? v.clone().divideScalar(sp) : F,
      k = cl(sp / 6, 0, 1),
      push = m.jump * (1 - sm((m.lt - 0.06) / 0.24)),
      fall = cl((-s.v.y - 1) / 6, 0, 1) * (1 - push),
      mid = Math.max(0, 1 - push - fall),
      three = (a, b, c) => a * push + b * mid + c * fall,
      w = m.offWall,
      ld = m.lead || 1;
    pel = V(0, three(1.0, 0.96, 0.93), 0);
    if (w) pel.addScaledVector(w, 0.06 * push);
    chF = s.combat ? fwd(s.aimYaw - (m.short ? 0.14 : 0.42) * sh) : F;
    hipF = s.combat ? fwd(s.aimYaw) : F;
    pelUp = UP.clone().addScaledVector(dir, three(0.02, 0.14, 0.04) * k);
    chU = UP.clone().addScaledVector(dir, three(0.06, 0.2, 0.2) * Math.max(0.45, k));
    if (w) chU.addScaledVector(w, 0.35 * push);
    const r = V(-hipF.z, 0, hipF.x),
      foot = (sd, z, y) =>
        V(0, y, 0)
          .addScaledVector(r, sd * 0.1)
          .addScaledVector(dir, z),
      front = [
        foot(ld, three(0.3 * k + 0.03, 0.44 * k + 0.08, 0.3 * k + 0.05), three(mix(0.06, 0.5, k), mix(0.3, 0.36, k), 0.06)),
        dir.clone().addScaledVector(UP, three(-0.1, 0.05, 0.12)),
      ],
      back = [
        foot(-ld, three(-0.62 * k - 0.03, -0.46 * k - 0.02, -0.1 * k + 0.02), three(0.02, mix(0.24, 0.4, k), 0.16)),
        dir.clone().addScaledVector(UP, three(-1.5, -1.1, -0.15)),
      ];
    if (s.tuck) {
      // genoux à la poitrine, talons sous les hanches
      pel.y = 0.46;
      chU = UP.clone().addScaledVector(dir, 0.5);
      pelUp = UP.clone().addScaledVector(dir, -0.15);
      front[0] = foot(ld, 0.2, 0.1);
      back[0] = foot(-ld, 0.06, 0.05);
      front[1] = dir.clone().addScaledVector(UP, 0.1);
      back[1] = dir.clone().addScaledVector(UP, -0.35);
      rate = 24;
    }
    if (w) back[0].addScaledVector(w, -0.36 * push).add(V(0, 0.16 * push, 0)); // la jambe côté mur finit de pousser
    ftR = ld > 0 ? front : back;
    ftL = ld > 0 ? back : front;
    kL = kR = hipF.clone().addScaledVector(UP, 0.25);
    rate = 17;
  } else if (mode === 'dive') {
    const tip = s.tip || 0,
      L = lying(cl(s.v.y * 0.055, -0.35, 0.32) + tip * 1.9),
      { D, r } = L,
      f = L.face(L.ro),
      side = V().crossVectors(f, D).normalize(),
      w = Math.sin(m.t * 9) * 0.05,
      open = sm(m.lt / 0.3); // les jambes poussent, puis traînent
    rate = 19;
    hipF = f.clone();
    pelUp = D.clone().addScaledVector(f, 0.12 * L.wB);
    chU = D.clone().addScaledVector(f, mix(-0.26, 0.5, L.wB)); // dos creusé ; gainé quand on tire derrière soi
    chF = f.clone().lerp(aim, 0.3);
    pel = V(0, 0.42 + tip * 0.42, 0).addScaledVector(D, -0.15);
    look = aim;
    const foot = (x, l, h) => pel.clone().addScaledVector(D, -l).addScaledVector(side, x).addScaledVector(f, -h);
    ftL = [foot(-0.11, 0.84 - 0.03 * open, 0.02 + 0.07 * open + w), D.clone().negate().addScaledVector(f, 0.2)];
    ftR = [foot(0.13, 0.84 - 0.2 * open, 0.04 + 0.24 * open - w), D.clone().negate().addScaledVector(f, -0.15)];
    kL = f.clone().addScaledVector(side, -0.15);
    kR = f.clone().addScaledVector(side, 0.35);
  } else if (mode === 'land') {
    const L = lying(0),
      { A, r, sg } = L,
      f = L.face(L.ro),
      k = cl((sp - 1) / 4.5, 0, 1), // encore en glissade : corps plus étiré
      drop = m.from === 'lroll' ? 0 : 1, // après une roulade au sol, pas de choc
      hit = drop * Math.exp(-m.lt * 7), // choc de l'arrivée : buste au sol, puis il se redresse sur les coudes
      kick = drop * Math.sin(Math.PI * cl(m.lt / 0.42, 0, 1)) * 0.2,
      br = Math.sin(m.t * 1.9) * 0.012,
      S = r.clone().multiplyScalar(sg), // côté visé
      P0 = (l, x, y) =>
        A.clone()
          .multiplyScalar(-l)
          .addScaledVector(r, x)
          .add(V(0, y, 0)),
      P1 = (l, x, y) =>
        A.clone()
          .multiplyScalar(-l)
          .addScaledVector(S, x)
          .add(V(0, y, 0)),
      dir = (l, x, y = 0) =>
        A.clone()
          .multiplyScalar(-l)
          .addScaledVector(r, x)
          .add(V(0, y, 0)),
      dirS = (l, x, y = 0) =>
        A.clone()
          .multiplyScalar(-l)
          .addScaledVector(S, x)
          .add(V(0, y, 0));
    rate = 13;
    hipF = L.face(L.ro * mix(1, 0.86, L.wS)); // le bassin suit le buste avec un peu de retard
    pel = V(0, 0.13 * L.wF + 0.165 * L.wS + 0.135 * L.wB, 0).addScaledVector(A, -0.15);
    pelUp = A.clone().addScaledVector(UP, 0.02 * L.wF + 0.06 * L.wS + 0.16 * L.wB);
    const up = (mix(0.46, 0.26, k) * L.wF + 0.5 * L.wS + mix(0.95, 0.6, k) * L.wB) * (1 - 0.8 * hit) + br;
    chU = A.clone().addScaledVector(UP, up);
    chF = f.clone().lerp(aim, 0.35);
    look = aim;
    // ventre : une jambe longue, l'autre repliée sur le côté. Hanche : ciseaux. Dos : genoux relevés, pieds à plat.
    const lo = [P1(mix(0.52, 0.72, k), mix(0.26, 0.12, k), 0.02), dirS(0.45, 0.9), dirS(0.25, 1, 0.1)], // jambe contre le sol
      hi = [P1(mix(0.74, 0.8, k), -0.1, 0.08), dirS(0.8, 0.6, -0.1), dirS(0.1, 0.7, 0.75)], // jambe du dessus
      sL = sg > 0 ? lo : hi,
      sR = sg > 0 ? hi : lo,
      fL = [P0(0.83, -0.13, 0.0), dir(0.7, -0.75), dir(0.1, -0.6, -0.6)],
      fR = [P0(mix(0.55, 0.8, k), mix(0.36, 0.16, k), 0.0), dir(0.75, 0.7), dir(-0.35, 1, -0.05)],
      bk = mix(0.46, 0.6, k),
      bL = [P0(bk, 0.17, 0.12 * k), dir(1, 0.18, 0.5 * k), dir(0.25, 0.3, 1)],
      bR = [P0(bk - 0.07, -0.19, 0.1 * k), dir(1, -0.2, 0.4 * k), dir(0.25, -0.35, 1)],
      get = (a, b, c, i) => mix3(L, a[i], b[i], c[i]),
      gy = (q) => cl(groundAt(p.x + q.x, p.z + q.z, p.y + 0.45) - p.y, -0.5, 0.3);
    ftL = [get(fL, sL, bL, 0), get(fL, sL, bL, 1)];
    ftR = [get(fR, sR, bR, 0), get(fR, sR, bR, 1)];
    kL = get(fL, sL, bL, 2);
    kR = get(fR, sR, bR, 2);
    for (const [q, g] of [
      [ftL[0], 1],
      [ftR[0], 0.6],
    ]) {
      q.addScaledVector(A, -0.15);
      q.y += gy(q) + kick * g * (1 - L.wB);
    }
  } else if (mode === 'lroll') {
    // tour complet autour de l'axe du corps : les épaules lancent, le bassin puis les jambes suivent
    const L = lying(0),
      { A, r } = L,
      u = cl(s.prog, 0, 1),
      turn = (d) => {
        const x = cl((u - d) / (1 - 0.16), 0, 1);
        return L.ro - 2 * Math.PI * mix(x, sm(x), 0.75) * (s.side || 1);
      },
      rc = turn(0),
      rh = turn(0.08),
      rl = turn(0.16),
      f = L.face(rc),
      legF = L.face(rl),
      legR = V().crossVectors(legF, A).normalize(),
      tuck = Math.sin(Math.PI * u),
      e = sm(Math.min(u, 1 - u) / 0.22);
    rate = 20;
    hipF = L.face(rh);
    chF = f.clone();
    look = f.clone().addScaledVector(A, 0.8);
    chU = A.clone().addScaledVector(UP, mix(0.38, 0.1 + 0.16 * Math.max(0, -f.y), e));
    pelUp = A.clone();
    pel = V(0, 0.13 + 0.05 * Math.abs(Math.sin(rh)) + 0.03 * tuck, 0).addScaledVector(A, -0.15);
    // jambes presque tendues, croisées au milieu du tour, jamais plus haut que le genou
    const foot = (x, l, h) => {
      const q = A.clone()
        .multiplyScalar(-l - 0.15)
        .addScaledVector(legR, x)
        .addScaledVector(legF, h);
      q.y = 0.04 + Math.max(-0.04, q.y * 0.7);
      q.y += cl(groundAt(p.x + q.x, p.z + q.z, p.y + 0.45) - p.y, -0.5, 0.3);
      return q;
    };
    const knee = (x) => {
      const q = legF.clone().addScaledVector(legR, x);
      if (q.y < 0) q.y *= 0.05; // le genou ne s'enfonce pas dans le sol
      return q.addScaledVector(r, legR.dot(r) * x * 0.8);
    };
    ftL = [foot(-0.09, mix(0.83, 0.81, tuck), 0.02 * tuck), A.clone().negate().addScaledVector(legF, 0.45)];
    ftR = [foot(mix(0.1, 0.02, tuck), mix(0.8, 0.75, tuck), 0.1 * tuck), A.clone().negate().addScaledVector(legF, 0.45)];
    kL = knee(-0.25);
    kR = knee(0.25);
  } else if (mode === 'getup') {
    // appui d'une main, genou, debout
    const u = cl(s.prog, 0, 1),
      a = sm(u / 0.5),
      b = sm((u - 0.45) / 0.55);
    rate = 9;
    const D = V(s.dd.x, 0, s.dd.z);
    hipF = fwd(s.aimYaw);
    const r = V(-hipF.z, 0, hipF.x);
    pel = V(0, mix(mix(0.2, 0.48, a), 0.93, b), 0);
    chU = UP.clone().addScaledVector(hipF, mix(1.1, 0.12, sm(u)));
    pelUp = UP.clone().addScaledVector(hipF, mix(0.7, 0.05, sm(u)));
    chF = hipF.clone();
    kL = kR = hipF;
    look = aim;
    ftL = [
      V()
        .addScaledVector(r, -0.15)
        .addScaledVector(hipF, mix(-0.35, 0.18, a))
        .add(V(0, 0.0, 0)),
      hipF.clone(),
    ];
    ftR = [
      V()
        .addScaledVector(r, 0.16)
        .addScaledVector(hipF, mix(-0.5, -0.16, b))
        .add(V(0, mix(0.06, 0, b), 0)),
      hipF.clone().add(V(0, -1.2 * (1 - b), 0)),
    ];
    if (s.combat) chF = fwd(s.aimYaw - (m.short ? 0.14 : 0.42) * sh);
  } else if (mode === 'slide') {
    const D = V(s.dd.x, 0, s.dd.z),
      r = V(-D.z, 0, D.x);
    rate = 17;
    pel = V(0, 0.25, 0).addScaledVector(D, -0.1);
    pelUp = UP.clone().addScaledVector(D, -0.75);
    chU = UP.clone().addScaledVector(D, -0.42);
    hipF = D.clone().lerp(r, -0.25);
    chF = s.combat ? fwd(s.aimYaw) : D.clone();
    ftL = [
      V()
        .addScaledVector(D, 0.72)
        .addScaledVector(r, -0.1)
        .add(V(0, 0.07, 0)),
      D.clone().add(V(0, 0.75, 0)),
    ];
    ftR = [
      V()
        .addScaledVector(D, 0.2)
        .addScaledVector(r, 0.16)
        .add(V(0, 0.05, 0)),
      D.clone().addScaledVector(r, 0.5),
    ];
    kL = UP.clone();
    kR = UP.clone().addScaledVector(r, 0.8);
    look = s.combat ? aim : D;
  } else if (mode === 'roll') {
    const bk = m.back ? -1 : 1,
      D = V(s.dd.x * bk, 0, s.dd.z * bk), // devant du corps ; en arrière il reste tourné vers l'ennemi
      r = V(-D.z, 0, D.x),
      u = cl(s.prog, 0, 1),
      a = -2 * Math.PI * mix(u, sm(u), 0.55) * 0.98 * bk,
      q = new THREE.Quaternion().setFromAxisAngle(r, a),
      c = V(0, 0.42 - 0.13 * Math.sin(Math.PI * u), 0),
      ro = (x, y, z) => r.clone().multiplyScalar(x).addScaledVector(UP, y).addScaledVector(D, z).applyQuaternion(q).add(c);
    rate = 22;
    pel = ro(0, -0.18, -0.1);
    pelUp = UP.clone().addScaledVector(D, 0.5).applyQuaternion(q);
    chU = UP.clone()
      .addScaledVector(D, 1.1)
      .addScaledVector(r, 0.32 * Math.sin(Math.PI * u)) // passe sur l'épaule, pas sur la nuque
      .applyQuaternion(q);
    hipF = chF = D.clone().addScaledVector(UP, -0.3).applyQuaternion(q);
    ftL = [ro(-0.11, -0.33, 0.14), hipF.clone()];
    ftR = [ro(0.11, -0.33, 0.06), hipF.clone()];
    kL = kR = hipF;
    look = chF;
    gp = ro(0.12, 0.05, 0.3);
    gd = hipF.clone();
    lp = ro(-0.14, 0.02, 0.28);
  } else if (mode === 'vault') {
    /* Passement rapide : appel sur un pied, une main posée, le corps presque à l'horizontale au-dessus de l'obstacle.
       La jambe haute reste tendue derrière ; la jambe basse passe dessous, ramène vers l'avant et se pose la première.
       0 à 0,2 appel · 0,2 à 0,6 passage · 0,6 à 1 la foulée repart. */
    const D = V(s.dd.x, 0, s.dd.z).normalize(),
      r = V(-D.z, 0, D.x),
      u = cl(s.prog, 0, 1),
      lie = sm(u / 0.3) * (1 - sm((u - 0.52) / 0.36)),
      P3 = (x, y, z) => V(0, y, 0).addScaledVector(r, x).addScaledVector(D, z),
      // passe par chaque repère sans s'y arrêter
      path = (K) => {
        let k = 0;
        while (k < K.length - 2 && u > K[k + 1][0]) k++;
        const a = K[Math.max(0, k - 1)],
          b = K[k],
          c = K[k + 1],
          d = K[Math.min(K.length - 1, k + 2)],
          h = c[0] - b[0],
          t = cl((u - b[0]) / h, 0, 1),
          g = (n) => {
            const m1 = ((c[n] - a[n]) / (c[0] - a[0] || 1)) * h,
              m2 = ((d[n] - b[n]) / (d[0] - b[0] || 1)) * h,
              t2 = t * t,
              t3 = t2 * t;
            return (2 * t3 - 3 * t2 + 1) * b[n] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[n] + (t3 - t2) * m2;
          };
        return P3(g(1), g(2), g(3));
      };
    rate = 24;
    pel = P3(0.12 * lie, mix(0.9, 0.7, lie), -0.05 * lie);
    pelUp = UP.clone()
      .multiplyScalar(1 - 0.5 * lie)
      .addScaledVector(D, 0.12 + 0.5 * lie)
      .addScaledVector(r, -0.75 * lie);
    chU = UP.clone()
      .multiplyScalar(1 - 0.3 * lie)
      .addScaledVector(D, 0.24 + 0.36 * lie)
      .addScaledVector(r, -0.6 * lie);
    hipF = D.clone()
      .addScaledVector(UP, -0.25 * lie)
      .addScaledVector(r, -0.2 * lie);
    chF = D.clone();
    // jambe haute (droite) : s'élève tendue sur le côté, traîne derrière, revient en dernier
    ftR = [
      path([
        [0, 0.12, 0.3, -0.3],
        [0.2, 0.5, 0.5, -0.62],
        [0.45, 0.78, 0.56, -0.5],
        [0.66, 0.52, 0.46, -0.6],
        [0.85, 0.22, 0.36, -0.6],
        [1, 0.1, 0.3, -0.48],
      ]),
      D.clone()
        .multiplyScalar(1 - 0.9 * lie)
        .addScaledVector(UP, -0.35 - 0.2 * lie)
        .addScaledVector(r, 0.55 * lie),
    ];
    // jambe basse (gauche) : pousse au sol, se plie sous le corps, puis cherche le sol devant
    ftL = [
      path([
        [0, -0.1, 0.04, -0.5],
        [0.2, 0.12, 0.22, -0.56],
        [0.42, 0.46, 0.3, -0.12],
        [0.62, 0.24, 0.26, 0.34],
        [0.82, 0.02, 0.1, 0.46],
        [1, -0.09, 0.03, 0.36],
      ]),
      D.clone()
        .addScaledVector(UP, 0.12 - 0.5 * lie)
        .addScaledVector(r, 0.25 * lie),
    ];
    kR = D.clone()
      .addScaledVector(UP, 0.25 + 0.5 * lie)
      .addScaledVector(r, 0.35 * lie);
    kL = D.clone()
      .addScaledVector(UP, 0.35)
      .addScaledVector(r, 0.1 * lie);
    look = D.clone();
    if (s.combat) {
      const h = V(aim.x, 0, aim.z).normalize();
      chF = D.clone()
        .lerp(h, h.dot(D) > -0.4 ? 0.62 : 0.3)
        .normalize();
      look = aim.clone();
    }
    if (s.plant) {
      lp = V(s.plant.x - p.x, s.plant.y - p.y + 0.045, s.plant.z - p.z).addScaledVector(r, -0.3);
      lpk = sm((u - 0.06) / 0.2) * (1 - sm((u - 0.56) / 0.18)); // la main arrive et repart en douceur
    }
  } else if (mode === 'wheel') {
    /* Roue par-dessus l'arête : la tête plonge côté mur, les jambes ouvertes passent au-dessus l'une après l'autre.
       0 à 0,2 appel · 0,2 à 0,5 appui sur la main · 0,5 à 1 les pieds redescendent, tête, buste puis regard vers la sortie. */
    const t = V(s.dd.x, 0, s.dd.z).normalize(),
      I = V(-s.n.x, 0, -s.n.z).normalize(),
      H = I.clone().addScaledVector(t, 0.62).normalize(), // la tête plonge vers l'avant et l'intérieur : la roue suit la course
      r = V(-t.z, 0, t.x),
      hs = H.dot(r) > 0 ? 1 : -1, // mur à droite ou à gauche
      u = cl(s.prog, 0, 1),
      q0 = cl((u - 0.03) / 0.95, 0, 1),
      th = 2 * Math.PI * mix(q0, sm(q0), 0.4), // tourne jusqu'au bout : il atterrit en pleine foulée
      open = Math.sin(Math.PI * cl((u - 0.04) / 0.9, 0, 1)),
      ph = 0.82 * open,
      ex = sp > 1 ? v.clone().divideScalar(sp) : t,
      C0 = t
        .clone()
        .addScaledVector(H, -t.dot(H) * open)
        .normalize(), // le buste reste de face, perpendiculaire à la roue
      C = C0.clone()
        .lerp(ex, sm((u - 0.66) / 0.3))
        .normalize(),
      at0 = (a) => UP.clone().multiplyScalar(Math.cos(a)).addScaledVector(H, Math.sin(a)),
      U = at0(th);
    rate = 26;
    pel = V(0, mix(0.96, 0.9, u) + 0.06 * open, 0).addScaledVector(I, -0.06 * open);
    pelUp = U.clone().addScaledVector(C, 0.12);
    chU = at0(Math.min(2 * Math.PI, th + 0.28 * open)).addScaledVector(C, 0.16 + 0.14 * sm((u - 0.7) / 0.3));
    hipF = C;
    chF = C.clone().addScaledVector(H, 0.2 * open);
    look = C.clone().addScaledVector(H, 0.35 * open);
    // jambe de tête : celle opposée au mur, elle monte et se pose la première
    const leg = (lead, si) => {
      const a = th + (lead ? ph : -ph * 0.8),
        d = at0(Math.min(a, 2 * Math.PI)).negate(),
        l = mix(0.86, lead ? 0.83 : 0.7, open) - (lead ? 0 : 0.14 * sm((u - 0.6) / 0.2) * (1 - sm((u - 0.85) / 0.15))),
        q = pel
          .clone()
          .addScaledVector(d, l)
          .addScaledVector(r, si * 0.1 * Math.abs(Math.cos(a)))
          .addScaledVector(C, (lead ? 0.3 : -0.42) * sm((u - 0.74) / 0.26) - (lead ? 0.1 : -0.06) * open);
      if (u > 0.5) q.y = Math.max(q.y, 0.04);
      return [
        q,
        d
          .clone()
          .multiplyScalar(0.9 * open)
          .addScaledVector(C, 1.05 - 0.6 * open),
        d
          .clone()
          .negate()
          .addScaledVector(C, 0.5 * open),
      ];
    };
    ftL = leg(hs > 0, -1);
    ftR = leg(hs < 0, 1);
    kL = kR = C.clone().addScaledVector(UP, 0.25);
    lp = V(s.plant.x - p.x, s.plant.y - p.y + 0.04, s.plant.z - p.z);
    lpk = sm((u - 0.03) / 0.15) * (1 - sm((u - 0.5) / 0.2));
  } else if (mode === 'mantle') {
    // 1 accroche, 2 traction, 3 un genou puis l'autre sur le rebord, 4 debout. Mains et pieds visent l'arête réelle.
    const D = V(s.dd.x, 0, s.dd.z),
      r = V(-D.z, 0, D.x),
      u = cl(s.prog, 0, 1),
      high = cl(((s.rel ?? 1) - 0.7) / 0.9, 0, 1), // 0 = grande marche, 1 = rebord à bout de bras
      edge = V(s.plant.x - p.x, s.plant.y - p.y, s.plant.z - p.z),
      on = (x, z, y = 0) =>
        edge
          .clone()
          .addScaledVector(r, x)
          .addScaledVector(D, z)
          .add(V(0, y, 0)),
      wallF = edge.clone().setY(0).addScaledVector(D, -0.17),
      push = sm((u - 0.15) / 0.5),
      rise = sm((u - 0.6) / 0.4);
    rate = 20;
    const dip = Math.sin(Math.PI * cl((u - 0.3) / 0.62, 0, 1));
    pel = V(0, mix(0.9, 0.93, u) - dip * mix(0.2, 0.34, high), 0).addScaledVector(
      D,
      mix(-0.04, 0.02, u) - high * 0.05 * (1 - push),
    );
    chU = UP.clone().addScaledVector(D, mix(0.12, 0.2, high) + dip * mix(0.45, 0.75, high));
    pelUp = UP.clone().addScaledVector(D, dip * 0.4);
    hipF = chF = D;
    look = D.clone().add(V(0, mix(0.5 * high, -0.15, push), 0));
    // pied droit : pousse contre la face puis se pose sur le rebord ; le gauche suit
    const kR1 = sm((u - mix(0.05, 0.28, high)) / 0.36),
      kL1 = sm((u - mix(0.45, 0.55, high)) / 0.38),
      r0 = wallF
        .clone()
        .addScaledVector(r, 0.12)
        .add(V(0, mix(0.02, 0.34, high), 0)),
      l0 = wallF
        .clone()
        .addScaledVector(r, -0.12)
        .addScaledVector(D, -0.1 * (1 - high))
        .add(V(0, mix(0, 0.08, high), 0)),
      r1 = on(0.12, 0.16),
      l1 = on(-0.11, 0.3),
      arc = (a, b, k) =>
        a
          .clone()
          .lerp(b, k)
          .add(V(0, Math.sin(Math.PI * k) * 0.14, 0))
          .addScaledVector(D, -Math.sin(Math.PI * k) * 0.1);
    const toe = (k) => D.clone().add(V(0, mix(0.55 * high, 0, k) - Math.sin(Math.PI * k) * 0.5, 0));
    ftR = [arc(r0, r1, kR1), toe(kR1)];
    ftL = [arc(l0, l1, kL1), toe(kL1)];
    kR = D.clone().addScaledVector(r, 0.25).addScaledVector(UP, 0.3);
    kL = D.clone().addScaledVector(r, -0.2);
    // mains : posées à plat sur l'arête, elles poussent puis lâchent
    const off = sm((u - 0.74) / 0.22),
      free = (x) =>
        pel
          .clone()
          .addScaledVector(r, x)
          .addScaledVector(D, 0.24)
          .add(V(0, 0.28, 0));
    lp = on(-0.21, 0.05, 0.035).lerp(free(-0.22), off);
    if (high > 0.15) gp = on(0.21, 0.05, 0.05).lerp(free(0.22), off);
    else gp = free(0.2);
    gd = D.clone()
      .lerp(r, -0.7 * (1 - rise))
      .addScaledVector(UP, 0.1 - 0.35 * rise)
      .normalize();
  }

  // rotation due aux impacts
  if (m.flx || m.flz) {
    chU.x += m.flx;
    chU.z += m.flz;
  }
  T.v.pel = pel;
  T.v.fL = ftL[0];
  T.v.fR = ftR[0];
  T.q.hip = qUF(pelUp, hipF);
  T.q.ch = qUF(chU, chF);
  T.q.fL = qUF(UP.clone().addScaledVector(ftL[1], -ftL[1].y).lerp(UP, 0.01), ftL[1]);
  T.q.fR = qUF(UP.clone().addScaledVector(ftR[1], -ftR[1].y).lerp(UP, 0.01), ftR[1]);
  for (const [k, f] of [
    ['fL', ftL],
    ['fR', ftR],
  ]) {
    const fr = f[1].clone().normalize(),
      x = V().crossVectors(fr, UP);
    if (x.lengthSq() < 1e-3) x.copy(Ri);
    T.q[k] = f[2]
      ? qUF(f[2].clone().addScaledVector(fr, -f[2].dot(fr)).normalize(), fr)
      : qUF(V().crossVectors(x, fr).normalize(), fr); // f[2] : semelle contre un mur
  }
  T.v.kL = kL.clone().normalize();
  T.v.kR = kR.clone().normalize();
  T.q.hd = qUF(
    UP.clone().lerp(chU, mode === 'land' ? 0.4 : ['dive', 'lroll', 'roll', 'wheel'].includes(mode) ? 0.8 : 0.25),
    look,
  );

  // --- mains et arme, dans le repère du buste lissé
  const Q = m.qout.ch || T.q.ch,
    hipQ = m.qout.hip || T.q.hip,
    chBase = (m.out.pel || pel)
      .clone()
      .add(V(0, 0.1, 0).applyQuaternion(hipQ))
      .add(V(0, LEN.spine, 0).applyQuaternion(Q)),
    at = (x, y, z) => V(x, y, z).applyQuaternion(Q).add(chBase),
    neck = at(0, 0.3, 0);
  let two = 1, // pistolet : part de la main gauche posée sur la poignée
    lf = null; // et sa place quand elle est libre
  const rc = m.rec,
    aimR = V(-aim.z, 0, aim.x).normalize(),
    aimU = V().crossVectors(aimR, aim).normalize(),
    eye = neck.clone().addScaledVector(UP, ['dive', 'land'].includes(mode) ? 0.05 : 0.1),
    swing = -Math.cos(m.ph * 2 * Math.PI) * m.amp * cl(sp / 5, 0, 1), // bras opposé à la jambe
    st = sp > 7 && !s.combat;
  if (mode === 'lroll') {
    // arme plaquée contre la poitrine, canon vers la tête : elle tourne avec le buste
    gp = m.short ? at(0.04, 0.06, -0.21) : at(0.09, 0.0, -0.2);
    gd = V(m.short ? -0.12 : -0.42, 1, -0.12)
      .applyQuaternion(Q)
      .normalize();
    gu = V(0, 0.1, -1).applyQuaternion(Q);
    gp.y = Math.max(gp.y, 0.1);
    gd.y = Math.max(gd.y, -0.04);
    gd.normalize();
  }
  const busy = gp !== null;
  if (!busy) {
    if (mode === 'wheel') {
      // l'arme reste contre le buste et tourne avec lui
      gp = at(0.17, 0.1, -0.3);
      gd = V(-0.12, 0.12, -1).applyQuaternion(Q).normalize();
      gu = V(0, 1, 0.1).applyQuaternion(Q);
    } else if (cv) {
      // trois tenues mélangées : arme au repos contre le buste, visée, bras passé par-dessus
      const aw = sm(cv.aw),
        bw = sm(cv.bw),
        N = V(s.cover.n.x, 0, s.cover.n.z),
        side = cv.cs,
        low = s.cover.low,
        tg = V(-N.z, 0, N.x).multiplyScalar(side), // le long du muret, du côté où il regarde
        hand = low || cv.psi < 0, // une main sur le couvert
        rest = () => (low ? at(0.2, -0.04, -0.2) : m.short ? at(0.1, 0.08, -0.25) : at(0.14, -0.02, -0.21)),
        rD = tg
          .clone()
          .multiplyScalar(low ? 1 : 0.45)
          .addScaledVector(UP, low ? 0.3 : 0.9)
          .addScaledVector(N, 0.12)
          .normalize();
      if (hand) {
        lf = V(0, (low ? Math.min(s.cover.top - 0.2, 0.9) : 1.32) + Math.sin(m.t * 1.7) * 0.004, 0)
          .addScaledVector(N, -(s.cover.d - 0.035))
          .addScaledVector(tg, (low ? 0.22 : 0.34) - Math.cos(m.ph * 2 * Math.PI) * 0.07 * cv.mv);
        two = cv.hd > 0.5 ? 0 : 1;
      }
      const aimG = (x, z, al) => eye.clone().addScaledVector(aim, z).addScaledVector(aimR, x).addScaledVector(aimU, al);
      gp = rest().lerp(
        m.short ? aimG(0.035 * cv.sh, 0.47 - rc * 0.07, -0.085 + rc * 0.03) : aimG(0.075 * cv.sh, 0.29 - rc * 0.06, -0.075),
        aw,
      );
      if (cv.sw > 0.01 && aw > 0.01) {
        // l'arme, elle, reste bien au-delà de l'arête
        const R2 = V(-aim.z, 0, aim.x).normalize();
        gp.addScaledVector(R2, (cv.ln - (cv.side || 1) * 0.02 - gp.dot(R2)) * cl(cv.sw, 0, 1) * aw);
      }
      gd = rD
        .clone()
        .lerp(aim.clone().addScaledVector(aimU, rc * (m.short ? 0.24 : 0.09)), aw)
        .normalize();
      gu = (low ? UP.clone() : N.clone().addScaledVector(UP, 0.2)).lerp(aimU, aw);
      if (bw > 0.01 && !low) {
        // au coin : le bras seul passe l'arête, l'arme couchée sur le côté
        const R2 = V(-aim.z, 0, aim.x).normalize(),
          sd = cv.ln >= 0 ? 1 : -1;
        gp.lerp(
          V(0, 1.4 + rc * 0.02, 0)
            .addScaledVector(R2, cv.ln)
            .addScaledVector(V(aim.x, 0, aim.z).normalize(), 0.06 - rc * 0.05),
          bw,
        );
        gd.lerp(aim, bw).normalize();
        gu.lerp(UP.clone().multiplyScalar(0.5).addScaledVector(R2, -sd), bw);
        lp = null;
        if (bw > 0.4) two = 0;
        lf = at(-0.2, 0.02, -0.22);
      } else if (bw > 0.01) {
        const h = V(0, s.cover.top + 0.13 + rc * 0.02, 0)
          .addScaledVector(N, -(s.cover.d - 0.12) + rc * 0.05)
          .addScaledVector(V(-N.z, 0, N.x), side * 0.16);
        gp.lerp(h, bw);
        gd.lerp(aim, bw).normalize();
        gu.lerp(UP, bw);
        lp = null;
        if (bw > 0.4) two = 0; // tir à l'aveugle d'une main
        lf = at(-0.2, 0.0, -0.24);
      }
    } else if (s.combat) {
      gp = eye
        .clone()
        .addScaledVector(aim, m.short ? 0.47 - rc * 0.07 : 0.29 - rc * 0.06)
        .addScaledVector(aimR, (m.short ? 0.035 : 0.075) * sh)
        .addScaledVector(aimU, m.short ? -0.085 + rc * 0.03 : -0.075);
      gd = aim
        .clone()
        .addScaledVector(aimU, rc * (m.short ? 0.24 : 0.09))
        .normalize();
      gu = aimU.clone();
    } else if (mode === 'vault' || mode === 'wallrun' || mode === 'air') {
      // arme braquée dans le sens de la course, même sans viser
      const D =
          mode === 'vault'
            ? V(s.dd.x, 0, s.dd.z).normalize()
            : mode === 'wallrun' && sp > 0.3
              ? v.clone().divideScalar(sp)
              : F.clone(),
        r = V(-D.z, 0, D.x);
      gd = D.clone().addScaledVector(UP, 0.03).normalize();
      gu = UP.clone();
      gp = neck
        .clone()
        .addScaledVector(UP, -0.1)
        .addScaledVector(D, m.short ? 0.46 : 0.3)
        .addScaledVector(r, m.short ? 0.12 : 0.1);
      two = 0;
      lf = at(-0.34, 0.1, -0.12);
    } else if (m.short) {
      const a = swing * (st ? 0.36 : 0.27),
        fw = cl(-a / 0.36, -1, 1), // bras droit devant : 1, derrière : -1
        run = mode === 'ground' ? sm((sp - 2.8) / 2.2) : 1,
        gr = mode === 'ground' ? run : 0,
        sl = mode === 'slide' ? 0.5 : 0;
      // à l'arrêt ou en marchant : deux mains, canon vers le bas ; en courant : une main, les bras balancent
      gp = at(0.05 + swing * 0.02, -0.03 + Math.abs(swing) * 0.02, -0.33).lerp(
        gr
          ? at(0.24 - fw * 0.06, -0.05 + fw * 0.11, -0.2 - fw * (st ? 0.2 : 0.15)) // coudes pliés : de la hanche à la poitrine
          : at(0.27 + sl * 0.2, -0.12 + sl * 0.2 + Math.abs(a) * 0.2, -0.16 + a),
        run,
      );
      gd = V(-0.12, mix(-0.95, (st ? -0.12 : -0.4) + 0.4 * fw * gr, run), -1)
        .applyQuaternion(Q)
        .normalize();
      lf = gr
        ? at(-0.24 - fw * 0.06, -0.05 - fw * 0.13, -0.18 + fw * (st ? 0.24 : 0.17))
        : at(-0.27 - sl * 0.25, -0.12 + sl * 0.25 + Math.abs(a) * 0.2, -0.16 - a);
      two = run > 0.35 ? 0 : 1;
    } else {
      gp = at(0.16 + swing * 0.04, 0.01 + (st ? 0.05 : 0) + Math.abs(swing) * 0.03, -0.21 + swing * 0.08);
      gd = (st ? V(-0.85, 0.35 + swing * 0.14, -0.5) : V(-0.75, -0.35 + swing * 0.12, -0.65)).applyQuaternion(Q).normalize();
      gu = V(0, 1, -0.2).applyQuaternion(Q);
    }
  }
  const flat = mode === 'land' || mode === 'lroll';
  if (s.reload > 0 && !busy) {
    const u = 1 - s.reload,
      e = Math.sin(cl(u * 1.05, 0, 1) * Math.PI);
    gp.lerp(at(0.13, 0.08, -0.28), e * 0.75);
    gd.lerp(V(-0.5, 0.35, -0.8).applyQuaternion(Q), e * 0.8).normalize();
    if (!lp) {
      // la main gauche va chercher un chargeur à la ceinture, l'enfonce, puis reprend l'arme
      const belt = at(-0.17, -0.24, -0.08),
        well = gp.clone().add((m.short ? V(0, -0.13, 0.05) : V(-0.05, -0.13, -0.13)).applyQuaternion(Q));
      lf = belt.lerp(well, sm((u - 0.32) / 0.22));
      two = u < 0.72 ? 0 : 1;
    }
  }
  // coup de crosse : armé en arrière, l'épaule droite part, la crosse passe devant
  if (s.mel > 0 && s.mel < 1 && !busy && gp) {
    const u = s.mel,
      a = sm(u / 0.2) * (1 - sm((u - 0.22) / 0.16)),
      b = sm((u - 0.22) / 0.16) * (1 - sm((u - 0.55) / 0.45));
    rate = 34;
    gu ||= UP.clone();
    const L = (q, x, w) => q.lerp(x, w);
    L(gp, m.short ? at(0.34, 0.34, 0.0) : at(0.27, 0.14, -0.04), a);
    L(gd, (m.short ? V(-0.2, 0.9, -0.4) : V(-0.45, 0.45, -0.75)).applyQuaternion(Q), a);
    L(gp, m.short ? at(-0.06, 0.24, -0.52) : at(-0.04, 0.24, -0.46), b);
    L(gd, (m.short ? V(-0.85, 0.3, -0.4) : V(0.62, 0.3, 0.72)).applyQuaternion(Q), b).normalize();
    L(gu, V(0, 1, 0), b);
    lf = at(-0.2, 0.02, -0.18);
    two = 0;
    T.q.ch = new THREE.Quaternion().setFromAxisAngle(UP, -0.45 * a + 0.65 * b).multiply(T.q.ch);
  }
  if (mode === 'slide' && !s.combat && !lp)
    lp = V(0, 0.03, 0)
      .addScaledVector(V(s.dd.x, 0, s.dd.z), -0.35)
      .addScaledVector(rgt(m.yaw), -0.35);
  T.v.gR = gp;
  T.v.dR = gd;
  T.v.uR = gu;
  // la main gauche glisse entre l'arme et sa place libre, sans jamais sauter
  if (lp) {
    two = 1 - lpk;
    m.lf = lp.clone();
  } else {
    lf ||= at(-0.22, -0.05, -0.22);
    m.lf = m.lf ? m.lf.lerp(lf, 1 - Math.exp(-20 * dt)) : lf.clone();
    lp = m.lf.clone();
  }
  m.two = mix(m.two ?? two, two, 1 - Math.exp(-(m.short ? 18 : 24) * dt));
  if (lp) T.v.lp = lp;
  else delete m.off.lp;
  // jambes repliées : le point bas du personnage remonte d'un coup, le corps lui ne doit pas sauter à l'écran
  const tk = s.tuck || 0;
  if (tk !== (m.tk || 0)) {
    for (const n in m.out) if (!['dR', 'uR', 'dL', 'kL', 'kR'].includes(n)) m.out[n].y -= tk - (m.tk || 0);
    T.key += '#' + tk;
    m.key = '';
    m.tk = tk;
  }
  settle(m, T, dt, rate);
  m.key = T.key = T.key.split('#')[0];

  // --- pose finale
  const O = m.out,
    W = (n) => O[n].clone().add(p),
    B = m.b;
  m.qout.hip.normalize();
  const PW = W('pel');
  B.pelvis.position.copy(PW);
  B.pelvis.quaternion.copy(m.qout.hip);
  const waist = V(0, 0.1, 0).applyQuaternion(m.qout.hip).add(PW),
    cb = V(0, LEN.spine, 0).applyQuaternion(m.qout.ch).add(waist);
  B.spine.position.copy(waist);
  B.spine.quaternion.copy(m.qout.hip).slerp(m.qout.ch, 0.5);
  B.chest.position.copy(cb);
  B.chest.quaternion.copy(m.qout.ch);
  const nk = V(0, 0.37, 0).applyQuaternion(m.qout.ch).add(cb);
  B.head.position.copy(nk);
  {
    const d = m.qout.ch.clone().invert().multiply(m.qout.hd),
      a = 2 * Math.acos(cl(Math.abs(d.w), 0, 1));
    B.head.quaternion.copy(m.qout.ch).slerp(m.qout.hd, a > 1.25 ? 1.25 / a : 1);
  }
  for (const [S, si] of [
    ['L', -1],
    ['R', 1],
  ]) {
    const hp = V(si * 0.095, -0.02, 0)
        .applyQuaternion(m.qout.hip)
        .add(PW),
      ft = V(0, 0.085, 0)
        .applyQuaternion(m.qout['f' + S])
        .add(W('f' + S));
    limb(B['th' + S], B['sh' + S], hp, ft, LEN.th, LEN.sh, O['k' + S]);
    B['ft' + S].position.copy(ft);
    B['ft' + S].quaternion.copy(m.qout['f' + S]);
  }
  const sR = V(0.2, 0.25, 0).applyQuaternion(m.qout.ch).add(cb),
    sL = V(-0.2, 0.25, 0).applyQuaternion(m.qout.ch).add(cb),
    dn = V(0, -1, 0),
    cR = V(1, 0, 0).applyQuaternion(m.qout.ch),
    cB = V(0, 0, 1).applyQuaternion(m.qout.ch); // vers le dos : en course les coudes partent en arrière, pas sur les côtés
  m.rk = mix(
    m.rk || 0,
    mode === 'ground' && !s.combat && !(s.reload > 0) ? cl((sp - 2.2) / 2.5, 0, 1) : 0,
    1 - Math.exp(-14 * dt),
  );
  // verrou : lever, tirer, pousser, revenir
  const bu = s.bolt > 0 && s.bolt < 1 ? s.bolt : 0,
    bk = bu ? sm((bu - 0.28) / 0.2) - sm((bu - 0.56) / 0.2) : 0,
    bh = bu ? sm((bu - 0.06) / 0.16) - sm((bu - 0.84) / 0.16) : 0;
  if (m.gun[0].userData.bolt) m.gun[0].userData.bolt.position.z = 0.02 + bk * 0.1;
  const hold = (S, g, G, D, U, sho, si) => {
    qUF(U, D, g.quaternion);
    const x = V().crossVectors(D, U).normalize(),
      uu = V().crossVectors(x, D);
    qUF(uu, D, g.quaternion);
    g.position.copy(G);
    const wr = V(0, -0.045, 0.075).applyQuaternion(g.quaternion).add(G),
      pole = dn
        .clone()
        .addScaledVector(cR, si * mix(0.65, 0.12, m.rk))
        .addScaledVector(D, -0.25 * (1 - m.rk))
        .addScaledVector(cB, 1.3 * m.rk);
    if (flat) pole.addScaledVector(cR, si * 0.5).add(V(0, 0.35, 0)); // coudes écartés, posés au sol
    if (bh && S === 'R') wr.add(V(0.045 * bh, 0.1 * bh, -0.05 * bh + bk * 0.1).applyQuaternion(g.quaternion));
    const tgt = wr.clone();
    limb(B['ua' + S], B['fa' + S], sho, wr, LEN.ua, LEN.fa, pole);
    g.position.add(wr).sub(tgt);
    B['ha' + S].position.copy(wr);
    qUF(D.clone().addScaledVector(uu, 0.25), uu.clone().negate(), B['ha' + S].quaternion);
  };
  const dR = O.dR.clone().normalize();
  hold('R', m.gun[0], W('gR'), dR, O.uR.clone(), sR, 1);
  {
    const g = m.gun[0],
      u = g.userData,
      grip = (m.short ? V(-0.03, -0.055, 0.03) : V(-0.02, 0, u.fore)).applyQuaternion(g.quaternion).add(g.position),
      t = grip.lerp(W('lp'), 1 - m.two);
    limb(
      B.uaL,
      B.faL,
      sL,
      t,
      LEN.ua,
      LEN.fa,
      dn
        .clone()
        .addScaledVector(cR, mix(-0.5, -0.12, m.rk))
        .addScaledVector(cB, 1.3 * m.rk),
    );
    B.haL.position.copy(t);
    qUF(t.clone().sub(B.faL.position), dR.clone(), B.haL.quaternion);
    if (u.slide) {
      // culasse : recule à chaque tir, reste ouverte pendant le rechargement ; chargeur : tombe, puis remonte
      const r = s.reload > 0 ? 1 - s.reload : 1;
      u.slide.position.z = r < 0.8 ? 0.04 * sm(r / 0.06) : 0.045 * cl(m.rec * 1.7 - 0.7, 0, 1);
      const d = r < 0.3 ? (r / 0.3) ** 2 * 0.5 : r < 0.62 ? 0.13 * (1 - sm((r - 0.5) / 0.12)) : 0;
      u.mag.position.set(0, -0.05 - d * 0.94, 0.023 + d * 0.33);
      u.mag.visible = r < 0.3 || r > 0.42;
    }
  }
  m.gun.forEach((g, i) => m.muzzle[i].set(0, g.userData.my, g.userData.muzzle).applyQuaternion(g.quaternion).add(g.position));
  m.gunDir.copy(dR);
  if (m.cloth)
    coatStep(
      m,
      dt,
      p.y,
      mode === 'cover' && s.cover.top > 0.9 && (m.cv?.aw ?? 0) < 0.5
        ? { x: s.cover.n.x, z: s.cover.n.z, k: s.cover.n.x * p.x + s.cover.n.z * p.z - s.cover.d }
        : null,
    );
}
/* Volumes touchés par les balles : des capsules calées sur la pose réelle, au plus près du mannequin.
   Chaque entrée : [centre, rayon, zone, bout A, bout B]. */
const HB = [
  ['head', 0, 0.095, 0, 0, 0.15, 0, 0.106, 'head'],
  ['chest', -0.1, 0.2, 0, 0.1, 0.2, 0, 0.128, 'body'],
  ['chest', -0.055, 0.06, 0, 0.055, 0.06, 0, 0.118, 'body'],
  ['chest', 0, 0.28, 0, 0, 0.36, 0, 0.065, 'body'],
  ['spine', -0.045, 0.05, 0, 0.045, 0.05, 0, 0.112, 'belly'],
  ['pelvis', -0.075, 0, 0, 0.075, 0, 0, 0.115, 'belly'],
];
for (const s of ['L', 'R'])
  HB.push(
    ['ua' + s, 0, 0, 0, 0, LEN.ua, 0, 0.062, 'arm'],
    ['fa' + s, 0, 0, 0, 0, LEN.fa + 0.06, 0, 0.05, 'arm'],
    ['th' + s, 0, 0.03, 0, 0, LEN.th, 0, 0.084, 'leg'],
    ['sh' + s, 0, 0, 0, 0, LEN.sh, 0, 0.062, 'leg'],
    ['ft' + s, 0, -0.035, 0.03, 0, -0.035, -0.17, 0.05, 'leg'],
  );
export function hitSpheres(m) {
  return HB.map(([n, ax, ay, az, bx, by, bz, r, part]) => {
    const g = m.b[n],
      a = V(ax, ay, az).applyQuaternion(g.quaternion).add(g.position),
      b = V(bx, by, bz).applyQuaternion(g.quaternion).add(g.position);
    return [a.clone().lerp(b, 0.5), r, part, a, b];
  });
}
/* Renvoie l'impact le plus proche et la zone la plus vitale traversée :
   un bras levé devant le visage ne protège jamais la tête. Tir à bout portant compris. */
const RANK = { head: 4, body: 3, belly: 2, leg: 1, arm: 0 };
export function raySpheres(list, o, d, max) {
  let t = max,
    part = null,
    far = Infinity;
  const H = [];
  for (const [, r, n, a, b] of list) {
    // plus courte distance entre le rayon et l'axe de la capsule
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      wx = a.x - o.x,
      wy = a.y - o.y,
      wz = a.z - o.z,
      uu = ux * ux + uy * uy + uz * uz,
      ud = ux * d.x + uy * d.y + uz * d.z,
      uw = ux * wx + uy * wy + uz * wz,
      wd = wx * d.x + wy * d.y + wz * d.z,
      den = uu - ud * ud,
      k = cl(den > 1e-9 ? (ud * wd - uw) / den : 0, 0, 1),
      x = wx + ux * k,
      y = wy + uy * k,
      z = wz + uz * k,
      s = x * d.x + y * d.y + z * d.z,
      q = x * x + y * y + z * z - s * s;
    if (q > r * r) continue;
    const w = Math.sqrt(r * r - Math.max(0, q));
    if (s + w < 0) continue;
    const h = Math.max(0, s - w);
    H.push(h, n);
    if (h < t) {
      t = h;
      far = h + 1.1;
    }
  }
  if (far === Infinity) return null;
  for (let i = 0; i < H.length; i += 2) if (H[i] <= far && (part === null || RANK[H[i + 1]] > RANK[part])) part = H[i + 1];
  return { t, part };
}
export function flinch(m, d, k = 1) {
  m.fvx += d.x * 5 * k;
  m.fvz += d.z * 5 * k;
}
export { V, qUF, wrap, cl, mix, sm, fwd, rgt, yawOf };
