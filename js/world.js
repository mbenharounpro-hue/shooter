// Décor : boîtes fusionnées par matière, quadrillage au mètre, panneaux, ciel, cibles.
import * as THREE from 'three';
import { ANG0, AO, ARENE, B, BARS0, COL, FACADES } from './level.js';
// ---- Frutiger Aero ----
// carreaux de verre laqué : joints clairs, grain à peine visible
const grid = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#eef6fa';
  x.fillRect(0, 0, 256, 256);
  for (const [a, b, k] of [
    [0, 0, 0.94],
    [128, 128, 0.94],
    [128, 0, 1],
    [0, 128, 1],
  ]) {
    const g = x.createLinearGradient(a, b, a + 128, b + 128);
    g.addColorStop(0, `rgba(255,255,255,${k})`);
    g.addColorStop(1, `rgba(214,232,242,${k})`);
    x.fillStyle = g;
    x.fillRect(a, b, 128, 128);
  }
  x.strokeStyle = 'rgba(255,255,255,.95)';
  x.lineWidth = 3;
  for (const a of [0, 128, 256]) {
    x.beginPath();
    x.moveTo(a, 0);
    x.lineTo(a, 256);
    x.moveTo(0, a);
    x.lineTo(256, a);
    x.stroke();
  }
  x.strokeStyle = 'rgba(60,110,150,.22)';
  x.lineWidth = 1;
  for (const a of [2, 130]) {
    x.beginPath();
    x.moveTo(a, 0);
    x.lineTo(a, 256);
    x.moveTo(0, a);
    x.lineTo(256, a);
    x.stroke();
  }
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
    fc = [], // place du point sur sa face (mètres) et taille de la face : sert aux arêtes claires et au reflet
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
      lo = y1 <= 0.01 ? 0.74 : 0.88;
    for (const [[ax, az, bx, bz], N] of F) {
      p.push(ax, y1, az, bx, y1, bz, bx, y2, bz, ax, y2, az);
      for (let i = 0; i < 4; i++) n.push(...N);
      const a = N[0] ? az : ax,
        e = N[0] ? bz : bx;
      u.push(a / 2, y1 / 2, e / 2, y1 / 2, e / 2, y2 / 2, a / 2, y2 / 2);
      c.push(lo, lo, lo, lo, lo, lo, 1, 1, 1, 1, 1, 1);
      const W = Math.abs(e - a),
        H = y2 - y1;
      fc.push(0, 0, W, H, W, 0, W, H, W, H, W, H, 0, H, W, H);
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
        fc.push(o[i * 2] - x1, o[i * 2 + 1] - z1, x2 - x1, -(z2 - z1)); // hauteur négative : face horizontale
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
    ['fc', fc, 4],
  ])
    g.setAttribute(a, new THREE.Float32BufferAttribute(v, s));
  g.setIndex(ix);
  return g;
}
export function sign(text, { w = 4, h = 1, bg = null, fg = '#ffffff', size = 150, sub = '' } = {}) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  const x = c.getContext('2d');
  if (bg) {
    // plaque brillante : dégradé, moitié haute plus claire, liseré blanc
    const r = Math.min(60, c.height * 0.18),
      g = x.createLinearGradient(0, 0, 0, c.height);
    x.beginPath();
    x.roundRect(6, 6, c.width - 12, c.height - 12, r);
    x.fillStyle = bg;
    x.fill();
    g.addColorStop(0, 'rgba(255,255,255,.62)');
    g.addColorStop(0.47, 'rgba(255,255,255,.16)');
    g.addColorStop(0.48, 'rgba(0,20,60,.1)');
    g.addColorStop(1, 'rgba(255,255,255,.22)');
    x.fillStyle = g;
    x.fill();
    x.lineWidth = 9;
    x.strokeStyle = 'rgba(255,255,255,.9)';
    x.stroke();
    x.shadowColor = 'rgba(0,30,80,.55)';
    x.shadowBlur = 14;
  }
  x.fillStyle = fg;
  x.textBaseline = 'middle';
  let s = size;
  do {
    x.font = `800 ${s}px "Istok Web", "Segoe UI", sans-serif`;
    s -= 4;
  } while (x.measureText(text).width > 960);
  x.fillText(text, 32, sub ? c.height * 0.36 : c.height / 2 + 4);
  if (sub) {
    let q = size * 0.42;
    do {
      x.font = `500 ${q}px "Istok Web", "Segoe UI", sans-serif`;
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
/* Laque façon Aero : arête blanche, moitié haute plus claire avec une coupe nette, reflets du ciel. */
function gel(o) {
  const m = new THREE.MeshStandardMaterial(o);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fc;varying vec4 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=fc;'); // prettier-ignore
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vF;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        {
          float H=abs(vF.w);
          vec2 e=min(vF.xy,vec2(vF.z,H)-vF.xy);
          float d=min(e.x,e.y),w=fwidth(d)+.0001,big=step(14.,max(vF.z,H));
          float rim=1.-smoothstep(.028,.028+w*1.5,d);
          diffuseColor.rgb*=mix(.9,1.,smoothstep(.0,.4,d));
          if(vF.w>0.){float h=vF.y/H;float cut=.56+.05*sin(vF.x*1.1);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),smoothstep(cut-.004,cut+.004,h)*(.1+.16*h)*(1.-big*.6));}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),rim*.75*(1.-big));
        }`,
    );
  };
  m.customProgramCacheKey = () => 'gel';
  return m;
}
function blocks(parent, list, col = {}) {
  const by = {};
  for (const b of list) (by[(b.c || b.t) + '|' + b.t] ||= []).push(b);
  for (const k in by) {
    const [c, t] = k.split('|');
    const hue = col[c] || COL[c] || col[t] || COL[t],
      warm = new THREE.Color(hue),
      m = new THREE.Mesh(
        merged(by[k]),
        gel({
          color: hue,
          // à l'ombre, la lumière bleue du ciel ternit les teintes chaudes : elles gardent un peu de leur éclat
          emissive: hue,
          emissiveIntensity: warm.r > warm.b * 1.15 && t !== 'floor' ? 0.2 : 0,
          map: grid,
          vertexColors: true,
          roughness: t === 'floor' ? 0.16 : c === 'haie' || c === 'herbe' || c === 'planter' ? 0.7 : 0.24,
          metalness: t === 'floor' ? 0.08 : 0,
        }),
      );
    m.castShadow = t !== 'floor';
    m.receiveShadow = true;
    parent.add(m);
  }
}
// couronne d'herbe sur les murs d'enceinte : repère visuel, sans collision
const grass = (list) =>
  list
    .filter((b) => b.t === 'wall' && b.y2 - b.y1 >= 4.5)
    .map((b) => ({
      x1: b.x1 - 0.12,
      x2: b.x2 + 0.12,
      z1: b.z1 - 0.12,
      z2: b.z2 + 0.12,
      y1: b.y2 - 0.22,
      y2: b.y2 + 0.28,
      t: 'high',
      c: 'herbe',
    }));
// lierre qui retombe du haut des murs d'enceinte
const vine = (() => {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d');
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const l = 30 + r() * r() * 215;
    let px = (i / 46) * 512 + r() * 10;
    for (let y = -6; y < l; y += 5) {
      px += (r() - 0.5) * 4;
      x.fillStyle = `hsl(${82 + r() * 26},${62 + r() * 18}%,${30 + r() * 26}%)`;
      const k = 1 - (y / l) * 0.55;
      x.beginPath();
      x.ellipse(px + (r() - 0.5) * 14, y, 7 * k, 4.4 * k, r() * 3, 0, 7);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
function ivy(parent, list) {
  const p = [],
    n = [],
    u = [],
    ix = [];
  let k = 0;
  for (const b of list) {
    if (b.t !== 'wall' || b.y2 - b.y1 < 4.5) continue;
    const alongX = b.x2 - b.x1 > b.z2 - b.z1,
      [a, e] = alongX ? [b.x1, b.x2] : [b.z1, b.z2],
      top = b.y2 + 0.05,
      bot = top - 2.4;
    for (const s of [-1, 1]) {
      const w = (alongX ? (s > 0 ? b.z2 : b.z1) : s > 0 ? b.x2 : b.x1) + s * 0.03;
      for (const [q, y] of [
        [a, bot],
        [e, bot],
        [e, top],
        [a, top],
      ]) {
        alongX ? p.push(q, y, w) : p.push(w, y, q);
        alongX ? n.push(0, 0, s) : n.push(s, 0, 0);
        u.push(q / 4.8, y === top ? 1 : 0);
      }
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      k += 4;
    }
  }
  if (!k) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ map: vine, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }),
  );
  m.receiveShadow = true;
  parent.add(m);
}
// Décor d'une carte de match ; l'ancien est libéré
let cur = null;
// barres de balancier : tube orange vif, collerettes contre les murs
function tubes(group, L) {
  const m = new THREE.MeshStandardMaterial({ color: '#ff8a1f', roughness: 0.28, metalness: 0.15, emissive: '#ff6a00', emissiveIntensity: 0.22 }),
    k = new THREE.MeshStandardMaterial({ color: '#f4fbff', roughness: 0.35 });
  for (const b of L) {
    const g = new THREE.Group(),
      t = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, b.h * 2, 14), m);
    g.add(t);
    for (const s of [1, -1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 18), k);
      c.position.y = s * (b.h - 0.025);
      g.add(c);
    }
    g.position.set(b.x, b.y, b.z);
    if (b.ax === 'x') g.rotation.z = Math.PI / 2;
    else g.rotation.x = Math.PI / 2;
    g.traverse((o) => (o.castShadow = o.isMesh));
    group.add(g);
  }
}
// barre d'angle : tube rouge en biais devant l'angle, tenu par deux pattes
function coins(group, L) {
  const m = new THREE.MeshStandardMaterial({ color: '#f0203a', roughness: 0.25, metalness: 0.15, emissive: '#ff0a2a', emissiveIntensity: 0.3 }),
    k = new THREE.MeshStandardMaterial({ color: '#f4fbff', roughness: 0.35 }),
    tube = (a, b, r, mt) => {
      const d = b.clone().sub(a),
        q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), mt);
      q.position.copy(a).addScaledVector(d, 0.5);
      q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      q.castShadow = true;
      group.add(q);
    };
  for (const b of L) {
    const P = (x, z) => new THREE.Vector3(b.x + b.sx * x, b.y, b.z + b.sz * z),
      a = P(AO, 0.02),
      c = P(0.02, AO);
    tube(a, c, 0.06, m);
    tube(a, P(0, -0.34), 0.045, m);
    tube(c, P(-0.34, 0), 0.045, m);
    for (const q of [a, c]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), m);
      s.position.copy(q);
      group.add(s);
    }
    for (const [x, z, r] of [[0.02, -0.34, 'z'], [-0.34, 0.02, 'x']]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 18), k);
      s.position.copy(P(x, z));
      s.rotation[r] = Math.PI / 2;
      group.add(s);
    }
  } // prettier-ignore
}
export function showMap(scene, map) {
  if (cur) {
    scene.remove(cur);
    cur.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        if (o.material.map && o.material.map !== grid && o.material.map !== vine) o.material.map.dispose();
        o.material.dispose();
      }
    });
    cur = null;
  }
  if (!map) return;
  cur = new THREE.Group();
  blocks(cur, [...map.boxes, ...grass(map.boxes)], map.col);
  ivy(cur, map.boxes);
  if (map.fen) fenetres(cur, map.boxes.filter((b) => map.fen.includes(b.c || b.t)).map((b) => (b.t === 'wall' ? { ...b, y1: 3.2 } : b)));
  if (map.bars?.length) tubes(cur, map.bars);
  if (map.angles?.length) coins(cur, map.angles);
  for (const k of [1, -1]) {
    const m = sign(map.n.toUpperCase(), map.fen ? { w: 7.6, h: 1.9, bg: '#17a9c9' } : { w: 7, h: 1.8 });
    m.position.set(0, 4.7, k * (map.lim.z2 - 0.06));
    m.rotation.y = k > 0 ? Math.PI : 0;
    cur.add(m);
  }
  scene.add(cur);
}
/* Fenêtres des immeubles : une rangée par étage de 3 m, cadre blanc et vitre turquoise. */
function fenetres(parent, L) {
  const cad = [],
    vit = [];
  for (const b of L)
    for (const ax of ['x', 'z']) {
      const lo = b[ax + '1'],
        hi = b[ax + '2'],
        n = Math.floor((hi - lo - 0.8) / 2.1),
        o = ax === 'x' ? 'z' : 'x';
      if (n < 1) continue;
      const g = (hi - lo) / n;
      for (let y = b.y1 + 1; y + 1.3 < b.y2 - 0.25; y += 2.9)
        for (let i = 0; i < n; i++) {
          const c = lo + g * (i + 0.5);
          for (const s of [-1, 1]) {
            const f = s < 0 ? b[o + '1'] : b[o + '2'],
              q = (r, e) => ({ [ax + '1']: c - r, [ax + '2']: c + r, [o + '1']: Math.min(f, f + s * e), [o + '2']: Math.max(f, f + s * e) });
            cad.push({ ...q(0.68, 0.02), y1: y - 0.08, y2: y + 1.38 });
            vit.push({ ...q(0.6, 0.032), y1: y, y2: y + 1.3 });
          }
        }
    }
  for (const [l, col, r] of [[cad, '#ffffff', 0.4], [vit, '#38bfe2', 0.08]]) {
    const m = new THREE.Mesh(merged(l), gel({ color: col, vertexColors: true, roughness: r, metalness: r < 0.2 ? 0.15 : 0 }));
    m.receiveShadow = true;
    parent.add(m);
  } // prettier-ignore
}
export function build(scene, base) {
  blocks(base, [...B, ...grass(B)]);
  ivy(base, B);
  if (BARS0.length) tubes(base, BARS0);
  coins(base, ANG0);
  fenetres(base, FACADES);
  scene.add(makeSky());
  scene.fog = new THREE.Fog('#bfe6fa', 110, 380);
  let sd = 7;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  // eau calme, collines d'herbe, tours de verre
  const water = new THREE.Mesh(new THREE.CircleGeometry(420, 64), new THREE.MeshStandardMaterial({ color: '#1f8fdc', roughness: 0.07, metalness: 0.25 })); // prettier-ignore
  water.rotation.x = -Math.PI / 2;
  water.position.set(12, -1.05, 0);
  scene.add(water);
  const inst = (g, m, n) => {
    const q = new THREE.InstancedMesh(g, m, n);
    q.frustumCulled = false;
    scene.add(q);
    return q;
  };
  const O = new THREE.Object3D(),
    col = new THREE.Color(),
    hills = inst(new THREE.SphereGeometry(1, 40, 20), new THREE.MeshStandardMaterial({ roughness: 0.75 }), 34);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rnd() * 0.12,
      near = i % 3 === 0,
      r = near ? 105 + rnd() * 18 : 165 + rnd() * 60;
    O.position.set(12 + Math.cos(a) * r * 1.12, -3, Math.sin(a) * r);
    O.scale.set(26 + rnd() * 34, (near ? 5 : 12) + rnd() * 13, 20 + rnd() * 26);
    O.rotation.set(0, -a + Math.PI / 2, 0);
    O.updateMatrix();
    hills.setMatrixAt(i, O.matrix);
    hills.setColorAt(i, col.setHSL(0.25 + rnd() * 0.035, 0.66, 0.43 + rnd() * 0.07));
  }
  const N = 20,
    glassM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0.55 }),
    tower = inst(new THREE.CylinderGeometry(1, 1.12, 1, 28, 1), glassM, N),
    dome = inst(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glassM, N),
    ring = inst(
      new THREE.TorusGeometry(1.08, 0.045, 8, 40),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 }),
      N * 3,
    );
  for (let i = 0; i < N; i++) {
    const a = (Math.floor(i / 2) / 10) * Math.PI * 2 + rnd() * 0.3,
      r = 128 + rnd() * 62,
      w = 4 + rnd() * 5.5,
      h = 14 + rnd() * rnd() * 58,
      x = 12 + Math.cos(a) * r * 1.12,
      z = Math.sin(a) * r;
    O.rotation.set(0, 0, 0);
    O.position.set(x, h / 2 - 3, z);
    O.scale.set(w, h, w);
    O.updateMatrix();
    tower.setMatrixAt(i, O.matrix);
    col.setHSL(0.54 + rnd() * 0.05, 0.7, 0.55 + rnd() * 0.2);
    tower.setColorAt(i, col);
    O.position.y = h - 3;
    O.scale.set(w, w * 0.8, w);
    O.updateMatrix();
    dome.setMatrixAt(i, O.matrix);
    dome.setColorAt(i, col);
    for (let k = 0; k < 3; k++) {
      O.position.y = h * (0.35 + k * 0.28) - 3;
      O.rotation.set(Math.PI / 2, 0, 0);
      O.scale.set(w, w, w);
      O.updateMatrix();
      ring.setMatrixAt(i * 3 + k, O.matrix);
    }
  }
  // ville blanche : barres et tours à fenêtres turquoise, toits plantés, grues
  {
    const wc = document.createElement('canvas');
    wc.width = wc.height = 256;
    const x = wc.getContext('2d');
    x.fillStyle = '#fbfeff';
    x.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4; i++) {
        const g = x.createLinearGradient(0, j * 64 + 14, 0, j * 64 + 50);
        g.addColorStop(0, '#8fe9f7');
        g.addColorStop(0.5, i * 7 + j * 3 === 13 ? '#e9fbff' : '#35bfe0');
        g.addColorStop(1, '#1378c4');
        x.fillStyle = g;
        x.beginPath();
        x.roundRect(i * 64 + 6, j * 64 + 14, 52, 34, 6);
        x.fill();
        x.fillStyle = 'rgba(255,255,255,.35)';
        x.fillRect(i * 64 + 6, j * 64 + 14, 52, 12);
      }
    const wt = new THREE.CanvasTexture(wc);
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    wt.colorSpace = THREE.SRGBColorSpace;
    wt.anisotropy = 4;
    const city = [],
      green = [];
    for (let i = 0; i < 44; i++) {
      const a = (Math.floor(i / 5) / 9) * Math.PI * 2 + 0.2 + rnd() * 0.42,
        r = 104 + rnd() * 74,
        w = 9 + rnd() * 12,
        d = 9 + rnd() * 10,
        h = 12 + rnd() * rnd() * 64,
        bx = 12 + Math.cos(a) * r * 1.14,
        bz = Math.sin(a) * r,
        b = { x1: bx - w / 2, x2: bx + w / 2, z1: bz - d / 2, z2: bz + d / 2, y1: -3, y2: h };
      city.push(b);
      if (i % 2)
        city.push({ x1: bx - w * 0.28, x2: bx + w * 0.28, z1: bz - d * 0.28, z2: bz + d * 0.28, y1: h, y2: h + 5 + rnd() * 9 });
      green.push({ x1: b.x1 - 0.25, x2: b.x2 + 0.25, z1: b.z1 - 0.25, z2: b.z2 + 0.25, y1: h, y2: h + 0.9 });
    }
    const g = merged(city),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
    scene.add(
      new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: wt, vertexColors: true, roughness: 0.22, metalness: 0.05 })),
    );
    scene.add(
      new THREE.Mesh(merged(green), new THREE.MeshStandardMaterial({ color: '#7fd02f', vertexColors: true, roughness: 0.7 })),
    );
    const crane = [];
    for (const [cx, cz, h, l] of [
      [-70, -86, 52, 30],
      [104, 78, 58, 34],
      [112, -78, 46, 28],
    ]) {
      crane.push({ x1: cx - 0.8, x2: cx + 0.8, z1: cz - 0.8, z2: cz + 0.8, y1: -2, y2: h + 5 });
      crane.push({ x1: cx - l * 0.35, x2: cx + l, z1: cz - 0.5, z2: cz + 0.5, y1: h, y2: h + 1.2 });
      crane.push({ x1: cx - l * 0.35, x2: cx - l * 0.22, z1: cz - 1.4, z2: cz + 1.4, y1: h - 3, y2: h });
      crane.push({ x1: cx + l * 0.72, x2: cx + l * 0.72 + 0.12, z1: cz - 0.06, z2: cz + 0.06, y1: h - 16, y2: h });
    }
    scene.add(
      new THREE.Mesh(merged(crane), new THREE.MeshStandardMaterial({ color: '#27c3e0', vertexColors: true, roughness: 0.35 })),
    );
  }
  // éoliennes
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }),
    blade = new THREE.ConeGeometry(0.55, 11, 8).translate(0, 5.5, 0);
  for (const [x, z, h] of [
    [-92, -70, 34],
    [-104, -28, 28],
    [118, 62, 36],
    [70, 104, 30],
    [128, -60, 30],
  ]) {
    const g = new THREE.Group(),
      m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, h, 14), white),
      rot = new THREE.Group();
    m.position.y = h / 2;
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(blade, white);
      b.rotation.z = (k * Math.PI * 2) / 3;
      b.scale.z = 0.35;
      rot.add(b);
    }
    rot.position.set(0, h, 1.2);
    g.add(m, rot);
    g.position.set(x, -2, z);
    g.rotation.y = Math.atan2(12 - x, -z);
    scene.add(g);
    spin.push(rot);
  }
  // bulles, toujours au-dessus du jeu
  bub = inst(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', // prettier-ignore
      fragmentShader: 'varying vec3 n,v;void main(){float f=pow(1.-abs(dot(n,v)),2.4);vec3 c=mix(vec3(.75,.95,1.),vec3(1.,.85,1.),.5+.5*sin(n.y*5.+n.x*3.));float s=smoothstep(.965,.985,dot(n,normalize(vec3(-.45,.6,.65))))+.5*smoothstep(.97,.985,dot(n,normalize(vec3(.5,-.5,.6))));gl_FragColor=vec4(c+s,clamp(f*.75+.04+s,0.,1.));}', // prettier-ignore
    }),
    BN,
  );
  for (let i = 0; i < BN; i++)
    bs.push([
      12 + (rnd() - 0.5) * 190,
      7 + rnd() * 26,
      (rnd() - 0.5) * 170,
      0.25 + rnd() * rnd() * 1.9,
      rnd() * 6.3,
      0.25 + rnd() * 0.5,
    ]);
  const put = (m, x, y, z, ry = 0, flat = false) => {
    m.position.set(x, y, z);
    if (flat) m.rotation.set(-Math.PI / 2, 0, ry);
    else m.rotation.y = ry;
    base.add(m);
    return m;
  };
  const A = '#1f7fe0',
    T = '#17a9c9';
  put(sign('PARCOURS', { w: 5, h: 1.3 }), -8.6, 0.02, 0, Math.PI / 2, true);
  put(sign('STAND DE TIR', { w: 5, h: 1.3 }), 9.6, 0.02, -1.6, -Math.PI / 2, true);
  put(sign('ARRIVÉE', { w: 5, h: 1.3 }), 0, 0.02, -13.4, 0, true);
  put(sign('ATELIER', { w: 5, h: 1.3 }), 31.4, 0.02, -15.6, -Math.PI / 2, true);
  put(sign('ARÈNE', { w: 5, h: 1.3 }), 0, 0.02, 10.5, Math.PI, true);
  put(sign('Parcours', { w: 4.4, h: 1.3, bg: T, sub: 'Dix étapes, par les toits' }), -13.92, 2.4, -6, Math.PI / 2);
  put(sign('Stand de tir', { w: 5, h: 1.5, bg: A, sub: 'Cibles à 10, 20, 35 et 50 m' }), 12.95, 2.2, -10, -Math.PI / 2);
  put(sign('Arène', { w: 4, h: 1.2, bg: '#4fae1e', sub: 'Trois hauteurs, bots' }), ARENE.x(3) + 2.4, 3.2, 14.35, Math.PI);
  // atelier : nom de chaque module
  const at = (t, s, x, y, z, ry = 0) => put(sign(t, { w: 3, h: 0.95, bg: '#e8a400', sub: s, size: 130 }), x, y, z, ry);
  at('Speed vault', 'sprint vers le muret', 38.2, 0.03, -14.9).rotation.set(-Math.PI / 2, 0, 0);
  at('Glissade', 'sprint puis accroupi', 46.5, 0.03, -14.7).rotation.set(-Math.PI / 2, 0, 0);
  at('Wallrun', 'saute, garde la direction', 42, 3.6, -30.96);
  at('Barres', 'orange devant, rouge à l’angle', 56, 1.7, -24.97);
  at('Grimper', '2, 4,6 et 8,6 m', 40, 3.4, -39.97);
  at('Salto mural', 'recule en sautant contre', 50.4, 2.6, -44.17);
  at('Vitre', 'sprinte dedans, ou plonge', 54.17, 2.8, -39.4, -Math.PI / 2);
  for (const d of [10, 20, 35, 50]) put(sign(d + ' m', { w: 2.4, h: 0.9, size: 220 }), 18 + d, 0.02, -12, -Math.PI / 2, true);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 24), new THREE.MeshBasicMaterial({ color: A }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(16.2, 0.015, 0);
  base.add(line);
}
const BN = 60,
  bs = [],
  spin = [],
  BO = new THREE.Object3D();
let bub = null;
// décor vivant : bulles qui montent, éoliennes
export function live(t) {
  for (const r of spin) r.rotation.z = t * 0.5;
  if (!bub) return;
  for (let i = 0; i < BN; i++) {
    const [x, y, z, r, p, v] = bs[i];
    BO.position.set(x + Math.sin(t * 0.3 + p) * 1.6, 6.5 + ((y + t * v) % 28), z + Math.cos(t * 0.24 + p) * 1.6);
    BO.scale.setScalar(r * (1 + Math.sin(t * 1.4 + p) * 0.03));
    BO.updateMatrix();
    bub.setMatrixAt(i, BO.matrix);
  }
  bub.instanceMatrix.needsUpdate = true;
}
// ciel : azur profond, horizon laiteux, nuages ronds, soleil blanc
export function makeSky() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(450, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { s: { value: new THREE.Vector3(-0.5, 0.62, 0.46).normalize() } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', // prettier-ignore
      fragmentShader: `varying vec3 d;uniform vec3 s;
        float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
        float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*ns(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return r;}
        void main(){
          vec3 e=normalize(d);float h=e.y;
          vec3 c=mix(vec3(.72,.92,1.),vec3(.2,.63,.97),smoothstep(0.,.3,h));
          c=mix(c,vec3(.02,.3,.82),smoothstep(.2,.95,h));
          if(h>0.){vec2 p=e.xz/(h+.16)*1.15;float n=fb(p*1.5+3.);float m=smoothstep(.5,.68,n)*smoothstep(.0,.1,h);
            float lit=smoothstep(.45,.8,fb(p*1.5+3.+vec2(-.14,.12)));c=mix(c,mix(vec3(1.),vec3(.74,.88,.98),lit*.75),m*.95);}
          else c=mix(vec3(.72,.92,1.),vec3(.1,.5,.82),smoothstep(0.,-.25,h));
          float k=max(dot(e,s),0.);c+=vec3(.55,.7,.8)*pow(k,14.)*.5+vec3(2.2)*smoothstep(.9982,.9992,k)+vec3(.8)*pow(k,220.);
          gl_FragColor=vec4(c,1.);}`,
    }),
  );
}
export function gate(scene, b) {
  // portique d'un point de passage
  const [x1, x2, z1, z2, y1, y2] = b,
    alongX = x2 - x1 < z2 - z1,
    g = new THREE.Group(),
    m = new THREE.MeshBasicMaterial({
      color: '#b6ff3a',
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
    new THREE.LineBasicMaterial({ color: '#e4ffb0', toneMapped: false }),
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
    m = new THREE.MeshStandardMaterial({ color: '#f6fcff', roughness: 0.18, metalness: 0.05 }),
    r = new THREE.MeshStandardMaterial({ color: '#ff5a26', roughness: 0.2 }),
    k = new THREE.MeshStandardMaterial({ color: '#1c6fb8', roughness: 0.3, metalness: 0.3 });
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
