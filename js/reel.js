/* Film de fin de match, rejoué en 3D : en Élimination, le dernier kill de chaque manche ; dans les autres modes, le kill of the game.
   Les joueurs sont reposés d'après ce que le réseau a donné sur le moment (voir « film » dans net.js) ; ici, on monte :
   plan d'approche, plan d'épaule du tireur, ralenti sur l'impact, le tout calé sur une musique faite par le jeu. */
import * as THREE from 'three';
import { V, wrap, cl, mix, sm, poseMan } from './man.js';
import { WEAPONS } from './config.js';
const BAR = 2.5, // une mesure à 96 à la minute ; l'impact tombe toujours sur le premier temps d'une mesure
  HIT = BAR;
const len = (fin) => (fin ? 3 : 2) * BAR;
export const reelTime = (n) => (n > 0 ? BAR + (n - 1) * len() + len(true) + 1 : 0);
/* Vitesse du temps au fil du plan : normale, puis très lente autour de l'impact, puis elle remonte. */
const speed = (w, fin) => {
  const s = fin ? 0.13 : 0.17,
    e = fin ? 4.9 : 3.4;
  return w < 2.32 ? mix(1, s, sm((w - 2.1) / 0.22)) : mix(s, fin ? 0.75 : 1, sm((w - e) / 0.5));
};
const TAB = [false, true].map((fin) => {
  const a = [0];
  for (let i = 0; i < 8 * 240; i++) a.push(a[i] + speed(i / 240, fin) / 240);
  const z = a[HIT * 240];
  return a.map((x) => x - z);
});
// secondes de jeu par rapport à l'impact, à l'instant w du plan
const when = (w, fin) => {
  const T = TAB[+!!fin],
    q = cl(w, 0, 7.99) * 240,
    i = Math.floor(q);
  return T[i] + (T[i + 1] - T[i]) * (q - i);
};
const FIGN = { dive: 'en plongeon', wallrun: 'en course au mur', slide: 'en glissade', vault: 'par-dessus l’obstacle', wheel: 'en roue', flip: 'en salto', hang: 'suspendu', corner: 'en corner swing', barre: 'à la barre', lroll: 'en roulade', roll: 'en roulade', over: 'par-dessus le mur', walljump: 'en wall jump', wallclimb: 'en grimpe', mantle: 'en montant', land: 'au sol', air: 'en l’air', cover: 'à couvert' }; // prettier-ignore

