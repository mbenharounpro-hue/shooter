import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { groundAt } from './level.js';
const N = 520,
  D = 200,
  T = 160;
let parts,
  decals,
  trac,
  flash,
  light,
  di = 0,
  pi = 0;
const P = [],
  H = new THREE.Object3D(),
  col = new THREE.Color(),
  hide = new THREE.Matrix4().makeScale(0, 0, 0);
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
  decals = mk(
    new THREE.CircleGeometry(0.045, 10),
    new THREE.MeshBasicMaterial({
      color: '#1b1a18',
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    D,
  );
  trac = mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), T);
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
export const shell = (p, right) =>
  emit(
    p,
    { x: right.x * 1.8 + r(0.4), y: 1.9 + Math.random(), z: right.z * 1.8 + r(0.4) },
    { c: '#d9a441', s: 0.028, l: 1.6, g: 12, sy: 2.2, bounce: true },
  );
export const glass = (b, way = 1) => {
  const thin = b.x2 - b.x1 < b.z2 - b.z1,
    n = Math.min(90, 30 + (b.y2 - b.y1) * (thin ? b.z2 - b.z1 : b.x2 - b.x1) * 12);
  for (let i = 0; i < n; i++) {
    const a = (2 + Math.random() * 5) * way,
      c = r(1.6);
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
export function decal(p, n) {
  H.position.set(p.x + n[0] * 0.006, p.y + n[1] * 0.006, p.z + n[2] * 0.006);
  H.lookAt(p.x + n[0], p.y + n[1], p.z + n[2]);
  H.scale.setScalar(0.7 + Math.random() * 0.6);
  H.updateMatrix();
  decals.setMatrixAt(di, H.matrix);
  decals.instanceMatrix.needsUpdate = true;
  di = (di + 1) % D;
}
export function clearDecals() {
  for (let i = 0; i < D; i++) decals.setMatrixAt(i, hide);
  decals.instanceMatrix.needsUpdate = true;
}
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
  for (let i = 0; i < T; i++) {
    const s = shots[i];
    if (!s) {
      trac.setMatrixAt(i, hide);
      continue;
    }
    const L = Math.min(s.trail, s.gone);
    H.position.set(s.p.x - (s.d.x * L) / 2, s.p.y - (s.d.y * L) / 2, s.p.z - (s.d.z * L) / 2);
    H.lookAt(s.p.x, s.p.y, s.p.z);
    if (L < 0.01) H.scale.setScalar(0);
    else H.scale.set(s.w, s.w, L);
    H.updateMatrix();
    trac.setMatrixAt(i, H.matrix);
    trac.setColorAt(i, col.set(s.c));
  }
  trac.instanceMatrix.needsUpdate = true;
  trac.instanceColor.needsUpdate = true;
  ft -= real;
  if (ft <= 0) {
    flash.visible = false;
    light.intensity = 0;
  }
}
// --- image finale : désaturation, vignette, décalage des couleurs pendant le ralenti
const Grade = {
  uniforms: { tDiffuse: { value: null }, bt: { value: 0 }, ca: { value: 0 }, hurt: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float bt,ca,hurt;varying vec2 u;void main(){vec2 d=u-.5;float r=dot(d,d);vec2 o=d*r*(bt*.028+hurt*.02);vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);float l=dot(c,vec3(.3,.59,.11));vec3 w=mix(c,vec3(l)*vec3(.8,.98,1.12),bt*.55);w=mix(w,w*vec3(.9,1.04,1.14)+w*w*.08,bt);w=mix(w,vec3(l)*vec3(.95,.8,1.2),ca*.7);w*=1.-r*(.22+bt*.7+ca*.9);w=mix(w,vec3(.62,.05,.03)*(.35+l),hurt*smoothstep(.1,.5,r));gl_FragColor=vec4(w,1.);}`,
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
