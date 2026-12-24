// Tous les sons sont synthétisés : aucun fichier à charger, à remplacer plus tard par de vrais enregistrements.
let ac,
  out,
  lp,
  nb,
  vol = 0.6;
export function start() {
  if (ac) {
    ac.resume();
    return;
  }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 18000;
  const c = ac.createDynamicsCompressor();
  out = ac.createGain();
  out.gain.value = vol;
  lp.connect(c);
  c.connect(out);
  out.connect(ac.destination);
  nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export const volume = (v) => {
  vol = v;
  if (out) out.gain.value = v;
};
export function slow(on) {
  if (ac) lp.frequency.setTargetAtTime(on ? 900 : 18000, ac.currentTime, 0.08);
}
let pan = 0,
  behind = 0;
// joue un son à gauche ou à droite selon sa position à l'écran
export function from(side, fn, back = 0) {
  pan = Math.max(-0.85, Math.min(0.85, side));
  behind = back;
  fn();
  pan = behind = 0;
}
// suite d'un son : elle garde le côté et le volume du début
const later = (ms, fn) => {
  const o = [pan, behind, part];
  setTimeout(() => {
    const q = [pan, behind, part];
    [pan, behind, part] = o;
    fn();
    [pan, behind, part] = q;
  }, ms);
};
const plug = (a) => {
  if (behind > 0.15) {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 9000 * Math.pow(0.17, behind);
    a.connect(f);
    a = f;
  }
  if (!pan || !ac.createStereoPanner) return a.connect(lp);
  const p = ac.createStereoPanner();
  p.pan.value = pan;
  a.connect(p);
  p.connect(lp);
};
// volume propre à chaque famille de sons
export const parts = { vArm: 1, vMov: 1, vImp: 1, vUi: 1 };
let part = 1;
let rate = 1;
export const setRate = (r) => (rate = r);
function noise(t, f, q, g, type = 'bandpass', f2) {
  if (!ac || !(g *= part)) return;
  const n = ac.currentTime,
    s = ac.createBufferSource(),
    b = ac.createBiquadFilter(),
    a = ac.createGain();
  s.buffer = nb;
  s.playbackRate.value = rate;
  b.type = type;
  b.frequency.value = f * rate;
  if (f2) b.frequency.exponentialRampToValueAtTime(f2 * rate, n + t);
  b.Q.value = q;
  a.gain.setValueAtTime(g, n);
  a.gain.exponentialRampToValueAtTime(0.0008, n + t / Math.sqrt(rate));
  s.connect(b);
  b.connect(a);
  plug(a);
  s.start(n, Math.random() * 0.6, t / Math.sqrt(rate) + 0.05);
}
function tone(t, f, f2, g, type = 'sine') {
  if (!ac || !(g *= part)) return;
  const n = ac.currentTime,
    o = ac.createOscillator(),
    a = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f * rate, n);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f2 * rate), n + t);
  a.gain.setValueAtTime(g, n);
  a.gain.exponentialRampToValueAtTime(0.0008, n + t);
  o.connect(a);
  plug(a);
  o.start(n);
  o.stop(n + t + 0.02);
}
export const S = {
  pistolet() {
    noise(0.17, 2100, 0.7, 0.62, 'bandpass', 560);
    tone(0.11, 190, 52, 0.62);
    noise(0.03, 5200, 2, 0.1, 'bandpass', 3800);
  },
  fusil() {
    noise(0.13, 1900, 0.6, 0.5, 'bandpass', 500);
    tone(0.11, 160, 48, 0.6);
  },
  pompe() {
    noise(0.38, 1200, 0.5, 0.9, 'lowpass', 220);
    tone(0.22, 120, 36, 0.9);
  },
  swing() {
    noise(0.13, 900, 0.9, 0.32, 'bandpass', 2400);
  },
  butt() {
    noise(0.08, 700, 1.2, 0.85, 'lowpass', 180);
    tone(0.14, 130, 45, 0.7);
  },
  sniper() {
    noise(0.5, 1500, 0.5, 0.95, 'lowpass', 260);
    noise(0.07, 4200, 0.8, 0.5);
    tone(0.26, 150, 34, 0.9);
  },
  bolt() {
    noise(0.035, 3000, 2.4, 0.26);
    later(150, () => noise(0.04, 2100, 2.4, 0.3));
    later(330, () => noise(0.04, 2700, 2.4, 0.3));
  },
  // tir adverse : chaque arme a sa signature, et la distance l'assourdit
  enemy(d, id) {
    const g = 0.42 / (1 + d * 0.09),
      m = 1 / (1 + d * 0.018); // de loin, il ne reste que les graves
    if (id === 'pompe') {
      noise(0.36, 1100 * m, 0.5, g * 1.5, 'lowpass', 200);
      tone(0.2, 115, 38, g * 1.4);
    } else if (id === 'sniper') {
      noise(0.05, 4600 * m, 0.8, g * 1.3); // claquement
      noise(0.75, 1300 * m, 0.4, g * 1.5, 'lowpass', 180); // longue traîne
      tone(0.24, 140, 36, g * 1.3);
    } else if (id === 'pistolet') {
      noise(0.13, 2300 * m, 0.8, g, 'bandpass', 700);
      tone(0.07, 210, 70, g * 0.7);
    } else noise(0.14, 1500 * m, 0.65, g, 'bandpass', 420), tone(0.09, 150, 52, g * 0.7);
  },
  // le verrou qu'on réarme : la fenêtre pour sortir
  boltAt(d) {
    const g = 0.42 / (1 + d * 0.05);
    noise(0.035, 3000, 2.4, g);
    later(150, () => noise(0.045, 2000, 2.4, g * 1.1));
    later(330, () => noise(0.045, 2700, 2.4, g * 1.1));
  },
  // balle qui frôle
  whiz(d, big) {
    const g = (big ? 0.55 : 0.34) * (1 - d / 2);
    noise(big ? 0.2 : 0.11, big ? 5200 : 4300, 1.6, g, 'bandpass', big ? 700 : 1100);
  },
  tink(g, big) {
    tone(0.07, (big ? 2300 : 3900) + Math.random() * 500, big ? 1700 : 3100, g, 'triangle');
  },
  hit() {
    tone(0.05, 1500, 900, 0.14, 'triangle');
  },
  head() {
    tone(0.22, 2500, 1250, 0.3, 'triangle');
    noise(0.09, 3600, 1.2, 0.35);
    tone(0.12, 190, 70, 0.5);
  },
  kill() {
    tone(0.16, 700, 1300, 0.16, 'triangle');
  },
  steel() {
    tone(0.5, 1850 + Math.random() * 300, 1700, 0.16, 'triangle');
    tone(0.35, 2900, 2800, 0.07);
  },
  wall(d) {
    noise(0.06, 3200, 1, 0.18 / (1 + d * 0.12));
  },
  hurt() {
    tone(0.16, 130, 55, 0.6);
    noise(0.1, 500, 0.8, 0.25);
  },
  step(g) {
    noise(0.05, 260, 0.9, g, 'lowpass');
  },
  land() {
    noise(0.14, 320, 0.6, 0.5, 'lowpass');
    tone(0.1, 90, 45, 0.4);
  },
  woosh() {
    noise(0.32, 600, 0.9, 0.3, 'bandpass', 1700);
  },
  slide() {
    noise(0.45, 900, 0.5, 0.22, 'bandpass', 300);
  },
  cloth() {
    noise(0.12, 1400, 0.6, 0.1);
  },
  lock() {
    tone(0.5, 900, 1900, 0.13, 'sawtooth');
  },
  bt() {
    tone(0.7, 420, 60, 0.35);
    noise(0.6, 1500, 0.5, 0.18, 'bandpass', 120);
  },
  btOff() {
    tone(0.35, 80, 360, 0.22);
  },
  reload() {
    noise(0.04, 2600, 2, 0.3);
    later(420, () => noise(0.05, 1800, 2, 0.35));
  },
  dry() {
    noise(0.03, 3500, 3, 0.2);
  },
  glass() {
    for (let i = 0; i < 7; i++) later(i * 28, () => tone(0.18, 2600 + Math.random() * 3200, 2200, 0.07, 'triangle'));
    noise(0.35, 5200, 0.6, 0.4, 'highpass');
  },
  gate() {
    tone(0.12, 740, 740, 0.16, 'triangle');
    setTimeout(() => tone(0.18, 1110, 1110, 0.16, 'triangle'), 90);
  },
  win() {
    [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => tone(0.25, f, f, 0.16, 'triangle'), i * 95));
  },
  fail() {
    tone(0.3, 300, 130, 0.2, 'triangle');
  },
  tick() {
    noise(0.018, 3400, 2.5, 0.16);
  },
  pop() {
    tone(0.08, 500, 900, 0.1, 'triangle');
  },
};

const FAM = {
  vArm: ['pistolet', 'fusil', 'pompe', 'sniper', 'bolt', 'enemy', 'boltAt', 'reload', 'dry'],
  vMov: ['step', 'land', 'woosh', 'slide', 'cloth', 'swing'],
  vImp: ['butt', 'hit', 'head', 'kill', 'steel', 'wall', 'hurt', 'glass', 'pop', 'whiz', 'tink'],
  vUi: ['lock', 'bt', 'btOff', 'gate', 'win', 'fail', 'tick'],
};
for (const k in FAM)
  for (const n of FAM[k]) {
    const f = S[n];
    S[n] = (...a) => {
      part = parts[k];
      f.apply(S, a);
      part = 1;
    };
  }
