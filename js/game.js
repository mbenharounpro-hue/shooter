import * as THREE from 'three';
import { C, COVER, DEF, NETDEF, TUNE, WEAPONS, PRESETS, POMPE_HEAD, ZONE, falloff, gerbe, kitOk } from './config.js';
import {
  B,
  R,
  COURSE,
  GLASS0,
  ZONES,
  zoneAt,
  free,
  move,
  groundAt,
  ray,
  los,
  boxNormal,
  wallAt,
  ledge,
  coverAt,
  coverInfo,
  lowAhead,
  inside,
  sideNormal,
  setWorld,
  angleAt,
  AO,
  barAt,
  BARS,
  surToit,
  ARENE,
} from './level.js';
import { MAPS, FORMATS, buildMap } from './maps.js';
import {
  makeMan,
  setGun,
  setKit,
  drawTime,
  poseMan,
  hitSpheres,
  raySpheres,
  flinch,
  knock,
  V,
  wrap,
  cl,
  mix,
  sm,
  fwd,
  rgt,
} from './man.js';
import * as W from './world.js';
import * as Ph from './physics.js';
import * as Fx from './fx.js';
import * as A from './audio.js';
import { createNet } from './net.js';
import { createLobby } from './lobby.js';
import { createPrefs, sensRow, SKINS } from './prefs.js';
import { createStash } from './stash.js';
import { makeGun, OPT, OEIL } from './guns.js';
import { createMenu } from './menu.js';
import { createHud } from './hud.js';
import { createReel } from './reel.js';
import { showHit, warm, lod } from './body.js';
const $ = (s) => document.querySelector(s),
  S = A.S,
  rnd = (a = 1, b = 0) => b + Math.random() * (a - b),
  fr = (n, d = 1) => n.toFixed(d).replace('.', ',');
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('tps-' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('tps-' + k, JSON.stringify(v));
    } catch {}
  },
};
const QS = new URLSearchParams(location.search),
  TEST = window.__TEST;

// ---------- rendu ----------
const canvas = $('#c');
// Le navigateur peut refuser la 3D un instant (pilote qui redémarre) : on réessaie avant d'abandonner
const openGL = async () => {
  for (let i = 0; ; i++) {
    try {
      const powerPreference = i % 2 ? 'default' : 'high-performance';
      return new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference });
    } catch (e) {
      if (i > 3) {
        window.noGL = true;
        throw e;
      }
      $('#load').textContent = 'La carte graphique ne répond pas, nouvel essai…';
      await new Promise((r) => setTimeout(r, 900));
    }
  }
};
const rd = await openGL(),
  scene = new THREE.Scene(),
  base = new THREE.Group(), // la map d'entraînement, masquée pendant un match
  cam = new THREE.PerspectiveCamera(70, 1, 0.06, 600);
scene.add(base);
rd.shadowMap.enabled = true;
rd.shadowMap.type = THREE.PCFSoftShadowMap;
rd.toneMapping = THREE.NeutralToneMapping; // garde les couleurs franches
rd.toneMappingExposure = 1.0;
{
  const pm = new THREE.PMREMGenerator(rd);
  const env = new THREE.Scene();
  env.add(W.makeSky()); // les laques reflètent notre ciel
  scene.environment = pm.fromScene(env, 0, 0.1, 1000).texture;
  scene.environmentIntensity = 0.7;
}
scene.add(new THREE.HemisphereLight('#f4fbff', '#d6f2dc', 1.35));
const sun = new THREE.DirectionalLight('#fff6e2', 2.6),
  SUN = V(-0.5, 0.78, 0.46).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 110 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
let comp,
  quality = store.get('q', 2),
  lowT = 0;
// taille de l'affichage : suit la hauteur de la fenêtre, puis le réglage du joueur
function hudScale() {
  const k = cl(innerHeight / 1080, 0.6, 2) * (X.hud || 1),
    st = document.body.style;
  st.setProperty('--hz', k.toFixed(3));
  st.setProperty('--hr', cl(innerHeight / 1080, 0.75, 1.6).toFixed(3)); // ce qui entoure le viseur ne suit que la fenêtre
}
function resize() {
  hudScale();
  const w = innerWidth,
    h = innerHeight,
    pr = Math.min(devicePixelRatio, quality === 2 ? 1.5 : 1) * (quality ? 1 : 0.85) * X.res;
  rd.setPixelRatio(pr);
  rd.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  comp?.dispose?.();
  comp = Fx.makeComposer(rd, scene, cam, w * pr, h * pr, quality ? 4 : 2); // bords lissés à toutes les qualités
  comp.bloom.enabled = quality === 2 && X.bloom;
}
const setQ = (q, auto) => {
  quality = q;
  if (!auto) store.set('q', q);
  resize();
  document.querySelectorAll('[data-q]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.q === q));
};

// ---------- joueur ----------
const P = {
  me: true,
  name: 'Toi',
  p: { x: 0, y: 0, z: 5 },
  v: { x: 0, y: 0, z: 0 },
  h: 1.8,
  g: true,
  hp: 100,
  adr: 50,
  bt: 0,
  caught: false,
  slowK: 0.35, // vitesse du temps quand je suis pris dans le ralenti d'un autre
  st: 'move',
  t: 0,
  dd: { x: 0, z: -1 },
  ammo: WEAPONS.map((w) => w.mag),
  w: 0,
  kit: [0, 1, 2], // pistolet et deux armes longues
  lw: 1, // dernière arme longue en main
  rel: 0,
  cd: 0,
  combat: 0,
  sh: 1,
  lean: 0,
  crouch: false,
  coy: 0,
  wj: 0,
  wrCd: 0,
  hurtT: 9,
  inv: 0,
  wait: [],
  melT: 9,
  melCd: 0,
  chT: 0,
  style: 0,
  styleN: '',
  cover: null,
  cs: 1,
  blind: false,
};
let pm,
  map = null; // terrain du match en cours, ou rien : map d'entraînement
// tenue choisie : on reconstruit le mannequin
function wear() {
  if (pm) {
    Ph.unrag(pm);
    trash(pm);
  } else {
    P.kit = STASH.kit();
    P.lw = P.kit[1];
  }
  P.m = pm = makeMan(scene, { accent: '#19c3e6', ...SKINS[X.skin] });
  pm.fins = STASH.fins();
  setKit(pm, P.kit, P.lw);
  setGun(pm, WEAPONS[P.w]);
}
// équipement choisi dans les options : tout de suite hors combat, sinon au prochain retour en jeu
function takeKit(now) {
  const k = STASH.kit();
  if (String(k) === String(P.kit)) return;
  if (!now && NET.live && P.st !== 'dead') return feed('Nouvel équipement au prochain retour en jeu');
  P.kit = k;
  if (!k.includes(P.lw)) P.lw = k[1];
  if (!k.includes(P.w)) {
    P.w = P.lw;
    P.rel = P.chT = 0;
  }
  setKit(pm, k, P.lw);
  setGun(pm, WEAPONS[P.w]);
}
const trash = (m) => {
  scene.remove(m.root);
  m.root.traverse((o) => {
    if (o.userData.keep) return; // armes : géométries et matières partagées
    if (o.userData.skin) {
      o.skeleton.dispose(); // la peau est commune à tous, seule la couleur est propre
      return o.material.dispose();
    }
    o.geometry?.dispose();
    o.material?.dispose();
  });
};
const X = createPrefs({
  store,
  $,
  onSkin(me) {
    if (me) {
      wear();
      pose(0);
      NET.setSkin();
    } else for (const b of bots) if (b.net) b.look = null;
  },
  onBind() {
    hudS = {};
    LOB?.refresh();
  },
  onOpt: (k) => applyOpt(k),
  onReset(t) {
    if (t === 'souris') setSens(1.2);
    if (t === 'image') setQ(2);
    if (t === 'son') setVol(0.6);
    if (t === 'jeu') document.querySelector('[data-bt="1"]').click();
  },
  preview: (on, tab) => {
    showMe = on;
    showGun = on && tab !== 'tenue';
    if (on) STASH.draw();
  },
});
// réglages de la page Image et Son, appliqués tout de suite
let resT_ = 0;
function applyOpt(k) {
  if (k === 'res') {
    clearTimeout(resT_);
    resT_ = setTimeout(resize, 160); // une seule fois quand le curseur s'arrête
  }
  if (k === 'bloom') comp.bloom.enabled = quality === 2 && X.bloom;
  if (k === 'shadow') sun.castShadow = X.shadow;
  if (k === 'hud') hudScale();
  if (k === 'calme') document.body.classList.toggle('calme', X.calme);
  if (k === 'fps') $('#fps').hidden = !X.fps;
  if (k === 'casque') A.headphones(X.casque);
  if (k in A.parts) A.parts[k] = X[k];
}
/* Vignettes d'armes : rendues à la demande sur le bord de l'écran de jeu, juste avant l'image suivante, puis gardées. */
const thumbs = { q: [], got: new Map(), sc: null };
function snapGun(w, f, cb) {
  const k = w + ':' + f,
    u = thumbs.got.get(k);
  if (u) return cb(u);
  const o = thumbs.q.find((s) => s.k === k);
  o ? o.cb.push(cb) : thumbs.q.push({ k, w, f, cb: [cb] });
}
const SHOT = [[0.5, -0.06, -0.02], [1.2, -0.185, 0.012], [1.22, -0.17, 0.018], [1.68, -0.335, 0.035]]; // prettier-ignore
/* Silhouettes d'armes pour l'affichage : tirées des vrais modèles, vus de profil, une seule fois. */
function silhouettes() {
  const sc = new THREE.Scene(),
    c = new THREE.OrthographicCamera(),
    W0 = 384,
    rt = new THREE.WebGLRenderTarget(W0, 192, { samples: 4 }),
    bg = rd.getClearColor(new THREE.Color()).clone(),
    ba = rd.getClearAlpha();
  sc.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, toneMapped: false });
  for (const w of WEAPONS) {
    const o = makeGun(w.id);
    sc.add(o);
    const b = new THREE.Box3().setFromObject(o),
      z = b.getSize(V()),
      m = b.getCenter(V()),
      H0 = Math.min(192, Math.max(48, Math.round((W0 * z.y) / z.z))),
      k = (z.z / 2) * 1.02;
    Object.assign(c, { left: -k, right: k, top: (k * H0) / W0, bottom: (-k * H0) / W0, near: 0.1, far: 20 });
    c.position.set(-6, m.y, m.z);
    c.lookAt(6, m.y, m.z);
    c.updateProjectionMatrix();
    rt.setSize(W0, H0);
    rd.setRenderTarget(rt);
    rd.setClearColor('#000', 0);
    rd.clear();
    rd.render(sc, c);
    const px = new Uint8Array(W0 * H0 * 4);
    rd.readRenderTargetPixels(rt, 0, 0, W0, H0, px);
    const cv = document.createElement('canvas');
    cv.width = W0;
    cv.height = H0;
    const x = cv.getContext('2d'),
      im = x.createImageData(W0, H0);
    for (let j = 0; j < H0; j++) for (let i = 0; i < W0; i++) im.data[((H0 - 1 - j) * W0 + i) * 4 + 3] = px[(j * W0 + i) * 4];
    x.putImageData(im, 0, 0);
    HUD.sil(w.id, cv.toDataURL());
    sc.remove(o);
  }
  rd.setRenderTarget(null);
  rd.setClearColor(bg, ba);
  rt.dispose();
}
let silOk = false;
function takeShots() {
  if (!silOk) {
    silOk = true;
    silhouettes();
  }
  if (!thumbs.q.length) return;
  if (!thumbs.sc) {
    const s = (thumbs.sc = new THREE.Scene()),
      l = new THREE.DirectionalLight('#ffffff', 2.6);
    l.position.set(2, 4, -1.4);
    s.add(l, new THREE.HemisphereLight('#ffffff', '#9fc4dd', 0.7));
    s.environment = scene.environment;
    s.environmentIntensity = 0.9;
    s.background = new THREE.Color('#d9f1fd');
    thumbs.cam = new THREE.PerspectiveCamera(26, 2, 0.01, 10);
    thumbs.cv = document.createElement('canvas');
    thumbs.cv.width = 264;
    thumbs.cv.height = 132;
  }
  const pr = rd.getPixelRatio(),
    w = Math.min(264, Math.floor(rd.domElement.width / pr)),
    h = Math.floor(w / 2),
    t0 = performance.now();
  rd.setRenderTarget(null);
  rd.setScissorTest(true);
  rd.setViewport(0, 0, w, h);
  rd.setScissor(0, 0, w, h);
  while (thumbs.q.length && performance.now() - t0 < 14) {
    const o = thumbs.q.shift(),
      g = makeGun(WEAPONS[o.w].id, o.f),
      [d, z, y] = SHOT[o.w];
    thumbs.sc.add(g);
    thumbs.cam.position.set(d * 0.97, y + d * 0.16, z - d * 0.2);
    thumbs.cam.lookAt(0, y, z);
    rd.render(thumbs.sc, thumbs.cam);
    thumbs.cv.getContext('2d').drawImage(rd.domElement, 0, rd.domElement.height - h * pr, w * pr, h * pr, 0, 0, 264, 132);
    const u = thumbs.cv.toDataURL('image/jpeg', 0.86);
    thumbs.got.set(o.k, u);
    o.cb.forEach((c) => c(u));
    thumbs.sc.remove(g);
  }
  rd.setScissorTest(false);
  rd.setViewport(0, 0, rd.domElement.width / pr, rd.domElement.height / pr);
}
const STASH = createStash({
  store,
  $,
  S,
  feed: (v) => HUD.coin(v),
  snap: snapGun,
  onEquip() {
    pm.fins = STASH.fins();
    if (showGun && !started && P.kit.includes(STASH.weapon())) P.w = STASH.weapon();
    setKit(pm, P.kit, P.lw);
    setGun(pm, WEAPONS[P.w]);
    NET.setSkin();
  },
  onKit: () => takeKit(),
});
const sayK = (t) => t.replace(/\{(\w+)\}( ·)?/g, (_, c) => '[' + X.key(c) + ']');
const say = (t) => t.replace(/\{(\w+)\}/g, (_, c) => X.key(c)); // consignes : touche réelle du joueur
let showMe = false,
  showGun = false,
  hudS = {},
  LOB = null;
wear();
let yaw = 0,
  pitch = -0.04,
  sens = store.get('sens', 1.2),
  aimAmt = 0,
  camP = V(0, 1.6, 8),
  camH = 1.62,
  shake = 0,
  kick = 0,
  punch = 0, // resserrement bref du champ de vision à l'élimination
  camRoll = 0,
  camRollV = 0,
  dipY = 0,
  dipV = 0,
  airVy = 0,
  wasG = true,
  slowAmt = 0,
  caughtAmt = 0,
  btPop = 9, // secondes réelles depuis l'entrée dans le ralenti
  btPopK = 0,
  camAhead = 1,
  camYaw = 0,
  camW = 0,
  camLift = 0,
  camSide = 0,
  camSh = 0.62,
  camD = 3.1,
  ts = 1,
  now = 0;

// ---------- entrées ----------
const K = {},
  hit = new Set();
let M0 = false,
  M0p = false,
  M2 = false,
  playing = false,
  free_ = false,
  tabHeld = false,
  started = false,
  scoped = false;
// Les touches arrivent ici déjà traduites : le jeu ne connaît que les noms d'origine (voir prefs.js)
const ACT = new Set(['Space', 'Tab', 'ShiftLeft', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyC', 'KeyR', 'KeyQ', 'KeyX', 'KeyZ', 'KeyT', 'KeyV', 'KeyG', 'KeyB', 'Digit1', 'Digit2', 'Digit3', 'WheelUp', 'WheelDown']); // prettier-ignore
function press(c, again) {
  if (c === 'Tab') {
    if (NET.on) tabHeld = true;
    else if (!again) togglePanel();
    return;
  }
  if (!playing) return;
  if (c === 'Mouse0') {
    if (REEL?.on) return REEL.next();
    if (watching()) return NET.nextSpec();
    M0 = M0p = true;
  } else if (c === 'Mouse2') M2 = X.aimToggle ? !M2 : true;
  else if (c === 'WheelDown' || c === 'WheelUp') {
    if (!again) swap(P.kit[(P.kit.indexOf(P.w) + (c === 'WheelDown' ? 1 : 2)) % 3]);
  } else {
    if (!again) hit.add(c);
    K[c] = true;
    if (c === 'ShiftLeft' && X.aimToggle) M2 = false;
  }
}
function release(c) {
  if (c === 'Mouse0') M0 = false;
  else if (c === 'Mouse2') M2 = X.aimToggle && M2;
  else if (c === 'Tab') tabHeld = false;
  else if (c) K[c] = false;
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') return free_ && playing && pause();
  const c = X.act(e.code);
  if (!c || (c === 'Tab' && !(started && $('#menu').hidden && (playing || !NET.on)))) return;
  if (c === 'Tab' || (playing && (ACT.has(c) || c.startsWith('Mouse')))) e.preventDefault();
  if (e.repeat && c.startsWith('Mouse')) return;
  press(c, e.repeat);
});
addEventListener('keyup', (e) => release(X.act(e.code)));
const letGo = () => {
  for (const k in K) K[k] = false;
  M0 = M2 = tabHeld = false;
};
addEventListener('blur', letGo);
canvas.addEventListener('mousedown', (e) => {
  if (!playing) return;
  if (!document.pointerLockElement && !free_) lock();
  if (e.button) e.preventDefault(); // ni page précédente, ni défilement automatique
  const c = X.act('Mouse' + e.button);
  if (c) press(c);
});
addEventListener('mouseup', (e) => {
  if (e.button > 2 && playing) e.preventDefault();
  release(X.act('Mouse' + e.button));
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
let wheelT = 0;
addEventListener(
  'wheel',
  (e) => {
    const t = performance.now();
    if (!playing || !e.deltaY || t - wheelT < 70) return; // un cran = une action
    wheelT = t;
    const c = X.act(e.deltaY > 0 ? 'WheelDown' : 'WheelUp');
    if (!c) return;
    press(c);
    setTimeout(() => release(c), 90);
  },
  { passive: true },
);
addEventListener('mousemove', (e) => {
  if (!playing || !(document.pointerLockElement || free_)) return;
  // saut parasite juste après le verrouillage ; ensuite un geste ample et rapide doit passer en entier
  const big = performance.now() - lockAt < 250 ? 200 : 2500;
  if (Math.abs(e.movementX) > big || Math.abs(e.movementY) > big) return;
  const k = 0.0021 * sens * (scoped ? X.sScope : mix(1, X.sAim * (viseFov(wpn().id, fpv.cam) / 48), aimAmt));
  yaw = wrap(yaw - e.movementX * k);
  pitch = cl(pitch - e.movementY * k * (X.invY ? -1 : 1), -1.25, 1.15);
});
let locked = false,
  lockAt = 0;
const noLock = () => {
  free_ = !locked; // déjà obtenu une fois : le refus est passager (Échap récent), un clic dans l'image réessaie
};
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) {
    locked = true;
    lockAt = performance.now();
  }
  if (!document.pointerLockElement && playing && !free_) pause();
});
document.addEventListener('pointerlockerror', noLock);
function lock() {
  try {
    /* Souris brute : le système n'accélère plus le mouvement, un même geste donne toujours le même angle.
       Refusé par certains navigateurs : on verrouille alors normalement. */
    if (!X.brute) canvas.requestPointerLock()?.catch?.(noLock);
    else
      canvas.requestPointerLock({ unadjustedMovement: true })?.catch?.((e) => {
        if (e?.name === 'NotSupportedError') canvas.requestPointerLock()?.catch?.(noLock);
        else noLock();
      });
  } catch {
    free_ = true;
  }
}
function pause() {
  playing = false;
  letGo();
  if (!$('#panel').hidden) return;
  $('#menu').hidden = false;
  $('#play').textContent = 'Reprendre';
  $('#resume').hidden = false;
  X.help();
  MENU.go(NET.on ? 'multi' : 'jouer');
}
function play() {
  X.show(false);
  $('#menu').hidden = true;
  $('#panel').hidden = true;
  A.start();
  canvas.focus();
  lock();
  playing = true;
  if (!started) {
    started = true;
    document.body.classList.add('on');
    if (!NET.on) toast('Hub', say('Choisis une zone. {Tab} ouvre les réglages.'));
  }
  NET.enter();
}
$('#play').onclick = $('#resume').onclick = play;
const MENU = createMenu({
  $,
  onGo(s) {
    X.show(s === 'equip');
    $('#solobox').hidden = NET.on;
    LOB?.refresh();
  },
});
// départ direct dans une zone d'entraînement
function startAt(z) {
  if (NET.on || !window.ready) return;
  leaveVisit();
  if (P.st === 'dead') respawn();
  if (z === 'parcours') {
    resetRun();
    tp(COURSE[0].at);
  } else if (z === 'atelier') {
    tp([32.4, 0, -18, -Math.PI / 2]);
  } else if (z === 'arene') {
    tp([0, 0, 16.2, Math.PI]);
    if (!arena.n) setArena(3);
  } else tp([14.2, 0, 0, -Math.PI / 2]);
  pitch = 0;
  play();
  if (z === 'stand') toast('Stand de tir', say('{KeyT} lance une série de 30 s'));
}
for (const b of document.querySelectorAll('[data-z]')) b.onclick = () => startAt(b.dataset.z);
// visite d'une carte de match, seul : {KeyT} fait le tour des points de départ
let visit = null,
  vf = FORMATS.includes(store.get('visite')) ? store.get('visite') : 5;
function visitSpot() {
  const [a, b] = map.spawns,
    L = [a[0], b[0], ...a.slice(1), ...b.slice(1)];
  tp(L[visit.k++ % L.length]);
  mkGlass();
}
function leaveVisit() {
  if (!visit) return;
  visit = null;
  world(null);
  tp([0, 0, 5, 0]);
}
function visitMap(i) {
  if (NET.on || !window.ready) return;
  if (P.st === 'dead') respawn();
  visit = { i, k: 0 };
  world(buildMap(i, vf));
  visitSpot();
  P.inCov = false;
  pose(0);
  play();
  toast(MAPS[i].n, MAPS[i].d);
}
{
  const seg = $('#vfmt');
  const mark = () => [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', FORMATS[i] === vf));
  for (const n of FORMATS) {
    const b = document.createElement('button');
    b.textContent = n + ' contre ' + n;
    b.onclick = () => {
      store.set('visite', (vf = n));
      mark();
    };
    seg.append(b);
  }
  mark();
  MAPS.forEach((m, i) => {
    const b = document.createElement('button'),
      t = document.createElement('small');
    t.textContent = m.d;
    b.append(m.n, t);
    b.onclick = () => visitMap(i);
    $('#maps').append(b);
  });
}
function togglePanel() {
  const p = $('#panel');
  if (p.hidden) {
    p.hidden = false;
    playing = false;
    letGo();
    document.exitPointerLock?.();
    $('#menu').hidden = true;
  } else play();
}

// ---------- interface ----------
let toastT = 0;
const toast = (t, s = '') => {
  $('#toast b').textContent = t;
  $('#toast span').textContent = s;
  $('#toast').classList.add('v');
  toastT = 2.6;
};
const HUD = createHud($, { key: (c) => X.key(c), weapons: WEAPONS });
const feed = (t, c = '') => HUD.note(t, c);
const nums = Array.from({ length: 14 }, () => {
  const e = document.createElement('i');
  $('#nums').append(e);
  return { e, t: 0, p: V() };
});
let ni = 0;
const num = (p, t, c) => {
  if (!X.nums) return;
  const n = nums[(ni = (ni + 1) % 14)];
  n.p.set(p.x + rnd(0.15, -0.15), p.y + 0.1, p.z);
  n.t = 0.8;
  n.e.textContent = t;
  n.e.className = c || '';
};
let hm = 0,
  hmK = '';
const mark = (k) => {
  hm = 0.16;
  hmK = k;
};
// lecteur de mouvement : découpe chaque action en phases mesurées
const SEG = {
  dive: ['Vol', '#ffb44a'],
  land: ['Au sol', '#ffe066'],
  getup: ['Relevé', '#cfe6f2'],
  slide: ['Glissade', '#8fe04a'],
  roll: ['Roulade', '#ffe066'],
  lroll: ['Roulade au sol', '#ffe066'],
  vault: ['Franchissement', '#8fe04a'],
  mantle: ['Escalade', '#8fe04a'],
  wallrun: ['Wallrun', '#8fe04a'],
  wallclimb: ['Course verticale', '#8fe04a'],
  flip: ['Salto', '#ff9ed0'],
  corner: ['Corner swing', '#8fe04a'],
  barre: ['Balancier', '#8fe04a'],
  hang: ['Suspendu', '#c9b3ff'],
  air: ['Saut', '#9fdcf2'],
};
let seq = [],
  seqEnd = 0;
function track(st, dt) {
  const l = seq.at(-1);
  if (st === 'move') {
    if (l && !l.done) {
      seq.forEach((s) => (s.done = 1));
      seqEnd = now;
    }
    return;
  }
  if (l && !l.done && l.st === st) {
    l.t += dt;
    return;
  }
  if (!l || l.done) seq = [];
  seq.push({ st, t: dt });
}

// ---------- ralenti par ligne de vue ----------
const head = (o) => ({ x: o.p.x, y: o.p.y + Math.max(0.35, o.h - 0.18), z: o.p.z });
const links = new THREE.LineSegments(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(96), 3)),
  new THREE.LineBasicMaterial({ color: '#ff6a3c', transparent: true, opacity: 0.6, toneMapped: false }),
);
links.frustumCulled = false;
scene.add(links);
/* Portée du ralenti : plein effet de près, puis il s'affaiblit avec la distance. Et une ligne de vue coupée une fraction
   de seconde (poteau, coin de caisse) ne fait pas clignoter le temps. */
const btForce = (a, b) => mix(C.slow, Math.max(C.slow, 0.8), cl((Math.hypot(a.x - b.x, a.z - b.z) - 16) / 28, 0, 1)),
  BT_HOLD = 0.22;
function bulletTime(dt) {
  P.bt = Math.max(0, P.bt - dt);
  const L = [],
    all = bots.filter((b) => b.alive),
    live = all.filter((b) => !pal(b)), // en équipe, le ralenti ne touche que l'adversaire
    pals = all.filter(pal);
  for (const b of bots) {
    b.caught = 0;
    if (!b.net) b.bt = Math.max(0, b.bt - dt);
  }
  const ph = head(P);
  if (P.bt > 0) {
    for (const b of live)
      if (los(ph, head(b))) {
        b.caught = 1;
        b.btH = BT_HOLD;
        L.push(ph, head(b));
      } else if ((b.btH -= dt) > 0) b.caught = 1;
    for (const b of live)
      if (!b.caught) {
        const s = live.find((o) => o.caught === 1 && o !== b && los(head(o), head(b)));
        if (s) {
          b.caught = 2;
          L.push(head(s), head(b));
        }
      }
  }
  let by = null;
  if (P.bt <= 0) by = live.find((b) => b.bt > 0 && los(head(b), ph));
  if (by) L.push(head(by), ph);
  else if (P.bt <= 0 && NET.on)
    for (const b of live)
      if (b.bt > 0 && !by) {
        const r = pals.find((o) => los(head(b), head(o)) && los(head(o), ph));
        if (r) L.push(head((by = b)), head(r), head(r), ph);
      }
  if (by) {
    P.btBy = by;
    P.btH = BT_HOLD;
  } else if (P.bt <= 0 && P.btBy?.alive && P.btBy.bt > 0 && (P.btH -= dt) > 0) by = P.btBy;
  const was = P.caught;
  P.caught = !!by;
  if (by) {
    const w = btForce(by.p, P.p);
    P.slowK = was ? P.slowK + (w - P.slowK) * (1 - Math.exp(-5 * dt)) : w;
  }
  if (P.caught && !was) {
    btPop = 0;
    btPopK = 0.5;
    S.bt();
  }
  for (const b of live) b.ts = b.bt > 0 ? C.slow : b.caught ? btForce(b.p, P.p) : 1;
  const a = links.geometry.attributes.position;
  L.slice(0, 32).forEach((q, i) => a.setXYZ(i, q.x, q.y - 0.25, q.z));
  links.geometry.setDrawRange(0, Math.min(32, L.length));
  a.needsUpdate = true;
  links.material.color.set(by ? '#a878ff' : '#ff6a3c');
}
const goSlow = (d, cost) => {
  P.adr -= cost;
  P.bt = P.btD = d;
  P.btC = cost;
  btPop = 0;
  btPopK = 1;
  S.bt();
};
// Couper son ralenti rend la moitié de ce qui n'a pas servi
const cutSlow = () => {
  P.adr = Math.min(100, P.adr + (P.btC || 0) * (P.bt / (P.btD || 1)) * 0.5);
  P.bt = 0;
};

// ---------- mouvements ----------
const setH = (t) => {
  if (t <= P.h || free(P.p.x, P.p.y, P.p.z, t)) P.h = t;
  else if (t > 1.05 && P.h < 1.05 && free(P.p.x, P.p.y, P.p.z, 1.05)) P.h = 1.05;
};
// S'accroupir et se relever : vitesse constante, de plus en plus lente si on enchaîne. La zone touchée suit la même courbe.
const STAND = 1.8,
  LOW = 1.02;
const glideH = (t, dt) => {
  const v = ((STAND - LOW) / C.crouchTime / (1 + 0.45 * cl((P.duck || 0) - 1, 0, 3))) * (P.inCov ? 2 : P.softOn ? 1.9 : 1) * dt,
    h = P.h + cl(t - P.h, -v, v);
  P.ducking = !P.inCov && !P.softOn && Math.abs(t - h) > 0.02;
  if (h <= P.h || free(P.p.x, P.p.y, P.p.z, h)) P.h = h;
};
/* Élan : enchaîner proprement des mouvements accélère le sprint. Il récompense les déplacements, jamais le duel :
   viser, tirer, être touché ou s'arrêter l'efface. */
const flow = (g) => {
  P.flow = Math.min(1, (P.flow || 0) + g);
  P.flowT = C.flowHold;
};
/* Figures : varier paie, répéter ne rapporte presque rien. La mémoire couvre les six dernières secondes.
   Seul, la première réussite de chaque figure est notée dans un carnet. */
const FIGS = ['speed vault', 'montée rapide', 'roue', 'walljump', 'roulade de réception', 'impulsion', 'vault 360', 'salto', 'salto mural', 'rebond plongé', 'coup de pied sauté', 'suspension', 'plongeon de fenêtre', 'course verticale', 'corner swing', 'balancier', 'par-dessus le mur', 'bond de côté', 'passage d’angle']; // prettier-ignore
const figs = [];
function fig(n, g) {
  while (figs.length && now - figs[0].t > 6) figs.shift();
  const rep = figs.some((q) => q.n === n);
  figs.push({ n, t: now });
  const kinds = new Set(figs.map((q) => q.n)).size;
  flow(g * (rep ? 0.35 : 1 + 0.12 * Math.min(3, kinds - 1)));
  if (NET.live || !playing) return;
  const L = store.get('figures', []);
  if (FIGS.includes(n) && !L.includes(n)) {
    L.push(n);
    store.set('figures', L);
    toast(n[0].toUpperCase() + n.slice(1), 'Nouvelle figure · ' + L.length + ' sur ' + FIGS.length);
  } else if (!rep && kinds > 2) feed('Enchaînement · ' + kinds + ' figures différentes');
}
const go = (st) => {
  P.st = st;
  P.t = 0;
};
const hsp = () => Math.hypot(P.v.x, P.v.z),
  setHs = (s) => {
    const h = hsp();
    if (h > 0.01) {
      P.v.x *= s / h;
      P.v.z *= s / h;
    }
  };
// Ouverture au-dessus d'un muret : un linteau entre 0,9 et 1,8 m plus haut, c'est une fenêtre
const opening = (o) => {
  const b = o.b;
  for (const q of B)
    if (q.y1 > o.y + 0.9 && q.y1 < o.y + 1.8 && q.x1 < b.x2 && q.x2 > b.x1 && q.z1 < b.z2 && q.z2 > b.z1) return true;
  return false;
};
function lift(o, dir) {
  const b = o.b,
    vault = b.t !== 'stair' && o.rel < 1.35 && (dir.x ? b.x2 - b.x1 : b.z2 - b.z1) < 1.4,
    sp = Math.max(hsp(), vault ? 6.8 : 3.5);
  P.dd = dir;
  const quick = K.ShiftLeft;
  if (vault) {
    leap(o, dir, quick ? Math.max(sp * 1.12, C.sprint * 1.12) : sp, quick);
    /* Fenêtre : on passe les pieds devant, la jambe droite tendue casse la vitre. La tête la première, c'est le shootdodge. */
    if (opening(o)) {
      P.lift.win = true;
      /* L'ouverture est à peine plus large que les épaules : pris de biais ou au bord, l'élan ramène le corps dans l'axe,
         au lieu de laisser une jambe dans le montant. */
      const ax = dir.x ? 'z' : 'x',
        c = P.p[ax],
        g = panes.find((q) => q.ax !== ax && c > q[ax + '1'] - R && c < q[ax + '2'] + R && Math.abs(q.at - (o.b[q.ax + '1'] + o.b[q.ax + '2']) / 2) < 0.4 && Math.abs(q.y1 - o.y) < 0.2) || o.b, // prettier-ignore
        m = Math.min(0.55, (g[ax + '2'] - g[ax + '1']) / 2);
      P.lift.ax = ax;
      P.lift.at = cl(c, g[ax + '1'] + m, g[ax + '2'] - m);
      P.styleN = 'coup de pied dans la vitre';
      S.woosh();
    }
    return;
  }
  if (quick && hurdle(o, dir, sp)) return;
  /* Montée rapide, Maj maintenu : une seule main, une jambe passe par-dessus l'arête et on se relève dans sa course.
     Il faut la place de se tenir debout, sinon montée normale. */
  const deep = dir.x ? b.x2 - b.x1 : b.z2 - b.z1,
    in_ = o.d + Math.min(0.75, deep - 0.45); // debout, un pas après le bord
  if (
    quick &&
    b.t !== 'stair' &&
    o.rel > (P.g ? 0.95 : 0.5) &&
    deep > 1.25 &&
    free(P.p.x + dir.x * in_, o.y + 0.03, P.p.z + dir.z * in_, STAND)
  ) {
    P.lift = {
      fast: true,
      y0: P.p.y,
      y1: o.y + 0.02,
      T: 0.26 + 0.11 * o.rel,
      sp: deep > 1.9 ? Math.max(sp * 0.9, 5.2) : 2.5, // la course reprend, sauf sur un mur étroit
      rel: o.rel,
      plant: { x: P.p.x + dir.x * (o.d + 0.05), y: o.y, z: P.p.z + dir.z * (o.d + 0.05) },
      go: in_,
      gone: 0,
      b,
    };
    P.style = 1;
    P.styleN = 'montée rapide';
    P.side = 1;
    P.v.x = P.v.y = P.v.z = 0;
    P.crouch = P.inCov = false;
    go('mantle');
    S.cloth();
    S.woosh();
    return;
  }
  // plus c'est haut, plus c'est long : 0,34 s pour une marche, 0,6 s pour un rebord à bout de bras
  P.lift = {
    y0: P.p.y,
    y1: o.y + 0.02,
    T: 0.24 + 0.17 * o.rel,
    sp,
    rel: o.rel,
    plant: { x: P.p.x + dir.x * (o.d + 0.05), y: o.y, z: P.p.z + dir.z * (o.d + 0.05) },
    go: o.d + Math.min(R + 0.12, (dir.x ? b.x2 - b.x1 : b.z2 - b.z1) / 2 + 0.05), // sur un mur fin, on s'arrête au milieu
    b,
  };
  P.style = 1;
  P.styleN = 'escalade';
  P.side = Math.random() < 0.5 ? 1 : -1;
  P.v.x = P.v.y = P.v.z = 0;
  go('mantle');
  S.cloth();
}
/* Par-dessus un mur fin et haut, Maj maintenu et en avançant : on attrape l'arête, les jambes passent sur le côté au ras du mur
   et on retombe de l'autre côté dans sa course, sans s'arrêter en équilibre dessus. Sans Maj, on monte dessus comme avant. */
