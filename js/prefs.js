// Préférences du joueur : touches, viseur, tenue, façon de plonger. Gardées sur cet ordinateur, jamais des avantages de jeu.
// pat : 1 rayures, 2 écharpe, 3 pois, 4 dégradé
export const SKINS = [
  { n: 'Aqua', shell: '#2a9df4', sub: '#ffffff' },
  { n: 'Nuit', shell: '#2b3f9e', sub: '#9fd8ff', pat: 2 },
  { n: 'Soleil', shell: '#ffc21f', sub: '#ffffff' },
  { n: 'Berry', shell: '#e0409a', sub: '#ffffff', pat: 3 },
  { n: 'Menthe', shell: '#4fe0c0', sub: '#0e5f7a' },
  { n: 'Nuage', shell: '#ffffff', sub: '#8fd6f7' },
  { n: 'Lime', shell: '#a4e02a', sub: '#ffffff', pat: 2 },
  { n: 'Chrome', shell: '#dfeaf2', sub: '#1f6fd0', metal: 0.9 },
  { n: 'Zèbre', shell: '#ffffff', sub: '#26303c', pat: 1 },
  { n: 'Pastèque', shell: '#3fbf6a', sub: '#ff8fb0', pat: 1 },
  { n: 'Cosmo', shell: '#5a35d6', sub: '#4fe3ff', pat: 4 },
  { n: 'Vanille', shell: '#fff1cf', sub: '#b98cff', pat: 3 },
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
  ['Digit1', 'Pistolet'],
  ['Digit2', 'Arme longue 1'],
  ['Digit3', 'Arme longue 2'],
  ['WheelDown', 'Arme suivante'],
  ['WheelUp', 'Arme précédente'],
  ['KeyT', 'Lancer l’exercice'],
  ['KeyG', 'Prêt, en ligne'],
  ['Tab', 'Réglages, scores'],
];
const ALT = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD', ShiftRight: 'ShiftLeft' },
  NAME = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl', ControlRight: 'Ctrl droite', AltLeft: 'Alt', AltRight: 'Alt Gr', Tab: 'Tab', Enter: 'Entrée', Backspace: 'Retour', CapsLock: 'Verr. maj', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'Clic gauche', Mouse1: 'Clic molette', Mouse2: 'Clic droit', Mouse3: 'Souris 4', Mouse4: 'Souris 5', WheelUp: 'Molette haut', WheelDown: 'Molette bas' }, // prettier-ignore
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

