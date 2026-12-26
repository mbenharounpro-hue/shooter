/* Multijoueur en direct, sans serveur de jeu.
   - La liaison vient de claude.ai (« room ») ou, ailleurs, de p2p.js ; les deux s'utilisent pareil.
   - Tout passe par la « présence » : un objet par joueur, renvoyé en entier ~30 fois/s.
     Les événements (tirs, impacts, morts) y sont gardés quelques instants avec un numéro : rien ne se perd si un envoi saute.
   - Chacun calcule son personnage et ses tirs. Le tireur décide de l'impact, la victime applique ses dégâts.
   - Le groupe se retrouve dans le hub (la map d'entraînement). Le chef, c'est-à-dire le plus ancien joueur présent, choisit
     le match et tient équipes, manches et scores ; s'il part, le suivant reprend l'état.
   - Étapes : hub -> (tour de la carte) -> count -> play -> end -> over -> hub.
   Les données reçues viennent d'autres joueurs : elles sont vérifiées et bornées avant usage.
   Avec un serveur (srv.js, dossier serveur/), ce même fichier tourne aussi là-bas en « arbitre » : lui seul tient le match,
   la vie, les touches et les morts. Le chef ne fait plus que choisir le match. */
import { WEAPONS, kitOk } from './config.js';
import { MAPS, FORMATS, buildMap } from './maps.js';
import { los } from './level.js';
import { SKINS } from './prefs.js';
import { readFins } from './stash.js';
import { reelTime } from './reel.js';
export const MODES = {
  elim: { n: 'Élimination', d: 'Une vie par manche, premier à 5', target: 5, time: 100 },
  // solo : pas d'équipe, chacun a son propre numéro de camp (0 à 9)
  ffa: { n: 'Chacun pour soi', d: 'FFA, tous contre tous : retour en 3 s, premier à 15 éliminations', target: 15, time: 420, back: 1, solo: 1 },
  tdm: { n: 'Mêlée par équipe', d: 'Retour en 3 s, premier à 25', target: 25, time: 420, back: 1 },
  style: {
    n: 'Voltige',
    d: 'Un point par élimination, deux en pleine figure, trois si c’est dans la tête. Premier à 40',
    target: 40,
    time: 420,
    back: 1,
  },
};
/* Vue du match, choisie par le chef et la même pour tous : personne ne regarde par-dessus un angle dans une partie FPS.
   « libre » : chacun garde la sienne. */
export const VUES = { tps: 'TPS', ads: 'ADS', fps: 'FPS', libre: 'Au choix' };
const vueOk = (v) => (Object.hasOwn(VUES, v) ? v : 'libre');
const MD = [
    'ground',
    'cover',
    'dive',
    'land',
    'getup',
    'slide',
    'roll',
    'vault',
    'mantle',
    'wallrun',
    'air',
    'dead',
    'lroll',
    'wheel',
    'flip',
    'hang',
    'wallclimb',
    'corner',
    'barre',
    'over',
  ],
  FIG = new Set(['dive', 'wallrun', 'slide', 'vault', 'wheel', 'lroll', 'flip', 'hang', 'wallclimb', 'corner', 'barre', 'over']), // figures qui comptent en Voltige
  PARTS = ['arm', 'leg', 'belly', 'body', 'head'],
  RETARD = 65, // chez l'arbitre : le temps que les états arrivent, avant de poser les corps
  SRV = '@', // nom du serveur parmi les expéditeurs
  STALE = 6000,
  HOLD = 15000,
  MAX = 10;
const PH = ['hub', 'tour', 'count', 'play', 'end', 'over'],
  CFG = { mode: 'elim', map: -1, f: 0, bt: 1 }; // carte -1 : rotation ; format 0 : selon le nombre de joueurs
/* Kill of the game des modes avec retour en jeu : trois notes de même poids, l'arme, le mouvement et la vie qu'il restait
   au tireur au moment du tir. w : arme, -1 pour la crosse ; figs : [figure, secondes avant le tir] sur les 4 dernières. */
const DUR = { pistolet: 22, fusil: 10, pompe: 14, sniper: 16 }, // plus l'arme pardonne, moins elle rapporte
  BEAU = { barre: 32, flip: 32, wheel: 30, corner: 30, wallrun: 28, walljump: 22, wallclimb: 26, hang: 24, dive: 24, over: 24, vault: 22, lroll: 18, slide: 18, mantle: 16, air: 14, roll: 14, land: 12 }; // prettier-ignore