function hurdle(o, dir, sp) {
  const b = o.b,
    deep = dir.x ? b.x2 - b.x1 : b.z2 - b.z1,
    f = fwd(yaw),
    r = rgt(yaw),
    iz = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0),
    ix = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0);
  if (b.t === 'stair' || deep > 1.2 || o.rel < 0.95 || (f.x * iz + r.x * ix) * dir.x + (f.z * iz + r.z * ix) * dir.z < 0.3) return false;
  const go_ = o.d + deep + R + 0.12,
    at = (s, y, h) => free(P.p.x + dir.x * s, y, P.p.z + dir.z * s, h);
  for (const s of [o.d, o.d + deep / 2, o.d + deep, go_]) if (!at(s, o.y + 0.03, 1.05)) return false;
  if (groundAt(P.p.x + dir.x * go_, P.p.z + dir.z * go_, o.y + 0.1) < -3) return false; // jamais dans le vide
  const near = Math.max(0, o.d - R - 0.03),
    T = 0.3 + 0.1 * o.rel + 0.1 * deep;
  P.lift = {
    b,
    T,
    near,
    far: go_ - near,
    out: o.d + deep + 0.04,
    gone: 0,
    sp: Math.max(5.4, Math.min(sp, C.sprint)),
    y0: P.p.y,
    y1: o.y + 0.02,
    rel: o.rel,
    plant: { x: P.p.x + dir.x * (o.d + 0.05), y: o.y, z: P.p.z + dir.z * (o.d + 0.05) },
  };
  P.style = 1;
  P.styleN = 'par-dessus le mur';
  P.side = 1;
  P.v.x = P.v.y = P.v.z = 0;
  P.g = P.crouch = P.inCov = P.canTop = false;
  go('over');
  S.cloth();
  S.woosh();
  return true;
}
/* Franchissement au vol : une seule courbe, sans arrêt au pied du muret.
   La vitesse au sol ne change pas, le corps monte avant la face, culmine au milieu et retombe avec la vraie gravité.
   Les pieds étant repliés, le point bas du personnage peut passer un peu sous l'arête. */
function leap(o, dir, sp, fast) {
  const b = o.b,
    w = dir.x ? b.x2 - b.x1 : b.z2 - b.z1,
    to = Math.max(0.02, o.d - 0.12),
    tF = Math.max(fast ? 0.08 : 0.12, to / sp), // face avant
    tM = tF + (w / 2 + 0.12) / sp, // sommet
    tB = tF + (w + 0.45) / sp, // dégagé
    fall = Math.sqrt((2 * Math.max(0.3, o.y - P.p.y)) / C.gravity);
  P.lift = {
    b,
    sp,
    fast,
    s0: to / tF,
    tF,
    tM,
    tB,
    T: tM + fall,
    y0: P.p.y,
    yA: o.y - 0.04,
    rel: o.rel,
    plant: { x: P.p.x + dir.x * (o.d + Math.min(0.3, w * 0.45)), y: b.y2, z: P.p.z + dir.z * (o.d + Math.min(0.3, w * 0.45)), w },
  };
  P.style = 1;
  P.styleN = fast ? 'speed vault' : 'franchissement';
  P.side = 1;
  P.skip = b;
  P.crouch = P.inCov = false;
  go('vault');
  S.cloth();
}
/* Roue par-dessus le mur : en plein wallrun, une main sur l'arête et le corps bascule de l'autre côté sans ralentir.
   Le trajet est fixé au départ et on ne tire qu'à la sortie : rapide, mais lisible pour celui d'en face. */
function wheel(o, n, t, w, wl) {
  const b = o.b,
    i = { x: -n.x, z: -n.z },
    deep = i.x ? b.x2 - b.x1 : b.z2 - b.z1,
    thin = deep < 0.95, // mur fin : on passe de l'autre côté
    need = o.d + (thin ? deep + R + 0.12 : R + 0.3),
    sp = cl(hsp(), C.wallrunSpeed * 0.9, C.sprint * (1 + C.flowMax)),
    T = 0.42 + 0.1 * o.rel,
    y1 = o.y + 0.02;
  // sortie : où l'on veut aller, jamais en arrière vers le vide
  let ex = t.x * 0.8 + i.x * 0.35 + (wl ? w.x * 1.6 : 0),
    ez = t.z * 0.8 + i.z * 0.35 + (wl ? w.z * 1.6 : 0);
  const back = ex * i.x + ez * i.z;
  if (back < 0.15) {
    ex += i.x * (0.15 - back);
    ez += i.z * (0.15 - back);
  }
  const l = Math.hypot(ex, ez) || 1;
  for (const [k, q] of [
    [0.45, 0.5],
    [0.7, 0.85],
    [1, 1],
  ])
    if (!free(P.p.x + t.x * sp * T * k * 0.8 + i.x * need * q, y1 + 0.02, P.p.z + t.z * sp * T * k * 0.8 + i.z * need * q, 1.05))
      return false;
  P.lift = {
    b,
    sp,
    T,
    t,
    i,
    e: { x: ex / l, z: ez / l },
    need,
    y0: P.p.y,
    y1,
    rel: o.rel,
    plant: { x: P.p.x + t.x * sp * T * 0.3 + i.x * (o.d + 0.1), y: o.y, z: P.p.z + t.z * sp * T * 0.3 + i.z * (o.d + 0.1) },
  };
  P.dd = t;
  P.style = 1;
  P.styleN = 'roue';
  P.side = i.x * -t.z + i.z * t.x > 0 ? 1 : -1; // côté du mur
  P.skip = b;
  P.canTop = P.crouch = P.inCov = false;
  go('wheel');
  S.cloth();
  S.woosh();
  return true;
}
/* Salto : un tour complet dans le sens `d`, corps groupé. On ne tire pas avant la fin du tour,
   et toucher le sol avant de l'avoir bouclé coûte une réception lourde. */
const FLIP = 0.5, // salto libre
  WFLIP = 0.6; // salto depuis un mur
function flip(d, T, n, g) {
  P.dd = d;
  P.fl = { T, n, g };
  P.flU = true; // un seul par saut
  P.crouch = P.inCov = false;
  P.tuck = 0;
  P.leapT = null;
  P.lrT = 0;
  P.style = 1;
  P.styleN = n;
  go('flip');
  S.cloth();
  S.woosh();
}
/* Corner swing, seulement aux barres d'angle rouges : on saute vers la barre, la main l'attrape toute seule et le corps
   fouette autour de l'angle, à la vitesse de la course ou un peu plus : c'est une esquive. On en sort toujours lancé ;
   E, une fois tourné vers la sortie, propulse encore plus vite et plus haut. */
const CR = 0.98, // rayon du pivot
  CGO = 0.55; // part du tour à partir de laquelle E propulse
function pivote(q) {
  const a0 = q.al < 0 ? Math.atan2(-q.al, q.lat) : 0,
    lead = Math.max(0, q.al);
  P.cn = { ...q, a0, lead, y: q.b.y, v0: cl(hsp(), 8.4, 10.5), s: 0, T: lead + (Math.PI / 2 - a0) * CR, y0: P.p.y, view: !M2 && P.combat <= 0.2, g: { x: q.x, y: q.b.y, z: q.z } };
  P.dd = { ...q.t1 };
  P.crouch = P.inCov = false;
  P.tuck = P.lrT = 0;
  P.leapT = P.skip = P.over = null;
  P.wj = 0;
  P.flU = false;
  P.style = 1;
  P.styleN = 'corner swing';
  setH(STAND);
  go('corner');
  S.cloth();
  S.land();
}
/* Balancier : attrapée en l'air, la barre renvoie le corps devant et plus haut.
   an : angle du corps sous la barre, négatif derrière, positif devant. */
const BL = 1.02; // de la barre au bassin
function barre(q) {
  P.br = { ...q, w: cl(q.s / 1.8, 3.9, 5.2), an: -cl(Math.asin(cl(q.back / BL, 0, 0.75)), 0.05, 0.85), g: { x: q.x, y: q.b.y, z: q.z }, f: { x: P.p.x, y: P.p.y, z: P.p.z } };
  P.dd = { ...q.d };
  P.crouch = false;
  P.tuck = P.lrT = 0;
  P.leapT = P.skip = P.over = null;
  P.wj = 0;
  P.flU = false;
  P.style = 1;
  P.styleN = 'balancier';
  setH(STAND);
  go('barre');
  S.cloth();
  S.land();
}
// grand mur devant soi, même fin et même collé contre : on sonde de tout près jusqu'à `max`
const bigWall = (dx, dz, max) => {
  for (let d = 0.1; d < max + 0.1; d += 0.15) {
    const q = wallAt(P.p, dx, dz, Math.min(d, max));
    if (q) return q.b.y2 - P.p.y > 1.9 ? q : null;
  }
  return null;
};
/* Course verticale : deux ou trois pas droit vers le haut d'une paroi. Une seule fois avant de retoucher le sol.
   Venue d'une course au mur, elle garde un peu de l'élan de côté : la trajectoire s'arrondit vers le haut. */
const wallUp = (n, t, f, iz) => {
  if (P.vcU || P.heavy || iz <= 0) return null;
  // mur fait de plusieurs morceaux empilés : on regarde aussi celui du dessus
  const tall = (dx, dz, max) => {
    const q = bigWall(dx, dz, max);
    if (q) return q;
    for (let d = 0.1; d < max; d += 0.2) {
      const h = wallAt({ x: P.p.x, y: P.p.y + 1, z: P.p.z }, dx, dz, d);
      if (h) return h;
    }
    return null;
  };
  if (n && -(f.x * n.x + f.z * n.z) > 0.6) {
    const q = tall(-n.x, -n.z, 0.5);
    if (q) return { ...q, same: true };
  }
  const q = tall(t.x, t.z, 0.9);
  return q && t.x * q.n.x + t.z * q.n.z < -0.7 && f.x * q.n.x + f.z * q.n.z < -0.6 ? q : null;
};
// quitter la paroi d'un appui : de côté le long du mur, sinon en salto arrière
function offWall(n, ix, iz, r) {
  P.g = false;
  P.coy = 0;
  P.wj++;
  P.wcO = null;
  if (ix && iz >= 0) {
    const sd = (r.x * -n.z + r.z * n.x > 0 ? 1 : -1) * ix;
    P.v.x = -n.z * sd * 7 + n.x * 2.6;
    P.v.z = n.x * sd * 7 + n.z * 2.6;
    P.v.y = C.jump * 0.98;
    P.wrCd = 0.15;
    P.style = 1;
    P.styleN = 'bond de côté';
    fig('bond de côté', 0.35);
    Fx.dust({ x: P.p.x - n.x * 0.3, y: P.p.y + 0.4, z: P.p.z - n.z * 0.3 }, 6);
    S.cloth();
    S.woosh();
    go('move');
    return true;
  }
  P.v.x = n.x * 6.2;
  P.v.z = n.z * 6.2;
  P.v.y = C.jump * 1.1;
  P.wrCd = 0.4;
  Fx.dust({ x: P.p.x - n.x * 0.3, y: P.p.y + 0.4, z: P.p.z - n.z * 0.3 }, 6);
  flip({ x: n.x, z: n.z }, WFLIP, 'salto mural', 0.35);
  return true;
}
const CLIMB2 = 3.3; // hauteur gagnée à la suite d'une course au mur : de quoi passer deux étages depuis la rue
function climbRun(vw, H, s, drift, suite) {
  // à la suite d'une course au mur, l'élan est déjà pris : plus long, et on voit les foulées avant la main sur l'arête
  P.vc = { n: vw.n, b: vw.b, y0: P.p.y, H, T: suite ? 0.2 + 0.17 * H : 0.55, s: Math.min(s, 8), dr: drift || null, suite };
  P.vcU = true;
  P.dd = { x: -vw.n.x, z: -vw.n.z };
  P.wn = vw.n;
  P.g = P.canTop = P.canUp = false;
  P.coy = P.wrT = P.wrJ = 0;
  P.crouch = P.inCov = false;
  P.style = 0.8;
  P.styleN = 'course verticale';
  go('wallclimb');
  S.cloth();
  Fx.dust({ x: P.p.x - vw.n.x * 0.35, y: P.p.y + 0.3, z: P.p.z - vw.n.z * 0.35 }, 4);
}
/* Suspendu à un rebord : une main tient l'arête, l'autre le pistolet. Le corps reste caché derrière le bord ;
   viser le hisse juste assez pour tirer par-dessus, et découvre la tête. Une balle reçue fait lâcher. */
const HANG = 1.95, // des pieds à l'arête, bras tendu
  PEEK = 0.55; // ce que viser fait monter
