import { COVER } from './config.js';
// Préférences du joueur : touches, viseur, tenue, façon de plonger. Gardées sur cet ordinateur, jamais des avantages de jeu.
// sub : corps ; shell : haut ; boot : bottes ; pat : 1 rayures, 2 écharpe, 3 pois, 4 dégradé (en accent)
// o : 0 sweat à capuche, 1 doudoune, 2 maillot et short, 3 gilet ; g : 1 casque audio, 2 bonnet, 3 casquette, 4 bandeau, 5 crête
export const SKINS = [
  { n: 'Aqua', sub: '#2a9df4', shell: '#f1f5f9', boot: '#ffffff', accent: '#19c3e6', o: 0, g: 1 },
  { n: 'Nuit', sub: '#9fd8ff', shell: '#2b3f9e', boot: '#24347f', accent: '#ffd34d', o: 1, g: 2 },
  { n: 'Soleil', sub: '#ffc21f', shell: '#f1f5f9', boot: '#ffffff', accent: '#ff7a1a', o: 2, g: 4 },
  { n: 'Berry', sub: '#ff7cc0', shell: '#fff4fa', boot: '#ffffff', accent: '#e0409a', pat: 3, o: 0, g: 2 },
  { n: 'Menthe', sub: '#4fe0c0', shell: '#0e5f7a', boot: '#f3fffb', accent: '#c8fff0', o: 3, g: 5 },
  { n: 'Nuage', sub: '#ffffff', shell: '#8fd6f7', boot: '#ffffff', accent: '#4aa8f0', o: 1, g: 0 },
  { n: 'Lime', sub: '#a4e02a', shell: '#f1f5f9', boot: '#ffffff', accent: '#3fae12', o: 2, g: 3 },
  { n: 'Chrome', sub: '#dfeaf2', shell: '#1f6fd0', boot: '#26303c', accent: '#5fe3ff', metal: 0.9, o: 3, g: 1 },
  { n: 'Zèbre', sub: '#f4f7fa', shell: '#f1f5f9', boot: '#26303c', accent: '#26303c', pat: 1, o: 0, g: 3 },
  { n: 'Pastèque', sub: '#ff5d78', shell: '#3fbf6a', boot: '#ffffff', accent: '#c9f7b8', pat: 1, o: 2, g: 2 },
  { n: 'Cosmo', sub: '#4fe3ff', shell: '#5a35d6', boot: '#ffffff', accent: '#ff6ad0', pat: 4, o: 1, g: 1 },
  { n: 'Vanille', sub: '#fff1cf', shell: '#b98cff', boot: '#fffaf0', accent: '#ffb35c', o: 3, g: 4 },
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
  ...(COVER ? [['KeyZ', 'Se mettre à couvert']] : []),
  ['KeyF', 'Ralenti'],
  ['KeyQ', 'Changer d’épaule'],
  ['KeyB', 'Changer de vue'],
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
  return show;
}
export const CROSS = { st: 'croix', col: '#ffffff', len: 9, th: 2, gap: 5, dyn: true, dot: true, out: true };
const COLS = ['#ffffff', '#5dff8f', '#4fe3ff', '#ffe14d', '#ff5cc8', '#ff4b3a'];

const onMouse = (c) => /^(Mouse|Wheel)/.test(c);
// curseurs : valeur d'origine, mini, maxi, pas, unité ; interrupteurs : valeur d'origine. Le dernier champ dit sur quelle page ils sont.
const SLIDE = {
    fov: [70, 55, 95, 1, '°', 'image'],
    shake: [1, 0, 1.5, 0.05, '%', 'image'],
    cine: [1, 0, 1.5, 0.05, '%', 'image'],
    hud: [1, 0.75, 1.4, 0.05, '%', 'image'],
    res: [1, 0.5, 1.5, 0.05, '%', 'image'],
    vArm: [1, 0, 1.5, 0.05, '%', 'son'],
    vMov: [1, 0, 1.5, 0.05, '%', 'son'],
    vImp: [1, 0, 1.5, 0.05, '%', 'son'],
    vUi: [1, 0, 1.5, 0.05, '%', 'son'],
    vMus: [1, 0, 1.5, 0.05, '%', 'son'],
  },
  SWITCH = {
    nums: [true, 'jeu'],
    invY: [false, 'souris'],
    shadow: [true, 'image'],
    bloom: [true, 'image'],
    casque: [true, 'son'],
    autoQ: [true, 'image'],
    fps: [false, 'image'],
    calme: [false, 'image'],
    hints: [true, 'image'],
    moves: [false, 'image'],
  },
  TABS = { options: ['jeu', 'souris', 'touches', 'viseur', 'image', 'son'], equip: ['tenue', 'armes', 'caisses'] },
  groupOf = (t) => (TABS.equip.includes(t) ? 'equip' : 'options');
