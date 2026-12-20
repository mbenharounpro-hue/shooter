// Menu : une barre de rubriques en haut, un seul écran à la fois. Sert d'accueil et de pause.
const SC = { jouer: '#solo', multi: '#mp', equip: '#equip', options: '#set', aide: '#aide' };
export function createMenu({ $, onGo }) {
  const M = { s: 'jouer' };
  M.go = (s) => {
    M.s = s;
    $('#menu').dataset.s = s;
    for (const k in SC) $(SC[k]).hidden = k !== s;
    document.querySelectorAll('#mnav button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === s));
    $('#mbox').scrollTop = 0;
    onGo(s);
  };
  for (const b of document.querySelectorAll('#mnav button')) b.onclick = () => M.go(b.dataset.s);
  // Échap dans le menu : retour au premier écran
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !$('#menu').hidden && !e.defaultPrevented && M.s !== 'jouer') M.go('jouer');
  });
  return M;
}
