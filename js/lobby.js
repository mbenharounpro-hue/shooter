// Menu du multijoueur : créer ou rejoindre un groupe, choisir le match, se dire prêt, tableau des scores.
// Les pseudos viennent d'autres joueurs : toujours posés avec textContent.
import { MODES, VUES } from './net.js';
import { MAPS, FORMATS } from './maps.js';
const CHOIX = {
  mode: Object.entries(MODES).map(([k, m]) => [k, m.n]),
  vu: Object.entries(VUES),
  map: [[-1, 'Rotation'], ...MAPS.map((m, i) => [i, m.n])],
  f: [[0, 'Auto'], ...FORMATS.map((f) => [f, f + ' c ' + f])],
  bt: [
    [1, 'Avec'],
    [0, 'Sans, pur skill'],
  ],
};
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x != null) e.textContent = x;
  return e;
};
export function createLobby(N, { play, $, go }) {
  let busy = false,
    sig = '',
    tri = '', // liste des groupes : une seule vue, ou toutes
    bsig = '';
  const L = {};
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
    const solo = N.solo();
    box.classList.toggle('solo', solo);
    for (const t of solo ? [-1] : [N.team, 1 - N.team]) {
      const c = el('div', solo ? 'tous' : t === N.team ? 'ally' : 'foe'),
        h = el('b', '', solo ? (full ? MODES[N.M.mode].n : 'Tous contre tous') : t === N.team ? 'Ton équipe' : 'En face');
      if (full && !solo) h.append(el('em', '', String(N.M.sc[t])));
      c.append(h);
      const P = N.players().filter((p) => solo || p.team === t);
      for (const p of P.sort((a, b) => b.st[0] - a.st[0])) {
        const r = el('p', (p.me ? 'me ' : '') + (p.ok && !p.out ? '' : 'off')),
          calm = !full && N.canReady();
        r.append(el('span', p.host ? 'chef' : '', p.n + (p.me ? ' (toi)' : '')));
        if (calm && p.rd) r.append(el('i', 'pret', 'prêt'));
        if (full) {
          const q = N.ligne(p.id),
            i = el('i', '', p.st[0] + ' / ' + p.st[1]);
          if (q?.ms != null) i.prepend(el('small', q.ms > 120 || q.perte > 0.05 ? 'mal' : '', q.ms + ' ms'));
          r.append(i);
        }
        c.append(r);
      }
      if (!P.length) c.append(el('p', 'off', 'Personne'));
      box.append(c);
    }
  };
  L.refresh = () => {
    if ($('#mp').hidden) return;
    const ok = N.status === 'ok';
    $('#mpout').hidden = N.on;
    $('#mpin').hidden = !N.on;
    $('#mpstat').textContent = N.on ? '' : STAT[N.direct && N.status === 'off' ? 'nortc' : N.status] || '';
    $('#mpform').hidden = !ok;
    $('#mpip').hidden = !N.direct || !!N.viaSrv;
    $('#mplink').hidden = !N.direct;
    $('#mphow').textContent = N.direct
      ? 'Envoie le lien à tes amis, ou donne-leur le code. Garde cette page ouverte.'
      : 'Tes adversaires ouvrent cette page et entrent ce code ; pour leur donner accès, utilise Partager en haut à droite.';
    for (const b of document.querySelectorAll('#mpout button,#mpin button')) b.disabled = busy;
    if (N.on) {
      $('#mpcode').textContent = N.code.toUpperCase();
      const M = N.M,
        calm = M.ph === 'hub' || M.ph === 'tour',
        boss = N.ready && N.chef;
      $('#mpgo').textContent = N.ready ? 'Reprendre' : 'Entrer dans le hub';
      const me = N.players()[0],
        [ok, all] = N.ready ? N.count() : [0, 0];
      $('#mprdy').hidden = !N.canReady();
      $('#mprdy').setAttribute('aria-pressed', me.rd);
      $('#mprdy').textContent = me.rd ? 'Prêt, ' + ok + ' sur ' + all : 'Prêt';
      $('#mpnow').hidden = !(boss && N.canReady() && all > 1);
      $('#mptour').hidden = !(boss && M.ph === 'hub');
      $('#mphub').hidden = !(boss && M.ph !== 'hub');
      $('#mpswap').hidden = !N.ready || N.solo();
      const F = $('[data-cfg=f]'); // en chacun pour soi, la taille de la carte suit le nombre de joueurs
      F.hidden = F.previousElementSibling.hidden = !!MODES[M.cfg.mode].solo;
      $('#mpcfg').classList.toggle('ro', !boss);
      for (const b of document.querySelectorAll('#mpcfg button'))
        b.setAttribute('aria-pressed', b.dataset.v === String(M.cfg[b.dataset.k]));
      $('#mpmode').textContent =
        MODES[M.cfg.mode].d +
        '. ' +
        (calm ? 'Prochain match : ' : 'En cours, puis : ') +
        N.matchName() +
        '.' +
        (boss || !N.ready ? '' : ' Le chef du groupe (★) choisit.');
      teams($('#mpteams'), false);
    } else if (ok) {
      const G = N.games(),
        s = tri + JSON.stringify(G);
      if (s === sig) return;
      sig = s;
      const box = $('#mplist');
      box.textContent = '';
      $('#mplh').hidden = !G.length;
      if (new Set(G.map((g) => g.vu)).size > 1) {
        const r = el('div', 'row');
        for (const [k, n] of [['', 'Toutes les vues'], ...Object.entries(VUES)]) {
          const b = el('button', '', n);
          b.setAttribute('aria-pressed', tri === k);
          b.onclick = () => ((tri = k), L.refresh());
          r.append(b);
        }
        box.append(r);
      } else tri = '';
      for (const g of G) {
        if (tri && g.vu !== tri) continue;
        const b = el('button', 'game');
        b.append(
          el('strong', '', g.code.toUpperCase()),
          el('span', '', g.who.slice(0, 4).join(', ') + (g.who.length > 4 ? '…' : '')),
          el('em', '', VUES[g.vu] + ' · ' + MODES[g.mode].n + ' · ' + g.who.length + '/10'),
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
    const s = JSON.stringify([N.players(), N.M.sc, N.team, Math.floor(performance.now() / 1000)]);
    if (s === bsig && b.firstChild) return;
    bsig = s;
    teams(b, true);
  };
  L.boot = () => {
    $('#pseudo').value = N.name;
    $('#pseudo').onchange = (e) => N.setName(e.target.value);
    $('#mpb').disabled = false;
    for (const box of document.querySelectorAll('[data-cfg]')) {
      const k = box.dataset.cfg;
      for (const [v, t] of CHOIX[k]) {
        const b = el('button', '', t);
        b.dataset.k = k;
        b.dataset.v = v;
        b.onclick = () => N.setCfg({ [k]: v });
        box.append(b);
      }
    }
    $('#mpnew').onclick = () => run(() => N.create());
    $('#mprdy').onclick = () => {
      N.toggleOk();
      if (N.players()[0].rd) play();
    };
    $('#mpnow').onclick = () => {
      N.startNow();
      play();
    };
    $('#mptour').onclick = () => {
      N.tour();
      play();
    };
    $('#mphub').onclick = () => N.toHub();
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
      go('multi');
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