function grab(o) {
  if ((P.hgCd || 0) > 0 || o.b.t === 'stair') return false;
  const n = sideNormal(P.p, o.b);
  if (!n) return false;
  const b = o.b,
    tx = -n.z,
    tz = n.x,
    off = R + 0.03;
  let x = n.x ? (n.x > 0 ? b.x2 : b.x1) + n.x * off : cl(P.p.x, b.x1 + 0.2, b.x2 - 0.2),
    z = n.z ? (n.z > 0 ? b.z2 : b.z1) + n.z * off : cl(P.p.z, b.z1 + 0.2, b.z2 - 0.2);
  if (Math.hypot(x - P.p.x, z - P.p.z) > 1.1) return false;
  if (o.y - groundAt(x, z, o.y - 0.5) < HANG + 0.25 || !free(x, o.y - HANG, z, 1.75)) return false;
  if (!free(x - n.x * (off + 0.2), o.y + 0.02, z - n.z * (off + 0.2), 0.3)) return false;
  P.hg = { y: o.y, n, tx, tz, x, z, r: 0, fx: P.p.x, fy: P.p.y, fz: P.p.z };
  P.wn = n;
  P.dd = { x: -n.x, z: -n.z };
  P.v.x = P.v.y = P.v.z = 0;
  P.g = P.crouch = P.inCov = false;
  P.skip = P.over = P.leapT = null;
  P.tuck = P.lrT = 0;
  P.wj = 0;
  P.flU = false;
  if (!wpn().short) {
    const w = P.w;
    swap(0);
    P.hgW = w;
  }
  go('hang');
  fig('suspension', 0.15);
  S.cloth();
  S.land();
  return true;
}
// Bout de l'arête : y a-t-il une autre face juste derrière le coin, à la même hauteur et libre ?
function angleSusp(H, sg) {
  const n0 = H.n,
    n1 = { x: H.tx * sg, z: H.tz * sg },
    off = R + 0.03,
    top = (x, z) => Math.abs(groundAt(x, z, H.y + 0.05) - H.y) < 0.04;
  let l = 0;
  for (; l < 0.7 && top(H.x + n1.x * l - n0.x * (R + 0.2), H.z + n1.z * l - n0.z * (R + 0.2)); l += 0.02);
  if (l >= 0.7) return false;
  const cx = H.x + n1.x * l - n0.x * off, // le coin
    cz = H.z + n1.z * l - n0.z * off,
    p1 = { x: cx - n0.x * 0.48 + n1.x * off, z: cz - n0.z * 0.48 + n1.z * off },
    pc = { x: cx + (n0.x + n1.x) * off * 1.65, z: cz + (n0.z + n1.z) * off * 1.65 }, // assez large pour que le corps ne morde pas le coin
    y = H.y - HANG;
  if (!top(cx - n0.x * 0.48 - n1.x * 0.17, cz - n0.z * 0.48 - n1.z * 0.17) || !free(p1.x, y, p1.z, 1.75) || !free(pc.x, y, pc.z, 1.75)) return false;
  if (!free(cx - n0.x * 0.48 - n1.x * 0.17, H.y + 0.02, cz - n0.z * 0.48 - n1.z * 0.17, 0.25)) return false;
  H.c = { t: 0, T: 0.46, e: 0, n0, n1, p0: { x: H.x, z: H.z }, pc, p1, dy: wrap(Math.atan2(n1.x, n1.z) - Math.atan2(n0.x, n0.z)) };
  S.cloth();
  return true;
}
function drop(cd = 0.5) {
  P.hgCd = cd;
  P.coy = 0;
  P.wrCd = 0.3;
  setH(STAND);
  go('move');
}
// temps avant de toucher le sol, en gardant cette trajectoire
const airLeft = () => {
  const h = Math.min(40, P.p.y - groundAt(P.p.x + P.v.x * 0.3, P.p.z + P.v.z * 0.3, P.p.y + 0.1));
  return (P.v.y + Math.sqrt(P.v.y * P.v.y + 2 * C.gravity * Math.max(0, h))) / C.gravity;
};
// avancement du geste : appel 0 à 0,35 · passage 0,35 à 0,65 · réception 0,65 à 1
const leapU = (t) => {
  const L = P.lift;
  return t < L.tF ? (0.35 * t) / L.tF : t < L.tB ? mix(0.35, 0.65, (t - L.tF) / (L.tB - L.tF)) : Math.min(1, mix(0.65, 1, (t - L.tB) / Math.max(0.05, L.T - L.tB))); // prettier-ignore
};
function player(dt, pd) {
  const ix = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0),
    iz = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0),
    hold = NET.frozen ? 0 : 1, // décompte : sur place
    f = fwd(yaw),
    r = rgt(yaw),
    w = V()
      .addScaledVector(f, iz * hold)
      .addScaledVector(r, ix * hold),
    wl = w.length() > 0;
  if (wl) w.normalize();
  let dir = wl ? { x: w.x, z: w.z } : { x: f.x, z: f.z };
  const sprint = K.ShiftLeft && wl && !M2;
  P.t += pd;
  P.wrCd -= pd;
  P.hgCd = (P.hgCd || 0) - pd;
  P.cnCd = Math.max(0, (P.cnCd || 0) - pd);
  P.brCd = Math.max(0, (P.brCd || 0) - pd);
  P.style -= pd;
  // de retour au sol, l'arme longue rangée pour s'accrocher revient en main
  if (P.hgW && P.st !== 'hang' && P.g && P.st === 'move' && P.combat <= 0 && P.rel <= 0) {
    if (P.w === 0) swap(P.hgW);
    P.hgW = 0;
  }
  /* Viser pendant le balancier lance le ralenti, au prix de celui du shootdodge. Une fois par barre.
     Lâcher la visée ou toucher le sol le coupe et rend une partie de l'adrénaline. */
  if (P.barBt && (P.bt <= 0 || !M2 || (P.g && P.st !== 'barre'))) {
    if (P.bt > 0) cutSlow();
    P.barBt = false;
  }
  if (P.st === 'barre' && M2 && !P.br.sl && P.bt <= 0 && C.btOn && P.adr >= C.costDive && C.costDive < 100.1) {
    P.br.sl = P.barBt = true;
    goSlow(C.btDive, C.costDive);
  }
  P.combat -= dt;
  P.inv -= dt;
  P.hurtT += dt;
  P.slowT = (P.slowT || 0) - pd;
  P.shakeT = (P.shakeT || 0) - pd;
  headKnockTick(pd);
  P.cover = null;
  P.blind = false;
  if (P.st !== 'move' || !P.g) {
    P.inCov = P.softOn = P.blind0 = false;
    P.near = null;
    P.leanT = P.riseH = P.lean = P.rawT = P.rawH = 0;
  }
  if (M2) P.combat = Math.max(P.combat, 0.15);
  if (P.hurtT > 5 && P.hp < C.regenMax) P.hp = Math.min(C.regenMax, P.hp + 12 * dt);
  if (hit.has('KeyQ')) P.sh *= -1;
  if (hit.has('KeyB') && vueM) toast('Vue ' + { tps: 'TPS', ads: 'ADS', fps: 'FPS' }[vueM], 'Choisie par le chef pour tout le match');
  else if (hit.has('KeyB')) {
    const L = ['tps', 'ads', 'fps'],
      v = L[(L.indexOf(X.view) + 1) % 3];
    X.setView ? X.setView(v) : (X.view = v);
    toast({ tps: '3e personne', ads: 'Visée ADS', fps: 'Vue FPS' }[v], '');
  }
  if (hit.has('KeyF')) {
    P.barBt = false;
    if (P.bt > 0) cutSlow();
    else if (C.btOn && P.adr >= C.costManual) {
      goSlow(C.btManual, C.costManual);
      P.combat = 0.2;
    }
  }
  for (let i = 0; i < WEAPONS.length; i++)
    if (hit.has('Digit' + (i + 1))) {
      if (TEST && !window.__KIT) {
        // bancs d'essai : la touche désigne l'arme elle-même
        if (!P.kit.includes(i)) setKit(pm, (P.kit = kitOk([0, i, P.kit[1]])), P.lw);
        swap(i);
      } else if (P.kit[i] != null) swap(P.kit[i]);
    }
  if (hit.has('KeyR')) reload();
  // appui gauche / droite gardé un court instant, pour enchaîner les roulades au sol
  P.lrQT = (P.lrQT || 0) - dt;
  STASH.tick(dt);
  if (hit.has('KeyA') || hit.has('KeyD')) {
    P.lrQ = hit.has('KeyD') ? 1 : -1;
    P.lrQT = 0.2;
  } else if (P.lrQT <= 0) P.lrQ = 0;
  P.flowT = (P.flowT || 0) - dt;
  if (M2 || hsp() < 4 || P.inCov || P.crouch) P.flow = 0;
  else if (P.flowT < 0) P.flow = Math.max(0, (P.flow || 0) - dt * 0.8);
  P.heavy = Math.max(0, (P.heavy || 0) - dt);
  // roulade de réception : l'appui vaut un court instant, marteler la touche ne sert à rien
  P.lrT = (P.lrT || 0) - pd;
  P.lrCd = (P.lrCd || 0) - dt;
  if (P.g) P.flU = false;
  if (hit.has('KeyV') && P.st === 'move' && !P.g && !P.flU && airLeft() > FLIP + 0.03) {
    // encore haut : salto dans la direction tenue ; près du sol, la même touche prépare la roulade
    flip(dir, FLIP, 'salto', 0.3);
    return;
  }
  if (hit.has('KeyV') && !P.g && P.lrCd <= 0 && ['move', 'vault'].includes(P.st)) {
    P.lrT = C.rollWin;
    P.lrCd = C.rollWin + 0.35;
  }
  P.melCd -= pd;
  if (hit.has('KeyX') && P.melCd <= 0 && ['move', 'slide', 'vault', 'wallrun'].includes(P.st)) {
    // 1 : en l'air, 2 : depuis une course au mur, la jambe balaie du mur vers le vide, 3 : en glissade, le pied part vers le haut
    P.kick = P.st === 'wallrun' ? 2 : P.st === 'slide' ? 3 : P.st === 'vault' || (P.st === 'move' && !P.g && P.coy <= 0) ? 1 : 0;
    if (P.kick) fig(P.kick === 2 ? 'coup de pied au mur' : P.kick === 3 ? 'coup de pied glissé' : 'coup de pied sauté', 0.2);
    P.melT = 0.001;
    P.melCd = 0.9;
    P.rel = 0; // interrompt la recharge
    P.blindT = 0;
    P.combat = Math.max(P.combat, 0.7);
    P.inv = NET.live ? 0 : P.inv;
    melHit.clear();
    S.swing();
  }
  if (P.melT < 1) melee(pd);
  const jump = hit.has('KeyE'),
    crouch = hit.has('KeyC'),
    dive = hit.has('Space');
  // plongeon : part toujours, le ralenti s'ajoute si l'adrénaline suffit
  const wq = P.st === 'move' ? P.wq : null;
  P.wq = null;
  if (
    (wq ||
      (dive &&
        (['move', 'air', 'wallrun', 'slide', 'cover', 'hang', 'corner', 'barre'].includes(P.st) || (P.st === 'flip' && P.t > P.fl.T * 0.45)))) &&
    P.diveCd !== now
  ) {
    if (wq) dir = wq;
    else if (X.dive === 'view') dir = { x: f.x, z: f.z }; // réglage : plonger là où l'on regarde
    P.wd = !!wq;
    const hung = P.st === 'hang',
      offWall = P.st === 'wallrun' || hung;
    if (hung) P.hgCd = 0.4;
    if (offWall) {
      // depuis un mur : on pousse dessus, le plongeon s'en écarte toujours un peu
      const n = P.wn,
        out = dir.x * n.x + dir.z * n.z,
        k = Math.max(0, C.wallPush - out),
        x = dir.x + n.x * k,
        z = dir.z + n.z * k,
        l = Math.hypot(x, z) || 1;
      dir = { x: x / l, z: z / l };
      P.wrCd = 0.6;
      P.canTop = false;
    }
    /* Rebond plongé : foncer droit dans un mur et plonger repousse le corps en arrière, en hauteur,
       sans quitter la cible des yeux. Avant, ce plongeon s'écrasait contre la paroi. */
    const bw = wl && !wq && !offWall && P.st !== 'flip' && P.wj < 2 ? bigWall(dir.x, dir.z, 0.6) : null,
      bounce = !!bw && dir.x * bw.n.x + dir.z * bw.n.z < -0.75;
    if (bounce) {
      const n = bw.n,
        k = 2 * (dir.x * n.x + dir.z * n.z);
      dir = { x: dir.x - n.x * k, z: dir.z - n.z * k };
      P.wj++;
      P.wrCd = 0.5;
      fig('rebond plongé', 0.3);
      Fx.dust({ x: P.p.x - n.x * 0.3, y: P.p.y + 0.7, z: P.p.z - n.z * 0.3 }, 6);
    }
    const s = cl(hsp() * 1.05, C.diveSpeed, C.diveSpeed * 1.25);
    P.dd = dir;
    P.v.x = dir.x * s;
    P.v.z = dir.z * s;
    // depuis un mur il monte franchement : de quoi atteindre l'étage. Le regard dose, vers le haut ou vers le bas.
    P.v.y = bounce
      ? C.diveUp * 1.35
      : P.g
        ? C.diveUp
        : offWall
          ? Math.max(P.v.y, (hung ? C.diveUp * 1.2 : C.wallUp) + cl(pitch, -0.6, 0.5) * (hung ? 2 : 5))
          : Math.max(P.v.y, C.diveUp * 0.6);
    // couvert bas devant : l'arc s'élève juste assez pour passer par-dessus, même collé contre
    const o = lowAhead(P.p, dir, 3.2);
    P.over = P.skip = null;
    P.near = !!o && o.d1 < 0.5;
    if (o) {
      const H = o.rel + 0.07,
        near = o.d1 < 0.5,
        tt = o.d2 / s + (near ? 0.15 : 0);
      // sous un linteau (fenêtre) l'arc reste assez plat pour passer
      let top = 10;
      for (const b of B)
        if (b.y1 > o.b.y2 + 0.8 && b.y1 < P.p.y + 3.4 && b.x1 < o.b.x2 && b.x2 > o.b.x1 && b.z1 < o.b.z2 && b.z2 > o.b.z1)
          top = Math.min(top, Math.sqrt(2 * C.gravity * Math.max(0.3, b.y1 - P.p.y - 0.76)));
      P.v.y = Math.min(top, Math.max(P.v.y, Math.sqrt(2 * C.gravity * (H + 0.06)), H / tt + (C.gravity * tt) / 2));
      P.over = { s, near };
      P.skip = o.b;
    }
    P.g = false;
    P.top = P.p.y;
    P.crouch = false;
    P.vs = 0;
    go('dive');
    P.combat = 1.2;
    S.woosh();
    Fx.dust(P.p, 6, 1.2);
    if (wq) {
      P.style = 1;
      P.styleN = 'plongeon de fenêtre';
      fig('plongeon de fenêtre', 0.45);
    } else if (C.btOn && P.adr >= C.costDive && P.bt <= 0 && C.costDive < 100.1) goSlow(C.btDive, C.costDive);
    return;
  }
  // roulade dans la direction tenue ; sans direction : droit devant, ou le long du couvert
  P.rollCd = (P.rollCd || 0) - dt;
  if (hit.has('KeyV') && P.g && P.rollCd <= 0 && ['move', 'slide'].includes(P.st)) {
    const I = P.was,
      on = P.inCov && I && (!wl || w.x * I.n.x + w.z * I.n.z < -0.4), // contre la paroi : on roule le long
      s = cl(hsp(), C.rollSpeed, C.rollSpeed * 1.15);
    P.dd = on ? { x: I.tx * P.cs, z: I.tz * P.cs } : dir;
    P.v.x = P.dd.x * s;
    P.v.z = P.dd.z * s;
    P.slideTo = null;
    P.crouch = P.inCov = false;
    P.rollCd = 0.8;
    go('roll');
    S.cloth();
    S.woosh();
    Fx.dust(P.p, 4, 0.8);
    return;
  }
  const grav = () => {
    P.v.y -= C.gravity * pd;
    P.dv = (C.gravity * pd) / 2;
  };
  // sortie d'une montée rapide en roulade, dans la direction tenue. Appuyer pendant la montée suffit.
  P.rbT = (P.rbT || 0) - dt;
  if (hit.has('KeyV') && P.st === 'mantle' && P.lift?.fast) P.rbT = 0.4;
  const rollOut = () => {
    if (!(P.rbT > 0) || !free(P.p.x, P.p.y + 0.02, P.p.z, 0.9)) return false;
    const d = wl ? { x: w.x, z: w.z } : { ...P.dd };
    P.dd = d;
    P.v.x = d.x * C.rollSpeed;
    P.v.z = d.z * C.rollSpeed;
    P.rbT = 0;
    P.rollCd = 0.8;
    P.style = 0.8;
    P.styleN = 'roulade';
    go('roll');
    S.cloth();
    S.woosh();
    Fx.dust(P.p, 4, 0.8);
    return true;
  };
  switch (P.st) {
    case 'dive': {
      setH(0.7);
      P.combat = Math.max(P.combat, 0.3);
      P.top = Math.max(P.top, P.p.y);
      const vy = P.v.y;
      grav();
      if (P.over) {
        if (P.over.near) setHs(P.over.s * mix(0.25, 1, cl((P.t - 0.08) / 0.18, 0, 1))); // bascule par-dessus avant de prendre sa vitesse
        if (inside(P.p, P.skip) && hsp() < 1.5 && P.t > 0.3) {
          // bloqué au-dessus de l'obstacle : il se pose dessus au lieu de planer
          P.p.y = Math.max(P.p.y, P.skip.y2 + 0.02);
          P.over = P.skip = null;
        } else if (inside(P.p, P.skip)) {
          P.over.in = 1;
          if (P.v.y < 0 && P.p.y < P.skip.y2 + 0.06) {
            P.p.y = P.skip.y2 + 0.06;
            P.v.y = 0;
          }
        } else if (P.over.in) P.over = P.skip = null;
      }
      const vx0 = P.v.x,
        vz0 = P.v.z;
      move(P, pd);
      if (!P.g && vx0 * vx0 + vz0 * vz0 > 9 && P.v.x * vx0 + P.v.z * vz0 < (vx0 * vx0 + vz0 * vz0) * 0.5) {
        // rebord d'étage frôlé de peu : il passe au lieu de s'écraser contre la tranche
        const qx = P.p.x + P.dd.x * (R + 0.1),
          qz = P.p.z + P.dd.z * (R + 0.1);
        let y = -1;
        for (const b of B)
          if (b.t !== 'wall' && qx > b.x1 && qx < b.x2 && qz > b.z1 && qz < b.z2 && b.y2 > P.p.y && b.y2 - P.p.y < 0.6)
            y = Math.max(y, b.y2);
        if (y > 0 && free(qx, y + 0.02, qz, 0.75) && free(P.p.x, y + 0.02, P.p.z, 0.75)) {
          P.p.y = y + 0.02;
          P.v.x = vx0;
          P.v.z = vz0;
          P.v.y = Math.max(0, P.v.y);
        }
      }
      if (P.g) {
        P.over = P.skip = null;
        P.wd = false;
        S.land();
        shake = Math.max(shake, 0.3);
        Fx.dust(P.p, 10, 1.6);
        // Espace maintenu : glissade au sol. Relâché : roulade et debout.
        if (!K.Space) {
          go('roll');
          P.style = 0.8;
          P.styleN = 'roulade';
        } else go('land');
        if (hsp() > 3) S.slide();
      }
      return;
    }
    case 'land': {
      setH(0.55);
      const s = Math.max(0, hsp() - (C.slideFriction + hsp() * 0.9) * pd);
      setHs(s);
      grav();
      move(P, pd);
      P.combat = Math.max(P.combat, 0.3);
      if (s > 2 && Math.random() < 0.5) Fx.dust(P.p, 1);
      if (!P.g) {
        P.st = 'dive';
        P.top = P.p.y;
        return;
      }
      // roulade allongée : un appui sur gauche ou droite, et rien d'autre, décale d'un bon mètre sans se relever
      if (K.Space && P.lrQ && P.t > 0.06) {
        // plongé de côté, le corps se remet d'abord dans l'axe du regard : gauche reste gauche, droite reste droite
        if (Math.abs(P.dd.x * f.x + P.dd.z * f.z) < 0.6) P.dd = { x: f.x, z: f.z };
        P.side = P.lrQ * (r.x * -P.dd.z + r.z * P.dd.x) > 0 ? 1 : -1;
        P.lrV = P.v.x * -P.dd.z + P.v.z * P.dd.x;
        P.lrQ = 0;
        go('lroll');
        S.cloth();
        Fx.dust(P.p, 3, 0.6);
        return;
      }
      if (jump || !K.Space) go('getup');
      return;
    }
    case 'lroll': {
      const T = LROLL,
        u = cl(P.t / T, 0, 1),
        s = (1.2 / T) * (Math.PI / 2) * Math.sin(Math.PI * u) * P.side + (P.lrV *= Math.exp(-5 * pd));
      setH(0.55);
      const al = (P.v.x * P.dd.x + P.v.z * P.dd.z) * Math.exp(-2.2 * pd); // garde l'élan de la glissade
      P.v.x = P.dd.x * al - P.dd.z * s;
      P.v.z = P.dd.z * al + P.dd.x * s;
      grav();
      move(P, pd);
      P.combat = Math.max(P.combat, 0.3);
      if (!P.g && P.v.y < -2) {
        P.st = 'dive';
        P.top = P.p.y;
      } else if (u >= 1) {
        P.v.x = P.dd.x * al;
        P.v.z = P.dd.z * al;
        go('land');
      }
      return;
    }
    case 'getup': {
      const k = cl(P.t / C.getup, 0, 1);
      setH(k > 0.5 ? 1.8 : 1.05);
      const a = 2.2 * k;
      const q = 1 - Math.exp(-6 * pd); // garde l'élan restant de la glissade
      P.v.x += (w.x * a - P.v.x) * q;
      P.v.z += (w.z * a - P.v.z) * q;
      grav();
      move(P, pd);
      if (k >= 1) go('move');
      return;
    }
    case 'roll': {
      setH(0.9);
      setHs(Math.max(6.6, hsp() - 4 * pd));
      grav();
      move(P, pd);
      if (P.t > ROLL) {
        setH(1.8);
        if (COVER && X.autoCover) P.stick = 0.25; // une roulade qui finit contre un couvert s'y accroche
        go('move');
      }
      return;
    }
    case 'wallclimb': {
      const W = P.vc,
        n = W.n,
        k = Math.min(1, P.t / W.T),
        y = W.y0 + W.H * (1 - (1 - k) ** (W.suite ? 1.45 : 2)); // à la suite d'une course au mur, l'allure tient presque jusqu'en haut
      setH(STAND);
      W.s = Math.max(0.6, W.s - 14 * pd); // l'élan finit de l'amener contre la paroi
      P.v.x = -n.x * W.s;
      P.v.z = -n.z * W.s;
      if (W.dr) {
        const e = 5 * (1 - k) ** 3;
        P.v.x += W.dr.x * e;
        P.v.z += W.dr.z * e;
      }
      P.v.y = pd > 0 ? (y - P.p.y) / pd : 0;
      move(P, pd);
      P.combat = 0;
      // l'arête s'attrape au plus haut de la course ; sur un mur bas, dès qu'elle est à hauteur d'épaule
      const o = P.t > 0.06 && ledge(P.p, { x: -n.x, z: -n.z }, W.suite ? (k > 0.74 ? 2.25 : 1.35) : 2.25, 0.3, true);
      if (o) {
        fig('course verticale', 0.35);
        if (M2 && o.rel > 1.1 && grab(o)) return;
        return lift(o, axis({ x: -n.x, z: -n.z }, o.b));
      }
      if (jump && P.t > 0.08 && offWall(n, ix, iz, r)) return;
      if (!K.KeyE) {
        // touche lâchée : la course s'arrête là, l'élan devient un simple saut. Rappuyer aussitôt repousse encore le mur
        P.v.x = n.x * 0.8 + (W.dr ? W.dr.x * 2 : 0);
        P.v.z = n.z * 0.8 + (W.dr ? W.dr.z * 2 : 0);
        P.v.y = Math.min(P.v.y, C.jump * (k < 0.3 ? 0.95 : 0.6));
        P.g = false;
        P.wcO = { n, t: 0.35 };
        go('move');
        return;
      }
      if (k >= 1 || crouch) {
        // pas d'arête à portée : il se décolle et retombe
        P.v.x = n.x * 1.4;
        P.v.z = n.z * 1.4;
        P.v.y = 0;
        P.g = false;
        go('move');
      }
      return;
    }
    case 'corner': {
      const q = P.cn,
        fin = (v, up, n) => {
          P.cn = null;
          P.cnCd = 0.5;
          const a = Math.min(Math.PI / 2, q.a0 + Math.max(0, q.s - q.lead) / CR);
          P.v.x = (q.t1.x * Math.cos(a) - q.n1.x * Math.sin(a)) * v;
          P.v.z = (q.t1.z * Math.cos(a) - q.n1.z * Math.sin(a)) * v;
          P.v.y = up;
          P.g = false;
          P.coy = 0;
          P.wrCd = 0.1;
          if (n) fig('corner swing', n);
          go('move');
        },
        u = q.s / q.T;
      if (jump && P.t > 0.05) q.want = u >= CGO ? u : 0.76; // appui en avance : il part quand le corps est presque dans l'axe
      if (q.want && u >= q.want) {
        S.woosh();
        S.cloth();
        return fin(Math.min(q.v0 * 1.32, 13), C.jump * 0.92, 0.45);
      }
      if (crouch) return fin(q.v0 * 0.6, 0, 0);
      q.s += q.v0 * mix(0.8, 1.2, sm(u / 0.8)) * pd; // la main accroche, puis le corps accélère jusqu'à la sortie
      const k = sm(P.t / 0.08),
        rr = mix(q.lat, CR, sm(q.s / 0.5)),
        b = Math.min(Math.PI / 2, q.a0 + Math.max(0, q.s - q.lead) / CR),
        w1 = Math.max(0, q.lead - q.s),
        x = q.x + (q.n1.x * Math.cos(b) + q.t1.x * Math.sin(b)) * rr - q.t1.x * w1,
        z = q.z + (q.n1.z * Math.cos(b) + q.t1.z * Math.sin(b)) * rr - q.t1.z * w1,
        y = mix(q.y0, q.y - 2.02 + 0.22 * Math.sin(Math.PI * cl(u, 0, 1)), k),
        e = cl(b / (Math.PI / 2), 0, 1);
      // la main glisse d'un bout à l'autre de la barre
      q.g.x = q.x + (q.n1.x * (1 - e) + q.t1.x * e) * AO;
      q.g.z = q.z + (q.n1.z * (1 - e) + q.t1.z * e) * AO;
      if (pd > 0) {
        P.v.x = cl((x - P.p.x) / pd, -20, 20);
        P.v.z = cl((z - P.p.z) / pd, -20, 20);
        P.v.y = cl((y - P.p.y) / pd, -14, 14);
      }
      P.g = false;
      setH(STAND);
      move(P, pd);
      const tg = { x: q.t1.x * Math.cos(b) - q.n1.x * Math.sin(b), z: q.t1.z * Math.cos(b) - q.n1.z * Math.sin(b) };
      P.dd = tg;
      // la vue accompagne le tour, sauf en visant ; elle ne résiste jamais à la souris
      if (q.view && !M2) {
        const rest = wrap(Math.atan2(-q.t2.x, -q.t2.z) - yaw),
          way = Math.sign(wrap(Math.atan2(-q.t2.x, -q.t2.z) - Math.atan2(-q.t1.x, -q.t1.z)));
        if (rest * way > 0.12) yaw = wrap(yaw + rest * (1 - Math.exp(-13 * pd)));
      }
      const off = pd > 0 ? Math.hypot(P.p.x - x, P.p.z - z) : 0;
      q.bad = off > 0.25 ? (q.bad || 0) + pd : 0;
      if (q.bad > 0.06) return fin(1, 0, 0); // quelque chose bloque le tour : il lâche
      P.v.x = tg.x * q.v0;
      P.v.z = tg.z * q.v0;
      if (q.s >= q.T) fin(q.v0 * 1.08, 2, 0.3);
      return;
    }
    case 'barre': {
      const q = P.br;
      let out = 0;
      if (jump && P.t > 0.08) {
        if (iz < 0) {
          // en arrière : lâché dos à l'élan, en salto
          P.brCd = 0.6;
          P.v.x = -q.d.x * 5.8;
          P.v.z = -q.d.z * 5.8;
          P.v.y = C.jump * 1.05;
          P.g = false;
          P.coy = 0;
          flip({ x: -q.d.x, z: -q.d.z }, WFLIP, 'salto', 0.3);
          return;
        }
        if (q.an > -0.1) out = 2;
      }
      if (crouch) {
        P.brCd = 0.6;
        P.v.x = q.d.x * 3;
        P.v.z = q.d.z * 3;
        go('move');
        return;
      }
      q.w -= 9 * Math.sin(q.an) * pd;
      q.an += q.w * pd;
      if (q.w < 1.6 || q.an > 0.95) out ||= 1;
      const k = sm(P.t / 0.09),
        x = mix(q.f.x, q.g.x + q.d.x * Math.sin(q.an) * BL, k),
        z = mix(q.f.z, q.g.z + q.d.z * Math.sin(q.an) * BL, k),
        y = mix(q.f.y, q.g.y - Math.cos(q.an) * BL - 0.95, k);
      if (pd > 0) {
        P.v.x = cl((x - P.p.x) / pd, -14, 14);
        P.v.z = cl((z - P.p.z) / pd, -14, 14);
        P.v.y = cl((y - P.p.y) / pd, -14, 14);
      }
      setH(1.5);
      move(P, pd);
      if (pd > 0 && P.t > 0.12 && Math.hypot(P.p.x - x, P.p.z - z) > 0.35) {
        P.brCd = 0.5;
        P.v.x = P.v.z = 0;
        setH(STAND);
        go('move');
        return;
      }
      if (out) {
        // lâché tôt : plus loin et plus bas ; en haut du balancier : plus haut
        const s = cl(q.s * 1.12, 8, 10.5) * (out > 1 ? 1.08 : 0.94);
        P.brCd = 0.45;
        P.v.x = q.d.x * s;
        P.v.z = q.d.z * s;
        P.v.y = C.jump * mix(0.55, 0.98, cl(q.an / 0.95, 0, 1));
        P.g = false;
        P.coy = 0;
        P.wrCd = 0;
        setH(STAND);
        fig('balancier', 0.45);
        S.woosh();
        go('move');
      }
      return;
    }
    case 'vault': {
      const L = P.lift,
        t = P.t,
        s = t < L.tF ? L.s0 : L.sp,
        q = Math.min(1, t / L.tM),
        y = t < L.tM ? L.y0 + (L.yA - L.y0) * (1 - (1 - q) ** 2) : L.yA - (C.gravity / 2) * (t - L.tM) ** 2;
      if (jump && t < L.tB) L.up = true;
      if (crouch && !L.spin && t < L.tB) {
        L.spin = true;
        fig('vault 360', 0.2);
        S.cloth();
      }
      if (L.up && t > L.tF + 0.05 && free(P.p.x, L.b.y2 + 0.02, P.p.z, 1.05)) {
        // impulsion : les mains poussent sur l'obstacle, le corps repart en hauteur
        const x = P.dd.x + (wl ? w.x * 0.6 : 0),
          z = P.dd.z + (wl ? w.z * 0.6 : 0),
          l = Math.hypot(x, z) || 1;
        P.p.y = Math.max(P.p.y, L.b.y2 + 0.02);
        P.v.x = (x / l) * L.sp;
        P.v.z = (z / l) * L.sp;
        P.v.y = C.jump * 1.04;
        P.skip = P.leapT = null;
        P.g = P.flU = false;
        P.coy = 0;
        setH(STAND);
        P.style = 1;
        P.styleN = 'impulsion';
        fig('impulsion', 0.35);
        go('move');
        S.cloth();
        S.woosh();
        Fx.dust({ x: P.p.x, y: L.b.y2, z: P.p.z }, 5, 0.9);
        return;
      }
      P.h = 0.95;
      if (L.win && t > L.tF * 0.45)
        // la semelle arrive avant le corps
        for (const q of panes) {
          if (!q.on || P.p.y > q.y2 || P.p.y + 1.2 < q.y1) continue;
          const dn = (q.at - (q.ax === 'x' ? P.p.x : P.p.z)) * P.dd[q.ax],
            al = q.ax === 'x' ? P.p.z > q.z1 && P.p.z < q.z2 : P.p.x > q.x1 && P.p.x < q.x2;
          if (al && dn > -0.1 && dn < 0.95) {
            breakGlass(q, P.dd[q.ax], true);
            shake = Math.max(shake, 0.3);
          }
        }
      P.v.x = P.dd.x * s;
      P.v.z = P.dd.z * s;
      if (L.win && L.ax) P.v[L.ax] = cl((L.at - P.p[L.ax]) / Math.max(L.tF - t, 0.03), -6, 6);
      P.v.y = pd > 0 ? (y - P.p.y) / pd : 0;
      const x0 = P.p.x,
        z0 = P.p.z;
      move(P, pd);
      const stuck = Math.hypot(P.p.x - x0, P.p.z - z0) < s * pd * 0.3;
      if (stuck) P.t -= pd * 0.5; // quelque chose derrière le muret : on finit dessus
      L.st = stuck ? (L.st || 0) + pd : 0;
      if (t >= L.tB || L.st > 0.12) {
        if (inside(P.p, L.b)) P.p.y = Math.max(P.p.y, L.b.y2 + 0.01);
        P.skip = null;
        P.v.x = P.dd.x * L.sp;
        P.v.z = P.dd.z * L.sp;
        P.v.y = -C.gravity * Math.max(0, t - L.tM);
        P.g = false;
        P.coy = 0;
        setH(STAND);
        fig(L.win ? 'coup de pied dans la vitre' : L.fast ? 'speed vault' : 'franchissement', L.fast || L.win ? 0.45 : 0.25);
        P.leapT = L.st > 0.12 ? null : t; // la réception continue le même geste jusqu'au sol
        go('move');
      }
      return;
    }
    case 'hang': {
      const H = P.hg,
        n = H.n,
        k = sm(P.t / 0.16),
        into = -(f.x * n.x + f.z * n.z), // 1 : il regarde le rebord, -1 : il lui tourne le dos
        up = M2 && into > -0.15 && free(H.x, H.y - HANG + PEEK, H.z, 1.75) ? 1 : 0;
      setH(1.75);
      if (H.c) {
        /* Passage d'angle : une main reste sur l'arête, le corps pivote autour du coin et se retrouve sur l'autre face.
           La vue tourne avec lui, pour que la même touche continue dans le même sens. */
        const C_ = H.c;
        C_.t += pd;
        const q = Math.min(1, C_.t / C_.T),
          e = sm(q),
          a = (e * Math.PI) / 2,
          x = (1 - e) ** 2 * C_.p0.x + 2 * e * (1 - e) * C_.pc.x + e * e * C_.p1.x,
          z = (1 - e) ** 2 * C_.p0.z + 2 * e * (1 - e) * C_.pc.z + e * e * C_.p1.z;
        H.n = q < 1 ? { x: C_.n0.x * Math.cos(a) + C_.n1.x * Math.sin(a), z: C_.n0.z * Math.cos(a) + C_.n1.z * Math.sin(a) } : C_.n1;
        P.wn = H.n;
        P.dd = { x: -H.n.x, z: -H.n.z };
        P.v.x = pd > 0 ? (x - H.x) / pd : 0;
        P.v.z = pd > 0 ? (z - H.z) / pd : 0;
        P.v.y = 0;
        P.p.x = H.x = x;
        P.p.z = H.z = z;
        P.p.y = H.y - HANG;
        H.r = 0;
        if (!M2) yaw = wrap(yaw + C_.dy * (e - C_.e));
        C_.e = e;
        if (q >= 1) {
          H.tx = -H.n.z;
          H.tz = H.n.x;
          H.c = null;
          fig('passage d’angle', 0.2);
        }
        if (crouch) return drop();
        return;
      }
      H.r += (up - H.r) * (1 - Math.exp(-13 * pd));
      // de côté le long de l'arête, tant qu'elle continue
      const al = w.x * H.tx + w.z * H.tz,
        s = Math.abs(al) > 0.35 ? Math.sign(al) * (H.r > 0.4 ? 0.9 : 1.8) : 0;
      let go_ = 0;
      if (s) {
        const x = H.x + H.tx * s * pd,
          z = H.z + H.tz * s * pd,
          e = Math.sign(s) * 0.22,
          hx = x + H.tx * e - n.x * (R + 0.2),
          hz = z + H.tz * e - n.z * (R + 0.2);
        if (Math.abs(groundAt(hx, hz, H.y + 0.05) - H.y) < 0.04 && free(hx, H.y + 0.02, hz, 0.25) && free(x, P.p.y, z, 1.75)) {
          H.x = x;
          H.z = z;
          go_ = s;
        } else if (H.r < 0.2 && P.t > 0.2 && angleSusp(H, Math.sign(s))) return;
      }
      P.p.x = mix(H.fx, H.x, k);
      P.p.z = mix(H.fz, H.z, k);
      P.p.y = mix(H.fy, H.y - HANG + PEEK * H.r, k);
      P.v.x = H.tx * go_;
      P.v.z = H.tz * go_;
      P.v.y = 0;
      P.g = false;
      P.style = 0.2;
      P.styleN = 'suspension';
      if (P.t < 0.14) return;
      if (jump && iz < 0) {
        // saut en arrière, loin du mur
        P.v.x = n.x * 5.6;
        P.v.z = n.z * 5.6;
        P.v.y = C.jump * 0.85;
        S.cloth();
        return drop(0.35);
      }
      if (jump) {
        const o = ledge(P.p, { x: -n.x, z: -n.z }, 2.4, 0.45, true);
        if (o) {
          P.hgCd = 0.3;
          return lift(o, { x: -n.x, z: -n.z });
        }
        feed('Pas la place de monter ici');
      }
      if (crouch) return drop();
      return;
    }
    case 'flip': {
      const L = P.fl,
        k = P.t / L.T,
        s0 = Math.max(hsp(), 6.4);
      setH(1.25);
      P.v.x += w.x * 7 * pd;
      P.v.z += w.z * 7 * pd;
      if (hsp() > s0) setHs(s0);
      grav();
      const vy = P.v.y;
      move(P, pd);
      if (P.g) {
        setH(STAND);
        S.land();
        Fx.dust(P.p, 6, 1);
        if (k > 0.85) fig(L.n, L.g);
        else {
          // pas fini de tourner : cloué un instant
          P.heavy = 0.55;
          P.flow = 0;
          setHs(hsp() * 0.3);
          shake = Math.max(shake, 0.35);
          pm.land = 1;
          feed('Salto trop près du sol', 'bad');
        }
        if (vy < -13) hurt((-vy - 13) * 6, null);
        go('move');
      } else if (k >= 1) {
        setH(STAND);
        P.coy = P.lrCd = 0;
        fig(L.n, L.g);
        go('move');
      }
      return;
    }
    case 'wheel': {
      const L = P.lift,
        k = Math.min(1, P.t / L.T),
        y = mix(L.y0, L.y1, sm(k / 0.46)) + 0.18 * Math.sin(Math.PI * cl((k - 0.3) / 0.7, 0, 1)),
        u = sm((k - 0.4) / 0.5),
        a = k > 0.14 && k < 0.74 ? L.need / (0.6 * L.T) : 0; // passage de l'arête
      P.h = 0.95;
      P.v.x = mix(L.t.x, L.e.x, u) * L.sp + L.i.x * a;
      P.v.z = mix(L.t.z, L.e.z, u) * L.sp + L.i.z * a;
      P.v.y = pd > 0 ? (y - P.p.y) / pd : 0;
      P.dd = L.t;
      move(P, pd);
      if (k >= 1) {
        if (inside(P.p, L.b)) P.p.y = Math.max(P.p.y, L.b.y2 + 0.01);
        P.skip = null;
        P.v.x = L.e.x * L.sp;
        P.v.z = L.e.z * L.sp;
        P.v.y = -0.5;
        P.wrCd = 0.25;
        P.coy = 0.08;
        setH(STAND);
        fig('roue', 0.4);
        S.land();
        Fx.dust(P.p, 4, 0.8);
        go('move');
      }
      return;
    }
    case 'over': {
      const L = P.lift,
        k = Math.min(1, P.t / L.T);
      L.aim ??= M2;
      if (!M2) L.aim = false;
      else if (!L.aim && k < 0.3 && L.rel > 1.1 && grab({ b: L.b, y: L.y1 - 0.02 })) return;
      setH(1.05);
      P.p.y = Math.max(P.p.y, mix(L.y0, L.y1, 1 - (1 - Math.min(1, k / 0.46)) ** 1.9)); // l'élan d'abord, la traction finit
      const s = L.near * sm(k / 0.3) + L.far * Math.max(0, (k - 0.44) / 0.56) ** 1.35,
        x = P.p.x + P.dd.x * (s - L.gone),
        z = P.p.z + P.dd.z * (s - L.gone);
      if (free(x, L.fall ? L.y1 : P.p.y, z, 0.95)) {
        P.p.x = x;
        P.p.z = z;
        L.gone = s;
      }
      // le milieu du corps a passé la face arrière : il retombe déjà, au lieu de planer jusqu'au bout du geste
      if (L.gone > L.out && P.p.y >= L.y1 - 0.6) {
        L.fall = (L.fall || 0) + pd;
        P.p.y = Math.max(L.y1 - 2.4 * L.fall - (C.gravity / 2) * L.fall ** 2, groundAt(P.p.x + P.dd.x * R, P.p.z + P.dd.z * R, L.y1 + 0.05));
      }
      // vitesse montrée à la caméra et aux balles des autres ; la position, elle, suit le trajet
      P.v.x = P.dd.x * (k > 0.44 ? L.sp * 0.7 : 0.5);
      P.v.z = P.dd.z * (k > 0.44 ? L.sp * 0.7 : 0.5);
      P.v.y = 0;
      if (k >= 1) {
        P.v.x = P.dd.x * L.sp;
        P.v.z = P.dd.z * L.sp;
        P.v.y = -2.4 - C.gravity * (L.fall || 0);
        P.g = false;
        P.coy = 0;
        P.wrCd = 0.25;
        P.skip = null;
        setH(STAND);
        fig('par-dessus le mur', 0.4);
        go('move');
      }
      return;
    }
    case 'mantle': {
      const L = P.lift,
        k = Math.min(1, P.t / L.T);
      L.aim ??= M2;
      if (!M2) L.aim = false;
      else if (!L.aim && k < 0.4 && L.rel > 1.1 && grab({ b: L.b, y: L.y1 - 0.02 })) return; // viser en pleine montée l'arrête au bord
      const k0 = L.fast ? 0.48 : 0.6;
      setH(1.05);
      P.p.y = Math.max(P.p.y, mix(L.y0, L.y1, sm((k - 0.05) / (L.fast ? 0.43 : 0.64))));
      if (k > k0) {
        const q = L.fast ? L.go * (1 - Math.pow(1 - (k - k0) / (1 - k0), 1.15)) - L.gone : (L.go / ((1 - k0) * L.T)) * pd,
          nx = P.p.x + P.dd.x * q,
          nz = P.p.z + P.dd.z * q;
        if (free(nx, P.p.y, nz, 1.05)) {
          P.p.x = nx;
          P.p.z = nz;
          if (L.fast) L.gone += q;
        }
      }
      if (k >= 1) {
        P.p.y = Math.max(P.p.y, L.y1);
        if (L.fast) {
          // debout et déjà lancé ; en roulade si on l'a demandée
          const a = wl ? L.sp : 1.2;
          P.v.x = P.dd.x * a;
          P.v.z = P.dd.z * a;
          P.v.y = 0;
          P.g = true;
          fig('montée rapide', 0.2);
          if (rollOut()) return;
          setH(STAND);
          go('move');
          return;
        }
        const a = wl ? L.sp * 0.7 : 0.8;
        P.v.x = P.dd.x * a;
        P.v.z = P.dd.z * a;
        P.v.y = 0;
        setH(STAND);
        P.g = true;
        go('move');
      }
      return;
    }
    case 'slide': {
      const h = hsp(),
        tc = P.slideTo;
      setH(0.95);
      let s = Math.max(0, h - (tc ? 1.5 : 6.5) * pd);
      setHs(s);
      grav();
      move(P, pd);
      if (Math.random() < 0.6) Fx.dust(P.p, 1);
      const gap = tc ? coverAt(P.p, 9) : null;
      if (tc) {
        const n = sideNormal(P.p, tc),
          d = n ? Math.abs(n.x ? P.p.x - (n.x > 0 ? tc.x2 : tc.x1) : P.p.z - (n.z > 0 ? tc.z2 : tc.z1)) - R : 0;
        if (d < 0.12 || h < 2) {
          P.v.x = P.v.z = 0;
          P.slideTo = null;
          P.stick = 0.25;
          S.land();
          shake = Math.max(shake, 0.2);
          go('move');
          P.crouch = false;
          return;
        } // annulation : seulement près du couvert, comme dans Gears E-Day
        if (d <= C.coverCancel && ((wl && w.x * P.dd.x + w.z * P.dd.z < 0.25) || jump)) {
          P.v.x = dir.x * C.sprint;
          P.v.z = dir.z * C.sprint;
          P.slideTo = null;
          S.cloth();
          feed('Annulation de couvert');
          setH(1.8);
          go('move');
          return;
        }
      }
      if (!P.g && P.v.y < -2) {
        go('move');
        return;
      }
      if (jump && !tc) {
        setH(1.8);
        P.v.y = C.jump;
        P.g = false;
        go('move');
        return;
      }
      if (s < 3.2 || P.t > 1.1) {
        P.slideTo = null;
        setH(1.8);
        P.crouch = P.h < 1.7;
        go('move');
      }
      return;
    }
    case 'wallrun': {
      const n = P.wn,
        d = P.v.x * n.x + P.v.z * n.z;
      let tx = P.v.x - n.x * d,
        tz = P.v.z - n.z * d;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      if (Math.random() < 0.12) Fx.dust({ x: P.p.x - n.x * 0.3, y: P.p.y + 0.2, z: P.p.z - n.z * 0.3 }, 1);
      // barre d'angle au bout du mur : la main l'attrape au passage
      if (!(P.cnCd > 0)) {
        const q = angleAt(P.p, { x: tx, z: tz });
        if (q) return pivote(q);
      }
      // haut du mur à portée : pousser vers lui, ou sauter sans viser le vide, fait monter dessus
      const top = ledge(P.p, { x: -n.x, z: -n.z }, 2.25, 0.2, true),
        into = -(w.x * n.x + w.z * n.z);
      P.topT = top ? (P.topT || 0) + pd : 0;
      P.canTop = !!top;
      // en haut du mur : sauter, ou pousser vers lui, fait passer par-dessus sans quitter le sens de la course
      if (top && crouch && top.b.t !== 'stair') {
        const q = K.ShiftLeft;
        K.ShiftLeft = true;
        P.canTop = false;
        lift(top, { x: -n.x, z: -n.z });
        K.ShiftLeft = q;
        return;
      }
      if (top && jump && M2 && into > -0.35 && top.rel > 1.1 && grab(top)) return;
      if (top && ((jump && into > -0.35) || (into > 0.3 && P.topT > (into > 0.75 ? 0.06 : 0.2)))) {
        if (top.b.t !== 'stair' && wheel(top, n, { x: tx, z: tz }, w, wl)) return;
        P.canTop = false;
        return lift(top, { x: -n.x, z: -n.z });
      }
      /* De la course au mur à la grimpe : on regarde la paroi (ou celle d'en face, au bout du couloir) et on saute.
         C'est le regard qui décide : pousser vers le mur en regardant devant soi reste un walljump. */
      P.wrT = 0.4;
      P.wrV = { x: tx, z: tz };
      const up = wallUp(n, { x: tx, z: tz }, f, iz);
      P.canUp = !!up;
      // la touche saut tenue en regardant la paroi : la course continue vers le haut. Se tourner vers elle ne suffit pas
      if (up && K.KeyE && (jump || P.t > 0.1)) return climbRun(up, CLIMB2, 4, up.same ? { x: tx, z: tz } : null, true);
      if (jump) {
        P.v.x = n.x * 6.5 + tx * C.wallrunSpeed * 0.8;
        P.v.z = n.z * 6.5 + tz * C.wallrunSpeed * 0.8;
        P.v.y = C.jump * 1.06;
        P.wrCd = 0.3;
        P.wrT = 0;
        P.wrJ = 1.4; // sauté depuis une course au mur : la paroi d'en face se prend à la verticale
        P.style = 1;
        P.styleN = 'walljump';
        fig('walljump', 0.3);
        S.cloth();
        go('move');
        return;
      }
      if (P.g || P.t > C.wallrunTime || !wl || crouch || w.x * tx + w.z * tz < 0.1 || !wallAt(P.p, -n.x, -n.z, 0.35, true)) {
        P.wrCd = 0.35;
        go('move');
        return;
      }
      P.v.x = tx * C.wallrunSpeed - n.x * 1.2;
      P.v.z = tz * C.wallrunSpeed - n.z * 1.2;
      P.v.y -= C.gravity * 0.2 * pd;
      P.dv = C.gravity * 0.1 * pd;
      P.style = 0.6;
      P.styleN = 'wallrun';
      P.dd = { x: tx, z: tz };
      setH(1.8);
      move(P, pd);
      return;
    }
  }
  // --- au sol et en l'air
  const hs = hsp();
  if (P.g) {
    P.coy = 0.12;
    P.wj = 0;
    P.vcU = false;
  } else P.coy -= pd;
  // le mur vient d'être lâché en se tournant vers lui : la grimpe reste possible un court instant
  P.wrT = P.g ? 0 : Math.max(0, (P.wrT || 0) - pd);
  P.wrJ = P.g ? 0 : Math.max(0, (P.wrJ || 0) - pd);
  /* En l'air, face à une grande paroi et en avançant vers elle : saut la prend à la verticale. De côté ou sans la regarder,
     saut reste un walljump. La touche doit rester tenue : un appui bref n'est qu'un saut. Une seule fois avant de retoucher le sol. */
  if (P.wcO && (P.g || (P.wcO.t -= pd) <= 0)) P.wcO = null;
  if (P.wcO && jump) return offWall(P.wcO.n, ix, iz, r);
  const up =
    P.g || P.coy > 0 || P.v.y < -6
      ? null
      : P.wrT > 0
        ? wallUp(P.wn, P.wrV, f, iz)
        : hs > 2
          ? wallUp(null, { x: P.v.x / hs, z: P.v.z / hs }, f, iz)
          : null;
  P.canUp = !!up;
  if (up && K.KeyE && !ledge(P.p, dir, 2.15))
    return climbRun(up, P.wrT > 0 ? CLIMB2 : P.wrJ > 0 ? 2.6 : 1.7, 4, up.same ? P.wrV : null, P.wrT > 0 || P.wrJ > 0);
  P.stick = Math.max(0, (P.stick || 0) - dt);
  // salto mural : reculer + sauter face à un mur. La face n'a pas besoin d'être bien droite devant soi.
  const fw = iz < 0 && P.wj < 2 && !P.heavy ? bigWall(f.x, f.z, P.g ? 0.8 : 0.55) : null;
  P.canFlip = !!fw;
  if (jump && P.canFlip) {
    const n = fw.n,
      a = P.v.x * n.x + P.v.z * n.z;
    P.v.x = (P.v.x - n.x * a) * 0.5 + n.x * 6.2 + r.x * ix * 2;
    P.v.z = (P.v.z - n.z * a) * 0.5 + n.z * 6.2 + r.z * ix * 2;
    P.v.y = C.jump * 1.1;
    P.g = false;
    P.coy = 0;
    P.wj++;
    P.wrCd = 0.4;
    Fx.dust({ x: P.p.x - n.x * 0.3, y: P.p.y + 0.7, z: P.p.z - n.z * 0.3 }, 6);
    flip({ x: n.x, z: n.z }, WFLIP, 'salto mural', 0.35);
    return;
  }
  // barre d'angle : attrapée au vol, sauf jambes repliées
  if (!P.g && wl && !P.tuck && !(P.cnCd > 0) && hs > 3 && P.v.y > -9) {
    const q = angleAt(P.p, { x: P.v.x / hs, z: P.v.z / hs });
    if (q && w.x * q.t1.x + w.z * q.t1.z > 0) return pivote(q);
  }
  // barre : attrapée au vol, sauf jambes repliées
  if (!P.g && wl && !P.tuck && !(P.brCd > 0) && P.v.y > -9) {
    const q = barAt(P.p, P.v);
    if (q && w.x * q.d.x + w.z * q.d.z > 0.2 && free(q.x, q.b.y - BL - 0.95, q.z, 1.5)) return barre(q);
  }
  if (jump) {
    // en courant vers un muret, l'appui un peu en avance franchit au lieu de sauter dessus
    const b = ledge(P.p, dir, P.g ? 1.6 : 2.15) || (P.g && hs > 3 && ledge(P.p, dir, 1.35, 0.9));
    if (b && M2 && !P.g && b.rel > 1.1 && grab(b)) return; // en visant, on reste suspendu au lieu de monter
    if (b) return lift(b, axis(dir, b.b));
    /* Course verticale : foncer droit sur un grand mur et sauter, on court deux ou trois pas sur la paroi.
       Une arête à portée et on monte (ou on s'accroche en visant) ; sinon on retombe, ou E repousse en salto arrière. */
    if (K.KeyE && !P.vcU && iz > 0 && hs > 3.5 && P.v.y > -2.5 && !P.heavy && (P.g || P.coy > 0)) { // depuis le sol seulement : en l'air, E reste le walljump
      const vw = bigWall(dir.x, dir.z, P.g ? 1.3 : 0.8); // pris un peu tôt, la fin de la course comble l'écart
      if (vw && dir.x * vw.n.x + dir.z * vw.n.z < -0.7) {
        const run = cl((hs - 3.5) / 5, 0, 1);
        return climbRun(vw, P.g ? 2 + 0.5 * run : 1.2 + 0.3 * run, hs);
      }
    }

    if (P.g || P.coy > 0) {
      P.v.y = C.jump;
      P.g = false;
      P.coy = 0;
      P.crouch = false;
      S.cloth();
    } else if (P.wj < 4) {
      const q =
        wallAt(P.p, dir.x, dir.z, 0.45) ||
        wallAt(P.p, r.x, r.z, 0.45) ||
        wallAt(P.p, -r.x, -r.z, 0.45) ||
        wallAt(P.p, P.v.x / (hs || 1), P.v.z / (hs || 1), 0.45);
      if (q) {
        const n = q.n,
          a = P.v.x * n.x + P.v.z * n.z;
        P.v.x = (P.v.x - n.x * a) * 0.8 + n.x * 6.8;
        P.v.z = (P.v.z - n.z * a) * 0.8 + n.z * 6.8;
        P.v.y = C.jump * 1.12;
        P.wj++;
        P.style = 1;
        P.styleN = 'walljump';
        S.cloth();
        Fx.dust({ x: P.p.x - n.x * 0.3, y: P.p.y + 0.5, z: P.p.z - n.z * 0.3 }, 5);
      }
    }
  }
  if (P.g && K.ShiftLeft && wl && (hs > 6 || (M2 && hs > 2.5)) && !P.crouch) {
    // Maj gardé en visant : on franchit aussi, sans lâcher la cible
    const b = ledge(P.p, dir, 1.25, 0.45) || ledge(P.p, dir, 1.25, 0.85); // à pleine vitesse, l'appel se prend plus tôt
    if (b && b.b.t !== 'stair' && (dir.x * dir.x > dir.z * dir.z ? b.b.x2 - b.b.x1 : b.b.z2 - b.b.z1) < 1.4)
      return lift(b, axis(dir, b.b));
  }
  if (!P.g && wl && P.v.y < 2.5 && !P.tuck) {
    const b = ledge(P.p, dir, 2.05),
      low = b && b.rel < 1.35 && (dir.x * dir.x > dir.z * dir.z ? b.b.x2 - b.b.x1 : b.b.z2 - b.b.z1) < 1.4;
    // de côté ou en arrière : on franchit ce qui est bas, on ne grimpe pas sans regarder
    if (b && M2 && b.rel > 1.1 && grab(b)) return;
    if (b && b.rel > 0.6 && (iz > 0 || low)) return lift(b, axis(dir, b.b));
  }
  if (!P.g && P.wrCd <= 0 && wl && hs > 4.5 && P.v.y > -7 && P.v.y < 5.5) {
    const d = { x: P.v.x / hs, z: P.v.z / hs };
    for (const s of [1, -1]) {
      const q =
        wallAt(P.p, d.z * s, -d.x * s, 0.3, true) || wallAt(P.p, (d.z * s + d.x) * 0.707, (-d.x * s + d.z) * 0.707, 0.25, true);
      if (q && Math.abs(d.x * q.n.x + d.z * q.n.z) < 0.8) {
        P.wn = q.n;
        P.v.y = Math.max(P.v.y, 2.4);
        P.crouch = false;
        P.topT = 0;
        P.canTop = false;
        go('wallrun');
        S.cloth();
        return;
      }
    }
  }
  // glissade : libre, ou aimantée vers un couvert en face
  if (crouch && !P.g) {
    if (!P.tucked) {
      P.tuck = 0.45;
      P.tucked = true;
      P.p.y += P.tuck;
      P.h = 1.05;
      S.cloth();
    }
  } else if (crouch) {
    if (P.g && K.ShiftLeft && wl && hs > 5) {
      P.dd = dir;
      const q = ray({ x: P.p.x, y: P.p.y + 0.6, z: P.p.z }, { x: dir.x, y: 0, z: dir.z }, C.coverReach + R);
      P.slideTo = COVER && X.autoCover && q.box && q.box.t !== 'beam' && q.box.y2 - P.p.y > 0.85 ? q.box : null;
      P.v.x = dir.x * C.slideSpeed;
      P.v.z = dir.z * C.slideSpeed;
      go('slide');
      S.slide();
      Fx.dust(P.p, 6, 1);
      return;
    }
    P.crouch = !P.crouch;
    P.duck = (P.duck || 0) + 1;
  }
  P.duck = Math.max(0, (P.duck || 0) - dt * 1.1);
  if (sprint && P.crouch && free(P.p.x, P.p.y, P.p.z, 1.8)) P.crouch = false;
  // Couvert : on s'y accroche en poussant vers la paroi (ou accroupi contre elle), on le quitte en s'en éloignant ou en sprintant.
  // Couvert automatique coupé dans les options : seule la touche dédiée accroche.
  let c = null;
  P.noCov = Math.max(0, (P.noCov || 0) - dt);
  if (COVER && hit.has('KeyZ')) {
    if (P.inCov) P.noCov = 0.4;
    else {
      P.stick = 0.25;
      P.noCov = 0;
    }
  }
  if (COVER && P.g && hs < 9 && !P.noCov) {
    const q = coverAt(P.p, P.inCov ? 0.55 : P.stick > 0 ? 0.6 : 0.42),
      e = q && coverInfo(P.p, q);
    if (q && Math.min(e.hi, e.lo) > -0.08) {
      // au-delà de l'angle, il n'y a plus de mur où s'adosser
      const wn = w.x * q.n.x + w.z * q.n.z;
      P.pushT = wl && wn < -0.6 ? (P.pushT || 0) + dt : 0;
      P.awayT = wl && wn > 0.45 ? (P.awayT || 0) + dt : 0;
      const along = sprint && wn > -0.5;
      if (
        P.inCov
          ? P.awayT < 0.07 && !along
          : !along && (P.stick > 0 || (X.autoCover && (P.pushT > (q.low ? 0.03 : 0.1) || P.crouch)))
      )
        c = q;
    }
  }
  P.inCov = !!c;
  const I = (P.cover = c && coverInfo(P.p, c)),
    low = !!I?.low;
  P.was = I;
  if (!I) P.pushT = P.pushT && P.pushT < 0.3 ? P.pushT : 0;
  if (I && !M2 && M0) P.blindT = 0.4;
  else if (COVER) P.blindT = Math.max(0, (P.blindT || 0) - dt);
  // tir à l'aveugle : par-dessus un muret, ou au coin d'un mur ; seuls l'arme et le bras dépassent
  if (I && !M2 && !M0 && !(P.rq > 0)) P.combat = Math.min(P.combat, 0.06); // visée relâchée : il rentre aussitôt
  const corner = I && !low && !M2 && P.blindT > 0 ? peekSide(I, low) : 0;
  P.blind = !!I && !M2 && P.blindT > 0 && (low || !!corner);
  const wantAim = !!I && !P.blind && (M2 || (M0 && !low) || (P.combat > 0 && !low));
  if (I) {
    P.crouch = false;
    const along = wl ? w.x * I.tx + w.z * I.tz : 0,
      see = f.x * I.tx + f.z * I.tz;
    // regarde vers le déplacement, sinon vers le bord le plus proche, sinon vers la caméra
    if (Math.abs(along) > 0.35) P.cs = along > 0 ? 1 : -1;
    else if (Math.abs(see) > (Math.sign(see) === P.cs ? 0.2 : 0.35)) P.cs = see > 0 ? 1 : -1;
    else if (hs < 0.5 && Math.min(I.hi, I.lo) < 0.75) P.cs = I.hi < I.lo ? 1 : -1;
  }
  if (COVER) P.lean = corner || (I && wantAim ? peekSide(I, low) : 0);
  else adapt(dt);
  if (P.lean && I) P.cs = P.lean * (r.x * I.tx + r.z * I.tz) > 0 ? 1 : -1;
  const over = low && M2 && !P.lean;
  // jambes repliées en l'air : 45 cm de passage en plus sous les pieds, une fois par saut
  if (P.g) {
    P.tuck = 0;
    P.tucked = false;
  } else if (P.tuck) {
    if (!K.KeyC && free(P.p.x, P.p.y - P.tuck, P.p.z, STAND)) {
      P.p.y -= P.tuck;
      P.h = STAND;
      P.tuck = 0;
    }
  }
  if (!P.tuck) glideH(P.crouch || (low && !over) ? P.riseH || LOW : over ? 1.5 : STAND, pd);
  const limp = (P.slowT > 0 ? 0.68 : 1) * (P.heavy > 0 ? 0.42 : 1);
  // omni-mouvement : même allure dans toutes les directions, à peine moins vite de côté et en arrière
  const ahead = w.x * f.x + w.z * f.z,
    omni = ahead >= 0 ? mix(C.omniSide, 1, Math.min(1, ahead / 0.7)) : mix(C.omniSide, C.omniBack, -ahead);
  const top =
    limp *
    (I
      ? wantAim
        ? P.lean
          ? 0
          : 1.9
        : low
          ? C.crouch
          : corner
            ? 1.2
            : 3.2
      : P.crouch || P.h < 1.3
        ? C.crouch
        : M2
          ? wpn().walk
          : (sprint ? C.sprint * (1 + C.flowMax * (P.flow || 0)) : C.run) * omni);
  if (P.g) {
    const a = C.accel * pd;
    let gx = w.x * top,
      gz = w.z * top;
    const pente = map && surToit(P.p);
    if (pente) ((gx = pente.x * 5 + w.x), (gz = pente.z * 5 + w.z)); // un toit de guet ne tient personne : on en glisse
    if (I && P.awayT <= 0) {
      // suit la paroi, s'arrête avant le bord (insister 0,35 s pour sortir)
      let al = gx * I.tx + gz * I.tz;
      const room = (al > 0 ? I.hi : I.lo) - 0.3;
      if (Math.abs(al) > 0.2 && room < 0.02) {
        P.edgeT = (P.edgeT || 0) + dt;
        if (P.edgeT < 0.35) al = 0;
      } else {
        P.edgeT = 0;
        if (Math.abs(al) > 0.2) al = Math.sign(al) * Math.min(Math.abs(al), Math.max(0.6, room * 9));
      }
      const pull = (I.d - R) * 7;
      gx = I.tx * al - I.n.x * pull;
      gz = I.tz * al - I.n.z * pull;
    }
    let dx = gx - P.v.x,
      dz = gz - P.v.z;
    const l = Math.hypot(dx, dz);
    if (l > a) {
      dx *= a / l;
      dz *= a / l;
    }
    P.v.x += dx;
    P.v.z += dz;
  } else {
    P.v.x += w.x * 15 * pd;
    P.v.z += w.z * 15 * pd;
    const n = hsp(),
      m = Math.max(hs, 6.4);
    if (n > m) setHs(m);
  }
  const vy = P.v.y,
    air = !P.g;
  grav();
  move(P, pd);
  if (!air && !P.g && P.crouch && P.hgCd <= 0) {
    // accroupi, franchir le bord d'un toit : on se laisse pendre au lieu de tomber
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (x * P.v.x + z * P.v.z > -0.3) continue; // le bord est derrière soi
      const q = { x: P.p.x, y: P.p.y - 1.7, z: P.p.z },
        o = ledge(q, { x, z }, 2.3, 0.35, true);
      if (o && Math.abs(o.y - P.p.y) < 0.3 && grab(o)) return;
    }
  }
  if (air && P.g) {
    const k = cl(-vy / 14, 0, 1),
      tk = P.tuck;
    pm.land = k;
    P.tuck = 0;
    P.leapT = null;
    if (P.kick === 1 && P.melT < 0.9 && !melHit.size) P.heavy = Math.max(P.heavy, 0.3); // coup de pied dans le vide : on retombe mal
    if (vy < -5) {
      S.land();
      Fx.dust(P.p, 5, 0.8);
    }
    if (P.lrT > 0 && vy < -4.5) {
      // au bon moment : on absorbe en roulant, sans perdre de vitesse ni de santé
      const s = cl(hsp(), C.rollSpeed, C.sprint * (1 + C.flowMax));
      P.dd = wl ? { x: w.x, z: w.z } : hsp() > 1 ? { x: P.v.x / hsp(), z: P.v.z / hsp() } : dir;
      P.v.x = P.dd.x * s;
      P.v.z = P.dd.z * s;
      P.lrT = 0;
      P.crouch = false;
      fig('roulade de réception', 0.35);
      go('roll');
      S.woosh();
      if (vy < -18) hurt((-vy - 18) * 6, null);
      return;
    }
    if (tk && K.KeyC && hsp() > 5) {
      // accroupi gardé jusqu'au sol : on repart en glissade
      const s = Math.max(hsp(), C.slideSpeed);
      P.dd = { x: P.v.x / hsp(), z: P.v.z / hsp() };
      P.v.x = P.dd.x * s;
      P.v.z = P.dd.z * s;
      P.slideTo = null;
      flow(0.15);
      go('slide');
      S.slide();
      if (vy < -13) hurt((-vy - 13) * 6, null);
      return;
    }
    if (vy < -9.5) {
      // grosse chute sans roulade : on reste cloué un instant
      P.heavy = 0.4;
      P.flow = 0;
      P.v.x *= 0.35;
      P.v.z *= 0.35;
      shake = Math.max(shake, 0.28);
    }
    if (vy < -13) hurt((-vy - 13) * 6, null);
  }
}
// Cherche de quel côté sortir : rien si la ligne est libre, sinon le plus petit décalage qui dégage l'arme
/* Couverture souple, dans l'esprit de The Last of Us 2 : on n'est jamais « à couvert », le déplacement reste entièrement libre.
   Le corps ne s'adapte que si le décor gêne vraiment le tir demandé :
   - accroupi derrière un muret, viser ou tirer le fait dépasser juste de ce qu'il faut ; relâcher le fait redescendre ;
   - près d'un angle, il se penche du côté libre, juste assez pour que l'arme passe ;
   - tirer sans viser, à l'arrêt ou au pas : tir à l'aveuglette. Il reste caché, seuls l'arme et le bras passent l'arête ;
   - rechargement ou visée relâchée : il se recache tout seul. */
