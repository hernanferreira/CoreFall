// Each score defines its own pulse, register, timbre and eight-note phrase.
const scores = [
  [84, 38, 'sawtooth', [0, 0, 1, 0, 7, 6, 1, 0]],
  [104, 48, 'triangle', [0, 7, 12, 7, 3, 10, 7, 2]],
  [96, 43, 'sine', [0, 12, 6, 7, 0, 3, 10, 6]],
  [90, 53, 'sine', [0, 4, 7, 11, 9, 7, 4, 2]],
  [126, 40, 'square', [0, 0, 7, 3, 0, 10, 5, 7]],
  [102, 54, 'triangle', [0, 12, 2, 9, 7, 14, 2, 5]],
  [76, 55, 'sine', [0, 7, 14, 16, 11, 7, 4, 9]],
  [136, 41, 'sawtooth', [0, 3, 0, 7, 5, 0, 10, 7]],
  [112, 46, 'triangle', [0, 7, 1, 8, 3, 10, 6, 12]],
];
let ctx,
  master,
  bus,
  volume = 0.35,
  score = -1,
  beat = 0,
  next = 0;
try {
  volume = Number(localStorage.getItem('corefall.volume') ?? volume);
} catch {}
export function setVolume(value) {
  volume = Math.max(0, Math.min(1, value));
  if (master) master.gain.value = volume;
  try {
    localStorage.setItem('corefall.volume', String(volume));
  } catch {}
}
export const getVolume = () => volume;
export function enableAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!ctx) {
    ctx = new Audio();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  ctx.resume().catch(() => {});
}
function note(out, type, hz, endHz, at, length, level) {
  const osc = ctx.createOscillator(),
    env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  osc.frequency.exponentialRampToValueAtTime(endHz, at + length);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(level, at + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(env);
  env.connect(out);
  osc.start(at);
  osc.stop(at + length + 0.02);
  osc.onended = () => {
    osc.disconnect();
    env.disconnect();
  };
}
export function music(id) {
  if (!ctx || id === score) return;
  if (bus) {
    const old = bus;
    old.gain.setTargetAtTime(0.001, ctx.currentTime, 0.1);
    setTimeout(() => old.disconnect(), 650);
  }
  bus = ctx.createGain();
  bus.connect(master);
  bus.gain.value = 0.7;
  score = id;
  beat = 0;
  next = ctx.currentTime + 0.04;
}
export function tickMusic() {
  if (!ctx || score < 0 || ctx.state !== 'running' || document.hidden) return;
  const [bpm, root, type, phrase] = scores[score],
    step = 30 / bpm;
  next = Math.max(next, ctx.currentTime);
  while (next < ctx.currentTime + 0.12) {
    const hz = (n) => 440 * 2 ** ((root + n - 69) / 12);
    const pitch = hz(phrase[beat % 8] + (beat % 32 >= 24 ? 5 : 0));
    note(bus, type, pitch * 2, pitch * 2, next, step * 0.92, 0.12);
    if (beat % 4 === 0) note(bus, 'sine', hz(0), hz(0), next, step * 3, 0.22);
    if (beat % 2 === 0) note(bus, 'triangle', 90, 36, next, 0.11, 0.15);
    beat++;
    next += step;
  }
}
export function effect(recovered = false) {
  if (!ctx) return;
  note(
    master,
    recovered ? 'sine' : 'sawtooth',
    recovered ? 320 : 145,
    recovered ? 550 : 38,
    ctx.currentTime,
    recovered ? 0.18 : 0.24,
    0.3,
  );
  if (!recovered) note(master, 'square', 870, 175, ctx.currentTime, 0.07, 0.09);
}
export function transferSound(stage) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (stage === 'launch') {
    note(master, 'triangle', 120, 32, t, 0.22, 0.34);
    note(master, 'sine', 58, 210, t + 0.15, 1.65, 0.25);
    note(master, 'triangle', 112, 380, t + 0.24, 1.3, 0.1);
  } else {
    note(master, 'triangle', 135, 42, t, 0.23, 0.32);
    note(master, 'sine', 440, 440, t + 0.16, 0.27, 0.17);
    note(master, 'sine', 660, 660, t + 0.34, 0.36, 0.15);
  }
}
