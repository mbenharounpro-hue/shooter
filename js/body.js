/* Le corps : une seule table décrit chaque volume. Elle sert deux fois : à fabriquer la peau visible,
   et à dire ce que les balles touchent. Ce que l'on voit est donc ce que l'on touche, dans toutes les poses. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const LEN = { pelvis: 0.15, spine: 0.14, chest: 0.34, head: 0.24, ua: 0.28, fa: 0.25, th: 0.44, sh: 0.43 };
export const BONES = ['pelvis', 'spine', 'chest', 'head', 'uaL', 'uaR', 'faL', 'faR', 'haL', 'haR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR']; // prettier-ignore
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/* chaîne, os, bout A, bout B, rayon en A, rayon en B, zone peinte (1 coque, 0 combinaison), zone touchée */
const T = [
  ['tronc', 'pelvis', [-0.068, -0.005, 0], [0.068, -0.005, 0], 0.116, 0.116, 1, 'belly'],
  ['tronc', 'spine', [-0.045, 0.04, 0], [0.045, 0.04, 0], 0.104, 0.104, 1, 'belly'],
  ['tronc', 'chest', [-0.06, 0.07, 0], [0.06, 0.07, 0], 0.118, 0.118, 1, 'body'],
  ['tronc', 'chest', [-0.098, 0.2, 0], [0.098, 0.2, 0], 0.13, 0.13, 1, 'body'],
  ['tronc', 'chest', [0, 0.3, 0], [0, 0.375, 0], 0.062, 0.056, 0, 'body'],
  ['tete', 'head', [0, 0.1, 0.004], [0, 0.142, 0.004], 0.11, 0.112, 1, 'head'],
];
for (const s of ['L', 'R'])
  T.push(
    ['bras' + s, 'ua' + s, [0, 0, 0], [0, 0.07, 0], 0.07, 0.066, 1, 'arm'],
    ['bras' + s, 'ua' + s, [0, 0.07, 0], [0, LEN.ua, 0], 0.06, 0.05, 0, 'arm'],
    ['bras' + s, 'fa' + s, [0, 0, 0], [0, 0.15, 0], 0.05, 0.048, 0, 'arm'],
    ['bras' + s, 'fa' + s, [0, 0.16, 0], [0, 0.215, 0], 0.056, 0.058, 1, 'arm'],
    ['main' + s, 'ha' + s, [0, 0.012, 0], [0, 0.068, 0], 0.046, 0.044, 1, 'arm'],
    ['jambe' + s, 'th' + s, [0, 0.02, 0], [0, 0.14, 0], 0.09, 0.087, 1, 'leg'],
    ['jambe' + s, 'th' + s, [0, 0.15, 0], [0, LEN.th, 0], 0.079, 0.066, 0, 'leg'],
    ['jambe' + s, 'sh' + s, [0, 0, 0], [0, 0.15, 0], 0.066, 0.062, 0, 'leg'],
    ['jambe' + s, 'sh' + s, [0, 0.17, 0], [0, 0.37, 0], 0.072, 0.068, 1, 'leg'],
    ['jambe' + s, 'ft' + s, [0, -0.026, 0.028], [0, -0.028, -0.135], 0.062, 0.062, 1, 'leg'],
  );
// Zones touchées : la même table, un rayon moyen par volume
export const HB = T.map(([, n, a, b, r1, r2, , zone]) => [n, ...a, ...b, (r1 + r2) / 2, zone]);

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
/* Surface continue d'une chaîne de volumes, par la méthode des « surface nets » :
   un sommet par petite case traversée par la surface, posé au plus près d'elle. */
