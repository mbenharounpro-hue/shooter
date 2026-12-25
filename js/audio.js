/* Son du jeu. De vrais enregistrements, rangés dans une seule banque, joués avec :
   - une place dans l'espace autour du joueur (rendu au casque, ou simple gauche / droite) ;
   - la distance : le claquement s'efface, il reste le grondement lointain ;
   - les murs : ce qui est caché derrière est étouffé ;
   - le lieu : écho court et dense à l'intérieur, claque qui revient des façades dehors. */
import { IX, V } from './sons.js';
import * as SY from './synth.js';
let ac,
  out,
  lp,
  bass,
  bank = null,
  raw = null,
  rIn,
  rOut,
  gIn,
  gOut,
  gTir,
  duck,
  vol = 0.6,
  hrtf = true,
  indoor = 0,
  rate = 1,
  slowed = false;
const live = new Set(),
  last = {},
  mixv = (a, b, k) => a + (b - a) * k,
  clv = (v, a, b) => Math.max(a, Math.min(b, v));
// la banque arrive pendant que le menu s'affiche
const got =
  typeof fetch === 'function'
    ? fetch(new URL('../son/banque.flac?v=' + V, import.meta.url))
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => (raw = b))
        .catch(() => null)
    : Promise.resolve(null);
export const ready = got;
// écho fabriqué : dehors, quelques claques espacées puis une queue légère ; dedans, dense, clair et court
function echo(d, dec, slaps, hi, rise = 0.012) {
  const n = Math.floor(d * ac.sampleRate),
    b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ac.sampleRate;
      y += (Math.random() * 2 - 1 - y) * hi;
      x[i] = y * Math.exp(-t / dec) * Math.min(1, t / rise) * (slaps ? 0.35 : 1);
    }
    for (const [t, g] of slaps || []) {
      const i0 = Math.floor((t + c * 0.0037) * ac.sampleRate);
      for (let i = 0; i < 700 && i0 + i < n; i++) x[i0 + i] += (Math.random() * 2 - 1) * g * Math.exp(-i / 160);
    }
  }
  return b;
}
export function start() {
  if (ac) {
    ac.resume();
    return;
  }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 20000;
  lp.Q.value = 0.4;
  // ralenti : les graves montent en même temps que les aigus s'effacent
  bass = ac.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 210;
  bass.gain.value = slowed ? BASS : 0;
  duck = ac.createGain();
  duck.connect(lp);
  // un seul garde-fou contre la saturation : au-delà, un compresseur effacerait la différence entre un tir proche et un tir lointain
  const lim = ac.createDynamicsCompressor();
  Object.entries({ threshold: -4, knee: 2, ratio: 18, attack: 0.001, release: 0.08 }).forEach(([k, v]) => (lim[k].value = v));
  out = ac.createGain();
  out.gain.value = vol * 0.85;
  lp.connect(bass);
  bass.connect(lim);
  lim.connect(out);
  /* Le garde-fou ramène tous les gros tirs au même niveau : le sniper n'y gagnait rien à être plus fort. Son coup de masse
     passe à côté, avec son propre arrêt tout au bout, juste avant la saturation. */
  const wall = ac.createDynamicsCompressor();
  Object.entries({ threshold: -1.5, knee: 0, ratio: 20, attack: 0.001, release: 0.12 }).forEach(([k, v]) => (wall[k].value = v));
  out.connect(wall);
  wall.connect(ac.destination);
  masse = coup();
  rIn = ac.createConvolver();
  rOut = ac.createConvolver();
  rIn.buffer = echo(0.6, 0.13, null, 0.7);
  rOut.buffer = echo(1.3, 0.3, [[0.052, 0.9], [0.094, 0.6], [0.151, 0.45], [0.236, 0.28]], 0.4); // prettier-ignore
  /* Écho réservé aux tirs : il arrive après la détonation, roule entre les façades et s'éteint en deux secondes.
     Grave et sans aigus, pour ne pas couvrir les pas. */
  const rTir = ac.createConvolver(),
    hp = ac.createBiquadFilter();
  rTir.buffer = echo(2.6, 0.55, [[0.085, 0.8], [0.15, 0.62], [0.255, 0.5], [0.4, 0.36], [0.62, 0.22], [0.9, 0.12]], 0.2, 0.06); // prettier-ignore
  hp.type = 'highpass';
  hp.frequency.value = 70;
  gTir = ac.createGain();
  gTir.connect(rTir);
  rTir.connect(hp);
  hp.connect(lp);
  gIn = ac.createGain();
  gOut = ac.createGain();
  gIn.connect(rIn);
  gOut.connect(rOut);
  rIn.connect(lp);
  rOut.connect(lp);
  room(indoor);
  SY.bind(ac, lp);
  got.then(async () => {
    if (!raw) return;
    try {
      bank = await ac.decodeAudioData(raw.slice(0));
    } catch {
      bank = null; // navigateur qui ne lit pas ce format : sons de secours
    }
  });
}
export const volume = (v) => {
  vol = v;
  if (out) out.gain.value = v * 0.85;
};
export const headphones = (on) => (hrtf = !!on);
// 0 : dehors, 1 : pièce fermée
export function room(k) {
  indoor = k;
  if (!gIn) return;
  gIn.gain.setTargetAtTime(k * 0.9, ac.currentTime, 0.15);
  gOut.gain.setTargetAtTime((1 - k) * 0.75 + 0.1, ac.currentTime, 0.15);
  gTir.gain.setTargetAtTime(1 - k * 0.45, ac.currentTime, 0.15); // en intérieur, la détonation résonne aussi dehors
}
/* Le coup de masse du sniper : un claquement sec, un choc grave qui descend de 150 à 34 Hz, un grondement. Calculé une fois. */
let masse = null;
function coup() {
  const sr = ac.sampleRate,
    n = Math.floor(sr * 1.1),
    b = ac.createBuffer(1, n, sr),
    d = b.getChannelData(0);
  let ph = 0,
    l1 = 0,
    l2 = 0,
    top = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr,
      z = Math.random() * 2 - 1;
    ph += (2 * Math.PI * (34 + 116 * Math.exp(-t / 0.045))) / sr;
    l1 += (z - l1) * 0.05;
    l2 += (z - l2) * 0.45;
    const crack = (z - l2) * 1.7 * Math.exp(-t / 0.011) + z * 0.8 * Math.exp(-t / 0.035),
      choc = Math.sin(ph) * 1.5 * Math.exp(-t / 0.2) * Math.min(1, t / 0.002),
      gronde = l1 * 5 * Math.exp(-t / 0.13) + l1 * 1.6 * Math.exp(-t / 0.42);
    d[i] = Math.tanh((crack + choc + gronde) * 1.7) * Math.min(1, (n - i) / (sr * 0.1));
    top = Math.max(top, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= top;
  return b;
}
function frappe(g, f = 20000, at = 0) {
  if (!ac || !masse || !(g *= part)) return;
  const s = ac.createBufferSource(),
    a = ac.createGain(),
    q = ac.createBiquadFilter(),
    p = ac.createStereoPanner?.();
  s.buffer = masse;
  s.playbackRate.value = vary(0.03) * mix_(rate);
  q.type = 'lowpass';
  q.frequency.value = src?.occ ? Math.min(f, 2200) : f;
  a.gain.value = src?.occ ? g * 0.8 : g;
  s.connect(q);
  q.connect(a);
  if (p) {
    p.pan.value = src ? clv(src.x, -0.8, 0.8) : 0;
    a.connect(p);
  }
  (p || a).connect(out);
  const e = ac.createGain(); // il roule aussi entre les façades
  e.gain.value = 0.45;
  a.connect(e);
  e.connect(gTir);
  s.start(ac.currentTime + at);
}
const mix_ = (r) => 0.45 + 0.55 * r; // au ralenti, il descend sans devenir de la bouillie
const BASS = 9; // dB
let beat = 0;
export function slow(on) {
  slowed = on;
  if (!ac) return;
  lp.frequency.setTargetAtTime(on ? 2600 : 20000, ac.currentTime, on ? 0.1 : 0.05);
  bass.gain.setTargetAtTime(on ? BASS : 0, ac.currentTime, on ? 0.08 : 0.05);
  clearInterval(beat);
  if (on) beat = setInterval(() => ((part = parts.vMov), play('coeur', { g: 0.9, r: 1 / rate, dry: 1 }), (part = 1)), 820);
}
export const setRate = (r) => {
  rate = r;
  if (ac) for (const v of live) if (!v.fix) v.s.playbackRate.setTargetAtTime(v.r * r, ac.currentTime, 0.04);
};
// volume propre à chaque famille de sons
export const parts = { vArm: 1, vMov: 1, vImp: 1, vUi: 1, vMus: 1 };
// musique du film de fin de match : à côté des bruits du jeu, sous le même garde-fou
export const music = (fn) => {
  if (!ac || !parts.vMus) return null;
  const g = ac.createGain();
  g.gain.value = 0.55 * parts.vMus;
  g.connect(bass);
  return fn(ac, g);
};
let part = 1,
  fix = false,
  src = null;
// joue des sons depuis un endroit : x droite, y haut, z derrière (vecteur unité), d mètres, occ 1 si un mur est entre les deux
export function from(o, fn) {
  src = o;
  fn();
  src = null;
}
/* g : force, r : vitesse, at : retard en s, lp : coupe les aigus, send : part envoyée dans l'écho, big : part envoyée dans l'écho des tirs, i : variante */
function play(name, { g = 1, r = 1, at = 0, f = 20000, send = 0.12, i, dry = 0, tag, thru = 0, big = 0, loud = 0 } = {}) {
  const L = IX[name];
  if (!ac || !bank || !L || !(g *= part) || g < 0.004) return null;
  if (live.size > 44) {
    let w = null;
    for (const v of live) if (!w || v.g < w.g) w = v;
    if (w.g > g) return null;
    w.s.stop();
  }
  if (i == null && L.length > 1) {
    do i = Math.floor(Math.random() * L.length);
    while (i === last[name]);
    last[name] = i;
  }
  const [t0, d] = L[i || 0],
    now = ac.currentTime + at,
    s = ac.createBufferSource(),
    a = ac.createGain(),
    v = { s, a, g, r, fix, tag, end: now + d / (r * (fix ? 1 : rate)) };
  s.buffer = bank;
  s.playbackRate.value = r * (fix ? 1 : rate);
  a.gain.value = g;
  s.connect(a);
  let n = a;
  if (src?.occ) {
    f = Math.min(f, loud ? 2600 : thru ? 1900 : 850); // une grosse détonation passe par-dessus les murs
    a.gain.value *= loud ? 0.88 : thru ? 0.75 : 0.5;
    send += 0.08;
  }
  if (f < 19000) {
    const q = ac.createBiquadFilter();
    q.type = 'lowpass';
    q.frequency.value = f;
    q.Q.value = 0.3;
    n.connect(q);
    n = q;
  }
  if (src) {
    if (hrtf && ac.createPanner) {
      const p = ac.createPanner();
      p.panningModel = 'HRTF';
      p.rolloffFactor = 0;
      if (p.positionX) {
        p.positionX.value = src.x;
        p.positionY.value = src.y;
        p.positionZ.value = src.z;
      } else p.setPosition(src.x, src.y, src.z);
      n.connect(p);
      n = p;
      if (ac.createStereoPanner && Math.abs(src.x) > 0.05) {
        // un peu plus de gauche / droite que nature : en plein combat, il faut le lire tout de suite
        const e = ac.createStereoPanner();
        e.pan.value = src.x * 0.45;
        n.connect(e);
        n = e;
      }
    } else if (ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = clv(src.x, -0.85, 0.85);
      n.connect(p);
      n = p;
    }
  }
  n.connect(fix || tag === 'tir' || name === 'coeur' ? lp : duck);
  if (!dry && send > 0.01) {
    const e = ac.createGain();
    e.gain.value = send * (slowed ? 1.6 : 1);
    n.connect(e);
    e.connect(gIn);
    e.connect(gOut);
  }
  if (big) {
    const e = ac.createGain();
    e.gain.value = big;
    n.connect(e);
    e.connect(gTir);
  }
  live.add(v);
  s.onended = () => {
    live.delete(v);
    a.disconnect();
    n.disconnect();
  };
  s.start(now, t0, d);
  return v;
}
const vary = (k) => 1 + (Math.random() * 2 - 1) * k;
// son qu'on interrompt : rechargement coupé par un changement d'arme
const cut = (tag, k = 0.03) => {
  for (const v of live)
    if (v.tag === tag) {
      v.a.gain.setTargetAtTime(0, ac.currentTime, k);
      v.s.stop(ac.currentTime + k * 5);
    }
};
// mon tir : le reste du monde s'efface un instant, et la queue du tir d'avant laisse la place
// coup sourd sous les tirs et les impacts, seulement au ralenti
const thud = (g) => slowed && play('grave', { g, r: vary(0.05) / Math.max(rate, 0.3) ** 0.8, send: 0.05, tag: 'tir' });
function shot(name, g, send, big, hush = 0.6, hold = 0.05) {
  thud(name === 'pistolet' ? 0.7 : name === 'fusil' ? 0.6 : 1);
  for (const v of live) if (v.tag === 'tir') v.a.gain.setTargetAtTime(v.g * 0.35, ac.currentTime, 0.02);
  if (duck) {
    const t = ac.currentTime;
    duck.gain.cancelScheduledValues(t);
    duck.gain.setValueAtTime(hush, t);
    duck.gain.setTargetAtTime(1, t + hold, 0.12);
  }
  return play(name, { g, r: vary(0.025), send, big, tag: 'tir' });
}
// étapes du rechargement, en part de sa durée : elles tombent sur les gestes de l'animation
const REL = {
  pistolet: [['pist_out', 0.05], ['pist_in', 0.58], ['pist_culasse', 0.79]],
  fusil: [['fus_out', 0.05], ['fus_in', 0.42], ['fus_culasse', 0.79]],
  pompe: [['cartouche', 0.1], ['cartouche', 0.33], ['cartouche', 0.55], ['pompe_arme', 0.77]],
  sniper: [['verrou', 0.3]],
}; // prettier-ignore
const VIDE = { pistolet: 'pist_vide', fusil: 'fus_vide', pompe: 'pompe_vide', sniper: 'snip_vide' };
const PORTEE = { pistolet: 0.8, fusil: 0.8, pompe: 0.5, sniper: 0.35 }, // plus c'est petit, plus l'arme porte loin
  PARTOUT = { pompe: 0.4, sniper: 0.75 },
  ECHO = { pistolet: 0.18, fusil: 0.36, pompe: 0.55, sniper: 1.05 };
const far = (d) => 1 / (1 + d * 0.11);
const near = (d) => clv((30 - d) / 8, 0, 1) / (1 + d * 0.07); // déplacements des autres : portée 30 m, fondu sur les 8 derniers
const S0 = {
  /* Chaque tir : la détonation, une couche grave pour le poids, puis l'écho. Le sniper a tout au maximum,
     et le reste du monde s'efface plus longtemps derrière lui. */
  pistolet: () => shot('pistolet', 0.78, 0.2, 0.16),
  fusil() {
    shot('fusil', 0.74, 0.16, 0.34);
    play('fusil', { g: 0.34, r: 0.66, f: 700, send: 0, tag: 'tir' });
  },
  pompe() {
    shot('pompe', 0.95, 0.26, 0.6, 0.45, 0.09);
    play('pompe', { g: 0.6, r: 0.62, f: 800, send: 0, big: 0.25, tag: 'tir' });
    play('grave', { g: 0.65, r: 1.25, send: 0, tag: 'tir' });
    play('pompe_arme', { g: 0.75, at: 0.17 / rate, r: vary(0.03) });
  },
  sniper() {
    frappe(0.95);
    shot('sniper', 1, 0.34, 1.1, 0.14, 0.32); // tout le reste s'efface derrière lui
    play('sniper', { g: 0.85, r: 0.56, f: 750, send: 0, big: 0.4, tag: 'tir' });
    play('grave', { g: 1, r: 1.05, send: 0, tag: 'tir' });
    play('sniper_loin', { g: 0.6, r: 0.94, at: 0.07 / rate, f: 6000, big: 0.35, tag: 'tir' }); // le claquement qui part au loin
  },
  bolt: () => play('verrou', { g: 0.8, r: 1.12 }),
  /* Tir adverse : de près le claquement, de loin l'autre prise de son, faite à distance. Chaque arme garde sa signature. */
  enemy(d0, id, at = 0) {
    if (!IX[id]) id = 'fusil'; // jamais de tir muet
    const d = d0 * (PORTEE[id] || 0.8),
      far_ = PARTOUT[id] || 0; // sniper et pompe : jamais en dessous de ce volume, même à l'autre bout de la carte
    if (d < 30) thud(0.55 * far(d));
    if (id === 'sniper') frappe(0.3 + 0.5 / (1 + d0 * 0.05), 1200 + 16000 * Math.exp(-d0 / 28), at); // un tir de sniper adverse se sent, même de loin
    const k = clv((d - 5) / 26, 0, 1),
      g = far(d),
      f = 19000 * Math.exp(-d / 34),
      loud = far_ ? 1 : 0,
      big = ECHO[id] || 0.2;
    if (k < 0.97) play(id, { at, g: g * 0.95 * (1 - k) ** 0.7, r: vary(0.03), f, send: 0.2, big, loud });
    if (far_ && d0 < 40) play('grave', { at, g: 0.7 * far(d0), r: 1.15, send: 0, loud });
    if (k > 0.05 || far_) {
      const g2 = Math.max(g * 1.5 * k ** 0.6, far_ * clv(d0 / 18, 0, 1));
      play(id + '_loin', { at, g: g2, r: vary(0.03), f: Math.max(f + 1500, far_ ? 4200 : 0), send: 0.32, big: big * 1.3, loud });
    }
    if (id === 'pompe' && d < 16) play('pompe_arme', { g: 0.5 * far(d * 2), at: at + 0.17 / rate });
  },
  boltAt: (d) => play('verrou', { g: 1.05 * far(d * 0.8), r: 1.12, f: 16000 * Math.exp(-d / 60) }),
  reload(id = 'fusil', T = 1.4) {
    cut('rel');
    for (const [n, u] of REL[id] || REL.fusil) play(n, { g: 0.72, at: u * T, r: vary(0.02), tag: 'rel' });
  },
  reloadAt(id, T, d) {
    for (const [n, u] of REL[id] || REL.fusil) play(n, { g: 0.8 * far(d * 2.2), at: u * T, r: vary(0.02) });
  },
  draw() {
    cut('rel');
    play('degaine', { g: 0.8, r: vary(0.05) });
  },
  dry: (id) => play(VIDE[id] || 'fus_vide', { g: 0.9 }),
  swing: () => play('coup_vent', { g: 1, r: vary(0.06) }),
  butt: () => play('crosse', { g: 0.9, r: vary(0.05) }),
  // d en mètres entre la balle et la tête
  whiz: (d, big) => play('frole', { g: (big ? 1.1 : 0.8) * (1 - d / 2.4), r: big ? 0.8 : vary(0.1), send: 0.08 }),
  // la douille et ses rebonds ; en rafale, elles se font plus discrètes au lieu de s'empiler
  tink(id, d) {
    let n = 0;
    for (const v of live) if (v.tag === 'douille') n++;
    if (n < 7) play('douille_' + (IX['douille_' + id] ? id : 'fusil'), { g: 0.75 / (1 + d * 0.35) / (1 + n * 0.22), r: vary(0.04), send: 0.07, tag: 'douille' });
  },
  hit() {
    thud(0.35);
    play('corps', { g: 0.55, r: vary(0.06), send: 0.04 });
    play('marque', { g: 0.75, r: vary(0.02), dry: 1 });
  },
  head() {
    thud(0.4);
    play('tete', { g: 0.85, r: vary(0.02), send: 0.08 });
  },
  kill: () => play('elim', { g: 0.75, dry: 1 }),
  steel: () => play('cible', { g: 0.8, r: vary(0.05) }),
  wall: (d) => play('mur', { g: 0.95 * far(d * 1.5), r: vary(0.1), f: 18000 * Math.exp(-d / 40), send: 0.16 }),
  hurt: () => play('touche', { g: 0.95, r: vary(0.05), send: 0.03 }),
  // mes pas : juste assez pour sentir le sol
  step: (run) => play('pas', { g: run ? 0.27 : 0.17, r: vary(0.07), f: 2600, send: 0.04 }),
  // ceux des autres : une information. Un adversaire passe devant tout le reste, un coéquipier reste discret.
  stepAt: (d, run, foe) => play('pas_autre', { g: near(d) * (run ? 1.15 : 0.8) * (foe ? 1 : 0.35), r: vary(0.06), f: 16000 * Math.exp(-d / 30), send: 0.16, thru: 1 }),
  landAt: (d, foe) => play('chute', { g: near(d) * (foe ? 0.95 : 0.35), r: vary(0.06), send: 0.16, thru: 1 }),
  slideAt: (d, foe) => play('glisse', { g: near(d) * (foe ? 1.5 : 0.5), r: vary(0.05), send: 0.12, thru: 1 }),
  land: () => play('chute', { g: 0.62, r: vary(0.06) }),
  woosh: () => play('souffle', { g: 0.9, r: vary(0.08), send: 0.03 }),
  slide() {
    play('glisse', { g: 0.95, r: vary(0.05), send: 0.05 });
    play('tissu', { g: 0.8, r: vary(0.08) });
  },
  cloth: () => play('tissu', { g: 0.75, r: vary(0.1), send: 0.03 }),
  lock: () => play('laser', { g: 0.9 }),
  bt: () => play('ralenti', { g: 0.85, dry: 1 }),
  btOff: () => play('reprise', { g: 0.8, dry: 1 }),
  glass: (d = 0) => play('verre', { g: 0.85 * far(d), r: vary(0.05), f: 20000 * Math.exp(-d / 50), send: 0.2 }),
  gate: () => play('porte', { g: 0.8, dry: 1 }),
  win: () => play('gagne', { g: 0.8, dry: 1 }),
  fail: () => play('perdu', { g: 0.8, dry: 1 }),
  tick: () => play('tic', { g: 0.9, dry: 1 }),
  pop: () => play('clic_ui', { g: 0.9, dry: 1 }),
};
const FAM = {
  vArm: ['pistolet', 'fusil', 'pompe', 'sniper', 'bolt', 'enemy', 'boltAt', 'reload', 'reloadAt', 'draw', 'dry'],
  vMov: ['step', 'stepAt', 'landAt', 'slideAt', 'land', 'woosh', 'slide', 'cloth', 'swing'],
  vImp: ['butt', 'hit', 'head', 'kill', 'steel', 'wall', 'hurt', 'glass', 'whiz', 'tink'],
  vUi: ['lock', 'bt', 'btOff', 'gate', 'win', 'fail', 'tick', 'pop'],
};
export const S = {};
for (const k in FAM)
  for (const n of FAM[k])
    S[n] = (...a) => {
      if (!ac || !parts[k]) return;
      if (!bank) return SY.S[n]?.(...a);
      part = parts[k];
      fix = k === 'vUi'; // le ralenti ne ralentit pas l'interface
      S0[n](...a);
      part = 1;
      fix = false;
    };
