import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { groundAt } from './level.js';
const N = 520,
  D = 420,
  T = 160;
let parts,
  decals,
  scuffs,
  cases,
  shards,
  lines,
  stars,
  flash,
  light,
  di = 0,
  pi = 0;
const P = [],
  H = new THREE.Object3D(),
  col = new THREE.Color(),
  hide = new THREE.Matrix4().makeScale(0, 0, 0);
const BM = Array.from({ length: 80 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), l: 0, m: 1, w: 0.03, c: '#fff' }));
let bi = 0,
  si = 0;
const cv = (w, h, fn) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
// impact : trou sombre, bord éclaté clair, fines fissures
const holeTex = () =>
  cv(64, 64, (x) => {
    x.translate(32, 32);
    x.strokeStyle = 'rgba(38,62,88,.75)';
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + Math.random() * 0.5,
        l = 15 + Math.random() * 15;
      x.lineWidth = 0.8 + Math.random();
      x.beginPath();
      x.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
      x.lineTo(Math.cos(a + 0.12) * l * 0.6, Math.sin(a + 0.12) * l * 0.6);
      x.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      x.stroke();
    }
    const blob = (r, c, j) => {
      x.fillStyle = c;
      x.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2,
          q = r * (1 - j + Math.random() * j * 2);
        x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
      }
      x.fill();
    };
    blob(14, 'rgba(250,253,255,.85)', 0.22);
    blob(10, 'rgba(120,150,178,.9)', 0.16);
    blob(7, '#152231', 0.1);
  });
const scuffTex = () =>
  cv(32, 80, (x) => {
    for (let i = 0; i < 9; i++) {
      const g = x.createLinearGradient(0, 0, 0, 80);
      g.addColorStop(0, 'rgba(30,52,78,0)');
      g.addColorStop(0.35 + Math.random() * 0.2, 'rgba(30,52,78,.8)');
      g.addColorStop(1, 'rgba(30,52,78,0)');
      x.fillStyle = g;
      x.fillRect(4 + i * 2.7, Math.random() * 14, 1 + Math.random() * 2, 62);
    }
  });
