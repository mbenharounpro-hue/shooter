// Décor : boîtes fusionnées par matière, quadrillage au mètre, panneaux, ciel, cibles.
import * as THREE from 'three';
import { B, COL } from './level.js';
const grid = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.035})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 12, 1 + Math.random() * 3);
  }
  x.fillStyle = 'rgba(0,0,0,.05)';
  x.fillRect(0, 0, 128, 128);
  x.fillRect(128, 128, 128, 128);
  x.strokeStyle = 'rgba(0,0,0,.2)';
  x.lineWidth = 2;
  x.strokeRect(0, 0, 128, 128);
  x.strokeRect(128, 128, 128, 128);
  x.strokeStyle = 'rgba(0,0,0,.3)';
  x.lineWidth = 3;
  x.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
function merged(list) {
  const p = [],
    n = [],
    u = [],
    c = [],
    ix = [];
  let k = 0;
  for (const b of list) {
    const { x1, x2, y1, y2, z1, z2 } = b,
      F = [
        [
          [x2, z2, x2, z1],
          [1, 0, 0],
        ],
        [
          [x1, z1, x1, z2],
          [-1, 0, 0],
        ],
        [
          [x1, z2, x2, z2],
          [0, 0, 1],
        ],
        [
          [x2, z1, x1, z1],
          [0, 0, -1],
        ],
      ],
      lo = y1 <= 0.01 ? 0.6 : 0.82;
    for (const [[ax, az, bx, bz], N] of F) {
      p.push(ax, y1, az, bx, y1, bz, bx, y2, bz, ax, y2, az);
      for (let i = 0; i < 4; i++) n.push(...N);
      const a = N[0] ? az : ax,
        e = N[0] ? bz : bx;
      u.push(a / 2, y1 / 2, e / 2, y1 / 2, e / 2, y2 / 2, a / 2, y2 / 2);
      c.push(lo, lo, lo, lo, lo, lo, 1, 1, 1, 1, 1, 1);
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      k += 4;
    }
    for (const [y, N, o] of [
      [y2, 1, [x1, z2, x2, z2, x2, z1, x1, z1]],
      [y1, -1, [x1, z1, x2, z1, x2, z2, x1, z2]],
    ]) {
      for (let i = 0; i < 4; i++) {
        p.push(o[i * 2], y, o[i * 2 + 1]);
        n.push(0, N, 0);
        u.push(o[i * 2] / 2, o[i * 2 + 1] / 2);
        c.push(1, 1, 1);
      }
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      k += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [a, v, s] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['uv', u, 2],
    ['color', c, 3],
  ])
    g.setAttribute(a, new THREE.Float32BufferAttribute(v, s));
  g.setIndex(ix);
  return g;
}
export function sign(text, { w = 4, h = 1, bg = null, fg = '#f6f1e6', size = 150, sub = '' } = {}) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  const x = c.getContext('2d');
  if (bg) {
    x.fillStyle = bg;
    x.fillRect(0, 0, c.width, c.height);
  }
  x.fillStyle = fg;
  x.textBaseline = 'middle';
  let s = size;
  do {
    x.font = `800 ${s}px "Saira Condensed", "Arial Narrow", sans-serif`;
    s -= 4;
  } while (x.measureText(text).width > 960);
  x.fillText(text, 32, sub ? c.height * 0.36 : c.height / 2 + 4);
  if (sub) {
    let q = size * 0.42;
    do {
      x.font = `500 ${q}px "Saira Condensed", "Arial Narrow", sans-serif`;
      q -= 2;
    } while (x.measureText(sub).width > 960);
    x.fillText(sub, 34, c.height * 0.76);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }),
  );
}
function blocks(parent, list, col = {}) {
  const by = {};
  for (const b of list) (by[(b.c || b.t) + '|' + b.t] ||= []).push(b);
  for (const k in by) {
    const [c, t] = k.split('|');
    const m = new THREE.Mesh(
      merged(by[k]),
      new THREE.MeshStandardMaterial({
        color: col[c] || COL[c] || col[t] || COL[t],
        map: grid,
        vertexColors: true,
        roughness: t === 'floor' ? 0.95 : 0.82,
      }),
    );
    m.castShadow = t !== 'floor';
    m.receiveShadow = true;
    parent.add(m);
  }
}
// Décor d'une carte de match ; l'ancien est libéré
let cur = null;
export function showMap(scene, map) {
  if (cur) {
    scene.remove(cur);
    cur.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        if (o.material.map && o.material.map !== grid) o.material.map.dispose();
        o.material.dispose();
      }
    });
    cur = null;
  }
  if (!map) return;
  cur = new THREE.Group();
  blocks(cur, map.boxes, map.col);
  for (const k of [1, -1]) {
    const m = sign(map.n.toUpperCase(), { w: 7, h: 1.8 });
    m.position.set(0, 4.4, k * (map.lim.z2 - 0.03));
    m.rotation.y = k > 0 ? Math.PI : 0;
    cur.add(m);
  }
  scene.add(cur);
}
export function build(scene, base) {
  blocks(base, B);
  // ciel de fin d'après-midi
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { s: { value: new THREE.Vector3(-0.62, 0.42, 0.5).normalize() } },
      vertexShader:
        'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec3 d;uniform vec3 s;void main(){float h=clamp(d.y,-.1,1.);vec3 c=mix(vec3(.93,.62,.42),vec3(.47,.6,.68),smoothstep(0.,.34,h));c=mix(c,vec3(.13,.27,.42),smoothstep(.25,.95,h));float k=max(dot(normalize(d),s),0.);c+=vec3(1.,.6,.3)*pow(k,9.)*.38+vec3(1.4,1.1,.8)*smoothstep(.9988,.9994,k);gl_FragColor=vec4(c,1.);}',
    }),
  );
  scene.add(sky);
  scene.fog = new THREE.Fog('#c99f80', 70, 260);
  // ville au loin
  let sd = 7;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
    far = [];
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2,
      r = 105 + rnd() * 75,
      w = 7 + rnd() * 13,
      h = 8 + rnd() * rnd() * 52,
      x = 12 + Math.cos(a) * r * 1.15,
      z = Math.sin(a) * r;
    far.push({ x1: x - w / 2, x2: x + w / 2, z1: z - w / 2, z2: z + w / 2, y1: -4, y2: h });
  }
  scene.add(new THREE.Mesh(merged(far), new THREE.MeshStandardMaterial({ color: '#8f8078', vertexColors: true, roughness: 1 })));
  const gnd = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.MeshStandardMaterial({ color: '#6f675d', roughness: 1 }),
  );
  gnd.rotation.x = -Math.PI / 2;
  gnd.position.y = -1.02;
  scene.add(gnd);
  const put = (m, x, y, z, ry = 0, flat = false) => {
    m.position.set(x, y, z);
    if (flat) m.rotation.set(-Math.PI / 2, 0, ry);
    else m.rotation.y = ry;
    base.add(m);
    return m;
  };
  const A = '#e2502f',
    T = '#1f9e93';
  put(sign('PARCOURS', { w: 5, h: 1.3 }), -8.6, 0.02, 0, Math.PI / 2, true);
  put(sign('STAND DE TIR', { w: 5, h: 1.3 }), 8.6, 0.02, 0, -Math.PI / 2, true);
  put(sign('COUVERTS', { w: 5, h: 1.3 }), 6.5, 0.02, -9.5, 0, true);
  put(sign('ARÈNE', { w: 5, h: 1.3 }), 0, 0.02, 10.5, Math.PI, true);
  put(sign('Parcours', { w: 5, h: 1.5, bg: T, sub: 'Huit étapes contre la montre' }), -11.95, 2.2, -6.9, Math.PI / 2);
  put(sign('Stand de tir', { w: 5, h: 1.5, bg: A, sub: 'Cibles à 10, 20, 35 et 50 m' }), 12.95, 2.2, -10, -Math.PI / 2);
  put(sign('Arène', { w: 4, h: 1.2, bg: '#33363c', sub: 'Bots et ralenti par ligne de vue' }), 5.4, 3.2, 14.35, Math.PI);
  put(sign('Couvert', { w: 4, h: 1.2, bg: '#b88417', sub: 'Avance de muret en muret' }), 2.2, 2.3, -14.9, 0);
  // étapes du parcours
  const st = (t, s, x, y, z, ry) => put(sign(t, { w: 2.4, h: 0.8, bg: T, sub: s, size: 130 }), x, y, z, ry);
  st('Saute le muret', 'en sprintant', -18, 2.4, -3.97, 0);
  st('Glisse', 'sprint puis accroupi', -28.5, 2.4, -3.97, 0);
  st('Grimpe', 'saute face au mur', -36.2, 2.6, -3.97, 0);
  st('Cours sur le mur', 'saut, garde la direction', -45.97, 3.6, 1.4, Math.PI / 2);
  st('D’un mur à l’autre', 'saute, puis saute encore', -38.02, 4.4, -24, -Math.PI / 2).position.set(-37.96, 5, -20.95);
  st('Plonge', 'shootdodge dans la vitre', -23.6, 6.6, -23.97, 0);
  for (const d of [10, 20, 35, 50]) put(sign(d + ' m', { w: 2.4, h: 0.9, size: 220 }), 18 + d, 0.02, -12, -Math.PI / 2, true);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 24), new THREE.MeshBasicMaterial({ color: A }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(16.2, 0.015, 0);
  base.add(line);
}
export function gate(scene, b) {
  // portique d'un point de passage
  const [x1, x2, z1, z2, y1, y2] = b,
    alongX = x2 - x1 < z2 - z1,
    g = new THREE.Group(),
    m = new THREE.MeshBasicMaterial({
      color: '#2ad1c0',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
    w = alongX ? z2 - z1 : x2 - x1,
    h = Math.min(3, y2 - y1),
    p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  if (alongX) p.rotation.y = Math.PI / 2;
  g.add(p);
  const e = new THREE.LineSegments(
    new THREE.EdgesGeometry(p.geometry),
    new THREE.LineBasicMaterial({ color: '#5ff0e0', toneMapped: false }),
  );
  e.rotation.copy(p.rotation);
  g.add(e);
  g.position.set((x1 + x2) / 2, y1 + h / 2 + 0.02, (z1 + z2) / 2);
  g.userData.m = m;
  scene.add(g);
  return g;
}
const bodyG = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.2, 0);
    s.lineTo(0.2, 0);
    s.lineTo(0.27, 0.62);
    s.quadraticCurveTo(0.27, 0.78, 0.12, 0.8);
    s.lineTo(-0.12, 0.8);
    s.quadraticCurveTo(-0.27, 0.78, -0.27, 0.62);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
  })(),
  headG = new THREE.CylinderGeometry(0.15, 0.15, 0.03, 28).rotateX(Math.PI / 2).translate(0, 0.96, 0.015);
export function target(scene, x, y, z, o = {}) {
  // silhouette d'acier basculante, tournée vers -x
  const g = new THREE.Group(),
    m = new THREE.MeshStandardMaterial({ color: '#f1ece0', roughness: 0.5, metalness: 0.1 }),
    r = new THREE.MeshStandardMaterial({ color: '#e2502f', roughness: 0.5 }),
    k = new THREE.MeshStandardMaterial({ color: '#333', roughness: 0.6, metalness: 0.5 });
  for (const [G, M] of [
    [bodyG, m],
    [headG, r],
  ]) {
    const q = new THREE.Mesh(G, M);
    q.castShadow = true;
    g.add(q);
  }
  const c = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), r);
  c.position.set(0, 0.52, 0.034);
  g.add(c);
  const piv = new THREE.Group();
  piv.position.set(x, y + 0.45, z);
  piv.rotation.y = -Math.PI / 2;
  piv.add(g);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.2), k);
  base.position.set(0, -0.225, 0);
  base.castShadow = true;
  piv.add(base);
  scene.add(piv);
  return { piv, g, m, x, y: y + 0.45, z, z0: z, up: 1, want: 1, sw: 0, swv: 0, t: 0, flash: 0, ...o };
}