const LEAN_MAX = 0.8;
function leanFor(d, y, keep) {
  const r = rgt(yaw),
    clear = (a) => {
      for (const e of [-0.12, 0.1]) {
        const o = { x: P.p.x + r.x * (a + e), y, z: P.p.z + r.z * (a + e) };
        if (ray(o, d, 1.9).t < 1.8) return false;
      }
      const s = Math.sign(a);
      return ray({ x: P.p.x, y, z: P.p.z }, { x: r.x * s, y: 0, z: r.z * s }, Math.abs(a) + 0.3).t > Math.abs(a) + 0.24;
    };
  // d'abord le côté où il est déjà penché, sinon le bord le plus proche
  let best = 0;
  for (let a = 0.08; a <= LEAN_MAX; a += 0.06) {
    const S_ = keep ? [keep, -keep] : [P.sh, -P.sh];
    for (const s of S_)
      if (clear(a * s)) {
        best = (a + 0.05) * s;
        break;
      }
    if (best) break;
  }
  return best;
}
function adapt(dt) {
  const calm = P.g && P.rel <= 0 && P.melT >= 1 && !K.ShiftLeft,
    wasB = P.blind0;
  P.blindT = M2 ? 0 : M0 && wasB ? 0.4 : Math.max(0, (P.blindT || 0) - dt); // il garde le bras dehors un instant entre deux tirs
  const byArm = calm && !M2 && hsp() < (wasB ? 4.6 : 3.4) && (M0 || P.rq > 0 || (wasB && P.blindT > 0)),
    want = byArm || (calm && (M2 || M0 || P.rq > 0)),
    d = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) },
    c = hsp() < 7 ? coverAt(P.p, 0.5) : null;
  P.near = c && coverInfo(P.p, c);
  P.scare = Math.max(0, (P.scare || 0) - dt * 1.5);
  let T = 0,
    H = 0;
  if (want) {
    const y = P.p.y + (P.crouch ? LOW - 0.33 : 1.44),
      q = ray({ x: P.p.x, y, z: P.p.z }, d, 1.5);
    if (q.box && q.t < 1.5) {
      const top = q.box.y2 - P.p.y,
        // plus on vise bas, plus il faut dépasser pour voir l'autre côté
        h = cl(top + 0.47 + Math.max(0, -pitch) * 0.7, LOW, STAND),
        up = P.crouch && top < 1.4 && (byArm || free(P.p.x, P.p.y, P.p.z, h)),
        a = leanFor(d, y, Math.sign(P.rawT || 0));
      if (a && (!up || (Math.abs(a) < (P.rawT ? 0.68 : 0.54) && !(byArm && a < 0)))) T = a; // à gauche le bras croise : par-dessus si on peut
      else if (up) H = h;
    }
  }
  // en marchant, un poteau ou une arête frôlée ne fait pas clignoter la posture : elle ne change que si la situation dure
  const kind = (T, H) => (T ? Math.sign(T) : H ? 5 : 0),
    k0 = kind(P.rawT || 0, P.rawH || 0),
    k1 = kind(T, H);
  if (want && k0 !== k1) {
    P.kT = (P.kT || 0) + dt;
    if (P.kT < (k0 ? 0.14 : hsp() > 2 ? 0.05 : 0)) {
      T = P.rawT || 0;
      H = P.rawH || 0;
    } else P.kT = 0;
  } else P.kT = 0;
  if (T && !P.rawT) P.sh0 ||= P.sh;
  P.rawT = T;
  P.rawH = H;
  // de quel côté passe la caméra pendant qu'il se penche ; on lui rend son épaule ensuite
  if (T) {
    P.sh = Math.sign(T);
    P.shT = 0.35;
  } else if (P.sh0 && (P.shT -= dt) <= 0) {
    P.sh = P.sh0;
    P.sh0 = 0;
  }
  const was = P.softOn;
  P.softOn = !!(T || H);
  P.blind = P.blind0 = byArm && P.softOn;
  P.softT = P.softOn ? (was && wasB === P.blind ? P.softT + dt : 0) : 0;
  P.bo = P.blind ? T : 0; // de combien l'arme passe l'angle ; 0 : par-dessus
  P.bTop = P.blind && !T && P.near ? P.near.top : 0;
  if (P.blind) {
    // le corps ne vient qu'à portée de bras, ou recule d'un rien s'il dépassait
    const s = Math.sign(T),
      r = rgt(yaw),
      b = T ? cl(Math.abs(T) - (s > 0 ? 0.45 : 0.22), -0.24, 0.34) : 0;
    T = b < 0 && ray({ x: P.p.x, y: P.p.y + 0.7, z: P.p.z }, { x: -r.x * s, y: 0, z: -r.z * s }, 0.6).t < 0.34 - b ? 0 : b * s;
    H = 0;
  }
  P.leanT = T;
  P.riseH = H;
  P.lean = (P.lean || 0) + (T - (P.lean || 0)) * (1 - Math.exp(-(T ? 17 : 13) * dt));
  if (!T && Math.abs(P.lean) < 0.01) P.lean = 0;
  // visée relâchée derrière un abri : il se recache aussitôt, l'arme ne reste pas en l'air
  if (was && !P.softOn) P.hideT = 0.5;
  P.hideT = Math.max(0, (P.hideT || 0) - dt);
  if (!want && P.hideT > 0) P.combat = Math.min(P.combat, 0.05);
}
function peekSide(I, low) {
  const r = rgt(yaw),
    f = fwd(yaw),
    y = P.p.y + (low ? 0.92 : 1.42),
    into = -(f.x * I.n.x + f.z * I.n.z);
  if (into < 0.2) return 0;
  if (low && Math.min(I.hi, I.lo) > 0.62) return 0; // loin des bords : par-dessus
  const clear = (a) => {
    const o = { x: P.p.x + r.x * a, y, z: P.p.z + r.z * a };
    return (
      [-0.1, 0.12].every((e) => ray({ x: o.x + r.x * e, y, z: o.z + r.z * e }, f, 1.7).t > 1.6) &&
      ray({ x: P.p.x, y, z: P.p.z }, { x: r.x * Math.sign(a), y: 0, z: r.z * Math.sign(a) }, Math.abs(a) + 0.25).t >
        Math.abs(a) + 0.2
    );
  };
  if (P.lean && clear(P.lean)) return P.lean; // garde le même côté tant qu'il convient
  const fav = P.cs * (r.x * I.tx + r.z * I.tz) >= 0 ? 1 : -1; // d'abord le bord vers lequel il est déjà tourné
  for (const a of [0.42, 0.54, 0.66, 0.78])
    for (const s of [fav, -fav])
      if (clear(a * s)) {
        P.sh = s;
        return a * s;
      }
  return 0;
}
// aligne le franchissement sur la face du muret, pour ne pas glisser de côté
const axis = (d, b) => {
  const n = sideNormal(P.p, b);
  return n && Math.abs(d.x * n.x + d.z * n.z) > 0.5
    ? { x: -n.x || 0, z: -n.z || 0 }
    : Math.abs(d.x) > Math.abs(d.z)
      ? { x: Math.sign(d.x), z: 0 }
      : { x: 0, z: Math.sign(d.z) };
};
const ROLL = 0.42, // durée de la roulade debout
  ROLLF = 0.76, // à partir de là le corps est déjà relevé : on peut tirer
  LROLL = 0.5; // durée de la roulade allongée
const stName = () => (P.st === 'move' && !P.g && P.coy < 0.02 ? 'air' : P.st);

// ---------- armes et balles ----------
const shots = [];
const wpn = () => WEAPONS[P.w];
let gerR = 60,
  roomT = 0,
  wallN = 0;
// une décharge de pompe dans un mur : trois impacts suffisent à l'oreille
const wallSnd = (e, d) => wallN++ < 3 && heard(e, () => S.wall(d));
function swap(i) {
  if (i === P.w) return;
  if (P.st === 'hang' && !WEAPONS[i].short) return feed('Suspendu : pistolet seulement');
  P.hgW = 0;
  // changer d'arme ne fait pas sauter le temps de chambrage : il reprend au retour
  P.wait[P.w] = P.chT ? Math.max(0, P.cd) : 0;
  const T = drawTime(WEAPONS[i], wpn(), WEAPONS[P.lw]);
  if (!WEAPONS[i].short) P.lw = i;
  P.w = i;
  P.rel = 0;
  P.cd = T + (P.wait[i] || 0);
  P.chT = P.wait[i] ? P.cd : 0;
  setGun(pm, WEAPONS[i], undefined, T);
  S.draw();
}
function reload() {
  const w = wpn();
  if (w.single || P.rel > 0 || P.ammo[P.w] >= w.mag) return;
  if (P.st === 'hang') return feed('Suspendu : impossible de recharger');
  P.rel = 1;
  S.reload(w.id, w.reload);
}
function aimPoint() {
  const d = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    c = cam.position,
    t0 = Math.max(0, (P.p.x - c.x) * d.x + (P.p.y + 1 - c.y) * d.y + (P.p.z - c.z) * d.z) + 0.2,
    o = c.clone().addScaledVector(d, t0);
  const h = trace(o, d, 200, P);
  return { d, pt: o.addScaledVector(d, Math.max(1.2, h.t)), h };
}
function trace(o, d, max, from) {
  // monde, caisses, cibles, personnages
  const w = ray(o, d, max);
  let t = w.t,
    res = { t, box: w.box };
  const pr = Ph.rayProps(o, d, t);
  if (pr) res = { t: (t = pr.t), prop: pr.o };
  for (const q of map ? [] : targets) {
    if (q.up < 0.7 || d.x <= 0.02) continue;
    const a = (q.x - o.x) / d.x;
    if (a < 0 || a > t) continue;
    const y = o.y + d.y * a - q.y,
      z = o.z + d.z * a - q.z,
      hd = Math.hypot(z, y - 0.96) < 0.16,
      bd = y > 0 && y < 0.82 && Math.abs(z) < 0.27;
    if (hd || bd) res = { t: (t = a), tgt: q, pts: hd || Math.hypot(z, y - 0.52) < 0.12 ? 10 : 5 };
  }
  if (from !== P && P.st !== 'dead') {
    const h = raySpheres(pSph, o, d, t);
    if (h) res = { t: (t = h.t), who: P, part: h.part };
  }
  if (from === P)
    for (const b of bots)
      if (b.alive && !pal(b)) {
        const dx = b.p.x - o.x,
          dz = b.p.z - o.z,
          k = dx * d.x + dz * d.z;
        if (k < -2) continue;
        const h = raySpheres(b.sph, o, d, t);
        if (h) res = { t: (t = h.t), who: b, part: h.part };
      }
  for (const q of panes) {
    if (!q.on) continue;
    const k = q.ax,
      a = (q.at - o[k]) / (d[k] || 1e-9);
    if (a <= 0 || a >= t) continue;
    const y = o.y + d.y * a,
      c = k === 'x' ? 'z' : 'x',
      u = o[c] + d[c] * a;
    if (y > q.y1 && y < q.y2 && u > q[c + '1'] && u < q[c + '2']) (res.glass ||= []).push(q);
  }
  return res;
}
/* Coup de crosse : cône devant soi, 70 cm au-delà du corps. Mortel, mais pas à travers un mur ni derrière un couvert haut. */
const MEL = 0.5,
  melHit = new Set();
function melee(dt) {
  P.melT += dt / MEL;
  if (P.melT < 0.26 || P.melT > 0.5) return;
  const f = fwd(yaw),
    o = V(P.p.x, P.p.y + P.h * 0.72, P.p.z);
  for (const q of trace(o, f, R + C.meleeReach, P).glass || []) breakGlass(q, f[q.ax], true);
  const cosA = Math.cos((C.meleeAngle * Math.PI) / 180);
  for (const b of bots) {
    if (!b.alive || pal(b) || melHit.has(b)) continue;
    let best = null,
      bd = R + C.meleeReach;
    for (const s of b.sph) {
      const c = s[0],
        d = c.distanceTo(o) - s[1],
        x = c.x - o.x,
        z = c.z - o.z,
        l = Math.hypot(x, z);
      if (d < bd && (l < 0.25 || (x * f.x + z * f.z) / l > cosA) && los(o, c)) {
        bd = d;
        best = s;
      }
    }
    if (!best) continue;
    melHit.add(b);
    S.butt();
    shake = Math.max(shake, 0.35);
    const s = { d: f.clone(), wp: wpn(), wid: 'crosse', dmg: 200, gone: 0, melee: true };
    (b.net ? hitNet : hitBot)(b, s, best[2] === 'head' ? 'head' : 'body', best[0].clone());
  }
}
let pSph = [];
// vitres du terrain : elles ne gênent ni la balle ni le corps, mais cassent avec fracas
const panes = [];
// À couvert, la balle ne part qu'une fois l'arme réellement sortie
const armed = () => {
  if (P.blind && !P.cover) {
    const m = pm.muzzle[0],
      r = rgt(yaw),
      f = fwd(yaw),
      e = P.softT < 0.3 ? 0.07 : 0.01, // marge entre le canon et l'arête
      q = { x: m.x - r.x * Math.sign(P.bo) * e, y: m.y - (P.bo ? 0 : e), z: m.z - r.z * Math.sign(P.bo) * e };
    return ray(q, f, 1.4).t > 1.3 && ray(m, f, 0.7).t > 0.6;
  }
  if (P.softOn && P.softT < 0.4) {
    // le coup part dès que l'arme est vraiment dégagée
    if (Math.abs(P.lean - P.leanT) > 0.07 || (P.riseH && P.h < P.riseH - 0.06)) return false;
    return ray(pm.muzzle[0], fwd(yaw), 0.7).t > 0.6;
  }
  const c = pm.cv;
  if (!c || !P.cover) return true;
  return P.blind ? c.bw > 0.82 : c.aw > 0.86 && Math.abs(c.ln - P.lean) < 0.09;
};
// dispersion du prochain tir, en radians : sert au tir et au cercle du viseur
function spread(w) {
  const hs = hsp(),
    still = w.scope && scoped && ['dive', 'land', 'lroll'].includes(P.st), // shootdodge à la lunette : la balle va où l'on vise
    tricky = ['dive', 'land', 'corner', 'barre', 'wallrun', 'slide', 'vault', 'wheel', 'flip'].includes(P.st) && !still,
    ads = M2 && (!w.scope || scoped);
  let sp = tricky ? w.stunt : (ads ? w.ads : w.hip) + Math.min(0.03, hs * w.move * (ads ? 0.6 : 1)) + (P.g ? 0 : 0.015);
  if (still) sp = 0.0025;
  if (w.scope && scoped && P.scT < 0.3) sp = Math.min(sp, 0.0015); // quick scope : juste à l'ouverture, même en mouvement ou en l'air
  if (P.blind) sp = Math.max(sp, w.hip) + 0.045;
  if (P.st === 'hang') sp += 0.008; // une seule main
  if (P.shakeT > 0) sp += 0.022;
  if (P.heavy > 0) sp += 0.03;
  if (P.ducking) sp += 0.02; // tirer pendant qu'on s'accroupit coûte en précision
  return sp;
}
/* Douille : elle sort par la fenêtre d'éjection de l'arme telle qu'elle est tenue, avec l'élan du tireur. */
function ejecte(m, id, v) {
  const g = m.gun?.[0],
    o = g?.userData.port;
  if (!o || m.wid !== id) return;
  const d = (x, y, z) => V(x, y, z).applyQuaternion(g.quaternion);
  Fx.shell(d(...o).add(g.position), d(1, 0.12, 0.12), id, { v, k: m === pm && fpv.on ? (id === 'sniper' ? 0.26 : 0.36) : 1, up: d(0, 1, 0) });
}
// pompe : la cartouche vide sort quand le fût arrive au bout de sa course
const vidange = (m, v) => {
  if (m.wid === 'pompe' && m.pt >= 0.25 && (m.ptE ?? 9) < 0.25) ejecte(m, 'pompe', v);
  m.ptE = m.pt;
};
function fire() {
  const w = wpn();
  if (!armed()) {
    P.combat = Math.max(P.combat, 0.25);
    P.rq = 0.35; // l'arme sort : le coup part dès qu'elle est en place
    return;
  }
  if (P.ammo[P.w] <= 0) {
    S.dry(wpn().id);
    reload();
    P.cd = 0.25;
    return;
  }
  P.ammo[P.w]--;
  P.fireT = 0.3; // un tir s'entend : les bots proches savent d'où il vient
  P.cd = (1 / w.rate) * (P.caught ? 1 / P.slowK : 1);
  P.chT = w.chamber && (w.single || P.ammo[P.w] > 0) ? P.cd : 0;
  if (w.bolt) P.boltT = 0;
  P.combat = P.blind ? 0.15 : 1.3; // après un tir à l'aveugle on reste caché
  const { pt } = aimPoint(),
    mz = pm.muzzle[0].clone(),
    sh = P.blind && !P.cover ? V(P.p.x, mz.y, P.p.z).addScaledVector(rgt(yaw), P.bo) : P.cover ? V(P.p.x, mz.y, P.p.z).addScaledVector(rgt(yaw), P.lean) : V(P.p.x, P.p.y + P.h * 0.78, P.p.z).addScaledVector(rgt(yaw), P.lean || 0);
  let d = pt.clone().sub(mz);
  if (d.length() < 0.6 || (P.blind && d.dot(fwd(yaw)) < 1)) d = fwd(yaw); // au ras de l'abri, la vue peut buter dessus : le tir part droit devant
  d.normalize();
  const wall = ray(sh, mz.clone().sub(sh).normalize(), mz.distanceTo(sh));
  if (wall.box && wall.t < mz.distanceTo(sh) - 0.02) {
    const e = sh.clone().addScaledVector(mz.clone().sub(sh).normalize(), wall.t);
    Fx.burst(e, 5, '#ffd9a0', 2);
    S[w.id]();
    pm.rec = 1;
    return;
  }
  for (const b of bots) {
    if (!b.alive || pal(b)) continue;
    const v = mz.clone().sub(sh),
      L = v.length(),
      q = raySpheres(b.sph, sh, v.normalize(), L);
    if (q) mz.copy(sh).addScaledVector(v, Math.max(0, q.t - 0.05)); // canon dans l'ennemi : le tir part de plus près
  }
  stats.shot++;
  const sp = spread(w);
  P.flow = 0;
  const fan = w.pellets > 1 ? gerbe(d, sp, w.pellets) : null,
    grp = fan && new Map(), // plombs de ce tir déjà logés dans la tête de chacun
    dirs = [];
  for (let i = 0; i < w.pellets; i++) {
    const e = fan
      ? fan[i]
      : d
          .clone()
          .add(V(rnd(sp, -sp), rnd(sp, -sp), rnd(sp, -sp)))
          .normalize();
    if (P.blind) {
      // la dispersion ne renvoie pas la balle dans son propre abri
      const r = P.bo ? rgt(yaw).multiplyScalar(Math.sign(P.bo)) : V(0, 1, 0),
        a = e.dot(r) - d.dot(r);
      if (a < 0) e.addScaledVector(r, -a * 0.8).normalize();
    }
    dirs.push(e);
    shots.push({
      p: mz.clone(),
      d: e,
      v: w.speed,
      life: 1.4,
      gone: 0,
      trail: w.scope ? 9 : 2.6,
      w: w.scope ? 0.028 : 0.018,
      c: '#ffe6b8',
      dmg: w.dmg,
      wp: w,
      head: w.head,
      from: P,
      wid: w.id,
      grp,
    });
  }
  if (NET.on) {
    NET.tir(P.w, scoped ? (P.scT < 0.3 ? 2 : 1) : 0, P.bt > 0 && !P.caught ? C.btBullet : P.caught ? P.slowK : 1, mz, dirs);
    NET.shot(P.w, d, scoped ? (P.scT < 0.3 ? 2 : 1) : 0);
    P.inv = 0; // tirer met fin à la protection
  }
  S[w.id]();
  pm.rec = 1;
  pm.recoil = 1;
  fpv.hit = 1;
  Fx.muzzle(mz, d, w.id, { at: pm.muzzle[0], fp: fpv.on, ads: fpv.on && aimAmt > 0.5, scope: scoped });
  if (!w.bolt && !w.chamber) ejecte(pm, w.id, P.v); // au verrou et à la pompe, la douille sort quand on les tire
  kick += w.kick;
  pitch = Math.min(1.15, pitch + w.kick * 0.55);
  yaw += rnd(w.kick, -w.kick) * 0.35;
  shake = Math.max(shake, w.id === 'pompe' ? 0.32 : w.bolt ? 0.3 : 0.06);
}
function bullets(dt, mine) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i],
      q = s.from === P ? mine : dt,
      L = s.v * q;
    s.life -= q;
    const foe = s.from !== P && !pal(s.from);
    if (!s.beam && (foe || s.wp?.scope)) {
      // tir adverse : un sillage orange reste un instant derrière la balle, plus fort du côté du tireur
      const big = s.wp?.scope || s.precise,
        pel = s.wp?.pellets > 1;
      s.beam = Fx.beam(
        s.p.clone().addScaledVector(s.d, s.from === P && scoped ? 1.4 : 0),
        s.p,
        foe ? '#ff4a08' : '#ffffff',
        big ? 0.03 : 0.018,
        foe ? { l: big ? 1 : pel ? 0.2 : 0.32, al: big ? 1 : pel ? 0.65 : 0.95, px: big ? 3 : pel ? 1.3 : 2.1, tb: 0.85 } : {},
      );
    }
    const h = trace(s.p, s.d, L, s.from);
    if (s.from !== P && !s.wz && P.st !== 'dead' && !pal(s.from)) {
      // une balle qui frôle s'entend, du bon côté
      const o = head(P),
        k = (o.x - s.p.x) * s.d.x + (o.y - s.p.y) * s.d.y + (o.z - s.p.z) * s.d.z;
      if (k > 0 && k < h.t) {
        const c = s.p.clone().addScaledVector(s.d, k),
          m = Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z);
        s.wz = true;
        if (m < 1.9 && h.who !== P) {
          heard(c, () => S.whiz(m, !!s.wp?.scope));
          P.scare = Math.min(1, (P.scare || 0) + (s.wp?.scope ? 1 : 0.65)); // une balle qui frôle : il se tasse derrière son abri
          shake = Math.max(shake, (s.wp?.scope ? 0.16 : 0.07) * (1 - m / 1.9));
        }
      }
    }
    for (const q of h.glass || []) breakGlass(q, s.d.x * (q.ax === 'x') + s.d.z * (q.ax === 'z'), s.from === P);
    const real = h.t < L - 1e-6 || h.who || h.tgt || h.prop;
    s.p.addScaledVector(s.d, h.t);
    s.gone += h.t;
    if (s.beam && s.gone < 160) s.beam.b.copy(s.p);
    if (!real) {
      if (s.life <= 0) shots.splice(i, 1);
      continue;
    }
    shots.splice(i, 1);
    const e = s.p,
      dist = e.distanceTo(cam.position);
    if (h.who === P) {
      if (s.from !== P && !s.ghost) {
        const z = ZONE[h.part];
        if (z.slow) P.slowT = z.slow * 0.7;
        if (z.shake) P.shakeT = z.shake;
        hurt(h.part === 'head' && C.headKill && s.precise ? 999 : C.botDamage * z.k, s.from, s.d, h.part);
        Fx.burst(e, 6, '#e2502f', 1.6);
      }
    } else if (h.who) (h.who.net ? hitNet : hitBot)(h.who, s, h.part, e);
    else if (h.tgt) hitTarget(h.tgt, h.pts, e, s);
    else if (h.prop) {
      Ph.push(h.prop, s.d, e, s.dmg * 0.32);
      Fx.burst(e, 5, '#d9a05c', 2);
      wallSnd(e, dist);
    } else if (h.box) {
      const n = boxNormal(e, h.box);
      if (s.from !== P && P.near && Math.hypot(e.x - P.p.x, e.y - P.p.y - 1, e.z - P.p.z) < 1.8) P.scare = Math.min(1, (P.scare || 0) + 0.5);
      if (foe) Fx.emit({ x: e.x + n[0] * 0.03, y: e.y + n[1] * 0.03, z: e.z + n[2] * 0.03 }, { x: 0, y: 0, z: 0 }, { c: '#ff6a1a', s: 0.075, l: 0.9, g: 0 }); // l'impact adverse rougeoie un instant
      Fx.puff(e, n);
      Fx.decal(e, n, s.wid === 'sniper' ? 1.9 : s.wid === 'pompe' ? 0.7 : 1);
      Fx.burst(e, 4, '#e0d6c2', 1.7, { nx: n[0], ny: n[1], nz: n[2] });
      if (Math.random() < 0.5) Fx.burst(e, 2, '#ffcf85', 3.5, { nx: n[0], ny: n[1], nz: n[2], s: 0.016 });
      wallSnd(e, dist);
    }
  }
}
function hurt(d, by, dir, part) {
  if (P.inv > 0 || P.st === 'dead') return;
  P.hp -= d;
  P.hurtT = 0;
  P.flow = 0;
  hurtA = Math.min(1, hurtA + 0.35 + d / 60);
  S.hurt();
  shake = Math.max(shake, 0.22);
  if (dir) {
    flinch(pm, dir, 0.6, part);
    HUD.hit(Math.atan2(-dir.x, -dir.z) + Math.PI, d);
  }
  if (P.hp > 0) {
    if (P.st === 'hang' && dir) drop(0.7); // touché, il lâche prise
    return;
  }
  P.hp = 0;
  STASH.drop();
  P.st = 'dead';
  P.t = 0;
  P.bt = 0;
  S.fail();
  resT = 0;
  Ph.step(1e-3, { x: 0, y: -40, z: 0 }, 1);
  Ph.ragdoll(pm, { x: P.v.x, y: P.v.y, z: P.v.z }, dir || { x: 0, y: 0, z: 0 }, part || 'body');
  if (NET.on) NET.died(by?.id, part);
  // d'où c'est venu : le trait de la balle reste affiché, la vue se tourne vers le tireur, et le message donne l'arme et la distance
  const k = by?.bot || by;
  P.killY = null;
  if (k?.m && k.p) {
    const from = k.m.muzzle[0].clone(),
      d = Math.hypot(k.p.x - P.p.x, k.p.z - P.p.z);
    if (d > 0.5) P.killY = Math.atan2(-(k.p.x - P.p.x), -(k.p.z - P.p.z));
    Fx.clearBeams();
    if (d > 2.2) Fx.beam(from, V(P.p.x, P.p.y + 1.15, P.p.z), '#ff4a08', 0.035, { l: 2.6, al: 1, px: 3, tb: 0.85 });
    toast('À terre', [by.name, WEAPONS[k.wi]?.name, Math.max(1, Math.round(d)) + ' m', part === 'head' && 'balle en tête'].filter(Boolean).join(' · '));
  } else toast('À terre', by?.name || '');
  if (run.on) run.on = false;
  if (arena.on) arena.lost++;
}
let hurtA = 0;
// un plomb dans la tête qui ne tue pas : la vue saute, la visée part de quelques degrés puis revient toute seule
const kno = { y: 0, p: 0, vy: 0, vp: 0 };
function headKnock(dir) {
  knock(pm, dir);
  const sd = Math.random() < 0.5 ? -1 : 1;
  kno.vp = 3.1;
  kno.vy = 1.7 * sd;
  camRollV += sd * 1.1;
  shake = Math.max(shake, 0.4);
  P.shakeT = 0.45;
  P.slowT = Math.max(P.slowT || 0, 0.35);
}
function headKnockTick(dt) {
  if (!kno.vy && !kno.vp && !kno.y && !kno.p) return;
  const y0 = kno.y,
    p0 = kno.p,
    n = Math.max(1, Math.ceil(dt * 240)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    kno.vy += (-256 * kno.y - 27 * kno.vy) * h;
    kno.vp += (-256 * kno.p - 27 * kno.vp) * h;
    kno.y += kno.vy * h;
    kno.p += kno.vp * h;
  }
  if (Math.abs(kno.y) + Math.abs(kno.p) + (Math.abs(kno.vy) + Math.abs(kno.vp)) / 16 < 2e-4) kno.y = kno.p = kno.vy = kno.vp = 0;
  yaw = wrap(yaw + kno.y - y0);
  pitch = cl(pitch + kno.p - p0, -1.25, 1.15);
}
function respawn() {
  if (visit) {
    visitSpot();
    P.hp = 100;
    return;
  }
  const z = zoneAt(P.p).id;
  Ph.unrag(pm);
  const at = z === 'arene' ? [0, 0, 16.2, Math.PI] : z === 'atelier' ? [32.4, 0, -18, -Math.PI / 2] : [0, 0, 8.6, 0];
  tp(at);
  P.hp = 100;
  P.inv = 1.5;
  P.adr = Math.max(P.adr, C.adrStart);
  P.ammo = WEAPONS.map((w) => w.mag);
  P.wait = [];
  P.chT = 0;
}
function tp([x, y, z, a]) {
  for (let i = shots.length - 1; i >= 0; i--) if (shots[i].from !== P) shots.splice(i, 1); // pas de balle perdue à l'arrivée
  Ph.unrag(pm);
  P.slowT = P.shakeT = 0;
  Object.assign(P.p, { x, y: y + 0.01, z });
  P.v = { x: 0, y: 0, z: 0 };
  P.h = 1.8;
  P.g = true;
  P.st = 'move';
  P.crouch = false;
  P.slideTo = null;
  P.over = P.skip = P.leapT = null;
  P.rel = 0;
  P.melT = 9;
  P.flow = P.heavy = P.tuck = P.lrT = 0;
  P.qs = 0;
  if (a != null) {
    yaw = a;
    pitch = -0.04;
  }
  pm.key = '';
  pm.off = {};
  pm.out = {};
  pm.qout = {};
  pm.qoff = {};
  pm.yaw = null;
  if (pm.cloth) pm.cloth.init = false;
  camP.set(x, y + 1.6, z);
}