export function createReel(E) {
  const { $, N, Fx, S, A, Ph, ray, cam } = E,
    R = { on: false, slow: 0 },
    cast = new Map(),
    box = $('#film'),
    q = (s) => box.querySelector(s);
  let list = [],
    i = -1,
    w = 0,
    x = 0,
    c = null,
    W = {},
    sh = [],
    segs = [],
    seg = null,
    done = false,
    kind = '',
    cutIn = false,
    hidden = false,
    aimK = 0,
    Y = { y: 0, t: 0 }, // où regarde le tireur
    age = 0,
    stopMus = null;
  // --- positions enregistrées
  const pos = (id, s) => {
    const B = W[id].B,
      T = c.tk + s * 1000;
    let k = B.length - 1;
    while (k > 0 && B[k].t > T) k--;
    const a = B[k],
      b = B[k + 1] || a,
      u = b === a ? 0 : cl((T - a.t) / (b.t - a.t), 0, 1);
    return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), z: mix(a.z, b.z, u), h: a.h, yaw: a.yaw + wrap(b.yaw - a.yaw) * u, pitch: mix(a.pitch, b.pitch, u), vx: a.vx, vz: a.vz, mode: a.mode, scoped: a.scoped };
  };
  const chest = (p) => V(p.x, p.y + Math.max(0.35, p.h * 0.7), p.z);
  // part du chemin libre entre un sujet et l'endroit voulu pour la caméra
  const clear = (a, b) => {
    const d = b.clone().sub(a),
      l = d.length() || 1;
    return Math.min(1, Math.max(0, ray(a, d.divideScalar(l), l + 0.3).t - 0.25) / l);
  };
  const reach = (a, b) => a.clone().lerp(b, Math.max(0.12, clear(a, b)));
  const around = (o, az, dist, up) => V(o.x - Math.sin(az) * dist, o.y + up, o.z - Math.cos(az) * dist);

  /* Le film suit la vue du match : par les yeux du tireur en FPS, dans son viseur en ADS, par-dessus l'épaule en TPS.
     À la lunette, on regarde dedans, comme lui. En groupe « au choix », chacun retrouve sa propre vue. */
  const vue = () => (N.M.vu && N.M.vu !== 'libre' ? N.M.vu : E.vue());
  const HOLD = 0.55; // vu par ses yeux, on reste un instant sur la touche avant de changer de plan
  function lookFrom(dt) {
    const was = kind,
      p = pos(c.by, Math.min(x, 0.02)),
      u = W[c.by].b,
      v = vue(),
      from = v === 'fps' ? 0 : 1.2;
    if (w < from || w > HIT + HOLD || !u.on || !u.alive) kind = '';
    else if (p.scoped) kind = 'lunette';
    else if (hidden) kind = ''; // de ses yeux, un mur cacherait la victime : on reste à l'épaule
    else if (v === 'fps') kind = 'yeux';
    else if (v === 'ads' && u.s?.combat && c.w >= 0 && !WEAPONS[c.w].scope && !['roll', 'lroll', 'mantle', 'over', 'wheel', 'flip', 'wallclimb'].includes(p.mode)) kind = 'yeux';
    else kind = '';
    const first = kind !== was;
    if (!kind) return first;
    if (first) aimK = 0;
    aimK += ((u.s?.combat && c.w >= 0 && !WEAPONS[c.w].scope && x > -0.9 ? 1 : 0) - aimK) * (1 - Math.exp(-14 * dt));
    // sa visée, ramenée en douceur sur la victime juste avant le coup
    const o = !first && u.s?.fp?.eye ? u.s.fp.eye : V(p.x, p.y + Math.max(0.5, p.h - 0.15), p.z),
      t = done ? Y.at : (Y.at = target()),
      dx = t.x - o.x,
      dz = t.z - o.z,
      k = sm((w - 1.4) / 0.8);
    Y.y = p.yaw + wrap(Math.atan2(-dx, -dz) - p.yaw) * k;
    Y.t = mix(p.pitch, Math.atan2(t.y - 0.02 - o.y, Math.hypot(dx, dz)), k);
    return first;
  }

  // --- les plans d'une élimination
  function plan() {
    const { by, victim } = c,
      odd = i % 2,
      K = [0, 0.6, 1.2].map((t) => pos(by, when(t, c.fin))),
      kz = pos(by, 0),
      vz = pos(victim, 0),
      kd = Math.atan2(-(kz.x - vz.x), -(kz.z - vz.z)), // de la victime vers le tireur
      dist = Math.hypot(kz.x - vz.x, kz.z - vz.z),
      best = (L) => L.sort((a, b) => b.n - a.n)[0];
    // 1. approche : la caméra accompagne, ou attend le tireur au bord du chemin
    const go = Math.hypot(K[2].x - K[0].x, K[2].z - K[0].z);
    const near = best(
      [35, -35, 60, -60, 90, -90, 140, -140].map((d) => {
        const az = K[1].yaw + (d * Math.PI) / 180;
        return { az, n: Math.min(...K.map((k) => clear(chest(k), around(chest(k), az, 3.1, -0.1)))) - Math.abs(Math.abs(d) - 50) / 900 + (d > 0 === !!odd ? 0.03 : 0) };
      }),
    );
    const post = best(
      [25, -25, 50, -50, 80, -80, 120, -120].flatMap((d) =>
        [-0.55, 1.2].map((up) => {
          const az = Math.atan2(-(K[2].x - K[0].x), -(K[2].z - K[0].z)) + (d * Math.PI) / 180,
            at = around(chest(K[1]), az, 4.4, up);
          return { at, n: Math.min(...K.map((k) => clear(chest(k), at))) };
        }),
      ),
    );
    const tripod = go > 3.5 && post.n >= 0.99 && (odd || near.n < 0.7);
    segs = [
      {
        a: 0,
        f(o, t) {
          const p = chest(pos(by, x)),
            lead = pos(by, x + 0.12);
          if (tripod) o.at.copy(post.at);
          else o.at.copy(reach(p, around(p, near.az + (t - 0.6) * 0.22 * (odd ? 1 : -1), 3.1, -0.1)));
          o.to.set(lead.x, p.y + 0.12, lead.z);
          o.fov = tripod ? 50 - t * 5 : 46;
          o.soft = 14;
        },
      },
      // 2. par-dessus l'épaule du tireur
      {
        a: 1.2,
        f(o, t, dt, first) {
          const p = pos(by, x),
            k = first ? 1 : 1 - Math.exp(-16 * dt);
          o.yaw = first ? p.yaw : o.yaw + wrap(p.yaw - o.yaw) * k;
          o.pitch = first ? p.pitch : mix(o.pitch, p.pitch, k);
          const e = V(p.x, p.y + Math.max(0.55, p.h - 0.14), p.z),
            d = V(-Math.sin(o.yaw) * Math.cos(o.pitch), Math.sin(o.pitch), -Math.cos(o.yaw) * Math.cos(o.pitch)),
            r = V(Math.cos(o.yaw), 0, -Math.sin(o.yaw)),
            u = sm(t / 1.2),
            from = ([sd, up]) => {
              const s = reach(e, e.clone().addScaledVector(r, sd));
              return reach(s, s.clone().addScaledVector(d, -mix(2.6, 2, u)).add(V(0, up, 0)));
            };
          // dos au mur : on passe par l'autre épaule, ou au-dessus, plutôt que de coller au corps
          if (first) o.ep = best([[0.62, 0.12], [-0.62, 0.12], [0.7, 0.75], [-0.7, 0.75], [1.1, 0.2], [-1.1, 0.2]].map((q, k) => ({ q, n: Math.min(1.9, from(q).distanceTo(e)) - k * 0.06 }))).q; // prettier-ignore
          o.at.copy(from(o.ep));
          // la visée, ramenée sur la cible à l'approche de l'impact
          const v = chest(pos(victim, Math.min(x, 0)));
          o.to.copy(o.at).addScaledVector(d, Math.max(4, dist)).lerp(v, sm((t - 0.5) / 0.7) * 0.85);
          const zoom = cl((Math.atan2(2.4, dist) * 2 * 180) / Math.PI, 17, 50);
          o.fov = mix(60, mix(52, zoom, dist > 14 ? 0.8 : 0.35), sm((t - 0.35) / 0.85));
          o.soft = 0;
        },
      },
    ];
    // 3. l'impact : au plus près de la victime, le tireur en face quand le terrain le permet
    const vp = chest(vz),
      kp = chest(kz),
      turn = (c.fin ? 0.5 : 0.24) * (odd ? 1 : -1),
      floor = vz.y + 0.35,
      // vue franche : la tête, le bassin et la place où il va tomber, au début comme à la fin du plan
      frank = (az, up) => {
        let n = 1;
        for (const t of [0, 1.3]) {
          const at = around(vp, az + t * turn, 2.9, up);
          for (const [y, s] of [[0.35, 0], [-0.1, 0.35], [-0.1, -0.35], [-0.75, 0]]) // prettier-ignore
            n = Math.min(n, clear(V(vp.x + Math.cos(az) * s, Math.max(floor, vp.y + y), vp.z - Math.sin(az) * s), at));
        }
        return n;
      },
      hit = best(
        [160, -160, 130, -130, 100, -100, 60, -60, 180, 30, -30].flatMap((d) =>
          [-0.25, 1.1].map((up) => {
            const az = kd + (d * Math.PI) / 180;
            return { az, up, n: frank(az, up) + (clear(around(vp, az, 2.9, up), kp) > 0.98 ? 0.3 : 0) - (d === 180 ? 0.15 : 0) - (up > 0 ? 0.12 : 0) + (d > 0 === !!odd ? 0.04 : 0) };
          }),
        ),
      );
    const eyes = V(kz.x, kz.y + Math.max(0.5, kz.h - 0.15), kz.z);
    hidden = Math.max(clear(eyes, vp), clear(eyes, V(vp.x, vz.y + vz.h - 0.15, vp.z))) < 0.96;
    const seesIt = clear(kp, vp) > 0.97,
      zoomed = seesIt && (hit.n < 0.6 || (!c.fin && i % 3 === 2)); // une fois sur trois, ou faute de place, on reste derrière le tireur
    if (zoomed)
      segs.push({
        a: HIT,
        f(o, t, dt, first) {
          const v = body(victim);
          if (first && t > 0.1) {
            // on sort de ses yeux : la caméra recule derrière lui
            const b = vp.clone().sub(eyes).setY(0).normalize();
            o.at.copy(reach(eyes, eyes.clone().addScaledVector(b, -2.1).add(V(-b.z * 0.75, 0.3, b.x * 0.75))));
            o.to.copy(v);
          }
          o.to.lerp(v, 0.12);
          o.fov = cl((Math.atan2(mix(1.9, 2.6, sm(t / 2)), Math.max(2, dist)) * 2 * 180) / Math.PI, 8, 44);
          o.soft = 0;
        },
      });
    else
      segs.push({
        a: HIT,
        f(o, t) {
          const v = body(victim),
            far = mix(2.5, 3.3, sm(t / 2.4));
          o.at.copy(around(vp, hit.az + t * turn, far, hit.up + mix(-0.05, 0.4, sm(t / 2))));
          o.at.y = Math.max(o.at.y, vz.y + 0.22);
          // il tombe : la caméra se place d'après le corps, qui ne passe donc jamais derrière un mur
          const from = vp.clone().lerp(v, sm(t / 0.9));
          from.y = Math.max(from.y, floor);
          o.at.copy(reach(from, o.at));
          o.to.copy(v).lerp(kp, dist > 3 ? 0.06 : 0.12).y += 0.1;
          o.fov = mix(44, 50, sm(t / 2));
          o.soft = 9;
        },
      });
    if (c.fin) {
      // 4. dernier plan du match : le vainqueur, de face, en contre-plongée
      const L = [0.8, 1.6, 2.3].map((t) => pos(by, t)),
        z = best(
          [20, -20, 45, -45, 75, -75, 110, -110].map((d) => {
            const az = L[1].yaw + (d * Math.PI) / 180;
            return { az, n: Math.min(...L.map((k) => clear(chest(k), around(chest(k), az, 2.7, -0.5)))) - Math.abs(d) / 900 };
          }),
        );
      segs.push({
        a: 4.9,
        f(o, t) {
          const p = chest(pos(by, x));
          o.at.copy(reach(p, around(p, z.az + t * 0.13, mix(3.1, 2.3, sm(t / 2.6)), -0.5)));
          o.at.y = Math.max(o.at.y, pos(by, x).y + 0.25);
          o.to.set(p.x, p.y + 0.14, p.z);
          o.fov = 42;
          o.soft = 10;
        },
      });
    }
  }
  const body = (id) => {
    const p = W[id].b.m.b.chest.position;
    return V(p.x, p.y, p.z);
  };

  // --- texte
  const flash = (k, al = 0.75) => {
    const f = q('.fl');
    f.style.setProperty('--al', al);
    f.style.animation = 'none';
    f.offsetWidth;
    f.style.animation = 'reelfl ' + k + 's ease-out';
  };
  const side = (id) => (c.who[id].team === N.team ? 'ally' : 'foe');
  function titles() {
    const b = c.best;
    q('.a b').textContent = b ? 'Kill of the game' : c.fin ? 'Dernière manche' : 'Manche ' + (c.sc[0] + c.sc[1]);
    q('.a span').textContent = b ? b.s + ' / 100' : c.sc[N.team] + ' – ' + c.sc[1 - N.team];
    q('.by').textContent = c.who[c.by].name;
    q('.by').className = 'by ' + side(c.by);
    q('.vi').textContent = c.who[c.victim].name;
    q('.vi').className = 'vi ' + side(c.victim);
    const k = pos(c.by, -0.05),
      v = pos(c.victim, 0),
      d = Math.round(Math.hypot(k.x - v.x, k.y - v.y, k.z - v.z)),
      f = FIGN[(b && b.f) || k.mode];
    q('.how').textContent = [c.w < 0 ? 'Coup de crosse' : WEAPONS[c.w].name, c.w >= 0 && WEAPONS[c.w].scope ? (c.v === 2 ? 'quickscope' : (c.v ?? k.scoped) ? '' : 'au jugé') : '', c.part === 'head' && c.w >= 0 ? 'en pleine tête' : '', f || '', d > 7 ? 'à ' + d + ' m' : '', b && b.hp < 80 ? b.hp + ' PV restants' : ''].filter(Boolean).join(' · ');
  }

  // --- enchaînement
  function next() {
    if (++i >= list.length) return R.stop();
    c = { ...list[i], fin: i === list.length - 1 };
    w = 0;
    done = false;
    kind = '';
    seg = null;
    sh = [];
    R.slow = 0;
    Fx.clearBeams();
    for (const b of cast.values()) {
      Ph.unrag(b.m);
      b.m.root.visible = false;
      b.on = false;
      b.tr?.update(b.m.b.haL.position, b.m.b.haR.position, false, 1);
    }
    W = {};
    c.tk = c.T;
    for (const id in c.who) {
      const o = c.who[id],
        B = N.unpack(o.B);
      // revenu en jeu juste avant : on ne garde que ce qui suit son retour, sinon le film le croit encore à terre
      let z = B.length - 1;
      while (z >= 0 && !(B[z].t < c.T && B[z].mode === 'dead')) z--;
      if (z >= 0 && B[z + 1]?.t < c.T) B.splice(0, z + 1);
      if (B.length < 2) continue;
      let b = cast.get(id);
      if (!b) cast.set(id, (b = E.actor(id)));
      W[id] = { r: { id, name: o.name, sk: o.sk, gs: o.gs, team: o.team }, B, b };
    }
    if (!W[c.by] || !W[c.victim]) return next();
    // la balle met un instant à arriver : l'impact, pas le tir, tombe sur le temps
    if (c.w >= 0) {
      const a = pos(c.by, 0),
        v = pos(c.victim, 0);
      c.tk += (Math.hypot(a.x - v.x, a.y - v.y, a.z - v.z) / WEAPONS[c.w].speed) * 1000;
    }
    x = when(0, c.fin);
    // quelques instants joués d'avance : les corps sont déjà dans leur mouvement quand le plan s'ouvre
    for (const id in W) {
      const { b } = W[id];
      E.rise(b);
      b.on = true;
      b.boltT = b.melT = 9;
      b.mel = false;
      for (let k = 14; k >= 0; k--) actor(id, x - k / 30, 1 / 30, true);
    }
    plan();
    titles();
    box.dataset.k = c.fin ? 'fin' : 'clip';
    box.classList.remove('hit');
    if (i || age > 0.3) flash(0.35);
    stopMus?.();
    stopMus = A.music?.((ac, to) => score(ac, to, i, c.fin));
  }
  function actor(id, s, sd, mute) {
    const { r, B, b } = W[id];
    if (!b.on || !b.alive) return;
    N.show(r, b, B, c.tk + s * 1000, 0, true);
    if (b.gone && !(id === c.victim && !done)) {
      // déjà au sol avant le plan : on ne le montre pas ; tué pendant, il tombe
      if (mute) ((b.on = false), (b.m.root.visible = false));
      else E.fall(b);
      return;
    }
    const o = b.boltT;
    b.pdt = sd;
    b.boltT += sd;
    b.melT += sd / E.MEL;
    const we = WEAPONS[b.wi];
    if (we?.bolt) {
      b.s.bolt = b.boltT / E.BOLT;
      if (!mute && o < 0.3 && b.boltT >= 0.3) E.ejecte(b.m, 'sniper', b.v);
    }
    b.s.mel = b.melT;
    if (id === c.by && !mute && kind) {
      b.s.fp = E.eye(b, Y.y, Y.t, aimK, sd, cutIn);
      b.s.combat = true;
      b.lun = kind === 'lunette';
    } else b.eyes = 0;
    if (sd > 0 || b.s.fp) poseMan(b.m, b.s, Math.max(sd, 1e-4));
    if (mute) return;
    E.lod(b.m, (b.m.root.visible ? cam.position.distanceTo(V(b.p.x, b.p.y, b.p.z)) * cam.fov : 0) / 70);
    E.moveSnd(b);
    E.vidange(b.m, b.v);
    b.tr ||= Fx.trail(E.scene);
    b.tr.update(b.m.b.haL.position, b.m.b.haR.position, E.swift(b.st) && Math.hypot(b.v.x, b.v.z) > 5, sd);
  }
  const target = () => {
    if (W[c.victim].b.m.rag) return Y.at || body(c.victim);
    const v = W[c.victim],
      p = c.part === 'head' ? v.b.m.b.head.position : v.b.m.b.chest.position;
    return V(p.x, p.y + 0.1, p.z);
  };
  function shoot(o) {
    const u = W[o.id];
    if (!u?.b.on || !u.b.alive) return;
    const kill = c.w >= 0 && o.id === c.by && Math.abs(o.t - c.T) < 1,
      m = u.b.m.muzzle[0],
      d = kill ? target().sub(m).normalize() : V(o.x, o.y, o.z),
      n = sh.length;
    E.remoteShot(u.b, o.w, d, sh);
    if (kill) for (let k = n; k < sh.length; k++) sh[k].kill = target().distanceTo(m);
  }
  function bullets(sd) {
    for (let k = sh.length - 1; k >= 0; k--) {
      const s = sh[k],
        L = s.v * sd;
      s.life -= sd;
      if (!s.beam) s.beam = Fx.beam(s.p.clone(), s.p, s.c, s.wp.scope ? 0.03 : 0.02, { l: s.wp.scope ? 0.7 : 0.28, al: 0.9, px: s.wp.scope ? 2.6 : 1.7, tb: 0.85 });
      if (s.kill != null) {
        s.gone = Math.min(s.kill, s.gone + L);
        s.p.addScaledVector(s.d, Math.min(L, Math.max(0, s.kill - s.gone + L)));
        s.beam.b.copy(s.p);
        continue; // elle s'arrête sur la victime, au premier temps
      }
      const h = ray(s.p, s.d, L);
      s.p.addScaledVector(s.d, Math.min(L, h.t));
      s.gone += Math.min(L, h.t);
      if (s.gone < 160) s.beam.b.copy(s.p);
      if (h.box && h.t < L) {
        E.impact(s.p, h.box, s.wid);
        sh.splice(k, 1);
      } else if (s.life <= 0) sh.splice(k, 1);
    }
  }
  function kill() {
    Y.at = target();
    const v = W[c.victim].b,
      k = W[c.by].b,
      d = target().sub(chest({ ...k.p, h: k.h })).normalize(),
      e = target();
    sh = sh.filter((s) => s.kill == null);
    v.hitD = d;
    v.hitP = c.part;
    v.hitW = c.w < 0 ? 'pistolet' : WEAPONS[c.w].id;
    done = true;
    E.fall(v);
    Fx.burst(e, 12, c.part === 'head' ? '#fff0c8' : '#f0a070', 2.6);
    E.heard(e, () => (c.part === 'head' ? S.head() : S.hit()));
    E.punch();
    flash(0.28);
    box.classList.add('hit');
  }

  R.start = (clips) => {
    list = clips.slice();
    if (!list.length) return;
    R.on = true;
    i = -1;
    w = age = 0;
    c = seg = null;
    sh = [];
    W = {};
    box.hidden = false;
    box.dataset.k = 'intro';
    box.classList.remove('hit');
    document.body.classList.add('film');
    q('.t b').textContent = list[0].best ? 'Kill of the game' : list.length > 1 ? 'Les dernières éliminations' : 'La dernière élimination';
    q('.t span').textContent = E.place() + ' · ' + N.resume();
    flash(0.5);
    stopMus = A.music?.((ac, to) => score(ac, to, -1));
  };
  R.stop = () => {
    if (!R.on) return;
    R.on = false;
    R.slow = 0;
    stopMus?.(0.6);
    stopMus = null;
    A.setRate(1);
    Fx.clearBeams();
    for (const b of cast.values()) E.drop(b);
    cast.clear();
    W = {};
    box.hidden = true;
    E.lun(false);
    document.body.classList.remove('film', 'lun');
    E.back();
  };
  R.next = () => (i < list.length - 1 ? next() : R.stop());
  R.step = (dt) => {
    if (!R.on) return;
    w += dt;
    age += dt;
    q('.go').textContent = E.hint(list.length > 1);
    if (i < 0) {
      Fx.update(dt, dt, sh);
      if (w >= BAR) next();
      return;
    }
    if (w >= len(c.fin)) {
      next();
      if (!R.on || i < 0) return;
    }
    const x1 = when(w, c.fin),
      sd = Math.max(0, x1 - x),
      x0 = x,
      v = speed(w, c.fin);
    x = x1;
    R.slow = 1 - v;
    cutIn = lookFrom(dt);
    A.setRate(mix(0.5, 1, v));
    for (const id in W) actor(id, x, sd);
    for (const o of c.shots) {
      const t = (o.t - c.tk) / 1000;
      if (t > x0 && t <= x) shoot(o);
    }
    bullets(sd);
    if (!done && x >= 0) kill();
    Ph.step(sd, { x: 0, y: -40, z: 0 }, 1.8);
    Fx.update(sd, dt, sh);
    q('.bar i').style.transform = 'scaleX(' + (i + w / len(c.fin)) / list.length + ')';
  };
  const O = { at: V(), to: V(), sAt: V(), sTo: V(), fov: 50, yaw: 0, pitch: 0, soft: 0 };
  R.cam = (dt) => {
    if (i < 0 || !segs.length) {
      cam.rotation.y += dt * 0.05;
      cam.updateMatrixWorld();
      return;
    }
    const by = W[c.by]?.b;
    if (by) E.skin(by, !!kind);
    document.body.classList.toggle('lun', kind === 'lunette');
    E.lun(kind === 'lunette');
    if (kind && by?.s?.fp) {
      // par ses yeux : la caméra et l'arme bougent ensemble
      if (cutIn && w > 0.1) flash(0.14, 0.3);
      seg = null;
      cam.position.copy(by.s.fp.eye);
      cam.rotation.set(Y.t, Y.y, 0, 'YXZ');
      const [hip, ads] = E.fov(by.wi),
        f = kind === 'lunette' ? WEAPONS[3].scope : mix(hip, ads, aimK);
      cam.fov = cutIn || kind === 'lunette' ? f : cam.fov + (f - cam.fov) * (1 - Math.exp(-14 * dt));
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      for (const id in W) if (W[id].b.on) W[id].b.m.root.visible = id !== c.by || kind === 'yeux';
      E.sun(V(cam.position.x - Math.sin(Y.y) * 8, 0, cam.position.z - Math.cos(Y.y) * 8));
      return;
    }
    const g = segs.filter((s) => w >= s.a).at(-1),
      first = g !== seg;
    if (first && (seg ? g.a !== HIT : w > 0.1)) flash(0.14, 0.3);
    seg = g;
    g.f(O, w - g.a, dt, first);
    const k = first || !O.soft ? 1 : 1 - Math.exp(-O.soft * dt);
    O.sAt.lerp(O.at, k);
    O.sTo.lerp(O.to, k);
    cam.position.copy(O.sAt);
    // caméra tenue à la main, à peine
    const t = age;
    cam.lookAt(O.sTo.x + Math.sin(t * 1.3) * 0.012, O.sTo.y + Math.sin(t * 1.9 + 1) * 0.01, O.sTo.z);
    cam.rotateZ((i % 2 ? 1 : -1) * (g.a === HIT ? 0.07 : 0.025));
    cam.fov = first ? O.fov : cam.fov + (O.fov - cam.fov) * (1 - Math.exp(-12 * dt));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // un corps collé à l'objectif ne bouche pas l'image
    for (const id in W) {
      const b = W[id].b;
      if (b.on) b.m.root.visible = Math.hypot(b.m.b.chest.position.x - cam.position.x, b.m.b.chest.position.y - cam.position.y, b.m.b.chest.position.z - cam.position.z) > (id === c.by ? 0.6 : 0.9);
    }
    E.sun(O.sTo);
  };
  if (window.__TEST) R._ = () => ({ i, w, x, c, W, cast, segs, seg, sh, done });
  return R;
}