function skin(name, h) {
  const L = T.filter((t) => t[0] === name).map(([, n, a, b, r1, r2, reg]) => {
      const A = V(...a).applyMatrix4(REST[n]),
        B = V(...b).applyMatrix4(REST[n]),
        d = B.clone().sub(A);
      return { n, a: A, d, l2: Math.max(d.lengthSq(), 1e-9), r1, r2, reg, B };
    }),
    s = name.slice(-1),
    foot = name.startsWith('jambe') ? REST['ft' + s].elements[13] - 0.085 : -9;
  if (name.startsWith('main')) {
    // pouce : il dépasse d'un centimètre à peine, inutile de le compter dans la zone touchée
    const k = s === 'L' ? 1 : -1,
      M = REST['ha' + s],
      A = V(k * 0.026, 0.012, -0.018).applyMatrix4(M),
      B = V(k * 0.04, 0.052, -0.022).applyMatrix4(M),
      d = B.clone().sub(A);
    L.push({ n: 'ha' + s, a: A, d, l2: d.lengthSq(), r1: 0.02, r2: 0.017, reg: 1, B });
  }
  if (name.startsWith('jambe'))
    // bout de botte large
    for (const k of [-1, 1]) {
      const A = V(k * 0.012, -0.03, -0.02).applyMatrix4(REST['ft' + s]),
        B = V(k * 0.014, -0.034, -0.128).applyMatrix4(REST['ft' + s]),
        d = B.clone().sub(A);
      L.push({ n: 'ft' + s, a: A, d, l2: d.lengthSq(), r1: 0.052, r2: 0.056, reg: 1, B });
    }
  const f = (p) => {
    let v = 9;
    for (const c of L) v = smin(v, cone(p, c), 0.03);
    return foot > -9 ? Math.max(v, foot - p.y) : v;
  };
  const lo = V(9, 9, 9),
    hi = V(-9, -9, -9);
  for (const c of L)
    for (const q of [c.a, c.B]) {
      const r = Math.max(c.r1, c.r2) + h * 2.5;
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
  const id = new Int32Array(val.length).fill(-1),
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
        id[at(i, j, k)] = P.length;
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
            q = (m, n) => id[at(i - m * u[0] - n * w[0], j - m * u[1] - n * w[1], k - m * u[2] - n * w[2])],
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
    pid = new Float32Array(n).fill(['tronc', 'tete', 'bras', 'main', 'jambe'].findIndex((t) => name.startsWith(t))),
    e = 0.0015,
    g = V();
  P.forEach((v, i) => {
    for (let q = 0; q < 2; q++) {
      const d = f(v);
      g.set(f(p.copy(v).setX(v.x + e)) - f(p.copy(v).setX(v.x - e)), f(p.copy(v).setY(v.y + e)) - f(p.copy(v).setY(v.y - e)), f(p.copy(v).setZ(v.z + e)) - f(p.copy(v).setZ(v.z - e))).normalize(); // prettier-ignore
      v.addScaledVector(g, -Math.max(-h, Math.min(h, d)));
    }
    v.toArray(pos, i * 3);
    g.toArray(nor, i * 3);
    // frontière entre coque et combinaison
    let a = 9,
      b = 9;
    const W = {};
    for (const c of L) {
      const d = cone(v, c);
      c.reg ? (a = Math.min(a, d)) : (b = Math.min(b, d));
      W[c.n] = Math.min(W[c.n] ?? 9, d);
    }
    ed[i] = Math.max(-0.2, Math.min(0.2, b - a));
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
let geo = null;
const shared = () => (geo ||= mergeGeometries(['tronc', 'tete', 'brasL', 'brasR', 'mainL', 'mainR', 'jambeL', 'jambeR'].map((n) => skin(n, n.startsWith('main') ? 0.0095 : 0.0135)))); // prettier-ignore

/* Matière : vinyle brillant. Les frontières de couleur, la visière et les yeux sont calculés au pixel, donc nets de près. */
const HEAD = REST.head.elements[13];
function paint({ shell, sub, accent, pat = 0, metal = 0.04 }) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: metal > 0.5 ? 0.12 : 0.24, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.04, emissive: '#000' }), // prettier-ignore
    c = (v) => ({ value: new THREE.Color(v) }),
    U = { uA: c(shell), uB: c(sub), uK: c(accent), uP: { value: pat } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float ed;attribute float pid;varying float vE;varying float vI;varying vec3 vB;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=ed;vI=pid;vB=position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uA,uB,uK;uniform float uP;varying float vE;varying float vI;varying vec3 vB;
        float glow=0.,glass=0.;
        float line(float d,float w){float a=fwidth(d)+1e-5;return 1.-smoothstep(w-a,w+a,abs(d));}
        float inside(float d){float a=fwidth(d)+1e-5;return 1.-smoothstep(-a,a,d);}
        float rbox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float prim=1.-inside(vE);
          vec3 A=uA,C;
          int id=int(vI+.5);
          if(uP>.5&&uP<1.5&&id!=1){float y=fract(vB.y/.052);A=mix(A,uB,smoothstep(.0,.06,y)*(1.-smoothstep(.44,.5,y)));}           // rayures
          if(uP>1.5&&uP<2.5&&id==0){A=mix(A,uB,inside(abs(vB.x*.75+vB.y-1.36)-.034));A=mix(A,uK,inside(abs(vB.x*.75+vB.y-1.30)-.008));} // écharpe
          if(uP>2.5&&uP<3.5){vec2 g=fract(vec2(atan(vB.x-sign(vB.x)*step(1.5,vI)*.15,vB.z)*.9,vB.y/.055))-.5;A=mix(A,uB,inside(length(g)-.2)*step(.5,abs(vI-1.)));}   // pois
          if(uP>3.5){A=mix(uA,uB,smoothstep(.0,1.75,vB.y));}                                                                 // dégradé
          C=mix(uB,A,prim);
          float k=line(vE,.0042);
          if(id==4){float y=vB.y-(${(REST.ftL.elements[13] - 0.085).toFixed(4)});C=mix(C,mix(uB,vec3(1.),.35),inside(y-.026));k=max(k,line(y-.026,.003));} // semelle
          if(id==0){ // ceinture, puis pastille de poitrine
            C=mix(C,uB,inside(abs(vB.y-1.036)-.017));k=max(k,line(abs(vB.y-1.036)-.02,.003));
            float d=length(vB.xy-vec2(0.,1.395));float f=step(vB.z,0.);
            C=mix(C,uB,f*inside(d-.036));k=max(k,f*inside(d-.024));}
          if(id==1){
            vec3 h=vB-vec3(0.,${HEAD.toFixed(3)},0.);
            float a=atan(h.x,-h.z)*.112,f=step(h.z,.06);
            float d=rbox(vec2(a,h.y-.124),vec2(.118,.04),.036);
            glass=f*inside(d);
            k=max(k,f*line(d-.004,.004));
            C=mix(C,vec3(.012,.05,.16)+vec3(.02,.12,.3)*smoothstep(.09,.165,h.y),glass);
            vec2 e=vec2(abs(a)-.034,h.y-.124);
            glow=max(glow,glass*inside(length(e*vec2(1.,.52))-.0105));
            float c=line(h.x,.012)*step(.17,h.y)*(1.-glass);C=mix(C,uB,c); // crête peinte
            float o=length(vec2(h.z-.012,h.y-.115))-.03;float sd=step(.09,abs(h.x));
            C=mix(C,uB,sd*inside(o)*(1.-glass));k=max(k,sd*inside(o+.014)*(1.-glass));
          }
          C=mix(C,uK,k*(1.-glass));glow=max(glow,k*.55*(1.-glass));
          if(glow>0.&&glass>0.)C=mix(C,uK,glow);
          diffuseColor.rgb=C;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.03,glass);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {float f=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
         totalEmissiveRadiance+=(diffuseColor.rgb*.75+.1)*pow(f,2.6)*.5*(1.-glass*.6)+uK*glow*.75;}`,
      );
  };
  m.customProgramCacheKey = () => 'corps';
  m.userData.U = U;
  return m;
}
export function makeBody(root, bones, look) {
  const A = paint(look),
    me = new THREE.SkinnedMesh(shared(), A),
    list = BONES.map((n) => bones[n]);
  me.castShadow = me.receiveShadow = true;
  me.frustumCulled = false;
  me.userData.skin = true;
  root.add(me);
  root.updateMatrixWorld(true);
  me.bind(new THREE.Skeleton(list, BONES.map((n) => REST[n].clone().invert())), new THREE.Matrix4()); // prettier-ignore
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
