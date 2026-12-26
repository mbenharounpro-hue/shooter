/* Liaison avec le serveur de jeu (dossier serveur/). Mêmes appels que p2p.js, plus « tell » pour parler au serveur seul.
   Le serveur relaie les états des joueurs et décide de tout le reste. */
const ADRESSE = '', // wss://… une fois le serveur loué ; vide : liaison directe entre joueurs
  essai = new URLSearchParams(location.search).get('serveur') || '';
export const adresse = () => (/^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(essai) ? essai : ADRESSE);

const ouvre = (url) =>
  new Promise((ok, non) => {
    const ws = new WebSocket(url),
      z = setTimeout(() => (ws.close(), non(new Error('lent'))), 6000);
    ws.onopen = () => (clearTimeout(z), ok(ws));
    ws.onerror = () => (clearTimeout(z), non(new Error('injoignable')));
  });

export async function createServeur() {
  const url = adresse();
  if (!url) return null;
  try {
    (await ouvre(url)).close();
  } catch {
    return null; // serveur éteint : on repasse en liaison directe
  }
  const join = async (name) => {
    let ws;
    try {
      ws = await ouvre(url);
    } catch {
      throw { code: 'upstream_error' };
    }
    const seen = new Map(),
      fs = new Set(),
      perdu = new Set();
    let me = null,
      mine = {},
      snap = null,
      closed = false,
      rtt = 0;
    const patch = (o, p) => {
      const n = { ...o };
      for (const k in p)
        if (p[k] === null) delete n[k];
        else n[k] = p[k];
      return n;
    };
    const peers = () => (snap ||= [{ peer: me, sameTab: true, kind: 'viewer', presence: mine }, ...[...seen].map(([peer, presence]) => ({ peer, sameTab: false, kind: 'viewer', presence }))]);
    const say = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
    const prêt = new Promise((ok, non) => {
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.moi) {
          me = m.moi;
          for (const k in m.tous) seen.set(k, m.tous[k]);
          snap = null;
          ok();
        } else if (m.i) {
          const neuf = !seen.has(m.i);
          seen.set(m.i, patch(seen.get(m.i), m.p));
          snap = null;
          if (neuf) for (const f of fs) f({ peers: peers() });
        } else if (m.bye) {
          seen.delete(m.bye);
          snap = null;
          for (const f of fs) f({ peers: peers() });
        } else if (m.t != null) rtt = rtt ? rtt * 0.8 + (performance.now() - m.t) * 0.2 : performance.now() - m.t;
        else if (m.non) non({ code: m.non });
      };
      ws.onclose = () => {
        non({ code: 'upstream_error' });
        if (closed) return;
        closed = true;
        clearInterval(z);
        for (const f of perdu) f();
      };
    });
    const z = setInterval(() => say({ t: performance.now() }), 1000);
    say({ salle: name });
    await prêt;
    return {
      name,
      srv: true,
      peers,
      vite: true,
      ligne: () => ({ ms: rtt ? Math.round(rtt) : null, perte: 0 }),
      connected: () => !closed,
      onPeers(f, g) {
        fs.add(f);
        if (g) perdu.add(g);
        return () => fs.delete(f);
      },
      async presence(p) {
        if (closed) return;
        mine = patch(mine, p);
        snap = null;
        say({ p });
      },
      tell: (o) => say({ o }),
      async leave() {
        closed = true;
        clearInterval(z);
        ws.close();
      },
    };
  };
  return { direct: true, srv: true, join, trouble: () => false, peers: () => [], onPeers: () => () => {}, presence: async () => {} };
}
