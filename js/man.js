// Mannequin animé sans aucun clip : chaque état calcule une pose (bassin, buste, pieds, mains),
// puis la cinématique inverse place coudes et genoux. Les transitions gardent l'élan par inertialisation.
import * as THREE from 'three';
import { makeGun, paintGun } from './guns.js';
import { makeBody, BONES, LEN, HB } from './body.js';
export { LEN };
import { groundAt, coverAt, coverInfo, lintel } from './level.js';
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
// --- personnage : la peau et les zones touchées viennent de la même table (body.js)
export function makeMan(
  scene,
  { shell = '#2f9df0', sub = '#ffffff', accent = '#19c3e6', boot = '#ffffff', pat = 0, metal = 0.04, o = 0, g = 0 } = {},
) {
  const b = {},
    root = new THREE.Group();
  scene.add(root);
  for (const n of BONES) {
    b[n] = new THREE.Bone();
    root.add(b[n]);
  }
  const A = makeBody(root, b, { shell, sub, accent, boot, pat, metal, o, g });
  const m = {
    root,
    b,
    A,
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
  return m;
}
/* Équipement : un pistolet à la cuisse et deux armes longues croisées dans le dos.
   Au pistolet, la dernière arme longue utilisée reste dans la main gauche. */
const own = (m, id) => {
  if (!m.guns[id]) {
    m.guns[id] = [makeGun(id, m.fins?.[WID.indexOf(id)] || 0)];
    m.root.add(m.guns[id][0]);
  }
  return m.guns[id][0];
};
export function setKit(m, kit, lw) {
  const K = kit.map((i) => WID[i]),
    L = WID[lw];
  if (!m.kit || K.join() !== m.kit.join()) {
    m.kit = K;
    m.sw = null;
    for (const id of K) own(m, id);
    for (const id in m.guns) m.guns[id][0].visible = K.includes(id) || id === m.wid;
  }
  if (!m.sw && K.includes(L)) m.lw = L;
  if (!K.includes(m.lw)) m.lw = K[1];
  for (const id of K) paintGun(m.guns[id][0], id, m.fins?.[WID.indexOf(id)] || 0);
}
// temps pour sortir une arme (s) : court depuis la cuisse ou la main gauche, plus long depuis le dos
export const drawTime = (w, from, lw) => w.draw + (w.short || (from?.short && w === lw) ? 0 : 0.18);
const where = (m, id) =>
  id === m.wid ? 'R' : id === WID[0] ? 'hip' : m.short && id === m.lw ? 'L' : m.kit[1] === id ? 'bR' : 'bL';
// fin : finition de l'arme, purement visuelle
export function setGun(m, w, fin = m.fins?.[WID.indexOf(w.id)] || 0, T = 0) {
  if (m.wid !== w.id) {
    const from = m.wid,
      K = m.kit,
      go = K && T > 0 && K.includes(from) && K.includes(w.id) && m.at;
    const old = go && Object.fromEntries(K.map((id) => [id, where(m, id)]));
    if (from && !w.short) m.lw = w.id;
    else if (from && from !== WID[0]) m.lw = from;
    m.wid = w.id;
    own(m, w.id);
    for (const k in m.guns) m.guns[k][0].visible = k === w.id || !!K?.includes(k);
    m.gun = m.guns[w.id];
    m.short = !!w.short;
    m.sw = go ? { t: 0, T, from, to: w.id, old, ...plan(m, from, w.id, old) } : null;
  }
  paintGun(m.gun[0], w.id, fin);
}
/* Changement d'arme : pour chaque arme qui bouge, la part du temps où elle se déplace ;
   pour chaque main, les moments où elle tient une arme. Entre deux, la main va de l'une à l'autre. */
function plan(m, a, b, old) {
  const G = {},
    P = WID[0],
    side = (id) => (m.kit[1] === id ? 'bR' : 'bL');
  if (b === P) {
    // la gauche garde l'arme longue, la droite descend à la cuisse
    G[a] = [0, 0.6];
    G[P] = [0.42, 1];
    return { G, R: [[0, 0.06, a], [0.4, 1, P]], L: [[0, 1, a]] }; // prettier-ignore
  }
  if (a === P && old[b] === 'L') {
    G[P] = [0, 0.4];
    G[b] = [0.12, 1];
    return { G, R: [[0, 0.4, P], [0.8, 1, b]], L: [[0, 1, b]] }; // prettier-ignore
  }
  if (a === P) {
    const c = Object.keys(old).find((id) => old[id] === 'L');
    G[P] = [0, 0.3];
    if (c) G[c] = [0, 0.42];
    G[b] = [0.5, 1];
    return side(b) === 'bR'
      ? { G, R: [[0, 0.3, P], [0.5, 1, b]], L: [[0, 0.4, c], [0.88, 1, b]] } // prettier-ignore
      : { G, R: [[0, 0.3, P], [0.85, 1, b]], L: [[0, 0.36, c], [0.5, 1, b]] }; // prettier-ignore
  }
  G[a] = [0, 0.46];
  G[b] = [0.42, 1];
  return side(b) === 'bR'
    ? { G, R: [[0, 0.05, a], [0.42, 1, b]], L: [[0, 0.44, a], [0.85, 1, b]] } // prettier-ignore
    : { G, R: [[0, 0.44, a], [0.82, 1, b]], L: [[0, 0.05, a], [0.42, 1, b]] }; // prettier-ignore
}
const WID = ['pistolet', 'fusil', 'pompe', 'sniper'];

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
  const d1 = _e.clone().sub(a),
    d2 = end.clone().sub(_e),
    h = V().crossVectors(_d, _p); // axe de la charnière : même très plié, l'os ne se retourne pas sur lui-même
  bone(u, a, d1, V().crossVectors(h, d1));
  bone(l, _e, d2, V().crossVectors(h, d2));
}
/* Même membre, mais le genou ou le coude ne saute jamais d'un côté à l'autre : le sens du pli est retenu par rapport
   au corps (ref) et tourne à vitesse limitée. Au ralenti, un retournement en une image se voyait comme une cassure. */
const _iR = new THREE.Quaternion(),
  _ax = V();
function limbS(m, key, ref, dt, rate, u, l, a, end, l1, l2, pole) {
  const S = (m.pol ||= {}),
    o = (S[key] ||= { f: -1, cur: null, pr: null });
  if (o.f !== m.nf) {
    o.f = m.nf;
    o.pr = o.cur && o.cur.clone();
    o.pd = o.cd;
    o.pn = o.cn;
  }
  if (key[0] === 'e') {
    // main trop près de l'épaule : elle passe devant, sinon le bras se retourne
    const v = end.clone().sub(a).applyQuaternion(_iR.copy(ref).invert());
    if (v.length() < 0.27) {
      if (v.z < 0.03) v.z = -Math.sqrt(Math.max(0.01, 0.27 * 0.27 - v.x * v.x - v.y * v.y));
      else v.setLength(0.27);
      end.copy(v.applyQuaternion(ref)).add(a);
    }
  }
  // le membre entier tourne autour de l'épaule ou de la hanche à vitesse humaine : jamais d'un bout à l'autre en une image
  {
    const v = end.clone().sub(a),
      n0 = v.length(),
      n = o.pn == null ? n0 : cl(n0, o.pn - 9 * dt, o.pn + 9 * dt), // ni plié ni tendu d'un coup
      e = v.clone().divideScalar(n0 || 1);
    if (n !== n0) end.copy(e).multiplyScalar(n).add(a);
    if (o.pd) {
      const q = o.pd.clone().applyQuaternion(ref),
        an = q.angleTo(e),
        mx = (key[0] === 'e' || m.acro < 0.01 ? 26 : 22) * dt;
      if (an > mx) {
        const x = V().crossVectors(q, e);
        if (x.lengthSq() < 1e-6) x.copy(V(1, 0, 0).applyQuaternion(ref));
        end.copy(q.applyAxisAngle(x.normalize(), mx).multiplyScalar(n)).add(a);
      }
    }
  }
  const d = _ax.copy(end).sub(a);
  o.cn = Math.min(d.length(), l1 + l2);
  d.normalize();
  o.cd = d.clone().applyQuaternion(_iR.copy(ref).invert());
  const w = pole.clone().addScaledVector(d, -pole.dot(d));
  if (o.pr) {
    const q = o.pr.clone().applyQuaternion(ref);
    q.addScaledVector(d, -q.dot(d));
    if (q.lengthSq() > 1e-4) {
      q.normalize();
      if (w.lengthSq() < 1e-5) w.copy(q);
      w.normalize();
      const an = Math.atan2(V().crossVectors(q, w).dot(d), cl(q.dot(w), -1, 1)),
        mx = rate * dt;
      if (Math.abs(an) > mx) w.copy(q.applyAxisAngle(d, Math.sign(an) * mx));
    }
  }
  if (w.lengthSq() > 1e-5) {
    w.normalize();
    o.cur = w.clone().applyQuaternion(_iR.copy(ref).invert());
  } else w.copy(pole);
  limb(u, l, a, end, l1, l2, w);
}
// rotation retenue par rapport à un os voisin, à vitesse limitée : ni la main ni l'arme ne se retournent en une image
function qLim(m, key, ref, q, mx) {
  const S = (m.qlm ||= {}),
    o = (S[key] ||= { f: -1, cur: null, pr: null });
  if (o.f !== m.nf) {
    o.f = m.nf;
    o.pr = o.cur && o.cur.clone();
  }
  if (o.pr) {
    const from = ref.clone().multiply(o.pr),
      an = 2 * Math.acos(cl(Math.abs(from.dot(q)), 0, 1));
    if (an > mx) q.copy(from.slerp(q, mx / an));
  }
  o.cur = ref.clone().invert().multiply(q);
  return q;
}
// points bas du tronc : os, x, y, rayon
const LOWPT = [
  ['pelvis', -0.07, 0, 0.125],
  ['pelvis', 0.07, 0, 0.125],
  ['spine', 0, 0.05, 0.13],
  ['chest', -0.09, 0.18, 0.135],
  ['chest', 0.09, 0.18, 0.135],
  ['chest', -0.2, 0.25, 0.075],
  ['chest', 0.2, 0.25, 0.075],
  ['head', 0, 0.126, 0.126],
];
/* Cheville : le pied demandé est ramené dans ce que l'articulation permet (flexion, lacet, bascule), dans le repère du tibia. */
function ankle(sh, q) {
  const base = qUF(V(0, -1, 0).applyQuaternion(sh), V(0, 0, -1).applyQuaternion(sh)),
    r = qLog(base.clone().invert().multiply(q), V()),
    // tolérance douce : on approche la butée sans la cogner
    lim = (v, a, b) => (v > b * 0.7 ? b * 0.7 + b * 0.3 * Math.tanh((v - b * 0.7) / (b * 0.3)) : v < a * 0.7 ? a * 0.7 + a * 0.3 * Math.tanh((v - a * 0.7) / (a * 0.3)) : v);
  r.set(lim(r.x, -1.15, 0.85), lim(r.y, -0.7, 0.7), lim(r.z, -0.5, 0.5));
  return q.copy(base.multiply(qExp(r, _q1)));
}
/* Pied pendant une figure : il est décrit par rapport au tibia (flexion, un peu de lacet), jamais par une direction du monde.
   En l'air il pend, pointe relâchée ; près du sol il se met à plat. La pose avance depuis celle d'avant : aucun demi-tour possible. */
function footAcro(m, S, sh, ft, gy, toe, dt) {
  const U = V(0, -1, 0).applyQuaternion(sh),
    F = V(0, 0, -1).applyQuaternion(sh),
    base = qUF(U, F),
    c = sm(1 - (ft.y - gy - 0.11) / 0.2) * sm((U.y - 0.05) / 0.35),
    flat = cl(Math.atan2(-F.y, Math.max(0.05, U.y)), -0.85, 0.5),
    fx = mix(-0.4, flat, c);
  let ya = 0;
  if (toe && c > 0) {
    const f = V(F.x, 0, F.z).addScaledVector(V(U.x, 0, U.z), Math.tan(cl(flat, -0.8, 0.5)));
    if (f.lengthSq() > 1e-3) {
      f.normalize();
      const dt_ = f.dot(toe);
      ya = cl(Math.atan2(f.z * toe.x - f.x * toe.z, dt_), -0.5, 0.5) * c * sm((dt_ + 0.1) / 0.6);
    }
  }
  const rel = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ya).multiply(_q1.setFromAxisAngle(V(1, 0, 0), fx)),
    M = (m.qlm ||= {}),
    o = (M['f' + S] ||= { f: -1, cur: null, pr: null }),
    want = sh.clone().invert().multiply(base).multiply(rel); // dans le repère brut du tibia, celui de qLim
  if (o.f !== m.nf) {
    o.f = m.nf;
    o.pr = o.cur && o.cur.clone();
  }
  o.cur = o.pr ? o.pr.clone().slerp(want, 1 - Math.exp(-20 * dt)) : want;
  return sh.clone().multiply(o.cur);
}
/* Inertialisation (Gears of War 4, D. Bollo) : au changement de geste, l'écart entre l'ancienne pose et la nouvelle
   part avec la vitesse qu'avait le membre, puis s'éteint sur un ressort amorti critique. Pas de fondu figé,
   pas de départ sec : le bras lancé finit son élan avant de rejoindre le nouveau geste. */
const qLog = (q, o) => {
  const w = cl(q.w, -1, 1),
    s = q.w < 0 ? -1 : 1,
    a = 2 * Math.acos(Math.abs(w)),
    sn = Math.sqrt(Math.max(0, 1 - w * w));
  return sn < 1e-6 ? o.set(0, 0, 0) : o.set(q.x * s, q.y * s, q.z * s).multiplyScalar(a / sn);
};
const qExp = (v, o) => {
  const a = v.length();
  if (a < 1e-8) return o.set(0, 0, 0, 1);
  const s = Math.sin(a / 2) / a;
  return o.set(v.x * s, v.y * s, v.z * s, Math.cos(a / 2));
};
const _iq = new THREE.Quaternion(),
  _iq2 = new THREE.Quaternion(),
  _lv = V(),
  _e2 = V();
/* Ressort angulaire : le segment suit sa cible avec un léger retard et un soupçon de dépassement.
   Enchaînés du bassin à la tête, ils font passer le mouvement d'un segment au suivant, comme une vraie colonne. */
function qSpring(o, target, w, z, dt, max = 0.35) {
  if (!o.q || !Number.isFinite(o.q.x + o.q.w)) {
    o.q = target.clone();
    o.v = V();
    return o.q;
  }
  if (!(dt > 0)) return o.q;
  const n = Math.min(12, Math.max(1, Math.ceil(dt * 240))),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    qLog(_iq.copy(target).multiply(_iq2.copy(o.q).invert()), _lv);
    if (_lv.length() > 1.2) {
      // téléporté, réapparu : on ne rattrape pas, on se cale
      o.q.copy(target);
      o.v.set(0, 0, 0);
      return o.q;
    }
    o.v.addScaledVector(_lv, w * w * h).multiplyScalar(Math.max(0, 1 - 2 * z * w * h));
    o.q.premultiply(qExp(_e2.copy(o.v).multiplyScalar(h), _iq2)).normalize();
  }
  // jamais bien loin de la pose voulue
  qLog(_iq.copy(o.q).multiply(_iq2.copy(target).invert()), _lv);
  if (_lv.length() > max) o.q.copy(qExp(_lv.setLength(max), _iq)).multiply(target);
  if (!Number.isFinite(o.q.x + o.q.w)) o.q = null;
  return o.q || target;
}
function decay(x, v, y, dt) {
  const e = Math.exp(-y * dt),
    j = v.clone().addScaledVector(x, y);
  x.addScaledVector(j, dt).multiplyScalar(e);
  v.addScaledVector(j, -y * dt).multiplyScalar(e);
}
function settle(m, T, dt, rate) {
  if (!(dt > 0)) dt = 0; // pose recalculée sans que le temps avance : pas de vitesse à en tirer
  const fresh = m.key !== T.key;
  m.key = T.key;
  const y = rate * 2; // même tenue qu'avant, sans la cassure du départ
  m.ov ||= {};
  m.oP ||= {};
  m.qv ||= {};
  m.qP ||= {};
  for (const n in T.v) {
    const t = T.v[n];
    if (!Number.isFinite(t.x + t.y + t.z)) {
      if (!m.out[n]) m.out[n] = V();
      continue;
    }
    if (m.off[n] && !Number.isFinite(m.out[n].x + m.out[n].y + m.ov[n].x + m.off[n].x)) m.off[n] = null;
    if (!m.off[n]) {
      m.off[n] = V();
      m.out[n] = m.out[n] && Number.isFinite(m.out[n].x + m.out[n].y + m.out[n].z) ? m.out[n] : t.clone();
      m.ov[n] = V();
      m.oP[n] = t.clone();
    }
    if (fresh) {
      m.off[n].copy(m.out[n]).sub(t);
      // vitesse du membre à l'instant du changement : elle se prolonge un peu dans le nouveau geste
      if (dt > 0) m.ov[n].copy(m.out[n]).sub(m.oP[n]).divideScalar(dt);
      else m.ov[n].set(0, 0, 0);
      if (m.ov[n].length() > 6) m.ov[n].setLength(6);
    } else if (dt > 0) decay(m.off[n], m.ov[n], y, dt);
    if (m.off[n].length() > 2) m.off[n].setLength(2);
    m.oP[n].copy(m.out[n]);
    m.out[n].copy(t).add(m.off[n]);
  }
  for (const n in T.q) {
    const t = T.q[n];
    if (!Number.isFinite(t.x + t.y + t.z + t.w)) {
      // pose pas encore calculable : on garde l'ancienne
      if (!m.qout[n]) m.qout[n] = new THREE.Quaternion();
      continue;
    }
    if (m.qoff[n] && !Number.isFinite(m.qout[n].x + m.qout[n].w + m.qv[n].x.x)) m.qoff[n] = null; // on repart propre
    if (!m.qoff[n] && m.qout[n] && !Number.isFinite(m.qout[n].x + m.qout[n].w)) m.qout[n] = null;
    if (!m.qoff[n]) {
      m.qoff[n] = new THREE.Quaternion();
      m.qout[n] = m.qout[n] || t.clone();
      m.qv[n] = { x: V(), v: V() };
      m.qP[n] = t.clone();
    }
    const S = m.qv[n];
    if (fresh) {
      m.qoff[n].copy(m.qout[n]).multiply(_iq.copy(t).invert());
      qLog(m.qoff[n], S.x);
      if (dt > 0) qLog(_iq.copy(m.qout[n]).multiply(m.qP[n].clone().invert()), S.v).divideScalar(dt);
      else S.v.set(0, 0, 0);
      if (S.v.length() > 12) S.v.setLength(12); // au plus une dizaine de degrés de dépassement
    } else if (dt > 0) {
      decay(S.x, S.v, y, dt);
      qExp(S.x, m.qoff[n]);
    }
    m.qP[n].copy(m.qout[n]);
    m.qout[n].copy(m.qoff[n]).multiply(t);
  }
}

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
/* Main posée sur l'arme : y le long des doigts, p vers où regarde la paume, tous deux dans le repère de l'arme.
   À gauche la paume est du côté -x de l'os, à droite du côté +x (voir la main dans body.js). */
const handQ = (S, y, p, gq, q) => {
  const Y = y.clone().normalize(),
    X = p.clone().addScaledVector(Y, -p.dot(Y)).normalize().multiplyScalar(S === 'L' ? -1 : 1);
  return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y))).premultiply(gq);
};
const CUP = [V(0.9, -0.42, -0.12), V(0.42, 0.9, 0)], // sous le garde-main ou le chargeur
  WRAP = [V(0.32, 0.06, -0.95), V(0.95, 0, 0.3)]; // contre le flanc gauche : poignée du pistolet, levier d'armement
// étapes [instant, x, y, z] parcourues en douceur
const trajet = (K, u) => {
  let i = 0;
  while (i < K.length - 2 && u >= K[i + 1][0]) i++;
  const a = K[i],
    b = K[i + 1],
    e = sm((u - a[0]) / (b[0] - a[0]));
  return V(mix(a[1], b[1], e), mix(a[2], b[2], e), mix(a[3], b[3], e));
};
const bosse = (u, a, b) => sm((u - a) / ((b - a) * 0.4)) * (1 - sm((u - a - (b - a) * 0.45) / ((b - a) * 0.55)));
/* Cycle de culasse, en secondes depuis le tir : elle part d'un coup, touche le fond, et le ressort la ramène. */
const cycle = (t, back = 0.024, hold_ = 0.018, home = 0.05) => (t < back ? sm(t / back) : t < back + hold_ ? 1 : 1 - sm((t - back - hold_) / home));
/* Recharge, dans le repère de l'arme : la main gauche saisit le chargeur, le tire, va en prendre un autre à la ceinture,
   l'enfonce, puis arme la culasse si elle était restée ouverte. u de 0 à 1. */