// ---------- cibles ----------
const targets = [];
for (const z of [-10, -5, 0, 5, 10])
  for (const d of [10, 20, 35, 50])
    if (!(d === 20 && z === 5) && !(d === 35 && z === 0))
      targets.push(W.target(base, 18 + d, 0, z + { 10: -1.4, 20: 1.4, 35: -0.5, 50: 0.5 }[d], { zone: 'stand', d }));
for (const [x, z, a] of [
  [33, 0, 6.5],
  [46, 0, 8],
])
  targets.push(W.target(base, x, 0, z, { zone: 'stand', rail: a, d: x - 18 }));
for (const z of [-24.6, -22, -19.4]) targets.push(W.target(base, 29.3, 3, z, { zone: 'parcours', d: 8 }));
const stats = { shot: 0, hit: 0 },
  drill = { on: false, t: 0, pts: 0, shot0: 0, hits: 0, react: [], next: 0, best: store.get('stand', 0) };
function hitTarget(q, pts, e, s) {
  if (q.want === 0) return;
  q.swv += pts === 10 ? 9 : 6;
  q.flash = 0.12;
  stats.hit++;
  heard(e, () => S.steel());
  mark(pts === 10 ? 'head' : 'hit');
  Fx.burst(e, 8, '#ffd08a', 3, { nx: -1, s: 0.018 });
  P.adr = Math.min(100, P.adr + 2);
  num(e, pts === 10 ? '10' : '5', pts === 10 ? 'crit' : '');
  if (drill.on && q.zone === 'stand') {
    drill.pts += pts + Math.round(q.d / 10);
    drill.hits++;
    drill.react.push(q.t);
    q.want = 0;
  } else {
    q.hp = (q.hp ?? 60) - s.dmg * (pts === 10 ? 2 : 1);
    if (q.hp <= 0) {
      q.want = 0;
      q.back = 2;
      q.hp = 60;
      if (q.zone === 'parcours' && run.on) {
        run.bonus++;
        feed('Cible du parcours : −1 s', 'good');
        if (['dive', 'land', 'lroll'].includes(P.st)) feed('En plongeon', 'st');
      }
    }
  }
}
function updTargets(dt) {
  for (const q of targets) {
    q.t += dt;
    q.flash -= dt;
    q.up += (q.want - q.up) * (1 - Math.exp(-14 * dt));
    q.swv += (-q.sw * 190 - q.swv * 7) * dt;
    q.sw += q.swv * dt;
    q.g.rotation.x = -(1 - q.up) * 1.5 - q.sw * 0.12;
    if (q.rail) {
      q.z = q.z0 + Math.sin(now * 0.7 * (q.rail > 7 ? 0.8 : 1.2)) * q.rail;
      q.piv.position.z = q.z;
    }
    if (!drill.on || q.zone !== 'stand') {
      if (q.want === 0 && (q.back -= dt) <= 0 && !(q.zone === 'parcours' && run.on)) q.want = 1;
    }
    q.m.emissive.set(q.flash > 0 ? '#ff7a3c' : '#000');
  }
}
function startDrill() {
  drill.on = true;
  drill.t = 30;
  drill.pts = drill.hits = 0;
  drill.react = [];
  drill.next = 0;
  drill.shot0 = stats.shot;
  for (const q of targets) if (q.zone === 'stand') q.want = 0;
  P.ammo = WEAPONS.map((w) => w.mag);
  P.wait = [];
  P.chT = 0;
  toast('Série de 30 s', 'Les cibles se lèvent, plus loin rapporte plus');
  S.gate();
}
function updDrill(dt) {
  if (!drill.on) return;
  drill.t -= dt;
  const L = targets.filter((q) => q.zone === 'stand'),
    up = L.filter((q) => q.want);
  for (const q of up) if (q.t > 2.6) q.want = 0;
  drill.next -= dt;
  if (up.length < 2 && drill.next <= 0) {
    const o = L.filter((q) => !q.want && q.up < 0.1);
    if (o.length) {
      const q = o[(Math.random() * o.length) | 0];
      q.want = 1;
      q.t = 0;
      S.pop();
    }
    drill.next = 0.35;
  }
  if (drill.t <= 0) {
    drill.on = false;
    for (const q of L) {
      q.want = 1;
      q.hp = 60;
    }
    const n = stats.shot - drill.shot0,
      acc = n ? (drill.hits / n) * 100 : 0,
      re = drill.react.length ? drill.react.reduce((a, b) => a + b) / drill.react.length : 0,
      rec = drill.pts > drill.best;
    if (rec) store.set('stand', (drill.best = drill.pts));
    S.win();
    result(rec ? 'Nouveau record' : 'Série terminée', [
      [drill.pts, 'points'],
      [Math.round(acc) + ' %', 'précision'],
      [fr(re, 2) + ' s', 'par cible'],
      [drill.best, 'record'],
    ]);
  }
}

// ---------- parcours chronométré ----------
const run = { on: false, t: 0, i: 0, bonus: 0, best: store.get('course2', 0), rec: [], split: [] },
  gates = COURSE.map((c) => W.gate(base, c.g));
let ghost = null,
  gData = store.get('ghost2', null);
const inBox = (b, p = P.p) => p.x > b[0] - 0.3 && p.x < b[1] + 0.3 && p.z > b[2] && p.z < b[3] && p.y >= b[4] - 0.1 && p.y < b[5];
function resetRun() {
  run.on = false;
  run.i = 0;
  run.t = 0;
  run.bonus = 0;
  run.fall = 0;
  for (const q of targets)
    if (q.zone === 'parcours') {
      q.want = 1;
      q.hp = 20;
    }
  mkGlass();
}
function course(dt) {
  if (run.on) {
    run.t += dt;
    if ((run.rt = (run.rt || 0) - dt) <= 0) {
      run.rt = 0.07;
      const q = lastS;
      run.rec.push([
        +run.t.toFixed(2),
        +P.p.x.toFixed(2),
        +P.p.y.toFixed(2),
        +P.p.z.toFixed(2),
        +yaw.toFixed(2),
        q.mode,
        +P.v.x.toFixed(1),
        +P.v.y.toFixed(1),
        +P.v.z.toFixed(1),
        q.prog || 0,
        P.dd.x,
        P.dd.z,
        q.n ? [q.n.x, q.n.z, q.side] : 0,
      ]);
    }
  }
  const c = COURSE[run.i];
  if (c && inBox(c.box)) {
    if (run.i === 0) {
      resetRun();
      run.on = true;
      run.rec = [];
      run.split = [];
      S.gate();
      toast('C’est parti', say(COURSE[1].tip));
    } else if (run.on) {
      if (P.p.y < c.y - 0.9) {
        // tombé dans la rue : on continue, mais ça se paie
        run.bonus -= 3;
        run.fall++;
        S.fail();
        feed('Par la rue : +3 s', 'bad');
      } else S.gate();
      run.split.push(run.t);
    }
    run.i++;
    if (run.on && run.i < COURSE.length && run.i > 1) toast(c.n + ' · ' + fr(run.t, 2) + ' s', say(COURSE[run.i].tip));
    if (run.i === COURSE.length && run.on) {
      run.on = false;
      const T = Math.max(0, run.t - run.bonus),
        rec = !run.best || T < run.best;
      if (rec) {
        store.set('course2', (run.best = T));
        gData = run.rec;
        store.set('ghost2', gData);
      }
      S.win();
      result(rec ? 'Nouveau record' : 'Parcours terminé', [
        [fr(T, 2) + ' s', 'temps final'],
        [run.bonus + run.fall * 3, 'cibles, −1 s chacune'],
        [run.fall, 'passages par la rue, +3 s'],
        [medal(T), 'médaille'],
        [fr(run.best, 2) + ' s', 'record'],
      ]);
    }
  }
  gates.forEach((g, i) => {
    g.visible = i === run.i && (run.on || i === 0);
    g.userData.m.opacity = 0.13 + Math.sin(now * 4) * 0.05;
  });
  const gh = run.on && gData;
  if (gh) {
    if (!ghost) {
      ghost = makeMan(scene, { shell: '#58e0d0', sub: '#2aa89a', accent: '#b8fff6' });
      ghost.root.traverse((o) => {
        if (o.material) {
          o.material.transparent = true;
          o.material.opacity = 0.22;
          o.material.depthWrite = false;
          o.castShadow = false;
        }
      });
      setGun(ghost, WEAPONS[0]);
    }
    let k = 0;
    while (k < gData.length - 1 && gData[k + 1][0] < run.t) k++;
    const a = gData[k],
      b = gData[Math.min(k + 1, gData.length - 1)],
      u = cl((run.t - a[0]) / Math.max(0.01, b[0] - a[0]), 0, 1);
    ghost.root.visible = run.t < gData.at(-1)[0];
    if (ghost.root.visible)
      poseMan(
        ghost,
        {
          p: { x: mix(a[1], b[1], u), y: mix(a[2], b[2], u), z: mix(a[3], b[3], u) },
          v: { x: a[6], y: a[7], z: a[8] },
          aimYaw: a[4],
          pitch: 0,
          mode: a[5] === 'cover' ? 'ground' : a[5],
          prog: mix(a[9], Math.max(a[9], b[9]), u),
          dd: { x: a[10], z: a[11] },
          n: a[12] ? { x: a[12][0], z: a[12][1] } : { x: 1, z: 0 },
          side: a[12] ? a[12][2] : 1,
        },
        dt,
      );
  } else if (ghost) ghost.root.visible = false;
}
const medal = (t) => (t < 23 ? 'Or' : t < 30 ? 'Argent' : t < 42 ? 'Bronze' : 'À retenter');
const paneM = new THREE.MeshStandardMaterial({ color: '#c4f3ff', emissive: '#7fd8ff', emissiveIntensity: 0.12, transparent: true, opacity: 0.42, roughness: 0.04, metalness: 0.3, depthWrite: false }), // prettier-ignore
  paneG = new THREE.BoxGeometry(1, 1, 1),
  COURSE_GLASS = GLASS0;
function setPanes(L) {
  for (const q of panes) scene.remove(q.m);
  panes.length = 0;
  for (const b of L) {
    const ax = b.x2 - b.x1 < b.z2 - b.z1 ? 'x' : 'z',
      m = new THREE.Mesh(paneG, paneM);
    m.scale.set(b.x2 - b.x1, b.y2 - b.y1, b.z2 - b.z1);
    m.position.set((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, (b.z1 + b.z2) / 2);
    scene.add(m);
    panes.push({ ...b, ax, at: ax === 'x' ? m.position.x : m.position.z, on: true, m });
  }
}
// nouvelle manche, nouveau départ : toutes les vitres sont remises
function mkGlass() {
  for (const q of panes) q.on = q.m.visible = true;
  Fx.clearShards();
}
setPanes(COURSE_GLASS);
function breakGlass(q, way = 1, mine = false) {
  if (!q.on) return;
  q.on = q.m.visible = false;
  Fx.glass(q, Math.sign(way) || 1);
  const p = q.m.position,
    d = Math.hypot(p.x - P.p.x, p.z - P.p.z);
  if (mine) S.glass();
  else if (d < 45) heard(p, () => S.glass(d));
  if (d < 4) shake = Math.max(shake, 0.25);
}
// un corps qui traverse : le mien, ou celui d'un autre joueur
function crashGlass(o, h, mine) {
  for (const q of panes)
    if (
      q.on &&
      o.p.x + R * 0.8 > q.x1 &&
      o.p.x - R * 0.8 < q.x2 &&
      o.p.z + R * 0.8 > q.z1 &&
      o.p.z - R * 0.8 < q.z2 &&
      o.p.y + h > q.y1 &&
      o.p.y < q.y2
    )
      breakGlass(q, o.v[q.ax], mine);
}

// ---------- bots ----------
const bots = [],
  NAMES = ['Rouge', 'Violet', 'Bleu', 'Jaune', 'Vert'],
  BCOL = ['#ff4b2b', '#9a5cf0', '#ff7a1a', '#ffb01f', '#f0308a'],
  // bots : corps de couleur vive, haut crème, une tenue différente chacun
  botLook = (i, zone) => {
    const c = zone === 'couvert' ? '#ff8a1f' : BCOL[i];
    return { sub: c, shell: '#fff2d8', boot: '#fff2d8', accent: c, o: [3, 1, 2, 0, 3][i] ?? 3, g: [0, 2, 4, 3, 5][i] ?? 0 };
  };
function addBot(zone, i, at, fixed) {
  const b = {
    zone,
    i,
    name: zone === 'couvert' ? 'Sentinelle ' + (i + 1) : NAMES[i],
    p: { x: at[0], y: 0, z: at[1] },
    v: { x: 0, y: 0, z: 0 },
    h: 1.8,
    g: true,
    hp: 100,
    alive: true,
    ts: 1,
    bt: 0,
    caught: 0,
    st: 'move',
    t: 0,
    w: WEAPONS[1],
    yaw: at[2] ?? Math.PI,
    pitch: 0,
    ai: 'hide',
    aiT: 1 + Math.random(),
    path: [],
    burst: 0,
    cd: 0,
    see: 0,
    fixed,
    m: makeMan(scene, botLook(i, zone)),
    sph: [],
    dd: { x: 1, z: 0 },
    cyc: 0,
  };
  setKit(b.m, [0, 1, 2], 1);
  setGun(b.m, b.w);
  bots.push(b);
  return b;
}
function delBots(zone) {
  for (let i = bots.length - 1; i >= 0; i--)
    if (bots[i].zone === zone) {
      Ph.unrag(bots[i].m);
      if (bots[i].glint) scene.remove(bots[i].glint);
      bots[i].tr?.drop();
      trash(bots[i].m);
      bots.splice(i, 1);
    }
}
// grille de navigation et emplacements de couvert de l'arène
const NAV = [],
  NI = {},
  SPOTS = [],
  clear = (x, z, q) => {
    for (const b of B)
      if (b.t !== 'floor' && x - q < b.x2 && x + q > b.x1 && z - q < b.z2 && z + q > b.z1 && b.y1 < 1.8 && b.y2 > 0.05)
        return false;
    return true;
  };
for (let x = -Math.floor((ARENE.hx - 1) / 1.5) * 1.5; x <= ARENE.hx - 1; x += 1.5)
  for (let z = 16; z <= ARENE.z2 - 1; z += 1.5)
    if (clear(x, z, 0.5)) {
      NI[x + ',' + z] = NAV.length;
      NAV.push({ x, z, n: [] });
    }
for (const a of NAV)
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const k = NI[a.x + dx * 1.5 + ',' + (a.z + dz * 1.5)];
    if (k == null) continue;
    const b = NAV[k];
    if ([0.33, 0.66].every((t) => clear(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.45))) a.n.push(k);
  }
for (const b of B)
  if ((b.t === 'low' || b.t === 'high') && b.y1 < 0.1 && b.z1 > 15 && b.z2 < ARENE.z2)
    for (const [x, z, nx, nz] of [
      [b.x1 - R - 0.1, (b.z1 + b.z2) / 2, -1, 0],
      [b.x2 + R + 0.1, (b.z1 + b.z2) / 2, 1, 0],
      [(b.x1 + b.x2) / 2, b.z1 - R - 0.1, 0, -1],
      [(b.x1 + b.x2) / 2, b.z2 + R + 0.1, 0, 1],
    ])
      if (clear(x, z, R)) SPOTS.push({ x, z, nx, nz, low: b.t === 'low', b });
const near = (x, z) => {
  let i = 0,
    d = 1e9;
  NAV.forEach((n, k) => {
    const e = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (e < d) {
      d = e;
      i = k;
    }
  });
  return i;
};
function route(a, b) {
  const s = near(a.x, a.z),
    e = near(b.x, b.z),
    prev = new Int32Array(NAV.length).fill(-1),
    q = [s];
  prev[s] = s;
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === e) break;
    for (const n of NAV[c].n)
      if (prev[n] < 0) {
        prev[n] = c;
        q.push(n);
      }
  }
  if (prev[e] < 0) return [];
  const o = [];
  for (let c = e; c !== s; c = prev[c]) o.push(NAV[c]);
  return o.reverse().concat([{ x: b.x, z: b.z }]);
}
const pick = (b) => {
  let best = null,
    bs = 1e9;
  for (const s of SPOTS) {
    if (bots.some((o) => o !== b && o.alive && o.spot === s)) continue;
    const dx = P.p.x - s.x,
      dz = P.p.z - s.z,
      d = Math.hypot(dx, dz),
      side = (dx * s.nx + dz * s.nz) / (d || 1),
      v =
        Math.abs(d - 11) +
        Math.hypot(b.p.x - s.x, b.p.z - s.z) * 0.45 +
        (side > -0.25 ? 14 : 0) +
        Math.random() * 5 +
        (s === b.spot ? 9 : 0);
    if (v < bs) {
      bs = v;
      best = s;
    }
  }
  b.spot = best;
  b.path = best ? route(b.p, best) : [];
  b.ai = 'move';
  b.aiT = 6;
  b.cyc = 0;
};
const arena = { on: false, n: 0, k: 0, lost: 0 },
  gal = { on: false, t: 0, run: false, best: store.get('gal', 0) };
const SP = [
  [0, ARENE.z2 - 2],
  [5 - ARENE.hx, ARENE.z2 - 2],
  [ARENE.hx - 5, ARENE.z2 - 2],
  [5 - ARENE.hx, 17],
  [ARENE.hx - 5, 17],
];
function setArena(n) {
  delBots('arene');
  arena.n = n;
  arena.on = n > 0;
  arena.k = arena.lost = 0;
  for (let i = 0; i < n; i++) pick(addBot('arene', i, SP[i]));
  toast(n ? n + (n > 1 ? ' bots' : ' bot') : 'Arène vide', say('{KeyT} pour changer le nombre'));
  S.gate();
}
function setGal() {
  delBots('couvert');
  gal.run = false;
  gal.t = 0;
  [9, 16, 23].forEach((x, i) => {
    const b = addBot('couvert', i, [x, -43.0, Math.PI], true);
    b.spot = { x, z: -43.0, low: true, nx: 0, nz: -1 };
    b.aiT = 0.8 + i * 0.7;
  });
  gal.on = true;
}
const styleNow = () =>
  P.melT < 1
    ? P.kick
      ? 'coup de pied sauté'
      : 'coup de crosse'
    : ['dive', 'land', 'lroll'].includes(P.st)
      ? P.st === 'dive' && P.dd.x * -Math.sin(yaw) + P.dd.z * -Math.cos(yaw) < -0.5
        ? 'shootdodge retourné'
        : 'shootdodge'
      : P.st === 'slide'
        ? 'glissade'
        : P.st === 'wallrun'
          ? 'wallrun'
          : P.st === 'roll'
            ? 'roulade'
            : P.style > 0
              ? P.styleN
              : !P.g
                ? 'plein saut'
                : null;
function reward(name, head, st, net) {
  STASH.kill({ net, head, fig: !!st });
  P.hp = Math.min(100, P.hp + C.killHeal);
  if (C.btOn) P.adr = Math.min(100, P.adr + (st ? C.adrStyle : C.adrKill));
  HUD.style(name, { head, fig: st });
}
// Joueur distant : je décide de l'impact, il applique les dégâts
// une balle en tête suffit ; au pompe, il faut deux plombs du même tir : la tête se vise, elle ne se gagne pas à la loterie
function headTap(s, b) {
  if (!s.grp) return s.wid !== 'pompe';
  const n = (s.grp.get(b) || 0) + 1;
  s.grp.set(b, n);
  return n >= POMPE_HEAD;
}
function hitNet(b, s, part, e) {
  if (b.alive && b.prot && NET.fight()) {
    Fx.burst(e, 5, '#9fe8df', 2);
    return num(e, 'Protégé', 'limb');
  }
  if (!b.alive || !NET.fight() || b.away) return Fx.burst(e, 4, '#f0a070', 2);
  const z = ZONE[part],
    oneTap = s.melee || s.wp.one || (part === 'head' && headTap(s, b)),
    d = oneTap ? 200 : s.dmg * falloff(s.wp, s.gone) * z.k;
  if (part === 'head' && !oneTap) knock(b.m, s.d);
  else flinch(b.m, s.d, part === 'head' ? 1.3 : 0.8, part);
  b.flash = 0.07;
  b.hitD = s.d.clone();
  b.hitP = part;
  b.hitW = s.wid;
  b.style = styleNow();
  stats.hit++;
  if (NET.srv) {
    // le sang part tout de suite, mais c'est le serveur qui confirme la touche
    Fx.burst(e, 7, part === 'head' ? '#fff0c8' : '#f0a070', 2.2);
    (b.att ||= []).push({ e: e.clone(), melee: s.melee });
    if (b.att.length > 12) b.att.shift();
    if (s.melee) NET.crosse(b.id);
    NET.hit(b.id, d, part, WEAPONS.indexOf(s.wp), s.d); // sans effet en ligne avec serveur : compté dans les essais
    return;
  }
  P.adr = Math.min(100, P.adr + C.adrHit);
  num(
    e,
    s.melee
      ? 'Crosse'
      : oneTap
        ? part === 'head'
          ? 'Tête'
          : 'Mortel'
        : part === 'body'
          ? Math.round(d)
          : z.n + ' ' + Math.round(d),
    part === 'head' ? 'crit' : part === 'arm' || part === 'leg' ? 'limb' : '',
  );
  Fx.burst(e, 7, part === 'head' ? '#fff0c8' : '#f0a070', 2.2);
  mark(part === 'head' ? 'head' : 'hit');
  part === 'head' ? S.head() : S.hit();
  NET.hit(b.id, d, part, WEAPONS.indexOf(s.wp), s.d);
}
// force de l'impact qui emporte le corps à la mort, selon l'arme
const RAGK = { pistolet: 0.9, fusil: 1, pompe: 1.35, sniper: 1.6 };
// élimination : la vue se resserre d'un coup puis revient, avec un léger roulis ; la visée ne bouge pas
function feelKill(head) {
  punch = Math.max(punch, head ? 3.4 : 2.2);
  camRollV += (Math.random() < 0.5 ? -1 : 1) * (head ? 0.55 : 0.35);
}
function hitBot(b, s, part, e) {
  if (!b.alive) return;
  const z = ZONE[part],
    oneTap = s.melee || s.wp.one || (part === 'head' && headTap(s, b)),
    d = oneTap ? Math.max(100, b.hp) : s.dmg * falloff(s.wp, s.gone) * z.k;
  if (b.hp >= 100) {
    b.t0 = now;
    b.nh = 0;
  }
  b.nh = (b.nh || 0) + 1;
  b.hitT = 0;
  if (z.slow) b.slowT = z.slow;
  if (z.shake) {
    b.shakeT = z.shake;
    b.lock = 0; // toucher le bras casse la visée au laser
    b.expo = 0;
  }
  if (part === 'head' && !oneTap) {
    // sonné : il perd sa visée et met un temps à la reprendre
    b.shakeT = 0.6;
    b.slowT = 0.4;
    b.lock = b.expo = 0;
    b.cd = Math.max(b.cd || 0, 0.45);
  }
  b.hp -= d;
  if (part === 'head' && !oneTap) knock(b.m, s.d);
  else flinch(b.m, s.d, part === 'head' ? 1.3 : 0.8, part);
  b.flash = 0.07;
  stats.hit++;
  P.adr = Math.min(100, P.adr + C.adrHit);
  num(
    e,
    s.melee
      ? 'Crosse'
      : oneTap
        ? part === 'head'
          ? 'Tête'
          : 'Mortel'
        : part === 'body'
          ? Math.round(d)
          : z.n + ' ' + Math.round(d),
    part === 'head' ? 'crit' : part === 'arm' || part === 'leg' ? 'limb' : '',
  );
  Fx.burst(e, 7, part === 'head' ? '#fff0c8' : '#f0a070', 2.2);
  mark(part === 'head' ? 'head' : 'hit');
  part === 'head' ? S.head() : S.hit();
  if (b.hp > 0) {
    if (b.ai !== 'move' && b.hp < 60 && !b.dived && !b.fixed) {
      b.dived = true;
      const a = fwd(b.yaw),
        sd = Math.random() < 0.5 ? 1 : -1;
      b.dd = { x: -a.z * sd, z: a.x * sd };
      b.v = { x: b.dd.x * C.diveSpeed, y: C.diveUp, z: b.dd.z * C.diveSpeed };
      b.g = false;
      b.st = 'dive';
      b.h = 0.7;
      if (Math.random() < 0.6) b.bt = 2;
    } else if (b.ai === 'peek' && Math.random() < 0.5) {
      b.ai = 'hide';
      b.aiT = rnd(1.2, 0.5);
    }
    return;
  }
  b.alive = false;
  b.resp = 3.5;
  b.spot = null;
  mark('kill');
  S.kill();
  feelKill(part === 'head');
  Ph.ragdoll(b.m, { x: b.v.x * 0.6, y: 0, z: b.v.z * 0.6 }, s.d, part, RAGK[s.wid] ?? 1);
  if (b.dummy) {
    b.resp = 1.8;
    feed(b.name + ' · ' + (b.nh > 1 ? fr(now - b.t0, 2) + ' s, ' : '') + b.nh + (b.nh > 1 ? ' impacts' : ' impact'), 'good');
    return;
  }
  reward(b.name, part === 'head', styleNow());
  if (b.zone === 'arene') arena.k++;
  if (b.zone === 'couvert' && bots.every((o) => o.zone !== 'couvert' || !o.alive) && gal.run) {
    gal.run = false;
    const rec = !gal.best || gal.t < gal.best;
    if (rec) store.set('gal', (gal.best = gal.t));
    S.win();
    result(rec ? 'Nouveau record' : 'Couloir nettoyé', [
      [fr(gal.t, 2) + ' s', 'temps'],
      [Math.round(P.hp) + ' %', 'santé restante'],
      [fr(gal.best, 2) + ' s', 'record'],
    ]);
  }
}
function botCover(b, q) {
  if (!q.b)
    q.b = B.filter((o) => o.t !== 'floor' && o.y1 < 0.1).find(
      (o) =>
        q.x - q.nx * 0.6 > o.x1 - 0.1 &&
        q.x - q.nx * 0.6 < o.x2 + 0.1 &&
        q.z - q.nz * 0.6 > o.z1 - 0.1 &&
        q.z - q.nz * 0.6 < o.z2 + 0.1,
    );
  return coverInfo(b.p, { b: q.b, n: { x: q.nx, z: q.nz }, low: q.low });
}
// Ligne rouge : le bot ajuste ta tête. Se cacher ou bouger l'annule.
const lasers = new THREE.LineSegments(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(60), 3)),
  new THREE.LineBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.85, toneMapped: false }),
);
lasers.frustumCulled = false;
scene.add(lasers);
function drawLasers() {
  const L = bots.filter((b) => b.alive && b.lock > 0),
    a = lasers.geometry.attributes.position,
    h = pm.b.head.position;
  L.slice(0, 10).forEach((b, i) => {
    const m = b.m.muzzle[0];
    a.setXYZ(i * 2, m.x, m.y, m.z);
    a.setXYZ(i * 2 + 1, h.x, h.y + 0.1, h.z);
  });
  lasers.geometry.setDrawRange(0, Math.min(10, L.length) * 2);
  a.needsUpdate = true;
}
function setDummies(on) {
  delBots('stand');
  if (on)
    [
      [25, 0.7, 8],
      [37, -5.2, 20],
      [52, 5.4, 35],
    ].forEach(([x, z, d], i) => {
      const b = addBot('stand', i, [x, z, Math.PI / 2], true);
      b.dummy = true;
      b.name = 'Mannequin ' + d + ' m';
    });
}
function dummy(b, dt) {
  b.hitT = (b.hitT || 0) + dt;
  if (b.hitT > 2) b.hp = 100;
  if (!b.alive && (b.resp -= dt) <= 0) {
    Ph.unrag(b.m);
    b.alive = true;
    b.hp = 100;
    b.m.yaw = null;
    b.m.out = {};
    b.m.qout = {};
    b.m.off = {};
    b.m.qoff = {};
  }
  b.flash -= dt;
  b.pdt = dt * b.ts;
  b.s = { p: b.p, v: b.v, mode: 'ground', aimYaw: b.yaw, pitch: 0, combat: false, crouch: 0, dd: b.dd, prog: 0 };
}
function bot(b, rdt) {
  if (b.dummy) return dummy(b, rdt);
  if (!b.alive) {
    if (b.zone === 'arene' && (b.resp -= rdt) <= 0) {
      Ph.unrag(b.m);
      const s = SP.map((q) => [Math.hypot(q[0] - P.p.x, q[1] - P.p.z) + Math.random() * 6, q]).sort((x, y) => y[0] - x[0])[0][1];
      Object.assign(b, {
        alive: true,
        hp: 100,
        dived: false,
        lock: 0,
        see: 0,
        lk: null,
        expo: 0,
        bt: 0,
        st: 'move',
        h: 1.8,
        p: { x: s[0], y: 0, z: s[1] },
        v: { x: 0, y: 0, z: 0 },
      });
      b.m.yaw = null;
      b.m.out = {};
      b.m.qout = {};
      b.m.off = {};
      b.m.qoff = {};
      pick(b);
    }
    return;
  }
  const dt = rdt * b.ts;
  b.t += dt;
  b.flash -= rdt;
  const dx = P.p.x - b.p.x,
    dz = P.p.z - b.p.z,
    d = Math.hypot(dx, dz),
    act = P.st !== 'dead' && (b.zone === 'couvert' ? gal.run : zoneAt(P.p).id === 'arene'),
    vis = act && d < 45 && los(head(b), head(P));
  /* Il ne sait que ce qu'il a vu ou entendu : caché, on disparaît vraiment. Il garde en joue le dernier endroit connu,
     et il lui faut de nouveau un temps de réaction quand on ressort. */
  if (vis) b.see = Math.min(1, b.see + dt);
  else b.see = Math.max(0, b.see - dt * 1.3);
  if (vis || !b.lk || (act && P.fireT > 0 && d < 32)) b.lk = { x: P.p.x, y: P.p.y + P.h * 0.62, z: P.p.z };
  let cov = null,
    want = { x: 0, z: 0 },
    aim = false;
  if (b.st === 'dive') {
    b.v.y -= C.gravity * dt;
    move(b, dt);
    aim = true;
    if (b.g) {
      b.st = 'land';
      b.t = 0;
    }
  } else if (b.st === 'land') {
    const s = Math.hypot(b.v.x, b.v.z),
      n = Math.max(0, s - (C.slideFriction + s) * dt);
    if (s > 0) {
      b.v.x *= n / s;
      b.v.z *= n / s;
    }
    b.v.y -= C.gravity * dt;
    move(b, dt);
    aim = true;
    if (b.t > 0.9) {
      b.st = 'getup';
      b.t = 0;
    }
  } else if (b.st === 'getup') {
    b.v.x = b.v.z = 0;
    if (b.t > C.getup) {
      b.st = 'move';
      b.h = 1.8;
      pick(b);
    }
  } else {
    b.aiT -= dt;
    if (b.ai === 'move') {
      const w = b.path[0];
      if (!w) {
        b.ai = 'hide';
        b.aiT = rnd(1, 0.4);
      } else {
        const x = w.x - b.p.x,
          z = w.z - b.p.z,
          l = Math.hypot(x, z);
        if (l < 0.35) b.path.shift();
        else {
          const s = vis && d < 16 ? 3.4 : 5.4;
          want = { x: (x / l) * s, z: (z / l) * s };
        }
        aim = vis;
      }
      if (b.aiT <= 0) pick(b);
      b.h = 1.8;
    } else if (b.ai === 'hide') {
      cov = b.spot;
      b.h = cov?.low ? 1.02 : 1.8;
      if (b.aiT <= 0) {
        if (!act) b.aiT = 0.5;
        else if (!b.fixed && (b.cyc > 2 || (vis && b.see > 0.6))) pick(b);
        else {
          b.ai = 'peek';
          b.aiT = rnd(2.4, 1.5);
          b.cd = 0.55;
          b.cyc++;
        }
      }
    } else {
      aim = true;
      if (b.spot?.low) cov = b.spot;
      b.h = b.spot?.low ? 1.5 : 1.8;
      if (b.spot && !b.spot.low) {
        const s = Math.sign(dx * -b.spot.nz + dz * b.spot.nx) || 1;
        const tx = b.spot.x - b.spot.nz * s * 1.15,
          tz = b.spot.z + b.spot.nx * s * 1.15;
        const x = tx - b.p.x,
          z = tz - b.p.z,
          l = Math.hypot(x, z);
        if (l > 0.1) want = { x: (x / l) * 3, z: (z / l) * 3 };
      }
      if (b.aiT <= 0) {
        b.ai = vis || b.fixed ? 'hide' : 'x';
        b.aiT = rnd(1.6, 0.7);
        if (b.ai === 'x') pick(b);
      }
    }
    const a = 40 * dt;
    if (b.slowT > 0) {
      want.x *= 0.6;
      want.z *= 0.6;
    }
    let ex = want.x - b.v.x,
      ez = want.z - b.v.z;
    const l = Math.hypot(ex, ez);
    if (l > a) {
      ex *= a / l;
      ez *= a / l;
    }
    b.v.x += ex;
    b.v.z += ez;
    b.v.y -= C.gravity * dt;
    move(b, dt);
  }
  b.slowT = (b.slowT || 0) - dt;
  b.shakeT = (b.shakeT || 0) - dt;
  const kx = b.lk.x - b.p.x,
    kz = b.lk.z - b.p.z,
    ay = Math.atan2(-kx, -kz),
    ap = Math.atan2(b.lk.y - (b.p.y + b.h * 0.8), Math.max(0.5, Math.hypot(kx, kz)));
  if (aim && act) {
    b.yaw += wrap(ay - b.yaw) * (1 - Math.exp(-9 * dt));
    b.pitch += (ap - b.pitch) * (1 - Math.exp(-9 * dt));
  } else if (Math.hypot(b.v.x, b.v.z) > 0.5) {
    b.yaw += wrap(Math.atan2(-b.v.x, -b.v.z) - b.yaw) * (1 - Math.exp(-10 * dt));
    b.pitch *= 0.95;
  }
  b.cd -= dt;
  // reste exposé trop longtemps et il ajuste la tête : visée au laser, puis un seul tir précis
  const steady = aim && vis && !b.caught && b.st === 'move' && C.headKill;
  b.expo = steady ? (b.expo || 0) + dt : Math.max(0, (b.expo || 0) - dt * 2);
  if (b.lock > 0) {
    b.lock -= dt;
    b.aiT = Math.max(b.aiT, 0.2);
    if (!vis || !aim) b.lock = 0;
    else if (b.lock <= 0) botShot(b, d, true);
  } else if (b.expo > C.lockTime && b.cd <= 0) {
    b.lock = 0.6;
    b.expo = 0;
    S.lock();
  } else if (
    aim &&
    vis &&
    b.see > mix(0.5, 0.2, C.botSkill) &&
    b.cd <= 0 &&
    Math.abs(wrap(ay - b.yaw)) < 0.3 &&
    (!b.m.cv || b.m.cv.aw > 0.85)
  )
    botShot(b, d, false);
  b.s = {
    p: b.p,
    v: b.v,
    mode: b.st !== 'move' ? b.st : !b.g ? 'air' : cov ? 'cover' : 'ground',
    aimYaw: b.yaw,
    pitch: b.pitch,
    combat: aim,
    crouch: b.h < 1.3 ? 0.85 : b.h < 1.7 ? 0.3 : 0,
    cover: cov && botCover(b, cov),
    cs: (b.cs = b.cs || (b.i % 2 ? 1 : -1)),
    dd: b.dd,
    prog: b.st === 'getup' ? b.t / C.getup : 0,
  };
  b.pdt = dt;
}

