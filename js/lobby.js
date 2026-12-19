// Menu du multijoueur : créer, rejoindre, voir les équipes, tableau des scores.
// Les pseudos viennent d'autres joueurs : toujours posés avec textContent.
import { MODES } from './net.js';
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x != null) e.textContent = x;
  return e;
};
export function createLobby(N, { play, $ }) {
  let open = false,
    mode = 'elim',
    busy = false,
    sig = '',
    bsig = '';
  const L = {};
  const show = (on) => {
    open = on;
    $('#solo').hidden = on;
    $('#mp').hidden = !on;
    L.refresh();
  };
  L.say = (t, bad) => {
    $('#mpmsg').textContent = t;
    $('#mpmsg').classList.toggle('bad', !!bad);
  };
  const run = async (f) => {
    if (busy) return;
    busy = true;
    N.setName($('#pseudo').value);
    L.say(N.direct ? 'Recherche des joueurs, cela peut prendre quelques secondes…' : 'Connexion…');
    L.refresh();
    const e = await f();
    busy = false;
    L.say(e || '', !!e);
    L.refresh();
  };
  const STAT = {
    wait: 'Connexion au service en cours, cela peut prendre une minute…',
    nortc:
      'Ton navigateur ne permet pas la connexion directe entre joueurs. Essaie une version récente de Chrome, Edge ou Firefox.',
    off: 'Le multijoueur marche seulement sur la page claude.ai du jeu, en étant connecté à un compte invité. Le solo reste disponible.',
    refused: 'Ton compte n’a pas accès au direct sur cette page. Demande une invitation à son propriétaire.',
  };
  const teams = (box, full) => {
    box.textContent = '';
    for (const t of [N.team, 1 - N.team]) {
      const c = el('div', t === N.team ? 'ally' : 'foe'),
        h = el('b', '', t === N.team ? 'Ton équipe' : 'En face');
      if (full) h.append(el('em', '', String(N.M.sc[t])));
      c.append(h);
      const P = N.players().filter((p) => p.team === t);
      for (const p of P.sort((a, b) => b.st[0] - a.st[0])) {
        const r = el('p', (p.me ? 'me ' : '') + (p.ok ? '' : 'off'));
        r.append(el('span', '', p.n + (p.me ? ' (toi)' : '')));
        if (full) r.append(el('i', '', p.st[0] + ' / ' + p.st[1]));
        c.append(r);
      }
      if (!P.length) c.append(el('p', 'off', 'Personne'));
      box.append(c);
    }
  };
  L.refresh = () => {
    if (!open) return;
    const ok = N.status === 'ok';
    $('#mpout').hidden = N.on;
    $('#mpin').hidden = !N.on;
    $('#mpstat').textContent = N.on ? '' : STAT[N.direct && N.status === 'off' ? 'nortc' : N.status] || '';
    $('#mpform').hidden = !ok;
    $('#mpip').hidden = !N.direct;
    $('#mplink').hidden = !N.direct;
    $('#mphow').textContent = N.direct
      ? 'Envoie le lien à tes amis, ou donne-leur le code. Garde cette page ouverte.'
      : 'Tes adversaires ouvrent cette page et entrent ce code ; pour leur donner accès, utilise Partager en haut à droite.';
    for (const b of document.querySelectorAll('#mpout button,#mpin button')) b.disabled = busy;
    document.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === mode));
    $('#mdesc').textContent = MODES[mode].d + '.';
    if (N.on) {
      $('#mpcode').textContent = N.code.toUpperCase();
      $('#mpgo').textContent = N.ready ? 'Reprendre' : 'Entrer dans l’arène';
      $('#mpmode').textContent = MODES[N.M.mode].n + ' · ' + MODES[N.M.mode].d;
      $('#mpswap').hidden = !N.ready;
      teams($('#mpteams'), false);
    } else if (ok) {
      const G = N.games(),
        s = JSON.stringify(G);
      if (s === sig) return;
      sig = s;
      const box = $('#mplist');
      box.textContent = '';
      $('#mplh').hidden = !G.length;
      for (const g of G) {
        const b = el('button', 'game');
        b.append(
          el('strong', '', g.code.toUpperCase()),
          el('span', '', MODES[g.mode].n + ' · ' + g.who.slice(0, 4).join(', ') + (g.who.length > 4 ? '…' : '')),
          el('em', '', g.who.length + '/10'),
        );
        b.onclick = () => run(() => N.join(g.code));
        box.append(b);
      }
    }
  };
  L.board = (on) => {
    const b = $('#score');
    if (b.hidden === !on && !on) return;
    b.hidden = !on;
    if (!on) return;
    const s = JSON.stringify([N.players(), N.M.sc, N.team]);
    if (s === bsig && b.firstChild) return;
    bsig = s;
    teams(b, true);
  };
  L.boot = () => {
    $('#pseudo').value = N.name;
    $('#pseudo').onchange = (e) => N.setName(e.target.value);
    $('#mpb').disabled = false;
    $('#mpb').onclick = () => show(true);
    $('#mpback').onclick = () => show(false);
    document.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => ((mode = b.dataset.m), L.refresh())));
    $('#mpnew').onclick = () => run(() => N.create(mode));
    $('#mpjoin').onsubmit = (e) => {
      e.preventDefault();
      run(() => N.join($('#code').value));
    };
    $('#mplink').onclick = async () => {
      try {
        await navigator.clipboard.writeText(N.link());
        L.say('Lien copié.');
      } catch {
        L.say(N.link());
      }
    };
    // lien d'invitation : on arrive sur le code déjà rempli
    const inv = new URLSearchParams(location.search).get('partie');
    if (inv && /^[a-z]{4}$/i.test(inv)) {
      $('#code').value = inv;
      show(true);
      L.say('Invitation reçue : choisis ton pseudo puis clique sur Rejoindre.');
    }
    $('#mpgo').onclick = play;
    $('#mpswap').onclick = () => {
      N.wishTeam();
      L.say('Changement demandé : appliqué dès que les équipes le permettent.');
    };
    $('#mpquit').onclick = () => {
      N.leave();
      L.say('');
      L.refresh();
    };
    setInterval(() => !$('#menu').hidden && L.refresh(), 600);
  };
  return L;
}
