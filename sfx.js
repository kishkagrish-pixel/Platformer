// Простые синтезированные звуки (WebAudio) — без внешних файлов.
import { getSettings } from './storage.js';

let ctx = null;
let master = null;
let noiseBuf = null;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) {
    ctx = null;
  }
}

function tone(freq, dur, type = 'square', vol = 0.3, to = null, delay = 0) {
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.3, cutoff = 4000, type = 'lowpass', delay = 0) {
  const t0 = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t0); s.stop(t0 + dur + 0.02);
}

const LAST = {};
const PRESETS = {
  swing: () => noise(0.09, 0.18, 1800, 'highpass'),
  hit: () => { tone(160, 0.09, 'square', 0.25, 60); noise(0.06, 0.2, 3000); },
  crit: () => { tone(300, 0.14, 'sawtooth', 0.25, 90); noise(0.1, 0.3, 5000); },
  jump: () => tone(280, 0.12, 'sine', 0.22, 560),
  djump: () => tone(420, 0.12, 'sine', 0.22, 840),
  dash: () => noise(0.15, 0.25, 2500, 'bandpass'),
  coin: () => { tone(988, 0.06, 'square', 0.12); tone(1319, 0.12, 'square', 0.12, null, 0.05); },
  pickup: () => { tone(523, 0.08, 'triangle', 0.25); tone(784, 0.14, 'triangle', 0.25, null, 0.07); },
  hurt: () => { tone(220, 0.22, 'sawtooth', 0.28, 70); noise(0.12, 0.2, 1200); },
  death: () => tone(330, 0.7, 'sawtooth', 0.3, 40),
  cast: () => tone(500, 0.16, 'sine', 0.25, 1000),
  boom: () => { noise(0.35, 0.5, 900); tone(90, 0.3, 'sine', 0.4, 30); },
  nomana: () => tone(130, 0.08, 'square', 0.15),
  chest: () => { tone(392, 0.1, 'triangle', 0.25); tone(523, 0.1, 'triangle', 0.25, null, 0.09); tone(784, 0.2, 'triangle', 0.25, null, 0.18); },
  checkpoint: () => { tone(523, 0.1, 'triangle', 0.25); tone(659, 0.1, 'triangle', 0.25, null, 0.1); tone(784, 0.2, 'triangle', 0.25, null, 0.2); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.28, null, i * 0.13)); },
  boss: () => { tone(70, 0.9, 'sawtooth', 0.35, 45); noise(0.8, 0.25, 500); },
  swap: () => tone(600, 0.06, 'square', 0.15, 900),
  gate: () => noise(0.4, 0.4, 600),
  ui: () => tone(660, 0.05, 'square', 0.12),
  uiok: () => { tone(660, 0.05, 'square', 0.14); tone(990, 0.08, 'square', 0.14, null, 0.05); },
  life: () => { [660, 880, 1320].forEach((f, i) => tone(f, 0.1, 'square', 0.15, null, i * 0.08)); },
};

export function sfx(name) {
  if (!ctx || !getSettings().sound) return;
  const p = PRESETS[name];
  if (!p) return;
  const now = ctx.currentTime;
  if (LAST[name] && now - LAST[name] < 0.04) return;
  LAST[name] = now;
  try { p(); } catch (e) { /* ignore */ }
}