function recharge(m, u, vide) {
  const d = m.gun[0].userData,
    G0 = prise(m),
    ceint = [-0.1, -0.36, 0.2];
  if (d.pump) {
    // cartouche par cartouche : prise sur la crosse, poussée par la trappe, dessous
    const n = 3,
      a = 0.12,
      w = (0.8 - a) / n,
      k = cl((u - a) / w, 0, n - 1e-4),
      q = k % 1,
      A = [-0.085, 0.0, 0.165],
      B = [-0.045, -0.055, -0.01],
      C = [-0.04, -0.05, -0.05];
    const p = u < a ? trajet([[0, ...G0], [a, ...A]], u) : u < 0.8 ? trajet([[0, ...(k < 1 ? A : C)], [0.3, ...A], [0.66, ...B], [0.92, ...C], [1.01, ...C]], q) : trajet([[0.8, ...C], [0.9, ...G0], [1.01, ...G0]], u); // prettier-ignore
    return { p, o: u > 0.06 && u < 0.86 ? sm((u - 0.06) / 0.06) * (1 - sm((u - 0.8) / 0.06)) * 0.6 : 0, mag: u > a && u < 0.8 && q > 0.27 && q < 0.93 ? p.clone().add(V(0.04, 0.05, -0.075)) : null, voir: false, choc: u > a && u < 0.8 ? bosse(q, 0.7, 1) : 0, rack: bosse(u, 0.89, 1), ouvert: 0 }; // prettier-ignore
  }
  const M0 = V(...d.magB).add(V(0, ...d.mag0)).add(V(-0.056, -0.018, 0)),
    b = [M0.x, M0.y, M0.z],
    H = m.short ? null : [-0.085, 0.042, 0.012],
    K = [[0, ...G0], [0.15, ...b], [0.27, b[0] - 0.02, b[1] - 0.13, b[2] + 0.02], [0.35, ...ceint], [0.39, ...ceint], [0.52, b[0], b[1] - 0.08, b[2] + 0.01], [0.585, ...b], [0.62, ...b]]; // prettier-ignore
  if (vide && H) K.push([0.7, ...H], [0.77, H[0], H[1], H[2] + 0.05], [0.8, H[0] - 0.02, H[1], H[2] + 0.03]);
  K.push([vide && H ? 0.92 : 0.8, ...G0], [1.01, ...G0]);
  const p = trajet(K, u),
    tient = u > 0.15 && u < 0.585;
  return {
    p,
    o: vide && H ? sm((u - 0.62) / 0.07) * (1 - sm((u - 0.8) / 0.08)) : m.short ? sm((u - 0.62) / 0.12) : 0, // de la coupe à la prise de flanc
    mag: tient ? p.clone().sub(M0).add(V(0, ...d.mag0)) : null,
    voir: u < 0.345 || u > 0.38,
    choc: bosse(u, 0.55, 0.68) + 0.7 * bosse(u, vide && H ? 0.76 : 9, vide && H ? 0.86 : 10),
    tire: vide && H ? sm((u - 0.7) / 0.07) * (1 - sm((u - 0.785) / 0.03)) : 0,
    ouvert: vide && u < (H ? 0.7 : 0.74) ? 1 : 0,
  };
}
// poignet gauche au repos sur l'arme
const prise = (m) => {
  const d = m.gun[0].userData;
  return m.short ? [-0.079, -0.056, 0.042] : [-0.056, d.fy - 0.014, d.fore];
};
export function poseMan(m, s, dt) {
  if (m.rag) {
    return;
  }
  // arrêt sur impact : le corps touché se fige un instant, puis la réaction part d'un coup
  if (m.hs > 0 && dt > 0) {
    const h = Math.min(dt, m.hs);
    m.hs -= dt;
    dt = dt - h + h * 0.1;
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
  // roulade : le corps fait face à ce qu'on vise, quelle que soit la direction ; l'arme ne se lève qu'une fois relevé
  const tac = s.mode === 'roll' && s.combat;
  if (tac && s.prog < 0.72) s = { ...s, combat: false };
  const mode = s.mode,
    sh = s.sh || 1,
    grounded = mode === 'ground' || mode === 'cover';
  // orientation : vers la visée en combat, sinon vers le déplacement. Le déplacement lui-même ne l'attend jamais.
  let want = s.combat ? s.aimYaw : sp > 0.6 ? yawOf(v) : (m.yaw ?? s.aimYaw);
  /* Omni-mouvement : de côté ou en arrière, le buste et l'arme restent vers l'avant, seules les jambes suivent.
     rv : angle entre le déplacement et le regard ; deux seuils pour ne pas hésiter à la limite. */
  const rv =
    sp > 0.6 || mode === 'slide'
      ? wrap((['slide', 'vault'].includes(mode) && s.dd ? yawOf(V(s.dd.x, 0, s.dd.z)) : yawOf(v)) - s.aimYaw)
      : 0;
  m.om = ['ground', 'slide', 'vault'].includes(mode) && sp > 1 && !s.cover && Math.abs(rv) > (m.om ? 0.7 : 0.95);
  const omni = m.om && !s.combat;
  const face = omni || (mode === 'vault' && m.om); // franchissement de côté ou en arrière : face à la cible, même en visant
  if (face || mode === 'flip') want = s.aimYaw;
  // suspendu : face au mur, et le bassin ne suit la visée qu'en partie
  const hW = mode === 'hang' || mode === 'wallclimb' ? yawOf(V(-s.n.x, 0, -s.n.z)) : 0,
    hA = mode === 'hang' && s.combat ? wrap(s.aimYaw - hW) : 0;
  if (mode === 'hang' || mode === 'wallclimb') want = hW + hA * 0.55;
  if (['dive', 'land', 'lroll', 'roll', 'slide', 'vault', 'mantle', 'over', 'wheel', 'getup'].includes(mode) && s.dd && !face)
    want = yawOf(V(s.dd.x, 0, s.dd.z));
  // roulade : de côté et en arrière, ou dès qu'on vise, le corps reste face à l'avant, comme en course
  if (mode === 'roll') {
    if (m.was !== 'roll') {
      m.fr = m.yaw ?? want;
      m.rd = m.was === 'dive' || m.was === 'land'; // sortie de plongeon : le corps est déjà couché, la roulade reprend de là
      m.rs = Math.abs(wrap(yawOf(V(s.dd.x, 0, s.dd.z)) - s.aimYaw)) > 0.95;
    }
    if (tac || m.rs) want = s.aimYaw;
    if (m.rd && m.was !== 'roll') m.fr = want;
    m.fr += wrap(want - m.fr) * (1 - Math.exp(-20 * dt));
  }
  m.lt = mode === m.was ? (m.lt || 0) + dt : 0; // temps passé dans ce mouvement
  if (!['dive', 'land', 'lroll'].includes(mode)) m.pth = null;
  if (mode !== m.was) {
    m.from = m.was;
    // entrée dans un geste : le corps encaisse au lieu d'y glisser
    const D = sp > 0.5 ? V(s.v.x, 0, s.v.z).normalize() : fwd(m.yaw ?? s.aimYaw),
      k = cl(sp / 8, 0.35, 1),
      jolt = (o, d, w) => o?.v && o.v.addScaledVector(V(d.z, 0, -d.x), -w * k),
      back = D.clone().negate();
    if (mode === 'slide') {
      m.landV = (m.landV || 0) + 5 * k;
      jolt(m.jCh, back, 3);
      jolt(m.jHd, back, 3.5);
    } else if (mode === 'roll' || mode === 'lroll') jolt(m.jHd, D, 6);
    else if (mode === 'vault' || mode === 'mantle' || mode === 'over' || mode === 'wheel') {
      jolt(m.jCh, D, 2.5);
      jolt(m.jHd, D, 2);
    } else if (mode === 'land' && m.was === 'dive') {
      jolt(m.jCh, D, 5);
      jolt(m.jHd, D, 6);
    } else if (mode === 'wallclimb') jolt(m.jCh, back, 1.5);
  }
  // réception : on sait à quelle vitesse on tombait, et sur quel pied on arrive
  if (mode === 'air' || mode === 'vault') m.vyA = s.v.y;
  else {
    // réception : un coup de ressort, le bassin descend en 0,07 s puis remonte, au lieu de tomber d'un bloc
    if (mode === 'ground' && m.vyA < -2.5) m.landV = (m.landV || 0) + cl(-m.vyA / 13, 0, 1) * 30;
    // chute de plus d'un étage : genou plié, une main au sol. Un peu moins haut mais lancé : il pique du nez et se rattrape.
    if (mode === 'ground' && m.lt === 0 && m.vyA < -8) m.hl = { t: 0, big: m.vyA < -9.4, s: (m.hlS = -(m.hlS || 1)) };
    if (mode === 'ground' && m.lt === 0 && sp > 2 && (m.was === 'air' || m.was === 'vault' || m.was === 'wheel'))
      m.ph = (m.was === 'vault' ? -1 : m.lead) > 0 ? 0.5 : 0;
    if (mode === 'ground' && m.lt === 0 && m.was === 'roll' && m.rl) m.ph = m.rl.L ? 0.08 : 0.58; // la jambe longue vient de se poser devant : la course repart de là
    // montée rapide : le pied gauche vient de se poser devant
    if (mode === 'ground' && m.lt === 0 && m.was === 'mantle' && m.qk) m.ph = 0.08;
    m.vyA = 0;
    if (mode === 'ground' && m.lt === 0 && m.was === 'slide') m.se = 0;
  }
  if (mode === 'air' && m.lt === 0) {
    // le pied déjà devant mène le saut ; en quittant un mur, c'est la jambe côté vide
    const d = sp > 0.5 ? v : fwd(m.yaw),
      o = m.out;
    m.jump = s.v.y > 2 ? 1 : 0;
    m.lead =
      m.was === 'wallrun' ? -m.wsd : o?.fL && o?.fR ? ((o.fR.x - o.fL.x) * d.x + (o.fR.z - o.fL.z) * d.z >= 0 ? 1 : -1) : 1;
    m.offWall = (m.was === 'wallrun' || m.was === 'wallclimb') && m.jump ? (m.was === 'wallrun' ? m.wn : m.wcN) : null;
    m.offBar = m.was === 'barre' && s.v.y > 0;
  }
  m.was = mode;
  if (mode !== 'roll') m.rl = null;
  if (mode !== 'ground' && mode !== 'cover') m.lk = m.so = m.stp = null; // décollé : plus d'appui à tenir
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
    // ressort un peu souple : le buste dépasse légèrement au freinage et au départ, puis se pose (poids, inertie)
    const goal = ac.multiplyScalar(0.0075);
    m.leanV ||= V();
    const n = Math.max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      m.leanV.addScaledVector(goal.clone().sub(m.lean), 121 * h).addScaledVector(m.leanV, -2 * 0.55 * 11 * h);
      m.lean.addScaledVector(m.leanV, h);
    }
    if (m.lean.length() > 0.5) m.lean.setLength(0.5);
    if (!Number.isFinite(m.lean.x + m.lean.z)) m.lean.set(0, 0, 0), m.leanV.set(0, 0, 0);
  }
  // encaissement des balles : ressort amorti sur le buste
  for (const a of ['x', 'z']) {
    const f = 'fl' + a,
      w = 'fv' + a;
    m[w] += (-m[f] * 160 - m[w] * 15) * dt;
    m[f] += m[w] * dt;
  }
  m.rec *= Math.exp(-13 * dt);
  {
    const n = Math.max(1, Math.ceil(dt * 240)) || 1,
      h = dt > 0 ? dt / n : 0;
    if (!Number.isFinite(m.land + (m.landV || 0))) m.land = m.landV = 0;
    m.landV ||= 0;
    for (let i = 0; i < n; i++) {
      m.landV = (m.landV || 0) + (-196 * m.land - 2 * 0.75 * 14 * m.landV) * h;
      m.land = cl(m.land + m.landV * h, -0.12, 1.2);
    }
  }
  m.hip *= Math.exp(-10 * dt);

  const T = {
    key: cv
      ? 'cover' + m.wid + (s.reload > 0 ? 'r' : '')
      : mode + (s.combat ? 'c' : omni ? 'o' : '') + m.wid + (s.reload > 0 ? 'r' : '') + sh,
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
    look = s.combat || omni || mode === 'cover' || sp < 0.6 ? aim.clone() : F.clone().lerp(aim, 0.35);
  let footF = null,
    gp = null,
    gd = null,
    lp = null,
    lpk = 1,
    gu = UP.clone();

  // cycle de marche : pied au sol qui recule à la vitesse réelle (pas de patinage), puis retour en l'air
  const gait = (cr, frame, cb = s.combat || omni) => {
    const dir = sp > 0.3 ? v.clone().divideScalar(sp) : F.clone(),
      rel = wrap(yawOf(dir) - (cb ? s.aimYaw : m.yaw));
    let hr = rel;
    if (Math.abs(rel) > 1.95) hr = wrap(rel + Math.PI);
    if (cb && sp > 0.4) {
      hipF = fwd(s.aimYaw + cl(hr, -1.2, 1.2) * (omni ? 0.95 : 0.8) * cl(sp / 3, 0, 1));
    }
    const amp = cl(sp / 1.2, 0, 1);
    m.amp += (amp - m.amp) * (1 - Math.exp(-(amp < m.amp ? 26 : 12) * dt));
    const rn = (omni ? 0.55 : cb || frame === 'wall' ? 0 : 1) * cl((sp - 2.6) / 2.6, 0, 1) * (1 - cr), // course franche
      fast = cl((sp - 5) / 3.5, 0, 1), // sprint
      tacK = s.combat && !omni ? 1 : 0, // visée : petits pas rapides, bassin stable
      bw = cb && Math.abs(rel) > 1.95 ? cl(sp / 2, 0, 1) : 0, // recul : petits pas, on pose la pointe d'abord
      stride = (1.0 + sp * 0.27 + Math.max(0, sp - 2.5) * 0.2) * (1 - 0.2 * tacK) * (1 - 0.18 * bw),
      duty = mix(0.62, mix(0.27, 0.24, rn), cl((sp - 2) / 5.5, 0, 1)),
      // course : le pied se pose presque sous le corps et pousse loin derrière
      back = -0.07 * rn * fast - 0.04 * rn,
      // freinage : ce qu'il reste d'élan quand on s'arrête net
      vlS = m.vl.length(),
      bk = cl((vlS - sp - 0.8) / 4, 0, 1) * cl(1 - sp / 3, 0, 1) * (1 - cr),
      bd = vlS > 0.1 ? m.vl.clone().divideScalar(vlS) : F.clone();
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
    const wide = mix(cb ? (s.combat && !omni ? 0.19 : 0.16) : 0.12, 0.075, cl(sp / 7, 0, 1)) + cr * 0.05;
    if (sp > 1) m.bkF = m.ph < 0.5 ? 1 : 0; // le pied en l'air sera celui qui freine
    for (const [i, si] of [
      [0, -1],
      [1, 1],
    ]) {
      const f = (m.ph + i * 0.5) % 1,
        half = stride * duty * 0.5,
        // même angle de pied juste avant et juste après le décollage, et pareil à la pose : il ne saute jamais
        pOff = mix(mix(0.55, 1.05, rn), -0.25, bw) * cl(sp / 4, 0, 1),
        pIn = mix(mix(-0.35, -0.08, rn * fast), 0.5, bw) * cl(sp / 4, 0, 1);
      let al,
        y = 0,
        pt = 0;
      if (f < duty) {
        const u = f / duty;
        al = mix(half, -half, u);
        pt = u < 0.18 ? pIn * (1 - sm(u / 0.18)) : u > 0.62 ? pOff * ((u - 0.62) / 0.38) ** 2 : 0;
      } else {
        const u = (f - duty) / (1 - duty);
        al = mix(-half, half, mix(sm(u), sm(Math.pow(u, 0.84)), rn)); // en course, la jambe revient tout de suite sous le corps
        y =
          mix(0.09, 0.36, cl((sp - 2) / 6, 0, 1)) *
          (1 - cr * 0.55) *
          Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.12)), 1) *
          (1 - u * 0.35);
        // en course : le talon fouette derrière, puis le pied reste haut pendant que le genou monte devant, et ne retombe qu'à la fin
        y = mix(y, mix(0.3, 0.45, fast) * sm(u / 0.2) * (1 - 0.36 * sm((u - 0.24) / 0.3)) * (1 - sm((u - 0.7) / 0.3)), rn);
        pt = mix(pOff, pIn, sm(u)) + 0.62 * rn * (1 - bw) * cl(sp / 4, 0, 1) * Math.sin(Math.PI * cl(u / 0.6, 0, 1)) ** 2; // la semelle continue de se lever derrière, puis revient
        y *= 1 - 0.35 * tacK - 0.25 * bw;
        // la jambe va chercher devant, puis revient griffer le sol juste avant de se poser
        al += 0.17 * rn * Math.sin(Math.PI * cl((u - 0.5) / 0.5, 0, 1));
      }
      // le pied pivote sur sa pointe : la cheville monte au lieu d'enfoncer les orteils
      y += 0.125 * Math.sin(Math.max(0, pt)) * (f < duty ? 1 : 1 - sm((f - duty) / (1 - duty) / 0.5));
      al += back;
      const st = cb ? (si < 0 ? 0.13 : -0.11) * sh : 0;
      const q = V()
        .addScaledVector(fr, si * wide)
        .addScaledVector(dir, al * m.amp)
        .addScaledVector(ff, st * (1 - m.amp))
        // arrêt net : un pied se plante devant, l'autre retient derrière
        .addScaledVector(bd, bk * (1 - m.amp) * (i === (m.bkF ?? 0) ? 0.36 : -0.14));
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
            lx = p.x + v.x * left + fr.x * si * wide + dir.x * (half + back),
            lz = p.z + v.z * left + fr.z * si * wide + dir.z * (half + back),
            g0 = cl((m.fg[i] ?? p.y) - p.y, -0.7, 0.7),
            g1 = gr(lx, lz),
            up = Math.max(0, g1 - g0);
          q.y += mix(g0, g1, sm(u * 1.5)) + up * 0.35 * Math.sin(Math.PI * u); // passe au-dessus du nez de marche
          if (u > 0.9) m.fg[i] = p.y + g1;
        }
      }
      // Pied d'appui verrouillé au sol : une fois posé il ne bouge plus tant que la jambe peut suivre.
      // À l'arrêt, les pieds restent où ils sont et se replacent par petits pas, un à la fois.
      if (frame !== 'wall' && (mode === 'ground' || mode === 'cover')) {
        m.lk ||= [null, null];
        m.so ||= [null, null];
        const wx = p.x + q.x,
          wz = p.z + q.z,
          L = m.lk[i];
        if (m.amp >= 0.3 && f < duty) {
          m.so[i] = null;
          if (!L) m.lk[i] = { x: wx, z: wz };
          else {
            let ex = L.x - wx,
              ez = L.z - wz;
            const e = Math.hypot(ex, ez);
            if (e > 0.25) {
              // la jambe ne peut plus suivre (virage sec, choc) : le pied glisse juste ce qu'il faut, sans sauter
              ex *= 0.25 / e;
              ez *= 0.25 / e;
              L.x = wx + ex;
              L.z = wz + ez;
            }
            q.x += ex;
            q.z += ez;
          }
        } else if (m.amp >= 0.3) {
          // en l'air : il part d'où il était posé et rejoint la trajectoire prévue avant le milieu du pas
          const u = (f - duty) / (1 - duty);
          if (L) {
            m.so[i] = { x: L.x - wx, z: L.z - wz };
            m.lk[i] = null;
          }
          const o = m.so[i];
          if (o && Math.hypot(o.x, o.z) < 0.6) {
            const k = 1 - sm(u / 0.55);
            q.x += o.x * k;
            q.z += o.z * k;
          }
        } else {
          // presque immobile
          let A = L;
          if (!A) {
            // foulée coupée : le pied part de là où il est vraiment, pas de sa place d'arrivée
            const o = m.out?.[i ? 'fR' : 'fL'],
              near = o && Math.hypot(o.x - q.x, o.z - q.z) < 1.2;
            A = m.lk[i] = near ? { x: p.x + o.x, z: p.z + o.z } : { x: wx, z: wz };
          }
          const S = m.stp;
          if (S && S.i === i) {
            S.t = Math.min(1, S.t + dt / S.T);
            const k = sm(S.t);
            q.x = mix(S.x, wx, k) - p.x;
            q.z = mix(S.z, wz, k) - p.z;
            q.y += Math.sin(Math.PI * S.t) * S.h;
            if (S.t >= 1) {
              m.lk[i] = { x: wx, z: wz };
              m.stp = null;
              m.lastStep = i;
              m.foot = 1;
            }
          } else {
            const e = Math.hypot(A.x - wx, A.z - wz);
            if (e > 1.2) A = m.lk[i] = { x: wx, z: wz }; // téléporté
            else if (!S && bk > 0.45 && i === (m.bkF ?? 0) && e > 0.13) m.stp = { i, t: 0, x: A.x, z: A.z, T: mix(0.1, 0.17, cl(e / 0.9, 0, 1)), h: 0.05 }; // il plante le pied tout de suite
            else if (!S && e > 0.13 && (m.lastStep !== i || e > 0.3)) m.stp = { i, t: 0, x: A.x, z: A.z, T: mix(0.17, 0.24, cl(e / 0.5, 0, 1)), h: mix(0.05, 0.1, cl(e / 0.5, 0, 1)) };
            q.x = A.x - p.x;
            q.z = A.z - p.z;
          }
        }
      }
      out.push([q, ff.clone().applyAxisAngle(fr, -pt * m.amp)]);
    }
    // le bassin est au plus bas au milieu de l'appui, au plus haut en suspension
    const bob = -Math.cos((m.ph - duty / 2) * 4 * Math.PI) * mix(0.014, mix(0.042, 0.066, rn), cl(sp / 7, 0, 1)) * m.amp * (1 - 0.55 * tacK);
    pel = V(0, mix(0.93, 0.5, cr) - 0.035 * m.amp * cl(sp / 5, 0, 1) + bob - m.land * 0.34, 0);
    pel.y += Math.min(0, out[0][0].y, out[1][0].y) * 0.8;
    pel.addScaledVector(fr, Math.sin(m.ph * 2 * Math.PI) * 0.022 * m.amp);
    pel.y += 0.025 * rn * fast; // grand, les hanches hautes
    if (!cb) pel.addScaledVector(dir, 0.02 * sp * 0.3);
    const dv = v.clone().sub(m.vl),
      brake = dv.dot(m.vl) < 0 ? 0.3 : 1,
      push = dv.multiplyScalar(brake * (cb ? 0.03 : 0.088));
    if (push.length() > 0.62) push.setLength(0.62);
    const lean = V()
      .copy(m.lean)
      .multiplyScalar(cb ? 1 : 0.62)
      .add(push);
    lean.addScaledVector(
      dir,
      Math.min(omni ? 0.2 : cb ? 0.12 : 0.46, sp * (omni ? 0.03 : cb ? 0.011 : 0.052)) * (cr > 0.5 ? 0.5 : 1),
    );
    pel.y -= push.length() * (cb ? 0.05 : 0.2) + 0.13 * bk + 0.05 * bw + (omni ? 0.03 * cl(sp / 5, 0, 1) : 0);
    pel.addScaledVector(bd, -0.17 * bk); // les hanches restent derrière, les genoux absorbent
    if (bw) lean.addScaledVector(hipF, 0.3 * bw); // en reculant, le buste reste vers l'avant, prêt à tirer
    if (!cb) lean.addScaledVector(dir, Math.sin(m.ph * 4 * Math.PI - 0.6) * 0.05 * rn * m.amp);
    pel.addScaledVector(push, 0.12);
    if (rn > 0) hipF = hipF.clone().applyAxisAngle(UP, -Math.cos(m.ph * 2 * Math.PI) * 0.13 * rn * m.amp);
    chU = UP.clone()
      .add(lean)
      .addScaledVector(hipF, cr * 0.42 + m.land * 0.5);
    pelUp = UP.clone()
      .addScaledVector(lean, 0.55)
      .addScaledVector(hipF, cr * 0.2);
    chF = cb
      ? fwd(s.aimYaw + (omni ? cl(hr, -1, 1) * 0.22 : 0) - (m.short ? 0.14 : 0.42) * sh)
      : F.clone().applyAxisAngle(UP, Math.cos(m.ph * 2 * Math.PI) * (m.short ? 0.32 : 0.3) * m.amp * cl(sp / 5, 0, 1));
    {
      const sw = Math.sin(m.ph * 2 * Math.PI) * m.amp * cl(sp / 4, 0, 1) * (1 - cr * 0.6);
      pelUp.addScaledVector(fr, -sw * 0.075);
      chU.addScaledVector(fr, sw * 0.045);
      if (!cb) look = F.clone().addScaledVector(UP, -0.1 * fast).lerp(aim, 0.25); // en sprint, le regard file vers l'avant
    }
    if (s.combat && !omni) {
      // en visée : posture de combat, genoux fléchis, bassin bas, buste penché dans l'arme
      const cs = (1 - cr) * (1 - 0.5 * cl(sp / 4, 0, 1));
      pel.y -= 0.065 * cs;
      chU.add(V(aim.x, 0, aim.z).normalize().multiplyScalar(0.17 * cs));
      pelUp.addScaledVector(hipF, 0.05 * cs);
    }
    kL = kR = hipF;
    [ftL, ftR] = out;
    // montée : buste vers l'avant ; descente : buste en arrière, appuis plus bas
    chU.addScaledVector(dir, m.gr * (m.gr > 0 ? 0.3 : 0.16));
    pelUp.addScaledVector(dir, m.gr * 0.1);
    pel.y -= Math.max(0, -m.gr) * 0.05;
    if (sp < 0.4) {
      // à l'arrêt : il respire, et son poids passe lentement d'une jambe à l'autre
      const still = 1 - m.amp,
        shift = Math.sin(m.t * 0.55) * 0.6 + Math.sin(m.t * 0.23 + 1.3) * 0.4;
      chU.addScaledVector(F, Math.sin(m.t * 1.9) * 0.012);
      pel.addScaledVector(fr, shift * 0.018 * still);
      pelUp.addScaledVector(fr, -shift * 0.03 * still);
      chU.addScaledVector(fr, shift * 0.02 * still);
    }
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
  } else if (mode === 'hang') {
    /* Suspendu d'une main : semelles contre la paroi, genoux fléchis. En visant derrière soi, le corps s'ouvre et les jambes pendent. */
    const n = V(s.n.x, 0, s.n.z),
      t = V(n.z, 0, -n.x), // vers la droite, face au mur
      back = sm((Math.abs(hA) - 1.3) / 0.8),
      sway = Math.sin(m.t * 1.6) * 0.015,
      mv = cl(sp / 1.8, 0, 1);
    if (mv > 0.1) m.ph = (m.ph + (sp * dt) / 1.1) % 1;
    const st = Math.sin(m.ph * 2 * Math.PI) * mv,
      foot = (x, y, lift) => [
        V(0, y + lift, 0)
          .addScaledVector(t, x)
          .addScaledVector(n, -0.2)
          .lerp(
            V(0, 0.1 + 0.05 * Math.sign(x), 0)
              .addScaledVector(t, x * 0.8)
              .addScaledVector(n, 0.04),
            back,
          ),
        UP.clone()
          .addScaledVector(n, -0.15)
          .lerp(V(0, -0.8, 0).addScaledVector(n, -0.5), back),
        n.clone().addScaledVector(UP, 0.2).lerp(UP.clone().addScaledVector(n, -0.3), back),
      ];
    pel = V(0, 0.9, 0)
      .addScaledVector(n, 0.06 - 0.03 * back + sway)
      .addScaledVector(t, 0.03);
    pelUp = UP.clone().addScaledVector(n, 0.12);
    chU = UP.clone().addScaledVector(n, 0.14).addScaledVector(t, 0.14);
    hipF = fwd(hW + hA * 0.55);
    chF = fwd(hW + hA * 0.82 - (s.combat ? 0.14 * sh : 0));
    // le pied qui mène s'écarte, l'autre le rejoint : le corps avance par à-coups, pas en glissant
    const lat = mv > 0.1 ? Math.sign(v.x * t.x + v.z * t.z) || 1 : 1,
      wide = Math.max(0, st) * 0.3,
      late = Math.max(0, -st) * 0.22;
    ftL = foot(-0.13 + (lat < 0 ? -wide : late * 0.4 - 0.06 * mv), 0.3, 0.09 * Math.abs(st));
    ftR = foot(0.15 + (lat > 0 ? wide : -late * 0.4 + 0.06 * mv), 0.16, 0.07 * Math.abs(st));
    pel.addScaledVector(t, lat * 0.07 * st).add(V(0, 0.05 * Math.abs(st), 0));
    chU.addScaledVector(t, lat * 0.12 * mv);
    kL = n.clone().multiplyScalar(-0.4).addScaledVector(t, -0.5).addScaledVector(UP, 0.6);
    kR = n.clone().multiplyScalar(-0.4).addScaledVector(t, 0.5).addScaledVector(UP, 0.6);
    if (!s.combat) look = n.clone().negate().lerp(aim, 0.6);
    lp = V(s.plant.x - p.x, s.plant.y - p.y + 0.03, s.plant.z - p.z);
    lpk = 1;
    rate = 18;
  } else if (mode === 'wallclimb') {
    /* Course verticale. Chaque semelle reste plantée au même endroit du mur pendant que le corps passe au-dessus :
       le pied se pose à hauteur de hanche, la jambe se déplie jusqu'au bout, puis l'autre genou monte.
       Les foulées suivent la hauteur gagnée, pas le temps : rapides au départ, de plus en plus étirées vers le haut. */
    const n = V(s.n.x, 0, s.n.z),
      t = V(n.z, 0, -n.x), // vers la gauche du corps, face au mur : x négatif = gauche
      u = s.prog || 0;
    if (m.lt === 0) {
      m.wcY = s.p.y;
      m.wcN = V(s.n.x, 0, s.n.z);
      m.wcR = m.from === 'wallrun'; // suite d'une course au mur : les bras continuent de pomper
      const o = m.out;
      m.wcL = o?.fL && o?.fR && (o.fL.x - o.fR.x) * -n.x + (o.fL.z - o.fR.z) * -n.z > 0 ? 1 : 0; // le pied resté derrière part le premier
    }
    const STEP = 0.76,
      up = Math.max(0, s.p.y - m.wcY),
      ph = up / STEP,
      f = ph % 1,
      odd = Math.floor(ph) % 2,
      on = m.wcL ? 1 - odd : odd, // jambe en appui : 0 gauche, 1 droite
      wl = cl((s.wl ?? 0.38) - 0.12, 0.2, 0.72), // de la verticale du corps à la semelle
      end = m.wcR ? sm((u - 0.68) / 0.32) : sm((u - 0.5) / 0.5), // en haut de l'élan, le corps s'étire
      hit = up < 0.02 ? 1 : Math.exp(-f * 5) * (1 - 0.6 * end), // le bassin s'écrase un peu à chaque appui
      sd = on ? 1 : -1;
    if (m.wcS !== Math.floor(ph) && m.lt > 0) m.foot = 1;
    m.wcS = Math.floor(ph);
    m.ph = ((on ? 0.5 : 0) + f * 0.5) % 1;
    pel = V(0, 0.98 - 0.08 * hit + 0.05 * f, 0).addScaledVector(n, 0.1 * hit + 0.05 * (1 - end)).addScaledVector(t, 0.05 * sd);
    // appui : la semelle ne bouge plus sur le mur, le talon se décolle à la poussée
    const stance = (x) => [
        V(0, 0.93 - f * STEP, 0).addScaledVector(t, x).addScaledVector(n, -wl),
        UP.clone().addScaledVector(n, -0.15 - 0.75 * f * f),
        n.clone().addScaledVector(UP, 0.1 + 0.5 * f),
      ],
      // retour : le talon remonte sous la fesse, le genou monte haut contre le mur, puis le pied va se poser
      swing = (x) => {
        const k = sm(f),
          b = Math.sin(Math.PI * Math.min(1, f * 1.15));
        return [
          V(0, mix(0.17, 0.93, k) + 0.02 * b, 0).addScaledVector(t, x).addScaledVector(n, -wl + (wl + 0.1) * b),
          UP.clone().addScaledVector(n, -0.2 - 1.1 * b),
          n.clone().addScaledVector(UP, 0.3 - 1.2 * b),
        ];
      },
      L1 = on ? swing : stance,
      R1 = on ? stance : swing;
    ftL = L1(-0.1);
    ftR = R1(0.1);
    // dernière foulée : la jambe libre se laisse tomber, le corps devient une seule ligne vers l'arête
    {
      const fr = on ? ftL : ftR,
        k = end * sm((ph - 2) / 0.6);
      fr[0].lerp(V(0, 0.42, 0).addScaledVector(t, on ? -0.12 : 0.12).addScaledVector(n, 0.06), k);
      fr[1].lerp(UP.clone().addScaledVector(n, -1).multiplyScalar(-0.2).addScaledVector(n, -0.8), k);
    }
    const kn = (x) => UP.clone().addScaledVector(n, -0.35).addScaledVector(t, x);
    kL = kn(-0.12);
    kR = kn(0.12);
    pelUp = UP.clone().addScaledVector(n, 0.22 * hit).addScaledVector(t, -0.1 * sd * (1 - f));
    chU = UP.clone()
      .addScaledVector(n, 0.34 * hit - 0.1 * f - 0.06 * end)
      .addScaledVector(t, 0.14 * sd * (1 - 0.4 * end));
    const tw = sd * (0.32 - 0.5 * f) * (1 - 0.4 * end); // épaules et bassin se croisent à chaque foulée
    hipF = fwd(hW + tw * 0.7);
    chF = fwd(hW - tw);
    look = n.clone().negate().addScaledVector(UP, 0.9);
    // main libre : elle plaque le mur pour tirer, puis part chercher l'arête bras tendu
    const pull = V(0, 1.66 - Math.min(up, 0.8), 0),
      top = V(0, 2.02 + 0.14 * end, 0),
      rk = sm((up - 0.62) / 0.6);
    lp = pull.lerp(top, rk).addScaledVector(t, -0.2 + 0.06 * rk).addScaledVector(n, -wl + 0.06 + 0.2 * Math.sin(Math.PI * rk));
    if (m.wcR) {
      // le bras libre pompe à l'opposé de l'autre, poing qui monte au visage puis descend à la hanche ; il ne part vers l'arête qu'à la fin
      const a = -sd * Math.cos(Math.PI * f),
        k = sm((u - 0.52) / 0.24);
      lp = V(0, 1.2 + 0.3 * a, 0)
        .addScaledVector(t, -0.3 + 0.05 * a)
        .addScaledVector(n, -0.1 - 0.14 * a)
        .lerp(top.addScaledVector(t, -0.14).addScaledVector(n, -wl + 0.06), k);
    }
    lpk = sm(m.lt / 0.07);
    // bras de l'arme : il pompe avec les jambes, puis se lève près du visage
    const pm = sd * Math.cos(Math.PI * f) * (1 - end);
    gp = V(0, 1.22 + 0.16 * pm + 0.26 * end, 0).addScaledVector(t, 0.31 - 0.03 * end).addScaledVector(n, 0.02 - 0.16 * end + 0.1 * Math.abs(pm));
    gd = UP.clone().addScaledVector(n, -0.5 + 0.35 * end).addScaledVector(t, m.short ? 0.05 : -0.45).normalize();
    gu = n.clone().addScaledVector(UP, 0.2);
    rate = 26;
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
    pel = V(0, 0.98 + bob - (1 - k) * 0.18, 0).addScaledVector(n, mix(-0.02, 0.2, k));
    pelUp = UP.clone()
      .addScaledVector(n, mix(0.12, 0.62, k))
      .addScaledVector(dir, 0.16);
    chU = UP.clone()
      .addScaledVector(n, mix(0.2, 0.42, k))
      .addScaledVector(dir, 0.44 + Math.sin(m.ph * 4 * Math.PI) * 0.05);
    hipF = dir.clone().applyAxisAngle(UP, -Math.cos(m.ph * 2 * Math.PI) * 0.26);
    if (!s.combat) {
      chF = dir.clone().applyAxisAngle(UP, Math.cos(m.ph * 2 * Math.PI) * 0.24);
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
  } else if (mode === 'corner') {
    /* Corner swing : pendu d'une main à la barre d'angle, le corps se couche vers l'extérieur du virage,
       les jambes balaient large, puis se ramènent devant pour l'impulsion ou la réception. */
    const H = V(s.plant.x - p.x, s.plant.y - p.y, s.plant.z - p.z),
      I = V(H.x, 0, H.z).normalize(),
      dir = sp > 0.3 ? v.clone().divideScalar(sp) : F.clone(),
      u = cl(s.prog || 0, 0, 1),
      sd = I.dot(V(-dir.z, 0, dir.x)) > 0 ? 1 : -1, // 1 : angle à droite
      k = sm(m.lt / 0.1),
      sw = Math.sin(Math.PI * cl(u * 0.95 + 0.05, 0, 1)),
      end = sm((u - 0.62) / 0.3);
    pel = V(0, 0.98, 0).addScaledVector(I, -0.12 * sw);
    const U = UP.clone().lerp(H.clone().sub(pel).normalize(), 0.92 * k).normalize(), // du bassin vers la main
      W = dir.clone().addScaledVector(U, -dir.dot(U)).normalize(); // devant, à angle droit du corps
    pelUp = U.clone().addScaledVector(W, mix(0.22, -0.18, end));
    chU = U.clone().addScaledVector(W, mix(0.05, 0.12, end));
    const side = V(-dir.z, 0, dir.x),
      leg = (x, long) => [
        pel
          .clone()
          .addScaledVector(U, -(long ? 0.8 : 0.62) + 0.14 * end)
          .addScaledVector(W, mix(long ? -0.42 : 0.02, long ? 0.3 : 0.46, end))
          .addScaledVector(I, -(long ? 0.22 : 0.08) * sw)
          .addScaledVector(side, x),
        W.clone().addScaledVector(U, mix(-1.1, 0.1, end)),
        U.clone().addScaledVector(W, mix(-0.5, 0.45, end)),
      ];
    // la jambe côté vide reste longue derrière, l'autre se replie
    ftL = leg(-0.1, sd > 0);
    ftR = leg(0.1, sd < 0);
    kL = kR = W.clone().addScaledVector(U, 0.35);
    if (!s.combat) {
      chF = dir.clone().addScaledVector(I, sd > 0 ? 1.1 * k * (1 - 0.6 * end) : 0.45 * k).normalize();
      hipF = dir.clone().addScaledVector(I, 0.3 * k * (1 - end)).normalize();
      look = dir.clone().addScaledVector(I, 0.8);
      // arme tenue de l'autre main, écartée du corps
      gp = pel.clone().addScaledVector(U, 0.3).addScaledVector(side, 0.34).addScaledVector(W, 0.16);
      gd = W.clone().multiplyScalar(0.85).addScaledVector(U, m.short ? 0.15 : 0.45).normalize();
      gu = U.clone();
    }
    lp = H.clone().addScaledVector(UP, 0.03);
    lpk = sm(m.lt / 0.07);
    rate = 26;
  } else if (mode === 'barre') {
    /* Balancier : pendu à la barre, cambré derrière, puis les jambes fouettent vers l'avant et tirent le corps. */
    const D = V(s.dd.x, 0, s.dd.z).normalize(),
      H = V(s.plant.x - p.x, s.plant.y - p.y, s.plant.z - p.z),
      r = V(-D.z, 0, D.x);
    // à la prise, les bras sont encore pliés : le poids les déplie d'un coup, les genoux traînent derrière
    const cat = 1 - sm(m.lt / 0.17);
    pel = V(0, 0.95 + 0.15 * cat, 0);
    const U = H.clone().sub(pel).normalize(),
      a = Math.atan2(-U.dot(D), U.y), // négatif : derrière la barre
      W = D.clone().multiplyScalar(U.y).addScaledVector(UP, -U.dot(D)), // devant du corps
      whip = sm((a + 0.35) / 0.9); // 0 cambré, 1 jambes lancées
    pelUp = U.clone().addScaledVector(W, mix(0.3, -0.32, whip));
    chU = U.clone().addScaledVector(W, mix(-0.12, 0.2, whip));
    hipF = D.clone();
    if (!s.combat) chF = D.clone().addScaledVector(r, 0.35);
    look = D.clone().addScaledVector(UP, 0.15);
    const leg = (x, j) => [
      pel
        .clone()
        .addScaledVector(U, -mix(0.74, 0.66, whip) + 0.05 * j)
        .addScaledVector(W, mix(-0.42 - 0.08 * j - 0.16 * cat, 0.52 - 0.1 * j, whip))
        .addScaledVector(U, 0.12 * cat)
        .addScaledVector(r, x),
      W.clone().addScaledVector(U, mix(-1.3, 0.25, whip)),
      U.clone().addScaledVector(W, mix(-0.6, 0.6, whip)),
    ];
    ftL = leg(-0.09, 0);
    ftR = leg(0.09, 1);
    kL = kR = W.clone().addScaledVector(U, 0.3);
    lp = H.clone().addScaledVector(r, -0.14).addScaledVector(UP, 0.03);
    lpk = sm(m.lt / 0.05);
    gp = pel.clone().addScaledVector(U, 0.34).addScaledVector(r, 0.36).addScaledVector(D, 0.12);
    if (!s.combat) gd = W.clone().multiplyScalar(0.8).addScaledVector(U, m.short ? 0.3 : 0.7).normalize();
    else gp = null;
    gu = U.clone();
    rate = 26;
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
    if (!s.tuck && !s.combat && !w) {
      // un rebord juste devant : le genou monte contre le mur et la main libre part chercher l'arête
      const F2 = fwd(m.yaw),
        h = [0.55, 0.85].map((d) => groundAt(p.x + F2.x * d, p.z + F2.z * d, s.p.y + 2.3) - s.p.y).find((x) => x > 0.45 && x < 2.25);
      m.rch = mix(m.rch || 0, h ? 1 : 0, 1 - Math.exp(-16 * dt));
      if (h) m.rchH = h;
      if (m.rch > 0.02) {
        const q = m.rch;
        front[0].lerp(foot(ld, 0.24, 0.5), q);
        front[1].lerp(dir.clone().addScaledVector(UP, 0.35), q);
        back[0].lerp(foot(-ld, -0.26, 0.06), q);
        chU.addScaledVector(F2, 0.16 * q);
        lp = V(0, cl(m.rchH + 0.05, 0.9, 2.05), 0).addScaledVector(r, -0.2).addScaledVector(F2, 0.42);
        lpk = q;
      }
    } else m.rch = 0;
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
    if (!s.tuck) {
      /* Le sol approche : les jambes se tendent vers lui, la première prête à encaisser, le buste se redresse.
         Longue chute : les jambes pédalent dans le vide et les bras s'ouvrent pour l'équilibre. */
      const gy = groundAt(s.p.x, s.p.z, s.p.y + 0.1),
        hgt = s.p.y - gy,
        vy = s.v.y,
        tti = vy < -0.5 ? hgt / -vy : 9, // temps avant le sol
        reach = vy < -0.5 && hgt > -0.1 ? sm(1 - tti / 0.22) : 0,
        long = sm((-vy - 7) / 4) * (1 - reach);
      m.airT = (m.airT || 0) + dt * (2.6 + 2 * long);
      if (long > 0.01) {
        const c = Math.sin(m.airT * 2 * Math.PI),
          d = Math.cos(m.airT * 2 * Math.PI);
        front[0].addScaledVector(dir, c * 0.16 * long).add(V(0, (0.12 + d * 0.1) * long, 0));
        back[0].addScaledVector(dir, -c * 0.16 * long).add(V(0, (0.12 - d * 0.1) * long, 0));
        chU.addScaledVector(dir, -0.18 * long);
        if (!s.combat) lp = V(0, 0.2 + Math.sin(m.airT * 3.1) * 0.05, 0).addScaledVector(r, -0.55).addScaledVector(dir, 0.05);
        lpk = long;
      }
      if (reach > 0.01) {
        front[0].lerp(foot(ld, 0.3 * k + 0.12, -0.06), reach);
        back[0].lerp(foot(-ld, -0.12 * k - 0.02, 0.02), reach);
        front[1].lerp(dir.clone().addScaledVector(UP, 0.25), reach);
        chU.lerp(UP.clone().addScaledVector(dir, 0.08), reach * 0.6);
        pel.y += 0.04 * reach;
      }
    }
    ftR = ld > 0 ? front : back;
    ftL = ld > 0 ? back : front;
    kL = kR = hipF.clone().addScaledVector(UP, 0.25);
    rate = 17;
  } else if (mode === 'dive') {
    // envol : le corps part en diagonale, poussé par une jambe, et ne se couche qu'après l'appel (Max Payne 3)
    if (m.lt === 0) m.dvl = ['ground', 'cover', 'slide', 'air'].includes(m.from) ? 1 : 0;
    const launch = (m.dvl || 0) * (1 - sm(m.lt / 0.2)),
      tip = Math.max(s.tip || 0, launch * 0.62),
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
    /* Jambes : l'appel les laisse grandes ouvertes, puis elles battent en ciseaux. Une longue, une repliée.
       Plongé de côté, la longue est toujours celle du dessus (Max Payne 3). */
    const lg = L.wS > 0.5 && side.y > 0.3 ? 1 : -1, // jambe longue : gauche (-1) ou droite (1)
      beat = Math.sin(Math.PI * cl((m.lt - 0.1) / 0.6, 0, 1)) * open,
      wide = mix(0.15, mix(0.27, 0.23, L.wS), open),
      long = [foot(lg * wide, 0.84 - 0.02 * open, 0.02 + 0.06 * beat + w), D.clone().negate().addScaledVector(f, 0.2)],
      bent = [foot(-lg * (wide - 0.02 + 0.06 * beat), 0.82 - 0.1 * open - 0.2 * beat, 0.03 + (0.1 + 0.07 * L.wS) * beat - w), D.clone().negate().addScaledVector(f, -0.15)],
      kl = f.clone().addScaledVector(side, lg * 0.2),
      kb = f.clone().addScaledVector(side, -lg * 0.6);
    [ftL, ftR, kL, kR] = lg < 0 ? [long, bent, kl, kb] : [bent, long, kb, kl];
    if (s.wd > 0) {
      // plongeon de fenêtre : tête rentrée, avant-bras devant le visage pour casser la vitre
      const g = sm(s.wd);
      look = look.clone().lerp(D.clone().addScaledVector(f, 0.3), g);
      chF = chF.clone().lerp(f, g);
      lp = pel
        .clone()
        .addScaledVector(D, 0.95)
        .addScaledVector(f, 0.16)
        .addScaledVector(side, 0.04);
      lpk = g;
    }
  } else if (mode === 'land') {
    const L = lying(0),
      { A, r, sg } = L,
      f = L.face(L.ro),
      k = cl((sp - 1) / 4.5, 0, 1), // encore en glissade : corps plus étiré
      drop = m.from === 'lroll' ? 0 : 1, // après une roulade au sol, pas de choc
      // réception en trois temps : l'épaule touche, le bassin suit, les jambes retombent en dernier et rebondissent un peu
      hipUp = drop * 0.2 * (1 - sm(m.lt / 0.17)),
      legUp = drop * (0.44 * (1 - sm((m.lt - 0.05) / 0.2)) + 0.075 * Math.sin(Math.PI * cl((m.lt - 0.25) / 0.2, 0, 1))),
      hit = drop * Math.exp(-m.lt * 7), // choc de l'arrivée : buste au sol, puis il se redresse sur les coudes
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
    pel = V(0, 0.13 * L.wF + 0.165 * L.wS + 0.135 * L.wB + hipUp, 0).addScaledVector(A, -0.15);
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
      [ftR[0], 0.72],
    ]) {
      q.addScaledVector(A, -0.15);
      q.y += gy(q) + legUp * g * (1 - 0.35 * L.wB);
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
    rate = 20 * (0.5 + 0.5 * sm(u / 0.14)); // les jambes se rejoignent avant que le corps parte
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
    ftR = [foot(mix(0.1, 0.02, tuck), mix(0.8, 0.6, tuck), 0.24 * tuck), A.clone().negate().addScaledVector(legF, 0.45)];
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
    /* Glissade dans toutes les directions, le buste reste vers la visée.
       Devant : pieds en avant. De côté : sur la hanche, la jambe du bon côté tendue. En arrière : un genou au sol. */
    const D = V(s.dd.x, 0, s.dd.z),
      r = V(-D.z, 0, D.x),
      A = fwd(s.aimYaw),
      ra = rgt(s.aimYaw),
      on = s.combat || omni ? 1 : 0,
      R = Math.abs(rv),
      wB = on * sm((R - 1.95) / 0.55),
      wS = on * sm((R - 0.6) / 0.6) * (1 - wB),
      wF = 1 - wB - wS,
      ld = rv > 0 ? -1 : 1, // jambe qui mène, du côté où l'on glisse
      M = (a, b, c) => a.multiplyScalar(wF).addScaledVector(b, wS).addScaledVector(c, wB),
      W = (b, x, y, z, rr) => V(0, y, 0).addScaledVector(rr, x).addScaledVector(b, z);
    rate = 17;
    pel = M(W(D, 0, 0.25, -0.1, r), W(D, 0, 0.27, -0.08, r), W(A, 0, 0.4, -0.06, ra));
    pelUp = M(W(D, 0, 1, -0.75, r), W(D, 0, 1, -0.6, r), W(A, 0, 1, 0.1, ra));
    chU = M(W(D, 0, 1, -0.42, r), W(D, 0, 1, -0.3, r).addScaledVector(A, 0.15), W(A, 0, 1, 0.32, ra));
    hipF = M(D.clone().lerp(r, -0.25), A.clone().addScaledVector(D, 0.8), A.clone());
    chF = on ? fwd(s.aimYaw - (m.short ? 0.1 : 0.35) * sh) : D.clone();
    const lead = [
        W(D, 0, 0.07, 0.74, r).addScaledVector(A, 0.06),
        D.clone()
          .addScaledVector(A, 0.35)
          .add(V(0, 0.6, 0)),
      ],
      fold = [
        W(D, 0, 0.07, 0.12, r).addScaledVector(A, -0.3),
        A.clone()
          .multiplyScalar(0.4)
          .addScaledVector(D, 0.5)
          .add(V(0, -0.35, 0)),
      ],
      [sL, sR] = ld < 0 ? [lead, fold] : [fold, lead];
    ftL = [
      M(W(D, -0.1, 0.07, 0.72, r), sL[0], W(A, -0.11, 0.1, -0.44, ra)),
      M(W(D, 0, 0.75, 1, r), sL[1], W(A, 0, -1, 0.35, ra)),
    ];
    ftR = [M(W(D, 0.16, 0.05, 0.2, r), sR[0], W(A, 0.14, 0.05, 0.42, ra)), M(W(D, 0.5, 0, 1, r), sR[1], W(A, 0.15, 0.05, 1, ra))];
    const kl = A.clone()
      .add(V(0, 0.5, 0))
      .addScaledVector(D, 0.4);
    kL = M(UP.clone(), kl.clone(), W(A, 0, -0.1, 1, ra));
    kR = M(W(D, 0.8, 1, 0, r), kl, W(A, 0, 0.6, 1, ra));
    {
      /* La glissade vit : on se jette dedans buste en arrière, le corps tremble sur le sol tant que ça va vite,
         puis il se redresse et la jambe avant se plie à mesure que l'élan meurt. */
      const fast = cl((sp - 2.5) / 5.5, 0, 1),
        inn = Math.exp(-m.lt / 0.16),
        w = wF * (1 - 0.55 * on),
        back = w * (0.34 * fast + 0.3 * inn - 0.12 * (1 - fast)),
        rm = (a, b) => (Math.sin(m.t * a) + 0.6 * Math.sin(m.t * a * 1.7 + b)) * 0.007 * fast;
      chU.addScaledVector(D, -back).addScaledVector(r, -0.22 * w * fast);
      pelUp.addScaledVector(D, -0.2 * w * fast).addScaledVector(r, -0.3 * w * fast);
      pel.add(V(0, rm(41, 0) - 0.03 * w * fast + 0.06 * w * (1 - fast), 0));
      ftL[0].addScaledVector(D, w * (0.13 * fast - 0.16 * (1 - fast))).add(V(0, rm(53, 1) + 0.06 * w * fast, 0));
      ftR[0].addScaledVector(D, w * 0.06 * (1 - fast)).addScaledVector(r, 0.05 * w * fast).add(V(0, Math.max(0, rm(47, 2)), 0));
      if (!on) look = D.clone().add(V(0, 0.12, 0));
    }
  } else if (mode === 'roll') {
    /* Roulade d'épaule (parkour, judo) et non galipette : une main cherche le sol, l'épaule se pose, le corps roule en
       diagonale jusqu'à la hanche opposée. Une jambe groupée passe dessous et se pose la première, l'autre reste longue,
       fouette au-dessus et retombe devant en première foulée. Les deux pieds et la main tiennent leur point au sol. */
    const D = fwd(m.fr), // devant du corps
      r = rgt(m.fr),
      to = V(s.dd.x, 0, s.dd.z).normalize(), // sens du déplacement : c'est autour de lui que le corps bascule
      tr = V(-to.z, 0, to.x),
      fw = D.dot(to),
      sw = r.dot(to),
      u = mix(m.rd ? 0.27 : 0, 1, cl(s.prog / 0.92, 0, 1));
    if (m.lt === 0 || !m.rl) {
      const o = m.out,
        bk = o?.fL && o?.fR ? (o.fL.x - o.fR.x) * to.x + (o.fL.z - o.fR.z) * to.z : 0;
      // jambe longue : celle qui traîne derrière ; de côté, celle qui est à l'opposé du sens
      m.rl = { L: Math.abs(sw) > 0.6 ? sw > 0 : bk <= 0, a: null, b: null, c: null, h: null };
      const q = o && (m.rl.L ? o.fR : o.fL);
      if (q && !m.rd && q.y < 0.3) m.rl.a = { x: p.x + q.x, z: p.z + q.z };
    }
    const RL = m.rl,
      sg = RL.L ? 1 : -1, // côté de la jambe groupée et de l'épaule qui roule
      w = u < 0.16 ? 0.55 * u : 0.088 + (u - 0.16) * (0.912 / 0.84), // on plonge, puis ça tourne vite
      a = -2 * Math.PI * mix(w, 1 - (1 - w) ** 1.5, 0.35),
      up0 = Math.max(0, Math.cos(a)),
      inv = Math.max(0, -Math.cos(a)),
      dg = Math.sin(Math.PI * cl(u, 0, 1)), // la diagonale : forte au milieu, nulle au départ et à l'arrivée
      axT = V(-to.z, 0, to.x).applyAxisAngle(UP, -sg * 0.42 * (fw > 0 ? 1 : fw < -0.5 ? -1 : 0.3)),
      q = new THREE.Quaternion().setFromAxisAngle(axT, a),
      rise = sm((u - 0.72) / 0.28),
      c = V(0, 0.4 + 0.08 * inv + 0.17 * up0 - 0.12 * Math.max(0, Math.sin(a) * fw) + 0.12 * rise, 0),
      ro = (x, y, z) => r.clone().multiplyScalar(x).addScaledVector(UP, y).addScaledVector(D, z).applyQuaternion(q).add(c),
      hold = (k, l, side, h = 0.09) => {
        // point tenu au sol : le corps passe au-dessus
        const L = (RL[k] ||= { x: p.x + to.x * l + tr.x * side, z: p.z + to.z * l + tr.z * side });
        return V(L.x - p.x, h, L.z - p.z);
      };
    rate = 24;
    pel = ro(0, -0.18, -0.1).addScaledVector(to, 0.1 * rise);
    pelUp = UP.clone().addScaledVector(D, 0.5 * (1 - rise) + 0.3 * rise * fw).applyQuaternion(q);
    chU = UP.clone()
      .addScaledVector(D, 1.1 - 0.35 * rise)
      .addScaledVector(r, -sg * 0.5 * dg * (1 - Math.abs(sw)) + 0.45 * sw * dg)
      .applyQuaternion(q);
    hipF = D.clone().addScaledVector(UP, -0.3).applyQuaternion(q);
    chF = D.clone().addScaledVector(r, sg * 0.45 * dg).addScaledVector(UP, -0.3).applyQuaternion(q);
    look = chF;
    // jambe groupée : elle pousse le sol, se replie, et se pose la première sous le bassin
    const toe = D.clone().lerp(to, sm((fw - 0.3) / 0.6)), // de côté ou en arrière, les pieds se posent dans l'axe du corps
      e1 = sm((u - 0.1) / 0.14),
      p1 = sm((u - 0.68) / 0.14),
      go = Math.min(sp, 10.5) * 0.39, // chemin parcouru pendant la roulade : chaque pied vise l'endroit où le corps sera quand il se pose
      // le pied contourne le corps au lieu de le traverser : on fait tourner la jambe autour de la hanche
      arc = (f, g, k, si) => {
        const hp = ro(si * 0.095, -0.2, -0.1),
          pol = (v) => {
            const d = v.clone().sub(hp),
              t = d.dot(to);
            return [Math.atan2(t, -d.y), Math.hypot(t, d.y), d.dot(tr)];
          },
          A = pol(f),
          Z = pol(g),
          th = mix(A[0], Z[0], k),
          R = Math.max(0.3 * (1 - k), mix(A[1], Z[1], k));
        return hp.addScaledVector(to, Math.sin(th) * R).addScaledVector(UP, -Math.cos(th) * R).addScaledVector(tr, mix(A[2], Z[2], k));
      },
      tuckF = [ro(RL.L ? 0.12 : -0.12, -0.36, 0.2), hipF.clone()];
    if (RL.a) tuckF[0].lerp(hold('a', 0, 0), 1 - e1);
    if (u > 0.68) {
      tuckF[0] = arc(tuckF[0], hold('b', go * 0.14 + 0.36 + 0.12 * Math.abs(sw), RL.L ? 0.1 : -0.1), p1, RL.L ? 1 : -1);
      tuckF[1].lerp(toe, p1);
    }
    // jambe longue : lancée derrière, elle fouette par-dessus, puis cherche le sol loin devant
    const p2 = sm((u - 0.82) / 0.17),
      ln = mix(0.5, 0.74, Math.sin(Math.PI * cl((u - 0.04) / 0.6, 0, 1))) * (1 - 0.12 * sm((u - 0.55) / 0.2)),
      lx = RL.L ? -0.13 : 0.13,
      longF = [ro(lx - 0.25 * sw * dg, -0.18 - ln, -0.12 + 0.34 * sm((u - 0.2) / 0.4)), hipF.clone().addScaledVector(UP.clone().applyQuaternion(q), -0.7 * dg)];
    if (u > 0.82) {
      longF[0] = arc(longF[0], hold('c', go * 0.17 + 0.4 - 0.25 * Math.abs(sw), RL.L ? -0.1 : 0.1), p2, RL.L ? -1 : 1);
      longF[1].lerp(toe, p2);
    }
    const bu = UP.clone().applyQuaternion(q);
    tuckF[2] = bu.clone().lerp(UP, p1);
    longF[2] = bu.clone().lerp(UP, p2);
    for (const k of [tuckF, longF]) k[0].y = Math.max(0.09, k[0].y);
    m.rtoe = toe.clone().setY(0).normalize();
    [ftL, ftR] = RL.L ? [longF, tuckF] : [tuckF, longF];
    const kf = D.clone().addScaledVector(UP, 0.15).applyQuaternion(q);
    kL = kf.clone().addScaledVector(r, -0.2);
    kR = kf.clone().addScaledVector(r, 0.2);
    m.rbk = fw < -0.5; // roulade arrière
    if (!s.combat) {
      // main libre : posée devant pour guider l'épaule, ramenée au genou, puis elle repousse le sol au relevé
      const back = fw < -0.5,
        h1 = back ? sm((u - 0.24) / 0.1) * (1 - sm((u - 0.5) / 0.12)) : sm(u / 0.1) * (1 - sm((u - 0.3) / 0.12)),
        op = sm((u - 0.5) / 0.35); // au relevé, le bras s'ouvre sur le côté pour l'équilibre
      lp = ro(-0.2 - 0.16 * op - 0.12 * Math.abs(sw), -0.02 + 0.06 * op + 0.16 * Math.abs(sw), 0.36 - 0.06 * op - 0.14 * Math.abs(sw));
      if (h1 > 0) lp.lerp(hold('h', back ? 0.35 : 0.62, fw > 0 ? -0.22 : 0.22, 0.05), h1);
      lp.y = Math.max(lp.y, 0.05 + 0.09 * Math.abs(sw));
      const lg0 = sm((-m.gun[0].userData.muzzle - 0.25) / 0.15); // 1 : arme longue
      const bl = lg0 * Math.max(0, fw) * sm((u - 0.04) / 0.1) * (1 - sm((u - 0.34) / 0.12)); // face au sol, elle se loge sous le ventre
      // l'arme reste contre la poitrine et ressort la première, déjà pointée
      gp = ro(0.14 + 0.08 * Math.abs(sw) * lg0, 0.06 - 0.24 * bl, 0.3 + 0.05 * lg0 - 0.13 * bl).lerp(pel.clone().addScaledVector(toe, 0.42).addScaledVector(r, 0.16).add(V(0, 0.3, 0)), rise);
      gp.y = Math.max(gp.y, 0.12);
      // l'arme longue se couche en travers de la poitrine, le long de l'axe de rotation : elle tourne avec le corps sans balayer
      const gx = D.clone()
          .multiplyScalar(Math.abs(sw) - 0.18 * Math.abs(fw)) // la crosse s'écarte du bras au lieu de le traverser
          .addScaledVector(r, -1.1 * Math.abs(fw))
          .addScaledVector(UP, 0.12)
          .applyQuaternion(q)
          .normalize();
      gd = hipF.clone().normalize().lerp(gx, lg0).lerp(toe.clone().addScaledVector(UP, 0.05), sm((u - 0.74) / 0.24)).normalize();
      gu = UP.clone().applyQuaternion(q).lerp(UP, rise);
      {
        // ni le canon ni la crosse ne passent sous le sol
        const L = -m.gun[0].userData.muzzle || 0.3;
        gp.y = Math.max(gp.y, 0.17 + 0.11 * lg0);
        const y = Math.min(Math.max(gd.y, cl((0.09 - gp.y) / L, -1, 0.9)), cl((gp.y - 0.1) / 0.3, -0.9, 1));
        if (y !== gd.y) {
          const k = Math.sqrt(1 - y * y) / Math.max(1e-3, Math.hypot(gd.x, gd.z));
          gd.set(gd.x * k, y, gd.z * k);
        }
      }
    } else look = aim;
  } else if (mode === 'vault') {
    /* Passement rapide : appel sur un pied, une main posée, le corps presque à l'horizontale au-dessus de l'obstacle.
       La jambe haute reste tendue derrière ; la jambe basse passe dessous, ramène vers l'avant et se pose la première.
       0 à 0,2 appel · 0,2 à 0,6 passage · 0,6 à 1 la foulée repart. */
    let lie = sm(cl(s.prog, 0, 1) / 0.3) * (1 - sm((cl(s.prog, 0, 1) - 0.52) / 0.36));
    const D = V(s.dd.x, 0, s.dd.z).normalize(),
      r = V(-D.z, 0, D.x),
      u = cl(s.prog, 0, 1),
      P3 = (x, y, z) => V(0, y, 0).addScaledVector(r, x).addScaledVector(D, z),
      // passe par chaque repère sans s'y arrêter
      path = (K, P = P3) => {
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
        return P(g(1), g(2), g(3));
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
    if (m.lt === 0) m.vb = !m.vb;
    if (!s.fast && m.vb && !m.om) {
      /* Variante groupée : la main tape l'obstacle, les deux genoux montent sous le buste et passent droit au-dessus,
         puis une jambe s'ouvre devant pour reprendre la course. */
      const k = sm(u / 0.24) * (1 - sm((u - 0.56) / 0.36));
      rate = 28;
      lie = k;
      pel = P3(0.03 * k, mix(0.9, 0.62, k), -0.08 * k);
      pelUp = UP.clone().addScaledVector(D, 0.12 + 0.42 * k).addScaledVector(r, -0.1 * k);
      chU = UP.clone().addScaledVector(D, 0.24 + 0.72 * k).addScaledVector(r, -0.12 * k);
      hipF = D.clone().addScaledVector(r, 0.08 * k);
      const toe = (z, y) => D.clone().multiplyScalar(z).add(V(0, y, 0));
      ftL = [path([[0, -0.1, 0.04, -0.42], [0.2, -0.1, 0.34, -0.5], [0.42, -0.1, 0.5, -0.02], [0.64, -0.1, 0.36, 0.5], [0.84, -0.1, 0.08, 0.52], [1, -0.09, 0.03, 0.36]]), toe(0.8, -0.35 * k)]; // prettier-ignore
      ftR = [path([[0, 0.11, 0.1, -0.3], [0.2, 0.12, 0.42, -0.36], [0.42, 0.12, 0.54, 0.02], [0.64, 0.12, 0.46, 0.2], [0.84, 0.11, 0.3, -0.12], [1, 0.1, 0.3, -0.44]]), toe(0.7, -0.4 * k)]; // prettier-ignore
      kL = toe(0.55, 1);
      kR = toe(0.5, 1);
    }
    if (s.fast) {
      /* Speed vault (Maj) : plus bas, plus rapide, une façon par arme.
         pistolet : saut de haie sans les mains ; assaut : une main posée, jambes sur le côté ;
         pompe : glissé sur la hanche, pieds devant ; verrou : une main posée, genoux serrés, fusil dressé. */
      const st = WID.indexOf(m.wid),
        toe = (z, y, x = 0) =>
          D.clone()
            .multiplyScalar(z)
            .add(V(0, y, 0))
            .addScaledVector(r, x),
        k = sm(u / 0.24) * (1 - sm((u - 0.58) / 0.34));
      rate = 30;
      lie = k;
      if (st === 0) {
        pel = P3(0, mix(0.9, 0.58, k) - 0.07 * Math.sin(Math.PI * cl(u / 0.14, 0, 1)), 0.02 * k);
        pelUp = UP.clone().addScaledVector(D, 0.12 + 0.3 * k);
        chU = UP.clone().addScaledVector(D, 0.24 + 0.85 * k);
        hipF = D.clone().addScaledVector(r, 0.35 * k);
        ftL = [path([[0, -0.1, 0.04, -0.4], [0.2, -0.1, 0.56, 0.42], [0.42, -0.09, 0.54, 0.88], [0.7, -0.09, 0.16, 0.7], [1, -0.09, 0.03, 0.36]]), toe(1, 0.7 * k)]; // prettier-ignore
        ftR = [path([[0, 0.1, 0.04, -0.5], [0.22, 0.16, 0.34, -0.72], [0.45, 0.4, 0.5, -0.5], [0.72, 0.32, 0.5, 0.02], [1, 0.1, 0.3, -0.4]]), toe(0.5, -0.5 * k, 0.8 * k)]; // prettier-ignore
        kL = toe(0.5, 1);
        kR = toe(0.35, 0.25, 1);
      } else if (st === 2) {
        pel = P3(0.04 * k, mix(0.9, 0.34, k), -0.12 * k);
        pelUp = UP.clone()
          .addScaledVector(D, 0.12 - 0.75 * k)
          .addScaledVector(r, -0.2 * k);
        chU = UP.clone().addScaledVector(D, 0.2 - 0.55 * k);
        hipF = D.clone().addScaledVector(r, -0.3 * k);
        ftL = [path([[0, -0.1, 0.04, -0.4], [0.22, -0.1, 0.4, 0.4], [0.48, -0.09, 0.3, 0.78], [0.74, -0.09, 0.1, 0.66], [1, -0.09, 0.03, 0.36]]), toe(1, 0.75 * k)]; // prettier-ignore
        ftR = [path([[0, 0.1, 0.04, -0.5], [0.22, 0.18, 0.42, 0.1], [0.48, 0.16, 0.3, 0.42], [0.74, 0.14, 0.26, 0.2], [1, 0.1, 0.3, -0.4]]), toe(1, 0.3 * k)]; // prettier-ignore
        kL = kR = toe(0.35, 1);
      } else {
        const t = st === 3 ? 1 : 0; // fusil long : genoux plus serrés
        pel = P3(0.16 * k, mix(0.9, 0.5, k), -0.06 * k);
        pelUp = UP.clone()
          .multiplyScalar(1 - 0.5 * k)
          .addScaledVector(D, 0.12 + 0.3 * k)
          .addScaledVector(r, -(0.95 - 0.35 * t) * k);
        chU = UP.clone()
          .multiplyScalar(1 - 0.25 * k)
          .addScaledVector(D, 0.24 + (0.4 - 0.15 * t) * k)
          .addScaledVector(r, -0.62 * k);
        hipF = D.clone()
          .addScaledVector(UP, -0.2 * k)
          .addScaledVector(r, -0.15 * k);
        const x = 0.86 - 0.3 * t;
        ftR = [path([[0, 0.12, 0.2, -0.4], [0.22, x * 0.72, 0.54, -0.56], [0.46, x, 0.58, -0.36], [0.72, 0.56, 0.44, -0.16], [1, 0.1, 0.3, -0.4]]), toe(0.6, -0.3 * k, 0.7 * k)]; // prettier-ignore
        ftL = [path([[0, -0.1, 0.04, -0.5], [0.22, x * 0.36, 0.34, -0.36], [0.46, x * 0.52, 0.4, 0.34], [0.72, 0.1, 0.18, 0.66], [1, -0.09, 0.03, 0.36]]), toe(0.8, -0.1 * k, 0.5 * k)]; // prettier-ignore
        kR = toe(1, 0.6 + 0.5 * t, 0.25);
        kL = toe(1, 0.5 + 0.5 * t, 0.1);
      }
      m.vst = st;
    }
    look = D.clone();
    if (s.combat) {
      const h = V(aim.x, 0, aim.z).normalize();
      chF = D.clone()
        .lerp(h, h.dot(D) > -0.4 ? 0.62 : 0.3)
        .normalize();
      look = aim.clone();
    }
    if (m.om) {
      /* Franchissement omni : le buste et l'arme restent vers la cible, seules les jambes passent l'obstacle.
         De côté : la jambe du bon côté passe la première, haute, l'autre suit. En arrière : le bassin d'abord, puis les genoux montent. */
      const A = fwd(s.aimYaw),
        ra = rgt(s.aimYaw),
        B = sm((Math.abs(rv) - 1.95) / 0.5),
        k = sm(u / 0.24) * (1 - sm((u - 0.58) / 0.34)),
        Pa = (x, y, z) => V(0, y, 0).addScaledVector(A, x).addScaledVector(D, z), // x vers la cible, z dans le sens du passage
        Pb = (x, y, z) => V(0, y, 0).addScaledVector(ra, x).addScaledVector(D, z),
        L = (a, b) => a.lerp(b, B),
        lead = path([[0, 0.04, 0.04, 0.05], [0.22, 0.06, 0.5, 0.48], [0.46, 0.06, 0.44, 0.74], [0.74, 0.03, 0.14, 0.6], [1, 0, 0.03, 0.3]], Pa), // prettier-ignore
        trail = path([[0, 0.02, 0.04, -0.42], [0.22, 0.12, 0.3, -0.56], [0.46, 0.2, 0.5, -0.26], [0.74, 0.14, 0.42, 0], [1, 0.03, 0.24, -0.2]], Pa), // prettier-ignore
        bL = path([[0, -0.1, 0.04, -0.32], [0.24, -0.11, 0.44, -0.56], [0.5, -0.11, 0.5, -0.46], [0.76, -0.1, 0.28, 0.08], [1, -0.1, 0.03, 0.36]], Pb), // prettier-ignore
        bR = path([[0, 0.1, 0.04, -0.1], [0.24, 0.13, 0.5, -0.5], [0.5, 0.13, 0.58, -0.62], [0.76, 0.12, 0.42, -0.36], [1, 0.1, 0.2, -0.12]], Pb), // prettier-ignore
        toA = (y) => A.clone().add(V(0, y, 0)),
        left = rv > 0; // sens du passage, vu par le personnage
      rate = 26;
      pel = L(Pa(0, mix(0.9, 0.56, k), -0.02 * k), Pa(0, mix(0.9, 0.42, k), 0.06 * k));
      pelUp = L(UP.clone().addScaledVector(D, 0.1 - 0.5 * k), UP.clone().addScaledVector(A, -0.28 * k));
      chU = L(UP.clone().addScaledVector(D, 0.14 - 0.46 * k).addScaledVector(A, 0.22 * k), UP.clone().addScaledVector(A, 0.1 + 0.46 * k)); // prettier-ignore
      hipF = L(A.clone().addScaledVector(D, 0.45), A.clone());
      chF = fwd(s.aimYaw - (m.short ? 0.14 : 0.42) * sh);
      ftL = [L(left ? lead.clone() : trail.clone(), bL), L(left ? toA(0.2 * k).addScaledVector(D, 0.7) : toA(-0.5 * k), toA(0.55 * k))]; // prettier-ignore
      ftR = [L(left ? trail : lead, bR), L(left ? toA(-0.5 * k) : toA(0.2 * k).addScaledVector(D, 0.7), toA(0.55 * k))];
      kL = L(toA(0.7).addScaledVector(D, left ? 0.5 : 0), toA(0.9));
      kR = L(toA(0.7).addScaledVector(D, left ? 0 : 0.5), toA(0.9));
      look = aim.clone();
    } else if (s.plant && !(s.fast && (m.short || m.vst === 2))) {
      lp = V(s.plant.x - p.x, s.plant.y - p.y + 0.045, s.plant.z - p.z).addScaledVector(r, -0.3);
      lpk = sm((u - 0.06) / 0.2) * (1 - sm((u - 0.56) / 0.18)); // la main arrive et repart en douceur
    }
    if (m.lt === 0 || !s.plant) m.win = !!s.plant && lintel(s.plant.x, s.plant.y, s.plant.z);
    if (m.win && !m.om) {
      /* Franchissement de vitre : genou armé dès l'appel, la jambe droite se détend à l'horizontale et la semelle casse le verre.
         Le corps suit derrière, assis dans l'ouverture, buste en arrière et tête rentrée ; la jambe gauche passe repliée
         puis cherche le sol la première. */
      const k = sm(u / 0.2) * (1 - sm((u - 0.6) / 0.34)), // assis dans l'ouverture
        ext = sm((u - 0.1) / 0.12) * (1 - sm((u - 0.58) / 0.24)), // jambe tendue
        toe = (z, y) => D.clone().multiplyScalar(z).add(V(0, y, 0));
      rate = 34;
      pel = P3(0.02 * k, mix(0.9, 0.36, k), -0.2 * k);
      pelUp = UP.clone().addScaledVector(D, 0.1 - 0.75 * k).addScaledVector(r, -0.18 * k);
      chU = UP.clone().addScaledVector(D, 0.2 - 0.72 * k).addScaledVector(r, -0.12 * k);
      hipF = D.clone().addScaledVector(UP, 0.55 * k).addScaledVector(r, -0.35 * ext);
      chF = D.clone().addScaledVector(UP, 0.25 * k).addScaledVector(r, 0.15 * ext);
      look = s.combat ? aim.clone() : D.clone().addScaledVector(UP, -0.05);
      ftR = [path([[0, 0.12, 0.3, -0.24], [0.11, 0.12, 0.66, 0.02], [0.24, 0.08, 0.54, 0.66], [0.56, 0.08, 0.42, 0.68], [0.8, 0.1, 0.16, 0.5], [1, 0.1, 0.08, 0.1]]), toe(mix(1, 0.12, ext), mix(-0.1, 1, ext))]; // prettier-ignore
      ftL = [path([[0, -0.1, 0.03, -0.45], [0.14, -0.11, 0.16, -0.46], [0.34, -0.13, 0.2, 0.12], [0.6, -0.13, 0.1, 0.4], [0.82, -0.11, 0.05, 0.5], [1, -0.1, 0.02, 0.36]]), toe(1, 0.1 + 0.25 * k)]; // prettier-ignore
      kR = UP.clone().addScaledVector(D, 0.6).addScaledVector(r, 0.15);
      kL = UP.clone().addScaledVector(D, 0.7).addScaledVector(r, -0.35);
      // les semelles passent au-dessus de l'allège, jamais dedans
      const w = s.plant.w || 0.5,
        a0 = (s.plant.x - p.x) * D.x + (s.plant.z - p.z) * D.z - Math.min(0.3, w * 0.45),
        top = s.plant.y - p.y + 0.13;
      for (const ft of [ftL, ftR]) {
        const z = ft[0].x * D.x + ft[0].z * D.z,
          e = sm((z - a0 + 0.34) / 0.2) * (1 - sm((z - a0 - w - 0.12) / 0.2));
        if (ft[0].y < top) ft[0].y = mix(ft[0].y, top, e);
      }
      lp = null;
      lie = k;
    }
  } else if (mode === 'flip') {
    /* Salto : appel corps tendu, genoux ramenés à la poitrine, puis les jambes s'ouvrent pour chercher le sol.
       Le buste reste face à la cible : reculer donne un salto arrière, aller de côté un salto latéral. */
    const D = fwd(m.yaw),
      r = rgt(m.yaw),
      to = V(s.dd.x, 0, s.dd.z).normalize(),
      u = cl(s.prog, 0, 1),
      q = new THREE.Quaternion().setFromAxisAngle(V(-to.z, 0, to.x), -2 * Math.PI * mix(u, sm(u), 0.4)),
      tk = sm(u / 0.26) * (1 - sm((u - 0.66) / 0.3)) * ((m.lt === 0 ? (m.fv = !m.fv) : m.fv) ? 1 : 0.18), // groupé, puis tendu la fois d'après
      ar = m.fv ? 0 : Math.sin(Math.PI * cl((u - 0.08) / 0.8, 0, 1)), // tendu : le corps se cambre en arc
      c = V(0, 0.98, 0),
      on = (x, y, z) => r.clone().multiplyScalar(x).addScaledVector(UP, y).addScaledVector(D, z).applyQuaternion(q),
      foot = (x, z) => [
        on(x * (1 - 0.45 * ar), mix(-0.9, -0.36, tk), mix(z * (1 - 0.7 * ar) - 0.2 * ar, 0.22 + z * 0.3, tk)).add(c),
        on(0, mix(-0.5, -0.75, tk), 1),
        on(0, 1, mix(0.5, 0.75, tk)),
      ];
    rate = 32;
    pel = on(0, -0.06, -0.04 * tk).add(c);
    pelUp = on(0, 1, mix(0.04, -0.12, tk));
    chU = on(0, 1, mix(0.1 - 0.34 * ar, 0.72, tk));
    hipF = on(0, 0, 1);
    chF = hipF.clone();
    ftL = foot(-0.11, -0.12);
    ftR = foot(0.12, 0.1);
    kL = on(-0.15, 0.5, 1);
    kR = on(0.15, 0.5, 1);
    look = on(0, -0.1, 1).lerp(aim, sm((u - 0.7) / 0.3));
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
  } else if (mode === 'over') {
    /* Par-dessus un mur fin : les deux mains prennent l'arête, le corps se hisse et se couche sur la main gauche pendant que
       les jambes passent à droite, au ras du mur. La gauche plonge la première de l'autre côté, la droite suit, buste redressé.
       Le bassin est réglé sur l'arête réelle : il passe à une main au-dessus, jamais plus haut. */
    const D = V(s.dd.x, 0, s.dd.z).normalize(),
      r = V(-D.z, 0, D.x),
      u = cl(s.prog, 0, 1),
      edge = V(s.plant.x - p.x, s.plant.y - p.y, s.plant.z - p.z),
      eD = edge.dot(D) - 0.05, // face avant
      at = (x, y, z) => V(0, y, 0).addScaledVector(r, x).addScaledVector(D, z),
      crv = (K) => {
        // passe par chaque repère sans s'y arrêter
        let k = 0;
        while (k < K.length - 2 && u > K[k + 1][0]) k++;
        const a = K[Math.max(0, k - 1)],
          b = K[k],
          c = K[k + 1],
          d = K[Math.min(K.length - 1, k + 2)],
          h = c[0] - b[0],
          t = cl((u - b[0]) / h, 0, 1);
        return b.slice(1).map((_, j) => {
          const n = j + 1,
            m1 = ((c[n] - a[n]) / (c[0] - a[0] || 1)) * h,
            m2 = ((d[n] - b[n]) / (d[0] - b[0] || 1)) * h;
          return (2 * t ** 3 - 3 * t * t + 1) * b[n] + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * c[n] + (t ** 3 - t * t) * m2;
        });
      };
    if (m.lt === 0) {
      // épaisseur du mur, lue sur le décor
      let w = 0.1;
      while (w < 1.3 && groundAt(s.plant.x + D.x * w, s.plant.z + D.z * w, s.plant.y + 0.1) > s.plant.y - 0.1) w += 0.1;
      m.ovw = w + 0.05;
    }
    const w = m.ovw || 0.5,
      lie = sm((u - 0.14) / 0.3) * (1 - sm((u - 0.62) / 0.26)),
      fold = sm((u - 0.06) / 0.2) * (1 - sm((u - 0.4) / 0.3)), // le buste plonge par-dessus l'arête avant les jambes
      [py] = crv([[0, -0.62], [0.12, -0.5], [0.3, -0.14], [0.46, 0.2], [0.58, 0.28], [0.74, 0.24], [0.88, 0.26], [1, 0.34]]); // prettier-ignore
    rate = 30;
    m.qk = 0;
    // au départ le corps pend sous l'arête, à la fin il est déjà presque déplié
    pel = at(-0.05 * lie, Math.max(mix(0.6, 0.1, sm(u / 0.18)), edge.y + py), mix(-0.15, 0.04, sm((u - 0.2) / 0.3)));
    pelUp = UP.clone().multiplyScalar(1 - 0.55 * lie).addScaledVector(D, 0.1 + 0.18 * lie).addScaledVector(r, -0.95 * lie); // prettier-ignore
    chU = UP.clone().multiplyScalar(1 - 0.22 * lie).addScaledVector(D, 0.12 + 0.36 * lie + 0.62 * fold).addScaledVector(r, -0.66 * lie); // prettier-ignore
    hipF = D.clone().addScaledVector(r, -0.25 * lie).addScaledVector(UP, -0.1 * lie);
    chF = D.clone().addScaledVector(r, 0.14 * lie);
    look = s.combat ? aim.clone() : D.clone().add(V(0, 0.4 * (1 - sm(u / 0.35)) - 0.35 * sm((u - 0.4) / 0.3), 0));
    // un pied sous l'arête reste devant la face ; entre les deux faces, il passe au-dessus
    const clear = ([x, y, z]) => {
      const q = at(x, y, z).add(pel),
        d = q.dot(D),
        up = cl((q.y - edge.y) / 0.16, 0, 1);
      if (u < 0.45) return d > eD - 0.13 ? q.addScaledVector(D, (eD - 0.13 - d) * (1 - up)) : q;
      const inn = cl((d - eD + 0.12) / 0.1, 0, 1) * cl((eD + w + 0.14 - d) / 0.14, 0, 1);
      if (q.y < edge.y + 0.1) q.y = mix(q.y, edge.y + 0.1, inn);
      return q;
    };
    ftL = [
      clear(crv([[0, -0.1, -0.86, 0.1], [0.14, 0.02, -0.7, 0.06], [0.28, 0.5, -0.5, 0.02], [0.42, 0.72, -0.12, 0.26], [0.54, 0.54, 0.08, 0.58], [0.68, 0.1, -0.1, 0.78], [0.82, -0.08, -0.55, 0.6], [1, -0.1, -0.78, 0.34]])), // prettier-ignore
      D.clone().multiplyScalar(1 - 0.5 * lie).addScaledVector(UP, 0.15 - 0.1 * lie).addScaledVector(r, 0.6 * lie), // prettier-ignore
    ];
    ftR = [
      clear(crv([[0, 0.1, -0.88, -0.08], [0.14, 0.14, -0.8, -0.2], [0.28, 0.42, -0.6, -0.16], [0.42, 0.7, -0.16, -0.12], [0.56, 0.8, 0.12, -0.08], [0.7, 0.6, 0.08, 0.26], [0.82, 0.24, -0.06, 0.6], [1, 0.1, -0.5, 0.5]])), // prettier-ignore
      D.clone().multiplyScalar(1 - 0.75 * lie).addScaledVector(UP, 0.05 - 0.2 * lie).addScaledVector(r, 0.75 * lie), // prettier-ignore
    ];
    const op = sm((u - 0.06) / 0.18);
    kL = D.clone().multiplyScalar(mix(0.9, 0.55, op * (1 - sm((u - 0.5) / 0.2)))).addScaledVector(r, 0.7 * lie).addScaledVector(UP, 0.45); // prettier-ignore
    kR = D.clone().multiplyScalar(mix(0.7, 0.35, lie)).addScaledVector(r, 0.25 + 0.6 * lie).addScaledVector(UP, 0.4 + 0.35 * lie); // prettier-ignore
    // main gauche : elle tire sur l'arête, se retourne à plat au milieu du mur et pousse jusqu'à ce que la hanche soit passée
    lp = edge
      .clone()
      .addScaledVector(r, -0.22)
      .addScaledVector(D, mix(0, Math.min(w * 0.6, 0.42), sm((u - 0.3) / 0.16)))
      .add(V(0, 0.035 + 0.06 * Math.sin(Math.PI * cl((u - 0.3) / 0.16, 0, 1)), 0));
    lpk = sm(u / 0.05) * (1 - sm((u - 0.68) / 0.18));
    // main droite et arme : l'avant-bras croche l'arête, passe le premier, puis s'écarte pour l'équilibre
    const [gx, gy, gz] = crv([[0, 0.2, 0.08, 0.06], [0.2, 0.2, 0.16, 0.12], [0.4, 0.26, 0.42, 0.4], [0.6, 0.3, 0.66, 0.46], [0.8, 0.4, 0.62, 0.42], [1, 0.34, 0.9, 0.36]]); // prettier-ignore
    gp = at(gx, edge.y + gy, mix(eD, 0, sm((u - 0.3) / 0.3)) + gz);
    gd = D.clone().addScaledVector(UP, 0.45 * (1 - sm(u / 0.4)) + 0.05).addScaledVector(r, 0.18 * lie).normalize(); // prettier-ignore
    gu = UP.clone();
  } else if (mode === 'mantle' && s.fast) {
    /* Montée rapide, en quatre appuis : la main gauche accroche, le buste se plie par-dessus l'arête, le pied droit passe
       par le côté et se pose sur le toit, puis il pousse et la jambe gauche passe devant : on ressort en courant. */
    const D = V(s.dd.x, 0, s.dd.z).normalize(),
      r = V(-D.z, 0, D.x),
      u = cl(s.prog, 0, 1),
      edge = V(s.plant.x - p.x, s.plant.y - p.y, s.plant.z - p.z),
      eD = edge.dot(D),
      load = sm(u / 0.1) * (1 - sm((u - 0.12) / 0.18)), // tout le poids dans le bras
      pull = sm((u - 0.06) / 0.4), // le bassin monte au-dessus du bord
      rise = sm((u - 0.54) / 0.46), // il se déplie sur la jambe droite
      fold = sm((u - 0.12) / 0.28) * (1 - 0.72 * rise), // buste plié sur l'arête, puis penché vers la course
      sw = Math.sin(Math.PI * cl((u - 0.24) / 0.5, 0, 1)), // la jambe droite passe par le côté
      at = (x, y, z) => V(0, y, 0).addScaledVector(r, x).addScaledVector(D, z),
      way = (P, T) => P.slice(1).reduce((q, b, i) => q.lerp(b, sm((u - T[i][0]) / T[i][1])), P[0].clone());
    m.qk = 1;
    rate = 30;
    pel = at(
      -0.1 * sw,
      mix(mix(edge.y - (s.rel ?? 1) + 0.88 - 0.12 * load, edge.y + 0.36, pull), 0.88, rise),
      mix(mix(-0.06 - 0.05 * load, eD - 0.08, pull), 0.02, sm((u - 0.44) / 0.5)),
    );
    pelUp = UP.clone().addScaledVector(D, 0.06 + 0.75 * fold).addScaledVector(r, -0.4 * sw);
    chU = UP.clone()
      .multiplyScalar(1 - 0.72 * fold)
      .addScaledVector(D, 0.16 - 0.2 * load + 0.95 * fold)
      .addScaledVector(r, 0.16 * load - 0.24 * sw);
    hipF = D.clone().addScaledVector(r, -0.5 * sw + 0.12 * rise);
    chF = D.clone().addScaledVector(UP, -0.45 * fold).addScaledVector(r, 0.12 * sw - 0.1 * rise);
    look = s.combat ? aim.clone() : D.clone().add(V(0, 0.5 * (1 - pull) + 0.02, 0));
    const wx = eD - 0.2,
      flat = D.clone();
    ftR = [
      way([at(0.12, 0.3, wx), at(0.34, edge.y - 0.5, wx - 0.2), at(0.52, edge.y + 0.2, eD - 0.16), at(0.2, edge.y, eD + 0.26), at(0.12, 0.05, -0.34)], [[0.06, 0.18], [0.24, 0.18], [0.42, 0.16], [0.68, 0.32]]), // prettier-ignore
      way([D.clone().add(V(0, 0.55, 0)), D.clone().addScaledVector(r, 0.6).add(V(0, -0.5, 0)), r.clone().addScaledVector(D, 0.7), flat, flat.clone().add(V(0, -0.8, 0))], [[0.06, 0.18], [0.24, 0.18], [0.42, 0.14], [0.76, 0.24]]), // prettier-ignore
    ];
    ftL = [
      way([at(-0.12, 0.02, wx - 0.02), at(-0.12, edge.y - 0.62, wx - 0.14), at(-0.13, edge.y - 0.2, eD - 0.42), at(-0.12, 0.34, 0.1), at(-0.1, 0.03, 0.4)], [[0.06, 0.32], [0.42, 0.2], [0.58, 0.24], [0.78, 0.22]]), // prettier-ignore
      way([D.clone().add(V(0, 0.3, 0)), D.clone().multiplyScalar(0.3).add(V(0, -1, 0)), D.clone().multiplyScalar(0.1).add(V(0, -1, 0)), D.clone().add(V(0, -0.35, 0)), D.clone().add(V(0, 0.2, 0))], [[0.06, 0.3], [0.42, 0.18], [0.58, 0.22], [0.78, 0.2]]), // prettier-ignore
    ];
    // le genou droit s'ouvre sur le côté dès que le bassin monte : jamais dans la paroi
    const op = sm((u - 0.06) / 0.18) * (1 - sm((u - 0.5) / 0.2));
    kR = D.clone().multiplyScalar(mix(0.9, 0.05, op)).addScaledVector(r, mix(0.2, 1.2, op)).addScaledVector(UP, 0.25);
    kL = D.clone().multiplyScalar(mix(1, 0.25, pull * (1 - rise))).addScaledVector(r, -0.35 - 0.5 * pull * (1 - rise)).addScaledVector(UP, 0.1); // prettier-ignore
    // la main pousse sur l'arête jusqu'à ce que la hanche l'ait dépassée
    lp = edge
      .clone()
      .addScaledVector(r, -0.24)
      .addScaledVector(D, 0.05)
      .add(V(0, 0.035, 0));
    lpk = 1 - sm((u - 0.56) / 0.24);
    // l'avant-bras droit et l'arme passent les premiers, au ras du rebord, puis remontent avec le buste
    gp = at(0.22, mix(edge.y + mix(0.3, 0.2, sm(u / 0.3)), 1.12, rise), mix(eD + mix(0, 0.42, sm(u / 0.42)), 0.4, sm((u - 0.42) / 0.5))); // prettier-ignore
    gd = D.clone()
      .lerp(aim, s.combat ? 0.6 : 0.1)
      .addScaledVector(UP, 0.4 * (1 - pull) - 0.15 * rise)
      .normalize();
    gu = UP.clone();
  } else if (mode === 'mantle') {
    m.qk = 0;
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
    rate = 24;
    /* Le corps ne monte plus tout droit : il se tasse sous l'arête, bascule par-dessus, une jambe passe haute sur le côté,
       puis il se déplie vers l'avant dans la foulée. */
    const load = sm(u / 0.14) * (1 - sm((u - 0.14) / 0.2)), // accroche : tout le poids dans les bras
      over = sm((u - 0.12) / 0.34) * (1 - sm((u - 0.66) / 0.34)), // buste basculé au-dessus du rebord
      sg = s.side || 1; // jambe qui passe la première
    pel = V(0, 0.92 - load * mix(0.08, 0.06, high) - over * mix(0.24, 0.32, high), 0)
      .addScaledVector(D, 0.05 * load * high + over * 0.14)
      .addScaledVector(r, -sg * 0.09 * over);
    chU = UP.clone()
      .addScaledVector(D, 0.14 + 0.1 * load + over * mix(0.85, 1.15, high) + 0.2 * rise * (1 - rise) * 4 * 0.5)
      .addScaledVector(r, -sg * 0.3 * over);
    pelUp = UP.clone()
      .addScaledVector(D, over * 0.75)
      .addScaledVector(r, -sg * 0.38 * over);
    hipF = D.clone().addScaledVector(r, -sg * 0.35 * over);
    chF = D.clone().addScaledVector(r, sg * 0.18 * over);
    look = D.clone().add(V(0, mix(0.5 * high, -0.05, push), 0));
    const k1 = sm((u - mix(0.04, 0.16, high)) / 0.42),
      k2 = sm((u - mix(0.36, 0.44, high)) / 0.42),
      a1 = wallF.clone().addScaledVector(r, sg * 0.13).add(V(0, mix(0.04, 0.3, high) - 0.14 * load * high, 0)), // prettier-ignore
      a2 = wallF.clone().addScaledVector(r, -sg * 0.11).addScaledVector(D, -0.08).add(V(0, mix(0, 0.04, high) - 0.06 * load * high, 0)), // prettier-ignore
      b1 = on(sg * 0.13, 0.2),
      b2 = on(-sg * 0.1, 0.46),
      swg = Math.sin(Math.PI * k1),
      tr = Math.sin(Math.PI * k2),
      // jambe haute : elle s'ouvre sur le côté et passe au-dessus de l'arête
      hiF = [
        a1.lerp(b1, k1).addScaledVector(r, sg * 0.34 * swg).addScaledVector(D, -0.12 * swg).add(V(0, 0.24 * swg, 0)),
        D.clone().addScaledVector(r, sg * 0.7 * swg).add(V(0, 0.4 * high * (1 - k1) - 0.3 * swg, 0)),
      ],
      // l'autre pousse sur le mur jusqu'au bout, pointe tendue, puis repart directement en foulée
      loF = [
        a2.lerp(b2, k2).addScaledVector(D, -0.2 * tr).add(V(0, 0.2 * tr, 0)),
        D.clone().add(V(0, 0.5 * high * (1 - sm(u / 0.3)) - 1.1 * sm((u - 0.2) / 0.2) * (1 - sm((k2 - 0.5) / 0.5)), 0)),
      ];
    [ftL, ftR] = sg > 0 ? [loF, hiF] : [hiF, loF];
    const kh = D.clone().addScaledVector(r, sg * 0.9).addScaledVector(UP, 0.4),
      kl = D.clone().addScaledVector(r, -sg * 0.15);
    [kL, kR] = sg > 0 ? [kl, kh] : [kh, kl];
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

  /* --- le corps et le décor (The Last of Us 2)
     Penché : le pied extérieur s'écarte, le bassin suit à moitié, le buste s'incline, la tête reste droite.
     Près d'une paroi, sans viser : il se rapproche, l'épaule y va, la main libre s'y pose ; accroupi, la tête rentre sous l'arête. */
  {
    const ok = mode === 'ground' && s.g !== false,
      ln = ok && (s.combat || s.blind) ? s.lean || 0 : 0,
      c = ok && sp < 6.5 ? coverAt(p, 0.42) : null,
      I = c && coverInfo(p, c);
    m.ln = mix(m.ln || 0, ln, 1 - Math.exp(-20 * dt));
    if (Math.abs(m.ln) > 0.01) {
      const R2 = rgt(s.aimYaw),
        a = m.ln,
        si = Math.sign(a),
        k = mix(1, 0.55, m.amp || 0); // en marchant, les pas portent déjà le corps
      pel = pel.clone().addScaledVector(R2, a * 0.6);
      pel.y -= Math.abs(a) * 0.07;
      pelUp = pelUp.clone().addScaledVector(R2, a * 0.22);
      chU = chU.clone().addScaledVector(R2, a * 0.5);
      const foot = (f, side) => [f[0].clone().addScaledVector(R2, a * (side === si ? 0.92 : 0.2 + 0.4 * (1 - k))), f[1].clone().addScaledVector(R2, side === si ? si * 0.25 : 0).normalize(), f[2]]; // prettier-ignore
      ftL = foot(ftL, -1);
      ftR = foot(ftR, 1);
      if (si > 0) kR = kR.clone().addScaledVector(R2, 0.4);
      else kL = kL.clone().addScaledVector(R2, -0.4);
    }
    // accroupi : hanches en arrière, dos penché en avant, comme quelqu'un prêt à bondir
    if (ok && !s.combat && !omni) {
      const c0 = cl((s.crouch || 0) / 0.9, 0, 1);
      if (c0 > 0.01) {
        chU = chU.clone().addScaledVector(F, 0.24 * c0);
        pel = pel.clone().addScaledVector(F, -0.07 * c0);
        pelUp = pelUp.clone().addScaledVector(F, 0.12 * c0);
      }
    }
    // à l'aveuglette : tête rentrée et détournée, le corps plaqué, le pied du côté de l'arête ramené sous lui
    m.bb = mix(m.bb || 0, ok && s.blind ? 1 : 0, 1 - Math.exp(-(s.blind ? 20 : 12) * dt));
    if (m.bb > 0.01) {
      const k = m.bb,
        R2 = rgt(s.aimYaw),
        A = fwd(s.aimYaw),
        o = s.blind ? s.bo || 0 : m.bo || 0;
      pel = pel.clone();
      chU = chU.clone();
      if (o) {
        const e = Math.sign(o),
          pull = (f, side) => [f[0].clone().addScaledVector(R2, -e * ((side === e ? 0.17 : 0.06) + (e < 0 ? 0.09 : 0.02)) * k * (1 - (m.amp || 0))), f[1], f[2]];
        ftL = pull(ftL, -1);
        ftR = pull(ftR, 1);
        pel.addScaledVector(R2, -e * 0.05 * k);
        if (o < 0) {
          // à gauche, l'épaule droite pivote vers l'arête et s'en approche
          const cr = cl(s.crouch || 0, 0, 1);
          chF = chF.clone().applyAxisAngle(UP, (0.5 + 0.35 * cr) * k);
          chU.addScaledVector(R2, -(0.1 + 0.16 * cr) * k);
        }
        look = look.clone().addScaledVector(R2, -e * 0.55 * k).addScaledVector(UP, -0.3 * k);
      } else {
        pel.y -= 0.12 * k;
        pel.addScaledVector(A, -0.06 * k);
        chU.addScaledVector(A, 0.3 * k);
        look = look.clone().addScaledVector(UP, -0.75 * k).addScaledVector(R2, -0.3 * k);
      }
    }
    // sous le feu : il se tasse d'un coup, tête rentrée, puis se redresse lentement
    const sc = ok && !s.combat && sp < 4 ? s.scare || 0 : 0;
    m.sc = mix(m.sc || 0, sc, 1 - Math.exp(-(sc > (m.sc || 0) ? 26 : 5) * dt));
    if (m.sc > 0.01) {
      pel = pel.clone();
      pel.y -= 0.09 * m.sc;
      chU = chU.clone().addScaledVector(F, 0.42 * m.sc);
      look = look.clone().addScaledVector(UP, -0.7 * m.sc);
    }
    const w = I ? (s.combat && !s.blind ? 0 : 1) * (1 - sm((I.d - 0.42) / 0.3)) * (1 - sm((sp - 3.2) / 2.6)) : 0;
    // la main, elle, accompagne aussi la course : elle glisse le long du mur tant qu'on le longe
    const along = I ? I.n.x * Ri.x + I.n.z * Ri.z : 0,
      wh0 = I && !s.combat ? (1 - sm((I.d - 0.6) / 0.14)) * (1 - sm((sp - 6.4) / 1)) * (sp > 2.6 ? sm((along - 0.62) / 0.2) : 1) : 0;
    // en courant, un contact d'une seconde de temps en temps : la main revient ensuite sur l'arme
    m.hwt = wh0 > 0.3 && sp > 2.6 ? (m.hwt || 0) + dt : Math.max(0, Math.min(m.hwt || 0, 2.9) - dt * 2);
    const wh = sp > 2.6 && m.hwt % 2.9 > 1.15 ? 0 : wh0;
    m.hw = mix(m.hw || 0, wh, 1 - Math.exp(-(wh > (m.hw || 0) ? 6 : 4) * dt));
    if (I) m.nr = I;
    // à l'angle, la main garde le mur qu'elle touchait et le lâche : elle ne saute pas sur la face d'à côté
    if (I && (wh0 > 0.3 || (m.hw || 0) < 0.03)) m.hr = I;
    m.nw = mix(m.nw || 0, w, 1 - Math.exp(-(w > (m.nw || 0) ? 7 : 11) * dt));
    if (m.nw > 0.01 && m.nr && ok) {
      const q = m.nr,
        N = V(q.n.x, 0, q.n.z),
        cr = cl(s.crouch || 0, 0, 1),
        k = m.nw,
        pull = cl(q.d - 0.27, 0, 0.16) * k;
      for (const f of [ftL, ftR]) f[0] = f[0].clone().addScaledVector(N, -pull * 0.8);
      pel = pel.clone().addScaledVector(N, -pull);
      chU = chU.clone().addScaledVector(N, -(0.13 + 0.05 * cr) * k);
      if (cr > 0.3 && q.low) {
        // tête sous l'arête : il s'enroule un peu plus si le muret est bas
        const t = cl((1.24 - q.top) / 0.35, 0, 1) * k * cr;
        pel.y -= 0.05 * t;
        chU.addScaledVector(F, 0.1 * k + 0.24 * t);
      }
    }
  }

  // rotation due aux impacts
  if (m.flx || m.flz) {
    chU.x += m.flx;
    chU.z += m.flz;
  }
  if (m.offBar && mode === 'air' && m.lt < 0.5) {
    /* Lâcher de barre : le bassin passe devant, les genoux montent, le buste reste en arrière et les bras redescendent.
       Il se redresse ensuite pour chercher le sol. */
    const o = sm(m.lt / 0.08) * (1 - sm((m.lt - 0.2) / 0.28)),
      D = sp > 0.5 ? v.clone().divideScalar(sp) : F.clone(),
      r = V(-D.z, 0, D.x),
      at = (x, y, z) => pel.clone().addScaledVector(r, x).addScaledVector(D, z).add(V(0, y, 0));
    chU.lerp(UP.clone().addScaledVector(D, -0.42), o);
    pelUp.lerp(UP.clone().addScaledVector(D, -0.5), o);
    ftL[0].lerp(at(-0.09, -0.52, 0.36), o);
    ftR[0].lerp(at(0.09, -0.46, 0.56), o);
    ftL[1].lerp(D.clone().add(V(0, 0.1, 0)), o);
    ftR[1].lerp(D.clone().add(V(0, 0.45, 0)), o);
    if (!s.combat && !lp) {
      lp = at(-0.3, mix(1.0, 0.5, sm(m.lt / 0.3)), 0.3);
      lpk = o;
    }
  } else if (mode !== 'air') m.offBar = false;
  if (m.se != null) {
    /* Fin de glissade : la main gauche pousse sur le sol derrière, le pied avant se plante et le corps bascule par-dessus
       en une fois, au lieu de se redresser tout droit. */
    m.se += dt;
    const w = (1 - sm(m.se / 0.36)) * (mode === 'ground' ? 1 : 0),
      D = sp > 1 ? v.clone().divideScalar(sp) : F.clone(),
      r = V(-D.z, 0, D.x),
      b = Math.sin(Math.PI * cl(m.se / 0.36, 0, 1));
    if (w <= 0.001) m.se = null;
    else {
      pel.lerp(V(0, 0.36, 0).addScaledVector(D, -0.12), w);
      chU.addScaledVector(D, 0.75 * b - 0.35 * w).addScaledVector(r, -0.22 * w);
      pelUp.addScaledVector(D, 0.3 * b - 0.3 * w);
      ftL[0].lerp(V(0, 0, 0).addScaledVector(D, 0.4).addScaledVector(r, -0.1), w);
      ftR[0].lerp(V(0, 0.06, 0).addScaledVector(D, -0.16).addScaledVector(r, 0.16), w);
      kL.lerp(UP.clone().addScaledVector(D, 0.6), w);
      kR.lerp(D.clone().addScaledVector(r, 0.5), w);
      if (!lp && !s.combat) {
        lp = V(0, 0.04, 0).addScaledVector(D, -0.34).addScaledVector(r, -0.34);
        lpk = w;
      }
    }
  }
  if (m.hl) {
    const h = m.hl;
    h.t += dt;
    const T_ = h.big ? 0.62 : 0.5;
    if (mode !== 'ground' || h.t > T_) m.hl = null;
    else {
      const w = sm(h.t / (h.big ? 0.07 : 0.1)) * (1 - sm((h.t - T_ * (h.big ? 0.42 : 0.3)) / (T_ * (h.big ? 0.58 : 0.7)))) * (s.combat ? 0.45 : 1),
        D = sp > 1 ? v.clone().divideScalar(sp) : F.clone(),
        r = V(-D.z, 0, D.x),
        at = (x, y, z) => V(0, y, 0).addScaledVector(r, x).addScaledVector(D, z);
      if (h.big) {
        // un genou presque au sol, l'autre pied loin devant, la main gauche encaisse
        pel.lerp(at(0, 0.47, -0.1), w);
        chU.lerp(UP.clone().addScaledVector(D, 0.85).addScaledVector(r, -0.18), w);
        pelUp.lerp(UP.clone().addScaledVector(D, 0.3), w);
        ftL[0].lerp(at(-0.17, 0.09, -0.3), w);
        ftR[0].lerp(at(0.2, 0.0, 0.3), w);
        ftL[1].lerp(D.clone().add(V(0, -0.9, 0)), w);
        ftR[1].lerp(D.clone(), w);
        kL.lerp(D.clone().addScaledVector(r, -0.35).add(V(0, -0.35, 0)), w);
        kR.lerp(D.clone().addScaledVector(r, 0.25).add(V(0, 0.5, 0)), w);
        if (!lp && !m.kit?.lg) {
          lp = at(-0.34, 0.04, 0.34);
          lpk = w;
        }
        look.lerp(D.clone().add(V(0, 0.25 - 0.5 * w, 0)), w * 0.6);
      } else {
        // les jambes continuent de courir sous un buste qui plonge ; une main frôle le sol pour se rattraper
        const c = sm(h.t / 0.16) * (1 - sm((h.t - 0.16) / 0.3)) * (s.combat ? 0.3 : 1);
        pel.addScaledVector(UP, -0.17 * c).addScaledVector(D, 0.06 * c);
        chU.addScaledVector(D, 0.95 * c).addScaledVector(r, 0.22 * h.s * c);
        pelUp.addScaledVector(D, 0.45 * c);
        if (!lp) {
          lp = at(-0.36, 0.3, 0.5);
          lpk = 0.85 * c;
        }
      }
    }
  }
  T.v.pel = pel;
  T.v.fL = ftL[0];
  T.v.fR = ftR[0];
  // recul : chaque tir chasse l'épaule et le buste en arrière, plus fort au pompe et au verrou, puis tout revient
  if (m.rec > 0.01 && !['dive', 'land', 'lroll', 'roll', 'flip', 'wheel', 'mantle', 'over'].includes(mode)) {
    const A = V(aim.x, 0, aim.z).normalize(),
      kick = m.rec * (m.short ? 0.09 : m.wid === 'pompe' || m.wid === 'sniper' ? 0.24 : 0.12);
    chU = chU.clone().addScaledVector(A, -kick);
    chF = chF.clone().applyAxisAngle(UP, kick * 0.7 * sh);
    pel = pel.clone().addScaledVector(A, -kick * 0.12);
  }
  if (s.reload > 0 && !s.combat && (mode === 'ground' || mode === 'cover')) {
    // rechargement : les épaules se referment un peu sur l'arme
    const r = Math.sin(Math.PI * cl(1 - s.reload, 0, 1));
    chU = chU.clone().addScaledVector(fwd(m.yaw), 0.07 * r);
  }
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
    else if (Math.abs(fr.y) > 0.75 && x.dot(Ri) < 0) x.negate(); // pointe passée au-delà de la verticale : le pied ne se retourne pas
    T.q[k] = f[2]
      ? qUF(f[2].clone().addScaledVector(fr, -f[2].dot(fr)).normalize(), fr)
      : qUF(V().crossVectors(x, fr).normalize(), fr); // f[2] : semelle contre un mur
  }
  T.v.kL = kL.clone().normalize();
  T.v.kR = kR.clone().normalize();
  T.q.hd = qUF(
    UP.clone().lerp(chU, mode === 'land' ? 0.4 : ['dive', 'lroll', 'roll', 'wheel', 'flip'].includes(mode) ? 0.8 : 0.25),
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
    if (mode === 'wheel' || mode === 'flip') {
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
      if (mode === 'dive' && s.dd) {
        // en plongeon l'arme se couche du côté où il tombe
        const k = cl((s.dd.x * aimR.x + s.dd.z * aimR.z) * 1.5, -1, 1);
        gu.addScaledVector(aimR, 0.42 * (Math.abs(k) > 0.35 ? k : 0.45 * sh)).normalize();
      }
    } else if (omni) {
      // arme prête à deux mains devant la poitrine, canon vers l'avant : il n'y a plus qu'à lever pour viser
      const A = fwd(s.aimYaw),
        r = rgt(s.aimYaw),
        b = mode === 'ground' ? m.amp * cl(sp / 7, 0, 1) : 0;
      gp = neck
        .clone()
        .addScaledVector(UP, -0.17 + Math.abs(swing) * 0.03 * b)
        .addScaledVector(A, m.short ? 0.36 : 0.2)
        .addScaledVector(r, (m.short ? 0.03 : 0.1) * sh + swing * 0.05 * b);
      gd = A.clone()
        .addScaledVector(UP, -0.16)
        .addScaledVector(r, m.short ? 0 : -0.12 * sh)
        .normalize();
      gu = UP.clone();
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
      if (mode === 'vault' && s.fast && m.wid === 'sniper')
        gd = D.clone()
          .multiplyScalar(0.45)
          .add(V(0, 1, 0))
          .normalize(); // fusil long dressé contre soi
      gp = neck
        .clone()
        .addScaledVector(UP, -0.1)
        .addScaledVector(D, m.short ? 0.46 : 0.3)
        .addScaledVector(r, m.short ? 0.12 : 0.1);
      two = mode === 'vault' && s.fast && m.wid === 'pompe' ? 1 : 0;
      lf = at(-0.34, 0.1, -0.12);
      if (mode === 'vault' && s.fast && m.short) {
        // haie : le bras libre plonge vers le pied avant, puis balaie derrière
        const u = cl(s.prog, 0, 1),
          a = sm(u / 0.25) * (1 - sm((u - 0.42) / 0.2)),
          b = sm((u - 0.42) / 0.2) * (1 - sm((u - 0.75) / 0.25));
        lf.lerp(at(-0.16, 0.0, -0.5), a).lerp(at(-0.42, 0.06, 0.28), b);
      } else if (mode === 'wallrun') lf.addScaledVector(D, swing * 0.35); // le bras libre pompe
    } else if (m.short) {
      const a = swing * (st ? 0.46 : 0.32),
        fw = cl(-a / 0.36, -1, 1), // bras droit devant : 1, derrière : -1
        run = mode === 'ground' ? sm((sp - 2.8) / 2.2) : 1,
        gr = mode === 'ground' ? run : 0,
        sl = mode === 'slide' ? 0.5 : 0;
      // à l'arrêt ou en marchant : deux mains, canon vers le bas ; en courant : une main, les bras balancent
      gp = at(0.05 + swing * 0.02, -0.03 + Math.abs(swing) * 0.02, -0.33).lerp(
        gr
          ? at(0.23 - fw * 0.075, -0.045 + fw * (fw > 0 ? (st ? 0.2 : 0.15) : 0.1), -0.17 - fw * (st ? 0.19 : 0.14)) // coude plié à angle droit : de la hanche au sternum
          : at(0.27 + sl * 0.2, -0.12 + sl * 0.2 + Math.abs(a) * 0.2, -0.16 + a),
        run,
      );
      gd = V(-0.12, mix(-0.95, (st ? -0.12 : -0.4) + 0.4 * fw * gr, run), -1)
        .applyQuaternion(Q)
        .normalize();
      lf = gr
        ? at(-0.22 + fw * 0.08, -fw > 0 ? -0.04 - fw * (st ? 0.36 : 0.24) : -0.06 - fw * 0.09, -0.18 + fw * (st ? 0.3 : 0.2))
        : at(-0.27 - sl * 0.25, -0.12 + sl * 0.25 + Math.abs(a) * 0.2, -0.16 - a);
      two = run > 0.35 ? 0 : 1;
    } else {
      /* Arme longue en course : les deux bras pompent l'un après l'autre et l'arme suit. Bras droit devant : la poignée monte
         vers le sternum et le canon part à gauche ; bras droit derrière : le coude passe dans le dos, la poignée revient
         contre les côtes et la main gauche pousse le canon devant. */
      const k = m.amp * cl(sp / 5, 0, 1) * mix(0.62, 1, m.stK || 0),
        R = Math.cos(m.ph * 2 * Math.PI - 0.35) * k, // 1 : main droite devant, -1 : main gauche devant
        w2 = Math.sin(m.ph * 4 * Math.PI - 0.9) * k,
        run = cl((sp - 2.2) / 2.6, 0, 1);
      m.stK = mix(m.stK || 0, st ? 1 : 0, 1 - Math.exp(-9 * dt));
      gp = at(mix(0.16, 0.2, run) - R * 0.055, mix(0.0, 0.02, run) + R * 0.055 + w2 * 0.016, mix(-0.21, -0.165, run) - R * 0.105);
      gd = V(-0.72 - R * 0.24, mix(-0.34, 0.42, m.stK) - R * 0.16 + w2 * 0.03, mix(-0.62, -0.5, m.stK) + R * 0.36)
        .applyQuaternion(Q)
        .normalize();
      gu = V(0, 1, -0.2).applyQuaternion(Q);
      /* Sprint tactique : l'arme d'une seule main, canon vers le ciel. Le coude droit est levé devant l'épaule, l'avant-bras
         dressé, et la crosse descend le long de l'avant-bras jusque dans le pli du coude. Le bras gauche pompe près du corps. */
      m.elR = null;
      if (m.stK > 0.01) {
        const e = sm(m.stK),
          L = -R, // 1 : main gauche devant
          E = at(0.31 - R * 0.01, 0.19 + R * 0.025 + w2 * 0.014, -0.225 - R * 0.03), // le coude, presque à hauteur d'épaule
          A = V(0.0 + R * 0.03, 1, 0.3 - R * 0.08 + w2 * 0.04).applyQuaternion(Q).normalize(), // l'avant-bras
          B = V(-0.3, 0, 1).applyQuaternion(Q); // le dessus de l'arme, tourné vers l'épaule
        B.addScaledVector(A, -B.dot(A)).normalize();
        const h = E.clone().addScaledVector(A, LEN.fa + 0.075).addScaledVector(B, 0.045); // poignée : le poignet tombe juste au bout de l'avant-bras
        gp.lerp(h, e);
        gd.lerp(A.clone().addScaledVector(B, -0.27), e).normalize(); // le bas de la crosse vient se poser dans le pli, contre le biceps
        gu.lerp(B, e).normalize();
        m.elR = { p: E, k: e };
        lf = at(-0.185 + L * 0.045, -0.05 + L * (L > 0 ? 0.23 : 0.07), -0.16 - L * 0.23);
        if (m.stK > 0.3) two = 0;
      }
    }
  }
  /* Tir à l'aveuglette : le corps reste derrière l'abri, le bras seul passe l'arête, l'arme couchée au coin, droite par-dessus. */
  const bOn = s.blind && !cv && !busy && mode === 'ground';
  if (bOn) {
    m.bo = s.bo || 0;
    m.bt = s.top || 0;
  }
  m.bk = mix(m.bk || 0, bOn ? 1 : 0, 1 - Math.exp(-(bOn ? 26 : 15) * dt));
  if (m.bk > 0.02 && !busy && !cv && mode === 'ground') {
    const k = sm(m.bk),
      R2 = rgt(s.aimYaw),
      A = fwd(s.aimYaw),
      sd = Math.sign(m.bo || 1);
    gp = gp
      .clone()
      .lerp(
        m.bo
          ? V(0, mix(1.4, 0.72, cl((s.crouch || 0) / 0.9, 0, 1)) + rc * 0.03, 0).addScaledVector(R2, m.bo + sd * (sd < 0 ? 0.1 : 0.03)).addScaledVector(A, 0.12 - rc * 0.06)
          : V(0, m.bt + 0.15 + rc * 0.03, 0).addScaledVector(A, 0.22 - rc * 0.06).addScaledVector(R2, 0.12),
        k,
      );
    gd = gd.clone().lerp(aim.clone().addScaledVector(aimU, rc * 0.12), k).normalize();
    gu = (gu || UP).clone().lerp(m.bo ? UP.clone().multiplyScalar(0.5).addScaledVector(R2, -sd) : UP, k);
    if (bOn) {
      lp = null;
      two = 0;
      lf = at(-0.2, 0.0, -0.22);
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
  /* Coup de pied sauté : genou armé, puis la jambe part tendue vers la cible, buste en arrière. Le geste est choisi au départ. */
  const hitting = s.mel > 0 && s.mel < 1;
  if (!hitting) m.kick = 0;
  else if (!m.kick) {
    m.kick = mode === 'air' || mode === 'vault' ? 1 : mode === 'wallrun' ? 2 : mode === 'slide' ? 3 : -1;
    m.kSd = m.kick === 2 ? m.wsd || 1 : (m.kSd = -(m.kSd || -1)); // en l'air, une jambe puis l'autre
  }
  if (hitting && m.kick === 2) {
    /* Depuis la course au mur : la jambe côté mur monte, balaie devant soi à hauteur de poitrine et finit côté vide.
       L'autre jambe pousse derrière, les bras contrebalancent. */
    const u = s.mel,
      w = sm(u / 0.12) * (1 - sm((u - 0.68) / 0.32)),
      H = V(aim.x, 0, aim.z).normalize(),
      R2 = V(-H.z, 0, H.x).multiplyScalar(m.kSd), // vers le mur
      at2 = (x, y, z) => T.v.pel.clone().addScaledVector(R2, x).addScaledVector(UP, y).addScaledVector(H, z),
      q = cl((u - 0.1) / 0.5, 0, 1),
      a = mix(0.62, -1.15, sm(q)), // angle du balayage, du mur vers le vide
      ft = at2(Math.sin(a) * 0.84, 0.36 * Math.sin(Math.PI * cl(q * 1.15, 0, 1)) - 0.12 - 0.3 * sm((q - 0.7) / 0.3), Math.cos(a) * 0.84),
      [k, o] = m.kSd > 0 ? ['R', 'L'] : ['L', 'R'];
    rate = 34;
    T.v['f' + k] = T.v['f' + k].clone().lerp(ft, w);
    T.v['f' + o] = T.v['f' + o].clone().lerp(at2(-0.02, -0.52, -0.52), w * 0.8);
    T.v['k' + k] = UP.clone().addScaledVector(H, 0.4).normalize();
    T.q['f' + k] = T.q['f' + k].clone().slerp(qUF(H.clone().multiplyScalar(-0.4).addScaledVector(R2, 0.9).normalize(), UP), w);
    T.q.hip = T.q.hip.clone().slerp(qUF(UP.clone().addScaledVector(H, -0.25).addScaledVector(R2, 0.35), H.clone().addScaledVector(R2, -0.9 * Math.sin(-a))), w); // prettier-ignore
    T.q.ch = T.q.ch.clone().slerp(qUF(UP.clone().addScaledVector(H, -0.12).addScaledVector(R2, 0.3), H.clone().addScaledVector(R2, 0.45 * Math.sin(-a))), w); // prettier-ignore
  } else if (hitting && m.kick === 3) {
    // en glissade : la jambe repliée se ramène contre la poitrine, puis part tendue vers le haut. Le dos se couche pour donner la place.
    const u = s.mel,
      a = sm(u / 0.16) * (1 - sm((u - 0.7) / 0.3)),
      b = sm((u - 0.18) / 0.14) * (1 - sm((u - 0.5) / 0.26)),
      H = V(aim.x, 0, aim.z).normalize(),
      R2 = V(-H.z, 0, H.x),
      at2 = (x, y, z) => T.v.pel.clone().addScaledVector(R2, x).addScaledVector(UP, y).addScaledVector(H, z);
    rate = 34;
    T.v.fR = T.v.fR.clone().lerp(at2(0.1, 0.22, 0.26), a).lerp(at2(0.05, 0.56, 0.68), b);
    T.v.kR = UP.clone().addScaledVector(H, 0.3).normalize();
    T.q.fR = T.q.fR.clone().slerp(qUF(H.clone().multiplyScalar(-0.7).addScaledVector(UP, -0.6).normalize(), UP), a);
    T.q.hip = T.q.hip.clone().slerp(qUF(UP.clone().addScaledVector(H, -1.05), H), a * 0.8);
    T.q.ch = T.q.ch.clone().slerp(qUF(UP.clone().addScaledVector(H, -0.95), H.clone().addScaledVector(R2, -0.25)), a * 0.85);
  }
  if (hitting && m.kick === 1) {
    const u = s.mel,
      a = sm(u / 0.14) * (1 - sm((u - 0.62) / 0.38)),
      b = sm((u - 0.12) / 0.14) * (1 - sm((u - 0.52) / 0.3)),
      H = V(aim.x, 0, aim.z).normalize(),
      R2 = V(-H.z, 0, H.x).multiplyScalar(m.kSd || 1),
      [k, o] = (m.kSd || 1) > 0 ? ['R', 'L'] : ['L', 'R'],
      at2 = (x, y, z) => pel.clone().addScaledVector(R2, x).addScaledVector(UP, y).addScaledVector(H, z);
    rate = 34;
    T.v['f' + k] = T.v['f' + k]
      .clone()
      .lerp(at2(0.08, -0.14, 0.2), a)
      .lerp(at2(0.05, 0.1, 0.84), b);
    T.v['f' + o] = T.v['f' + o].clone().lerp(at2(-0.12, -0.42, -0.06), a);
    T.v['k' + k] = UP.clone().addScaledVector(H, 0.7).normalize();
    T.q['f' + k] = T.q['f' + k].clone().slerp(qUF(H.clone().negate(), UP), a);
    T.q.hip = qUF(UP.clone().addScaledVector(H, -0.45 * a), H);
    T.q.ch = qUF(UP.clone().addScaledVector(H, -0.38 * a), H.clone().addScaledVector(R2, -0.3 * a));
  }
  // coup de crosse : armé en arrière, l'épaule droite part, la crosse passe devant
  if (hitting && m.kick < 0 && !busy && gp) {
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
    // tout le corps porte le coup : on s'arme en se tassant, puis on avance d'un pas, épaule et bassin vissés, buste qui plonge
    const H = V(aim.x, 0, aim.z).normalize(),
      Hr = V(-H.z, 0, H.x),
      o = b * (1 - sm((u - 0.4) / 0.3)) ** 0.5; // le corps tient la pose d'impact un peu plus longtemps que le bras
    T.v.pel = T.v.pel.clone().addScaledVector(H, -0.05 * a + 0.17 * o).addScaledVector(UP, -0.035 * a - 0.07 * o);
    if (mode === 'ground') T.v.fL = T.v.fL.clone().addScaledVector(H, 0.2 * o).addScaledVector(Hr, -0.04 * o);
    T.q.hip = new THREE.Quaternion().setFromAxisAngle(UP, -0.25 * a + 0.38 * o).multiply(T.q.hip);
    T.q.ch = new THREE.Quaternion()
      .setFromAxisAngle(UP, -0.5 * a + 0.75 * b)
      .multiply(new THREE.Quaternion().setFromAxisAngle(Hr, 0.12 * a - 0.32 * o))
      .multiply(T.q.ch);
  }
  if (mode === 'slide' && !s.combat && !omni && !lp)
    lp = V(0, 0.03, 0)
      .addScaledVector(V(s.dd.x, 0, s.dd.z), -0.35)
      .addScaledVector(rgt(m.yaw), -0.35);
  T.v.gR = gp;
  T.v.dR = gd;
  T.v.uR = gu;
  // arme longue gardée dans la main gauche : le bras pend, ou s'écarte du sol quand le corps est couché
  const lg = !!m.kit && m.short,
    down = ['dive', 'land', 'lroll'].includes(mode);
  m.tucked = mix(
    m.tucked || 0,
    lg &&
      (s.reload > 0 ||
        ['mantle', 'over', 'wheel', 'lroll', 'roll', 'flip', 'hang', 'wallclimb', 'corner', 'barre'].includes(mode) ||
        s.wd > 0.5 ||
        s.spin ||
        (mode === 'vault' && !s.fast && !m.om))
      ? 1
      : 0,
    1 - Math.exp(-16 * dt),
  );
  if (lg && !(s.reload > 0)) {
    two = 0;
    const run = mode === 'ground' ? cl((sp - 2) / 4, 0, 1) * m.amp : 0,
      fw = -Math.cos(m.ph * 2 * Math.PI) * run; // le bras gauche part en arrière quand le droit avance
    // porté à bout de bras le long de la jambe ; en course il se balance et le coude se plie un peu
    if (cv || !lf || mode === 'ground' || (s.combat && !s.blind))
      lf = down
        ? at(-0.31, -0.1, -0.08)
        : at(-0.31 + 0.02 * run, -0.24 + (s.combat || omni ? 0.06 : 0.12) * run - fw * (s.combat || omni ? 0.02 : 0.07), -0.05 - 0.07 * run + fw * (s.combat || omni ? 0.06 : 0.19));
    if (mode === 'slide' && !s.combat && !omni)
      lf = V(0, 0.33, 0).addScaledVector(V(s.dd.x, 0, s.dd.z), -0.42).addScaledVector(rgt(m.yaw), -0.36); // le bras traîne derrière, fusil au ras du sol
    if (mode === 'slide' || mode === 'wallrun') lp = null;
  }
  // main libre sur la paroi : à plat contre un mur, sur le haut d'un muret. L'arme reste dans l'autre main.
  const hw = Math.max(m.nw, mode === 'ground' ? m.hw || 0 : 0);
  if (hw > 0.05 && m.nr && !lg && !busy && !cv && !(s.reload > 0) && mode === 'ground') {
    const q = m.hr || m.nr,
      N = V(q.n.x, 0, q.n.z),
      side = N.dot(Ri), // positif : la paroi est à gauche
      k = sm((hw - 0.12) / 0.73) * sm((side + 0.45) / 0.35),
      run = cl((sp - 2.6) / 3, 0, 1); // en courant : bras plus tendu, paume qui traîne et rebondit au rythme des pas
    if (k > 0.01) {
      const tg = V(-N.z, 0, N.x);
      if (tg.dot(F) < 0) tg.negate();
      const y = q.low ? Math.min(q.top - 0.05, 1.02) : (pel.y < 0.75 ? 0.95 : 1.3),
        cy = Math.cos(m.ph * 2 * Math.PI),
        h = V(0, y + Math.sin(m.t * 1.7) * 0.004 + (0.04 + 0.05 * cy) * run, 0)
          .addScaledVector(N, -(q.d - (q.low && q.top < 1.02 ? -0.03 : 0.035)) + Math.max(0, cy) * 0.05 * run)
          .addScaledVector(tg, 0.2 + 0.12 * run - cy * (0.09 + 0.07 * run) * m.amp);
      // la main quitte l'arme et y revient d'un seul mouvement continu
      if (lp) {
        lf = lp.clone().lerp(h, k);
        lp = null;
        two = (1 - lpk) * (1 - k);
      } else {
        lf = two > 0.5 ? h : (lf || m.lf || h).clone().lerp(h, k);
        two *= 1 - k;
      }
    }
  }
  // sous le feu, la main libre remonte devant la tête
  if (m.sc > 0.3 && !lg && !busy && !cv && !(s.reload > 0) && mode === 'ground' && !s.combat) {
    const k = sm((m.sc - 0.3) / 0.4);
    lf = (lp ? lp.clone() : lf || m.lf || at(-0.2, 0.1, -0.2)).clone().lerp(at(-0.13, 0.42, -0.2), k);
    if (k > 0.4) {
      lp = null;
      two = 0;
    }
  }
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
    for (const n in m.out)
      if (!['dR', 'uR', 'dL', 'kL', 'kR'].includes(n)) {
        m.out[n].y -= tk - (m.tk || 0);
        if (m.oP?.[n]) m.oP[n].y -= tk - (m.tk || 0); // décalage d'affichage, pas un mouvement
      }
    T.key += '#' + tk;
    m.key = '';
    m.tk = tk;
  }
  settle(m, T, dt, rate);
  m.key = T.key = T.key.split('#')[0];

  /* Vault 360 : tout le corps pivote sur lui-même une fois la main posée. Le tour se termine même si l'élan est coupé. */
  if (s.spin && m.sp0 == null) m.sp0 = Math.max(0.3, Math.min(0.7, s.prog));
  let turn = 0;
  if (m.sp0 != null) {
    m.spin = Math.max(m.spin || 0, s.spin ? sm((s.prog - m.sp0) / (0.94 - m.sp0)) : Math.min(1, (m.spin || 0) + dt * 5));
    turn = m.spin * 2 * Math.PI * (s.side || 1);
    if (m.spin >= 1) turn = 0;
    if (!s.spin && m.spin >= 1) m.sp0 = m.spin = null;
  }
  m.root.quaternion.setFromAxisAngle(UP, turn);
  m.root.position.copy(p).sub(p.clone().applyQuaternion(m.root.quaternion));

  // --- pose finale
  m.nf = (m.nf || 0) + 1;
  const acro = mode === 'roll' || mode === 'flip' || mode === 'wheel';
  m.acro = mix(m.acro || 0, acro ? 1 : 0, 1 - Math.exp(-(m.lt < 0.2 && m.from ? 14 : 20) * dt));
  const O = m.out,
    W = (n) => O[n].clone().add(p),
    B = m.b,
    rlu = mode === 'roll' ? cl((s.prog || 0) / 0.92, 0, 1) : 1;
  m.qout.hip.normalize();
  const PW = W('pel');
  B.pelvis.position.copy(PW);
  B.pelvis.quaternion.copy(m.qout.hip);
  /* --- colonne souple et micro-mouvements
     Respiration (plus rapide après l'effort), petits ajustements de la tête à l'arrêt, et une colonne en trois
     segments qui se suivent avec un temps de retard : le bassin mène, le dos suit, puis la poitrine, puis la tête. */
  m.ex = cl((m.ex || 0) + dt * (sp > 6.5 ? 0.22 : sp > 3 ? 0.04 : -0.07), 0, 1);
  m.br = ((m.br || 0) + dt * 2 * Math.PI * mix(0.26, 0.7, m.ex)) % (2 * Math.PI);
  const still = cl(1 - sp / 1.5, 0, 1) * (s.combat ? 0.35 : 1),
    br = Math.sin(m.br) * mix(1, 2.3, m.ex),
    soft = !['dead'].includes(mode),
    aimHard = s.combat || mode === 'cover',
    chR = V(1, 0, 0).applyQuaternion(m.qout.ch),
    sway = (Math.sin(m.t * 0.71) * 0.6 + Math.sin(m.t * 1.37 + 2) * 0.4) * still;
  const tSp = m.qout.hip.clone().slerp(m.qout.ch, 0.5),
    tCh = new THREE.Quaternion().setFromAxisAngle(chR, -br * 0.016).multiply(m.qout.ch);
  tSp.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1).applyQuaternion(m.qout.hip), sway * 0.012));
  m.jSp ||= {};
  m.jCh ||= {};
  m.jHd ||= {};
  // coup à la tête : la nuque ne tient plus la visée un court instant
  const kn = (m.kn = Math.max(0, (m.kn || 0) - Math.max(0, dt))) > 0;
  const qSp = soft ? qSpring(m.jSp, tSp, kn ? 22 : 34, 0.72, dt, 0.25) : tSp,
    qCh = soft ? qSpring(m.jCh, tCh, kn ? 19 : aimHard ? 42 : 26, kn ? 0.62 : aimHard ? 0.85 : 0.62, dt, kn ? 0.5 : 0.3) : tCh;
  const waist = V(0, 0.1, 0).applyQuaternion(m.qout.hip).add(PW),
    cb = V(0, LEN.spine, 0).applyQuaternion(qSp).add(waist);
  B.spine.position.copy(waist);
  B.spine.quaternion.copy(qSp);
  B.chest.position.copy(cb);
  B.chest.quaternion.copy(qCh);
  const nk = V(0, 0.3, 0).applyQuaternion(qCh).add(cb);
  B.neck.position.copy(nk);
  {
    // à l'arrêt, le regard bouge de temps en temps de quelques degrés, puis se repose
    if (!m.gz || m.t > m.gz.t) m.gz = { t: m.t + 1.4 + Math.random() * 2.8, y: (Math.random() - 0.5) * 0.22, p: (Math.random() - 0.5) * 0.1 };
    const hd = m.qout.hd.clone();
    // regard vivant : la tête se tourne vers l'adversaire repéré, sans dépasser ce que permet le cou
    /* Où regarder, par ordre de priorité : ses mains pendant un rechargement, l'adversaire repéré,
       et de temps en temps, à l'arrêt, un coup d'œil à son arme. */
    const busy = ['dive', 'roll', 'lroll', 'flip', 'wheel', 'mantle', 'over', 'hang', 'wallclimb', 'corner', 'barre', 'land', 'getup'].includes(mode),
      gunP = m.gun[0]?.position;
    m.idT = still > 0.9 && !s.combat && !busy ? (m.idT || 0) + dt : 0;
    if (m.idT > (m.idN ||= 7 + Math.random() * 7)) {
      m.glance = m.t + 1.3;
      m.idT = 0;
      m.idN = 8 + Math.random() * 8;
    }
    let tgt = null,
      want = 0,
      down = 0.45;
    // pendant les acrobaties, le regard prépare la suite : le rebord, le point de chute, la direction de la course
    const dirV = sp > 0.5 ? V(s.v.x / sp, 0, s.v.z / sp) : fwd(m.yaw),
      dd = s.dd ? V(s.dd.x, 0, s.dd.z).normalize() : dirV,
      ahead = !s.combat
        ? mode === 'mantle' && s.plant && (s.prog || 0) < 0.6
          ? [s.plant, 0.75, 0.8]
          : mode === 'vault' || mode === 'over'
            ? [{ x: p.x + dd.x * 1.7, y: p.y - 0.2, z: p.z + dd.z * 1.7 }, 0.6, 0.8]
            : mode === 'slide'
              ? [{ x: p.x + dirV.x * 5, y: p.y + 1.1, z: p.z + dirV.z * 5 }, 0.55, 0.45]
              : mode === 'wallrun'
                ? [{ x: p.x + dirV.x * 4, y: p.y + 1.7, z: p.z + dirV.z * 4 }, 0.5, 0.45]
                : mode === 'wallclimb' && s.n
                  ? [{ x: p.x - s.n.x * 0.6, y: p.y + 3.2, z: p.z - s.n.z * 0.6 }, 0.7, 0.45]
                  : null
        : null;
    // à couvert, de temps en temps, il jette un œil par-dessus ou au coin
    if (((mode === 'cover' && s.cover) || (m.nw > 0.6 && (s.crouch || 0) > 0.4)) && !s.combat && !s.blind && still > 0.5) {
      if (m.t > (m.cvN ||= m.t + 3 + Math.random() * 4)) {
        m.cvG = m.t + 1.1;
        m.cvN = m.t + 4 + Math.random() * 4;
      }
    } else m.cvN = 0;
    if (ahead) {
      tgt = ahead[0];
      want = ahead[1];
      down = ahead[2];
    } else if (m.cvG > m.t && ((mode === 'cover' && s.cover) || (m.nw > 0.6 && m.nr))) {
      const q = mode === 'cover' ? s.cover : m.nr;
      tgt = { x: p.x - q.n.x * 4, y: p.y + (q.low ? 1.3 : 1.5), z: p.z - q.n.z * 4 };
      want = 0.65;
    } else if (s.reload > 0 && !s.combat && !busy && gunP) {
      tgt = gunP;
      want = 0.85;
      down = 0.8;
    } else if (s.gaze && !s.combat && !busy) {
      tgt = s.gaze;
      want = 0.8;
    } else if (m.glance > m.t && gunP && !busy) {
      tgt = gunP;
      want = 0.7;
      down = 0.8;
    }
    if (tgt) m.lk0 = { x: tgt.x, y: tgt.y, z: tgt.z };
    m.gw = mix(m.gw || 0, want, 1 - Math.exp(-(want ? 6 : 5) * dt));
    if (m.gw > 0.01 && m.lk0) {
      const G0 = m.lk0,
        d = V(G0.x - nk.x, G0.y - nk.y - 0.1, G0.z - nk.z).normalize(),
        cf = V(0, 0, -1).applyQuaternion(qCh).setY(0).normalize(),
        h = V(d.x, 0, d.z).normalize(),
        lim = 1.15;
      if (cf.dot(h) < Math.cos(lim)) {
        const p1 = cf.clone().applyAxisAngle(UP, lim),
          p2 = cf.clone().applyAxisAngle(UP, -lim);
        h.copy(p1.dot(h) > p2.dot(h) ? p1 : p2);
      }
      const y = cl(d.y, -down, 0.45);
      d.set(h.x, 0, h.z).multiplyScalar(Math.sqrt(1 - y * y)).setY(y);
      hd.slerp(qUF(V(0, 1, 0).applyQuaternion(qCh).lerp(UP, 0.7), d), m.gw);
    }
    // virage : la tête part la première vers la nouvelle direction, le corps suit
    if (sp > 2 && dt > 0) {
      const vy = Math.atan2(-v.x, -v.z),
        r = m.pvy == null ? 0 : wrap(vy - m.pvy) / dt;
      m.pvy = vy;
      m.tr = mix(m.tr || 0, cl(r, -6, 6), 1 - Math.exp(-10 * dt));
    } else {
      m.pvy = null;
      m.tr = mix(m.tr || 0, 0, 1 - Math.exp(-8 * dt));
    }
    if (!s.combat && Math.abs(m.tr) > 0.05) hd.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, cl(m.tr * 0.16, -0.55, 0.55)));
    if (still > 0.01) {
      hd.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, m.gz.y * still));
      hd.premultiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0).applyQuaternion(hd), m.gz.p * still + br * 0.008));
    }
    const d = qCh.clone().invert().multiply(hd),
      a = 2 * Math.acos(cl(Math.abs(d.w), 0, 1)),
      tH = qCh.clone().slerp(hd, a > 1.25 ? 1.25 / a : 1);
    if (rlu < 1) {
      // roulade : menton rentré, tête penchée du côté opposé à l'épaule qui roule ; le crâne ne touche pas le sol
      const k = sm((rlu - 0.04) / 0.2) * (1 - sm((rlu - 0.62) / 0.22));
      if (k > 0) tH.slerp(qCh.clone().multiply(_q1.setFromEuler(new THREE.Euler(-0.95, 0, m.rl?.L ? 0.4 : -0.4))), k);
    }
    B.head.quaternion.copy(soft ? qSpring(m.jHd, tH, kn ? 17 : aimHard ? 40 : 20, kn ? 0.5 : aimHard ? 0.85 : 0.58, dt, kn ? 0.95 : 0.35) : tH);
    // cou : il prend la moitié de la rotation de la tête, qui se pose au bout
    B.neck.quaternion.copy(qCh).slerp(B.head.quaternion, 0.45);
    B.head.position.copy(nk).add(V(0, 0.07, 0).applyQuaternion(B.neck.quaternion));
  }
  {
    /* Contact au sol : pendant la roulade, c'est la partie du corps la plus basse qui touche, à chaque image.
       Le corps ne s'enfonce pas et ne flotte pas ; quand le dos porte, il repose sur l'arme sanglée. */
    let t = 0;
    if (mode === 'roll') {
      let low = 9;
      for (const [b, x, y, r] of LOWPT) low = Math.min(low, V(x, y, 0).applyQuaternion(B[b].quaternion).y + B[b].position.y - r);
      const back = cl(-V(0, 0, 1).applyQuaternion(qCh).y, 0, 1) * 0.045;
      t = p.y + 0.01 + back - low;
      if (t < 0) t = Math.max(t, -0.2) * sm((rlu - 0.12) / 0.13) * (1 - sm((rlu - 0.78) / 0.16));
    }
    m.ly = mix(m.ly || 0, t, 1 - Math.exp(-(rlu < 1 ? (t > (m.ly || 0) ? 110 : 50) : 16) * dt));
    if (Math.abs(m.ly) > 1e-4) for (const v of [PW, waist, cb, nk, B.pelvis.position, B.spine.position, B.chest.position, B.neck.position, B.head.position]) v.y += m.ly;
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
    let kp = O['k' + S];
    {
      // en pleine figure, le genou plie comme une charnière du bassin : toujours vers l'avant du corps
      if (m.acro > 0.01) {
        const d = ft.clone().sub(hp).normalize(),
          h = V().crossVectors(V(1, 0, 0).applyQuaternion(m.qout.hip), d);
        if (h.lengthSq() > 0.02) kp = kp.clone().normalize().lerp(h.normalize().addScaledVector(V(si, 0, 0).applyQuaternion(m.qout.hip), 0.18), m.acro);
      }
      limbS(m, 'k' + S, m.qout.hip, dt, 14, B['th' + S], B['sh' + S], hp, ft, LEN.th, LEN.sh, kp);
    }
    B['ft' + S].position.copy(ft);
    B['ft' + S].quaternion.copy(m.qout['f' + S]);
    if (acro) {
      const fq = B['ft' + S].quaternion;
      fq.copy(footAcro(m, S, B['sh' + S].quaternion, ft, mode === 'roll' ? p.y : groundAt(ft.x, ft.z, ft.y + 0.3), mode === 'roll' ? m.rtoe : null, dt));
      if (mode === 'roll') {
        // la semelle, de la pointe au talon, reste au-dessus du sol : si la cheville est pliée à fond, le talon monte
        const lo = Math.min(V(0, -0.022, -0.14).applyQuaternion(fq).y, V(0, -0.018, 0.028).applyQuaternion(fq).y) + ft.y - 0.082 - p.y;
        if (lo < 0) {
          ft.y -= lo;
          limbS(m, 'k' + S, m.qout.hip, dt, 14, B['th' + S], B['sh' + S], hp, ft, LEN.th, LEN.sh, kp);
          B['ft' + S].position.copy(ft);
        }
      }
      // le geste suivant part du pied tel qu'on le voit, position et angle
      m.qout['f' + S].copy(fq);
      m.out['f' + S].copy(ft).sub(V(0, 0.085, 0).applyQuaternion(fq)).sub(p);
    } else {
      ankle(B['sh' + S].quaternion, B['ft' + S].quaternion);
      qLim(m, 'f' + S, B['sh' + S].quaternion, B['ft' + S].quaternion, 28 * dt);
    }
    {
      // orteils : quand le talon se lève, ils restent à plat et le pied plie à leur base
      const fq = B['ft' + S].quaternion,
        to = V(0, -0.025, -0.07).applyQuaternion(fq).add(ft),
        fw = V(0, 0, -1).applyQuaternion(fq),
        gy = groundAt(to.x, to.z, to.y + 0.25),
        near = sm(1 - (to.y - gy - 0.02) / 0.07),
        bend = cl(Math.asin(cl(-fw.y, -1, 1)), 0, 1.05) * near - 0.12 * (1 - near) * cl(sp / 4, 0, 1);
      B['to' + S].position.copy(to);
      B['to' + S].quaternion.copy(fq).multiply(_q1.setFromAxisAngle(V(1, 0, 0), bend));
    }
  }
  const sh0 = swing * (mode === 'ground' && !s.combat ? 0.055 : 0), // les épaules poussent les bras
    lift = (Math.sin(m.br) * 0.5 + 0.5) * 0.007 * mix(1, 2, m.ex), // les épaules montent à l'inspiration
    sR = V(0.2, 0.25 - Math.abs(sh0) * 0.3 + lift, sh0).applyQuaternion(qCh).add(cb),
    sL = V(-0.2, 0.25 - Math.abs(sh0) * 0.3 + lift, -sh0).applyQuaternion(qCh).add(cb),
    dn = V(0, -1, 0).lerp(V(0, -1, 0).applyQuaternion(qCh), Math.max(m.acro, sm((0.75 - V(0, 1, 0).applyQuaternion(qCh).y) / 0.5))), // coudes vers le bas du corps, même tête en bas
    cR = V(1, 0, 0).applyQuaternion(qCh),
    cB = V(0, 0, 1).applyQuaternion(qCh); // vers le dos : en course les coudes partent en arrière, pas sur les côtés
  // clavicules : l'épaule suit la main qui va loin ou haut, de quelques centimètres
  for (const [S, H] of [
    [sR, O.gR],
    [sL, O.lp],
  ]) {
    if (!H) continue;
    const d = H.clone().add(p).sub(S),
      L = d.length();
    if (L > 0.36) S.addScaledVector(d, (Math.min(L - 0.36, 0.16) / L) * 0.38);
    S.y += cl((H.y + p.y - S.y + 0.05) / 0.35, 0, 1) * 0.03;
  }
  /* Première personne : les épaules partent de l'œil et suivent la vue, pas le buste. Le bras atteint donc toujours l'arme,
     le coude reste en bas de l'image, et rien ne passe devant les yeux quand le corps se penche ou se couche. */
  const FE = s.fp?.eye ? s.fp : null;
  if (FE)
    for (const [S, k] of [
      [sR, 1],
      [sL, -1],
    ])
      S.copy(FE.eye)
        .addScaledVector(FE.r, 0.185 * k)
        .addScaledVector(FE.up, -0.235)
        .addScaledVector(FE.d0, -0.03);
  const bras = (S, sho, end, pole) => {
    if (!FE) return limbS(m, 'e' + S, qCh, dt, 18, B['ua' + S], B['fa' + S], sho, end, LEN.ua, LEN.fa, pole);
    const d = end.clone().sub(sho),
      L = d.length(),
      k = S === 'R' ? 1 : -1;
    if (L > 0.5) sho.addScaledVector(d, (L - 0.5) / L);
    if (m.pol) delete m.pol['e' + S]; // au retour en vue arrière, le bras repart sans l'ancienne limite
    limb(B['ua' + S], B['fa' + S], sho, end, LEN.ua, LEN.fa, FE.up.clone().multiplyScalar(-1).addScaledVector(FE.r, 0.5 * k).addScaledVector(FE.d0, -0.25)); // prettier-ignore
  };
  if (m.armK) {
    const A = m.armK;
    A.v += (-160 * A.x - 2 * 0.5 * 12.6 * A.v) * dt;
    A.x += A.v * dt;
    if (Math.abs(A.x) + Math.abs(A.v) < 0.002) m.armK = null;
    else (A.s === 'R' ? sR : sL).add(V(0, 0.02 * A.x, 0.11 * A.x).applyQuaternion(qCh));
  }
  for (const [S, sho, k] of [
    ['R', sR, 1],
    ['L', sL, -1],
  ]) {
    const st = V(0.03 * k, 0.24, 0).applyQuaternion(qCh).add(cb);
    B['cl' + S].position.copy(st);
    qUF(sho.clone().sub(st), V(0, 0, -1).applyQuaternion(qCh), B['cl' + S].quaternion);
  }
  m.rk = mix(
    m.rk || 0,
    mode === 'ground' && !s.combat && !omni && !(s.reload > 0) ? cl((sp - 2.2) / 2.5, 0, 1) : 0,
    1 - Math.exp(-14 * dt),
  );
  // verrou : lever, tirer, pousser, revenir
  const bu = s.bolt > 0 && s.bolt < 1 ? s.bolt : 0,
    bk = bu ? sm((bu - 0.28) / 0.2) - sm((bu - 0.56) / 0.2) : 0,
    bh = bu ? sm((bu - 0.06) / 0.16) - sm((bu - 0.84) / 0.16) : 0;
  const GU = m.gun[0].userData,
    rl = s.reload > 0 ? recharge(m, 1 - s.reload, !!s.empty) : null;
  if (GU.bolt) {
    GU.bolt.position.z = GU.bolt0[1] + bk * 0.1;
    GU.bolt.rotation.z = bh * 1.05; // le levier se lève avant de tirer
  }
  // temps depuis le dernier tir : culasse, détente et pompe en dépendent
  if (m.rec > (m.recL || 0) + 0.3) m.pt = 0;
  m.recL = m.rec;
  m.pt = (m.pt ?? 9) + dt;
  // pompe : après chaque tir, la main gauche ramène le fût vers l'arrière puis le renvoie
  const pk = GU.pump ? Math.max(sm((m.pt - 0.16) / 0.12) - sm((m.pt - 0.34) / 0.14), rl?.rack || 0) : 0;
  if (GU.pump) GU.pump.position.z = pk * 0.085;
  if (GU.trig) GU.trig.position.z = 0.0045 * (1 - sm((m.pt - 0.05) / 0.08));
  const hold = (S, g, G, D, U, sho, si) => {
    qUF(U, D, g.quaternion);
    const x = V().crossVectors(D, U).normalize(),
      uu = V().crossVectors(x, D);
    qUF(uu, D, g.quaternion);
    if (!FE) qLim(m, 'g' + S, qCh, g.quaternion, 30 * dt);
    if (mode === 'roll' && m.rbk) {
      // roulade arrière : le buste bascule, l'arme ne se dresse pas avec lui
      const d = V(0, 0, -1).applyQuaternion(g.quaternion),
        e = Math.asin(cl(d.y, -1, 1)) - 0.24;
      if (e > 0) g.quaternion.premultiply(_q1.setFromAxisAngle(V().crossVectors(d, UP).normalize(), -e));
    }
    g.position.copy(G);
    const wr = GRIP.clone().applyQuaternion(g.quaternion).add(G),
      pole = dn
        .clone()
        .addScaledVector(cR, si * mix(0.65, 0.42, m.rk))
        .addScaledVector(D, -0.25 * (1 - m.rk))
        .addScaledVector(cB, 1.3 * m.rk);
    const el = mode === 'ground' && !s.combat && m.elR;
    if (el && S === 'R') pole.normalize().lerp(el.p.clone().add(p).sub(sho).normalize(), el.k);
    else if (el) pole.addScaledVector(cR, -si * 0.3 * el.k); // bras libre : coude contre le corps
    if (flat) pole.addScaledVector(cR, si * 0.5).add(V(0, 0.35, 0)); // coudes écartés, posés au sol
    if (bh && S === 'R') {
      // verrou : la main va prendre la boule du levier et la suit
      const a = bh * 1.05;
      // le poignet reste dehors et dessous : les doigts pincent la boule, rien ne touche la lunette
      wr.lerp(V(0.044 * Math.cos(a) + 0.09, 0.053 + 0.044 * Math.sin(a) - 0.057, 0.08 + bk * 0.1 + 0.051).applyQuaternion(g.quaternion).add(G), sm(bh * 1.6)); // prettier-ignore
    }
    const tgt = wr.clone();
    bras(S, sho, wr, pole);
    if (!FE) g.position.add(wr).sub(tgt);
    B['ha' + S].position.copy(wr);
    handQ(S, V(-0.05 - 0.6 * bh, 0.27 + 0.4 * bh, -1 + 0.6 * bh), V(-1, -0.2 * bh, -0.75 * bh), g.quaternion, B['ha' + S].quaternion); // paume contre la poignée, pouce dessus
    if (!FE) qLim(m, 'h' + S, B['fa' + S].quaternion, B['ha' + S].quaternion, 30 * dt);
  };
  const dR = O.dR.clone().normalize();
  /* Vue à la première personne : l'arme se place devant l'œil et les vrais bras du personnage la suivent.
     Les autres joueurs, eux, voient toujours l'animation normale. */
  m.fpw = mix(m.fpw || 0, s.fp?.on ? 1 : 0, 1 - Math.exp(-(s.fp ? 26 : 60) * dt));
  if (!s.fp) m.fpw = 0;
  const gW = W('gR'),
    uW = O.uR.clone();
  if (m.fpw > 0.002 && s.fp?.p) {
    gW.lerp(s.fp.p, m.fpw);
    dR.lerp(s.fp.d, m.fpw).normalize();
    uW.lerp(s.fp.u, m.fpw).normalize();
  }
  if (rl?.choc && !FE) {
    gW.addScaledVector(uW, 0.012 * rl.choc);
    dR.addScaledVector(uW, 0.06 * rl.choc).normalize();
  }
  hold('R', m.gun[0], gW, dR, uW, sR, 1);
  {
    const g = m.gun[0],
      u = g.userData,
      G0 = prise(m),
      grip = V(G0[0], G0[1], G0[2] + pk * 0.085).applyQuaternion(g.quaternion).add(g.position),
      rec_ = rl && !['wallclimb', 'roll', 'lroll', 'flip', 'wheel', 'mantle', 'over', 'dive', 'land'].includes(mode) ? rl : null; // en pleine figure, la recharge reste cachée par le corps
    // à la première personne : deux mains sur l'arme, sauf quand la vue demande un bras libre ou un appui
    m.f2 = mix(m.f2 ?? 1, FE && FE.two === 0 ? 0 : 1, 1 - Math.exp(-14 * dt));
    const plante = ['vault', 'mantle', 'over', 'hang', 'corner', 'barre', 'wheel'].includes(mode),
      k2 = FE ? (plante ? Math.min(m.f2, m.two) : m.f2) : m.two;
    m.rcK = mix(m.rcK || 0, rec_ ? 1 : 0, 1 - Math.exp(-(rec_ ? 22 : 14) * dt));
    if (rec_) m.rcP = rec_;
    const t = grip.lerp(FE && !plante ? FE.lh : W('lp'), 1 - k2);
    if (m.rcK > 0.01 && m.rcP) t.lerp(m.rcP.p.clone().applyQuaternion(g.quaternion).add(g.position), m.rcK);
    bras('L', sL, t, dn.clone().addScaledVector(cR, mix(-0.5, -0.12, m.rk)).addScaledVector(cB, 1.3 * m.rk));
    B.haL.position.copy(t);
    // main libre : dans le prolongement du bras ; sur l'arme : en coupe dessous, ou contre le flanc
    qUF(t.clone().sub(B.faL.position), FE ? FE.up.clone().addScaledVector(FE.r, 0.45).addScaledVector(FE.d0, -0.3) : dR.clone(), B.haL.quaternion);
    const o = m.rcK > 0.01 && m.rcP ? mix(m.short ? 1 : 0, m.rcP.o, m.rcK) : m.short ? 1 : 0,
      on = Math.max(k2, m.rcK),
      cup = handQ('L', CUP[0], CUP[1], g.quaternion, new THREE.Quaternion());
    if (o > 0.001) cup.slerp(handQ('L', WRAP[0], WRAP[1], g.quaternion, new THREE.Quaternion()), o);
    if (on > 0.01) B.haL.quaternion.slerp(cup, sm(on));
    if (!FE) qLim(m, 'hL', B.faL.quaternion, B.haL.quaternion, 26 * dt);
    /* Culasse : elle part à chaque tir et revient sur son ressort ; chargeur vide, elle reste ouverte.
       Au fusil à pompe, c'est le fût qui l'entraîne. Le chargeur suit la main qui le tient. */
    if (u.slide) u.slide.position.z = u.course * (u.pump ? pk : rl ? Math.max(rl.ouvert, rl.tire) : Math.max(cycle(m.pt), s.empty && m.pt > 0.02 ? 1 : 0));
    if (u.mag) {
      u.mag.position.set(0, ...u.mag0);
      if (u.pump) u.mag.visible = !!(rec_ && rec_.mag);
      else u.mag.visible = !rec_ || rec_.voir;
      if (rec_?.mag) u.mag.position.copy(rec_.mag);
    }
  }
  if (mode === 'roll') {
    // l'arme en main se redresse autour du poignet si un bout allait passer sous le sol
    const g = m.gun[0],
      at = GRIP.clone().applyQuaternion(g.quaternion).add(g.position);
    for (let i = 0; i < 3; i++) {
      floorGun(g, p.y);
      g.position.copy(at).sub(_lv.copy(GRIP).applyQuaternion(g.quaternion));
    }
  }
  if (m.kit) carry(m, s, dt, { p, W, B, sR, sL, cR, cB, dn, F, swing, dR });
  m.gun.forEach((g, i) => m.muzzle[i].set(0, g.userData.my, g.userData.muzzle).applyQuaternion(g.quaternion).add(g.position));
  m.gunDir.copy(dR);
}
const _q1 = new THREE.Quaternion(),
  GRIP = V(0.014, -0.046, 0.072); // poignet droit, dans le repère de l'arme
