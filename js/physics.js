// Jolt : corps désarticulés, caisses et tonneaux. Le personnage vivant n'en dépend pas,
// son déplacement reste calculé à part pour pouvoir être rejoué à l'identique par un serveur.
import * as THREE from 'three';
import { LEN } from './man.js';
import { groundAt } from './level.js';
let J = null,
  jolt,
  sys,
  bi,
  kin,
  kinId;
const dyn = [],
  rags = [];
export const ready = () => !!J;
// petits réservoirs d'objets réutilisés : Jolt web ne libère rien tout seul
const ring = { r: [], v: [], q: [] },
  ix = { r: 0, v: 0, q: 0 };
const take = (k, mk, ...a) => {
  const i = (ix[k] = (ix[k] + 1) % 24),
    o = ring[k][i] || (ring[k][i] = mk());
  o.Set(...a);
  return o;
};
const rv = (v) => take('r', () => new J.RVec3(0, 0, 0), v.x, v.y, v.z),
  jv = (v) => take('v', () => new J.Vec3(0, 0, 0), v.x, v.y, v.z),
  jq = (q) => take('q', () => new J.Quat(0, 0, 0, 1), q.x, q.y, q.z, q.w),
  NQ = { x: 0, y: 0, z: 0, w: 1 };
export async function init(url, boxes) {
  const mod = await import(url);
  J = await mod.default();
  const st = new J.JoltSettings();
  st.mMaxWorkerThreads = 0;
  const pf = new J.ObjectLayerPairFilterTable(3);
  pf.EnableCollision(0, 1);
  pf.EnableCollision(1, 1);
  pf.EnableCollision(1, 2);
  const bp = new J.BroadPhaseLayerInterfaceTable(3, 2),
    L0 = new J.BroadPhaseLayer(0),
    L1 = new J.BroadPhaseLayer(1);
  bp.MapObjectToBroadPhaseLayer(0, L0);
  bp.MapObjectToBroadPhaseLayer(1, L1);
  bp.MapObjectToBroadPhaseLayer(2, L1);
  st.mObjectLayerPairFilter = pf;
  st.mBroadPhaseLayerInterface = bp;
  st.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pf, 3);
  jolt = new J.JoltInterface(st);
  J.destroy(st);
  sys = jolt.GetPhysicsSystem();
  bi = sys.GetBodyInterface();
  sys.SetGravity(new J.Vec3(0, -14, 0));
  setStatic(boxes);
  kin = body(new J.CapsuleShape(0.5, 0.34), { x: 0, y: -50, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, J.EMotionType_Kinematic, 2);
  kinId = kin.GetID();
}
let fixed = [];
export function setStatic(boxes) {
  if (!J) return;
  for (const b of fixed) {
    bi.RemoveBody(b.GetID());
    bi.DestroyBody(b.GetID());
  }
  fixed = boxes.map((b) =>
    body(
      new J.BoxShape(
        jv({ x: (b.x2 - b.x1) / 2, y: (b.y2 - b.y1) / 2, z: (b.z2 - b.z1) / 2 }),
        Math.min(0.02, (b.x2 - b.x1) / 4, (b.z2 - b.z1) / 4, (b.y2 - b.y1) / 4),
      ),
      { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2, z: (b.z1 + b.z2) / 2 },
      { x: 0, y: 0, z: 0, w: 1 },
      J.EMotionType_Static,
      0,
    ),
  );
}
function body(shape, p, q, type, layer, o = {}) {
  const c = new J.BodyCreationSettings(shape, rv(p), jq(q), type, layer);
  c.mFriction = o.f ?? 0.6;
  c.mRestitution = o.r ?? 0.1;
  if (o.ld) c.mLinearDamping = o.ld;
  if (o.ad) c.mAngularDamping = o.ad;
  if (o.mass) {
    c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
    c.mMassPropertiesOverride.mMass = o.mass;
  }
  if (o.group) c.mCollisionGroup = o.group;
  const b = bi.CreateBody(c);
  J.destroy(c);
  bi.AddBody(b.GetID(), type === J.EMotionType_Static ? J.EActivation_DontActivate : J.EActivation_Activate);
  return b;
}
export function prop(mesh, half, mass, round) {
  if (!J) return;
  const s = round ? new J.CylinderShape(half.y, half.x, 0.03) : new J.BoxShape(jv(half), 0.03);
  const b = body(s, mesh.position, mesh.quaternion, J.EMotionType_Dynamic, 1, { mass, f: 0.7, r: 0.15 });
  const o = { mesh, b, half, home: mesh.position.clone(), hq: mesh.quaternion.clone() };
  dyn.push(o);
  return o;
}
export function resetProps() {
  for (const o of dyn) {
    bi.SetPositionAndRotation(o.b.GetID(), rv(o.home), jq(o.hq), J.EActivation_Activate);
    bi.SetLinearAndAngularVelocity(o.b.GetID(), new J.Vec3(0, 0, 0), new J.Vec3(0, 0, 0));
  }
}
// caisses retirées du jeu en multijoueur : elles ne sont pas synchronisées entre joueurs
export function hideProps(test, on) {
  for (const o of dyn)
    if (test(o.home)) {
      o.mesh.visible = !on;
      const id = o.b.GetID();
      bi.SetPositionAndRotation(id, rv(on ? { x: o.home.x, y: -60, z: o.home.z } : o.home), jq(o.hq), J.EActivation_Activate);
      bi.SetLinearAndAngularVelocity(id, jv({ x: 0, y: 0, z: 0 }), jv({ x: 0, y: 0, z: 0 }));
      if (on) bi.DeactivateBody(id);
    }
}
export function push(o, dir, at, k) {
  if (!J) return;
  const id = o.b.GetID();
  bi.ActivateBody(id);
  bi.AddImpulse(id, jv({ x: dir.x * k, y: dir.y * k + k * 0.15, z: dir.z * k }), rv(at));
}
// rayon contre les caisses, dans leur repère
const _m = new THREE.Matrix4(),
  _o = new THREE.Vector3(),
  _d = new THREE.Vector3();
