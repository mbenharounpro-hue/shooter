/* Liaison directe entre navigateurs (WebRTC), pour jouer hors de claude.ai, par exemple sur GitHub Pages.
   - Des relais publics gratuits (Nostr) servent seulement à se trouver avec le code de partie ; le jeu ne passe pas par eux.
   - Chaque joueur envoie son état complet ~30 fois/s sur un canal sans renvoi : un paquet perdu est remplacé par le suivant.
   - Si deux joueurs n'arrivent pas à se joindre, un joueur relié aux deux transmet leurs paquets.
   Ce module offre les mêmes appels que le « room » de claude.ai : net.js ne voit pas la différence. */
import { joinRoom } from './vendor/trystero.js';
const APP = 'shooter-tps-29', // à changer si le format des messages change, pour ne pas mélanger deux versions
  // Serveurs TURN, à remplir si des joueurs restent bloqués par leur réseau : { urls, username, credential }
  TURN = [],
  DEAD = 8000,
  MAX_BYTES = 9000;

export function createDirect() {
  let trouble = false;
  const join = async (name) => {
    trouble = false;
    const cfg = { appId: APP, password: name, turnConfig: TURN, relayConfig: { redundancy: 8 } };
    if (window.P2P_RELAYS) cfg.relayConfig = { urls: window.P2P_RELAYS }; // essais hors ligne
    const R = joinRoom(cfg, name),
      links = new Map(), // joueurs joints directement : id -> canal
      seen = new Map(), // tous les joueurs connus : id -> { q, p, t, d }
      gone = new Map(),
      fs = new Set();
    let me = null,
      mine = {},
      q = 0,
      last = 0,
      dirty = false,
      snap = null,
      closed = false;
    const changed = () => {
      snap = null;
      for (const f of fs) f({ peers: peers() });
    };
    const peers = () =>
      (snap ||= [
        { peer: me, sameTab: true, isMe: true, kind: 'viewer', presence: mine },
        ...[...seen].map(([peer, o]) => ({ peer, sameTab: false, isMe: false, kind: 'viewer', presence: o.p })),
      ]);
    const put = (ch, t) => {
      if (ch.readyState === 'open' && ch.bufferedAmount < 24000)
        try {
          ch.send(t);
        } catch {}
    };
    const flush = () => {
      if (closed || !me) return;
      last = performance.now();
      dirty = false;
      // h : mon heure ; r : pour chaque joueur, sa dernière heure reçue et depuis quand je l'ai (mesure du ping)
      const r = {};
      for (const [id, o] of seen) if (o.h != null && links.has(id)) r[id] = [o.h, Math.round(last - o.t)];
      const t = JSON.stringify({ i: me, q: ++q, d: [...links.keys()], p: mine, h: Math.round(last), r });
      for (const ch of links.values()) put(ch, t);
    };
    const receive = (from, data) => {
      if (closed || typeof data !== 'string' || data.length > MAX_BYTES) return;
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      const { i, q: n, d, p, bye, h, r } = m || {};
      if (typeof i !== 'string' || i === me || i.length > 64 || !Number.isFinite(n)) return;
      if (i !== from && links.has(i)) return; // joint directement : on ignore les copies
      const t = performance.now(),
        o = seen.get(i);
      if (o ? n <= o.q : t - (gone.get(i) ?? -1e9) < 3000) return;
      const D = Array.isArray(d) ? d.filter((x) => typeof x === 'string').slice(0, 32) : [];
      if (i === from) for (const [k, ch] of links) if (k !== i && !D.includes(k)) put(ch, data);
      if (bye) return drop(i);
      if (!p || typeof p !== 'object' || Array.isArray(p) || (!o && seen.size >= 24)) return;
      const e = o || { ms: null, perte: 0 },
        a = i === from && Array.isArray(r?.[me]) ? t - r[me][0] - r[me][1] : NaN;
      if (a >= 0 && a < 3000) e.ms = e.ms == null ? a : e.ms + (a - e.ms) * 0.08;
      if (o) e.perte += (Math.min(1, (n - o.q - 1) / Math.max(1, n - o.q)) - e.perte) * 0.02; // trous dans la numérotation
      seen.set(i, { q: n, p, t, d: D, h: Number.isFinite(h) ? h : null, ms: e.ms, perte: e.perte });
      if (o) snap = null;
      else changed();
    };
    const drop = (id) => {
      gone.set(id, performance.now());
      if (seen.delete(id)) changed();
    };
    const open = (id) => {
      const pc = R.getPeers()[id]?.connection;
      if (!pc || closed) return;
      const ch = pc.createDataChannel('jeu', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 });
      ch.onopen = () => {
        gone.delete(id);
        links.set(id, ch);
        flush();
      };
      ch.onmessage = (e) => receive(id, e.data);
      ch.onclose = () => links.get(id) === ch && links.delete(id);
    };
    R.onError((e) => {
      if (e.code === 'peer-connect-failed') trouble = true;
    });
    const fail = (code) => {
      closed = true;
      R.leave().catch(() => {});
      throw { code };
    };
    me = await Promise.race([
      Promise.all([R.getSelf(), R.ready]).then(([s]) => s.peerId),
      new Promise((r) => setTimeout(r, 15000)),
    ]).catch(() => null);
    if (!me) fail('upstream_error');
    R.onPeerJoin(({ peerId }) => open(peerId), { replay: true });
    R.onPeerLeave(({ peerId }) => {
      links.delete(peerId);
      drop(peerId);
    });
    const timer = setInterval(() => {
      const t = performance.now();
      if (dirty || t - last > 500) flush();
      for (const [id, o] of seen) if (t - o.t > DEAD) drop(id);
    }, 40);
    const bye = () => {
      if (closed) return;
      const t = JSON.stringify({ i: me, q: ++q, d: [...links.keys()], bye: 1 });
      for (const ch of links.values()) for (let k = 0; k < 3; k++) put(ch, t); // canal sans renvoi : on répète
    };
    addEventListener('pagehide', bye);
    return {
      name,
      peers,
      vite: true,
      ligne(id) {
        const o = seen.get(id);
        return o && { ms: o.ms == null ? null : Math.round(o.ms), perte: o.perte };
      },
      links: () => links.size,
      connected: () => !closed,
      onPeers(f) {
        fs.add(f);
        return () => fs.delete(f);
      },
      async presence(patch) {
        if (closed) return;
        const n = { ...mine };
        for (const k in patch)
          if (patch[k] == null) delete n[k];
          else n[k] = patch[k];
        mine = n;
        snap = null;
        if (performance.now() - last >= 12) flush();
        else dirty = true;
      },
      async leave() {
        if (closed) return;
        bye();
        closed = true;
        clearInterval(timer);
        removeEventListener('pagehide', bye);
        await new Promise((r) => setTimeout(r, 120)); // laisse partir l'au revoir
        await R.leave();
      },
    };
  };
  return { direct: true, trouble: () => trouble, join, peers: () => [], onPeers: () => () => {}, presence: async () => {} };
}