// Arme rangée : ses deux bouts restent au-dessus du sol. Elle pivote et se plaque contre le corps.
const _b1 = new THREE.Box3(),
  _b2 = new THREE.Box3(),
  _m1 = new THREE.Matrix4();
function floorGun(g, y0) {
  let b = g.userData.box;
  if (!b) {
    g.updateMatrixWorld(true);
    _b1.makeEmpty();
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      _b1.union(_b2.copy(o.geometry.boundingBox).applyMatrix4(_m1.copy(g.matrixWorld).invert().multiply(o.matrixWorld)));
    });
    b = g.userData.box = { a: _b1.min.z, b: _b1.max.z, y: [_b1.min.y, _b1.max.y], x: (_b1.max.x - _b1.min.x) / 2 };
  }
  const X = V(1, 0, 0).applyQuaternion(g.quaternion).y,
    Y = V(0, 1, 0).applyQuaternion(g.quaternion).y,
    th = Math.min(Y * b.y[0], Y * b.y[1]) - Math.abs(X) * b.x, // épaisseur sous l'axe
    A = V(0, 0, b.a).applyQuaternion(g.quaternion).add(g.position),
    Bz = V(0, 0, b.b).applyQuaternion(g.quaternion).add(g.position),
    da = y0 + 0.01 - (A.y + th),
    db = y0 + 0.01 - (Bz.y + th);
  if (da <= 0 && db <= 0) return;
  const d0 = Bz.clone().sub(A),
    len = d0.length();
  A.y += Math.max(0, da);
  Bz.y += Math.max(0, db);
  const d1 = Bz.clone().sub(A).normalize();
  g.quaternion.premultiply(_q1.setFromUnitVectors(d0.divideScalar(len), d1));
  g.position.copy(da > db ? A.addScaledVector(d1, -b.a) : Bz.addScaledVector(d1, -b.b));
}
// Place chaque arme portée, puis amène les mains dessus pendant un changement
function carry(m, s, dt, { p, B, sR, sL, cR, cB, dn, F }) {
  const C = B.chest,
    Z = {},
    act = m.gun[0],
    inC = (x, y, z) => V(x, y, z).applyQuaternion(C.quaternion).add(C.position),
    dC = (x, y, z) => V(x, y, z).applyQuaternion(C.quaternion),
    // dos rond : l'arme sanglée s'aligne sur toute la colonne, pas seulement sur le haut du buste
    bq = C.quaternion.clone().slerp(B.pelvis.quaternion, 0.5 * m.acro * sm((0.7 - V(0, 1, 0).applyQuaternion(C.quaternion).y) / 0.7)),
    dB = (x, y, z) => V(x, y, z).applyQuaternion(bq),
    foreAt = (g) => g.userData.fore ?? -0.02;
  const pose = (id, at) => {
    const g = m.guns[id][0],
      f = foreAt(g);
    if (at === 'R') return { p: act.position.clone(), q: act.quaternion.clone() };
    if (at === 'hip') {
      const T = B.thR,
        y = V(0, 1, 0).applyQuaternion(T.quaternion),
        z = V(0, 0, -1).applyQuaternion(T.quaternion);
      return { p: V(-0.118, 0.1, 0.01).applyQuaternion(T.quaternion).add(T.position), q: qUF(z, y.addScaledVector(z, -0.12)) };
    }
    if (at === 'bR') return { p: inC(0.1, 0.12, 0.178), q: qUF(dB(-0.9, 0.42, 0), dB(-0.42, -0.9, 0.05)) };
    // seule dans le dos, elle se plaque ; à deux, la seconde croise par-dessus la première
    if (at === 'bL') return { p: inC(-0.1, 0.12, mix(0.178, 0.23, (m.two2 = mix(m.two2 ?? 1, m.kit.some((x) => m.at[x] === 'bR') || m.tucked > 0.3 ? 1 : 0, 1 - Math.exp(-10 * dt))))), q: qUF(dB(0.9, 0.42, 0), dB(0.42, -0.9, 0.03)) };
    // main gauche : l'arme suit l'avant-bras, canon vers l'avant et un peu vers le bas, jamais dans le sol
    const h = B.haL.position,
      fd = h.clone().sub(B.faL.position).normalize(),
      fd0 = fd.clone(),
      low0 = h.y - p.y > 0.5 && !['dive', 'land', 'wallrun', 'vault'].includes(s.mode) ? 1 : 0, // debout : canon franchement vers le bas
      D = fd
        .multiplyScalar(low0 ? 0.22 : 0.7)
        .addScaledVector(F, low0 ? 0.95 : 0.72)
        .addScaledVector(UP, -0.2 * low0) // porté au bout du bras, presque à plat, comme un fusil qu'on trimballe
        .addScaledVector(cR, -0.12);
    if ((s.mode === 'dive' || s.mode === 'land') && s.dd) {
      // couché de côté ou sur le dos : l'arme longue traîne le long des jambes au lieu de pointer vers le ciel
      const k = sm((Math.abs(m.pth || 0) - 0.4) / 0.8);
      if (k > 0) D.lerp(V(-s.dd.x, 0.12, -s.dd.z), k);
    }
    D.normalize();
    const len = -g.userData.muzzle,
      low = p.y + 0.07 - h.y;
    m.lD = (m.lD || D.clone()).lerp(D, 1 - Math.exp(-18 * dt)).normalize();
    // ni le canon ni la crosse ne passent sous le sol : on règle la pente exacte, sans changer la direction
    const y = Math.min(Math.max(m.lD.y, cl(low / len, -1, 0.9)), cl((h.y - p.y - 0.08) / 0.32, -0.9, 1));
    if (y !== m.lD.y) {
      const k = Math.sqrt(1 - y * y) / Math.max(1e-3, Math.hypot(m.lD.x, m.lD.z));
      m.lD.set(m.lD.x * k, y, m.lD.z * k);
    }
    const top = UP.clone().addScaledVector(cR, 0.25),
      q = qUF(top.addScaledVector(m.lD, -top.dot(m.lD)), m.lD),
      hq = qLim(m, 'hL', B.faL.quaternion, qUF(fd0, m.lD.clone()), 26 * dt), // la main se referme autour de l'arme
      a = { q, p: h.clone().add(V(0, 0.046, 0).applyQuaternion(hq)).sub(V(0, -0.012, f * 0.42).applyQuaternion(q)) };
    if (!m.sw && (!s.fp || s.fp.lg) && !(s.reload > 0)) B.haL.quaternion.copy(hq);
    if (m.tucked > 0.01) {
      // les deux mains occupées : l'arme passe à plat dans le dos, croisée avec l'autre, et ne dépasse plus du corps
      const k = sm(m.tucked),
        bz = pose(id, m.kit.some((x) => m.at[x] === 'bR') ? 'bL' : 'bR');
      a.p.lerp(bz.p, k).add(dC(-0.3 * Math.sin(Math.PI * k), 0, 0)); // elle contourne le flanc au lieu de traverser le buste
      a.q.slerp(bz.q, k);
    }
    return a;
  };
  m.at = {};
  const w = m.sw;
  if (w) {
    w.t += dt;
    if (w.t >= w.T) m.sw = null;
  }
  const u = w ? cl(w.t / w.T, 0, 1) : 1;
  for (const id of m.kit) {
    const at = (m.at[id] = where(m, id)),
      to = pose(id, at);
    // armes portées dans le dos ou à la hanche : tenues par une sangle, elles ballottent avec le corps
    if ((at === 'bR' || at === 'bL' || at === 'hip') && !(m.sw && w.G[id])) {
      m.gb ||= {};
      const g = (m.gb[id] ||= {}),
        hip = at === 'hip',
        tight = 1 - 0.85 * (m.tgh = Math.max(m.acro, (m.tgh || 0) * Math.exp((-3.5 * dt) / m.kit.length))); // en pleine figure la sangle est tendue : l'arme colle au dos
      to.q = qSpring(g, to.q, hip ? 18 : 11, hip ? 0.3 : 0.24, dt, (hip ? 0.22 : 0.3) * tight).clone();
      // l'arme a du poids : elle retarde sur les pas, décolle du dos à la réception et retombe
      if (!hip) {
        if (!g.o || g.at !== at || !Number.isFinite(g.o.x + g.w.x) || (dt > 0 && g.c.distanceTo(to.p) > 1.2)) ((g.o = V()), (g.w = V()), (g.c = to.p.clone()), (g.cv = null), (g.at = at));
        if (dt > 0) {
          const cv = to.p.clone().sub(g.c).divideScalar(dt),
            ac = g.cv ? cv.clone().sub(g.cv).divideScalar(dt) : V();
          if (ac.length() > 70) ac.setLength(70);
          g.c.copy(to.p);
          g.cv = cv;
          const n = Math.min(8, Math.max(1, Math.ceil(dt * 240))),
            h = dt / n,
            K = 17;
          for (let i = 0; i < n; i++) {
            g.w.addScaledVector(g.o, -K * K * h).addScaledVector(ac, -h).multiplyScalar(Math.max(0, 1 - 2 * 0.22 * K * h));
            g.o.addScaledVector(g.w, h);
          }
          if (g.o.length() > 0.075) g.o.setLength(0.075);
        }
        const L = g.o.clone().applyQuaternion(C.quaternion.clone().invert()); // dans le repère du buste
        L.z = Math.max(L.z, -0.012); // jamais dans le dos
        L.multiplyScalar(tight);
        to.p.add(dC(L.x * 0.5, L.y * 0.55, L.z * 0.45));
        // tenue par la sangle à l'épaule : c'est le bas qui balance
        to.q.premultiply(_q1.setFromAxisAngle(dC(0, 0, 1), cl(L.x * 3.2, -0.2, 0.2))).premultiply(_q1.setFromAxisAngle(dC(1, 0, 0), -cl((L.z + Math.max(0, L.y) * 0.5) * 2.4, 0, 0.15)));
      }
    } else if (m.gb) delete m.gb[id];
    if (m.sw && w.G[id] && !s.fp) {
      const [a, b] = w.G[id],
        e = sm((u - a) / (b - a));
      if (e < 1) {
        // départ : la pose de l'ancienne place, gardée par rapport au buste
        w.rel ||= {};
        const r0 = (w.rel[id] ||= (() => {
            const L = m.lastG?.[id] || to,
              iq = C.quaternion.clone().invert();
            return { p: L.p.clone().sub(m.lastC?.p || C.position).applyQuaternion(m.lastC?.q.clone().invert() || iq), q: (m.lastC?.q.clone().invert() || iq).multiply(L.q) }; // prettier-ignore
          })()),
          from = w.old[id] === 'hip' || w.old[id] === 'bR' || w.old[id] === 'bL' ? pose(id, w.old[id]) : { p: inC(r0.p.x, r0.p.y, r0.p.z), q: C.quaternion.clone().multiply(r0.q) }, // prettier-ignore
          arc = Math.sin(Math.PI * e),
          back = at[0] === 'b' ? at : w.old[id][0] === 'b' ? w.old[id] : '';
        to.p.lerpVectors(from.p, to.p, e);
        to.q.copy(_q1.copy(from.q).slerp(to.q, e));
        if (back) to.p.add(dC((back === 'bR' ? 0.24 : -0.24) * arc, 0.14 * arc, 0));
        else if (id === WID[0]) to.p.add(dC(0.07 * arc, 0, -0.02 * arc));
      }
    }
    Z[id] = to;
  }
  for (const id in Z) {
    const g = m.guns[id][0],
      lit = m.at[id] === 'R' || m.at[id] === 'L';
    if (g.userData.lit !== lit) {
      // une arme rangée se confond avec l'ombre du corps : inutile de dessiner la sienne
      g.userData.lit = lit;
      g.traverse((o) => o.isMesh && (o.castShadow = lit));
    }
    g.position.copy(Z[id].p);
    g.quaternion.copy(Z[id].q);
    if ((m.at[id] === 'bR' || m.at[id] === 'bL' || m.at[id] === 'L') && (s.mode === 'roll' || s.mode === 'lroll' || s.mode === 'land' || s.mode === 'getup' || s.mode === 'ground')) floorGun(g, p.y);
  }
  ((m.lastG = Z), (m.lastC = { p: C.position.clone(), q: C.quaternion.clone() }));
  if (!m.sw || s.fp) return;
  // mains : posées sur l'arme qu'elles tiennent, en route entre deux
  const spot = (S, id) => {
    const g = m.guns[id][0],
      held = w.G[id] ? sm((u - w.G[id][0]) / (w.G[id][1] - w.G[id][0])) : 1,
      l = m.at[id] === 'L' ? held : w.old[id] === 'L' ? 1 - held : 0;
    return (S === 'R' ? GRIP.clone() : V(mix(-0.05, -0.01, l), mix(0, -0.012, l), foreAt(g) * mix(1, 0.42, l)))
      .applyQuaternion(g.quaternion)
      .add(g.position);
  };
  for (const [S, L, sho, si] of [
    ['R', w.R, sR, 1],
    ['L', w.L, sL, -1],
  ]) {
    let k = 0;
    while (k < L.length - 1 && u >= L[k + 1][0]) k++;
    if (!L[k][2]) continue;
    const t = spot(S, L[k][2]),
      N = L[k + 1];
    let on = L[k][2];
    if (N && u > L[k][1]) {
      const e = sm((u - L[k][1]) / (N[0] - L[k][1]));
      t.lerp(spot(S, N[2]), e);
      t.add(dC(si * 0.1 * Math.sin(Math.PI * e), 0, 0));
      if (e > 0.5) on = N[2];
    }
    const g = m.guns[on][0],
      D = V(0, 0, -1).applyQuaternion(g.quaternion),
      behind = t.clone().sub(C.position).dot(cB) > 0.05, // main dans le dos : le coude se lève
      pole = behind ? UP.clone().addScaledVector(cR, si * 0.9) : dn.clone().addScaledVector(cR, si * 0.6).addScaledVector(cB, 0.3); // prettier-ignore
    limbS(m, 'e' + S, C.quaternion, dt, 18, B['ua' + S], B['fa' + S], sho, t, LEN.ua, LEN.fa, pole);
    B['ha' + S].position.copy(t);
    qUF(t.clone().sub(B['fa' + S].position), S === 'R' ? V(0, 1, 0).applyQuaternion(g.quaternion) : D, B['ha' + S].quaternion);
    qLim(m, 'h' + S, B['fa' + S].quaternion, B['ha' + S].quaternion, 26 * dt);
  }
}
/* Volumes touchés par les balles : des capsules calées sur la pose réelle, au plus près du mannequin.
   Chaque entrée : [centre, rayon, zone, bout A, bout B]. */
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
/* Impact de balle : le corps encaisse là où il est touché.
   Tête rejetée, épaule chassée en arrière, genou qui plie, ou buste poussé ; la colonne transmet le choc. */