/* Petits objets qui finissent par se poser. Une fois au repos ils ne coûtent plus rien. */
function rest(mesh) {
  const n = mesh.count,
    L = Array.from({ length: n }, () => ({ on: 0 }));
  let i = 0;
  const put = (q, j) => {
    H.position.set(q.x, q.y, q.z);
    H.rotation.set(q.rx, q.ry, q.rz);
    H.scale.set(q.sx, q.sy, q.sz);
    H.updateMatrix();
    mesh.setMatrixAt(j, H.matrix);
  };
  return {
    add(p, v, o) {
      Object.assign(L[i], { on: 1, x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, n: 0, rz: 0, rx: r(3), ry: r(3), w: r(16), flat: 0, ...o });
      mesh.setColorAt(i, col.set(o.c));
      mesh.instanceColor.needsUpdate = true;
      i = (i + 1) % n;
    },
    clear() {
      for (let j = 0; j < n; j++) {
        L[j].on = 0;
        mesh.setMatrixAt(j, hide);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    update(dt) {
      let any = false;
      for (let j = 0; j < n; j++) {
        const q = L[j];
        if (!q.on) continue;
        any = true;
        q.vy -= 12 * dt;
        const gy = q.vy < 0 ? groundAt(q.x, q.z, q.y + 0.15) : -1e9;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        q.rx += q.w * dt;
        const h = gy + q.low;
        if (q.y < h) {
          q.y = h;
          if (!q.n++) tink?.(q);
          q.vx *= 0.5;
          q.vz *= 0.5;
          q.w *= 0.5;
          q.vy = Math.abs(q.vy) * 0.32;
          if (q.vy < 0.55) {
            // posé : à plat, dans un sens quelconque
            q.on = 0;
            q.rx = q.lay;
          }
        } else if (q.y < -30) q.on = 0;
        put(q, j);
      }
      if (any) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
/* Traits de lumière : balles en vol et sillages. Dessinés dans le plan de l'écran, avec une épaisseur minimale en pixels :
   un tir à 40 m reste visible, et un sillage qui passe au ras de la caméra ne remplit pas l'écran. */
function mkLines(scene, n) {
  const g = new THREE.InstancedBufferGeometry(),
    at = (k, s) => {
      const q = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s);
      q.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, q);
      return q;
    };
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const iA = at('iA', 3),
    iB = at('iB', 3),
    iC = at('iC', 4),
    iW = at('iW', 4);
  g.instanceCount = 0;
  const res = { value: new THREE.Vector2(1280, 720) },
    m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { res },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        vertexShader: `attribute vec3 iA,iB;attribute vec4 iC,iW;uniform vec2 res;varying vec4 c;varying vec2 q;
void main(){vec4 a=modelViewMatrix*vec4(iA,1.),b=modelViewMatrix*vec4(iB,1.);float n=-.12,ua=0.,ub=1.;
if(a.z>n&&b.z>n){gl_Position=vec4(2.,2.,2.,1.);return;}
if(a.z>n){ua=(n-a.z)/(b.z-a.z);a=mix(a,b,ua);}else if(b.z>n){ub=(n-a.z)/(b.z-a.z);b=mix(a,b,ub);}
vec4 ca=projectionMatrix*a,cb=projectionMatrix*b,p=position.x<.5?ca:cb;vec2 d=(cb.xy/cb.w-ca.xy/ca.w)*res;float l=length(d);d=l>.01?d/l:vec2(1.,0.);
float u=res.y/720.,h=clamp(iW.x*projectionMatrix[1][1]*res.y*.5/p.w,iW.y*u,7.*u);
p.xy+=(vec2(-d.y,d.x)*position.y+d*(position.x*2.-1.)*.5)*h*2./res*p.w;q=vec2(position.y,1.)*p.w;
c=vec4(iC.rgb,iC.a*mix(iW.z,iW.w,position.x<.5?ua:ub));gl_Position=p;}`,
        fragmentShader: `varying vec4 c;varying vec2 q;void main(){float e=1.-abs(q.x/q.y);gl_FragColor=vec4(mix(c.rgb,vec3(1.6,1.5,1.3),smoothstep(.55,1.,e)*.75),c.a*smoothstep(0.,.4,e));}`,
      }),
    );
  m.frustumCulled = false;
  m.renderOrder = 3;
  const v4 = new THREE.Vector4();
  m.onBeforeRender = (rd) => {
    rd.getCurrentViewport(v4);
    res.value.set(v4.z, v4.w);
  };
  scene.add(m);
  let i = 0;
  return {
    start: () => (i = 0),
    // w : épaisseur en mètres, px : demi-épaisseur minimale en pixels, ta / tb : force au départ et à l'arrivée
    add(a, b, c, al, w, px, ta, tb, k = 1) {
      if (i >= n) return;
      iA.setXYZ(i, a.x, a.y, a.z);
      iB.setXYZ(i, b.x, b.y, b.z);
      col.set(c).multiplyScalar(k);
      iC.setXYZW(i, col.r, col.g, col.b, al);
      iW.setXYZW(i, w, px, ta, tb);
      i++;
    },
    end() {
      g.instanceCount = i;
      m.visible = i > 0;
      if (i) for (const q of [iA, iB, iC, iW]) q.needsUpdate = true;
    },
  };
}
// étoile de lumière cerclée de bleu sombre : elle ressort aussi bien sur un mur que sur un ciel blanc
let starT = null;
export const starTex = () =>
  (starT ||= cv(96, 96, (x) => {
    const ray = (w, h, L) => {
      const s = x.createRadialGradient(48, 48, 0, 48, 48, 48);
      for (const [k, c] of L) s.addColorStop(k, c);
      x.fillStyle = s;
      x.fillRect(48 - w / 2, 48 - h / 2, w, h);
    };
    ray(96, 96, [[0, 'rgba(10,40,95,.5)'], [0.34, 'rgba(10,40,95,.34)'], [0.62, 'rgba(10,40,95,0)']]); // prettier-ignore
    for (const [w, h] of [[96, 7], [7, 96]]) ray(w, h, [[0, '#fff'], [0.55, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); // prettier-ignore
    ray(96, 96, [[0, '#fff'], [0.2, '#fff'], [0.36, 'rgba(255,255,255,0)']]);
  }));
// éclair de bouche vu de loin : jamais plus petit qu'une vingtaine de pixels
export function star(p, dist, c, l = 0.07) {
  const q = stars.reduce((a, b) => (b.userData.l < a.userData.l ? b : a));
  q.position.copy(p);
  q.material.color.set(c).multiplyScalar(1.5);
  q.material.rotation = Math.random() * 1.5;
  q.userData.l = q.userData.m = l;
  q.userData.s = Math.max(0.5, dist * 0.085);
  q.scale.setScalar(q.userData.s);
  q.visible = true;
}
let tink = null;
export const onTink = (f) => (tink = f);
export function init(scene) {
  const mk = (g, m, n) => {
    const q = new THREE.InstancedMesh(g, m, n);
    q.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      q.setMatrixAt(i, hide);
      q.setColorAt(i, col.set('#fff'));
    }
    scene.add(q);
    return q;
  };
  parts = mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
  const onWall = (map, opacity) =>
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  decals = mk(new THREE.PlaneGeometry(0.34, 0.34), onWall(holeTex(), 0.95), D);
  scuffs = mk(new THREE.PlaneGeometry(0.13, 0.34), onWall(scuffTex(), 0.4), 60);
  lines = mkLines(scene, T + BM.length);
  stars = Array.from({ length: 12 }, () => {
    const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    q.visible = false;
    q.userData.l = 0;
    scene.add(q);
    return q;
  });
  // douilles et éclats de verre : ils tombent, rebondissent et restent au sol jusqu'à ce que de plus récents les remplacent
  cases = rest(mk(new THREE.CylinderGeometry(0.5, 0.5, 1, 7), new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.35 }), 150));
  shards = rest(
    mk(
      new THREE.CylinderGeometry(0.6, 0.6, 1, 3),
      new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.85, roughness: 0.08, metalness: 0.15 }),
      240,
    ),
  );
  for (let i = 0; i < N; i++) P.push({ l: 0 });
  flash = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.34, 7, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ff9a45',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  flash.visible = false;
  scene.add(flash);
  light = new THREE.PointLight('#ffb35c', 0, 9, 1.6);
  scene.add(light);
}
export function emit(
  p,
  v,
  { c = '#fff', s = 0.04, l = 0.4, g = 9, sx = 1, sy = 1, sz = 1, drag = 1, bounce = false, grow = 0 } = {},
) {
  const q = P[pi];
  pi = (pi + 1) % N;
  Object.assign(q, {
    x: p.x,
    y: p.y,
    z: p.z,
    vx: v.x,
    vy: v.y,
    vz: v.z,
    s,
    l,
    m: l,
    g,
    sx,
    sy,
    sz,
    drag,
    bounce,
    grow,
    rx: Math.random() * 6,
    ry: Math.random() * 6,
    w: (Math.random() - 0.5) * 18,
    gy: bounce ? groundAt(p.x, p.z, p.y + 0.1) : -1e9,
  });
  parts.setColorAt(pi ? pi - 1 : N - 1, col.set(c));
  parts.instanceColor.needsUpdate = true;
}
const r = (k = 1) => (Math.random() - 0.5) * 2 * k;
export const burst = (p, n, c, k, o = {}) => {
  for (let i = 0; i < n; i++)
    emit(
      p,
      { x: r(k) + (o.nx || 0) * k, y: r(k) + (o.ny || 0) * k + k * 0.3, z: r(k) + (o.nz || 0) * k },
      { c, s: 0.03, l: 0.25 + Math.random() * 0.35, ...o },
    );
};
export const dust = (p, n = 3, k = 0.6) => {
  for (let i = 0; i < n; i++)
    emit(
      { x: p.x + r(0.2), y: p.y + 0.05, z: p.z + r(0.2) },
      { x: r(k), y: 0.3 + Math.random() * 0.6, z: r(k) },
      { c: '#eaf8ff', s: 0.022 + Math.random() * 0.03, l: 0.45, g: -0.2, drag: 0.94, grow: 1.4 },
    );
};
// nuage qui sort du mur à l'impact
export const puff = (p, n) => {
  for (let i = 0; i < 3; i++)
    emit(
      { x: p.x + n[0] * 0.05, y: p.y + n[1] * 0.05, z: p.z + n[2] * 0.05 },
      { x: n[0] * (0.9 + i * 0.5) + r(0.35), y: n[1] * (0.9 + i * 0.5) + 0.35 + r(0.3), z: n[2] * (0.9 + i * 0.5) + r(0.35) },
      { c: '#f4f9ff', s: 0.05 + Math.random() * 0.03, l: 0.5, g: -0.1, drag: 0.9, grow: 1.6 },
    );
};
// un peu plus grosses que nature, sinon on ne les voit pas en vue de dos
const SHELL = { pompe: ['#ff3d2e', 0.028, 0.095], sniper: ['#ffb629', 0.022, 0.12], fusil: ['#ffb629', 0.017, 0.075] };
export const shell = (p, right, id) => {
  const [c, w, h] = SHELL[id] || ['#ffb629', 0.017, 0.05];
  cases.add(
    p,
    { x: right.x * 1.8 + r(0.5), y: 1.9 + Math.random(), z: right.z * 1.8 + r(0.5) },
    { c, sx: w * 2, sy: h, sz: w * 2, low: w, lay: Math.PI / 2, id },
  );
};
/* Sillage : il reste après la balle et montre d'où elle vient. l : durée, a : force, px : demi-épaisseur minimale à l'écran. */
export function beam(a, b, c, w = 0.03, { l = 0.6, al = 0.75, px = 1, ta = 1, tb = 1 } = {}) {
  const q = BM[bi];
  bi = (bi + 1) % BM.length;
  q.a.copy(a);
  q.b.copy(b);
  q.l = q.m = l;
  Object.assign(q, { c, w, al, px, ta, tb });
  return q;
}
export const clearBeams = () => BM.forEach((q) => (q.l = 0));
export function scuff(p, n) {
  H.position.set(p.x + n.x * 0.008, p.y, p.z + n.z * 0.008);
  H.lookAt(p.x + n.x, p.y, p.z + n.z);
  H.rotateZ(r(0.35));
  H.scale.setScalar(0.85 + Math.random() * 0.4);
  H.updateMatrix();
  scuffs.setMatrixAt(si, H.matrix);
  scuffs.instanceMatrix.needsUpdate = true;
  si = (si + 1) % scuffs.count;
}
export const glass = (b, way = 1) => {
  const thin = b.x2 - b.x1 < b.z2 - b.z1,
    n = Math.min(90, 30 + (b.y2 - b.y1) * (thin ? b.z2 - b.z1 : b.x2 - b.x1) * 12);
  for (let i = 0; i < n; i++) {
    const a = (2 + Math.random() * 5) * way,
      c = r(1.6);
    if (i % 3 === 0) {
      // un éclat sur trois reste au sol
      const s = 0.07 + Math.random() * 0.14;
      shards.add(
        {
          x: b.x1 + Math.random() * (b.x2 - b.x1),
          y: b.y1 + Math.random() * (b.y2 - b.y1),
          z: b.z1 + Math.random() * (b.z2 - b.z1),
        },
        { x: thin ? a * 0.6 : c, y: r(1.2), z: thin ? c : a * 0.6 },
        { c: Math.random() < 0.4 ? '#f2fdff' : '#5cc3df', sx: s, sy: 0.008, sz: s * (0.5 + Math.random() * 0.6), low: 0.006 + (i % 7) * 0.0006, lay: 0 },
      );
      continue;
    }
    emit(
      {
        x: b.x1 + Math.random() * (b.x2 - b.x1),
        y: b.y1 + Math.random() * (b.y2 - b.y1),
        z: b.z1 + Math.random() * (b.z2 - b.z1),
      },
      { x: thin ? a : c, y: r(1.5), z: thin ? c : a },
      {
        c: Math.random() < 0.5 ? '#d9fbff' : '#9fdbe6',
        s: 0.04 + Math.random() * 0.09,
        sz: 0.12,
        l: 1.5 + Math.random(),
        g: 11,
        bounce: true,
      },
    );
  }
};
export function decal(p, n, k = 1) {
  H.position.set(p.x + n[0] * 0.006, p.y + n[1] * 0.006, p.z + n[2] * 0.006);
  H.lookAt(p.x + n[0], p.y + n[1], p.z + n[2]);
  H.rotateZ(Math.random() * 6.28);
  H.scale.setScalar(k * (0.8 + Math.random() * 0.45));
  H.updateMatrix();
  decals.setMatrixAt(di, H.matrix);
  decals.instanceMatrix.needsUpdate = true;
  di = (di + 1) % D;
}
export function clearDecals() {
  for (let i = 0; i < D; i++) decals.setMatrixAt(i, hide);
  decals.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < scuffs.count; i++) scuffs.setMatrixAt(i, hide);
  scuffs.instanceMatrix.needsUpdate = true;
  for (const q of BM) q.l = 0;
  cases.clear();
  shards.clear();
}
export const clearShards = () => shards.clear();
let ft = 0;
export function muzzle(p, d) {
  flash.position.set(p.x + d.x * 0.16, p.y + d.y * 0.16, p.z + d.z * 0.16);
  flash.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d.x, d.y, d.z));
  flash.rotateY(Math.random() * 6);
  flash.scale.setScalar(0.4 + Math.random() * 0.4);
  flash.visible = true;
  light.position.copy(flash.position);
  light.intensity = 6;
  ft = 0.045;
}
export function update(dt, real, shots) {
  for (let i = 0; i < N; i++) {
    const q = P[i];
    if (q.l <= 0) continue;
    q.l -= dt;
    if (q.l <= 0) {
      parts.setMatrixAt(i, hide);
      continue;
    }
    q.vy -= q.g * dt;
    const k = Math.pow(q.drag, dt * 60);
    q.vx *= k;
    q.vz *= k;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.z += q.vz * dt;
    if (q.bounce && q.y < q.gy + 0.02) {
      q.y = q.gy + 0.02;
      q.vy = Math.abs(q.vy) * 0.35;
      q.vx *= 0.6;
      q.vz *= 0.6;
      q.w *= 0.5;
    }
    q.rx += q.w * dt;
    const s = q.s * (q.grow ? 1 + (1 - q.l / q.m) * q.grow : 1) * Math.min(1, (q.l / q.m) * 2.5);
    H.position.set(q.x, q.y, q.z);
    H.rotation.set(q.rx, q.ry, 0);
    H.scale.set(s * q.sx, s * q.sy, s * q.sz);
    H.updateMatrix();
    parts.setMatrixAt(i, H.matrix);
  }
  parts.instanceMatrix.needsUpdate = true;
  lines.start();
  for (const q of BM) {
    if (q.l <= 0) continue;
    q.l -= dt;
    const k = Math.max(0, q.l / q.m);
    lines.add(q.a, q.b, q.c, q.al * Math.min(1, k * 1.8), q.w * (0.35 + 0.65 * k), q.px * (0.6 + 0.4 * k), q.ta, q.tb); // il s'amincit et s'efface
  }
  for (let i = 0; i < Math.min(T, shots.length); i++) {
    const s = shots[i],
      L = Math.min(s.trail, s.gone);
    if (L < 0.01) continue;
    H.position.set(s.p.x - s.d.x * L, s.p.y - s.d.y * L, s.p.z - s.d.z * L);
    lines.add(H.position, s.p, s.c, 1, s.w, s.px || 1, 0.15, 1, s.hot || 1.3);
  }
  lines.end();
  for (const q of stars)
    if (q.visible) {
      const o = q.userData;
      o.l -= real;
      q.visible = o.l > 0;
      q.scale.setScalar(o.s * (0.55 + 0.45 * Math.max(0, o.l / o.m)));
    }
  if (dt > 0) {
    cases.update(dt);
    shards.update(dt);
  }
  ft -= real;
  if (ft <= 0) {
    flash.visible = false;
    light.intensity = 0;
  }
}
// --- image finale : désaturation, vignette, décalage des couleurs pendant le ralenti
const Grade = {
  uniforms: { tDiffuse: { value: null }, bt: { value: 0 }, ca: { value: 0 }, hurt: { value: 0 }, zoom: { value: 0 }, pop: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float bt,ca,hurt,zoom,pop;varying vec2 u;void main(){vec2 d=u-.5;float r=dot(d,d);vec2 o=d*r*(bt*.028+hurt*.02);vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);if(zoom>.004){float z=zoom*smoothstep(.012,.2,r);vec3 a=c;for(int i=1;i<14;i++)a+=texture2D(tDiffuse,u-d*z*.34*(float(i)+fract(sin(dot(u,vec2(12.9,78.2)))*43758.5)-.5)/13.).rgb;c=mix(c,a/14.,smoothstep(0.,.05,z));}float l=dot(c,vec3(.3,.59,.11));vec3 w=mix(c,vec3(l)*vec3(.8,.98,1.12),bt*.55);w=mix(w,w*vec3(.9,1.04,1.14)+w*w*.08,bt);w=mix(w,vec3(l)*vec3(.95,.8,1.2),ca*.7);w*=1.-r*(.22+bt*.7+ca*.9);w=mix(w,vec3(.62,.05,.03)*(.35+l),hurt*smoothstep(.1,.5,r));w=mix(w,w*1.5+.2,pop);gl_FragColor=vec4(w,1.);}`,
};
/* Un reflet du soleil sur une surface lisse peut sortir mille fois trop lumineux : avec le halo, un seul pixel clignote
   sur tout l'écran. On plafonne donc la lumière de chaque matière, et on écarte les valeurs invalides. */
THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment.replace(
  'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
  'gl_FragColor = vec4( min( max( outgoingLight, vec3( 0. ) ), vec3( 2.6 ) ), diffuseColor.a );',
);
export function makeComposer(rd, scene, cam, w, h, samples = 4) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }),
    c = new EffectComposer(rd, rt);
  c.addPass(new RenderPass(scene, cam));
  const b = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.3, 0.5, 1.5);
  c.addPass(b);
  const g = new ShaderPass(Grade);
  c.addPass(g);
  c.addPass(new OutputPass());
  c.bloom = b;
  // tout rendre à la carte graphique quand la taille ou la qualité change
  const free = c.dispose.bind(c);
  c.dispose = () => {
    for (const p of c.passes) p.dispose?.();
    rt.dispose();
    free();
  };
  c.grade = g.uniforms;
  return c;
}

/* Traînées de vitesse : deux rubans, cyan et magenta, qui suivent les poignets pendant les grands mouvements. */
const TL = 16;
export function trail(scene) {
  const R = ['#37e4ff', '#ff4fd0'].map((c) => {
    const g = new THREE.BufferGeometry(),
      pos = new Float32Array(TL * 6),
      col = new Float32Array(TL * 8),
      ix = [],
      k = new THREE.Color(c);
    for (let i = 0; i < TL; i++)
      for (let j = 0; j < 2; j++) {
        const f = (1 - i / (TL - 1)) ** 1.6;
        col.set([k.r, k.g, k.b, f], (i * 2 + j) * 4);
      }
    for (let i = 0; i < TL - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setIndex(ix);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), // prettier-ignore
    );
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return { m, pos, h: [] };
  });
  let on = 0;
  return {
    update(a, b, fast, dt) {
      on += ((fast ? 1 : 0) - on) * (1 - Math.exp(-(fast ? 16 : 6) * dt));
      [a, b].forEach((p, n) => {
        const { m, pos, h } = R[n];
        if (!h[0] || h[0].distanceTo(p) > 3) h.length = 0; // téléporté : on repart de zéro
        if (dt > 0) h.unshift(p.clone());
        if (h.length > TL) h.length = TL;
        m.visible = on > 0.03 && h.length > 2;
        m.material.opacity = on * 0.85;
        if (!m.visible) return;
        for (let i = 0; i < TL; i++) {
          const q = h[Math.min(i, h.length - 1)],
            w = 0.035 * (1 - i / TL);
          pos.set([q.x, q.y - w, q.z, q.x, q.y + w, q.z], i * 6);
        }
        m.geometry.attributes.position.needsUpdate = true;
      });
    },
    drop() {
      for (const { m } of R) {
        scene.remove(m);
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