const IDS = new Set(WEAPONS.map((w) => w.id));
function botShot(b, d, precise) {
  const ch = b.m.b.chest.position,
    mv = b.m.muzzle[0].clone().sub(ch),
    ml = mv.length();
  if (ray(ch, mv.normalize(), ml).t < ml - 0.02) {
    b.cd = 0.15; // canon dans un mur : pas de tir à travers
    return;
  }
  const mz = b.m.muzzle[0],
    t = precise
      ? pm.b.head.position.clone().add(V(0, 0.1, 0))
      : pm.b.chest.position.clone().add(V(0, P.cover?.low ? 0.12 : 0, 0)),
    /* Bouger protège, rester planté expose. Le bot anticipe bien un pas tranquille ; en sprint ou en pleine figure,
       il vise en retard et large : les balles passent tout près au lieu de toucher. */
    fig = ['dive', 'corner', 'barre', 'wallrun', 'wallclimb', 'vault', 'slide', 'roll', 'lroll', 'flip', 'wheel', 'mantle', 'over'].includes(P.st),
    ev = cl((hsp() - 4.2) / 3.4, 0, 1) * 0.7 + (fig ? 0.45 : P.g ? 0 : 0.2),
    s = precise
      ? mix(0.02, 0.002, C.botSkill) + hsp() * 0.0035
      : mix(0.07, 0.017, C.botSkill) * (hsp() < 1 && P.g && !fig ? 0.75 : 1) + Math.min(1, ev) * mix(0.075, 0.04, C.botSkill) + (b.shakeT > 0 ? 0.05 : 0),
    ld = precise ? 0 : (d / 72) * (P.bt > 0 ? C.slow : 1) * mix(0.55, 1, C.botSkill) * (1 - 0.75 * Math.min(1, ev)),
    q = t
      .add(V(P.v.x * ld, 0, P.v.z * ld))
      .sub(mz)
      .normalize()
      .add(V(rnd(s, -s), rnd(s, -s) * 0.4, rnd(s, -s)))
      .normalize();
  shots.push({
    p: mz.clone(),
    d: q,
    v: precise ? 92 : 72,
    life: 1.6,
    gone: 0,
    trail: precise ? 5 : 3,
    w: precise ? 0.045 : 0.034,
    hot: 1.25,
    c: precise ? '#ff1c0a' : '#ff5210',
    precise, // seul le tir annoncé au laser tue d'une balle en tête ; une balle perdue fait le double
    dmg: 10,
    from: b,
  });
  heard(b.p, () => S.enemy(d, WEAPONS[b.wi]?.id || (IDS.has(b.m.wid) ? b.m.wid : 'fusil')), 1.3); // les bots n'ont pas de numéro d'arme : celle qu'ils tiennent
  ejecte(b.m, 'fusil', b.v);
  b.m.rec = 1;
  Fx.muzzle(mz, q, b.m.wid || 'fusil', { at: b.m.muzzle[0] });
  Fx.star(mz, mz.distanceTo(cam.position), '#ffb060');
  b.burst++;
  b.cd = precise ? 1.1 : b.burst % 4 ? 0.13 : rnd(1.0, 0.55);
}

// ---------- résultats ----------
let resT = 0;
function result(t, rows) {
  $('#res b').textContent = t;
  const l = $('#res dl');
  l.textContent = '';
  for (const [v, k] of rows) {
    const d = document.createElement('div'),
      a = document.createElement('dd'),
      b = document.createElement('dt');
    a.textContent = v;
    b.textContent = k;
    d.append(a, b);
    l.append(d);
  }
  $('#res').classList.add('v');
  resT = 6;
}

// ---------- caméra ----------
let seen = null;
function camera(dt) {
  const F = watching() || P,
    st = F === P ? P.st : 'move',
    lowS = ['dive', 'land', 'lroll', 'roll', 'slide'].includes(st),
    aim = (M2 || (P.qc && P.qs > 0)) && P.st !== 'dead', // quick scope : tir déjà demandé, la lunette finit de s'ouvrir même si on relâche
    pRaw = F.p.y;
  if (F !== seen) {
    if (F !== P) yaw = F.yaw;
    if (seen !== P || F !== P) camP.y = pRaw;
    seen = F;
  }
  const was = scoped,
    fpW = fpv.cam,
    fp = (fpv.cam = fpv.on && F === P),
    hold = (!!wpn().scope || fp !== fpW) && F === P && playing && started ? aimPoint() : null; // point visé avant le changement de vue
  scoped = aim && F === P && !!wpn().scope && aimAmt > 0.7 && P.rel <= 0 && P.melT >= 1 && ['move', 'land', 'dive'].includes(st) && (st !== 'move' || !P.blind); // prettier-ignore
  if (aim && wpn().open) aimAmt = Math.min(1, aimAmt + (0.7 / wpn().open) * dt); // la lunette monte à vitesse fixe
  else aimAmt += ((aim ? 1 : 0) - aimAmt) * (1 - Math.exp(-(wpn().scope ? 30 : aim ? 28 : 16) * dt));
  const I = F === P && st === 'move' ? P.cover : null,
    ry = rgt(yaw);
  // Épaule. En couvert la caméra glisse vers le côté où l'on regarde et s'ouvre au bord, pour voir au-delà de l'angle ;
  // en sortie elle passe du côté découvert, jamais derrière la paroi.
  let sd = P.sh * mix(0.62, 0.5, aimAmt),
    sk = 10;
  if (I) {
    const a = I.tx * ry.x + I.tz * ry.z;
    if (aim && P.lean) sd = P.lean + Math.sign(P.lean) * 0.4;
    else if (!aim && Math.abs(a) > 0.35) {
      const open = 1 - cl(((P.cs > 0 ? I.hi : I.lo) - 0.35) / 1.5, 0, 1);
      sd = P.cs * Math.sign(a) * (I.low ? 0.45 + 0.35 * open : 0.5 + 0.55 * open);
      sk = 5;
    }
  }
  if (!I && F === P && aim && P.leanT) sd = P.leanT + Math.sign(P.leanT) * 0.36; // penché : la vue passe l'angle avec lui
  if (F === P && P.blind && P.bo) sd = P.bo + Math.sign(P.bo) * 0.42; // à l'aveuglette, la caméra voit l'angle à sa place
  if (scoped) {
    sd = P.lean || P.sh * 0.14; // l'œil derrière la lunette
    sk = 16;
  }
  /* Ouverture et fermeture sont des coupes franches. À la fermeture, la caméra reculait depuis l'œil avec le zoom encore serré :
     la tête du personnage remplissait l'écran, toute déformée. */
  const open = scoped !== was || fp !== fpW;
  if (open) camSh = sd;
  camSh += (sd - camSh) * (1 - Math.exp(-sk * dt));
  // au relevé, la caméra se rapproche en même temps que le corps remonte
  const upK = st === 'getup' && F === P ? sm(cl(P.t / C.getup, 0, 1)) : 1;
  let dk = scoped
    ? 0.12
    : mix(lowS ? 3.9 : I ? (I.low ? 3.2 : 3.2) : 3.1, ['dive', 'land', 'lroll'].includes(st) ? 3.15 : lowS ? 2.5 : mix(3.15, 1.45, upK), aimAmt) +
      (F === P && K.ShiftLeft && hsp() > 7 ? 0.45 : 0);
  if (st === 'hang') {
    // dos au mur : la caméra se rapproche, pour ne pas voir la rue à travers le toit
    const o = cl(-Math.sin(yaw) * P.wn.x - Math.cos(yaw) * P.wn.z, 0, 1);
    dk = mix(dk, 0.9, o);
  }
  if (open) camD = dk;
  camD += (dk - camD) * (1 - Math.exp(-(aim ? 28 : 6) * dt));
  /* Au bord d'un toit la caméra monte un peu : on voit où l'on va tomber avant de sauter. */
  let lift = 0;
  if (F === P && !aim && started && ['move', 'wallrun', 'vault', 'flip', 'wheel'].includes(st) && hsp() > 2) {
    const h = hsp(),
      ax = F.p.x + (P.v.x / h) * (0.9 + h * 0.2),
      az = F.p.z + (P.v.z / h) * (0.9 + h * 0.2),
      drop = F.p.y - groundAt(ax, az, F.p.y + 0.4);
    lift = cl((drop - 1.6) / 2.4, 0, 1) * 0.5;
  }
  camLift += (lift - camLift) * (1 - Math.exp(-(lift > camLift ? 5 : 2.6) * dt));
  const eye =
    st === 'dead'
      ? 0.9
      : lowS
        ? st === 'dive'
          ? 0.84
          : st === 'land' || st === 'lroll'
            ? 0.64 // couché : l'œil descend avec lui, le personnage reste bien visible
            : 0.85
        : I?.low
          ? P.lean
            ? 1.2
            : aim
              ? 1.44
              : 1.52
          : st === 'hang'
            ? HANG + 0.4 - PEEK * P.hg.r * 0.8 // au-dessus de l'arête : on voit le toit avant de se montrer
            : upK < 1
              ? mix(0.66, 1.64, upK)
              : F === P && P.crouch && P.near?.low && !P.leanT
                ? Math.max(1.12, F.h - 0.16, Math.min(1.6, P.near.top + 0.34)) // derrière un muret : l'œil reste au-dessus de l'arête
                : Math.max(1.12, F.h - 0.16);
  /* Passage de vitre : le corps monte sur l'allège, mais l'œil reste à la hauteur de l'ouverture. La caméra traverse derrière lui
     au lieu de buter sur le linteau et de se coller à sa nuque : on voit le coup de pied. */
  if (F === P && st === 'vault' && P.lift.win) P.winY = { y: P.lift.y0 + 1.66, t: 0.32 };
  else if (P.winY && (P.winY.t -= dt) <= 0) P.winY = null;
  if (open) camH = eye;
  camH += (eye - camH) * (1 - Math.exp(-9 * dt));
  camP.x = F.p.x;
  camP.z = F.p.z;
  camP.y += (pRaw - camP.y) * (1 - Math.exp(-(Math.abs(pRaw - camP.y) > 1 ? 24 : 15) * dt));
  if (F === P && P.winY) camH += (P.winY.y - camP.y - camH) * (1 - Math.exp(-40 * dt));
  const top = started && !showMe ? 0 : 1;
  const d = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    r = rgt(yaw),
    dist = camD,
    side = camSh,
    piv = V(F.p.x, camP.y + camH + camLift, F.p.z),
    off = r.clone().multiplyScalar(side);
  let t = ray(piv, off.clone().normalize(), Math.abs(side) + 0.25).t - 0.22;
  if (t < Math.abs(side)) off.setLength(Math.max(0.02, t));
  piv.add(off).y += 0.1;
  // plafond bas (poutre) : la caméra reste dessous
  const low = F.p.y + 0.35,
    roof = ray({ x: F.p.x, y: low, z: F.p.z }, { x: 0, y: 1, z: 0 }, piv.y - low + 0.2).t;
  piv.y = Math.min(piv.y, low + Math.max(0.1, roof - 0.18));
  let k = 1;
  const back = d.clone().negate();
  for (const [a, b] of [
    [0, 0],
    [0.17, 0],
    [-0.17, 0],
    [0, 0.17],
    [0, -0.17],
  ]) {
    const o = piv.clone().addScaledVector(r, a);
    o.y += b;
    k = Math.min(k, Math.max(0.02, ray(o, back, dist + 0.2).t - 0.2) / dist);
  }
  /* La caméra anticipe : on regarde où elle sera dans un tiers de seconde et, si un mur arrive, elle se rapproche déjà,
     en douceur, au lieu de sauter au contact. Deux moustaches de chaque côté la décalent avant que l'angle ne la touche. */
  let kA = k,
    push = 0;
  camW += (cl(wrap(yaw - camYaw) / Math.max(dt, 0.004), -5, 5) - camW) * (1 - Math.exp(-14 * dt));
  camYaw = yaw;
  if (F === P && !aim && !scoped && !top && st !== 'dead') {
    const a = V(P.v.x * 0.32, 0, P.v.z * 0.32),
      al = a.length();
    if (al > 0.3) {
      const free_ = ray(piv, a.clone().divideScalar(al), al + 0.3).t - 0.3,
        o = piv.clone().addScaledVector(a, Math.max(0, Math.min(1, free_ / al)));
      // trois instants à venir, avec la rotation en cours de la vue
      for (const f of [0.35, 0.7, 1]) {
        const q = piv.clone().lerp(o, f),
          b = back.clone().applyAxisAngle(UP, camW * 0.32 * f);
        kA = Math.min(kA, Math.max(0.35, ray(q, b, dist + 0.2).t - 0.2) / dist + (f - 0.35) * 0.25);
      }
    }
    for (const [w, m] of [
      [0.32, 1],
      [0.62, 0.5],
    ])
      for (const s of [1, -1]) {
        const o = back.clone().multiplyScalar(Math.cos(w)).addScaledVector(r, s * Math.sin(w)),
          L = dist * 0.95,
          h = ray(piv, o, L).t;
        if (h < L) push -= s * m * (1 - h / L);
      }
    push = cl(push, -1, 1) * 0.34 * (k > 0.55 ? 1 : 0);
  }
  camSide += (push - camSide) * (1 - Math.exp(-4 * dt));
  camAhead += (kA - camAhead) * (1 - Math.exp(-(kA < camAhead ? 9 : 3) * dt));
  cam.userData.k = Math.min(k, mix(cam.userData.k ?? 1, Math.min(k, camAhead), 1 - Math.exp(-(k < (cam.userData.k ?? 1) ? 30 : 7) * dt)));
  cam.position.copy(piv).addScaledVector(back, dist * cam.userData.k);
  if (Math.abs(camSide) > 0.002) {
    // décalage au fond du bras seulement, et jamais dans un mur
    const g_ = Math.sign(camSide),
      l = Math.abs(camSide) * cam.userData.k,
      m = Math.min(l, Math.max(0, ray(cam.position, r.clone().multiplyScalar(g_), l + 0.25).t - 0.25));
    cam.position.addScaledVector(r, g_ * m);
  }
  if (fp) cam.position.copy(fpv.e);
  cam.position.y += dipY;
  // La vue passe de l'épaule à l'œil : on garde exactement le même point au centre, à l'ouverture comme à la fermeture
  if (hold && open && st !== 'dead') {
    const q = hold.pt.clone().sub(cam.position);
    if (q.length() >= 4) {
      const c = scoped && P.qs > 0 ? P.qp : null; // tir déjà demandé : le pas fait pendant l'ouverture ne décale pas la balle, un geste de souris si
      if (c) q.copy(c.pt).sub(cam.position);
      yaw = Math.atan2(-q.x, -q.z) + (c ? wrap(yaw - c.yaw) : 0);
      pitch = cl(Math.atan2(q.y, Math.hypot(q.x, q.z)) + (c ? pitch - c.pitch : 0), -1.25, 1.15);
      d.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    }
  }
  shake = Math.max(0, shake - dt * 1.4);
  kick *= Math.exp(-11 * dt);
  // caméra qui accompagne : penche dans le sens du pas chassé et du plongeon, s'enfonce à la réception
  const cine = X.cine ?? 1,
    lat = P.v.x * r.x + P.v.z * r.z;
  let rt = -cl(lat / 7, -1, 1) * 0.02;
  /* Plongeon : la tête part avec le corps. En visant, l'horizon penche franchement du côté où l'on tombe ; vers l'avant
     ou l'arrière, un peu, du côté de l'épaule. La balle va toujours au centre de l'écran. */
  let inc = 0;
  if (st === 'dive' && P.dd && F === P) {
    const s = cl((P.dd.x * r.x + P.dd.z * r.z) * 1.5, -1, 1);
    inc = Math.abs(s) > 0.35 ? s : 0.45 * (P.sh || 1);
    rt -= mix(s * 0.06, inc * 0.17, aimAmt);
  }
  fpv.inc = (fpv.inc || 0) + (inc * aimAmt * cine - (fpv.inc || 0)) * (1 - Math.exp(-10 * dt)); // et l'arme avec
  if (st === 'slide') rt -= cl(lat / 6, -1, 1) * 0.03;
  rt *= cine;
  if (!top && !scoped) {
    if (!P.g) airVy = P.v.y;
    if (P.g && !wasG && airVy < -4) dipV -= Math.min(1, (-airVy - 4) / 10) * 1.6 * cine;
  }
  wasG = !!P.g;
  const sdt = Math.min(dt, 0.05);
  camRollV += ((rt - camRoll) * 121 - camRollV * 15) * sdt;
  camRoll = cl(camRoll + camRollV * sdt, -0.21, 0.21);
  dipV += (-110 * dipY - 14 * dipV) * sdt;
  dipY = cl(dipY + dipV * sdt, -0.14, 0.05);
  punch *= Math.exp(-8 * dt);
  const q = shake * shake * X.shake;
  if (top) {
    const a = showMe ? performance.now() * 0.0005 : now * 0.12 + 2.4;
    cam.position.set(F.p.x + Math.sin(a) * 3.2, F.p.y + 1.35, F.p.z + Math.cos(a) * 3.2);
    const free = (Math.min(showMe ? 684 : 584, innerWidth) + innerWidth) / 2 / innerWidth, // milieu de la place laissée par le menu
      c = innerWidth > 820 ? (2 * free - 1) * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 3.2 : 0;
    cam.lookAt(F.p.x + Math.cos(a) * -c, F.p.y + 1.1, F.p.z + Math.sin(a) * c);
  } else {
    cam.rotation.set(
      pitch + kick + Math.sin(now * 71) * q * 0.06,
      yaw + Math.sin(now * 57) * q * 0.06,
      Math.sin(now * 43) * q * 0.05 +
        camRoll +
        (st === 'wallrun' ? -0.07 * wsg() : st === 'wheel' ? 0.11 * wsg() * Math.sin(Math.PI * cl(P.t / P.lift.T, 0, 1)) : 0),
      'YXZ',
    );
  }
  if (TEST && window.__CAM) {
    // bancs d'essai : caméra posée à côté du personnage pour juger une pose
    const c = window.__CAM,
      // c[4] : décalage exprimé dans le repère du regard (x à droite, z vers l'arrière)
      sy = c[4] ? Math.sin(yaw) : 0,
      cy = c[4] ? Math.cos(yaw) : 1,
      ox = c[0] * cy + c[2] * sy,
      oz = -c[0] * sy + c[2] * cy;
    cam.position.set(F.p.x + ox, F.p.y + c[1], F.p.z + oz);
    cam.lookAt(F.p.x, F.p.y + c[3], F.p.z);
  }
  const fov = scoped ? wpn().scope : mix(X.fov + (fp ? 6 : 0) + (hsp() > 7.5 ? 5 : 0), (viseFov(wpn().id, fp) * X.fov) / 70, aimAmt) - slowAmt * 4;
  const fu = cam.userData;
  if (open || fu.fov == null) fu.fov = fov;
  fu.fov += (fov - fu.fov) * (1 - Math.exp(-(scoped ? 45 : aim ? 30 : 10) * dt)); // en visant, le zoom suit la main sans traîner
  cam.fov = fu.fov - (scoped ? 0 : punch * (X.cine ?? 1));
  cam.updateProjectionMatrix();
  pm.root.visible = !P.out && !scoped && (fp || F !== P || cam.userData.k * dist > (pm.root.visible ? 0.5 : 0.62) || !!top);
  cam.updateMatrixWorld();
  // le cadre des ombres avance par pas fixes : leurs bords ne fourmillent pas quand la caméra tourne
  sun.target.position.set(Math.round((F.p.x + d.x * 8) / 4) * 4, 0, Math.round((F.p.z + d.z * 8) / 4) * 4);
  sun.position.copy(sun.target.position).addScaledVector(SUN, 60);
}
const wsg = () => (P.wn ? Math.sign(P.wn.x * Math.cos(yaw) - P.wn.z * Math.sin(yaw)) : 0);

// ---------- boucle ----------
let lastS = { mode: 'ground' },
  zone = null,
  lastBt = false;
const SWIFT = new Set(['dive', 'corner', 'barre', 'wallrun', 'vault', 'slide', 'wheel', 'flip']);
// vault 360 : le tour se fait une fois la main posée, l'arme ne tire qu'à la sortie
const spinning = () => !!P.lift?.spin && (P.st === 'vault' || P.leapT != null) && leapU(P.leapT ?? P.t) < 0.85;
let myTrail = null;
const UP = new THREE.Vector3(0, 1, 0);
const BOLT = 0.8; // durée du geste de verrou
// main qui tient l'arête : à gauche du corps, vu de dos
const hold = (H) => ({ x: H.x - H.n.x * (R + 0.09) - H.n.z * 0.17, y: H.y, z: H.z - H.n.z * (R + 0.09) + H.n.x * 0.17 });
// Regard vivant : hors visée, la tête va chercher l'adversaire le plus proche qu'il voit devant lui
let gazeT = 0,
  gazeP = null;
function gazeAt(dt) {
  if ((gazeT -= dt) > 0) return gazeP;
  gazeT = 0.25;
  gazeP = null;
  let best = 28;
  const fx = -Math.sin(yaw),
    fz = -Math.cos(yaw),
    e = { x: P.p.x, y: P.p.y + 1.6, z: P.p.z };
  for (const b of bots) {
    if (!b.alive || pal(b)) continue;
    const dx = b.p.x - e.x,
      dz = b.p.z - e.z,
      d = Math.hypot(dx, dz);
    if (d > best || d < 1.2 || (dx * fx + dz * fz) / d < -0.25) continue;
    const dy = b.p.y + 1.5 - e.y,
      L = Math.hypot(dx, dy, dz);
    if (ray(e, { x: dx / L, y: dy / L, z: dz / L }, L).t < L - 0.6) continue;
    best = d;
    gazeP = { x: b.p.x, y: b.p.y + 1.5, z: b.p.z };
  }
  return gazeP;
}
/* Première personne. L'œil est calculé ici, avant la pose, pour que l'arme et la caméra bougent exactement ensemble.
   « ads » : seulement en visant ; « fps » : tout le temps. La lunette du sniper garde sa propre vue. */
const FPV = {
    // droite, haut, devant : à la hanche, puis dans le viseur
    pistolet: { hip: [0.125, -0.14, 0.41], ads: [0, -0.0806, 0.36] },
    fusil: { hip: [0.105, -0.175, 0.29], ads: [0, -0.1205, 0.1] }, // l'œil tout près : la fenêtre du viseur est grande
    pompe: { hip: [0.105, -0.155, 0.28], ads: [0, -0.1047, 0.22] },
    sniper: { hip: [0.115, -0.175, 0.29], ads: [0.05, -0.13, 0.25] },
  },
  viseFov = (id, fp) => (fp && FPV[id].fov) || 48,
  FPOFF = new Set(['roll', 'lroll', 'mantle', 'over', 'wheel', 'flip', 'wallclimb']);
let vueM = null; // vue imposée par le match en ligne, sinon celle des options
const fpv = { on: false, hit: 0, rz: { x: 0, v: 0 }, rp: { x: 0, v: 0 }, ro: { x: 0, v: 0 }, e: V(), h: 1.64, k: 0, run: 0, sx: 0, sy: 0, py: 0, pp: 0, s: null };
/* Viseur du fusil : dit au rendu où se trouve sa fenêtre devant l'œil (voir OPT dans guns.js). optM : joueur du film
   dont on emprunte les yeux. */
let optM = null;
const _op = V(),
  _oq = V();
