/* Affichage de jeu. Trois principes :
   - ce qui se joue à la seconde (ralenti, dernières balles, rechargement, coup reçu) est autour du viseur ;
   - ce qu'on consulte (vie, adrénaline, armes) est dans les deux coins du bas, lisible d'un coup d'œil, sans texte ;
   - un message n'apparaît que s'il demande une action.
   L'adrénaline se lit en bulles : une bulle pleine paie un shootdodge, deux paient le ralenti à la demande. */
const NS = 'http://www.w3.org/2000/svg';
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x != null) e.textContent = x;
  return e;
};
const svg = (t, a = {}, p) => {
  const e = document.createElementNS(NS, t);
  for (const k in a) e.setAttribute(k, a[k]);
  p?.append(e);
  return e;
};
// arc de cercle, angles en degrés, 0 en haut, sens des aiguilles
const arc = (r, a, b) => {
  const q = (d) => [r * Math.sin((d * Math.PI) / 180), -r * Math.cos((d * Math.PI) / 180)].map((v) => v.toFixed(2)).join(' ');
  return `M${q(a)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${q(b)}`;
};
const HEAD = 'M8 1a6 6 0 0 0-6 6c0 2.3 1 3.6 2 4.4V14h2v-1.6h1V14h2v-1.6h1V14h2v-2.6c1-.8 2-2.1 2-4.4a6 6 0 0 0-6-6ZM5.6 9A1.5 1.5 0 1 1 5.6 6a1.5 1.5 0 0 1 0 3Zm4.8 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z';
const headIcon = () => {
  const s = svg('svg', { viewBox: '0 0 16 15', class: 'hs', 'aria-label': 'tête' });
  svg('path', { d: HEAD }, s);
  return s;
};

