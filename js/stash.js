/* Pièces, combo, caisses et inventaire de finitions d'armes.
   Les pièces se gagnent en jouant, jamais avec de l'argent. Rien ici ne change une partie : c'est de l'apparence. */
import { WEAPONS, LONGS, kitOk } from './config.js';
import { FINISH, RARITY } from './guns.js';
export const PRICE = 150,
  COMBO = 7; // secondes pour enchaîner
const NW = WEAPONS.length,
  POOL = [1, 2, 3, 4].map((r) => FINISH.map((f, i) => [f, i]).filter(([f]) => f.r === r).map(([, i]) => i)), // prettier-ignore
  fr = (n) => n.toLocaleString('fr-FR');
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x != null) e.textContent = x;
  return e;
};
export function createStash({ store, $, S, feed, onEquip, onKit, snap }) {
  const ok = (k) => /^[0-3]:\d+$/.test(k) && FINISH[+k.slice(2)]?.r > 0,
    own = new Set((Array.isArray(store.get('inv', [])) ? store.get('inv', []) : []).filter(ok));
  let coins = Math.max(0, Math.floor(+store.get('coins', PRICE)) || 0), // la première caisse est offerte
    eq = Array.from({ length: NW }, (_, w) => {
      const f = store.get('eq', [])?.[w] | 0;
      return own.has(w + ':' + f) ? f : 0;
    }),
    kit = kitOk(store.get('kit', [0, 1, 2])),
    tabW = 1,
    rolling = null,
    comboN = 0,
    comboT = 0;
  const save = () => {
      store.set('coins', coins);
      store.set('inv', [...own]);
      store.set('eq', eq);
    },
    Z = { fins: () => eq, weapon: () => tabW, kit: () => kit };

  // ---------- gagner ----------
  /* Un combo, c'est enchaîner les éliminations avant la fin du chrono. Il multiplie les pièces, jamais la puissance. */
  Z.kill = ({ net, head, fig }) => {
    comboN = Math.min(5, comboN + 1);
    comboT = COMBO;
    const g = Math.round((net ? 20 : 3) * (1 + (head ? 0.5 : 0) + (fig ? 0.5 : 0)) * comboN);
    coins += g;
    save();
    feed('+' + g + ' pièces' + (comboN > 1 ? ' · combo ×' + comboN : ''), comboN > 1 ? 'coin big' : 'coin');
    draw();
    return g;
  };
  Z.drop = () => (comboN = comboT = 0); // mort ou nouvelle manche : le combo tombe
  Z.tick = (dt) => {
    if (comboT > 0 && (comboT -= dt) <= 0) comboN = 0;
  };
  Z.combo = () => ({ n: comboN, t: comboT / COMBO });

  // ---------- caisse ----------
  const pick = () => {
    let q = Math.random() * 100,
      r = 1;
    while (r < 4 && q >= RARITY[r].odds) q -= RARITY[r++].odds;
    const L = POOL[r - 1];
    return { w: Math.floor(Math.random() * NW), f: L[Math.floor(Math.random() * L.length)] };
  };
  const card = ({ w, f }, cls = '') => {
    const c = el('div', 'card r' + FINISH[f].r + ' ' + cls),
      i = el('img');
    i.alt = '';
    snap(w, f, (u) => (i.src = u));
    c.append(i, el('b', '', FINISH[f].n), el('small', '', WEAPONS[w].name));
    return c;
  };
  const result = (it, back) => {
    const box = $('#won'),
      R = RARITY[FINISH[it.f].r];
    box.textContent = '';
    box.append(card(it, 'large'));
    const d = el('div');
    d.append(el('strong', '', back ? 'Déjà dans ton inventaire' : R.n + (R.n === 'Légendaire' ? ' !' : '')));
    d.append(
      el('p', '', back ? '+' + back + ' pièces en échange.' : FINISH[it.f].n + ', ' + WEAPONS[it.w].name.toLowerCase() + '.'),
    );
    if (!back) {
      const b = el('button', '', 'Équiper');
      b.onclick = () => {
        equip(it.w, it.f);
        b.disabled = true;
        b.textContent = 'Équipée';
      };
      d.append(b);
    }
    box.append(d);
    box.hidden = false;
  };
  function open() {
    if (rolling || coins < PRICE) return;
    coins -= PRICE;
    const it = pick(),
      key = it.w + ':' + it.f,
      back = own.has(key) ? RARITY[FINISH[it.f].r].back : 0;
    // le résultat est acquis avant l'animation : fermer la page ne le perd pas
    own.add(key);
    coins += back;
    save();
    $('#won').hidden = true;
    const reel = $('#reel'),
      strip = el('div', 'strip'),
      N = 44,
      at = 38,
      step = 138;
    for (let i = 0; i < N; i++) strip.append(card(i === at ? it : pick()));
    reel.textContent = '';
    reel.append(strip, el('i'));
    reel.hidden = false;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
      T = calm ? 10 : 4600,
      end = at * step + step / 2 + (Math.random() - 0.5) * 96 - reel.clientWidth / 2,
      t0 = performance.now();
    let last = -1;
    const stop = () => {
      if (!rolling) return;
      cancelAnimationFrame(rolling.id);
      rolling = null;
      strip.style.transform = `translateX(${-end}px)`;
      strip.children[at].classList.add('hit');
      FINISH[it.f].r > 2 ? S.win() : S.gate();
      result(it, back);
      draw();
    };
    const run = () => {
      const u = Math.min(1, (performance.now() - t0) / T),
        x = end * (1 - Math.pow(1 - u, 4)),
        k = Math.floor((x + reel.clientWidth / 2) / step);
      strip.style.transform = `translateX(${-x}px)`;
      if (k !== last) {
        last = k;
        S.tick();
      }
      if (u >= 1) return stop();
      rolling.id = requestAnimationFrame(run);
    };
    rolling = { stop };
    reel.onclick = stop; // cliquer passe l'animation
    draw();
    run();
  }
  const equip = (w, f) => {
    eq[w] = f;
    tabW = w;
    save();
    draw();
    onEquip();
  };

  // ---------- écran ----------
  const draw = () => {
    for (const e of document.querySelectorAll('.purse')) e.textContent = fr(coins);
    const b = $('#open');
    b.disabled = !!rolling || coins < PRICE;
    b.textContent = rolling ? 'Ouverture…' : 'Ouvrir une caisse · ' + PRICE;
    $('#opennote').textContent = rolling
      ? 'Clique sur la bande pour passer l’animation.'
      : coins < PRICE
        ? 'Encore ' + fr(PRICE - coins) + ' pièces : elles se gagnent à chaque élimination.'
        : 'Chances : ' + [1, 2, 3, 4].map((r) => RARITY[r].n.toLowerCase() + ' ' + RARITY[r].odds + ' %').join(', ') + '. Un doublon est remboursé en pièces.'; // prettier-ignore
    if ($('#t-armes').hidden) return;
    // armes portées : choisir une arme déjà prise à l'autre place échange les deux
    for (const n of [1, 2]) {
      const row = $('#kit' + n);
      row.textContent = '';
      for (const i of LONGS) {
        const q = el('button', 'kit'),
          m = el('img');
        m.alt = '';
        snap(i, eq[i], (u) => (m.src = u));
        q.append(m, el('b', '', WEAPONS[i].name), el('small', '', WEAPONS[i].role));
        q.setAttribute('aria-pressed', kit[n] === i);
        q.onclick = () => {
          const k = [...kit];
          if (k[3 - n] === i) k[3 - n] = k[n];
          k[n] = i;
          kit = kitOk(k);
          store.set('kit', kit);
          tabW = i;
          draw();
          onKit();
          onEquip();
        };
        row.append(q);
      }
    }
    const tabs = $('#gtabs');
    tabs.textContent = '';
    WEAPONS.forEach((w, i) => {
      const q = el('button', '', w.name);
      q.setAttribute('aria-pressed', i === tabW);
      q.onclick = () => {
        tabW = i;
        draw();
        onEquip();
      };
      tabs.append(q);
    });
    const box = $('#gfins');
    box.textContent = '';
    FINISH.forEach((f, i) => {
      const has = !i || own.has(tabW + ':' + i),
        q = el('button', 'r' + f.r + (has ? '' : ' lock')),
        m = el('img');
      m.alt = '';
      snap(tabW, i, (u) => (m.src = u));
      q.append(m, el('b', '', f.n), el('small', '', has ? RARITY[f.r].n : RARITY[f.r].n + ', à gagner'));
      q.setAttribute('aria-pressed', eq[tabW] === i);
      q.disabled = !has;
      q.onclick = () => equip(tabW, i);
      box.append(q);
    });
    $('#gcount').textContent = own.size + ' sur ' + NW * (FINISH.length - 1);
  };
  Z.draw = draw;
  Z.boot = () => {
    $('#open').onclick = open;
    draw();
  };
  return Z;
}
// finitions annoncées par un autre joueur : quatre petits entiers, sinon rien
export const readFins = (a) => Array.from({ length: NW }, (_, w) => (FINISH[a?.[w]] ? a[w] : 0));
