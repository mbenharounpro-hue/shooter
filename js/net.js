/* Multijoueur en direct, sans serveur de jeu.
   - La liaison vient de claude.ai (« room ») ou, ailleurs, de p2p.js ; les deux s'utilisent pareil.
   - Tout passe par la « présence » : un objet par joueur, renvoyé en entier ~30 fois/s.
     Les événements (tirs, impacts, morts) y sont gardés quelques instants avec un numéro : rien ne se perd si un envoi saute.
   - Chacun calcule son personnage et ses tirs. Le tireur décide de l'impact, la victime applique ses dégâts.
   - L'hôte (le plus ancien joueur présent) tient équipes, manches et scores ; s'il part, le suivant reprend l'état.
   Les données reçues viennent d'autres joueurs : elles sont vérifiées et bornées avant usage. */
import { WEAPONS } from './config.js';
export const MODES = {
  elim: { n: 'Élimination', d: 'Une vie par manche, premier à 5', target: 5, time: 100 },
  tdm: { n: 'Mêlée par équipe', d: 'Retour en 3 s, premier à 25', target: 25, time: 420 },
};
const MD = ['ground', 'cover', 'dive', 'land', 'getup', 'slide', 'roll', 'vault', 'mantle', 'wallrun', 'air', 'dead', 'lroll'],
  PARTS = ['arm', 'leg', 'belly', 'body', 'head'],
  DELAY = 110,
  STALE = 6000,
  MAX = 10;
