// Tous les réglages de gameplay. Modifiables en jeu avec Tab.
// Ancien système de couverture (on se colle au mur) : remplacé par la couverture souple, voir adapt() dans game.js. Gardé coupé.
export const COVER = false;
export const DEF = {
  run: 5.8,
  sprint: 8.5,
  omniSide: 0.97,
  omniBack: 0.9,
  aim: 3.7,
  crouch: 3.0,
  crouchTime: 0.26,
  flowMax: 0.16,
  flowHold: 1.3,
  rollWin: 0.24,
  accel: 75,
  gravity: 20,
  jump: 7.4,
  diveSpeed: 10.5,
  diveUp: 5.2,
  slideFriction: 4.5,
  getup: 0.55,
  slideSpeed: 10.5,
  rollSpeed: 9.6,
  coverReach: 5.5,
  coverCancel: 1.5,
  wallrunTime: 1.35,
  wallrunSpeed: 9,
  wallPush: 0.32,
  wallUp: 8.4,
  slow: 0.4,
  btDive: 2.4,
  btManual: 3.5,
  costDive: 25,
  costManual: 50,
  meleeReach: 0.7,
  meleeAngle: 38,
  btOn: 1,
  btBullet: 0.75,
  adrStart: 50,
  adrRegen: 2.2,
  adrHit: 3,
  adrKill: 15,
  adrStyle: 35,
  botDamage: 14,
  botSkill: 0.6,
  headKill: 1,
  regenMax: 50,
  killHeal: 25,
  lockTime: 1.3,
};
// En ligne l'adrénaline se mérite : de quoi faire un plongeon ralenti au départ, puis presque rien sans élimination.
export const NETDEF = { adrStart: 25, adrRegen: 0.6, adrHit: 1, adrKill: 10, adrStyle: 20 };
export const C = { ...DEF };
// [clé, libellé, min, max, pas, unité]
export const TUNE = [
  [
    'Déplacement',
    [
      ['run', 'Course', 3, 9, 0.1, 'm/s'],
      ['sprint', 'Sprint', 5, 12, 0.1, 'm/s'],
      ['omniSide', 'Course de côté', 0.6, 1, 0.01, '×'],
      ['omniBack', 'Course en arrière', 0.6, 1, 0.01, '×'],
      ['accel', 'Réactivité', 15, 150, 5, 'm/s²'],
      ['flowMax', 'Élan : bonus de sprint', 0, 0.5, 0.01, ''],
      ['flowHold', 'Élan : durée gardée', 0.2, 4, 0.1, 's'],
      ['rollWin', 'Roulade de réception : fenêtre', 0.05, 0.6, 0.01, 's'],
      ['crouchTime', 'Temps pour s’accroupir', 0.05, 0.8, 0.01, 's'],
      ['jump', 'Saut', 5, 11, 0.1, 'm/s'],
      ['gravity', 'Gravité', 10, 35, 0.5, 'm/s²'],
    ],
  ],
  [
    'Shootdodge',
    [
      ['diveSpeed', 'Vitesse du plongeon', 6, 16, 0.1, 'm/s'],
      ['diveUp', 'Hauteur du plongeon', 2, 9, 0.1, 'm/s'],
      ['slideFriction', 'Freinage au sol', 1, 15, 0.5, 'm/s²'],
      ['getup', 'Temps de relevé', 0.1, 1.4, 0.05, 's'],
    ],
  ],
  [
    COVER ? 'Couvert et parkour' : 'Parkour',
    [
      ['slideSpeed', 'Vitesse de glissade', 6, 15, 0.1, 'm/s'],
      ['rollSpeed', 'Vitesse de roulade', 5, 12, 0.1, 'm/s'],
      ...(COVER
        ? [
            ['coverReach', 'Portée d’entrée en couvert', 2, 9, 0.1, 'm'],
            ['coverCancel', 'Distance d’annulation', 0.5, 6, 0.1, 'm'],
          ]
        : []),
      ['wallPush', 'Plongeon depuis un mur : écart', 0, 1, 0.02, ''],
      ['wallUp', 'Plongeon depuis un mur : hauteur', 4, 13, 0.1, 'm/s'],
      ['wallrunTime', 'Durée du wallrun', 0.4, 3, 0.05, 's'],
    ],
  ],
  [
    'Ralenti',
    [
      ['meleeReach', 'Portée du coup de crosse', 0.3, 2, 0.05, 'm'],
      ['btOn', 'Ralenti activé', 0, 1, 1, ''],
      ['slow', 'Facteur de ralenti', 0.15, 0.9, 0.05, '×'],
      ['btDive', 'Durée en plongeon', 0.5, 5, 0.1, 's'],
      ['btManual', 'Durée manuelle', 1, 8, 0.1, 's'],
      ['costDive', 'Coût en plongeon', 0, 100, 5, '%'],
      ['costManual', 'Coût manuel', 0, 100, 5, '%'],
      ['btBullet', 'Vitesse des balles au ralenti', 0.2, 1, 0.02, '×'],
      ['adrRegen', 'Adrénaline par seconde', 0, 10, 0.1, '%'],
      ['adrKill', 'Adrénaline par élimination', 0, 50, 5, '%'],
    ],
  ],
  [
    'Exigence',
    [
      ['headKill', 'Tête mortelle pour toi', 0, 1, 1, ''],
      ['regenMax', 'Santé regagnée sans kill', 0, 100, 5, '%'],
      ['killHeal', 'Santé rendue par kill', 0, 100, 5, '%'],
      ['lockTime', 'Délai avant tir à la tête', 0.3, 4, 0.1, 's'],
      ['botSkill', 'Précision des bots', 0, 1, 0.05, ''],
      ['botDamage', 'Dégâts au corps', 0, 40, 1, ''],
    ],
  ],
];
/* Équilibre : chaque arme domine une distance. Tout est à une balle en tête (sauf pompe de loin).
   near/far/min : dégâts pleins jusqu'à near, puis baisse jusqu'à min à partir de far.
   ads / hip / move : dispersion en visée, sans viser, et par m/s de déplacement (radians).
   stunt : dispersion en plongeon, glissade, wallrun. walk : vitesse en visée (m/s). draw : temps de sortie (s). */