export function rayProps(o, d, max) {
  let best = null,
    t = max;
  for (const q of dyn) {
    q.mesh.updateMatrixWorld();
    _m.copy(q.mesh.matrixWorld).invert();
    _o.set(o.x, o.y, o.z).applyMatrix4(_m);
    _d.set(d.x, d.y, d.z).transformDirection(_m);
    let a = 0,
      c = t,
      ok = true;
    for (const k of ['x', 'y', 'z']) {
      const h = q.half[k];
      if (Math.abs(_d[k]) < 1e-9) {
        if (Math.abs(_o[k]) > h) {
          ok = false;
          break;
        }
        continue;
      }
      let t1 = (-h - _o[k]) / _d[k],
        t2 = (h - _o[k]) / _d[k];
      if (t1 > t2) [t1, t2] = [t2, t1];
      a = Math.max(a, t1);
      c = Math.min(c, t2);
      if (a > c) {
        ok = false;
        break;
      }
    }
    if (ok && a < t) {
      t = a;
      best = { t, o: q };
    }
  }
  return best;
}
// --- ragdoll : 11 corps, articulations à cône limité
const RB = [
  ['pelvis', LEN.pelvis, 0.13, null, 14],
  ['chest', LEN.chest, 0.16, 'pelvis', 22, 0.5, 0.4],
  ['head', LEN.head, 0.11, 'chest', 5, 0.6, 0.5],
  ['uaL', LEN.ua, 0.055, 'chest', 2.5, 1.4, 0.8],
  ['uaR', LEN.ua, 0.055, 'chest', 2.5, 1.4, 0.8],
  ['faL', LEN.fa + 0.08, 0.045, 'uaL', 2, 1.2, 0.3],
  ['faR', LEN.fa + 0.08, 0.045, 'uaR', 2, 1.2, 0.3],
  ['thL', LEN.th, 0.08, 'pelvis', 8, 1.0, 0.4],
  ['thR', LEN.th, 0.08, 'pelvis', 8, 1.0, 0.4],
  ['shL', LEN.sh, 0.06, 'thL', 4, 1.1, 0.15],
  ['shR', LEN.sh, 0.06, 'thR', 4, 1.1, 0.15],
];
let gid = 1;
export function ragdoll(m, vel, dir, part, k = 1) {
  if (!J) return false;
  const n = RB.length,
    ft = new J.GroupFilterTable(n),
    bx = {};
  RB.forEach((r, i) => (bx[r[0]] = i));
  const dis = (a, b) => ft.DisableCollision(Math.min(bx[a], bx[b]), Math.max(bx[a], bx[b]));
  for (const r of RB) if (r[3]) dis(r[0], r[3]);
  for (const [a, b] of [
    ['thL', 'thR'],
    ['uaL', 'uaR'],
    ['uaL', 'pelvis'],
    ['uaR', 'pelvis'],
    ['thL', 'chest'],
    ['thR', 'chest'],
    ['uaL', 'head'],
    ['uaR', 'head'],
    ['faL', 'chest'],
    ['faR', 'chest'],
    ['faL', 'pelvis'],
    ['faR', 'pelvis'],
    ['shL', 'shR'],
  ])
    dis(a, b);
  const g = gid++,
    R = { m, bodies: [], cons: [], t: 0 },
    off = new THREE.Vector3();
  for (const [name, len, r, , mass] of RB) {
    const b = m.b[name];
    off
      .set(0, len / 2, 0)
      .applyQuaternion(b.quaternion)
      .add(b.position);
    if (off.y < r + 0.02) off.y = Math.max(off.y, r + 0.02);
    const grp = new J.CollisionGroup(ft, g, bx[name]);
    const o = body(new J.CapsuleShape(Math.max(0.02, len / 2 - r * 0.6), r), off, b.quaternion, J.EMotionType_Dynamic, 1, {
      mass,
      group: grp,
      f: 0.8,
      r: 0.02,
      ld: 0.05,
      ad: 0.35,
    });
    R.bodies.push([name, len, o]);
  }
  for (const [name, , , par, mass, cone, tw] of RB)
    if (par) {
      const b = m.b[name],
        s = new J.SwingTwistConstraintSettings();
      const at = name === 'chest' ? b.position.clone().lerp(m.b.spine.position, 0.5) : b.position,
        ax = new THREE.Vector3(0, 1, 0).applyQuaternion(b.quaternion),
        pl = new THREE.Vector3(1, 0, 0).applyQuaternion(b.quaternion);
      s.mSpace = J.EConstraintSpace_WorldSpace;
      s.mPosition1 = s.mPosition2 = rv(at);
      s.mTwistAxis1 = s.mTwistAxis2 = jv(ax);
      s.mPlaneAxis1 = s.mPlaneAxis2 = jv(pl);
      s.mNormalHalfConeAngle = s.mPlaneHalfConeAngle = cone;
      s.mTwistMinAngle = -tw;
      s.mTwistMaxAngle = tw;
      s.mMaxFrictionTorque = 2.5;
      const c = s.Create(R.bodies[bx[par]][2], R.bodies[bx[name]][2]);
      sys.AddConstraint(c);
      R.cons.push(c);
      try {
        const sc = J.castObject(c, J.SwingTwistConstraint);
        if (sc?.SetMaxFrictionTorque) (R.stiff ||= []).push([sc, mass, name]);
      } catch (e) {}
      J.destroy(s);
    }
  const tgt = part === 'head' ? 'head' : part === 'leg' ? 'thR' : 'chest',
    hb = R.bodies[bx[tgt]][2];
  // la mort se lit en deux temps : le corps encaisse, figé une fraction de seconde, puis part sous l'impact
  for (const [, , o] of R.bodies) bi.SetLinearVelocity(o.GetID(), jv({ x: 0, y: 0, z: 0 }));
  R.hold = (part === 'head' ? 0.075 : 0.055) * Math.min(1.3, k);
  const slowBody = Math.hypot(vel.x, vel.z) < 3.2;
  R.buckle = part === 'leg' || (part !== 'head' && slowBody && (k < 1 || (k === 1 && Math.random() < 0.4)));
  const v0 = { x: vel.x, y: vel.y, z: vel.z },
    B = 105 * k,
    imp = (w, up = 0) => jv({ x: dir.x * B * w, y: dir.y * B * w + up, z: dir.z * B * w }),
    // l'impact emporte le haut du corps, le bassin suit, les jambes restent : le corps part en arrière au lieu de s'affaisser
    share = part === 'head' ? [['head', 0.38, 6], ['chest', 0.5, 14], ['pelvis', 0.25, 0]] : part === 'leg'
      ? [['thR', 0.5, 0], ['shR', 0.4, 4], ['pelvis', 0.12, -22], ['chest', -0.38, -10]] // la jambe se dérobe, le buste part vers l'avant
      : R.buckle
        ? [['chest', 0.3, -8], ['pelvis', -0.22, -34], ['shL', 0.16, 0], ['shR', 0.16, 0]] // les genoux lâchent, le corps s'effondre sur place
        : [['chest', 1, 18], ['pelvis', 0.55, 4], ['head', 0.12, 0]];
  /* Le corps réagit à l'endroit touché : une main se porte à la blessure, l'autre part vers le sol pour amortir la chute.
     Une balle en tête coupe tout : rien ne se protège. Un tir léger sur un corps presque immobile fait céder les genoux. */
  if (part !== 'head') {
    const on = part === 'leg' ? 'thR' : 'chest',
      w = R.bodies[bx[on]][2],
      q = w.GetRotation(),
      loc = new THREE.Vector3(-dir.x, 0, -dir.z)
        .multiplyScalar(on === 'chest' ? 0.17 : 0.1)
        .applyQuaternion(new THREE.Quaternion(q.GetX(), q.GetY(), q.GetZ(), q.GetW()).invert());
    if (part === 'leg') loc.y += 0.05;
    R.hands = { hurt: R.bodies[bx.faL], save: R.bodies[bx.faR], w, loc, chest: R.bodies[bx.chest][2] };
  }
  R.go = () => {
    for (const [, , o] of R.bodies) bi.SetLinearVelocity(o.GetID(), jv(v0));
    for (const [n, w, up] of share) bi.AddImpulse(R.bodies[bx[n]][2].GetID(), imp(w, up));
  };
  // liens rigides pour les pièces sans corps
  const rel = (c, p) => ({
    c: m.b[c] || c,
    p: m.b[p],
    x: (m.b[c] || c).position.clone().sub(m.b[p].position).applyQuaternion(m.b[p].quaternion.clone().invert()),
    q: m.b[p].quaternion
      .clone()
      .invert()
      .multiply((m.b[c] || c).quaternion),
  });
  R.rel = [
    rel('haL', 'faL'),
    rel('haR', 'faR'),
    rel('ftL', 'shL'),
    rel('ftR', 'shR'),
    // os de détail : ils suivent leur voisin
    rel('neck', 'chest'),
    rel('clL', 'chest'),
    rel('clR', 'chest'),
    rel('toL', 'ftL'),
    rel('toR', 'ftR'),
    ...(m.kit
      ? m.kit.map((id) => rel(m.guns[id][0], { R: 'faR', L: 'faL', hip: 'thR' }[m.at?.[id]] || 'chest'))
      : m.gun.map((g, i) => rel(g, i ? 'faL' : 'faR'))),
  ];
  m.rag = R;
  rags.push(R);
  return true;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _r = new THREE.Quaternion();
// une main tirée vers un point : force musculaire bornée, reprise par le buste
function reach(R, [, len, o], to, f, dt) {
  const p = o.GetPosition(),
    q = o.GetRotation(),
    v = bi.GetLinearVelocity(o.GetID()),
    vx = v.GetX(),
    vy = v.GetY(),
    vz = v.GetZ();
  _a.set(0, len / 2, 0).applyQuaternion(_r.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()));
  _b.set(to.x - p.GetX() - _a.x, to.y - p.GetY() - _a.y, to.z - p.GetZ() - _a.z);
  const c = bi.GetLinearVelocity(R.hands.chest.GetID()),
    cx = c.GetX(),
    cy = c.GetY(),
    cz = c.GetZ();
  _b.multiplyScalar(11).clampLength(0, 6);
  _b.set(_b.x + cx - vx, _b.y + cy - vy, _b.z + cz - vz).multiplyScalar(3.4 * f * Math.min(1, 16 * dt));
  bi.AddImpulse(o.GetID(), jv(_b));
  bi.AddImpulse(R.hands.chest.GetID(), jv(_b.multiplyScalar(-0.8)));
}
const _w = new THREE.Vector3();
function guard(R, dt) {
  const h = R.hands,
    p = h.w.GetPosition(),
    q = h.w.GetRotation(),
    f = Math.min(1, (R.t - R.hold) / 0.12) * Math.min(1, (1.5 - R.t) / 0.5);
  if (f <= 0) return;
  _w.copy(h.loc).applyQuaternion(_r.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()));
  _w.set(_w.x + p.GetX(), _w.y + p.GetY(), _w.z + p.GetZ());
  reach(R, h.hurt, _w, f, dt);
  const c = h.chest.GetPosition(),
    cx = c.GetX(),
    cy = c.GetY(),
    cz = c.GetZ(),
    v = bi.GetLinearVelocity(h.chest.GetID()),
    vx = v.GetX(),
    vy = v.GetY(),
    vz = v.GetZ(),
    gy = groundAt(cx, cz, cy),
    sp = Math.hypot(vx, vz) || 1;
  // encore debout : le bras libre part sur le côté chercher l'équilibre ; puis il descend amortir la chute
  if (vy > -1.1 && cy - gy > 0.95 && R.t < 0.7) reach(R, h.save, _w.set(cx + (vz / sp) * 0.6, cy + 0.22, cz - (vx / sp) * 0.6), f * 0.7, dt);
  else if (vy < -0.5 && cy - gy < 1.35) reach(R, h.save, _w.set(cx + (vx / sp) * 0.42, gy + 0.05, cz + (vz / sp) * 0.42), f, dt);
}
export function unrag(m) {
  const R = m.rag;
  if (!R) return;
  m.rag = null;
  m.key = '';
  const i = rags.indexOf(R);
  if (i >= 0) rags.splice(i, 1);
  for (const c of R.cons) sys.RemoveConstraint(c);
  for (const [, , b] of R.bodies) {
    bi.RemoveBody(b.GetID());
    bi.DestroyBody(b.GetID());
  }
}
const _v = new THREE.Vector3(),
  _q = new THREE.Quaternion();