function optique(film) {
  const m = film ? optM?.m : fpv.cam && !scoped ? pm : null,
    a = film ? optM?.eyes || 0 : aimAmt;
  OPT.c.value.w = OPT.a.value = 0;
  if (!m || m.wid !== 'fusil' || !m.gun) return;
  const g = m.gun[0];
  g.updateWorldMatrix(true, false);
  cam.updateMatrixWorld();
  _op.set(0, OEIL.y, OEIL.z).applyMatrix4(g.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
  OPT.a.value = sm((a - 0.7) / 0.25);
  _oq.set(1, 0, 0).transformDirection(g.matrixWorld).transformDirection(cam.matrixWorldInverse);
  OPT.r.value.set(_oq.x, _oq.y).normalize();
  if (a > 0.4 && _op.z < -0.02) OPT.c.value.set(_op.x, _op.y, _op.z, OEIL.w);
}
function eyeFP(dt) {
  const f = fpv,
    st = P.st,
    was = f.on;
  f.on =
    started && playing && !showMe && st !== 'dead' && !scoped && !watching() && ((vueM || X.view) === 'fps' || ((vueM || X.view) === 'ads' && M2 && aimAmt > 0.3 && !wpn().scope && !FPOFF.has(st)));
  if (!f.on) return (f.s = null);
  const low = ['dive', 'land', 'lroll', 'roll', 'slide'].includes(st),
    want = low ? (st === 'dive' ? 0.84 : st === 'land' || st === 'lroll' ? 0.5 : 0.8) : st === 'hang' ? HANG - 0.14 : Math.max(0.9, P.h - 0.15),
    fw = fwd(yaw),
    r = rgt(yaw),
    lean = P.lean || (P.blind && P.bo ? P.bo : 0);
  f.h = was ? f.h + (want - f.h) * (1 - Math.exp(-12 * dt)) : want;
  f.y = was && Math.abs(P.p.y - f.y) < 1.2 ? f.y + (P.p.y - f.y) * (1 - Math.exp(-26 * dt)) : P.p.y;
  f.ln = was ? (f.ln || 0) + (lean - (f.ln || 0)) * (1 - Math.exp(-14 * dt)) : lean;
  const o = { x: P.p.x, y: f.y + f.h, z: P.p.z };
  let sx = f.ln;
  if (Math.abs(sx) > 0.02) sx = Math.sign(sx) * Math.max(0, Math.min(Math.abs(sx), ray(o, r.clone().multiplyScalar(Math.sign(sx)), Math.abs(sx) + 0.2).t - 0.15));
  // corps allongé : l'œil suit la vraie tête, qui file devant les pieds ; un mur l'arrête
  const hb = pm.b.head.position,
    lie = ['dive', 'land', 'slide'].includes(st),
    kx = 1 - Math.exp(-16 * dt);
  f.ox = (f.ox || 0) + ((lie ? hb.x - P.p.x : 0) - (f.ox || 0)) * (was ? kx : 1);
  f.oz = (f.oz || 0) + ((lie ? hb.z - P.p.z : 0) - (f.oz || 0)) * (was ? kx : 1);
  const L_ = Math.hypot(f.ox, f.oz);
  if (L_ > 0.02) {
    const t = Math.max(0, Math.min(L_, ray(o, { x: f.ox / L_, y: 0, z: f.oz / L_ }, L_ + 0.25).t - 0.18));
    o.x += (f.ox / L_) * t;
    o.z += (f.oz / L_) * t;
  }
  const av = 0.07 + 0.13 * Math.max(0, -Math.sin(pitch)) + (lie ? 0.08 : 0); // en regardant ses pieds, l'œil passe devant le buste
  f.e.set(o.x + fw.x * av + r.x * sx, o.y, o.z + fw.z * av + r.z * sx);
  // dernière vérification : du centre du corps à l'œil, rien ne doit s'interposer
  const c0 = { x: P.p.x, y: o.y, z: P.p.z },
    ex = f.e.x - c0.x,
    ez = f.e.z - c0.z,
    el = Math.hypot(ex, ez);
  if (el > 0.02) {
    const t = Math.max(0, Math.min(el, ray(c0, { x: ex / el, y: 0, z: ez / el }, el + 0.25).t - 0.14)) / el;
    f.e.x = c0.x + ex * t;
    f.e.z = c0.z + ez * t;
  }
  const roof = ray(o, { x: 0, y: 1, z: 0 }, 0.4).t;
  if (roof < 0.2) f.e.y -= 0.2 - roof;
  /* ----- arme et bras. Chaque geste reprend celui du personnage vu de dos : même pas de course, mêmes temps de recharge
     et de coup de crosse, même côté pour sortir l'arme. Tout est donné dans le repère de l'œil : x à droite, y en haut, z devant. */
  const w = wpn(),
    K_ = FPV[w.id],
    hs = hsp(),
    a = sm(aimAmt),
    lib = P.combat <= 0 && P.rel <= 0 && !(P.melT < 1) && !M2,
    ez_ = (k, on, v) => (f[k] = (f[k] || 0) + ((on ? 1 : 0) - (f[k] || 0)) * (1 - Math.exp(-v * dt))),
    run = sm(ez_('run', lib && !pm.sw && ((P.g && st === 'move' && hs > 6.5) || (f.run > 0.5 && !P.g && st === 'move' && P.v.y > -5 && hs > 6)), lib ? 10 : 24)),
    wr = ez_('wr', st === 'wallrun' && !M2, 10),
    sl = ez_('sl', st === 'slide' && !M2, 12),
    ph = pm.ph * 2 * Math.PI,
    R_ = Math.cos(ph - 0.35) * cl(hs / 7, 0, 1), // 1 : main droite devant
    hop = Math.sin(ph * 2 - 0.9) * cl(hs / 7, 0, 1),
    amp = (P.g ? cl(hs / 6, 0, 1) : 0.15) * mix(1, 0.1, a) * (1 - run),
    dy = wrap(yaw - f.py),
    dp = pitch - f.pp;
  f.py = yaw;
  f.pp = pitch;
  f.t = (f.t || 0) + dt;
  f.sx += (cl(dy * 0.5, -0.05, 0.05) - f.sx) * (1 - Math.exp(-10 * dt));
  f.sy += (cl(dp * 0.4, -0.04, 0.04) - f.sy) * (1 - Math.exp(-10 * dt));
  f.vy = (f.vy || 0) + (cl(P.g ? 0 : -P.v.y * 0.006, -0.035, 0.05) - (f.vy || 0)) * (1 - Math.exp(-9 * dt));
  // recul : trois ressorts (en arrière, vers le haut, en torsion), lancés par chaque tir
  if (f.hit) {
    const q = { pistolet: [1.5, 3.3, 1.2], fusil: [1.15, 0.95, 0.7], pompe: [3.1, 4.2, 1.8], sniper: [3.4, 4.4, 1.6] }[w.id];
    f.rz.v += q[0];
    f.rp.v += q[1] * mix(1, 0.14, a);
    f.ro.v += q[2] * (Math.random() < 0.5 ? -1 : 1) * mix(1, 0.3, a);
    f.hit = 0;
  }
  for (const [q, k_, z_] of [[f.rz, 26, 0.62], [f.rp, 21, 0.55], [f.ro, 24, 0.5]]) { // prettier-ignore
    const n = Math.max(1, Math.ceil(dt * 240));
    for (let i = 0; i < n; i++) {
      q.v += (-k_ * k_ * q.x - 2 * z_ * k_ * q.v) * (dt / n);
      q.x += q.v * (dt / n);
    }
  }
  const p2 = pitch + kick,
    d = V(-Math.sin(yaw) * Math.cos(p2), Math.sin(p2), -Math.cos(yaw) * Math.cos(p2)),
    up = V().crossVectors(r, d).normalize(),
    long = !w.short,
    wall = wr > 0.02 && P.wn ? (P.wn.x * r.x + P.wn.z * r.z > 0 ? -1 : 1) : 1; // mur à gauche : -1
  f.wl = st === 'wallrun' ? wall : f.wl || 1;
  // pose courante : place o, direction g, dessus u, main libre l
  const o_ = V(
      mix(K_.hip[0], K_.ads[0], a) + Math.sin(ph) * 0.007 * amp + f.sx * mix(1, 0.12, a),
      mix(K_.hip[1], K_.ads[1], a) - Math.abs(Math.sin(ph)) * 0.011 * amp + f.sy * mix(1, 0.12, a) + f.vy * mix(1, 0.03, a) + Math.sin(f.t * 1.7) * 0.0022 * (1 - a) - (pm.land || 0) * 0.05 * mix(1, 0.05, a), // prettier-ignore
      mix(K_.hip[2], K_.ads[2], a),
    ),
    g = V(-0.02 * (1 - a) + f.sx * 0.8 * (1 - a), 0.012 * (1 - a) + f.sy * 0.6 * (1 - a) - f.vy * 0.9 * (1 - a), 1),
    u = V(0.05 * (1 - a) + f.sx * 1.2 * (1 - a), 1, 0),
    l = V(-0.26, -0.33, 0.3),
    L3 = (q, x, y, z, k) => q.lerp(V(x, y, z), k);
  let two = 1;
  if (run > 0.003) {
    if (long) {
      // sprint tactique : l'arme dressée d'une seule main, comme vu de dos
      L3(o_, 0.235 - R_ * 0.018, -0.2 + R_ * 0.022 + hop * 0.012, 0.36 + R_ * 0.022, run);
      L3(g, -0.2 + R_ * 0.05, 1, 0.3 - R_ * 0.08 + hop * 0.03, run);
      L3(u, -0.5 + R_ * 0.05, 0.2, -1, run);
    } else {
      // au pistolet, les bras pompent : canon levé devant, baissé derrière
      L3(o_, 0.17 - R_ * 0.035, -0.19 + R_ * 0.05, 0.33 + R_ * 0.075, run);
      L3(g, -0.2 - R_ * 0.05, 0.2 + 0.34 * R_, 1, run);
      L3(u, -0.12, 1, -0.2, run);
    }
    l.set(-0.2 - R_ * 0.035 - (long ? 0 : 0.05), -0.27 - R_ * 0.075 + hop * 0.01 - (long ? 0 : 0.075), (long ? 0.31 : 0.36) - R_ * (long ? 0.1 : 0.06)); // l'arme longue portée à gauche reste au bord de l'image
    if (run > 0.35) two = 0;
  }
  /* Au pistolet : toujours une seule main, l'arme longue dans la gauche, comme vu de dos. La main gauche ne se libère que
     pour recharger ou s'accrocher : l'arme longue passe alors dans le dos. */
  const porte = !long && !!pm.kit && P.rel <= 0 && !FPOFF.has(st) && !['corner', 'barre', 'hang'].includes(st);
  if (porte) {
    two = 0;
    l.lerp(V(-0.27 + Math.sin(ph) * 0.006 * amp + f.sx * 0.6, -0.335 - Math.abs(Math.cos(ph)) * 0.012 * amp + f.sy * 0.5 + f.vy * 0.8 + Math.sin(f.t * 1.7 + 0.6) * 0.003 - 0.035 * a, 0.37 - 0.02 * a), 1 - run); // prettier-ignore
  }
  if (sl > 0.003) {
    o_.add(V(0.01, -0.012, -0.02).multiplyScalar(sl));
    u.add(V(-0.42 * sl, 0, 0));
  }
  if (wr > 0.003) {
    // course au mur : l'arme se couche du côté du vide, la main libre file vers la paroi si elle est à gauche
    o_.add(V(-0.025 * f.wl, 0.012 + hop * 0.008, -0.01).multiplyScalar(wr));
    u.add(V(-0.3 * f.wl * wr, 0, 0));
    if (f.wl < 0 && !porte) {
      l.set(-0.36, -0.1 + hop * 0.02, 0.36 + R_ * 0.05);
      two = 0;
    }
  }
  if (['vault', 'mantle', 'over', 'corner', 'barre', 'hang', 'wheel'].includes(st)) two = 0; // la main gauche s'appuie là où le corps s'appuie
  /* En pleine figure (roulade, salto, grimpe), l'arme descend le long du corps et remonte à la sortie : elle ne se retourne
     jamais devant l'œil. La main gauche s'appuie sur l'obstacle, ou grimpe le long du mur. */
  const bas = ez_('bas', FPOFF.has(st) || (st === 'hang' && !M2 && P.combat <= 0), FPOFF.has(st) ? 16 : 11);
  if (bas > 0.003) {
    const e = sm(bas);
    if (['roll', 'lroll', 'flip'].includes(st) || f.tour) {
      L3(o_, 0.06, -0.4, 0.3, e);
      L3(g, -0.7, -0.25, 0.7, e);
    } else {
      L3(o_, 0.2, -0.3, 0.32, e);
      L3(g, -0.45, long ? 0.5 : 0.1, 1, e);
    }
    f.tour = ['roll', 'lroll', 'flip'].includes(st) || (f.tour && bas > 0.05 && !FPOFF.has(st));
    if (st === 'wallclimb') {
      l.set(-0.17, -0.02 + 0.13 * Math.cos(P.t * 15), 0.36);
      two = 0;
    }
  }
  if (P.rel > 0 && !FPOFF.has(st)) {
    // recharge : l'arme monte et se couche pour montrer son chargeur, puis se redresse
    const q = 1 - P.rel,
      e = sm(q / 0.14) * (1 - sm((q - 0.84) / 0.16)),
      vide = P.ammo[P.w] <= 0,
      c = pm.rcP?.choc || 0;
    if (w.id === 'pompe') {
      L3(o_, 0.13, -0.09, 0.34, e);
      L3(g, -0.4, 0.3, 1, e);
      L3(u, 1.05, 1, 0, e);
    } else {
      L3(o_, long ? 0.1 : 0.075, long ? -0.12 : -0.1, long ? 0.33 : 0.4, e);
      L3(g, -0.42, long ? 0.34 : 0.42, 1, e);
      L3(u, 0.55, 1, 0, e);
    }
    o_.y += 0.018 * c;
    g.y += 0.09 * c;
    if (vide && long && w.id === 'fusil') o_.z -= 0.02 * sm((q - 0.7) / 0.06) * (1 - sm((q - 0.79) / 0.05));
    two = 1;
  }
  if (P.melT < 1 && !P.kick) {
    // coup de crosse : armé vers l'épaule, puis la crosse passe devant ; mêmes instants que vu de dos
    const q = P.melT,
      A = sm(q / 0.2) * (1 - sm((q - 0.22) / 0.16)),
      B = sm((q - 0.22) / 0.16) * (1 - sm((q - 0.55) / 0.45));
    if (long) {
      const cap = mix(mix(0, -0.54, A), 2.2, B),
        mt = mix(mix(0, 0.52, A), 0.24, B),
        k = Math.max(A, B);
      L3(o_, 0.2, -0.09, 0.29, A);
      L3(o_, 0.0, -0.06, 0.44, B);
      L3(g, Math.sin(cap) * Math.cos(mt), Math.sin(mt), Math.cos(cap) * Math.cos(mt), sm(k * 2.5));
      L3(u, 0.1, 1, 0.1, B);
    } else {
      L3(o_, 0.23, -0.04, 0.35, A);
      L3(g, -0.2, 0.9, 0.4, A);
      L3(o_, -0.03, -0.06, 0.52, B);
      L3(g, -0.85, 0.3, 0.4, B);
    }
    if (!porte) l.set(-0.24, -0.2, 0.3);
    if (q < 0.8) two = 0;
  }
  if (w.bolt && P.boltT < BOLT) {
    // verrou : l'arme se penche vers la main qui travaille
    const q = P.boltT / BOLT,
      e = sm((q - 0.04) / 0.14) * (1 - sm((q - 0.76) / 0.2));
    // ... et s'avance, pour que le levier et la main restent devant l'œil, entiers
    o_.add(V(-0.025, -0.012, 0.09).multiplyScalar(e));
    u.add(V(-0.5 * e, 0, 0));
    g.add(V(-0.1 * e, 0.03 * e, 0));
  }
  if (w.id === 'pompe' && pm.pt < 0.6) {
    const e = sm((pm.pt - 0.14) / 0.1) * (1 - sm((pm.pt - 0.36) / 0.18)) * mix(1, 0.25, a);
    o_.add(V(0, -0.008 * e, -0.012 * e));
    g.y += 0.07 * e;
    u.x += 0.12 * e;
  }
  if (pm.sw) {
    // sortie d'arme : du dos elle passe par-dessus l'épaule, de la cuisse elle remonte
    const q = cl(pm.sw.t / pm.sw.T, 0, 1),
      e = 1 - sm((q - 0.3) / 0.62),
      from = pm.sw.old?.[pm.sw.to] || 'hip';
    if (from === 'hip') {
      L3(o_, 0.22, -0.46, 0.2, e);
      L3(g, 0.05, -1, 0.35, e);
    } else if (from === 'L') {
      L3(o_, -0.12, -0.42, 0.34, e);
      L3(g, -0.3, -0.5, 1, e);
    } else {
      L3(o_, from === 'bR' ? 0.36 : 0.2, -0.3, 0.12, e);
      L3(g, from === 'bR' ? -0.3 : -0.7, 1, 0.25, e);
    }
    l.set(-0.24, -0.36, 0.26);
    if (q < 0.72) two = 0;
  }
  if (Math.abs(f.inc || 0) > 0.003) {
    // plongeon visé : l'arme se couche avec la tête, un peu plus qu'elle ; la mire, elle, reste au centre
    const k = f.inc * 0.34,
      c = Math.cos(k),
      s = Math.sin(k),
      x = o_.x;
    o_.x = x * c + o_.y * s;
    o_.y = o_.y * c - x * s;
    u.x += Math.tan(k);
  }
  // recul
  o_.z -= f.rz.x * mix(1, 0.62, a);
  o_.y += f.rp.x * 0.05 * (1 - a);
  g.y += f.rp.x;
  u.x += f.ro.x;
  // près d'un mur, l'arme se replie au lieu de le traverser
  const dep = -pm.gun[0].userData.muzzle + o_.z + 0.05,
    nez = ray(f.e, d, dep + 0.3).t; // regarder plus loin que la bouche : le canon du sniper dépasse 1,2 m
  f.mur = (f.mur || 0) + (cl((dep - nez) / 0.5, 0, 1) - (f.mur || 0)) * (1 - Math.exp(-14 * dt));
  if (f.mur > 0.01 && run < 0.5) {
    o_.z -= Math.min(0.13, f.mur * 0.5 * 0.3) * mix(1, 0.2, a);
    o_.y -= 0.05 * f.mur * (1 - a);
    g.y += 1.1 * f.mur * (1 - a) * (long ? 1 : 0.5);
    g.x -= 0.5 * f.mur * (1 - a);
  }
  const W3 = (q, at) => (at ? f.e.clone() : V()).addScaledVector(r, q.x).addScaledVector(up, q.y).addScaledVector(d, q.z);
  f.s = {
    on: true,
    p: W3(o_, 1),
    d: W3(g).normalize(),
    u: W3(u).normalize(),
    lh: W3(l, 1),
    two,
    lg: porte && (!pm.sw || pm.sw.t > pm.sw.T * 0.45) && (pm.f2 ?? 1) < 0.6 && !(pm.tucked > 0.5),
    eye: f.e.clone(),
    r: r.clone(),
    up: up.clone(),
    d0: d.clone(),
  };
  return f.s;
}
function pose(pd) {
  if (TEST && window.__NOPOSE) return; // bancs d'essai : la physique seule
  let mode = P.st;
  if (mode === 'move') mode = !P.g && P.coy < 0.02 ? 'air' : P.cover ? 'cover' : 'ground';
  // après le muret, le geste se prolonge en l'air jusqu'à la réception
  if (P.leapT != null) {
    if (mode === 'air') {
      P.leapT += pd;
      mode = 'vault';
    } else if (mode !== 'vault') P.leapT = null;
  }
  if (mode === 'dead') {
    if (pm.rag) poseMan(pm, lastS, pd);
    return;
  }
  const guard = P.st === 'dive' && P.wd ? 1 - sm((P.t - 0.24) / 0.14) : 0;
  const combat = (P.combat > 0 || P.blind) && !['lroll', 'mantle', 'over', 'wheel', 'flip', 'wallclimb'].includes(mode) && !spinning() && guard < 0.5;
  const wr = mode === 'wallrun';
  // réception de plongeon : la physique colle le corps au sol en une image, l'image à l'écran finit la chute normalement
  if (P.stY === 'dive' && (P.st === 'roll' || P.st === 'land')) P.yo = cl((P.pyY ?? P.p.y) + (P.vyY || 0) * pd - P.p.y, 0, 0.12);
  P.yo = (P.yo || 0) * Math.exp(-16 * pd);
  P.stY = P.st;
  P.pyY = P.p.y;
  P.vyY = P.v.y;
  lastS = {
    fp: eyeFP(pd ? P.dtR || pd : 0),
    p: P.yo > 1e-4 ? { x: P.p.x, y: P.p.y + P.yo, z: P.p.z } : P.p,
    lean: P.lean,
    scare: P.scare || 0,
    tip: P.st === 'dive' && P.near ? 1 - cl(P.t / 0.24, 0, 1) : 0,
    v: P.v,
    mode,
    aimYaw: yaw,
    pitch,
    combat,
    crouch: cl((STAND - P.h) / (STAND - LOW), 0, 1) * 0.9,
    dd: P.dd,
    n: wr || P.st === 'wheel' || P.st === 'hang' || P.st === 'wallclimb' ? P.wn : null,
    wd: guard,
    gaze: gazeAt(pd),
    side: wr ? (P.wn.x * -P.dd.z + P.wn.z * P.dd.x > 0 ? -1 : 1) : P.side,
    prog:
      P.lift && ['vault', 'mantle', 'over'].includes(mode)
        ? mode === 'vault'
          ? leapU(P.leapT ?? P.t)
          : P.t / P.lift.T
        : P.st === 'wallclimb'
          ? Math.min(1, P.t / P.vc.T)
          : P.st === 'corner'
          ? Math.min(1, P.cn.s / P.cn.T)
          : P.st === 'wheel'
          ? P.t / P.lift.T
          : P.st === 'flip'
            ? Math.min(1, P.t / P.fl.T)
            : mode === 'roll'
              ? P.t / ROLL
              : mode === 'lroll'
                ? P.t / LROLL
                : mode === 'getup'
                  ? P.t / C.getup
                  : 0,
    plant: P.st === 'hang' ? hold(P.hg) : P.st === 'corner' ? P.cn.g : P.st === 'barre' ? P.br.g : P.lift?.plant,
    // distance à la paroi pendant la course verticale : le premier pied va la chercher
    wl: P.st === 'wallclimb' && P.vc.b ? Math.abs(P.vc.n.x ? P.p.x - (P.vc.n.x > 0 ? P.vc.b.x2 : P.vc.b.x1) : P.p.z - (P.vc.n.z > 0 ? P.vc.b.z2 : P.vc.b.z1)) : null,
    rel: P.lift?.rel,
    fast: !!P.lift?.fast && (mode === 'vault' || mode === 'mantle'),
    spin: mode === 'vault' && !!P.lift?.spin,
    g: P.g,
    cover: P.cover,
    cs: P.cs,
    blind: P.blind,
    bo: P.bo || 0,
    top: P.bTop || 0,
    reload: P.rel,
    empty: !wpn().single && P.ammo[P.w] <= 0,
    bolt: wpn().bolt ? P.boltT / BOLT : 0,
    mel: P.melT,
    tuck: mode === 'air' ? P.tuck || 0 : 0,
    sh: P.sh,
  };
  /* À la première personne, le corps se tient droit derrière l'arme et la tête, où se trouve l'œil, n'est pas dessinée.
     Ce n'est que pour moi : ce qui part sur le réseau garde l'animation normale. */
  poseMan(pm, fpv.s?.on ? { ...lastS, combat: true } : lastS, pd);
  pm.b.head.scale.setScalar(fpv.on ? 0.001 : 1);
  pm.b.neck.scale.setScalar(fpv.on ? 0.001 : 1);
  pm.A.userData.U.uF.value = fpv.on ? (['roll', 'lroll', 'flip', 'wheel', 'land', 'over', 'slide', 'mantle', 'wallclimb'].includes(P.st) ? 2 : 1) : 0; // buste et tête effacés, ombre gardée
  // au pistolet, l'arme longue reste dans la main gauche pendant la course, comme vu de dos
  for (const id in pm.guns) if (id !== pm.wid) pm.guns[id][0].visible = (!fpv.on || (!!fpv.s?.lg && pm.at?.[id] === 'L')) && !!pm.kit?.includes(id); // les armes du dos ne passent pas devant l'œil
  vidange(pm, P.v);
  pSph = hitSpheres(pm);
  if (pm.foot) {
    pm.foot = 0;
    if ((mode === 'wallrun' || mode === 'wallclimb') && P.wn) {
      // la semelle marque le mur
      const n = P.wn,
        near = (q) => q.x * n.x + q.z * n.z,
        ft = near(pm.b.ftL.position) < near(pm.b.ftR.position) ? pm.b.ftL.position : pm.b.ftR.position,
        o = V(ft.x + n.x * 0.4, ft.y, ft.z + n.z * 0.4),
        q = ray(o, V(-n.x, 0, -n.z), 1.1);
      if (q.box && q.t < 1.1) Fx.scuff({ x: o.x - n.x * q.t, y: o.y, z: o.z - n.z * q.t }, n);
    }
    if (P.g || wr || mode === 'wallclimb') S.step(hsp() > 7);
  }
}
/* Sécurité : une figure qui n'avance plus et ne finit pas rend la main. Elle ne devrait jamais servir ;
   aucune figure normale ne reste deux secondes et demie au même endroit. */
const guard = { x: 0, y: 0, z: 0, t: 0 };
function unstick(dt) {
  const free_ = ['move', 'land', 'hang', 'dead'].includes(P.st) && (P.g || P.st !== 'move');
  if (free_ || Math.hypot(P.p.x - guard.x, P.p.y - guard.y, P.p.z - guard.z) > 0.25) {
    Object.assign(guard, { x: P.p.x, y: P.p.y, z: P.p.z, t: 0 });
    return;
  }
  if ((guard.t += dt) < 2.5) return;
  guard.t = 0;
  if (TEST) (window.__unstick ||= []).push([P.st, P.p.x, P.p.y, P.p.z].join(' '));
  P.over = P.skip = P.leapT = P.lift = P.slideTo = null;
  P.h = 0.55;
  setH(1.8);
  for (let y = 0; y < 2.4 && !free(P.p.x, P.p.y, P.p.z, 0.9); y += 0.2) P.p.y += 0.2;
  P.v.y = 0;
  go('move');
}
export function tick(dt) {
  now += dt;
  if (NET.on && hit.has('KeyG')) NET.toggleOk();
  NET.step();
  if (REEL) {
    // film de fin de match : la partie s'arrête derrière, le reste de la page suit le film
    if (!REEL.on && NET.reelAt && performance.now() > NET.reelAt) {
      NET.reelAt = 0;
      if (started && NET.clips.length) filmIn();
    }
    if (REEL.on && (!NET.on || NET.M.ph !== 'over' || hit.has('Space'))) {
      hit.clear();
      REEL.stop();
    }
    if (REEL.on) {
      for (const b of bots) {
        b.m.root.visible = false;
        if (b.glint) b.glint.visible = false;
      }
      REEL.step(dt);
      hit.clear();
      M0 = M0p = false;
      return;
    }
  }
  if (NET.frozen) {
    hit.clear();
    M0 = M0p = false;
  }
  bulletTime(dt);
  const slow = P.bt > 0 || P.caught,
    k = P.bt > 0 ? C.slow : P.caught ? P.slowK : 1;
  ts = k;
  const pd = dt * k;
  P.dtR = dt;
  if (slow !== lastBt) {
    A.slow(slow);
    A.setRate(slow ? mix(0.55, 1, cl((k - C.slow) / (1 - C.slow), 0, 1)) : 1);
    if (!slow) S.btOff();
    lastBt = slow;
  }
  P.fireT = Math.max(0, (P.fireT || 0) - dt);
  wallN = 0;
  if ((roomT -= dt) < 0) {
    // quatre fois par seconde : un toit au-dessus et des murs proches font une pièce
    roomT = 0.25;
    const o = { x: P.p.x, y: P.p.y + 1.5, z: P.p.z },
      top = ray(o, { x: 0, y: 1, z: 0 }, 9).t < 8.9 ? 1 : 0;
    let n = 0;
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ray(o, { x, y: 0, z }, 9).t < 8.9) n++; // prettier-ignore
    A.room(top ? 0.4 + 0.15 * n : n > 3 ? 0.25 : 0);
  }
  if (P.st === 'dead') {
    P.t += dt;
    if (P.killY != null && P.t > 0.12 && P.t < 1.3) {
      const k = 1 - Math.exp(-6 * dt);
      yaw += wrap(P.killY - yaw) * k;
      pitch += (0 - pitch) * k;
    }
    if (map && !visit) {
      if (NET.mayRespawn(P.t)) netSpawn();
    } else if (P.t > 2.4) respawn();
  } else {
    player(dt, pd);
    unstick(dt);
    if (panes.length) crashGlass(P, P.h, true);
    const w = wpn();
    if (P.rel > 0) {
      P.rel -= (dt / w.reload) * (P.caught ? P.slowK : 1);
      if (P.rel <= 0) {
        P.rel = 0;
        P.ammo[P.w] = w.mag;
      }
    }
    P.cd -= dt;
    if (w.single && P.cd <= 0) P.ammo[P.w] = 1;
    if (P.chT && P.cd <= 0) {
      P.chT = 0;
      rdyT = 0.16;
    }
    if (w.bolt && P.boltT < BOLT) {
      const o = P.boltT;
      P.boltT += dt * (P.caught ? P.slowK : 1);
      if (o < 0.14 && P.boltT >= 0.14) S.bolt();
      if (o < 0.3 && P.boltT >= 0.3) ejecte(pm, 'sniper', P.v);
    }
    const can =
      P.cd <= 0 &&
      P.rel <= 0 &&
      P.melT >= 1 &&
      !['mantle', 'over', 'lroll', 'wallclimb'].includes(P.st) &&
      !(P.st === 'dive' && P.wd && P.t < 0.3) && // plongeon de fenêtre : les bras protègent d'abord le visage
      !(P.st === 'roll' && P.t < ROLL * ROLLF) &&
      !(P.st === 'wheel' && P.t < P.lift.T * 0.66) &&
      !(P.st === 'flip' && P.t < P.fl.T * 0.75) &&
      !(P.st === 'hang' && P.t < 0.2) &&
      !spinning();
    // Quick scope : un clic donné pendant que la lunette s'ouvre part dès qu'elle est ouverte, pas au jugé
    let shoot = (w.auto ? M0 : M0p) && can;
    if (!w.scope || P.blind) {
      // un clic donné un rien trop tôt n'est pas perdu
      if (M0p && !w.auto && !can && P.cd < 0.12 && P.rel <= 0) P.rq = 0.13;
      P.rq = Math.max(0, (P.rq || 0) - dt);
      if (P.rq > 0 && can && armed()) shoot = true;
      if (shoot && armed()) P.rq = 0;
    } else P.rq = 0;
    if (w.scope && (shoot || P.qs > 0)) {
      if (shoot) {
        P.qp = { pt: aimPoint().pt, yaw, pitch }; // ce que le viseur montrait au moment du clic
        P.qc = M2;
        P.qs = M2 ? w.open + 0.1 : 0.045; // clic gauche un rien avant le droit : on attend un instant
      } else if (M2 && !P.qsA && !P.qc) ((P.qs = w.open + 0.1), (P.qc = true));
      P.qsA = M2;
      P.qs -= dt;
      shoot = can && (scoped || P.qs <= 0);
      if (shoot || !can) P.qs = 0;
    }
    if (!(P.qs > 0)) P.qc = false;
    if (!(P.qs > 0)) P.qsA = M2;
    P.scT = scoped ? (P.scT || 0) + dt : 0;
    if (shoot) fire();
    if (visit) {
      if (P.p.y < -5) visitSpot();
    } else if (map) {
      if (P.p.y < -5) tp(NET.spawnAt());
    } else if (P.p.y < -5) tp([0, 0, 5, 0]);
  }
  track(P.st === 'dead' ? 'move' : stName(), dt);
  pose(pd);
  for (const b of bots)
    if (b.net) {
      b.pdt = dt * (b.slowed ? C.slow : 1);
      b.flash -= dt;
      {
        const o = b.boltT;
        b.boltT += b.pdt;
        if (WEAPONS[b.wi]?.bolt && b.alive) {
          if (o < 0.14 && b.boltT >= 0.14 && !pal(b)) {
            const d = Math.hypot(b.p.x - P.p.x, b.p.z - P.p.z);
            if (d < 60) heard(b.p, () => S.boltAt(d), 1.3);
          }
          if (o < 0.3 && b.boltT >= 0.3) ejecte(b.m, 'sniper', b.v);
        }
      }
      if (b.s && WEAPONS[b.wi]?.bolt) b.s.bolt = b.boltT / BOLT;
      const rl = b.alive && b.s?.reload > 0;
      if (rl && !b.rl0 && !pal(b)) {
        const d = Math.hypot(b.p.x - P.p.x, b.p.z - P.p.z); // il recharge : c'est le moment
        if (d < 16) heard(b.p, () => S.reloadAt(WEAPONS[b.wi].id, WEAPONS[b.wi].reload, d), 1.3);
      }
      b.rl0 = rl;
      b.melT += b.pdt / MEL;
      if (b.alive && b.s && panes.length) crashGlass(b, b.h || 1.8, false);
      if (b.s) b.s.mel = b.melT;
      glint(b);
    } else bot(b, dt);
  for (const b of bots)
    if (b.alive && b.s) {
      poseMan(b.m, b.s, b.pdt);
      lod(b.m, (Math.hypot(b.p.x - cam.position.x, b.p.z - cam.position.z) * cam.fov) / 70); // la lunette rapproche
      moveSnd(b);
      vidange(b.m, b.v);
      b.sph = hitSpheres(b.m);
      b.m.A.emissive.set(b.flash > 0 ? '#fff' : b.prot ? (Math.sin(now * 14) > 0 ? '#3fd6c8' : '#0d4a45') : b.caught ? '#8a2408' : b.bt > 0 ? '#5a2aa8' : '#000'); // prettier-ignore
      b.m.A.emissiveIntensity = b.flash > 0 ? 0.8 : 0.55;
    } else b.m.A.emissive.set('#000');
  if (pd > 0) {
    myTrail ||= Fx.trail(scene);
    myTrail.update(
      pm.b.haL.position,
      pm.b.haR.position,
      P.st !== 'dead' && !fpv.on && (SWIFT.has(lastS.mode) || P.flow > 0.45) && hsp() > 5 && !scoped,
      dt,
    );
    for (const b of bots)
      if (b.net) {
        b.tr ||= Fx.trail(scene);
        b.tr.update(b.m.b.haL.position, b.m.b.haR.position, b.alive && SWIFT.has(b.st) && Math.hypot(b.v.x, b.v.z) > 5, dt);
      }
  }
  drawLasers();
  bullets(pd, P.bt > 0 && !P.caught ? dt * C.btBullet : pd); // au ralenti, mes balles gardent plus de vitesse que le reste
  if (!map) {
    updTargets(pd);
    updDrill(dt);
    course(dt);
    if (gal.run) gal.t += dt;
  }
  Ph.step(pd, P.st === 'dead' ? { x: 0, y: -40, z: 0 } : P.p, P.h);
  Fx.update(pd, dt, shots);
  if (map) {
    P.adr = Math.min(100, P.adr + C.adrRegen * dt);
    hit.clear();
    M0p = false;
    return;
  }
  const z = zoneAt(P.p);
  if (z.id !== zone) {
    const o = zone;
    zone = z.id;
    if (o !== null) {
      if (z.id === 'couvert') setGal();
      if (z.id === 'stand') setDummies(true);
      if (o === 'stand') setDummies(false);
      if (z.id === 'arene' && !arena.n) setArena(1);
      if (o === 'couvert') {
        gal.run = false;
        delBots('couvert');
      }
      if (o === 'stand') ((drill.on = false), targets.forEach((q) => (q.want = 1)));
      if (o === 'parcours' && z.id !== 'parcours' && run.i < COURSE.length) resetRun();
      if (o === 'arene') {
        delBots('arene');
        arena.n = 0;
        arena.on = false;
      }
      if (z.id !== 'arene')
        toast(
          z.name,
          {
            stand: say('{KeyT} lance une série de 30 s'),
            parcours: 'Passe le portique pour lancer le chrono',
            atelier: 'Un module par mouvement',
            hub: 'Adrénaline rechargée',
          }[z.id],
        );
      if (z.id === 'hub') {
        P.adr = 100;
        P.ammo = WEAPONS.map((w) => w.mag);
        P.wait = [];
        P.chT = 0;
      }
    } else zone = z.id;
  }
  if (
    zone === 'couvert' &&
    gal.on &&
    !gal.run &&
    P.p.z < -16 &&
    bots.some((b) => b.alive && b.zone === 'couvert') &&
    bots.filter((b) => b.zone === 'couvert').length === 3 &&
    gal.t === 0
  ) {
    gal.run = true;
    S.gate();
  }
  if (hit.has('KeyT') && P.st !== 'dead') {
    if (zone === 'stand') startDrill();
    else if (visit) visitSpot();
    else if (zone === 'parcours') {
      resetRun();
      tp(COURSE[0].at);
    } else if (zone === 'couvert') {
      tp([16, 0, -14.6, 0]);
      setGal();
    } else if (zone === 'arene') setArena({ 0: 1, 1: 3, 3: 5, 5: 0 }[arena.n] ?? 1);
    pose(0); // évite une image du corps à l'ancienne place
  }
  if (zone === 'stand' || zone === 'hub') P.adr = Math.min(100, P.adr + 14 * dt);
  else P.adr = Math.min(100, P.adr + C.adrRegen * dt);
  hit.clear();
  M0p = false;
}
const pr = V();
const put = (s, t) => {
  if (hudS[s] !== t) {
    hudS[s] = t;
    $(s).textContent = t;
  }
};
let rdyT = 0,
  lostT = 0;
// Sous le viseur : barre de recharge, cartouche qui remonte entre deux tirs, ou rappel quand c'est vide
function gauge(dt, w) {
  const e = $('#rl');
  rdyT -= dt;
  const on = P.st !== 'dead' && started,
    k = !on ? '' : P.rel > 0 ? 'rch' : P.chT > 0 ? 'ch' : rdyT > 0 ? 'ch ok' : P.ammo[P.w] <= 0 ? 'vide' : '',
    u = k === 'rch' ? 1 - P.rel : k === 'ch' ? cl(1 - P.cd / P.chT, 0, 1) : 1;
  if (e.className !== k) e.className = k;
  if (!k) return;
  e.style.setProperty('--u', u);
  put('#rl b', k === 'rch' ? fr(P.rel * w.reload) : k === 'vide' ? X.key('KeyR') + ' · recharger' : '');
}
function hud(dt) {
  const w = wpn(),
    up = P.st !== 'dead' && started;
  gauge(dt, w);
  $('#scope').hidden = !scoped;
  HUD.vit({ hp: P.hp, adr: P.adr, on: C.btOn, flow: P.flow > 0.02 ? P.flow : 0, dt });
  HUD.arm({ kit: P.kit, w: P.w, ammo: P.ammo, rel: P.rel, dt });
  HUD.ret({
    on: up,
    btU: P.bt / (P.btD || 1),
    caught: P.caught,
    few: P.rel <= 0 && w.mag > 1 && P.ammo[P.w] > 0 && P.ammo[P.w] <= Math.max(1, w.mag * 0.25) ? P.ammo[P.w] : null, // dernières balles
    yaw,
    dt,
  });
  const cb = STASH.combo();
  HUD.combo(cb.n, cb.t);
  const cr = $('#cross'),
    gap =
      X.cross.gap +
      (P.blind ? 26 : X.cross.dyn ? Math.min(16, hsp() * 1.4) * (1 - aimAmt * 0.7) : 0) +
      (X.cross.dyn ? pm.rec * 7 : 0);
  cr.style.setProperty('--g', gap + 'px');
  const inSight = fpv.cam && aimAmt > 0.6 && !w.scope; // l'œil est dans le viseur : le réticule s'efface
  $('#adsd').hidden = !(inSight && aimAmt > 0.93) || w.id !== 'pompe'; // le fusil a son réticule dans le verre
  cr.hidden = P.st === 'dead' || !started || scoped || inSight;
  {
    // pompe : le cercle montre où iront les plombs sur ce qui est visé
    const on = w.pellets > 1 && !cr.hidden,
      e = $('#gerbe');
    e.hidden = !on;
    if (on) {
      const { pt } = aimPoint(),
        D = cl(pt.distanceTo(pm.muzzle[0]), 1, 25),
        r = (((spread(w) * D) / Math.max(1.5, pt.distanceTo(cam.position))) * innerHeight) / 2 / Math.tan((cam.fov * Math.PI) / 360);
      gerR += (r - gerR) * (1 - Math.exp(-18 * dt));
      e.style.setProperty('--r', gerR.toFixed(1) + 'px');
    }
  }
  hm -= dt;
  $('#hm').className = hm > 0 ? 'v ' + hmK : '';
  hurtA = Math.max(0, hurtA - dt * 1.3);
  // canon bouché par un mur
  let blk = false;
  if (P.combat > 0 && !P.blind && playing) {
    const { pt } = aimPoint(),
      mz = pm.muzzle[0],
      d = pt.clone().sub(mz),
      l = d.length(),
      h = ray(mz, d.normalize(), l - 0.3);
    if (h.box && h.t < l - 0.5) {
      blk = true;
      pr.copy(mz).addScaledVector(d, h.t).project(cam);
      $('#blk').style.transform = `translate(${((pr.x + 1) / 2) * innerWidth}px,${((1 - pr.y) / 2) * innerHeight}px)`;
    }
  }
  $('#blk').hidden = !blk;
  for (const n of nums)
    if (n.t > 0) {
      n.t -= dt;
      n.p.y += dt * 0.5;
      pr.copy(n.p).project(cam);
      n.e.style.opacity = pr.z < 1 ? Math.min(1, n.t * 3) : 0;
      n.e.style.transform = `translate(${((pr.x + 1) / 2) * innerWidth}px,${((1 - pr.y) / 2) * innerHeight}px)`;
    }
  toastT -= dt;
  if (toastT <= 0) $('#toast').classList.remove('v');
  resT -= dt;
  if (resT <= 0) $('#res').classList.remove('v');
  const z = ZONES.find((q) => q.id === zone);
  if (!map) put('#zone b', z ? z.name : 'Hub');
  else if (visit) put('#zone b', map.n);
  const lz = map && P.st !== 'dead' && map.zones.find((a) => P.p.x > a[1] && P.p.x < a[2] && P.p.z > a[3] && P.p.z < a[4] && P.p.y >= a[5] - 0.05); // prettier-ignore
  if (!map || P.g || !lz) put('#zone em', lz ? lz[0] : '');
  let time = '',
    sub = '',
    s = (z && sayK(z.prompt)) || 'Sors du hub pour choisir un exercice';
  if (visit) s = sayK('{KeyT} autre point de départ');
  else if (zone === 'stand') {
    if (drill.on) (time = fr(Math.max(0, drill.t)) + ' s'), (sub = drill.pts + ' points');
    else if (drill.best) s += ' · record ' + drill.best;
  } else if (zone === 'parcours') {
    if (run.on) (time = fr(run.t, 2)), (sub = run.best ? 'record ' + fr(run.best, 2) + ' s' : 'secondes');
    s = run.on ? sayK(COURSE[run.i]?.tip || '') : s + (run.best ? ' · record ' + fr(run.best, 2) + ' s' : '');
  } else if (zone === 'couvert') {
    if (gal.run) (time = fr(gal.t, 2)), (sub = gal.best ? 'record ' + fr(gal.best, 2) + ' s' : 'secondes');
    else if (gal.best) s += ' · record ' + fr(gal.best, 2) + ' s';
  } else if (zone === 'arene') (time = arena.k + ' – ' + arena.lost), (sub = 'toi – bots');
  let top = { time, sub };
  if (NET.on) {
    const q = NET.hud();
    if (q.zone != null) put('#zone b', q.zone);
    s = q.sub + (!map && z ? ' · ' + sayK(z.prompt) : '');
    if (q.zone != null || !time) top = q.top;
    HUD.say($('#rdy'), q.ok);
  } else HUD.say($('#rdy'), '');
  HUD.say($('#zone span'), s);
  HUD.top(top);
  tags();
  LOB.board(NET.on && started && (tabHeld || NET.M.ph === 'over') && $('#menu').hidden);
  const wt = watching();
  // une consigne n'apparaît que si elle demande une action
  const T = (c, v) => '[' + X.key(c) + '] ' + v,
    st =
      P.inv > 0 && NET.live && P.st !== 'dead'
        ? 'Protégé ' + fr(P.inv) + ' s'
        : wt
          ? 'Tu regardes ' + wt.name + ' ' + T('Mouse0', 'joueur suivant')
          : P.caught
            ? 'Casse la ligne de vue'
            : !X.hints || !up
              ? ''
              : !P.g && P.st === 'move' && P.v.y < -8.5
                ? T('KeyV', 'roulade avant le sol')
                : P.st === 'hang'
                  ? T('KeyE', 'monter') + ' ' + T('KeyC', 'lâcher')
                    : P.st === 'corner' || P.st === 'barre'
                    ? T('KeyE', 'se propulser')
                    : P.canFlip && P.st === 'move'
                    ? T('KeyE', 'salto mural')
                    : P.canUp && !P.canTop && (P.st === 'wallrun' || P.st === 'move')
                      ? T('KeyE', 'maintenir pour grimper')
                    : P.st === 'wallrun' && P.canTop
                      ? T('KeyE', 'par-dessus') + ' ' + T('KeyC', 'montée rapide')
                      : P.st === 'mantle' && P.lift?.fast
                        ? T('KeyV', 'roulade')
                        : '';
  HUD.say($('#state'), st);
  $('#state').className = 'hud' + (P.caught ? ' bad' : '');
  const L = seq,
    mv = $('#mv');
  if (X.moves && L.length && (now - seqEnd < 2.5 || !L.at(-1).done)) {
    mv.classList.add('v');
    const T = L.reduce((a, b) => a + b.t, 0);
    put('#mv b', fr(T, 2) + ' s');
    const bar = $('#mv div');
    while (bar.children.length > L.length) bar.lastChild.remove();
    L.forEach((q, i) => {
      let e = bar.children[i];
      if (!e) {
        e = document.createElement('i');
        bar.append(e);
      }
      const [n, c] = SEG[q.st] || [q.st, '#777'];
      e.style.flexGrow = q.t * 100;
      e.style.background = c;
      e.title = n;
      const tx = n + ' ' + fr(q.t, 2);
      if (e.textContent !== tx) e.textContent = tx;
    });
  } else mv.classList.remove('v');
}
export function render(dt) {
  takeShots();
  const film = !!REEL?.on;
  for (const m of [pm, ...bots.map((b) => b.m)]) showHit(m, X.hit && !NET.on && started);
  optM = null;
  film ? REEL.cam(dt) : camera(dt);
  optique(film);
  W.live(performance.now() / 1000);
  slowAmt += ((film ? REEL.slow * 0.75 : P.bt > 0 ? 1 : 0) - slowAmt) * (1 - Math.exp(-9 * dt));
  caughtAmt += ((P.caught && !film ? 1 : 0) - caughtAmt) * (1 - Math.exp(-9 * dt));
  if (!film) hud(dt);
  if (comp) {
    /* Entrée dans le ralenti : un éclair doux, puis le décor file vers les bords. Le centre reste net pour viser. */
    btPop += dt;
    const zk = btPopK * mix(0.25, 1, Math.min(1, X.cine ?? 1));
    comp.grade.zoom.value = btPop < 0.6 ? zk * cl(btPop / 0.07, 0, 1) * (1 - cl((btPop - 0.12) / 0.46, 0, 1)) ** 1.4 : 0;
    comp.grade.pop.value = btPop < 0.3 ? 0.6 * zk * cl(btPop / 0.05, 0, 1) * (1 - cl((btPop - 0.05) / 0.22, 0, 1)) : 0;
    comp.grade.bt.value = slowAmt;
    comp.grade.ca.value = caughtAmt;
    comp.grade.hurt.value = film ? 0 : Math.max(hurtA, P.hp < 35 && P.st !== 'dead' && started ? 0.3 + 0.1 * Math.sin(now * 6) : 0); // presque mort : les bords rougissent
    comp.render();
  } else rd.render(scene, cam);
}
let last = 0,
  fpsN = 0,
  fpsT = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const raw = Math.max(0, (t - last) / 1000),
    dt = Math.min(0.05, raw);
  last = t;
  fpsN++;
  {
    if (t - fpsT > 500) {
      // en bas de l'écran : images par seconde si demandé ; en ligne, le ping, et les pertes seulement quand il y en a
      const q = NET.ligne(),
        L = [X.fps ? Math.round((fpsN * 1000) / (t - fpsT)) + ' images/s' : '', q ? q.ms + ' ms' : '', q?.perte > 0.02 ? Math.round(q.perte * 100) + ' % de messages perdus' : ''].filter(Boolean);
      $('#fps').hidden = !L.length;
      $('#fps').textContent = L.join(' · ');
      $('#fps').classList.toggle('mal', !!q && (q.ms > 120 || q.perte > 0.05));
      fpsN = 0;
      fpsT = t;
    }
  }
  if (playing || (NET.on && NET.ready)) {
    let n = dt > 0.022 ? 2 : 1;
    for (let i = 0; i < n; i++) tick(dt / n);
    if (raw > 0.4)
      lowT = 0; // onglet caché ou page gelée : ça ne compte pas
    else if (started && playing && quality > 0 && X.autoQ) {
      lowT = dt > 0.028 ? lowT + dt : Math.max(0, lowT - dt * 2);
      if (lowT > 4) {
        lowT = 0;
        setQ(quality - 1, true);
        feed('Qualité réduite pour garder la fluidité');
      }
    }
  } else if (NET.on) NET.step();
  else if (!started) {
    now += dt;
    pose(dt);
  }
  render(dt);
}