export const WEAPONS = [
  {
    id: 'pistolet',
    name: 'Pistolet 9 mm',
    tag: 'Pistolet',
    role: 'Mobile et précis, 0 à 18 m',
    mag: 17,
    rate: 7.6,
    dmg: 42,
    near: 18,
    far: 36,
    min: 0.5,
    ads: 0.0035,
    hip: 0.014,
    move: 0.0012,
    stunt: 0.006,
    walk: 4.3,
    draw: 0.24,
    kick: 0.0085,
    pellets: 1,
    speed: 350,
    reload: 0.95,
    auto: false,
    short: true, // se tient à bout de bras, les deux mains sur la poignée
  },
  {
    id: 'fusil',
    name: 'Fusil d’assaut',
    tag: 'Assaut',
    role: 'Polyvalent, 10 à 35 m',
    mag: 30,
    rate: 9,
    dmg: 36,
    near: 26,
    far: 45,
    min: 0.68, // 4 balles au torse à partir de 31 m : plus loin, c'est l'affaire du sniper
    ads: 0.0022,
    hip: 0.026,
    move: 0.0032,
    stunt: 0.02,
    walk: 3.2,
    draw: 0.34,
    kick: 0.0085,
    pellets: 1,
    speed: 460,
    reload: 1.43,
    auto: true,
  },
  {
    id: 'pompe',
    chamber: true, // une cartouche à remonter entre deux tirs
    name: 'Fusil à pompe',
    tag: 'Pompe',
    role: 'Contact, 0 à 9 m',
    mag: 7,
    rate: 1.6,
    dmg: 15, // au torse, 7 plombs sur 9 suffisent
    close: 1.28, // de tout près, 6 plombs suffisent, même au bas du torse
    near: 9.5,
    far: 24,
    min: 0.4,
    // rayon de la gerbe : elle tient sur un torse jusqu'à 5 m en visant, 4 m sans viser
    ads: 0.031,
    hip: 0.042,
    move: 0.0009,
    stunt: 0.045,
    walk: 3.8,
    draw: 0.3,
    kick: 0.035,
    pellets: 9,
    speed: 250,
    reload: 1.63,
    auto: false,
  },
  {
    id: 'sniper',
    name: 'Fusil à verrou',
    tag: 'Verrou',
    role: 'Longue distance, 25 m et plus',
    mag: 1,
    single: true, // pas de chargeur : une balle à la fois, glissée à la main après chaque tir
    rate: 0.85,
    dmg: 100,
    one: true, // mortel où que la balle touche
    near: 70,
    far: 110,
    min: 0.85,
    ads: 0.0003,
    hip: 0.05, // au jugé : un torse à 7 m, pas plus
    move: 0.006,
    stunt: 0.018,
    walk: 2.3,
    draw: 0.44,
    kick: 0.03,
    pellets: 1,
    speed: 760,
    reload: 1.97,
    auto: false,
    bolt: true,
    chamber: true,
    scope: 17,
    open: 0.3, // temps d'ouverture de la lunette : assez court pour le quick scope, trop long pour gagner au contact
  },
];
// Équipement : toujours le pistolet, plus deux armes longues différentes
export const LONGS = WEAPONS.map((w, i) => i).filter((i) => !WEAPONS[i].short);
export const kitOk = (k) => {
  const a = LONGS.includes(k?.[1]) ? k[1] : LONGS[0],
    b = LONGS.includes(k?.[2]) && k[2] !== a ? k[2] : LONGS.find((i) => i !== a);
  return [0, a, b];
};
// close : dégâts en plus à bout portant, pleins jusqu'à 4 m, disparus à la distance `near`
export const falloff = (w, d) =>
  d <= w.near ? (w.close ? 1 + (w.close - 1) * Math.max(0, Math.min(1, (w.near - d) / (w.near - 4))) : 1) : d >= w.far ? w.min : 1 + ((w.min - 1) * (d - w.near)) / (w.far - w.near);