/* ---------- musique ----------
   Une boucle originale à 96 à la minute, entièrement fabriquée : une mesure qui monte, puis la chute sur l'impact.
   n : numéro du plan, -1 pour le titre. */
const f0 = (m) => 440 * 2 ** ((m - 69) / 12);
const ROOT = [33, 29, 36, 31], // la, fa, do, sol
  CH = [[0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 14], [0, 4, 7, 10]]; // prettier-ignore
let noiseB = null;
function score(ac, to, n, fin) {
  const g0 = ac.createGain(),
    t0 = ac.currentTime + 0.03,
    B = BAR / 4;
  g0.gain.value = 1;
  g0.connect(to);
  if (!noiseB || noiseB.sampleRate !== ac.sampleRate) {
    noiseB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseB.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
  }
  const env = (t, a, g, d) => {
    const e = ac.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    e.connect(g0);
    return e;
  };
  const filt = (ty, f, Q, out) => {
    const q = ac.createBiquadFilter();
    q.type = ty;
    q.frequency.value = f;
    q.Q.value = Q;
    q.connect(out);
    return q;
  };
  const osc = (ty, f, t, d, out, det = 0) => {
    const o = ac.createOscillator();
    o.type = ty;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = det;
    o.connect(out);
    o.start(t);
    o.stop(t + d);
    return o;
  };
  const noise = (t, d, out) => {
    const s = ac.createBufferSource();
    s.buffer = noiseB;
    s.loop = true;
    s.connect(out);
    s.start(t, Math.random());
    s.stop(t + d);
  };
  const kick = (b, g = 0.85) => {
    const t = t0 + b * B,
      o = osc('sine', 150, t, 0.4, env(t, 0.002, g, 0.32));
    o.frequency.exponentialRampToValueAtTime(44, t + 0.09);
  };
  const clap = (b, g = 0.34) => {
    const t = t0 + b * B;
    noise(t, 0.25, filt('bandpass', 1700, 0.8, env(t, 0.001, g, 0.19)));
    noise(t + 0.012, 0.2, filt('bandpass', 2600, 1, env(t + 0.012, 0.001, g * 0.6, 0.12)));
  };
  const hat = (b, g = 0.1, d = 0.04) => {
    const t = t0 + b * B;
    noise(t, d + 0.05, filt('highpass', 7800, 0.7, env(t, 0.001, g, d)));
  };
  const sub = (b, m, d, g = 0.6) => {
    const t = t0 + b * B,
      o = osc('sine', f0(m) * 2.2, t, d + 0.1, env(t, 0.004, g, d));
    o.frequency.exponentialRampToValueAtTime(f0(m), t + 0.09);
    osc('triangle', f0(m + 12), t, d + 0.1, env(t, 0.004, g * 0.22, d * 0.7));
  };
  const chord = (b, k, d, g = 0.075, f = 2400) => {
    const t = t0 + b * B,
      q = filt('lowpass', f, 0.8, env(t, 0.008, g, d));
    q.frequency.exponentialRampToValueAtTime(420, t + d);
    for (const m of CH[k]) for (const u of [-9, 8]) osc('sawtooth', f0(ROOT[k] + 24 + m), t, d + 0.1, q, u);
  };
  const pluck = (b, m, g = 0.06) => {
    const t = t0 + b * B,
      q = filt('lowpass', 3200, 2, env(t, 0.002, g, 0.2));
    q.frequency.exponentialRampToValueAtTime(500, t + 0.2);
    osc('square', f0(m), t, 0.3, q);
  };
  const k = ((n % 4) + 4) % 4,
    top = [0, 7, 12, 7, 15, 12, 7, 12];
  if (n < 0) {
    chord(0, 0, 2.4, 0.09, 1500);
    sub(0, 33, 2.2, 0.55);
    kick(0);
    for (let s = 0; s < 8; s++) pluck(2 + s / 4, 57 + top[s], 0.03 + s * 0.005);
    clap(3.5, 0.2);
    clap(3.75, 0.26);
  } else {
    // la montée
    for (let s = 0; s < 8; s++) {
      const t = t0 + (s * B) / 2,
        q = filt('lowpass', 240 + s * 130, 5, env(t, 0.004, 0.36, 0.2));
      osc('sawtooth', f0(ROOT[k] + 12), t, 0.3, q);
      osc('sine', f0(ROOT[k] + 12), t, 0.25, env(t, 0.004, 0.26, 0.17));
    }
    kick(0, 0.7);
    kick(2, 0.7);
    clap(1, 0.24);
    clap(3, 0.24);
    for (let s = 0; s < 15; s++) hat(s / 4, 0.03 + s * 0.004);
    for (let s = 0; s < 8; s++) pluck(s / 2, ROOT[k] + 36 + top[(s + n) % 8], 0.075);
    for (let s = 0; s < 5; s++) clap(3.25 + s / 8, 0.06 + s * 0.035);
    const rt = t0 + B * 1.5,
      rq = filt('bandpass', 400, 1.4, g0),
      rg = ac.createGain();
    rg.connect(rq);
    rg.gain.setValueAtTime(0.0001, rt);
    rg.gain.exponentialRampToValueAtTime(0.24, t0 + B * 3.85);
    rg.gain.linearRampToValueAtTime(0, t0 + B * 3.9); // un souffle de silence juste avant
    rq.frequency.setValueAtTime(400, rt);
    rq.frequency.exponentialRampToValueAtTime(6500, t0 + B * 3.85);
    noise(rt, B * 2.5, rg);
    // la chute, sur l'impact
    kick(4, 1);
    sub(4, ROOT[k], 1.7, 0.75);
    noise(t0 + BAR, 1.6, filt('highpass', 4200, 0.5, env(t0 + BAR, 0.002, 0.17, 1.4)));
    chord(4, k, 1.5, 0.1);
    chord(5.5, k, 0.35, 0.07);
    clap(6, 0.4);
    kick(6.75, 0.8);
    chord(7, k, 0.5, 0.07);
    for (let s = 0; s < 6; s++) hat(5 + s / 2, 0.09);
    if (fin) {
      const z = 0;
      kick(8, 1);
      sub(8, ROOT[z], 2.3, 0.75);
      chord(8, z, 2.4, 0.11, 3200);
      clap(10, 0.3);
      for (let s = 0; s < 12; s++) pluck(8 + s / 4, 57 + top[s % 8], 0.05 - s * 0.003);
    }
  }
  return (d = 0.12) => {
    const t = ac.currentTime;
    g0.gain.setTargetAtTime(0, t, d / 3);
    setTimeout(() => g0.disconnect(), d * 1000 + 400);
  };
}
