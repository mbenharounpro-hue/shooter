// Tous les réglages de gameplay. Modifiables en jeu avec Tab.
export const DEF = {
  run: 5.8,
  sprint: 8.5,
  aim: 3.7,
  crouch: 3.0,
  accel: 75,
  gravity: 20,
  jump: 7.4,
  diveSpeed: 10.5,
  diveUp: 5.2,
  slideFriction: 4.5,
  getup: 0.55,
  slideSpeed: 10.5,
  rollSpeed: 7.6,
  coverReach: 5.5,
  coverCancel: 1.5,
  wallrunTime: 1.35,
  wallrunSpeed: 9,
  slow: 0.4,
  btDive: 2.4,
  btManual: 3.5,
  costDive: 25,
  costManual: 50,
  botDamage: 14,
  botSkill: 0.6,
  headKill: 1,
  regenMax: 50,
  killHeal: 25,
  lockTime: 1.3,
};
export const C = { ...DEF };
// [clé, libellé, min, max, pas, unité]
export const TUNE = [
  [
    'Déplacement',
    [
      ['run', 'Course', 3, 9, 0.1, 'm/s'],
      ['sprint', 'Sprint', 5, 12, 0.1, 'm/s'],
      ['accel', 'Réactivité', 15, 150, 5, 'm/s²'],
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
    'Couvert et parkour',
    [
      ['slideSpeed', 'Vitesse de glissade', 6, 15, 0.1, 'm/s'],
      ['rollSpeed', 'Vitesse de roulade', 5, 12, 0.1, 'm/s'],
      ['coverReach', 'Portée d’entrée en couvert', 2, 9, 0.1, 'm'],
      ['coverCancel', 'Distance d’annulation', 0.5, 6, 0.1, 'm'],
      ['wallrunTime', 'Durée du wallrun', 0.4, 3, 0.05, 's'],
    ],
  ],
  [
    'Ralenti',
    [
      ['slow', 'Facteur de ralenti', 0.15, 0.9, 0.05, '×'],
      ['btDive', 'Durée en plongeon', 0.5, 5, 0.1, 's'],
      ['btManual', 'Durée manuelle', 1, 8, 0.1, 's'],
      ['costDive', 'Coût en plongeon', 0, 100, 5, '%'],
      ['costManual', 'Coût manuel', 0, 100, 5, '%'],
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
    id: 'duo',
    name: 'Pistolets jumeaux',
    role: 'Mobile, 0 à 12 m',
    mag: 30,
    rate: 8,
    dmg: 26,
    near: 11,
    far: 25,
    min: 0.45,
    ads: 0.007,
    hip: 0.013,
    move: 0.0012,
    stunt: 0.006,
    walk: 4.3,
    draw: 0.18,
    kick: 0.006,
    pellets: 1,
    speed: 150,
    reload: 1.5,
    auto: true,
    dual: true,
  },
  {
    id: 'fusil',
    name: 'Fusil d’assaut',
    role: 'Polyvalent, 12 à 50 m',
    mag: 30,
    rate: 9,
    dmg: 21,
    near: 32,
    far: 60,
    min: 0.75,
    ads: 0.0022,
    hip: 0.026,
    move: 0.0032,
    stunt: 0.02,
    walk: 3.2,
    draw: 0.38,
    kick: 0.0085,
    pellets: 1,
    speed: 220,
    reload: 2.1,
    auto: true,
  },
  {
    id: 'pompe',
    name: 'Fusil à pompe',
    role: 'Contact, 0 à 8 m',
    mag: 7,
    rate: 1.15,
    dmg: 13.5,
    near: 6,
    far: 16,
    min: 0.25,
    ads: 0.042,
    hip: 0.052,
    move: 0.001,
    stunt: 0.05,
    walk: 3.8,
    draw: 0.3,
    kick: 0.035,
    pellets: 9,
    speed: 120,
    reload: 2.4,
    auto: false,
  },
];
export const falloff = (w, d) => (d <= w.near ? 1 : d >= w.far ? w.min : 1 + ((w.min - 1) * (d - w.near)) / (w.far - w.near));
// Dégâts par zone. slow : ralentit la cible, shake : dérègle sa visée (durées en secondes).
export const ZONE = {
  head: { n: 'Tête', k: 2 },
  body: { n: 'Torse', k: 1 },
  belly: { n: 'Ventre', k: 0.9 },
  arm: { n: 'Bras', k: 0.65, shake: 0.45 },
  leg: { n: 'Jambe', k: 0.7, slow: 0.7 },
};
// Portée (m) où un seul plomb de pompe dans la tête suffit. Au-delà, il faut en grouper plusieurs.
export const POMPE_HEAD = 12;
export const PRESETS = {
  Souple: { headKill: 0, regenMax: 100, killHeal: 40, lockTime: 3, botSkill: 0.35, botDamage: 8 },
  Exigeant: { headKill: 1, regenMax: 50, killHeal: 25, lockTime: 1.3, botSkill: 0.6, botDamage: 14 },
  Impitoyable: { headKill: 1, regenMax: 0, killHeal: 10, lockTime: 0.7, botSkill: 0.85, botDamage: 22 },
};