// Dégâts par zone : 3 balles au torse ou au ventre, 4 dans un bras ou une jambe (pistolet et fusil, à portée pleine).
// slow : ralentit la cible, shake : dérègle sa visée (durées en secondes).
export const ZONE = {
  head: { n: 'Tête', k: 2 },
  body: { n: 'Torse', k: 1 },
  belly: { n: 'Ventre', k: 0.95 },
  arm: { n: 'Bras', k: 0.7, shake: 0.45 },
  leg: { n: 'Jambe', k: 0.72, slow: 0.7 },
};
/* Pompe. La gerbe est régulière : un plomb au centre, trois autour, cinq au bord, le tout tourné au hasard à chaque tir.
   Même visée, même résultat : la distance et la précision décident, pas la chance.
   Tête : il faut y loger ce nombre de plombs du même tir, donc la viser vraiment. */
export const POMPE_HEAD = 2;
const RONDS = [[1, 0], [3, 0.46], [5, 0.95]]; // prettier-ignore
export function gerbe(d, sp, n = 9) {
  const r = Math.hypot(d.x, d.z) || 1e-6,
    ax = { x: d.z / r, y: 0, z: -d.x / r },
    ay = { x: ax.z * d.y - ax.y * d.z, y: ax.x * d.z - ax.z * d.x, z: ax.y * d.x - ax.x * d.y },
    t0 = Math.random() * Math.PI * 2,
    out = [];
  for (const [k, q] of RONDS)
    for (let i = 0; i < k && out.length < n; i++) {
      const a = t0 + (i / k + q * 0.23) * Math.PI * 2 + (Math.random() - 0.5) * 0.3,
        m = sp * (q + (Math.random() - 0.5) * 0.14),
        u = Math.cos(a) * m,
        v = Math.sin(a) * m,
        e = d.clone();
      e.x += ax.x * u + ay.x * v;
      e.y += ay.y * v;
      e.z += ax.z * u + ay.z * v;
      out.push(e.normalize());
    }
  return out;
}
export const PRESETS = {
  Souple: { headKill: 0, regenMax: 100, killHeal: 40, lockTime: 3, botSkill: 0.35, botDamage: 8 },
  Exigeant: { headKill: 1, regenMax: 50, killHeal: 25, lockTime: 1.3, botSkill: 0.6, botDamage: 14 },
  Impitoyable: { headKill: 1, regenMax: 0, killHeal: 10, lockTime: 0.7, botSkill: 0.85, botDamage: 22 },
};
