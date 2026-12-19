// Préférences du joueur : touches, viseur, tenue, façon de plonger. Gardées sur cet ordinateur, jamais des avantages de jeu.
export const SKINS = [
  { n: 'Détective', shell: '#c9c1b2', coat: '#33241d' },
  { n: 'Nuit', shell: '#4a4e59', coat: '#15171c', head: 'chapeau', hc: '#15171c' },
  { n: 'Docker', shell: '#d8d2c4', coat: '#d39a26', head: 'bonnet', hc: '#3a4a5c' },
  { n: 'Rubis', shell: '#e6dccf', coat: '#7a1f2b', head: 'beret', hc: '#2a1a1c' },
  { n: 'Désert', shell: '#c7ab7c', head: 'casquette', hc: '#8d7348' },
  { n: 'Polaire', shell: '#f1f4f6', coat: '#a9b8c4', head: 'capuche', hc: '#a9b8c4' },
  { n: 'Jungle', shell: '#5c6b45', head: 'bandana', hc: '#2f3a24' },
  { n: 'Chrome', shell: '#c3ccd3', metal: 0.85, head: 'crete', hc: '#e2502f' },
];
// [code interne (clavier américain), action]
export const ACTS = [
  ['KeyW', 'Avancer'],
  ['KeyS', 'Reculer'],
  ['KeyA', 'Aller à gauche'],
  ['KeyD', 'Aller à droite'],
  ['ShiftLeft', 'Sprinter'],
  ['Space', 'Shootdodge'],
  ['KeyV', 'Roulade'],
  ['KeyE', 'Sauter, grimper'],
  ['KeyC', 'S’accroupir, glisser'],
  ['KeyZ', 'Se mettre à couvert'],
  ['KeyF', 'Ralenti'],
  ['KeyQ', 'Changer d’épaule'],
  ['Mouse0', 'Tirer'],
  ['Mouse2', 'Viser'],
  ['KeyX', 'Coup de crosse'],
  ['KeyR', 'Recharger'],
  ['Digit1', 'Pistolets'],
  ['Digit2', 'Fusil d’assaut'],
  ['Digit3', 'Fusil à pompe'],
  ['Digit4', 'Fusil à verrou'],
  ['KeyT', 'Lancer l’exercice'],
  ['KeyG', 'Prêt, en ligne'],
  ['Tab', 'Réglages, scores'],
];
const ALT = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD', ShiftRight: 'ShiftLeft' },
  NAME = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl', ControlRight: 'Ctrl droite', AltLeft: 'Alt', AltRight: 'Alt Gr', Tab: 'Tab', Enter: 'Entrée', Backspace: 'Retour', CapsLock: 'Verr. maj', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'Clic gauche', Mouse1: 'Clic molette', Mouse2: 'Clic droit', Mouse3: 'Souris 4', Mouse4: 'Souris 5' }, // prettier-ignore
  AZ = { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M' };
/* Sensibilité : un curseur progressif (fin dans les petites valeurs) et une case où taper la valeur exacte.
   k : facteur d'affichage (100 pour un pourcentage), d : décimales. */
export function sensRow(id, lo, hi, k, d, get, set) {
  const R = [...document.querySelectorAll('[data-sr="' + id + '"]')],
    N = [...document.querySelectorAll('[data-sn="' + id + '"]')],
    show = () => {
      const v = get();
      for (const r of R) r.value = Math.log(v / lo) / Math.log(hi / lo);
      for (const n of N) if (n !== document.activeElement) n.value = +(v * k).toFixed(d);
    },
    put = (v) => {
      if (!(v > 0)) return;
      set(+Math.max(lo, Math.min(hi, v)).toFixed(4));
      show();
    };
  for (const r of R) {
    Object.assign(r, { min: 0, max: 1, step: 0.001 });
    r.oninput = () => put(lo * (hi / lo) ** +r.value);
  }
  for (const n of N) {
    Object.assign(n, { min: lo * k, max: hi * k, step: 10 ** -d });
    n.oninput = () => put(+n.value / k);
    n.onblur = show;
  }
  show();
}
export const CROSS = { st: 'croix', col: '#ffffff', len: 9, th: 2, gap: 5, dyn: true, dot: true, out: true };
const COLS = ['#ffffff', '#5dff8f', '#4fe3ff', '#ffe14d', '#ff5cc8', '#ff4b3a'];

export function createPrefs({ store, $, onSkin, onCross, onBind, preview }) {
  const bind = Object.fromEntries(ACTS.map(([c]) => [c, c]));
  for (const [k, v] of Object.entries(store.get('bind', {}))) if (bind[k] && typeof v === 'string') bind[k] = v;
  let inv = {},
    az = /^fr\b(?!-CA)/i.test(navigator.language || ''),
    layout = null;
  const rebuild = () => {
    inv = {};
    for (const k in bind) inv[bind[k]] = k;
  };
  rebuild();
  const X = {
    cross: { ...CROSS, ...store.get('cross', {}) },
    skin: Math.max(0, Math.min(SKINS.length - 1, store.get('skin', 0) | 0)),
    dive: store.get('dive', 'move') === 'view' ? 'view' : 'move',
    autoCover: store.get('autoCover', true) !== false,
    aimToggle: !!store.get('aimToggle', false),
    plain: !!store.get('plain', false),
    // sensibilité en visant et à la lunette, en part de la sensibilité générale
    sAim: Math.max(0.05, Math.min(4, +store.get('sAim', 0.62) || 0.62)),
    sScope: Math.max(0.02, Math.min(3, +store.get('sScope', 0.24) || 0.24)),
    // touche physique -> action interne ; null si la touche a été réattribuée
    act: (c) => inv[c] ?? (ALT[c] && !inv[c] ? ALT[c] : bind[c] ? null : c),
    key(c) {
      const p = bind[c] || c;
      if (NAME[p]) return NAME[p];
      const l = layout?.get(p);
      if (l) return l.toUpperCase();
      if (p.startsWith('Key')) return (az && AZ[p]) || p.slice(3);
      if (p.startsWith('Digit')) return p.slice(5);
      return p.replace('Numpad', 'Pavé ');
    },
  };
  navigator.keyboard
    ?.getLayoutMap?.()
    .then((m) => {
      layout = m;
      draw();
    })
    .catch(() => {});

  // ---------- écran Options ----------
  let wait = null,
    tab = 'jeu';
  const el = (t, o = {}, ...k) => {
    const e = Object.assign(document.createElement(t), o);
    e.append(...k);
    return e;
  };
  const keysBox = () => {
    const b = $('#keys');
    b.textContent = '';
    for (const [c, n] of ACTS) {
      const k = el('button', { textContent: wait === c ? 'Appuie…' : X.key(c) });
      k.classList.toggle('wait', wait === c);
      k.setAttribute('aria-label', n + ' : ' + X.key(c));
      k.onclick = () => {
        wait = wait === c ? null : c;
        keysBox();
      };
      b.append(el('span', { textContent: n }), k);
    }
  };
  const setKey = (c, p) => {
    const other = inv[p];
    if (other && other !== c) bind[other] = bind[c]; // la touche prise passe à l'autre action
    bind[c] = p;
    rebuild();
    const ch = {};
    for (const k in bind) if (bind[k] !== k) ch[k] = bind[k];
    store.set('bind', ch);
    draw();
  };
  const grab = (code, e) => {
    if (!wait) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const c = wait;
    wait = null;
    if (code === 'Escape' || /^(F\d+|Meta)/.test(code)) keysBox();
    else setKey(c, code);
  };
  addEventListener('keydown', (e) => grab(e.code, e), true);
  addEventListener('mousedown', (e) => wait && !e.target.closest('#keys button,#tabs') && grab('Mouse' + e.button, e), true);
  addEventListener('contextmenu', (e) => !$('#set').hidden && e.preventDefault());
  const help = () => {
    const k = X.key,
      box = $('#help');
    box.textContent = '';
    for (const [a, t] of [
      [k('KeyW') + k('KeyA') + k('KeyS') + k('KeyD'), 'Se déplacer, ' + k('ShiftLeft') + ' pour sprinter'],
      [k('Space'), 'Shootdodge, par-dessus les couverts bas. Maintenu : glissade et tir au sol ; relâché : debout'],
      [k('KeyV'), 'Roulade dans la direction tenue ; au sol, gauche ou droite pour rouler allongé'],
      [k('KeyE'), 'Sauter, grimper, se détacher d’un mur'],
      [k('KeyC'), X.autoCover ? 'S’accroupir ; en sprint, glisser ou entrer en couvert' : 'S’accroupir ; en sprint, glisser'],
      [k('Mouse2') + ', ' + k('Mouse0').toLowerCase(), 'Viser, tirer ; au couvert bas sans viser, tir à l’aveugle'],
      [k('KeyX'), 'Coup de crosse, mortel à bout de bras'],
      X.autoCover
        ? ['Vers un mur, ' + k('KeyZ'), 'Se mettre à couvert ; s’en éloigner ou sprinter pour sortir']
        : [k('KeyZ'), 'Se mettre à couvert contre un mur ; encore, s’éloigner ou sprinter pour sortir'],
      [k('KeyF'), 'Ralenti, la moitié de l’adrénaline. Encore ' + k('KeyF') + ' pour le couper'],
      [k('KeyQ'), 'Changer d’épaule'],
      [k('Digit1') + ' à ' + k('Digit4') + ', ' + k('KeyR'), 'Choisir l’arme, recharger'],
      [k('KeyT') + ', ' + k('Tab'), 'Lancer l’exercice, ouvrir les réglages'],
    ])
      box.append(el('dt', { textContent: a }), el('dd', { textContent: t }));
  };
  const cross = () => {
    const c = X.cross;
    for (const e of [$('#cross'), $('#crossp')]) {
      e.className = 'cr ' + c.st + (c.dot ? ' dot' : '') + (c.out ? ' out' : '');
      e.style.setProperty('--c', c.col);
      e.style.setProperty('--l', c.len + 'px');
      e.style.setProperty('--t', c.th + 'px');
    }
    $('#crossp').style.setProperty('--g', c.gap + 'px');
    onCross?.();
  };
  const saveCross = () => {
    store.set('cross', X.cross);
    draw();
  };
  const press = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', f(b)));
  function draw() {
    keysBox();
    help();
    cross();
    press('[data-tab]', (b) => b.dataset.tab === tab);
    for (const t of ['jeu', 'touches', 'viseur', 'tenue']) $('#t-' + t).hidden = t !== tab;
    press('[data-dive]', (b) => b.dataset.dive === X.dive);
    press('[data-cov]', (b) => (b.dataset.cov === '1') === X.autoCover);
    press('[data-aim]', (b) => (b.dataset.aim === '1') === X.aimToggle);
    press('[data-plain]', (b) => (b.dataset.plain === '1') === X.plain);
    press('[data-st]', (b) => b.dataset.st === X.cross.st);
    press('[data-cf]', (b) => X.cross[b.dataset.cf]);
    press('#cols button', (b) => b.dataset.c === X.cross.col);
    press('#skins button', (b) => +b.dataset.i === X.skin);
    for (const k of ['len', 'th', 'gap']) $('#x-' + k).value = X.cross[k];
    $('#x-col').value = X.cross.col;
    onBind?.();
  }
  X.show = (on) => preview(on && tab === 'tenue');
  X.boot = () => {
    document.querySelectorAll('[data-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.tab;
          wait = null;
          draw();
          X.show(true);
        }),
    );
    const flag = (attr, key, val) =>
      document.querySelectorAll('[data-' + attr + ']').forEach(
        (b) =>
          (b.onclick = () => {
            X[key] = val(b.dataset[attr]);
            store.set(key, X[key]);
            draw();
            if (key === 'plain') onSkin(false);
          }),
      );
    flag('dive', 'dive', (v) => v);
    flag('cov', 'autoCover', (v) => v === '1');
    flag('aim', 'aimToggle', (v) => v === '1');
    flag('plain', 'plain', (v) => v === '1');
    document.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => ((X.cross.st = b.dataset.st), saveCross())));
    document.querySelectorAll('[data-cf]').forEach((b) => (b.onclick = () => ((X.cross[b.dataset.cf] = !X.cross[b.dataset.cf]), saveCross()))); // prettier-ignore
    for (const c of COLS) {
      const b = el('button', { title: c });
      b.dataset.c = c;
      b.style.background = c;
      b.setAttribute('aria-label', 'Couleur ' + c);
      b.onclick = () => ((X.cross.col = c), saveCross());
      $('#cols').append(b);
    }
    $('#x-col').oninput = (e) => ((X.cross.col = e.target.value), saveCross());
    for (const k of ['len', 'th', 'gap']) $('#x-' + k).oninput = (e) => ((X.cross[k] = +e.target.value), saveCross());
    sensRow(
      'sAim',
      0.05,
      4,
      100,
      0,
      () => X.sAim,
      (v) => store.set('sAim', (X.sAim = v)),
    );
    sensRow(
      'sScope',
      0.02,
      3,
      100,
      0,
      () => X.sScope,
      (v) => store.set('sScope', (X.sScope = v)),
    );
    $('#x-reset').onclick = () => ((X.cross = { ...CROSS }), saveCross());
    $('#k-reset').onclick = () => {
      for (const k in bind) bind[k] = k;
      rebuild();
      store.set('bind', {});
      draw();
    };
    SKINS.forEach((s, i) => {
      const b = el('button', {}, el('i'), el('i'), el('span', { textContent: s.n }));
      b.dataset.i = i;
      b.children[0].style.background = s.coat || s.shell;
      b.children[1].style.background = s.coat ? s.shell : s.hc || s.shell;
      b.onclick = () => {
        X.skin = i;
        store.set('skin', i);
        draw();
        onSkin(true);
      };
      $('#skins').append(b);
    });
    draw();
  };
  return X;
}