export function createHud($, { key, weapons }) {
  const H = {},
    was = new Map(); // n'écrit dans la page que ce qui a changé
  const set = (e, k, v) => {
    let m = was.get(e);
    if (!m) was.set(e, (m = {}));
    if (m[k] === v) return false;
    m[k] = v;
    return true;
  };
  const txt = (e, v) => set(e, 't', v) && (e.textContent = v);
  const cls = (e, c, on) => set(e, 'c' + c, !!on) && e.classList.toggle(c, !!on);
  const sty = (e, p, v) => set(e, 's' + p, v) && e.style.setProperty(p, v);
  const hide = (e, on) => set(e, 'h', !!on) && (e.hidden = !!on);

  // ---------- bas gauche : vie, élan, adrénaline ----------
  const vit = $('#vit'),
    hpN = el('b', 'hpn', '100'),
    hpB = el('div', 'hpb'),
    ghost = el('i', 'gh'),
    fill = el('i', 'fi'),
    flow = el('i', 'fw'),
    bub = el('div', 'bub'),
    B = [0, 1, 2, 3].map(() => {
      const b = el('i');
      b.append(el('s'));
      bub.append(b);
      return b;
    });
  hpB.append(ghost, fill);
  const line = el('div', 'hpl');
  line.append(hpN, hpB);
  vit.replaceChildren(flow, line, bub);
  vit.setAttribute('role', 'img');
  let gh = 100,
    ghT = 0,
    lastHp = 100,
    calmT = 0;
  H.vit = ({ hp, adr, on, flow: fl, dt }) => {
    const v = Math.max(0, Math.ceil(hp));
    if (hp < lastHp - 0.5) ghT = 0.45;
    if (hp > lastHp + 4) pop(hpN, 'heal');
    lastHp = hp;
    ghT -= dt;
    if (hp >= gh) gh = hp;
    else if (ghT <= 0) gh = Math.max(hp, gh - dt * 90);
    txt(hpN, String(v));
    sty(fill, 'width', hp.toFixed(1) + '%');
    sty(ghost, 'width', gh.toFixed(1) + '%');
    cls(vit, 'low', hp < 35);
    sty(flow, 'width', (fl * 100).toFixed(0) + '%');
    hide(bub, !on);
    if (on)
      B.forEach((b, i) => {
        const u = Math.max(0, Math.min(1, adr / 25 - i));
        sty(b, '--u', u.toFixed(2));
        if (set(b, 'full', u >= 1)) {
          b.classList.toggle('full', u >= 1);
          if (u >= 1) pop(b, 'pop');
        }
      });
    calmT = hp < 99 || adr < 99.5 ? 0 : calmT + dt;
    cls(vit, 'calm', calmT > 3);
  };
  const pop = (e, c) => {
    e.classList.remove(c);
    void e.offsetWidth;
    e.classList.add(c);
  };

  // ---------- bas droite : armes ----------
  const am = $('#ammo'),
    main = el('div', 'mainw'),
    sil = el('i', 'sil'),
    n = el('b', 'cnt', '30'),
    cap = el('span', 'cap'),
    tick = el('div', 'tick'),
    rest = el('div', 'rest'),
    name = el('div', 'wname'),
    R = [0, 1, 2].map(() => {
      const r = el('div'),
        k = el('kbd'),
        s = el('i', 'sil'),
        c = el('b');
      r.append(k, s, c);
      rest.append(r);
      return { r, k, s, c };
    });
  const num = el('div', 'num');
  num.append(n, cap);
  main.append(sil, num);
  am.replaceChildren(rest, name, main, tick);
  const mask = {}; // silhouettes dessinées à partir des vrais modèles
  H.sil = (id, url) => {
    mask[id] = url;
    for (const e of document.querySelectorAll(`[data-g="${id}"]`)) e.style.setProperty('--m', `url(${url})`);
  };
  const gun = (e, id) => {
    if (!set(e, 'g', id)) return;
    e.dataset.g = id;
    if (mask[id]) e.style.setProperty('--m', `url(${mask[id]})`);
  };
  let nameT = 0,
    curW = -1,
    lastN = -1;
  H.arm = ({ kit, w, ammo, rel, dt }) => {
    const W = weapons[w],
      a = ammo[w];
    if (w !== curW) {
      curW = w;
      nameT = 1.8;
      gun(sil, W.id);
      txt(name, W.name);
      txt(cap, W.single ? '' : String(W.mag));
      pop(main, 'swp');
      tick.replaceChildren(...Array.from({ length: W.mag }, () => el('i')));
      tick.className = 'tick ' + W.id;
      lastN = -1;
    }
    nameT -= dt;
    cls(name, 'v', nameT > 0);
    txt(n, rel > 0 ? '–' : String(a));
    cls(am, 'dry', rel <= 0 && a <= Math.max(1, W.mag * 0.25) && !W.single);
    cls(am, 'rel', rel > 0);
    const shown = rel > 0 ? Math.floor((1 - rel) * W.mag) : a;
    if (shown !== lastN) {
      lastN = shown;
      for (let i = 0; i < tick.children.length; i++) tick.children[i].className = i < shown ? 'f1' : '';
    }
    kit.forEach((q, i) => {
      const o = R[i];
      gun(o.s, weapons[q].id);
      txt(o.k, key('Digit' + (i + 1)));
      txt(o.c, String(ammo[q]));
      cls(o.r, 'a', q === w);
      cls(o.r, 'z', ammo[q] <= 0);
    });
  };

  // ---------- autour du viseur ----------
  const ret = svg('svg', { id: 'ret', viewBox: '-240 -240 480 480', 'aria-hidden': 'true' });
  $('#cross').after(ret);
  const RB = 58,
    tr = svg('path', { d: arc(RB, 222, 318), class: 'tr' }, ret),
    bt = svg('path', { d: arc(RB, 222, 318), class: 'bt', pathLength: 100, 'stroke-dasharray': '100 200' }, ret),
    hits = [0, 1, 2, 3].map(() => ({ e: svg('path', { class: 'hit' }, ret), t: 0, a: 0 })),
    few = el('b', '', '');
  few.id = 'few';
  ret.after(few);
  let hi = 0;
  const mixR = (d) => Math.max(0.3, 0.44 - d * 0.002); // plus le coup est fort, plus le croissant est épais
  /* Coup reçu : un croissant du côté du tireur, plus large si le coup est fort. Quatre au plus à la fois. */
  H.hit = (a, d) => {
    let o = hits.find((h) => h.t > 0.35 && Math.abs(Math.atan2(Math.sin(h.a - a), Math.cos(h.a - a))) < 0.3);
    if (!o) o = hits[(hi = (hi + 1) % 4)];
    o.a = a;
    o.t = 1.15;
    const s = Math.min(27, 12 + d * 0.22),
      R2 = 168 * mixR(d),
      a0 = arc(168, -s, s),
      p0 = a0.slice(1, a0.indexOf('A'));
    o.e.setAttribute('d', `${a0}A${R2.toFixed(1)} ${R2.toFixed(1)} 0 0 0 ${p0}Z`);
  };
  H.ret = ({ on, btU, caught, few: k, yaw, dt }) => {
    cls(ret, 'off', !on);
    const b = on && (btU > 0 || caught);
    cls(ret, 'slow', b);
    cls(ret, 'caught', caught);
    if (b) sty(bt, 'stroke-dasharray', `${(caught ? 100 : btU * 100).toFixed(1)} 200`);
    txt(few, on && k != null ? String(k) : '');
    for (const h of hits) {
      if (h.t <= 0) continue;
      h.t -= dt;
      h.e.setAttribute('transform', `rotate(${((-(h.a - yaw) * 180) / Math.PI).toFixed(1)})`);
      h.e.style.opacity = Math.max(0, Math.min(1, h.t * 1.8));
    }
  };

  // ---------- style : ce que je viens de réussir, juste sous le viseur ----------
  const sty_ = $('#style'),
    cb = el('div', 'cb'),
    cbN = el('b'),
    cbS = svg('svg', { viewBox: '-26 -26 52 52' }),
    list = el('div', 'lst');
  svg('circle', { r: 22, class: 'tr' }, cbS);
  const cbR = svg('circle', { r: 22, class: 'on', pathLength: 100, 'stroke-dasharray': '100 200', transform: 'rotate(-90)' }, cbS);
  cb.append(cbS, cbN);
  sty_.replaceChildren(cb, list);
  cb.hidden = true;
  H.combo = (k, t) => {
    const on = k > 1 && t > 0;
    hide(cb, !on);
    if (!on) return;
    if (set(cbN, 't', '×' + k)) {
      cbN.textContent = '×' + k;
      pop(cb, 'pop');
    }
    sty(cbR, 'stroke-dasharray', `${(t * 100).toFixed(0)} 200`);
  };
  const push = (box, e, max, ms) => {
    box.prepend(e);
    while (box.children.length > max) box.lastChild.remove();
    setTimeout(() => e.classList.add('bye'), ms - 250);
    setTimeout(() => e.remove(), ms);
  };
  H.style = (t, { head, fig, c = '' } = {}) => {
    const d = el('div', c + (fig ? ' fig' : ''));
    if (head) d.append(headIcon());
    d.append(el('span', '', t));
    if (fig) d.append(el('em', '', fig));
    push(list, d, 4, 2400);
  };
  H.coin = (g) => {
    const d = el('div', 'coin');
    d.append(el('i'), el('span', '', '+' + g));
    push(list, d, 4, 1700);
  };

  // ---------- haut droite : journal des éliminations ----------
  H.kill = ({ by, victim, foeBy, foeVictim, me, head, w }) => {
    const d = el('div', 'k' + (me ? ' me' : ''));
    if (by) d.append(el('span', foeBy ? 'foe' : 'ally', by));
    const s = el('i', 'sil');
    if (weapons[w]) {
      s.dataset.g = weapons[w].id;
      if (mask[weapons[w].id]) s.style.setProperty('--m', `url(${mask[weapons[w].id]})`);
      d.append(s);
    }
    if (head) d.append(headIcon());
    d.append(el('span', foeVictim ? 'foe' : 'ally', victim));
    push($('#feed'), d, 5, 5000);
  };
  H.note = (t, c) => push($('#feed'), el('div', 'n ' + c, t), 5, 3400);

  // ---------- haut centre : score et joueurs encore debout ----------
  const top = $('#clock'),
    side = (c) => {
      const o = { p: el('div', 'pips'), n: el('b', 'sc') };
      o.box = el('div', 'side ' + c);
      o.box.append(...(c === 'ally' ? [o.p, o.n] : [o.n, o.p]));
      return o;
    },
    A = side('ally'),
    F = side('foe'),
    mid = el('div', 'mid'),
    tm = el('b'),
    ph = el('small');
  mid.append(tm, ph);
  top.replaceChildren(A.box, mid, F.box);
  const pips = (o, L) => {
    const s = L.map((q) => (q.dead ? 'x' : 'o') + (q.me ? 'm' : '')).join();
    if (!set(o.p, 'p', s)) return;
    o.p.replaceChildren(...L.map((q) => el('i', (q.dead ? 'x' : '') + (q.me ? ' me' : ''))));
  };
  H.top = (d) => {
    hide(top, !d.time && !d.team);
    cls(top, 'match', d.team);
    cls(top, 'urgent', d.urgent);
    hide(A.box, !d.team);
    hide(F.box, !d.team);
    txt(tm, d.time || '');
    txt(ph, d.sub || '');
    hide(ph, !d.sub);
    if (!d.team) return;
    pips(A, d.team[0]);
    pips(F, d.team[1]);
    d.score.forEach((v, i) => {
      const e = [A, F][i].n;
      if (set(e, 't', v)) {
        e.textContent = v;
        pop(e, 'pop');
      }
    });
  };

  // ---------- consignes : une touche, un verbe ----------
  /* « [E] monter · [C] lâcher » : les touches entre crochets deviennent des touches dessinées. */
  H.say = (box, t) => {
    if (!set(box, 't', t)) return;
    box.replaceChildren(
      ...t.split(/(\[[^\]]+\])/).filter(Boolean).map((q) => (q[0] === '[' && q.at(-1) === ']' ? el('kbd', '', q.slice(1, -1)) : el('span', '', q.trim()))), // prettier-ignore
    );
  };
  return H;
}