const kp = { x: 0, y: -50, z: 0 };
export function step(dt, p, h) {
  if (!J || dt <= 0) return;
  const far = Math.hypot(p.x - kp.x, p.y - kp.y, p.z - kp.z) > 1.5;
  Object.assign(kp, p);
  if (far) bi.SetPosition(kinId, rv({ x: p.x, y: p.y + 0.84, z: p.z }), J.EActivation_Activate);
  else bi.MoveKinematic(kinId, rv({ x: p.x, y: p.y + Math.max(0.84, h / 2), z: p.z }), jq(NQ), Math.max(dt, 0.004));
  jolt.Step(Math.min(dt, 0.04), dt > 0.02 ? 2 : 1);
  for (const o of dyn) {
    const a = o.b.GetPosition(),
      q = o.b.GetRotation();
    o.mesh.position.set(a.GetX(), a.GetY(), a.GetZ());
    o.mesh.quaternion.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
  }
  for (const R of rags) {
    R.t += dt;
    if (R.go && R.t >= R.hold) {
      R.go();
      R.go = null;
    }
    // les articulations tiennent encore un instant puis lâchent
    if (R.stiff && R.t < 1.2)
      for (const [c, ms, n] of R.stiff) {
        const leg = R.buckle && (n[0] === 't' || n[0] === 's'),
          arm = R.hands && (n[0] === 'u' || n[0] === 'f');
        c.SetMaxFrictionTorque(2.5 + ms * (leg ? 0.5 : arm ? 1 : 4) * Math.max(0, 1 - R.t / 0.9) ** 2);
      }
    if (R.hands && !R.go && R.t < 1.5) guard(R, dt);
    for (const [n, len, b] of R.bodies) {
      const a = b.GetPosition(),
        q = b.GetRotation(),
        g = R.m.b[n];
      g.quaternion.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
      g.position.set(a.GetX(), a.GetY(), a.GetZ()).sub(_v.set(0, len / 2, 0).applyQuaternion(g.quaternion));
    }
    const B = R.m.b;
    B.spine.quaternion.copy(B.pelvis.quaternion).slerp(B.chest.quaternion, 0.5);
    B.spine.position.copy(_v.set(0, 0.1, 0).applyQuaternion(B.pelvis.quaternion).add(B.pelvis.position));
    for (const r of R.rel) {
      r.c.position.copy(r.x).applyQuaternion(r.p.quaternion).add(r.p.position);
      r.c.quaternion.copy(r.p.quaternion).multiply(r.q);
    }
  }
}