export function noteKill({ w, head, d, scoped, quick, hp, figs, cible }) {
  const W = WEAPONS[w],
    near = W && Math.min(W.near, 30),
    cap = (v) => Math.max(0, Math.min(40, v)),
    a = cap(W ? DUR[W.id] + (head ? 8 : 0) + 10 * num((d - near) / near, 0, 1) + (W.scope && d > 5 ? (!scoped ? 20 : quick ? 12 : 0) : 0) : 30);
  let f = '',
    v = 0;
  for (const [id, s] of figs) {
    const p = (BEAU[id] || 0) * (s < 0.35 ? 1 : s < 1.2 ? 0.6 : 0);
    if (p > v) ((v = p), (f = s < 0.35 ? id : f));
  }
  const suite = new Set(figs.map((q) => q[0]).filter((id) => (id === 'walljump' || FIG.has(id)) && id !== f)).size, // figures enchaînées juste avant
    b = cap(v + Math.min(12, suite * 4) + (cible ? 6 : 0)),
    c = 40 * (1 - num(hp, 0, 100) / 100);
  return { s: Math.round(((a + b + c) / 120) * 100), a: Math.round(a), b: Math.round(b), c: Math.round(c), f, hp: Math.round(num(hp, 0, 100)) };
}
const r2 = (v) => Math.round(v * 100) / 100,
  r3 = (v) => Math.round(v * 1000) / 1000,
  num = (v, a, b, d = 0) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clean = (s, n = 16) =>
    String(s ?? '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '')
      .trim()
      .slice(0, n);
const cfgOk = (c) => ({
  mode: MODES[c?.mode] ? c.mode : 'elim',
  map: MAPS[c?.map] ? c.map : -1,
  f: FORMATS.includes(c?.f) ? c.f : 0,
  bt: c?.bt === 0 ? 0 : 1,
  vu: vueOk(c?.vu),
});

export function createNet(g) {
  const N = {
    on: false,
    code: '',
    team: 0,
    frozen: false,
    live: false,
    name: clean(g.store.get('pseudo', '')) || 'Joueur ' + (10 + Math.floor(Math.random() * 89)),
    M: null,
    host: false, // tient les règles du match
    chef: false, // choisit le match
    srv: false, // un serveur décide
    arbitre: false, // c'est moi, le serveur
    status: '',
  };
  let lobby = null,
    room = null,
    recs = new Map(),
    me = null,
    j0 = 0, // rang dans le groupe : 1 pour celui qui l'a créé, puis l'ordre d'arrivée
    maker = false,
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
    wkey = '',
    okv = 0,
    force = false,
    chefS = '',
    evLu = 0,
    fvLu = 0,
    eS = null, // dernier événement du serveur déjà traité
    falls = [];
  /* Retard d'affichage : on montre chaque joueur un peu dans le passé, juste assez pour avoir toujours ses deux derniers états.
     Il se règle sur chaque liaison : l'écart entre deux de ses envois, plus son irrégularité mesurée. */
  const retard = (r) => (N.arbitre ? RETARD : (r?.tampon ?? 70)),
    regle = (r, dt) => {
      r.tard *= 1 - dt * 0.25;
      r.tampon += num(num(r.tard + r.pas + 8, 45, 150) - r.tampon, -dt * 25, dt * 80); // sans à-coup
    };
  const fresh = (r, t = performance.now(), lim = STALE) => t - r.seen < lim;
  const M0 = () => ({
    e: 0,
    ph: 'hub',
    n: 0,
    left: 0,
    sc: [0, 0],
    tm: {},
    st: {},
    pl: [],
    w: -1,
    mode: 'elim',
    map: 0,
    f: 5,
    bt: 1,
    vu: 'libre',
    rot: 0,
    cv: 1,
    cfg: { ...CFG, ...cfgOk({ vu: g.view(), ...g.store.get('match', CFG) }) }, // au départ, la vue de celui qui crée le groupe
  });

  // ---------- connexion ----------
  N.init = async () => {
    const use = window.claude?.use;
    N.status = 'wait';
    N.direct = !use;
    g.ui();
    try {
      if (use)
        lobby = await use('room'); // page claude.ai, peut prendre une minute
      else if (window.WebSocket && (lobby = await (await import('./srv.js')).createServeur())) N.viaSrv = true;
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
      if (p.sameTab || p.presence.v !== 3 || typeof c !== 'string' || !/^[a-z]{4}$/.test(c)) continue;
      const o = G.get(c) || { code: c, mode: MODES[p.presence.k] ? p.presence.k : 'elim', vu: vueOk(p.presence.vu), who: [] };
      o.who.push(clean(p.presence.n) || 'Joueur');
      G.set(c, o);
    }
    return [...G.values()];
  };
  // --- le serveur prend la partie en main : même code que les joueurs, sans personnage
  N.preside = (r, code) => {
    Object.assign(N, { arbitre: true, on: true, ready: true, M: M0(), code });
    room = r;
    me = SRV;
    j0 = Infinity;
    clock = performance.now();
    recs = new Map();
  };
  N.setName = (v) => {
    N.name = clean(v) || N.name;
    g.store.set('pseudo', N.name);
    if (N.on) send({ n: N.name });
  };
  const send = (p) => room?.presence(p).catch(() => {});
  N.join = async (code, fresh_) => {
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
      r = await lobby.join('tps3-' + code);
    } catch (e) {
      return e.code === 'not_permitted'
        ? 'Ton accès à cette page ne permet pas de rejoindre une partie.'
        : 'Connexion impossible, réessaie dans un instant.';
    }
    if (N.direct && !fresh_) {
      // il faut trouver au moins un joueur de la partie
      for (let k = r.srv ? 92 : 0; k < 100 && !r.peers().some((p) => !p.sameTab); k++) await new Promise((s) => setTimeout(s, 250));
      if (!r.peers().some((p) => !p.sameTab)) {
        r.leave();
        return lobby.trouble?.()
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
    recs = new Map();
    ev = [];
    fv = [];
    out.clear();
    seq = Math.floor((Date.now() - 1.7e12) / 100);
    me = null;
    maker = !!fresh_;
    j0 = Infinity; // compte comme joueur une fois entré dans le hub
    N.ready = false;
    N.want = null;
    clock = performance.now();
    seenRound = deadRound = 0;
    seenPh = wkey = '';
    okv = 0;
    force = N.live = false;
    falls = [];
    N.M = M0();
    N.host = N.chef = false;
    N.srv = !!r.srv;
    eS = null;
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
    send({ n: N.name, j: null, e: [], f: [], s: null, m: null, wt: null, rd: null, sk: g.skin(), gs: g.fins() });
    lobby.presence({ v: 3, g: code, n: N.name, k: N.M.cfg.mode, vu: N.M.cfg.vu }).catch(() => {});
    g.ui();
    return '';
  };
  N.link = () => location.origin + location.pathname + '?partie=' + N.code + (N.viaSrv && /[?&]serveur=/.test(location.search) ? '&serveur=' + new URLSearchParams(location.search).get('serveur') : '');
  N.enter = () => {
    if (!N.on || N.ready) return;
    N.ready = true;
    /* Le meneur est le plus petit rang. Avant, c'était l'heure de l'ordinateur : une horloge en retard de quelques secondes,
       ou un ami entré dans le hub avant le créateur, et c'est lui qui prenait la main. */
    read(performance.now());
    j0 = maker ? 1 : 1 + Math.max(1, ...[...recs.values()].map((r) => r.j).filter(Number.isFinite));
    send({ j: j0 });
  };
  // ---------- groupe : choix du match, prêt ----------
  N.setCfg = (p) => {
    if (!N.on || !N.chef) return;
    const M = N.M;
    if (N.srv) {
      const c = cfgOk({ ...M.cfg, ...p });
      g.store.set('match', c);
      return room.tell(['cfg', c]);
    }
    M.cfg = cfgOk({ ...M.cfg, ...p });
    M.cv++; // le match a changé : chacun reconfirme
    if (M.ph === 'tour') M.map = M.cfg.map < 0 ? M.rot : M.cfg.map, M.f = taille() || M.f, M.bt = M.cfg.bt, M.vu = M.cfg.vu; // prettier-ignore
    lastM = 0;
    g.store.set('match', M.cfg);
    lobby?.presence({ k: M.cfg.mode, vu: M.cfg.vu }).catch(() => {});
    g.ui();
  };
  const tous = () => recs.size + (N.arbitre ? 0 : 1);
  N.isOk = (id) => (id === me ? okv : recs.get(id)?.rd) === N.M.cv;
  // le mode dont les camps sont en place : celui du match, sinon celui qui se prépare
  N.solo = () => !!MODES[['hub', 'tour'].includes(N.M?.ph) ? N.M.cfg.mode : N.M?.mode]?.solo;
  const kills = (id) => N.M.st[id]?.[0] || 0,
    present = () => N.players().filter((p) => !p.out),
    rang = (id) => 1 + present().filter((p) => kills(p.id) > kills(id)).length,
    eme = (k) => (k === 1 ? '1er' : k + 'e'),
    bilan = () => ((k) => k + (k > 1 ? ' éliminations' : ' élimination') + ' · ' + eme(rang(me)) + ' sur ' + present().length)(kills(me));
  N.resume = () => N.solo() ? (N.M.w === N.team ? 'victoire · ' : '') + bilan() : (N.M.w === N.team ? 'victoire' : N.M.w < 0 ? 'égalité' : 'défaite') + ' ' + N.M.sc[N.team] + ' à ' + N.M.sc[1 - N.team];
  N.canReady = () => N.on && (N.ready || N.arbitre) && ['hub', 'tour', 'over'].includes(N.M.ph);
  N.toggleOk = () => {
    if (!N.canReady()) return;
    okv = okv === N.M.cv ? 0 : N.M.cv;
    send({ rd: okv });
    okv ? g.S.gate() : g.S.pop();
    g.ui();
  };
  N.count = () => {
    const L = ids(performance.now(), HOLD);
    return [L.filter(N.isOk).length, Math.max(L.length, Math.min(MAX, tous()))]; // y compris ceux encore au menu
  };
  N.startNow = () => {
    if (!N.chef || !N.canReady()) return;
    if (N.srv) room.tell(['now']);
    else force = true;
  };
  N.tour = () => {
    const M = N.M;
    if (!N.chef || M.ph !== 'hub') return;
    if (N.srv) return room.tell(['tour']);
    Object.assign(M, { map: M.cfg.map < 0 ? M.rot : M.cfg.map, f: taille() || (ids(performance.now(), HOLD).length > 1 ? autoF() : 5), bt: M.cfg.bt, vu: M.cfg.vu, ph: 'tour', left: 0 }); // prettier-ignore
    lastM = 0;
  };
  N.toHub = () => {
    const M = N.M;
    if (!N.chef || M.ph === 'hub') return;
    if (N.srv) return room.tell(['hub']);
    Object.assign(M, { ph: 'hub', left: 0, cv: M.cv + 1 });
    lastM = 0;
  };
  const taille = () => (MODES[N.M.cfg.mode].solo ? 0 : N.M.cfg.f); // format choisi par le chef ; en chacun pour soi, toujours automatique
  // plus petit format qui contient tout le monde
  const autoF = () => {
    const c = [0, 0],
      L = ids(performance.now(), HOLD);
    if (N.solo()) return FORMATS.find((f) => f * 2 >= L.length) || 5; // une carte à la taille du groupe
    for (const id of L) c[N.M.tm[id] || 0]++;
    return FORMATS.find((f) => f >= Math.max(...c, 1)) || 5;
  };
  N.matchName = () => {
    const c = N.M.cfg;
    return [
      MODES[c.mode].n,
      c.vu === 'libre' ? 'vue au choix' : 'vue ' + VUES[c.vu],
      MAPS[c.map < 0 ? N.M.rot : c.map].n,
      MODES[c.mode].solo ? '' : ((f) => f + ' contre ' + f)(c.f || autoF()),
      c.bt ? '' : 'sans ralenti',
    ]
      .filter(Boolean)
      .join(' · ');
  };
  // état de la liaison : aller-retour (ms) et part des messages perdus, avec un joueur ou en moyenne
  N.ligne = (id) => {
    if (!N.on || !room?.ligne) return null;
    if (id) return id === me ? null : room.ligne(id);
    const L = [...recs.keys()].map((k) => room.ligne(k)).filter((o) => o?.ms != null);
    return L.length ? { ms: Math.round(L.reduce((a, o) => a + o.ms, 0) / L.length), perte: Math.max(...L.map((o) => o.perte)) } : null;
  };
  N.setSkin = () => N.on && send({ sk: g.skin(), gs: g.fins() });
  N.create = () => {
    const a = 'abcdefghjkmnprstuvwxyz';
    return N.join(Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join(''), true);
  };
  N.leave = () => {
    if (!N.on) return;
    N.on = false;
    N.frozen = N.live = false;
    for (const r of recs.values()) if (r.bot) g.delBot(r.bot);
    recs.clear();
    room?.leave?.().catch?.(() => {});
    room = null;
    lobby?.presence({ g: null }).catch(() => {});
    g.exit();
    g.ui();
  };
  N.wishTeam = () => {
    if (N.solo()) return;
    N.want = 1 - N.team;
    send({ wt: N.want });
    g.feed('Changement demandé, appliqué si les équipes restent équilibrées');
  };

  // ---------- envoi ----------
  const enc = () => {
    const P = g.P,
      q = g.snap(),
      dead = P.st === 'dead',
      _ = FIG.has(q.mode) && (N.figT = performance.now()),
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
      (P.out ? 512 : 0) |
      (P.inv > 0 && N.live ? 1024 : 0) |
      (g.scoped() ? 2048 : 0) |
      (P.melT < 1 ? 4096 : 0) |
      (q.tuck ? 8192 : 0) |
      (q.fast ? 16384 : 0) |
      (q.spin ? 32768 : 0) |
      (q.wd > 0.5 ? 65536 : 0);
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
      c ? r2(c.top) : r2(q.top || 0),
      c ? r2(c.hi) : 0,
      c ? r2(c.lo) : 0,
      r2(P.t),
      r3(g.body()),
      P.kit[1] * 100 + P.kit[2] * 10 + P.lw,
      r2(q.bo || 0),
    ];
  };
  const dec = (a) => {
    if (!Array.isArray(a) || a.length < 35 || !a.every(Number.isFinite)) return null;
    const f = a[10];
    return {
      t: a[0],
      x: num(a[1], -80, 80),
      y: num(a[2], -12, 30),
      z: num(a[3], -80, 80),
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
      prot: !!(f & 1024),
      scoped: !!(f & 2048),
      mel: !!(f & 4096),
      tuck: f & 8192 ? 0.45 : 0,
      fast: !!(f & 16384),
      spin: !!(f & 32768),
      wd: f & 65536 ? 1 : 0,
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
      px: num(a[24], -80, 80),
      py: num(a[25], -12, 30),
      pz: num(a[26], -80, 80),
      lr: num(a[27], 0.3, 2.3, 1),
      d: num(a[28], 0, 1.2, 0.32),
      top: num(a[29], 0, 9, 1.2),
      hi: num(a[30], 0, 60),
      lo: num(a[31], 0, 60),
      st: num(a[32], 0, 99),
      by: wrap(a[33]),
      kt: num(a[34], 0, 999),
      bo: num(a[35] || 0, -1, 1), // tir à l'aveuglette : décalage de l'arme
    };
  };
  /* ---------- film des dernières éliminations ----------
     Chacun garde les dernières secondes de tout le monde, telles que le réseau les donne. À la fin d'une manche
     d'Élimination, on découpe l'instant du dernier kill : le film se rejoue ensuite en 3D, sans rien échanger de plus. */
  const TR = new Map(),
    SH = [];
  let lastKill = null,
    cutAt = null,
    pend = []; // éliminations récentes, le temps de les noter puis de garder la meilleure
  N.clips = [];
  N.reelAt = 0;
  const filming = () => ['play', 'end', 'over'].includes(N.M?.ph);
  const rec = (id, t, a) => {
    if (!filming()) return;
    let L = TR.get(id);
    if (!L) TR.set(id, (L = []));
    if (L.length && t <= L.at(-1).t) return;
    L.push({ t, a });
    while (L.length && t - L[0].t > 7500) L.shift();
  };
  // v : 0 au jugé, 1 à la lunette, 2 lunette à peine ouverte (quickscope)
  const recShot = (id, t, w, x, y, z, v) => {
    if (!filming()) return;
    SH.push({ t, id, w, x, y, z, v });
    while (SH.length > 400 || (SH.length && t - SH[0].t > 7500)) SH.shift();
  };
  // le dernier coup parti avant la mort est celui qui a tué ; sans tir, c'est un coup de crosse
  const coup = (k) => SH.filter((q) => q.id === k.by && q.t < k.t + 30 && q.t > k.t - 900).at(-1);
  function cut() {
    const c = cutAt,
      k = lastKill;
    cutAt = lastKill = null;
    if (!k || k.n !== c.n || !k.by || k.by === k.victim || k.tm[k.by] === k.tm[k.victim]) return;
    const q = clip(k, c);
    if (q) N.clips.push(q);
    if (N.clips.length > 20) N.clips.shift();
  }
  // le chef note chaque élimination, avec ce que le tireur faisait à l'instant du tir
  function juge(k) {
    const s = coup(k),
      T = s ? s.t : k.t - 120,
      L = (TR.get(k.by) || []).filter((q) => q.t > T - 4000 && q.t < T + 40),
      q = L.at(-1)?.a,
      v = (TR.get(k.victim) || []).filter((o) => o.t < T + 40).at(-1)?.a;
    if (!q || !v) return null;
    // la course au mur quittée d'une poussée (saut ou plongeon) compte comme un wall jump, jusqu'au mouvement suivant
    const figs = [];
    let mur = -1e9,
      wj = false;
    for (const o of L) {
      const m = MD[o.a[9]],
        dt = (T - o.t) / 1000;
      if (m === 'wallrun') mur = o.t;
      else if (o.t - mur < 150 && (m === 'dive' || (m === 'air' && o.a[5] > 5))) {
        wj = m === 'air';
        figs.push(['walljump', dt]);
        mur = -1e9;
      } else if (m !== 'air') wj = false;
      figs.push([m === 'air' && wj ? 'walljump' : m, dt]);
    }
    return noteKill({
      w: s ? s.w : -1,
      head: k.part === 'head',
      d: Math.hypot(q[1] - v[1], q[2] - v[2], q[3] - v[3]),
      scoped: s?.v != null ? s.v > 0 : !!(q[10] & 2048),
      quick: s?.v === 2,
      hp: q[11],
      figs,
      cible: FIG.has(MD[v[9]]) || MD[v[9]] === 'air',
    });
  }
  function meilleur(t) {
    const M = N.M;
    for (const k of pend) {
      if (!k.vu && t > k.t + 250) {
        k.vu = 1;
        const o = N.host && k.play && juge(k);
        if (o && o.s >= (M.best?.s ?? 0)) {
          M.best = { k: k.key, ...o };
          lastM = 0;
        }
      }
      // tout le monde garde la séquence que le chef a retenue
      if (t > k.t + 2600 && M.best?.k === k.key) {
        const q = clip(k, { n: M.n, w: -1, sc: M.sc.slice() });
        N.clips = q ? [{ ...q, best: { ...M.best } }] : [];
      }
    }
    pend = pend.filter((k) => t <= k.t + 2600);
  }
  function clip(k, c) {
    const s = coup(k),
      P0 = TR.get(k.by),
      V0 = TR.get(k.victim);
    if (!P0?.length || !V0?.length) return null;
    /* Le tireur voyait les autres avec un léger retard : on garde ce décalage, sinon sa visée tomberait à côté. */
    const lag = (id) => (id === k.by ? 0 : k.by === me ? retard(recs.get(id)) : retard(recs.get(id === me ? k.by : id)) + 40),
      T = s ? s.t : k.t - 120,
      in_ = (t) => t > T - 3400 && t < T + 2600,
      who = {};
    for (const [id, L] of TR) {
      const g_ = lag(id),
        B = L.filter((q) => in_(q.t + g_)).map((q) => ({ t: q.t + g_, a: q.a }));
      if (B.length < 4 || !(id in k.tm)) continue;
      const r = recs.get(id);
      who[id] = { B, name: nameOf(id), sk: id === me ? g.skin() : r?.sk || 0, gs: id === me ? readFins(g.fins()) : r?.gs, team: k.tm[id] };
    }
    if (!who[k.by] || !who[k.victim]) return null;
    return { T, by: k.by, victim: k.victim, part: k.part, w: s ? s.w : -1, v: s?.v, n: c.n, sc: c.sc, win: c.w, who, shots: SH.filter((q) => in_(q.t) && who[q.id]).map((q) => ({ ...q, t: q.t + lag(q.id) })) };
  }
  // états d'un joueur du film, prêts à rejouer
  N.unpack = (B) => B.map((q) => { const s = dec(q.a); return s && { ...s, t: q.t }; }).filter(Boolean); // prettier-ignore
  const push = (L, n, a) => {
    L.push([seq++, ...a]);
    while (L.length > n) L.shift();
  };
  /* Avec un serveur, chaque tir lui est envoyé : départ, direction de chaque projectile, et l'instant où je voyais chaque adversaire.
     Il remet tout le monde à sa place de cet instant-là et tranche. */
  const vus = () => {
    const t = performance.now(),
      o = {};
    for (const r of recs.values()) if (r.bot?.alive && r.off != null) o[r.id] = Math.round(t - r.off - retard(r));
    return o;
  };
  N.tir = (w, v, k, o, D) => N.srv && N.M.ph === 'play' && room.tell(['s', w, v, r2(k), [r3(o.x), r3(o.y), r3(o.z)], D.map((d) => [r3(d.x), r3(d.y), r3(d.z)]), vus()]);
  N.crosse = (id) => N.srv && N.M.ph === 'play' && room.tell(['c', id, vus()[id] ?? 0]);
  N.shot = (w, d, v) => {
    if (!N.on) return;
    push(fv, 5, ['f', w, r3(d.x), r3(d.y), r3(d.z), v]);
    recShot(me, performance.now(), w, d.x, d.y, d.z, v);
  };
  N.hit = (peer, d, part, w, dir) => {
    if (N.srv) return;
    const k = PARTS.indexOf(part),
      o = out.get(peer) || { d: 0, k: -1, w, x: dir.x, z: dir.z };
    o.d += d;
    if (k > o.k) o.k = k;
    out.set(peer, o);
  };
  N.died = (by, part) => {
    if (!N.live) return;
    falls.push([g.P.p.x, g.P.p.z, performance.now()]);
    if (falls.length > 4) falls.shift();
    deadRound = N.M.n;
    spec = 0;
    if (N.srv) return; // le serveur l'annonce lui-même
    push(ev, 10, ['d', by || '', Math.max(0, PARTS.indexOf(part))]);
    onDeath(me, by || '', part || 'body', me + ':' + (seq - 1));
  };
  if (window.__TEST) N.g = g;
  // --- serveur : une touche ou une mort décidée par lui
  N.touche = (victim, d, part, w, dir, by, hp) => push(ev, 60, ['h', victim, Math.round(d), Math.max(0, PARTS.indexOf(part)), w, r2(dir.x), r2(dir.z), by, Math.round(hp)]);
  N.mort = (victim, by, part) => {
    push(ev, 60, ['d', victim, by || '', Math.max(0, PARTS.indexOf(part))]);
    const r = recs.get(victim);
    if (r) r.dead = N.M.n;
    onDeath(victim, by || '', part, SRV + ':' + (seq - 1));
  };
  function duServeur(q) {
    if (typeof q.chef === 'string') chefS = q.chef;
    if (q.m) readMatch(q.m, SRV);
    const E = (Array.isArray(q.e) ? q.e : []).filter((a) => Array.isArray(a) && Number.isFinite(a[0]));
    if (eS == null) eS = Math.max(0, ...E.map((a) => a[0]));
    for (const a of E) {
      if (a[0] <= eS) continue;
      eS = a[0];
      const part = PARTS[a[4]] || 'body';
      if (a[1] === 'h') {
        const dir = { x: num(a[6], -1, 1), y: 0, z: num(a[7], -1, 1) },
          hp = num(a[9], 0, 100);
        if (a[2] === me) g.damaged(num(a[3], 0, 999), part, recs.get(a[8]), dir, hp);
        else if (a[8] === me) g.confirme(recs.get(a[2])?.bot, num(a[3], 0, 999), part, hp);
      } else if (a[1] === 'd') {
        const r = recs.get(a[2]);
        if (r) {
          r.dead = N.M.n;
          if (r.bot?.alive) {
            r.bot.diedT = performance.now();
            g.fall(r.bot);
          }
        }
        onDeath(a[2], typeof a[3] === 'string' ? a[3] : '', part, SRV + ':' + a[0]);
      } else if (a[1] === 'r' && a[2] === me) g.replace([num(a[3], -80, 80), num(a[4], -12, 30), num(a[5], -80, 80)]);
    }
  }
  N.remet = (id, p) => push(ev, 60, ['r', id, r2(p[0]), r2(p[1]), r2(p[2])]);
  N.fight = () => N.on && N.M.ph === 'play';

  // ---------- réception ----------
  const nameOf = (id) => (id === me ? N.name : recs.get(id)?.name || 'Un joueur');
  // le tireur était-il en pleine figure à l'instant du tir ? (marge : le temps que la balle et le message arrivent)
  const figure = (id) => performance.now() - ((id === me ? N.figT : recs.get(id)?.figT) || -1e9) < 650;
  const onDeath = (victim, by, part, key) => {
    const M = N.M,
      head = part === 'head';
    // l'annonce de fin de manche peut arriver un rien avant celle de la mort
    if (filming() && by && by !== victim && (M.ph === 'play' || lastKill?.n !== M.n)) lastKill = { t: performance.now(), n: M.n, by, victim, part, tm: { ...M.tm } };
    if (filming() && MODES[M.mode].back && by && by !== victim && M.tm[by] !== M.tm[victim]) pend.push({ t: performance.now(), n: M.n, by, victim, part, key, play: M.ph === 'play', tm: { ...M.tm } });
    if (by === me) g.killed(recs.get(victim)?.bot, head);
    g.kill({
      by: by && by !== victim ? nameOf(by) : '',
      victim: nameOf(victim),
      foeBy: M.tm[by] !== N.team,
      foeVictim: M.tm[victim] !== N.team,
      me: by === me || victim === me,
      head,
      w: by === me ? g.P.w : recs.get(by)?.buf.at(-1)?.w,
    });
    if (N.host && M.ph === 'play' && victim) {
      (M.st[victim] ||= [0, 0])[1]++;
      if (by && by !== victim && M.tm[by] !== M.tm[victim]) {
        (M.st[by] ||= [0, 0])[0]++;
        if (M.mode === 'tdm') M.sc[M.tm[by]]++;
        if (M.mode === 'style') M.sc[M.tm[by]] += figure(by) ? (head ? 3 : 2) : 1;
      }
      lastM = 0;
    }
  };
  function readMatch(m, from) {
    if (
      !m ||
      typeof m !== 'object' ||
      !MODES[m.mode] ||
      !MAPS[m.map] ||
      !FORMATS.includes(m.f) ||
      !PH.includes(m.ph) ||
      !Array.isArray(m.sc)
    )
      return;
    const M = N.M;
    if (!(m.e > M.e || (m.e === M.e && from === N.hostId && !N.host)) || (N.srv && from !== SRV)) return;
    const tm = {},
      st = {};
    for (const k of Object.keys(m.tm || {}).slice(0, 24)) tm[k] = Math.floor(num(m.tm[k], 0, MAX - 1));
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
      map: m.map,
      f: m.f,
      bt: m.bt ? 1 : 0,
      vu: vueOk(m.vu),
      rot: MAPS[m.rot] ? m.rot : 0,
      cv: num(m.cv, 1, 1e6, 1),
      cfg: cfgOk(m.cfg),
      w: Math.floor(num(m.w, -1, MAX - 1, -1)),
      best:
        typeof m.best?.k === 'string'
          ? { k: m.best.k.slice(0, 120), s: num(m.best.s, 0, 100), hp: num(m.best.hp, 0, 100, 100), f: Object.hasOwn(BEAU, m.best.f) ? m.best.f : '' }
          : null,
    };
    if (N.M.cfg.vu !== M.cfg.vu || N.M.cfg.mode !== M.cfg.mode) lobby?.presence({ k: N.M.cfg.mode, vu: N.M.cfg.vu }).catch(() => {});
  }
  let vuS = null;
  function read(t) {
    const here = new Set();
    for (const p of room.peers()) {
      if (p.kind === 'agent') continue;
      if (p.peer === SRV && !N.arbitre) {
        if (p.presence !== vuS) duServeur((vuS = p.presence));
        continue;
      }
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
          (r = { id: p.peer, buf: [], off: null, seen: t, e: null, f: null, j: Infinity, name: 'Joueur', last: null, tard: 25, pas: 30, tampon: 70 }),
        );
      if (r.last === q) continue;
      r.last = q;
      const j = Number.isFinite(q.j) ? q.j : Infinity;
      if (j !== r.j) r.seen = t; // vient d'entrer : son premier état va suivre
      r.j = j;
      r.ep = num(q.ep, 0, 1e6);
      r.name = clean(q.n) || 'Joueur';
      r.wt = q.wt === 0 || q.wt === 1 ? q.wt : null;
      if (r.rd !== q.rd) {
        r.rd = num(q.rd, 0, 1e6);
        g.ui();
      }
      r.sk = SKINS[q.sk] ? q.sk : 0;
      const gk = JSON.stringify(q.gs ?? 0);
      if (r.gk !== gk) {
        r.gk = gk;
        r.gs = readFins(q.gs);
      }
      if (q.m) readMatch(q.m, p.peer);
      const s = dec(q.s);
      if (s && s.t !== r.buf.at(-1)?.t) {
        const d = t - s.t;
        if (r.off == null || Math.abs(d - r.off) > 4000) {
          r.off = d;
          r.buf.length = 0;
        } else r.off = d < r.off ? d : r.off + (d - r.off) * 0.02;
        r.seen = t;
        r.tard = Math.max(r.tard, Math.min(120, d - r.off));
        if (r.buf.length) r.pas += (num(s.t - r.buf.at(-1).t, 5, 60) - r.pas) * 0.05;
        r.buf.push(s);
        rec(p.peer, s.t + r.off, q.s);
        if (FIG.has(s.mode)) r.figT = performance.now();
        if (r.buf.length > 24) r.buf.shift();
      }
      const list = (L) => (Array.isArray(L) ? L.filter((a) => Array.isArray(a) && Number.isFinite(a[0])) : []);
      const E = list(q.e),
        F = list(q.f);
      if (r.e == null && (E.length || s)) r.e = Math.max(0, ...E.map((a) => a[0])); // arrivée : on ignore le passé
      for (const a of E)
        if (a[0] > r.e) {
          r.e = a[0];
          if (N.srv || N.arbitre) continue; // seul le serveur annonce touches et morts
          if (a[1] === 'h' && a[2] === me && N.fight() && (N.M.tm[p.peer] ?? -1) !== N.team) {
            const part = PARTS[a[4]] || 'body';
            g.damaged(num(a[3], 0, 200), part, r, { x: num(a[6], -1, 1), y: 0, z: num(a[7], -1, 1) });
          } else if (a[1] === 'd') {
            r.dead = N.M.n;
            if (r.bot?.alive) {
              r.bot.diedT = t;
              g.fall(r.bot);
            }
            onDeath(p.peer, typeof a[2] === 'string' ? a[2] : '', PARTS[a[3]] || 'body', p.peer + ':' + a[0]);
          }
        }
      if (r.f == null) r.f = Math.max(0, ...F.map((a) => a[0]));
      for (const a of F)
        if (a[0] > r.f) {
          r.f = a[0];
          if (a[1] === 'f' && a.length >= 6 && a.slice(2, 6).every(Number.isFinite))
            recShot(p.peer, t, WEAPONS[a[2]] ? a[2] : 0, num(a[3], -1, 1), num(a[4], -1, 1), num(a[5], -1, 1), [0, 1, 2].includes(a[6]) ? a[6] : undefined);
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
    show(r, (r.bot ||= g.addBot(r.id)), B, t - r.off - retard(r), t);
  }
  function show(r, b, B, T, t, film) {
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
    b.away = !film && !fresh(r, t);
    b.team = film ? r.team : (N.M.tm[r.id] ?? 1 - N.team);
    b.prot = !film && q.prot && N.live;
    b.scoped = q.scoped;
    if (q.mel && !b.mel) g.swung(b);
    b.mel = q.mel;
    // équipement annoncé : deux armes longues différentes, sinon l'équipement de base
    if (r.kt !== q.kt) {
      r.kt = q.kt;
      r.kit = kitOk([0, Math.floor(q.kt / 100), Math.floor(q.kt / 10) % 10]);
    }
    const lw = r.kit.includes(q.kt % 10) && q.kt % 10 ? q.kt % 10 : r.kit[1];
    g.dress(b, r.sk || 0, !N.live ? 0 : b.team === N.team ? 1 : 2, r.kit.includes(q.w) ? q.w : 0, r.gs, r.kit, lw);
    const dead = q.mode === 'dead';
    if (film) b.gone = dead;
    else if (dead && b.alive) g.fall(b, q.out);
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
      bo: q.bo,
      top: q.top,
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
      tuck: q.mode === 'air' ? q.tuck : 0,
      fast: q.fast,
      spin: q.spin,
      wd: q.wd,
      tip: q.mode === 'dive' && q.near ? 1 - num(q.st / 0.24, 0, 1) : 0,
      cover: q.cov ? { low: q.low, n: { x: q.nx, z: q.nz }, d: q.d, top: q.top, hi: q.hi, lo: q.lo, tx: -q.nz, tz: q.nx } : null,
    };
    if (b.s.mode === 'cover' && (!b.s.cover || (!q.nx && !q.nz))) b.s.mode = 'ground';
    if (['wallrun', 'wheel', 'hang', 'wallclimb'].includes(b.s.mode) && !q.nx && !q.nz) b.s.mode = 'air';
  }

  N.show = show;

  // ---------- hôte ----------
  const ids = (t, lim) =>
    [...[...recs.values()].filter((r) => fresh(r, t, lim) && r.j < Infinity).map((r) => [r.j, r.id]), ...(N.arbitre ? [] : [[j0, me]])]
      .filter((a) => a[1])
      .sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))
      .map((a) => a[1])
      .slice(0, MAX);
  const alive = (id) =>
    N.arbitre ? N.vivant(id) : id === me ? g.P.st !== 'dead' : recs.get(id)?.buf.at(-1)?.mode !== 'dead' && (MODES[N.M.mode].back || recs.get(id)?.dead !== N.M.n); // avec retour en jeu, une mort ne dure pas toute la manche
  function rule(t, dt) {
    const M = N.M,
      L = ids(t, HOLD), // un joueur figé quelques secondes ne fait pas tomber le match
      full = MODES[M.mode],
      set = (ph, left) => {
        M.ph = ph;
        M.left = left;
        lastM = 0;
      },
      // ceux qui jouent : les premiers arrivés de chaque équipe, dans la limite du format
      line = () => N.solo() ? L.slice() : [0, 1].flatMap((k) => L.filter((id) => M.tm[id] === k).slice(0, M.f)),
      round = (left) => {
        M.n++;
        M.pl = line();
        M.w = -1;
        set('count', left);
      };
    for (const k of Object.keys(M.tm)) if (k !== me && !recs.has(k)) delete M.tm[k];
    let two = false;
    // répartit les joueurs : deux équipes équilibrées, ou un camp par personne
    const seat = () => {
      const cnt = [0, 0];
      if (N.solo()) {
        const pris = new Set();
        for (const id of L) {
          let k = M.tm[id];
          if (k == null || pris.has(k)) {
            for (k = 0; pris.has(k) || L.some((o) => o !== id && M.tm[o] === k); ) k++;
            M.tm[id] = k;
            lastM = 0;
          }
          M.st[id] ||= [0, 0];
          pris.add(k);
        }
        two = L.length > 1;
        return;
      }
      for (const k of Object.keys(M.tm)) if (M.tm[k] > 1) delete M.tm[k]; // on sort d'un chacun pour soi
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
      two = cnt[0] > 0 && cnt[1] > 0;
    };
    seat();
    const reset = () => {
        M.sc = [0, 0];
        M.best = null;
        for (const k in M.st) M.st[k] = [0, 0];
      };
    M.left = Math.max(0, M.left - dt);
    const calm = M.ph === 'hub' || M.ph === 'tour';
    if (!calm && !two) {
      M.cv++;
      set('hub', 0);
      return;
    }
    if (calm || M.ph === 'over') {
      if (two && (force || (L.every(N.isOk) && L.length >= Math.min(MAX, tous())))) {
        M.mode = M.cfg.mode;
        seat();
        Object.assign(M, { map: M.cfg.map < 0 ? M.rot : M.cfg.map, f: taille() || autoF(), bt: M.cfg.bt, vu: M.cfg.vu }); // prettier-ignore
        reset();
        round(6);
      } else if (M.ph === 'over' && M.left <= 0) set('hub', 0);
      force = false;
    } else if (M.ph === 'count') {
      M.pl = line();
      if (M.left <= 0) set('play', full.time + (M.f > 2 && M.mode === 'elim' ? 30 : 0));
    } else if (M.ph === 'play') {
      const up = [0, 0];
      for (const id of M.pl) if (L.includes(id) && alive(id)) up[M.tm[id]]++; // sans objet en chacun pour soi
      const end = (w) => {
        M.w = w;
        if (w >= 0 && M.mode === 'elim') M.sc[w]++;
        const over = MODES[M.mode].back || Math.max(...M.sc) >= full.target;
        if (over) {
          if (M.cfg.map < 0) M.rot = (M.map + 1) % MAPS.length;
          M.cv++;
        }
        // le film passe avant le retour au hub : derniers kills en Élimination, kill of the game ailleurs
        set(over ? 'over' : 'end', over ? 15 + reelTime(M.mode === 'elim' ? N.clips.length + 1 : M.best || pend.length ? 1 : 0) : 4);
      };
      if (full.solo) {
        const top = Math.max(...L.map(kills)),
          first = L.filter((id) => kills(id) === top);
        if (top >= full.target || M.left <= 0) end(first.length > 1 ? -1 : M.tm[first[0]]);
      } else if (M.mode === 'elim') {
        if (full.time + (M.f > 2 ? 30 : 0) - M.left > 1.2 && (!up[0] || !up[1])) end(up[0] ? 0 : up[1] ? 1 : -1);
        else if (M.left <= 0) end(up[0] === up[1] ? -1 : up[0] > up[1] ? 0 : 1);
      } else if (Math.max(...M.sc) >= full.target || M.left <= 0) end(M.sc[0] === M.sc[1] ? -1 : M.sc[0] > M.sc[1] ? 0 : 1);
    } else if (M.left <= 0) round(3.5);
    if (M.ph === 'play' && MODES[M.mode].back) {
      const p = line().filter((id) => !M.pl.includes(id));
      if (p.length)
        M.pl = M.pl
          .filter((id) => L.includes(id))
          .concat(p)
          .slice(0, MAX); // renfort en cours de mêlée
    }
  }
  N.retours = () => N.M.ph === 'play' && !!MODES[N.M.mode].back;
  N.chefVrai = () => ids(performance.now())[0];
  N.map = () => (N.on && N.M.ph !== 'hub' ? buildMap(N.M.map, N.M.f) : null);
  N.spawnAt = () => {
    const M = N.M,
      m = N.map(),
      solo = N.solo(),
      tour = ([x, y, z, a]) => [-x, y, -z, a + Math.PI]; // la carte est la même vue de l'autre bout
    if (solo && !m) return [[0, -2, 2, -4, 4][N.team % 5], 0, 5 + Math.floor(N.team / 5) * 1.6, 0];
    if (solo && M.ph !== 'play') return M.n % 2 ? m.ffa[N.team] : tour(m.ffa[N.team]);
    const mates = Object.keys(M.tm)
        .filter((k) => M.tm[k] === N.team)
        .sort(),
      i = Math.max(0, mates.indexOf(me));
    if (!m) return [[0, -2, 2, -4, 4][i % 5], 0, 5 + N.team * 1.6, 0];
    const S = solo ? [] : m.spawns[N.team];
    if (M.ph !== 'play' || !MODES[M.mode].back) return S[(i * 2 + (M.n % 2)) % S.length];
    // mêlée : l'endroit le plus sûr, loin des adversaires, hors de leur vue et près des siens
    const t = performance.now(),
      foes = [],
      pals = [];
    for (const r of recs.values()) if (r.bot?.alive) (r.bot.team === N.team ? pals : foes).push(r.bot.p);
    let best = solo ? m.ffa[0] : S[0],
      bs = -1e9;
    for (const q of solo ? [...m.ffa, ...m.ffa.map(tour)] : [...m.spawns[0], ...m.spawns[1], ...m.extra]) {
      let v = Math.random() * 5 + (S.includes(q) ? 5 : 0);
      for (const p of foes) {
        const d = Math.hypot(p.x - q[0], p.z - q[2]);
        v -= Math.max(0, 22 - d) * 1.6;
        if (los({ x: p.x, y: p.y + 1.6, z: p.z }, { x: q[0], y: 1.3, z: q[2] })) v -= 45;
      }
      let near = 99;
      for (const p of pals) near = Math.min(near, Math.hypot(p.x - q[0], p.z - q[2]));
      if (near < 1.4) v -= 60;
      else if (near < 99) v -= Math.min(10, Math.abs(near - 7) * 0.5);
      for (const [x, z, at] of falls) if (t - at < 15000 && Math.hypot(x - q[0], z - q[2]) < 10) v -= 12;
      if (v > bs) {
        bs = v;
        best = q;
      }
    }
    return best;
  };
  N.mayRespawn = (t) => {
    const M = N.M;
    if (M.ph === 'tour') return t > 2.4;
    return M.ph === 'play' && MODES[M.mode].back && M.pl.includes(me) && t > 3;
  };
  // réactions locales aux changements de phase
  function react() {
    const M = N.M,
      P = g.P,
      mine = M.tm[me],
      key = g.key;
    N.live = M.ph !== 'hub' && M.ph !== 'tour';
    if (mine != null && mine !== N.team) {
      N.team = mine;
      if (N.want === mine) {
        N.want = null;
        send({ wt: null });
      }
      if (N.live && M.ph !== 'play') g.respawn();
      g.ui();
    }
    // la carte suit l'étape : hub, puis terrain du match ; règles (ralenti, adrénaline) posées au même moment
    const w = M.ph === 'hub' ? 'hub' : M.map + ':' + M.f + ':' + M.bt + ':' + M.vu + ':' + N.live;
    if (w !== wkey) {
      const first = !wkey;
      wkey = w;
      g.world(N.map(), M.bt, N.live, M.ph === 'hub' || M.vu === 'libre' ? null : M.vu); // au hub, chacun s'entraîne avec sa vue
      if (!first || M.ph !== 'hub') g.respawn();
      lastSend = 0;
    }
    const inn = M.pl.includes(me);
    if (M.ph === 'play' && MODES[M.mode].back && inn && P.out && M.n === seenRound) g.respawn();
    if (M.ph === seenPh && M.n === seenRound) return;
    const newRound = M.n !== seenRound,
      solo = N.solo(),
      sc = solo ? bilan() : M.sc[N.team] + ' à ' + M.sc[1 - N.team],
      out = () => {
        g.sitOut();
        g.toast(
          M.mode === 'elim' && M.ph === 'play' ? 'Manche en cours' : 'Équipe au complet',
          M.mode === 'elim' && M.ph === 'play' ? 'Tu entres à la prochaine' : 'Tu regardes ce match',
        );
      };
    if (newRound) g.mkGlass();
    if (newRound && !(M.sc[0] + M.sc[1])) N.clips = [];
    N.reelAt = M.ph === 'over' ? performance.now() + 3200 : 0;
    if ((M.ph === 'end' || M.ph === 'over') && M.mode === 'elim') cutAt = { at: performance.now() + 2500, n: M.n, w: M.w, sc: M.sc.slice() };
    if (M.ph === 'count' && newRound) {
      deadRound = 0;
      falls = [];
      if (!inn) out();
      else {
        g.respawn();
        const a = M.sc[0] + M.sc[1] > 0;
        g.toast(
          a ? sc : MAPS[M.map].n,
          a ? 'Prépare-toi' : MODES[M.mode].n + ' · ' + (solo ? M.pl.length + ' joueurs' : M.f + ' contre ' + M.f) + (M.vu === 'libre' ? '' : ' · vue ' + VUES[M.vu]) + (M.bt ? '' : ' · sans ralenti'),
        );
      }
      g.S.pop();
    } else if (M.ph === 'play') {
      if (!inn) out();
      else {
        if (newRound) g.respawn();
        P.inv = Math.max(P.inv, 1.5);
        g.toast('Combat', '');
        g.S.gate();
      }
    } else if (M.ph === 'end') {
      g.toast(M.w < 0 ? 'Manche nulle' : M.w === N.team ? 'Manche gagnée' : 'Manche perdue', sc);
      M.w === N.team ? g.S.win() : g.S.fail();
    } else if (M.ph === 'over') {
      g.toast(M.w === N.team ? 'Victoire' : solo && rang(me) > 1 ? eme(rang(me)) + ' place' : M.w < 0 ? 'Égalité' : 'Défaite', sc + ' · ' + key('KeyG') + ' pour enchaîner');
      M.w === N.team ? g.S.win() : g.S.fail();
    } else if (M.ph === 'tour') g.toast(MAPS[M.map].n, 'Visite libre, ' + key('KeyG') + ' quand tu es prêt');
    else if (seenPh) g.toast('Retour au hub', key('KeyG') + ' quand tu es prêt');
    else g.toast('Hub du groupe', 'Entraîne-toi, puis ' + key('KeyG') + ' quand tu es prêt');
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
    for (const r of recs.values()) regle(r, dt);
    if (!me) return;
    if (!N.ready) return;
    const L = ids(t);
    N.chefId = N.srv ? chefS : L[0];
    N.hostId = N.srv ? SRV : L[0];
    const was = N.host;
    N.host = N.arbitre || (!N.srv && L[0] === me);
    N.chef = N.arbitre || N.chefId === me;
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
    if (cutAt && t > cutAt.at) cut();
    if (pend.length) meilleur(t);
    for (const r of recs.values()) place(r, t);
    // impacts du pas, regroupés par cible
    for (const [id, o] of out) push(ev, 10, ['h', id, Math.round(o.d), Math.max(0, o.k), o.w, r2(o.x), r2(o.z)]);
    out.clear();
    /* Cadence d'envoi : 60 par seconde si la liaison le permet. En direct, chacun envoie à tous les autres :
       au-delà de 6 joueurs on revient à 30, pour ne pas saturer une petite connexion. */
    if (t - lastSend > (N.srv || N.arbitre || (room.vite && recs.size < 6) ? 14 : 30)) {
      if (N.arbitre && evLu === seq && t - lastM <= 400) return;
      evLu = seq;
      lastSend = t;
      const q = N.srv ? {} : { ep: N.M.e, e: ev.slice() };
      if (N.arbitre) q.chef = L[0] || '';
      else {
        const own = (q.s = enc());
        if (!N.srv || fvLu !== seq) q.f = fv.slice();
        fvLu = seq;
        rec(me, t, own);
      }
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
          cfg: { ...M.cfg },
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
      t = Math.max(0, M.left),
      mmss = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'),
      [ok, all] = N.count(),
      mine = N.isOk(me) ? 'Tu es prêt' : '[' + g.key('KeyG') + '] prêt',
      calm = all < 2 ? { time: N.code.toUpperCase(), sub: 'code du groupe, en attente d’un joueur' } : { time: ok + ' / ' + all, sub: 'prêts' };
    if (M.ph === 'hub') return { zone: null, sub: N.matchName(), top: calm, ok: mine };
    if (M.ph === 'tour') return { zone: 'Visite · ' + MAPS[M.map].n, sub: N.matchName(), top: calm, ok: mine };
    const L = N.players().filter((p) => !p.out),
      T = MODES[M.mode].target;
    const solo = N.solo(),
      autres = L.filter((p) => !p.me);
    return {
      zone: M.ph === 'play' ? '' : MODES[M.mode].n + ' · ' + MAPS[M.map].n,
      sub: M.ph === 'count' ? '[' + g.key('Tab') + '] tableau des scores' : '',
      top: {
        team: [0, 1].map((k) => L.filter((p) => (p.team === N.team) === !k).map((p) => ({ dead: p.dead, me: p.me }))),
        score: solo ? [kills(me), Math.max(0, ...autres.map((p) => kills(p.id)))] : [M.sc[N.team], M.sc[1 - N.team]], // seul : moi, et le meilleur des autres
        time: M.ph === 'count' ? String(Math.ceil(t)) : M.ph === 'play' ? mmss : M.ph === 'over' ? 'Fin' : '–',
        sub: M.ph === 'count' ? 'prépare-toi' : (M.mode === 'elim' ? 'manche ' + M.n + ' · ' : solo ? eme(rang(me)) + ' sur ' + L.length + ' · ' : '') + 'premier à ' + T,
        urgent: M.ph === 'play' && t < 15,
      },
      ok: M.ph === 'over' ? mine + ' · ' + ok + ' sur ' + all : '',
    };
  };
  N.players = () =>
    [...(N.arbitre ? [] : [[me, N.name, N.team, true]]), ...[...recs.values()].map((r) => [r.id, r.name, N.M?.tm[r.id] ?? 0, fresh(r)])].map(
      ([id, n, tm, ok]) => ({
        id,
        n,
        team: tm,
        ok,
        me: id === me,
        host: id === N.chefId,
        rd: N.isOk(id),
        out: N.live && !N.M.pl.includes(id),
        st: N.M?.st[id] || [0, 0],
        dead: N.live && !alive(id),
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