export function createPrefs({ store, $, onSkin, onCross, onBind, onOpt, onReset, preview }) {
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
    view: ['tps', 'ads', 'fps'].includes(store.get('view')) ? store.get('view') : 'tps',
    aimToggle: !!store.get('aimToggle', false),
    brute: store.get('brute', true) !== false, // souris sans l'accélération du système
    plain: !!store.get('plain', false),
    hit: !!store.get('hit', false),
    // sensibilité en visant et à la lunette, en part de la sensibilité générale
    sAim: Math.max(0.05, Math.min(4, +store.get('sAim', 0.62) || 0.62)),
    sScope: Math.max(0.02, Math.min(3, +store.get('sScope', 0.24) || 0.24)),
    ...Object.fromEntries(
      Object.entries(SLIDE).map(([k, [d, lo, hi]]) => {
        const v = store.get(k, d);
        return [k, typeof v === 'number' && v >= lo && v <= hi ? v : d];
      }),
    ),
    ...Object.fromEntries(Object.entries(SWITCH).map(([k, [d]]) => [k, !!store.get(k, d)])),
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
  let wait = null;
  const cur = { options: 'jeu', equip: 'tenue' }; // page ouverte dans chaque rubrique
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
  // Aide : touches du joueur, rangées par usage
  const help = () => {
    const box = $('#help'),
      G = [
        [
          'Se déplacer',
          [
            [['KeyW', 'KeyA', 'KeyS', 'KeyD'], 'Marcher'],
            ['ShiftLeft', 'Sprinter ; maintenu, franchir les murets en speed vault dans toutes les directions'],
            ['KeyE', 'Sauter, grimper'],
            ['KeyC', 'S’accroupir ; en sprint, glisser'],
            ['KeyV', 'Roulade ; juste avant le sol, réception sans perdre de vitesse'],
            ['Space', 'Shootdodge ; maintenu, glissade et tir au sol, gauche ou droite pour rouler allongé'],
          ],
        ],
        [
          'Combattre',
          [
            ['Mouse2', 'Viser'],
            ['Mouse0', 'Tirer'],
            ['KeyX', 'Coup de crosse, mortel à bout de bras'],
            ['KeyR', 'Recharger'],
            [['Digit1', 'Digit2', 'Digit3'], 'Pistolet, armes longues 1 et 2'],
            ['KeyQ', 'Changer d’épaule'],
            ['KeyF', 'Ralenti, contre la moitié de l’adrénaline ; encore pour le couper'],
          ],
        ],
        [
          'Parkour',
          [
            ['+ShiftLeft KeyE', 'Montée rapide à une main, sans casser ta course'],
            ['+KeyW KeyE', 'Saut maintenu en courant droit sur un grand mur : course verticale, jusqu’à un toit de 4,5 m. Lâché, tu retombes'],
            ['KeyE', 'En course verticale, lâche puis rappuie : repousser le mur en salto arrière, ou de côté avec gauche / droite'],
            ['KeyE', 'Barre d’angle rouge : saute vers elle, tu l’attrapes et tu pivotes tout seul autour de l’angle ; la même touche une fois tourné vers la sortie pour te propulser'],
            ['KeyE', 'Vers une barre orange : saute, tu l’attrapes tout seul et elle te lance. Jambes repliées, tu passes sans la prendre'],
            ['KeyE', 'Devant une fenêtre : passer par l’ouverture, le pied casse la vitre'],
            ['KeyV', 'Pendant une montée rapide : en sortir en roulade'],
            ['KeyE', 'En wallrun : se détacher, ou passer par-dessus en haut du mur'],
            ['KeyC', 'En haut d’un wallrun : montée rapide'],
            ['+Mouse2 KeyE', 'En attrapant un rebord : rester suspendu et tirer d’une main, au pistolet'],
            ['KeyC', 'Accroupi au bord d’un toit : avancer dans le vide pour se suspendre'],
            ['KeyC', 'En l’air : replier les jambes pour passer un obstacle'],
            ['Space', 'En wallrun : plonger en prenant de la hauteur'],
          ],
        ],
        [
          'Figures',
          [
            ['+KeyS KeyE', 'Face à un mur : salto arrière en s’appuyant dessus'],
            ['+KeyW Space', 'Droit dans un mur : rebond plongé, en arrière et en hauteur'],
            ['KeyV', 'Haut en l’air : salto dans la direction tenue. Trop près du sol, la réception est ratée'],
            ['KeyE', 'Pendant un franchissement : impulsion, de quoi attraper un toit'],
            ['KeyC', 'Pendant un franchissement : vault 360'],
            ['KeyX', 'En l’air : coup de pied sauté, aussi mortel que la crosse. Dans le vide, on retombe mal'],
            ['Space', 'Dans la deuxième moitié d’un salto : enchaîner en shootdodge'],
            ['ShiftLeft', 'Lancé sur une fenêtre : la vitre casse d’un coup de pied, jambes devant. Tête la première : shootdodge'],
          ],
        ],
        ...(COVER
          ? [
        [
          'À couvert',
          [
            ['KeyZ', X.autoCover ? 'Se coller au mur ; avancer contre lui suffit aussi' : 'Se coller au mur'],
            ['Mouse2', 'Sortir pour viser, relâcher pour rentrer'],
            ['Mouse0', 'Sans viser : tir à l’aveugle, par-dessus ou au coin'],
            ['ShiftLeft', 'Quitter le couvert en sprintant'],
          ],
        ],
            ]
          : [
              [
                'S’abriter',
                [
                  ['KeyC', 'S’accroupir. Aucune touche de couverture : tu bouges librement, le corps s’adapte au décor'],
                  ['Mouse0', 'Sans viser, derrière un mur ou un muret : tir à l’aveuglette. Seul le bras sort, mais c’est peu précis'],
                  ['Mouse2', 'Derrière un muret : il dépasse juste ce qu’il faut, relâcher le recache'],
                  ['Mouse2', 'Près d’un angle : il se penche du côté libre'],
                  ['KeyR', 'Recharger le recache, même en visant'],
                ],
              ],
            ]),
        [
          'Partie',
          [
            ['KeyT', 'Lancer l’exercice de la zone'],
            ['KeyG', 'Se dire prêt, en ligne'],
            ['Tab', 'Scores en ligne ; réglages avancés en solo'],
          ],
        ],
      ];
    const caps = (c) => {
      const L = [];
      const add = (t, sep) => (L.length && sep && L.push(sep), L.push(el('kbd', { textContent: t })));
      if (Array.isArray(c)) for (const q of c) add(X.key(q));
      else if (c[0] === '+') for (const q of c.slice(1).split(' ')) add(X.key(q), '+');
      else for (const q of X.keys(c).split(' ou ')) add(q, 'ou');
      return L;
    };
    box.textContent = '';
    for (const [t, L] of G) {
      const dl = el('dl', { className: 'kb' });
      for (const [c, d] of L) dl.append(el('dt', {}, ...caps(c)), el('dd', { textContent: d }));
      box.append(el('div', { className: 'pane' }, el('h3', { textContent: t }), dl));
    }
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
    press('[data-tab]', (b) => b.dataset.tab === cur[groupOf(b.dataset.tab)]);
    for (const g in TABS) for (const t of TABS[g]) $('#t-' + t).hidden = t !== cur[g];
    for (const k in SLIDE) {
      const i = $('[data-o=' + k + ']'),
        u = SLIDE[k][4];
      i.value = X[k];
      i.nextElementSibling.textContent = u === '%' ? Math.round(X[k] * 100) + ' %' : X[k] + u;
    }
    for (const k in SWITCH) $('[data-sw=' + k + ']').setAttribute('aria-checked', X[k]);
    press('[data-dive]', (b) => b.dataset.dive === X.dive);
    press('[data-view]', (b) => b.dataset.view === X.view);
    $('[data-cov]').closest('.o').hidden = !COVER;
    press('[data-cov]', (b) => (b.dataset.cov === '1') === X.autoCover);
    press('[data-brute]', (b) => (b.dataset.brute === '1') === X.brute);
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
  X.show = (on) => preview(on, cur.equip);
  X.tab = (t) => {
    cur[groupOf(t)] = t;
    wait = null;
    draw();
    $('#mbox').scrollTop = 0;
    if (groupOf(t) === 'equip') X.show(true);
  };
  const put = (k, v) => {
    X[k] = v;
    store.set(k, v);
    onOpt(k);
  };
  X.boot = () => {
    document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => X.tab(b.dataset.tab)));
    for (const k in SLIDE) {
      const i = $('[data-o=' + k + ']'),
        [, min, max, step] = SLIDE[k];
      Object.assign(i, { min, max, step });
      i.oninput = () => (put(k, +i.value), draw());
    }
    for (const k in SWITCH) $('[data-sw=' + k + ']').onclick = () => (put(k, !X[k]), draw());
    document.querySelectorAll('[data-reset]').forEach(
      (b) =>
        (b.onclick = () => {
          const t = b.dataset.reset;
          for (const k in SLIDE) if (SLIDE[k][5] === t) put(k, SLIDE[k][0]);
          for (const k in SWITCH) if (SWITCH[k][1] === t) put(k, SWITCH[k][0]);
          const D = t === 'jeu' ? { dive: 'move', view: 'tps', autoCover: true, plain: false, hit: false } : t === 'souris' ? { aimToggle: false, brute: true, sAim: 0.62, sScope: 0.24 } : {}; // prettier-ignore
          for (const k in D) store.set(k, (X[k] = D[k]));
          if (t === 'jeu') onSkin(false);
          onReset(t);
          showAim();
          showScope();
          draw();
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
    flag('view', 'view', (v) => v);
    X.setView = (v) => (store.set('view', (X.view = v)), draw());
    flag('cov', 'autoCover', (v) => v === '1');
    flag('aim', 'aimToggle', (v) => v === '1');
    flag('brute', 'brute', (v) => v === '1');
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
    const showAim = sensRow(
      'sAim',
      0.05,
      4,
      100,
      0,
      () => X.sAim,
      (v) => store.set('sAim', (X.sAim = v)),
    );
    const showScope = sensRow(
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
      const b = el('button', {}, el('i'), el('i'), el('i'), el('span', { textContent: s.n }));
      b.dataset.i = i;
      b.children[0].style.background = s.shell;
      b.children[1].style.background = s.sub;
      b.children[2].style.background = s.accent;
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