// Fenêtre cachée : le navigateur arrête l'affichage, la partie doit continuer pour les autres
setInterval(() => {
  if (TEST || !NET.on) return;
  const t = performance.now(),
    gap = Math.min(1.2, (t - last) / 1000);
  if (gap < 0.35) return;
  last = t;
  if (document.hidden) letGo();
  if (NET.ready) for (let k = gap; k > 0; k -= 0.04) tick(Math.min(k, 0.04));
  else NET.step();
}, 200);

// ---------- multijoueur ----------
const pal = (b) => b.net && (!NET.live || b.team === NET.team); // au hub, personne ne se blesse
// d'où vient un son, vu de la caméra, et s'il y a un mur entre les deux
const _he = V(),
  _hv = V(),
  _hw = V(),
  _up1 = V(0, 1.1, 0),
  _hq = new THREE.Quaternion();
const heard = (p, fn, up = 0) => {
  // l'oreille est sur la tête du joueur, tournée comme la caméra : un ennemi dans son dos s'entend derrière
  const c = P.st === 'dead' || REEL?.on ? cam.position : _he.set(P.p.x, P.p.y + (P.h || 1.8) * 0.88, P.p.z),
    q = _hv.set(p.x - c.x, (p.y || 0) + up - c.y, p.z - c.z),
    l = q.length();
  if (l < 0.6) return A.from({ x: 0, y: 0, z: -1, d: l, occ: 0 }, fn);
  q.divideScalar(l);
  // un mur entre la caméra et la source : on tire deux rayons, un vers elle, un un peu plus haut
  const occ = l > 2 && ray(c, q, l - 0.5).t < l - 0.6 && ray(c, _hw.copy(q).multiplyScalar(l).add(_up1).divideScalar(l).normalize(), l - 0.5).t < l - 0.6;
  q.applyQuaternion(_hq.copy(cam.quaternion).invert());
  A.from({ x: q.x, y: q.y, z: q.z, d: l, occ: occ ? 1 : 0 }, fn);
};
// ce qu'on entend d'un autre joueur qui bouge : pas, réception, glissade. Accroupi ou lunette levée, il est silencieux.
function moveSnd(b) {
  const foot = b.m.foot,
    air = b.net ? !b.g : b.st === 'dive',
    // un plongeon finit au sol sur le ventre, avant que le jeu ne le dise « à terre »
    down = !air || b.st === 'land',
    fell = b.air0 && down && b.airV < -3.5,
    slid = b.st === 'slide' && b.st0 !== 'slide';
  b.m.foot = 0;
  b.airV = down ? 0 : Math.min(b.airV || 0, b.v.y);
  b.air0 = !down;
  b.st0 = b.st;
  if (!foot && !fell && !slid) return;
  const o = REEL?.on ? cam.position : P.p,
    d = Math.hypot(b.p.x - o.x, (b.p.y - o.y) * 1.5, b.p.z - o.z);
  if (d > 30) return;
  const v = Math.hypot(b.v.x, b.v.z),
    wall = b.st === 'wallrun' || b.st === 'wallclimb' || b.st === 'corner',
    foe = !pal(b);
  if (slid) heard(b.p, () => S.slideAt(d, foe));
  else if (fell) heard(b.p, () => S.landAt(d, foe));
  else if (foot && (wall || (!air && v > 3.4))) heard(b.p, () => S.stepAt(d, wall || v > 7, foe));
}
const watching = () => (NET.live && P.st === 'dead' && (P.out || (NET.M.mode === 'elim' && P.t > 1.8)) ? NET.spectate() : null);
function netSpawn() {
  P.out = false;
  takeKit(true);
  tp(NET.spawnAt());
  P.hp = 100;
  P.inv = 2.5;
  P.bt = 0;
  P.caught = false;
  P.adr = C.adrStart;
  P.hurtT = 9;
  P.combat = 0;
  P.ammo = WEAPONS.map((w) => w.mag);
  P.wait = [];
  P.chT = 0;
  pose(0);
}
let solo = null;
// Passe de la map d'entraînement à un terrain de match, et retour. Chaque joueur fait le même changement au même moment.
function world(m) {
  if (m === map) return;
  map = m;
  setWorld(m);
  W.showMap(scene, m);
  base.visible = !m;
  Ph.setStatic(B);
  Ph.hideProps(() => true, !!m);
  Fx.clearDecals();
  shots.length = 0;
  for (const q of new Set(bots.filter((b) => !b.net).map((b) => b.zone))) delBots(q);
  arena.n = 0;
  arena.on = gal.run = drill.on = run.on = false;
  if (ghost) ghost.root.visible = false;
  for (const q of targets) q.want = 1;
  zone = null;
  $('#res').classList.remove('v');
  setPanes(m ? m.glass : COURSE_GLASS);
  if (!m) resetRun();
}
// reflet de lunette : qui te vise au fusil à verrou se trahit
const glintM = new THREE.SpriteMaterial({ map: Fx.starTex(), depthWrite: false, transparent: true, toneMapped: false, fog: false });
glintM.color.setRGB(1.5, 1.7, 1.9);
function glint(b) {
  const on = b.alive && b.scoped && !pal(b) && b.s;
  if (!on) {
    if (b.glint) b.glint.visible = false;
    return;
  }
  if (!b.glint) scene.add((b.glint = new THREE.Sprite(glintM)));
  const m = b.m.muzzle[0],
    d = V(-Math.sin(b.yaw) * Math.cos(b.pitch), Math.sin(b.pitch), -Math.cos(b.yaw) * Math.cos(b.pitch)),
    to = cam.position.clone().sub(m),
    l = to.length(),
    k = cl((to.dot(d) / l - 0.9) / 0.07, 0, 1);
  b.glint.visible = k > 0;
  b.glint.position.copy(m).addScaledVector(d, -0.72);
  b.glint.position.y += 0.06;
  b.glint.scale.setScalar((0.3 + l * 0.085) * k * (0.85 + Math.sin(now * 23) * 0.15));
}
const tagE = new Map();
function tags() {
  for (const [b, e] of tagE)
    if (!bots.includes(b)) {
      e.remove();
      tagE.delete(b);
    }
  for (const b of bots) {
    if (!b.net) continue;
    let e = tagE.get(b);
    if (!e) {
      e = document.createElement('i');
      $('#tags').append(e);
      tagE.set(b, e);
    }
    const on = started && pal(b) && b.alive;
    if (on) {
      pr.set(b.p.x, b.p.y + b.h + 0.32, b.p.z).project(cam);
      if (e.textContent !== b.name) e.textContent = b.name;
      e.style.transform = `translate(${((pr.x + 1) / 2) * innerWidth}px,${((1 - pr.y) / 2) * innerHeight}px) translate(-50%,-100%)`;
    }
    e.hidden = !on || pr.z > 1;
  }
}
function netBot(id) {
  return {
  net: true,
  zone: 'net',
  id,
  name: '',
  p: { x: 0, y: -20, z: 0 },
  boltT: 9,
  melT: 9,
  v: { x: 0, y: 0, z: 0 },
  h: 1.8,
  hp: 100,
  alive: true,
  ts: 1,
  bt: 0,
  caught: 0,
  flash: 0,
  yaw: 0,
  pitch: 0,
  s: null,
  sph: [],
  wi: -1,
  m: makeMan(scene, {}),
};
}
function netDress(b, sk, side, w, fins, kit, lw) {
  const look = sk + ':' + side + ':' + X.plain;
  if (b.look !== look && b.alive) {
    b.look = look;
    const s = SKINS[sk],
      t = side === 1 ? '#3fc41a' : '#ff5a26',
      tint = (c, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(t), k).getHexString(),
      old = b.m;
    b.m = makeMan(
      scene,
      !side
        ? s
        : X.plain
          ? { shell: t, sub: tint('#ffffff', 0.88), boot: '#fff2d8', accent: '#fff2d8', o: 3 }
          : {
              ...s,
              shell: tint(s.shell, 0.93),
              sub: tint(s.sub, 0.87),
              boot: tint(s.boot, 0.15),
              accent: tint('#ffffff', 0.35),
              metal: 0.05,
            },
    );
    b.m.muzzle.forEach((m, i) => m.copy(old.muzzle[i]));
    trash(old);
    b.wi = -1;
  }
  const kk = kit + ':' + lw;
  if (b.wi !== w || b.fk !== fins || b.kk !== kk) {
    const from = WEAPONS[b.wi],
      T = from && b.wi !== w && b.alive ? drawTime(WEAPONS[w], from, WEAPONS[b.lw]) : 0;
    b.m.fins = b.fk = fins;
    if (b.wi === w || !from || !kit.includes(b.wi)) setKit(b.m, kit, lw);
    b.kk = kk;
    b.lw = lw;
    setGun(b.m, WEAPONS[(b.wi = w)], undefined, T);
  }
  }
function netFall(b, out) {
  b.alive = false;
  b.sph = [];
  if (out || !b.s) b.m.root.visible = false;
  else
    Ph.ragdoll(
      b.m,
      { x: b.v.x * 0.6, y: 0, z: b.v.z * 0.6 },
      b.hitD || { x: 0, y: 0, z: 0 },
      b.hitP || 'body',
      RAGK[b.hitW] ?? 1,
    );
}
function netRise(b) {
  Ph.unrag(b.m);
  b.alive = true;
  b.hitD = b.hitP = null;
  b.m.root.visible = true;
  b.m.yaw = null;
  b.m.key = '';
  b.m.out = {};
  b.m.qout = {};
  b.m.off = {};
  b.m.qoff = {};
}
function netShot(b, w, d, list = shots) {
  const W_ = WEAPONS[w],
    mz = b.m.muzzle[0].clone(),
    n = V(d.x, d.y, d.z);
  if (n.lengthSq() < 0.5 || !b.s) return;
  n.normalize();
  const fan = W_.pellets > 1 ? gerbe(n, W_.hip, W_.pellets) : null;
  for (let i = 0; i < W_.pellets; i++) {
    list.push({
      p: mz.clone(),
      d: fan ? fan[i] : n.clone(),
      v: W_.speed,
      life: 1.4,
      gone: 0,
      trail: W_.scope ? 9 : pal(b) ? 2.6 : 4.2,
      w: W_.scope ? 0.034 : pal(b) ? 0.022 : 0.032,
      hot: 1.25,
      c: pal(b) ? '#9fe8df' : '#ff5210',
      dmg: 0,
      wp: W_,
      wid: W_.id,
      from: b,
      ghost: true, // l'impact sur moi est décidé par le tireur
    });
  }
  /* Les tirs arrivent par paquets sur le réseau : deux balles d'une rafale dans la même image, puis un trou. Joués tels quels,
     ils s'empilaient en un seul coup trop fort. On remet chaque détonation à sa place dans la cadence de l'arme. */
  const t_ = performance.now() / 1000,
    due = b.sndW === w ? b.sndT + 0.96 / W_.rate : 0,
    when = Math.min(Math.max(t_ + (W_.rate > 3 ? 0.03 : 0), due), t_ + 0.22);
  b.sndW = w;
  b.sndT = when;
  heard(b.p, () => S.enemy(Math.hypot(b.p.x - P.p.x, b.p.z - P.p.z), W_.id, when - t_), 1.3);
  if (!W_.bolt && !W_.chamber) ejecte(b.m, W_.id, b.v);
  b.m.rec = 1;
  b.boltT = 0;
  Fx.muzzle(mz, n, W_.id, { at: b.m.muzzle[0], fp: !!b.eyes, ads: b.eyes > 0.5, scope: !!b.eyes && b.lun });
  if (!b.eyes) Fx.star(mz, mz.distanceTo(cam.position), pal(b) ? '#c8fff4' : '#ffb060', W_.scope ? 0.12 : 0.07);
}
const NET = createNet({
  P,
  S,
  store,
  feed,
  kill: (o) => HUD.kill(o),
  toast,
  yaw: () => yaw,
  pitch: () => pitch,
  snap: () => lastS,
  body: () => pm.yaw ?? yaw,
  respawn: netSpawn,
  mkGlass,
  ui: () => LOB?.refresh(),
  key: (c) => X.key(c),
  skin: () => X.skin,
  fins: () => STASH.fins(),
  scoped: () => scoped,
  swung(b) {
    b.melT = 0.001;
    heard(b.p, S.swing, 1.2);
  },
  view: () => X.view,
  world(m, bt, live, vue) {
    vueM = vue || null;
    world(m);
    // mêmes règles pour tous ; au hub on s'entraîne avec celles du solo
    Object.assign(C, DEF, m ? NETDEF : null, { btOn: m ? bt : 1 });
    if (m) P.inCov = false;
  },
  lost(t) {
    LOB.say(t, true);
    toast('Partie interrompue', t);
  },
  sitOut() {
    Ph.unrag(pm);
    P.st = 'dead';
    P.out = true;
    P.t = 0;
    P.bt = 0;
  },
  enter() {
    leaveVisit();
    // une seule règle pour tous : les réglages personnels sont mis de côté
    solo = { ...C };
    Object.assign(C, DEF);
    for (const z of new Set(bots.map((b) => b.zone))) delBots(z);
    arena.n = 0;
    arena.on = false;
    gal.run = drill.on = run.on = false;
    zone = null;
    $('#res').classList.remove('v');
    netSpawn();
  },
  exit() {
    Object.assign(C, solo || C);
    vueM = null;
    world(null);
    P.out = false;
    tp([0, 0, 5, 0]);
    Object.assign(P, { hp: 100, adr: C.adrStart, bt: 0, caught: false, inv: 1 });
    zone = null;
    pose(0);
  },
  addBot(id) {
    const b = netBot(id);
    bots.push(b);
    return b;
  },
  delBot(b) {
    const i = bots.indexOf(b);
    if (i < 0) return;
    b.zone = 'parti';
    delBots('parti');
  },
  // side : 0 au hub, 1 allié, 2 adversaire. La tenue reste visible, la couleur d'équipe passe devant.
  dress: netDress,
  fall: netFall,
  rise: netRise,
  remoteShot: netShot,
  // touche confirmée par le serveur : marqueur, son et chiffre
  confirme(b, d, part, hp) {
    if (!b) return;
    const a = b.att?.shift(),
      e = a?.e || b.m.b[part === 'head' ? 'head' : 'chest'].position.clone();
    P.adr = Math.min(100, P.adr + C.adrHit);
    num(e, a?.melee ? 'Crosse' : hp <= 0 && d >= 200 ? (part === 'head' ? 'Tête' : 'Mortel') : part === 'body' ? d : ZONE[part].n + ' ' + d, part === 'head' ? 'crit' : part === 'arm' || part === 'leg' ? 'limb' : '');
    mark(part === 'head' ? 'head' : 'hit');
    part === 'head' ? S.head() : S.hit();
  },
  // position refusée par le serveur
  replace: (p) => tp([...p, yaw]),
  // hp : vie qu'il me reste d'après le serveur, qui a le dernier mot
  damaged(d, part, r, dir, hp) {
    if (hp != null) P.inv = 0;
    if (P.st === 'dead' || P.inv > 0) return;
    const z = ZONE[part];
    if (z.slow) P.slowT = z.slow * 0.7;
    if (z.shake) P.shakeT = z.shake;
    if (hp > 0) P.hp = hp + d;
    hurt(hp === 0 ? 999 : d, r, V(dir.x, 0, dir.z), part);
    if (part === 'head' && P.st !== 'dead') headKnock(dir);
  },
  killed(b, head) {
    mark('kill');
    S.kill();
    feelKill(head);
    reward(b?.name || 'Adversaire', head, b?.style, true);
  },
});
/* ---------- film de fin de match ---------- */
const filmIn = () => {
    Fx.clearBeams();
    shots.length = 0;
    pm.root.visible = false;
    myTrail?.update(pm.b.haL.position, pm.b.haR.position, false, 1);
    for (const b of bots) b.tr?.update(b.m.b.haL.position, b.m.b.haR.position, false, 1);
    $('#score').hidden = $('#scope').hidden = $('#cross').hidden = $('#adsd').hidden = true;
    P.v.x = P.v.z = 0;
    scoped = false;
    REEL.start(NET.clips);
  },
  REEL = createReel({
    $,
    N: NET,
    Fx,
    S,
    A,
    Ph,
    ray,
    cam,
    scene,
    MEL,
    BOLT,
    actor: netBot,
    rise: netRise,
    fall: netFall,
    remoteShot: netShot,
    drop(b) {
      Ph.unrag(b.m);
      b.tr?.drop();
      trash(b.m);
    },
    ejecte,
    vidange,
    lod,
    moveSnd,
    heard,
    swift: (st) => SWIFT.has(st),
    impact(e, b, id) {
      const n = boxNormal(e, b);
      Fx.puff(e, n);
      Fx.decal(e, n, id === 'sniper' ? 1.9 : id === 'pompe' ? 0.7 : 1);
      Fx.burst(e, 4, '#e0d6c2', 1.7, { nx: n[0], ny: n[1], nz: n[2] });
      wallN = 0;
      wallSnd(e, e.distanceTo(cam.position));
    },
    punch() {
      btPop = 0;
      btPopK = 0.8;
      S.kill();
    },
    place: () => MAPS[NET.M.map].n,
    hint(suite) {
      const q = NET.hud();
      return say((suite ? '{Mouse0} suivant   ' : '') + '{Space} passer') + (q.ok ? '   ' + q.ok : '');
    },
    sun(p) {
      sun.target.position.set(Math.round(p.x / 4) * 4, 0, Math.round(p.z / 4) * 4);
      sun.position.copy(sun.target.position).addScaledVector(SUN, 60);
    },
    vue: () => vueM || X.view,
    fov: (wi) => [X.fov + 6, (viseFov(WEAPONS[wi]?.id || 'pompe', true) * X.fov) / 70],
    /* Film vu par les yeux d'un joueur : la même tenue d'arme qu'en jeu, reconstruite d'après ses gestes enregistrés.
       y, t : où il regarde ; a : 0 à la hanche, 1 dans le viseur. */
    eye(b, y, t, a, dt, first) {
      const f = (b.fe = first || !b.fe ? { h: 0, run: 0, k: 0, kv: 0 } : b.fe),
        W_ = WEAPONS[b.wi],
        K_ = FPV[W_.id],
        s = b.s,
        lie = ['dive', 'land', 'slide', 'lroll', 'roll'].includes(s.mode),
        long = !W_.short,
        hs = Math.hypot(b.v.x, b.v.z),
        want = s.mode === 'dive' ? 0.84 : s.mode === 'land' || s.mode === 'lroll' ? 0.5 : lie ? 0.8 : Math.max(0.9, b.h - 0.15);
      f.h = first ? want : f.h + (want - f.h) * (1 - Math.exp(-12 * dt));
      const r = rgt(y),
        fw = fwd(y),
        hd = b.m.b.head.position,
        lx = lie && s.mode !== 'roll' && s.mode !== 'lroll' && !first ? hd.x - b.p.x : 0,
        lz = lie && s.mode !== 'roll' && s.mode !== 'lroll' && !first ? hd.z - b.p.z : 0,
        kx = first ? 1 : 1 - Math.exp(-16 * dt);
      f.ox = (f.ox || 0) + (lx - (f.ox || 0)) * kx;
      f.oz = (f.oz || 0) + (lz - (f.oz || 0)) * kx;
      const av = 0.07 + 0.13 * Math.max(0, -Math.sin(t)) + (lie ? 0.08 : 0),
        c0 = V(b.p.x, b.p.y + f.h, b.p.z),
        e = V(b.p.x + f.ox + fw.x * av + r.x * (s.lean || 0), b.p.y + f.h, b.p.z + f.oz + fw.z * av + r.z * (s.lean || 0)),
        q = e.clone().sub(c0),
        l = q.length();
      if (l > 0.02) e.copy(c0).addScaledVector(q.divideScalar(l), Math.max(0, Math.min(l, ray(c0, q, l + 0.25).t - 0.14)));
      const d = V(-Math.sin(y) * Math.cos(t), Math.sin(t), -Math.cos(y) * Math.cos(t)),
        up = V().crossVectors(r, d).normalize(),
        ph = b.m.ph * 2 * Math.PI,
        R_ = Math.cos(ph - 0.35) * cl(hs / 7, 0, 1),
        hop = Math.sin(ph * 2 - 0.9) * cl(hs / 7, 0, 1),
        rl = s.reload > 0;
      f.run += ((!s.combat && !rl && b.g && s.mode === 'ground' && hs > 6.5 ? 1 : 0) - f.run) * (1 - Math.exp(-(s.combat ? 24 : 10) * dt));
      if (b.boltT < f.b0) f.kv += { pistolet: 1.5, fusil: 1.15, pompe: 3.1, sniper: 3.4 }[W_.id]; // il vient de tirer
      f.b0 = b.boltT;
      f.kv += (-676 * f.k - 32 * f.kv) * Math.min(dt, 0.02);
      f.k += f.kv * Math.min(dt, 0.02);
      const run = sm(f.run),
        amp = cl(hs / 6, 0, 1) * mix(1, 0.1, a) * (1 - run),
        o = V(mix(K_.hip[0], K_.ads[0], a) + Math.sin(ph) * 0.007 * amp, mix(K_.hip[1], K_.ads[1], a) - Math.abs(Math.sin(ph)) * 0.011 * amp, mix(K_.hip[2], K_.ads[2], a)),
        g = V(-0.02 * (1 - a), 0.012 * (1 - a), 1),
        u = V(0.05 * (1 - a), 1, 0),
        lh = V(-0.26, -0.33, 0.3),
        L3 = (v, x, y_, z, k) => v.lerp(V(x, y_, z), k),
        porte = !long && !rl;
      if (run > 0.003) {
        if (long) {
          L3(o, 0.235 - R_ * 0.018, -0.2 + R_ * 0.022 + hop * 0.012, 0.36 + R_ * 0.022, run);
          L3(g, -0.2 + R_ * 0.05, 1, 0.3 - R_ * 0.08 + hop * 0.03, run);
          L3(u, -0.5 + R_ * 0.05, 0.2, -1, run);
        } else {
          L3(o, 0.17 - R_ * 0.035, -0.19 + R_ * 0.05, 0.33 + R_ * 0.075, run);
          L3(g, -0.2 - R_ * 0.05, 0.2 + 0.34 * R_, 1, run);
          L3(u, -0.12, 1, -0.2, run);
        }
        lh.set(-0.2 - R_ * 0.035, -0.27 - R_ * 0.075 + hop * 0.01, 0.31 - R_ * 0.1);
      }
      if (porte) lh.set(-0.27, -0.335 - 0.035 * a - Math.abs(Math.cos(ph)) * 0.012 * amp, 0.37);
      if (rl) {
        const z = 1 - s.reload,
          k = sm(z / 0.14) * (1 - sm((z - 0.84) / 0.16));
        L3(o, long ? 0.1 : 0.075, long ? -0.12 : -0.1, long ? 0.33 : 0.4, k);
        L3(g, -0.42, long ? 0.34 : 0.42, 1, k);
        L3(u, 0.55, 1, 0, k);
      }
      o.z -= f.k * mix(1, 0.62, a);
      g.y += f.k * mix(1.3, 0.25, a);
      const W3 = (v, at) => (at ? e.clone() : V()).addScaledVector(r, v.x).addScaledVector(up, v.y).addScaledVector(d, v.z);
      b.eyes = Math.max(0.01, a);
      b.tuckF = lie || ['flip', 'wheel', 'mantle', 'over', 'wallclimb'].includes(s.mode) ? 2 : 1;
      return { on: true, p: W3(o, 1), d: W3(g).normalize(), u: W3(u).normalize(), lh: W3(lh, 1), two: porte || (long && run > 0.35) ? 0 : 1, lg: porte && !b.m.sw && !(b.m.tucked > 0.5), eye: e, r, up, d0: d };
    },
    // corps d'un joueur du film : entier vu de dehors, bras et arme seuls vu par ses yeux
    skin(b, eyes) {
      if (eyes) optM = b;
      b.m.b.head.scale.setScalar(eyes ? 0.001 : 1);
      b.m.b.neck.scale.setScalar(eyes ? 0.001 : 1);
      b.m.A.userData.U.uF.value = eyes ? b.tuckF : 0;
      for (const id in b.m.guns) if (id !== b.m.wid) b.m.guns[id][0].visible = (!eyes || (!!b.s?.fp?.lg && b.m.at?.[id] === 'L')) && !!b.m.kit?.includes(id);
    },
    lun: (on) => ($('#scope').hidden = !on),
    back() {
      for (const b of bots) if (b.alive) b.m.root.visible = true;
      P.t = 0;
      hudS['#clock'] = null;
    },
  });
LOB = createLobby(NET, { play, $, go: (s) => MENU.go(s), lockOff: () => document.exitPointerLock?.() });

// ---------- panneau de réglages ----------
function buildPanel() {
  const h = $('#tune');
  Object.assign(C, store.get('tune', {}));
  for (const [g, L] of TUNE) {
    const f = document.createElement('fieldset'),
      l = document.createElement('legend');
    l.textContent = g;
    f.append(l);
    for (const [k, n, a, b, s, u] of L) {
      const r = document.createElement('label'),
        t = document.createElement('span'),
        i = document.createElement('input'),
        o = document.createElement('output');
      t.textContent = n;
      Object.assign(i, { type: 'range', min: a, max: b, step: s, value: C[k], id: 't-' + k });
      const sh = () => {
        o.textContent = String(+(+i.value).toFixed(2)).replace('.', ',') + (u ? ' ' + u : '');
        r.classList.toggle('ch', Math.abs(i.value - DEF[k]) > 1e-6);
      };
      i.oninput = () => {
        C[k] = +i.value;
        sh();
        const ch = {};
        for (const q in C) if (C[q] !== DEF[q]) ch[q] = C[q];
        store.set('tune', ch);
      };
      i._sh = sh;
      sh();
      r.append(t, i, o);
      f.append(r);
    }
    h.append(f);
  }
  const marks = () =>
    document.querySelectorAll('.pre button').forEach((b) => {
      const o = PRESETS[b.textContent];
      b.setAttribute(
        'aria-pressed',
        Object.keys(o).every((k) => Math.abs(C[k] - o[k]) < 1e-6),
      );
    });
  for (const box of document.querySelectorAll('.pre'))
    for (const n in PRESETS) {
      const b = document.createElement('button');
      b.textContent = n;
      b.onclick = () => {
        Object.assign(C, PRESETS[n]);
        for (const k in PRESETS[n]) {
          const i = $('#t-' + k);
          i.value = C[k];
          i.oninput();
        }
        marks();
      };
      box.append(b);
    }
  h.addEventListener('input', marks);
  marks();
  $('#reset').onclick = () => {
    Object.assign(C, DEF);
    store.set('tune', {});
    h.querySelectorAll('input').forEach((i) => {
      i.value = C[i.id.slice(2)];
      i._sh();
    });
    marks();
  };
  $('#copy').onclick = async () => {
    const t = JSON.stringify(C, null, 2);
    try {
      await navigator.clipboard.writeText(t);
      $('#copy').textContent = 'Réglages copiés';
    } catch {
      $('#copy').textContent = 'Copie refusée';
    }
    setTimeout(() => ($('#copy').textContent = 'Copier les réglages'), 1800);
  };
  $('#back').onclick = play;
}
let setSens, setVol;
async function boot() {
  buildPanel();
  X.boot();
  STASH.boot();
  $('#labo').onclick = togglePanel;
  $('#full').onclick = async () => {
    try {
      await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
    } catch {
      $('#full').textContent = 'Refusé ici, essaie F11';
    }
  };
  document.addEventListener(
    'fullscreenchange',
    () => ($('#full').textContent = document.fullscreenElement ? 'Quitter' : 'Activer'),
  );
  const btS = () => document.querySelectorAll('[data-bt]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.bt === +$('#t-btOn').value)); // prettier-ignore
  document.querySelectorAll('[data-bt]').forEach(
    (b) =>
      (b.onclick = () => {
        $('#t-btOn').value = b.dataset.bt;
        if (NET.on) {
          solo.btOn = +b.dataset.bt; // en ligne, c'est le chef qui choisit : on garde ce réglage pour le solo
          store.set('tune', { ...store.get('tune', {}), btOn: +b.dataset.bt });
        } else $('#t-btOn').oninput();
        btS();
      }),
  );
  btS();
  $('#tune').addEventListener('input', btS);
  const showSens = sensRow(
    'sens',
    0.02,
    20,
    1,
    2,
    () => sens,
    (v) => store.set('sens', (sens = v)),
  );
  setSens = (v) => {
    store.set('sens', (sens = v));
    showSens();
  };
  setVol = (v) => {
    $('#vol').value = v;
    $('#volo').textContent = Math.round(v * 100) + ' %';
    A.volume(v);
    store.set('vol', v);
  };
  setVol(store.get('vol', 0.6));
  $('#vol').oninput = (e) => setVol(+e.target.value);
  for (const k of ['shadow', 'hud', 'fps', 'vArm', 'vMov', 'vImp', 'vUi', 'vMus', 'casque']) applyOpt(k);
  MENU.go('jouer');
  document.querySelectorAll('[data-q]').forEach((b) => {
    b.onclick = () => setQ(+b.dataset.q);
    b.setAttribute('aria-pressed', +b.dataset.q === quality);
  });
  try {
    await Promise.race([document.fonts.load('700 100px "Istok Web"'), new Promise((r) => setTimeout(r, 2500))]);
  } catch {}
  W.build(scene, base);
  Fx.init(scene);
Fx.onTink((q) => {
  const d = Math.hypot(q.x - P.p.x, q.y - P.p.y, q.z - P.p.z);
  if (q.id !== undefined && d < 9) heard(q, () => S.tink(q.id, d));
});
  addEventListener('resize', resize);
  resize();
  resetRun();
  pose(0);
  if (!TEST) requestAnimationFrame(loop);
  $('#play').disabled = false;
  $('#play').textContent = 'Entrer dans la zone';
  $('#load').textContent = 'Chargement de la physique…';
  try {
    await Ph.init(window.JOLT_URL, B);
    const cr = new THREE.MeshStandardMaterial({ color: '#f2fbff', roughness: 0.2 }),
      ba = new THREE.MeshStandardMaterial({ color: '#1c9be0', roughness: 0.15, metalness: 0.2 });
    const add = (g, m, x, y, z, h, kg, rd_) => {
      const q = new THREE.Mesh(g, m);
      q.position.set(x, y, z);
      q.castShadow = q.receiveShadow = true;
      scene.add(q);
      Ph.prop(q, h, kg, rd_);
    };
    const bx = new THREE.BoxGeometry(0.7, 0.7, 0.7),
      cy = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 20);
    for (const [x, y, z] of [
      [-4.6, 0.35, 9.4],
      [-3.8, 0.35, 9.5],
      [-4.2, 1.06, 9.4],
      [4.4, 0.35, 9.6],
      [24, 0.35, -11.5],
      [24.75, 0.35, -11.6],
      [24.3, 1.06, -11.5],
      [-15, 0.35, 35.6],
      [15, 0.35, 30.4],
      [15.8, 0.35, 30.5],
    ])
      add(bx, cr, x, y, z, { x: 0.35, y: 0.35, z: 0.35 }, 14);
    for (const [x, z] of [
      [9.4, 7.2],
      [10, 7.6],
      [30, 11.2],
      [30.7, 11.5],
      [-10.4, 47],
      [10.4, 19],
    ])
      add(cy, ba, x, 0.46, z, { x: 0.3, y: 0.45, z: 0.3 }, 18, true);
    $('#load').textContent = '';
  } catch (e) {
    console.error(e);
    $('#load').textContent = 'Physique Jolt indisponible ici : le jeu marche, sans corps désarticulés.';
  }
  window.ready = true;
  warm();
  // 3D calculée par le processeur : jouable seulement en léger, autant le dire
  const gl = rd.getContext(),
    inf = gl.getExtension('WEBGL_debug_renderer_info'),
    gpu = String(gl.getParameter(inf ? inf.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|basic render|llvmpipe|software/i.test(gpu)) {
    if (store.get('q', null) === null) setQ(0);
    $('#load').textContent = 'Ta carte graphique n’est pas utilisée, le jeu va ramer. Active l’accélération graphique dans les paramètres du navigateur, puis relance-le.'; // prettier-ignore
  }
  canvas.addEventListener('webglcontextlost', () => {
    lostT = setTimeout(() => {
      pause();
      $('#play').textContent = 'Relancer';
      $('#play').onclick = () => location.reload();
      $('#load').textContent = 'La carte graphique a décroché. Relance la page ; si ça revient, choisis Léger.';
    }, 2500);
  });
  canvas.addEventListener('webglcontextrestored', () => clearTimeout(lostT));
  LOB.boot();
  NET.init();
}
if (TEST)
  Object.assign(window, {
    G: {
      P,
      C,
      K,
      hit,
      bots,
      tick,
      render,
      get REEL() {
        return REEL;
      },
      rd,
      camera,
      run,
      gal,
      arena,
      drill,
      targets,
      setArena,
      panes,
      trace,
      shots,
      swap,
      setGal,
      botShot,
      hurt,
      HUD,
      hitBot,
      startDrill,
      cam,
      scene,
      comp: () => comp,
      set yaw(v) {
        yaw = v;
      },
      get yaw() {
        return yaw;
      },
      set pitch(v) {
        pitch = v;
      },
      get lastS() {
        return lastS;
      },
      get pitch() {
        return pitch;
      },
      m(a, b) {
        M0 = M0p = a;
        M2 = b;
      },
      play() {
        playing = started = true;
        $('#menu').hidden = true;
        document.body.classList.add('on');
      },
      tp,
      setQ,
      X,
      press,
      release,
      world,
      get map() {
        return map;
      },
      fpv,
      get scoped() {
        return scoped;
      },
      get pm() {
        return pm;
      },
      seq: () => seq,
      kit(k) {
        P.kit = kitOk(k);
        P.lw = P.kit[1];
        P.w = 0;
        setKit(pm, P.kit, P.lw);
        setGun(pm, WEAPONS[0]);
      },
      NET,
      LOB,
    },
  });
boot();