const r2 = (v) => Math.round(v * 100) / 100,
  r3 = (v) => Math.round(v * 1000) / 1000,
  num = (v, a, b, d = 0) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clean = (s, n = 16) =>
    String(s ?? '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '')
      .trim()
      .slice(0, n);
const SPAWN = [0, -6, 5, -12, 12];

export function createNet(g) {
  const N = {
    on: false,
    code: '',
    team: 0,
    frozen: false,
    name: clean(g.store.get('pseudo', '')) || 'Joueur ' + (10 + Math.floor(Math.random() * 89)),
    M: null,
    host: false,
    status: '',
  };
  let lobby = null,
    room = null,
    recs = new Map(),
    me = null,
    j0 = 0,
    ev = [],
    fv = [],
    seq = 1,
    out = new Map(),
    lastSend = 0,
    lastM = 0,
    clock = 0,
    seenRound = 0,
    seenPh = '',
    deadRound = 0,
    spec = 0,
    mode0 = 'elim';
  const fresh = (r, t = performance.now()) => t - r.seen < STALE;
  const M0 = () => ({ e: 0, ph: 'wait', n: 0, left: 0, sc: [0, 0], tm: {}, st: {}, pl: [], mode: mode0, w: -1 });

  // ---------- connexion ----------
  N.init = async () => {
    const use = window.claude?.use;
    N.status = 'wait';
    N.direct = !use;
    g.ui();
    try {
      if (use)
        lobby = await use('room'); // page claude.ai, peut prendre une minute
      else if (window.RTCPeerConnection && window.crypto?.subtle) lobby = (await import('./p2p.js')).createDirect();
    } catch {
      lobby = null;
    }
    if (!lobby) {
      N.status = 'off';
      return g.ui();
    }
    N.status = 'ok';
    lobby.onPeers(
      () => g.ui(),
      (e) => {
        N.status = e.code === 'not_granted' || e.code === 'revoked' ? 'refused' : 'off';
        if (N.on) N.leave();
        g.ui();
      },
    );
    lobby.onConnection?.((c) => {
      N.linked = c;
      g.ui();
    });
    g.ui();
  };
  // parties ouvertes, lues dans la présence du salon commun
  N.games = () => {
    const G = new Map();
    for (const p of lobby?.peers?.() || []) {
      const c = p.presence?.g;
      if (p.sameTab || typeof c !== 'string' || !/^[a-z]{4}$/.test(c)) continue;
      const o = G.get(c) || { code: c, mode: MODES[p.presence.k] ? p.presence.k : 'elim', who: [] };
      o.who.push(clean(p.presence.n) || 'Joueur');
      G.set(c, o);
    }
    return [...G.values()];
  };
  N.setName = (v) => {
    N.name = clean(v) || N.name;
    g.store.set('pseudo', N.name);
    if (N.on) send({ n: N.name });
  };
  const send = (p) => room?.presence(p).catch(() => {});
  N.join = async (code, mode) => {
    code = String(code || '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    if (code.length !== 4) return 'Le code fait quatre lettres.';
    if (!lobby) return 'Le multijoueur n’est pas disponible ici.';
    if (N.on) {
      N.leave();
      if (N.direct) await new Promise((s) => setTimeout(s, 400));
    }
    let r;
    try {
      r = await lobby.join('tps-' + code);
    } catch (e) {
      return e.code === 'not_permitted'
        ? 'Ton accès à cette page ne permet pas de rejoindre une partie.'
        : 'Connexion impossible, réessaie dans un instant.';
    }
    if (N.direct && !mode) {
      // il faut trouver au moins un joueur de la partie
      for (let k = 0; k < 100 && !r.peers().some((p) => !p.sameTab); k++) await new Promise((s) => setTimeout(s, 250));
      if (!r.peers().some((p) => !p.sameTab)) {
        r.leave();
        return lobby.trouble()
          ? 'Partie trouvée, mais un des deux réseaux bloque la connexion directe. Essaie une autre connexion, par exemple un partage de téléphone.'
          : 'Personne trouvé avec ce code. Vérifie-le, et que la page de ton ami est toujours ouverte.';
      }
    }
    await new Promise((s) => setTimeout(s, 700));
    if (r.peers().filter((p) => !p.sameTab && p.kind !== 'agent' && p.presence?.j).length >= MAX) {
      r.leave();
      return 'Cette partie est pleine (10 joueurs).';
    }
    room = r;
    mode0 = MODES[mode] ? mode : N.games().find((o) => o.code === code)?.mode || 'elim';
    recs = new Map();
    ev = [];
    fv = [];
    out.clear();
    seq = Math.floor((Date.now() - 1.7e12) / 100);
    me = null;
    j0 = Infinity; // compte comme joueur une fois entré dans l'arène
    N.ready = false;
    N.want = null;
    clock = performance.now();
    seenRound = deadRound = 0;
    seenPh = '';
    N.M = M0();
    N.host = false;
    N.frozen = false;
    N.team = 0;
    N.code = code;
    N.on = true;
    g.enter();
    r.onPeers(
      () => {},
      () => {
        if (room !== r) return;
        N.leave();
        g.lost('La connexion à la partie a été perdue.');
      },
    );
    send({ n: N.name, j: null, e: [], f: [], s: null, m: null, wt: null });
    lobby.presence({ g: code, n: N.name, k: mode0 }).catch(() => {});
    g.ui();
    return '';
  };
  N.link = () => location.origin + location.pathname + '?partie=' + N.code;
  N.enter = () => {
    if (!N.on || N.ready) return;
    N.ready = true;
    j0 = Date.now();
    send({ j: j0 });
  };
  N.create = (mode) => {
    const a = 'abcdefghjkmnprstuvwxyz';
    return N.join(Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join(''), mode);
  };
  N.leave = () => {
    if (!N.on) return;
    N.on = false;
    N.frozen = false;
    for (const r of recs.values()) if (r.bot) g.delBot(r.bot);
    recs.clear();
    room?.leave?.().catch?.(() => {});
    room = null;
    lobby?.presence({ g: null }).catch(() => {});
    g.exit();
    g.ui();
  };
  N.wishTeam = () => {
    N.want = 1 - N.team;
    send({ wt: N.want });
    g.feed('Changement demandé, appliqué si les équipes restent équilibrées');
  };

  // ---------- envoi ----------
  const enc = () => {
    const P = g.P,
      q = g.snap(),
      dead = P.st === 'dead',
      c = !dead && q.mode === 'cover' ? q.cover : null,
      n = c ? c.n : q.n || { x: 0, z: 0 },
      pl = q.plant || { x: 0, y: 0, z: 0 };
    const fl =
      (q.combat ? 1 : 0) |
      (q.blind ? 2 : 0) |
      (P.g ? 4 : 0) |
      (c?.low ? 8 : 0) |
      (c ? 16 : 0) |
      (P.bt > 0 ? 32 : 0) |
      (P.caught ? 64 : 0) |
      (P.sh > 0 ? 128 : 0) |
      (P.near ? 256 : 0) |
      (P.out ? 512 : 0);
    return [
      Math.round(performance.now()),
      r3(P.p.x),
      r3(P.p.y),
      r3(P.p.z),
      r2(P.v.x),
      r2(P.v.y),
      r2(P.v.z),
      r3(g.yaw()),
      r3(g.pitch()),
      dead ? 11 : Math.max(0, MD.indexOf(q.mode)),
      fl,
      Math.round(P.hp),
      P.w,
      r2(P.h),
      r2(q.crouch || 0),
      r2(P.dd.x),
      r2(P.dd.z),
      n.x,
      n.z,
      q.side || 1,
      r2(q.prog || 0),
      r2(q.lean || 0),
      q.cs || 1,
      r2(q.reload || 0),
      r2(pl.x),
      r2(pl.y),
      r2(pl.z),
      r2(q.rel || 1),
      c ? r2(c.d) : 0,
      c ? r2(c.top) : 0,
      c ? r2(c.hi) : 0,
      c ? r2(c.lo) : 0,
      r2(P.t),
      r3(g.body()),
    ];
  };
  const dec = (a) => {
    if (!Array.isArray(a) || a.length < 34 || !a.every(Number.isFinite)) return null;
    const f = a[10];
    return {
      t: a[0],
      x: num(a[1], -22, 22),
      y: num(a[2], -1, 9),
      z: num(a[3], 15, 51, 33),
      vx: num(a[4], -20, 20),
      vy: num(a[5], -25, 25),
      vz: num(a[6], -20, 20),
      yaw: wrap(a[7]),
      pitch: num(a[8], -1.3, 1.3),
      mode: MD[a[9]] || 'ground',
      combat: !!(f & 1),
      blind: !!(f & 2),
      g: !!(f & 4),
      low: !!(f & 8),
      cov: !!(f & 16),
      bt: !!(f & 32),
      caught: !!(f & 64),
      sh: f & 128 ? 1 : -1,
      near: !!(f & 256),
      out: !!(f & 512),
      hp: num(a[11], 0, 100),
      w: WEAPONS[a[12]] ? a[12] : 0,
      h: num(a[13], 0.4, 1.9, 1.8),
      crouch: num(a[14], 0, 1),
      ddx: num(a[15], -1, 1),
      ddz: num(a[16], -1, 1, -1),
      nx: num(a[17], -1, 1),
      nz: num(a[18], -1, 1),
      side: a[19] < 0 ? -1 : 1,
      prog: num(a[20], 0, 1),
      lean: num(a[21], -1, 1),
      cs: a[22] < 0 ? -1 : 1,
      rel: num(a[23], 0, 1),
      px: num(a[24], -60, 80),
      py: num(a[25], -2, 12),
      pz: num(a[26], -60, 60),
      lr: num(a[27], 0.3, 2.3, 1),
      d: num(a[28], 0, 1.2, 0.32),
      top: num(a[29], 0, 9, 1.2),
      hi: num(a[30], 0, 60),
      lo: num(a[31], 0, 60),
      st: num(a[32], 0, 99),
      by: wrap(a[33]),
    };
  };
  const push = (L, n, a) => {
    L.push([seq++, ...a]);
    while (L.length > n) L.shift();
  };
  N.shot = (w, d) => N.on && push(fv, 5, ['f', w, r3(d.x), r3(d.y), r3(d.z)]);
  N.hit = (peer, d, part, w, dir) => {
    const k = PARTS.indexOf(part),
      o = out.get(peer) || { d: 0, k: -1, w, x: dir.x, z: dir.z };
    o.d += d;
    if (k > o.k) o.k = k;
    out.set(peer, o);
  };
  N.died = (by, part) => {
    deadRound = N.M.n;
    spec = 0;
    push(ev, 10, ['d', by || '', Math.max(0, PARTS.indexOf(part))]);
    onDeath(me, by || '', part || 'body');
  };
  N.fight = () => N.on && (N.M.ph === 'play' || N.M.ph === 'wait');

  // ---------- réception ----------
  const nameOf = (id) => (id === me ? N.name : recs.get(id)?.name || 'Un joueur');
  const onDeath = (victim, by, part) => {
    const M = N.M,
      head = part === 'head';
    if (by === me) g.killed(recs.get(victim)?.bot, head);
    else if (victim !== me)
      g.feed((by ? nameOf(by) + ' a eu ' : '') + nameOf(victim) + (head ? ' · tête' : ''), M.tm[victim] === N.team ? 'bad' : '');
    if (N.host && M.ph === 'play' && victim) {
      (M.st[victim] ||= [0, 0])[1]++;
      if (by && by !== victim && M.tm[by] !== M.tm[victim]) {
        (M.st[by] ||= [0, 0])[0]++;
        if (M.mode === 'tdm') M.sc[M.tm[by]]++;
      }
      lastM = 0;
    }
  };
  function readMatch(m, from) {
    if (
      !m ||
      typeof m !== 'object' ||
      !MODES[m.mode] ||
      !['wait', 'count', 'play', 'end', 'over'].includes(m.ph) ||
      !Array.isArray(m.sc)
    )
      return;
    const M = N.M;
    if (!(m.e > M.e || (m.e === M.e && from === N.hostId && !N.host))) return;
    const tm = {},
      st = {};
    for (const k of Object.keys(m.tm || {}).slice(0, 24)) tm[k] = m.tm[k] ? 1 : 0;
    for (const k of Object.keys(m.st || {}).slice(0, 24)) st[k] = [num(m.st[k]?.[0], 0, 999), num(m.st[k]?.[1], 0, 999)];
    N.M = {
      e: num(m.e, 0, 1e6),
      ph: m.ph,
      n: num(m.n, 0, 1e6),
      left: num(m.left, 0, 999),
      sc: [num(m.sc[0], 0, 999), num(m.sc[1], 0, 999)],
      tm,
      st,
      pl: (Array.isArray(m.pl) ? m.pl : []).slice(0, MAX).map(String),
      mode: m.mode,
      w: num(m.w, -1, 1, -1),
    };
  }
  function read(t) {
    const here = new Set();
    for (const p of room.peers()) {
      if (p.kind === 'agent') continue;
      if (p.sameTab) {
        me = p.peer;
        continue;
      }
      here.add(p.peer);
      let r = recs.get(p.peer);
      const q = p.presence;
      if (!r)
        recs.set(
          p.peer,
          (r = { id: p.peer, buf: [], off: null, seen: t, e: null, f: null, j: Infinity, name: 'Joueur', last: null }),
        );
      if (r.last === q) continue;
      r.last = q;
      const j = Number.isFinite(q.j) ? q.j : Infinity;
      if (j !== r.j) r.seen = t; // vient d'entrer : son premier état va suivre
      r.j = j;
      r.ep = num(q.ep, 0, 1e6);
      r.name = clean(q.n) || 'Joueur';
      r.wt = q.wt === 0 || q.wt === 1 ? q.wt : null;
      if (q.m) readMatch(q.m, p.peer);
      const s = dec(q.s);
      if (s && s.t !== r.buf.at(-1)?.t) {
        const d = t - s.t;
        if (r.off == null || Math.abs(d - r.off) > 4000) {
          r.off = d;
          r.buf.length = 0;
        } else r.off = d < r.off ? d : r.off + (d - r.off) * 0.02;
        r.seen = t;
        r.buf.push(s);
        if (r.buf.length > 24) r.buf.shift();
      }
      const list = (L) => (Array.isArray(L) ? L.filter((a) => Array.isArray(a) && Number.isFinite(a[0])) : []);
      const E = list(q.e),
        F = list(q.f);
      if (r.e == null && (E.length || s)) r.e = Math.max(0, ...E.map((a) => a[0])); // arrivée : on ignore le passé
      for (const a of E)
        if (a[0] > r.e) {
          r.e = a[0];
          if (a[1] === 'h' && a[2] === me && N.fight() && (N.M.tm[p.peer] ?? -1) !== N.team) {
            const part = PARTS[a[4]] || 'body';
            g.damaged(num(a[3], 0, 200), part, r, { x: num(a[6], -1, 1), y: 0, z: num(a[7], -1, 1) });
          } else if (a[1] === 'd') {
            r.dead = N.M.n;
            if (r.bot?.alive) {
              r.bot.diedT = t;
              g.fall(r.bot);
            }
            onDeath(p.peer, typeof a[2] === 'string' ? a[2] : '', PARTS[a[3]] || 'body');
          }
        }
      if (r.f == null) r.f = Math.max(0, ...F.map((a) => a[0]));
      for (const a of F)
        if (a[0] > r.f) {
          r.f = a[0];
          if (a[1] === 'f' && r.bot?.alive && a.length >= 6 && a.slice(2, 6).every(Number.isFinite))
            g.remoteShot(r.bot, WEAPONS[a[2]] ? a[2] : 0, { x: num(a[3], -1, 1), y: num(a[4], -1, 1), z: num(a[5], -1, 1) });
        }
    }
    for (const [id, r] of recs)
      if (!here.has(id)) {
        if (r.bot) g.delBot(r.bot);
        recs.delete(id);
        g.feed(r.name + ' est parti', 'bad');
        g.ui();
      }
  }
  // Pose affichée : 110 ms dans le passé, entre deux états reçus
  function place(r, t) {
    const B = r.buf;
    if (!B.length) return;
    const b = (r.bot ||= g.addBot(r.id)),
      T = t - r.off - DELAY;
    let i = B.length - 1;
    while (i > 0 && B[i].t > T) i--;
    const a = B[i],
      c = B[i + 1] || a,
      u = c === a ? 0 : num((T - a.t) / (c.t - a.t), 0, 1),
      far = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) > 3,
      k = far ? 1 : u,
      L = (x, y) => x + (y - x) * k,
      ex = c === a ? num((T - a.t) / 1000, 0, 0.15) : 0,
      q = u > 0.5 ? c : a;
    b.p.x = L(a.x, c.x) + a.vx * ex;
    b.p.y = L(a.y, c.y);
    b.p.z = L(a.z, c.z) + a.vz * ex;
    b.v.x = L(a.vx, c.vx);
    b.v.y = L(a.vy, c.vy);
    b.v.z = L(a.vz, c.vz);
    b.yaw = a.yaw + wrap(c.yaw - a.yaw) * u;
    b.pitch = a.pitch + (c.pitch - a.pitch) * u;
    if (!q.combat && b.m.yaw != null) b.m.yaw = a.by + wrap(c.by - a.by) * u; // au repos, l'orientation du corps dépend de ce qui précède
    b.h = q.h;
    b.hp = q.hp;
    b.g = q.g;
    b.st = q.mode;
    b.bt = q.bt ? 1 : 0;
    b.slowed = q.bt || q.caught;
    b.name = r.name;
    b.away = !fresh(r, t);
    b.team = N.M.tm[r.id] ?? 1 - N.team;
    g.dress(b, b.team === N.team, q.w);
    const dead = q.mode === 'dead';
    if (dead && b.alive) g.fall(b, q.out);
    else if (!dead && !b.alive && !(b.diedT > t - 400)) g.rise(b);
    const pr = c !== a && c.mode === a.mode && c.prog >= a.prog ? a.prog + (c.prog - a.prog) * u : q.prog;
    b.s = {
      p: b.p,
      v: b.v,
      mode: dead ? 'ground' : q.mode,
      aimYaw: b.yaw,
      pitch: b.pitch,
      combat: q.combat,
      blind: q.blind,
      crouch: q.crouch,
      dd: { x: q.ddx, z: q.ddz },
      n: { x: q.nx, z: q.nz },
      side: q.side,
      prog: pr,
      lean: L(a.lean, c.lean),
      cs: q.cs,
      reload: q.rel,
      sh: q.sh,
      g: q.g,
      plant: { x: q.px, y: q.py, z: q.pz },
      rel: q.lr,
      tip: q.mode === 'dive' && q.near ? 1 - num(q.st / 0.24, 0, 1) : 0,
      cover: q.cov ? { low: q.low, n: { x: q.nx, z: q.nz }, d: q.d, top: q.top, hi: q.hi, lo: q.lo, tx: -q.nz, tz: q.nx } : null,
    };
    if (b.s.mode === 'cover' && (!b.s.cover || (!q.nx && !q.nz))) b.s.mode = 'ground';
    if (b.s.mode === 'wallrun' && !q.nx && !q.nz) b.s.mode = 'air';
  }

  // ---------- hôte ----------
  const ids = (t) =>
    [...[...recs.values()].filter((r) => fresh(r, t) && r.j < Infinity).map((r) => [r.j, r.id]), [j0, me]]
      .filter((a) => a[1])
      .sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))
      .map((a) => a[1])
      .slice(0, MAX);
  const alive = (id) =>
    id === me ? g.P.st !== 'dead' : recs.get(id)?.buf.at(-1)?.mode !== 'dead' && recs.get(id)?.dead !== N.M.n;
  function rule(t, dt) {
    const M = N.M,
      L = ids(t),
      cnt = [0, 0],
      full = MODES[M.mode],
      set = (ph, left) => {
        M.ph = ph;
        M.left = left;
        lastM = 0;
      },
      round = (left) => {
        M.n++;
        M.pl = L.slice();
        M.w = -1;
        set('count', left);
      };
    for (const k of Object.keys(M.tm)) if (k !== me && !recs.has(k)) delete M.tm[k];
    for (const id of L) if (id in M.tm) cnt[M.tm[id]]++;
    for (const id of L)
      if (!(id in M.tm)) {
        const k = cnt[0] <= cnt[1] ? 0 : 1;
        M.tm[id] = k;
        cnt[k]++;
        M.st[id] ||= [0, 0];
        lastM = 0;
      }
    for (const id of L) {
      const w = id === me ? null : recs.get(id).wt;
      const want = id === me ? N.want : w;
      if ((want === 0 || want === 1) && want !== M.tm[id] && cnt[want] < cnt[1 - want]) {
        cnt[M.tm[id]]--;
        M.tm[id] = want;
        cnt[want]++;
        lastM = 0;
      }
    }
    // hors combat, on rééquilibre : le dernier arrivé change de camp
    if (M.ph !== 'play')
      for (const k of [0, 1])
        while (cnt[k] - cnt[1 - k] > 1) {
          M.tm[L.filter((id) => M.tm[id] === k).at(-1)] = 1 - k;
          cnt[k]--;
          cnt[1 - k]++;
          lastM = 0;
        }
    const two = cnt[0] > 0 && cnt[1] > 0,
      reset = () => {
        M.sc = [0, 0];
        for (const k in M.st) M.st[k] = [0, 0];
      };
    M.left = Math.max(0, M.left - dt);
    if (M.ph !== 'wait' && !two) {
      set('wait', 0);
      return;
    }
    if (M.ph === 'wait') {
      if (two) {
        reset();
        round(6);
      }
    } else if (M.ph === 'count') {
      M.pl = L.slice();
      if (M.left <= 0) set('play', full.time);
    } else if (M.ph === 'play') {
      const up = [0, 0];
      for (const id of M.pl) if (L.includes(id) && alive(id)) up[M.tm[id]]++;
      const end = (w) => {
        M.w = w;
        if (w >= 0 && M.mode === 'elim') M.sc[w]++;
        set(
          M.mode === 'tdm' || Math.max(...M.sc) >= full.target ? 'over' : 'end',
          M.mode === 'tdm' || Math.max(...M.sc) >= full.target ? 10 : 4,
        );
      };
      if (M.mode === 'elim') {
        if (full.time - M.left > 1.2 && (!up[0] || !up[1])) end(up[0] ? 0 : up[1] ? 1 : -1);
        else if (M.left <= 0) end(up[0] === up[1] ? -1 : up[0] > up[1] ? 0 : 1);
      } else if (Math.max(...M.sc) >= full.target || M.left <= 0) end(M.sc[0] === M.sc[1] ? -1 : M.sc[0] > M.sc[1] ? 0 : 1);
    } else if (M.left <= 0) {
      if (M.ph === 'over') reset();
      round(M.ph === 'over' ? 6 : 3.5);
    }
  }
  N.spawnAt = () => {
    const M = N.M,
      L = Object.keys(M.tm)
        .filter((k) => M.tm[k] === N.team)
        .sort(),
      i = Math.max(0, L.indexOf(me)) % 5,
      far = M.ph === 'play' || M.ph === 'wait' ? Math.floor(Math.random() * 5) : i,
      x = SPAWN[far];
    return N.team ? [-x, 0, 49.2, 0] : [x, 0, 16.8, Math.PI];
  };
  N.mayRespawn = (t) => {
    const M = N.M;
    if (M.ph === 'wait') return t > 2.4;
    if (M.ph === 'play' && M.mode === 'tdm') return t > 3;
    return false;
  };
  // réactions locales aux changements de phase
  function react() {
    const M = N.M,
      P = g.P,
      mine = M.tm[me];
    if (mine != null && mine !== N.team) {
      N.team = mine;
      if (N.want === mine) {
        N.want = null;
        send({ wt: null });
      }
      if (M.ph === 'wait') g.respawn();
      g.ui();
    }
    if (M.ph === seenPh && M.n === seenRound) return;
    const newRound = M.n !== seenRound;
    if (M.ph === 'count' && newRound) {
      deadRound = 0;
      g.respawn(true);
      const a = M.sc[N.team],
        b = M.sc[1 - N.team];
      g.toast(a || b ? a + ' à ' + b : MODES[M.mode].n, 'Prépare-toi');
      g.S.pop();
    } else if (M.ph === 'play') {
      if (M.mode === 'elim' && newRound && !M.pl.includes(me)) {
        g.sitOut();
        g.toast('Manche en cours', 'Tu entres à la prochaine');
      } else {
        if (newRound) g.respawn(true);
        g.toast('Combat', '');
        g.S.gate();
      }
    } else if (M.ph === 'end') {
      g.toast(
        M.w < 0 ? 'Manche nulle' : M.w === N.team ? 'Manche gagnée' : 'Manche perdue',
        M.sc[N.team] + ' à ' + M.sc[1 - N.team],
      );
      M.w === N.team ? g.S.win() : g.S.fail();
    } else if (M.ph === 'over') {
      g.toast(
        M.w < 0 ? 'Égalité' : M.w === N.team ? 'Victoire' : 'Défaite',
        M.sc[N.team] + ' à ' + M.sc[1 - N.team] + ' · revanche dans 10 s',
      );
      M.w === N.team ? g.S.win() : g.S.fail();
    } else if (M.ph === 'wait') {
      if (seenPh) g.toast('En attente d’un adversaire', 'La partie reprend dès qu’il arrive');
      if (P.st === 'dead') P.t = Math.max(P.t, 1);
    }
    seenPh = M.ph;
    seenRound = M.n;
    g.ui();
  }

  // ---------- à chaque pas ----------
  N.step = () => {
    if (!N.on) return;
    const t = performance.now(),
      dt = Math.min(5, (t - clock) / 1000);
    clock = t;
    read(t);
    if (!me) return;
    if (!N.ready) return;
    const L = ids(t);
    N.hostId = L[0];
    const was = N.host;
    N.host = L[0] === me;
    if (N.host) {
      if (!was) {
        N.M.e++;
        lastM = 0;
      }
      // quelqu'un a connu un état plus récent que le mien : je repars au-dessus pour être suivi
      const top = Math.max(0, ...[...recs.values()].map((r) => r.ep || 0));
      if (top > N.M.e) {
        N.M.e = top + 1;
        lastM = 0;
      }
      rule(t, dt);
    } else {
      N.M.left = Math.max(0, N.M.left - dt);
      if (was) send({ m: null });
    }
    react();
    N.frozen = N.M.ph === 'count';
    for (const r of recs.values()) place(r, t);
    // impacts du pas, regroupés par cible
    for (const [id, o] of out) push(ev, 10, ['h', id, Math.round(o.d), Math.max(0, o.k), o.w, r2(o.x), r2(o.z)]);
    out.clear();
    if (t - lastSend > 30) {
      lastSend = t;
      const q = { ep: N.M.e, s: enc(), e: ev.slice(), f: fv.slice() };
      if (N.host && t - lastM > 400) {
        lastM = t;
        const M = N.M;
        q.m = {
          ...M,
          left: r2(M.left),
          sc: M.sc.slice(),
          tm: { ...M.tm },
          st: JSON.parse(JSON.stringify(M.st)),
          pl: M.pl.slice(),
        };
      }
      send(q);
    }
  };
  // ---------- affichage ----------
  N.spectate = () => {
    const a = [...recs.values()].filter((r) => r.bot?.alive).sort((x, y) => (y.bot.team === N.team) - (x.bot.team === N.team));
    return a.length ? a[spec % a.length].bot : null;
  };
  N.nextSpec = () => spec++;
  N.hud = () => {
    const M = N.M,
      m = Math.floor(M.left / 60),
      s = String(Math.floor(M.left % 60)).padStart(2, '0'),
      a = M.sc[N.team],
      b = M.sc[1 - N.team];
    return {
      zone: MODES[M.mode].n + ' · ' + N.code.toUpperCase(),
      sub: M.ph === 'wait' ? 'En attente d’un adversaire, échauffe-toi' : 'Maintiens Tab pour le tableau',
      clock:
        M.ph === 'wait'
          ? recs.size
            ? 'Un joueur arrive'
            : 'Personne d’autre ici'
          : M.ph === 'count'
            ? String(Math.ceil(M.left))
            : a + ' – ' + b + (M.ph === 'play' ? ' · ' + m + ':' + s : ''),
    };
  };
  N.players = () =>
    [[me, N.name, N.team, true], ...[...recs.values()].map((r) => [r.id, r.name, N.M?.tm[r.id] ?? 0, fresh(r)])].map(
      ([id, n, tm, ok]) => ({
        id,
        n,
        team: tm,
        ok,
        me: id === me,
        host: id === N.hostId,
        st: N.M?.st[id] || [0, 0],
        dead: !alive(id),
      }),
    );
  N._ = {
    recs,
    get me() {
      return me;
    },
    get recs2() {
      return recs;
    },
  };
  return N;
}