export function flinch(m, d, k = 1, part = 'body') {
  m.hs = Math.max(m.hs || 0, (part === 'head' ? 0.07 : 0.045) * Math.min(1.3, k));
  m.fvx += d.x * 5 * k * (part === 'leg' ? 0.4 : 1);
  m.fvz += d.z * 5 * k * (part === 'leg' ? 0.4 : 1);
  const ax = V(d.z, 0, -d.x); // axe qui fait basculer le haut du corps dans le sens de la balle
  if (ax.lengthSq() < 1e-6) return;
  ax.normalize();
  const kick = (o, w) => o?.v && o.v.addScaledVector(ax, w * k);
  if (part === 'head') {
    kick(m.jHd, 9);
    kick(m.jCh, 2.5);
  } else if (part === 'arm') {
    // l'épaule la plus exposée part en arrière
    const R = m.b.chest ? V(1, 0, 0).applyQuaternion(m.b.chest.quaternion) : V(1, 0, 0),
      sd = R.dot(d) < 0 ? 'R' : 'L';
    m.armK = { s: sd, v: 10 * k, x: 0 };
    kick(m.jCh, 2);
  } else if (part === 'leg') {
    m.landV = (m.landV || 0) + 6 * k; // le genou cède un instant
    kick(m.jSp, 1.5);
  } else {
    kick(m.jSp, 3);
    kick(m.jCh, 4.5);
    kick(m.jHd, 2.5);
  }
}
// plomb dans la tête sans tuer : la tête part en arrière, le buste suit
export function knock(m, d) {
  flinch(m, d, 1.3, 'head');
  m.kn = 0.5;
  m.hs = 0.035;
  m.fvx += d.x * 5;
  m.fvz += d.z * 5;
  const ax = V(d.z, 0, -d.x);
  if (ax.lengthSq() < 1e-6) return;
  ax.normalize();
  m.jHd?.v?.addScaledVector(ax, 13);
  m.jCh?.v?.addScaledVector(ax, 8);
  m.jSp?.v?.addScaledVector(ax, 4);
  m.armK = { s: Math.random() < 0.5 ? 'R' : 'L', v: 9, x: 0 }; // l'arme décroche
}
export { V, qUF, wrap, cl, mix, sm, fwd, rgt, yawOf };