const onMouse = (c) => /^(Mouse|Wheel)/.test(c);
export function createPrefs({ store, $, onSkin, onCross, onBind, preview }) {
  // deux cases par action, clavier et souris : les deux marchent en même temps, null = rien
  const bind = {},
    defaults = () => {
      for (const [c] of ACTS) bind[c] = onMouse(c) ? [null, c] : [c, null];
    };
  defaults();
  for (const [k, v] of Object.entries(store.get('bind', {}) || {})) {
    if (!bind[k]) continue;
    if (typeof v === 'string')
      bind[k] = onMouse(v) ? [null, v] : [v, null]; // ancien format, une seule case
    else if (Array.isArray(v)) bind[k] = [0, 1].map((n) => (typeof v[n] === 'string' ? v[n] : null));
  }
  let inv = {},
    az = /^fr\b(?!-CA)/i.test(navigator.language || ''),
    layout = null;
  const seen = store.get('lay', {}) || {}, // lettres réellement lues sur le clavier du joueur : marche aussi là où le navigateur ne donne pas sa disposition
    last = {}; // dernière commande utilisée pour chaque action : c'est elle que les rappels affichent
  const rebuild = () => {
    inv = {};
    for (const k in bind) for (const p of bind[k]) if (p) inv[p] = k;
  };
  rebuild();
  const name = (p) => {
    if (!p) return '—';
    if (NAME[p]) return NAME[p];
    if (/^Digit\d$/.test(p)) return p.slice(5); // en AZERTY la disposition donnerait « & é " »
    const l = seen[p] || layout?.get(p);
    if (l) return l.toUpperCase();
    if (p.startsWith('Key')) return (az && AZ[p]) || p.slice(3);
    if (p.startsWith('Mouse')) return 'Souris ' + (+p.slice(5) + 1);
    return p.replace('Numpad', 'Pavé ');
  };
  const X0 = (p) => inv[p] ?? ALT[p]; // action d'une commande physique
  const X = {
    cross: { ...CROSS, ...store.get('cross', {}) },
    skin: Math.max(0, Math.min(SKINS.length - 1, store.get('skin', 0) | 0)),
    dive: store.get('dive', 'move') === 'view' ? 'view' : 'move',
    autoCover: store.get('autoCover', true) !== false,
    aimToggle: !!store.get('aimToggle', false),
    plain: !!store.get('plain', false),
    hit: !!store.get('hit', false),
    // sensibilité en visant et à la lunette, en part de la sensibilité générale
    sAim: Math.max(0.05, Math.min(4, +store.get('sAim', 0.62) || 0.62)),
    sScope: Math.max(0.02, Math.min(3, +store.get('sScope', 0.24) || 0.24)),
    // touche physique -> action interne ; null si la touche a été réattribuée
    act: (c) => {
      const a = inv[c] ?? (ALT[c] && !inv[c] ? ALT[c] : bind[c] ? null : c);
      if (bind[a]) last[a] = c;
      return a;
    },
    key: (c) => {
      const b = bind[c];
      if (!b) return name(c);
      // la dernière utilisée, sinon celle que le joueur a choisie lui-même, sinon celle d'origine
      if (last[c] && X0(last[c]) === c) return name(last[c]);
      const p = b.find((q) => q && q !== c) || b.find((q) => q);
      return p ? name(p) : 'touche à régler';
    },
    // toutes les commandes de l'action, pour l'aide
    keys: (c) => bind[c].filter(Boolean).map(name).join(' ou ') || 'touche à régler',
  };
  navigator.keyboard
    ?.getLayoutMap?.()
    .then((m) => {
      layout = m;
      draw();
    })
    .catch(() => {});

  addEventListener(
    'keydown',
    (e) => {
      const l = e.key;
      if (!/^(Key|Semicolon|Comma|Period|Slash|Quote|Bracket|Backquote|Backslash|Minus|Equal|Intl)/.test(e.code)) return;
      if (!l || l.length !== 1 || l === ' ' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.shiftKey && l.toLowerCase() === l.toUpperCase()) return; // signe du haut de la touche, pas son nom
      if (name(e.code) === l.toUpperCase()) return;
      if (seen[e.code]) {
        for (const k in seen) delete seen[k]; // le clavier a changé de disposition : on réapprend
        layout = null;
      }
      seen[e.code] = l.toLowerCase();
      if (AZ[e.code]) az = AZ[e.code] === l.toUpperCase(); // une seule lettre suffit à reconnaître AZERTY ou QWERTY
      store.set('lay', seen);
      if (!wait) draw();
    },
    true,
  );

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
    b.append(el('span'), el('b', { textContent: 'Clavier' }), el('b', { textContent: 'Souris' }));
    for (const [c, n] of ACTS) {
      b.append(el('span', { textContent: n }));
      for (const s of [0, 1]) {
        const on = wait?.c === c && wait.s === s,
          k = el('button', { textContent: on ? (s ? 'Clique…' : 'Appuie…') : name(bind[c][s]) });
        k.classList.toggle('wait', on);
        k.setAttribute('aria-label', n + ', ' + (s ? 'souris' : 'clavier') + ' : ' + name(bind[c][s]));
        k.dataset.k = c;
        k.onclick = () => {
          if (skip) return (skip = false);
          wait = { c, s };
          keysBox();
        };
        b.append(k);
      }
    }
  };
  let skip = false; // le clic qui vient de servir à choisir « clic gauche » ne rouvre pas la case
  const save = () => {
    rebuild();
    store.set('bind', bind);
    draw();
  };
  // La commande choisie va dans sa colonne ; si une autre action l'avait, elle reçoit l'ancienne en échange.
  const setKey = (c, p) => {
    const s = onMouse(p) ? 1 : 0,
      other = inv[p];
    if (other && other !== c) bind[other][bind[other].indexOf(p)] = bind[c][s];
    bind[c][s] = p;
    save();
  };
  const grab = (code, e) => {
    if (!wait) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const { c, s } = wait;
    wait = null;
    if (code === 'Delete' || code === 'Backspace') {
      bind[c][s] = null;
      save();
    } else if (!code || code === 'Escape' || /^(F\d+|Meta)/.test(code)) keysBox();
    else setKey(c, code);
  };
  addEventListener('keydown', (e) => grab(e.code, e), true);
  addEventListener(
    'mousedown',
    (e) => {
      if (!wait) return;
      const cell = e.target.closest?.('#keys button');
      if (e.button === 0) {
        if (e.target.closest?.('button,input') && !cell?.classList.contains('wait')) return; // autre case ou autre bouton : clic normal
        if (wait.s === 0) return cell ? undefined : grab('', e); // case clavier : cliquer ailleurs annule
        skip = !!cell;
        setTimeout(() => (skip = false), 400);
      }
      grab('Mouse' + e.button, e);
    },
    true,
  );
  addEventListener('wheel', (e) => wait?.s === 1 && grab(e.deltaY > 0 ? 'WheelDown' : 'WheelUp', e), {
    capture: true,
    passive: false,
  });
  // boutons latéraux : pas de retour à la page précédente pendant le réglage
  for (const t of ['mouseup', 'auxclick']) addEventListener(t, (e) => e.button && !$('#set').hidden && e.preventDefault(), true);
  addEventListener('contextmenu', (e) => !$('#set').hidden && e.preventDefault());
  const help = () => {
    const k = X.key,
      K = X.keys,
      box = $('#help');
    box.textContent = '';
    for (const [a, t] of [
      [
        ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(k).join(['KeyW', 'KeyA', 'KeyS', 'KeyD'].every((c) => k(c).length < 2) ? '' : ' '),
        'Se déplacer, ' + k('ShiftLeft') + ' pour sprinter et franchir les murets en speed vault, dans toutes les directions',
      ],
      [
        K('Space'),
        'Shootdodge, par-dessus les couverts bas ; depuis un wallrun, prend de la hauteur. Maintenu : glissade et tir au sol, gauche ou droite pour rouler allongé ; relâché : debout',
      ],
      [K('KeyV'), 'Roulade dans la direction tenue ; juste avant le sol, réception sans perdre de vitesse'],
      [
        K('KeyE'),
        'Sauter, grimper ; avec ' +
          k('ShiftLeft') +
          ', montée rapide à une main qui finit à plat ventre, ' +
          k('KeyV') +
          ' pour en sortir en roulade ; en wallrun, se détacher, ou passer par-dessus en haut du mur',
      ],
      [
        K('KeyC'),
        'S’accroupir ; en sprint, glisser dans n’importe quelle direction, même en visant ; en haut d’un wallrun, monter à plat ventre ; en l’air, replier les jambes pour passer un obstacle, maintenu jusqu’au sol pour glisser',
      ],
      [
        K('Mouse2') + ', ' + K('Mouse0').toLowerCase(),
        'Viser, tirer ; à couvert sans viser, tir à l’aveugle par-dessus le muret ou au coin du mur',
      ],
      [K('KeyX'), 'Coup de crosse, mortel à bout de bras'],
      X.autoCover
        ? ['Vers un mur, ' + K('KeyZ'), 'Se mettre à couvert ; s’en éloigner ou sprinter pour sortir']
        : [K('KeyZ'), 'Se mettre à couvert contre un mur ; encore, s’éloigner ou sprinter pour sortir'],
      [K('KeyF'), 'Ralenti, la moitié de l’adrénaline. Encore ' + k('KeyF') + ' pour le couper'],
      [K('KeyQ'), 'Changer d’épaule'],
      [k('Digit1') + ' à ' + k('Digit3') + ', ' + k('KeyR'), 'Pistolet, armes longues 1 et 2, recharger'],
      [K('KeyT') + ', ' + K('Tab'), 'Lancer l’exercice, ouvrir les réglages'],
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
    for (const t of ['jeu', 'touches', 'viseur', 'tenue', 'armes']) $('#t-' + t).hidden = t !== tab;
    press('[data-dive]', (b) => b.dataset.dive === X.dive);
    press('[data-cov]', (b) => (b.dataset.cov === '1') === X.autoCover);
    press('[data-aim]', (b) => (b.dataset.aim === '1') === X.aimToggle);
    press('[data-plain]', (b) => (b.dataset.plain === '1') === X.plain);
    press('[data-hit]', (b) => (b.dataset.hit === '1') === X.hit);
    press('[data-st]', (b) => b.dataset.st === X.cross.st);
    press('[data-cf]', (b) => X.cross[b.dataset.cf]);
    press('#cols button', (b) => b.dataset.c === X.cross.col);
    press('#skins button', (b) => +b.dataset.i === X.skin);
    for (const k of ['len', 'th', 'gap']) $('#x-' + k).value = X.cross[k];
    $('#x-col').value = X.cross.col;
    onBind?.();
  }
  X.help = help;
  X.show = (on) => preview(on && (tab === 'tenue' || tab === 'armes'), tab);
  X.tab = (t) => {
    tab = t;
    draw();
  };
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
    flag('hit', 'hit', (v) => v === '1');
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
      defaults();
      wait = null;
      save();
    };
    SKINS.forEach((s, i) => {
      const b = el('button', {}, el('i'), el('i'), el('span', { textContent: s.n }));
      b.dataset.i = i;
      b.children[0].style.background = s.shell;
      b.children[1].style.background = s.sub;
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
