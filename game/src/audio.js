// audio.js — all sound is synthesized with WebAudio: no audio files, no network.
// Chop thunks, pickup plinks, wolf howls, fire crackle, and a low night drone.
export function createAudio() {
  return { ctx: null, master: null, muted: false, fireGain: null, droneOsc: null };
}

function ensure(a) {
  if (a.ctx) {
    if (a.ctx.state === 'suspended') a.ctx.resume();
    return true;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    a.ctx = new Ctx();
    a.master = a.ctx.createGain();
    a.master.gain.value = 0.5;
    a.master.connect(a.ctx.destination);
    startAmbience(a);
    return true;
  } catch {
    return false;
  }
}

function startAmbience(a) {
  // A soft brown-noise bed for wind, plus a low drone that deepens at night.
  const len = a.ctx.sampleRate * 2;
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = a.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 320;
  const g = a.ctx.createGain();
  g.gain.value = 0.05;
  src.connect(lp).connect(g).connect(a.master);
  src.start();
  a.windGain = g;

  a.droneOsc = a.ctx.createOscillator();
  a.droneOsc.type = 'sine';
  a.droneOsc.frequency.value = 55;
  const dg = a.ctx.createGain();
  dg.gain.value = 0.0;
  a.droneOsc.connect(dg).connect(a.master);
  a.droneOsc.start();
  a.droneGain = dg;
}

export function setNightMix(a, nightAmount) {
  if (!a.ctx) return;
  a.droneGain.gain.linearRampToValueAtTime(0.05 * nightAmount, a.ctx.currentTime + 1);
  a.windGain.gain.linearRampToValueAtTime(0.05 + 0.03 * nightAmount, a.ctx.currentTime + 1);
}

function tone(a, freq, dur, type, vol, slideTo) {
  if (!ensure(a) || a.muted) return;
  const t = a.ctx.currentTime;
  const o = a.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noiseBurst(a, dur, vol, filterFreq) {
  if (!ensure(a) || a.muted) return;
  const t = a.ctx.currentTime;
  const len = Math.floor(a.ctx.sampleRate * dur);
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const f = a.ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  const g = a.ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.master);
  src.start(t);
}

export const sfx = {
  chop(a) { noiseBurst(a, 0.12, 0.5, 900); tone(a, 140, 0.1, 'triangle', 0.25, 70); },
  pickup(a) { tone(a, 660, 0.09, 'sine', 0.3, 990); },
  eat(a) { tone(a, 300, 0.12, 'sine', 0.3, 180); tone(a, 420, 0.1, 'sine', 0.2, 240); },
  craft(a) { tone(a, 520, 0.08, 'triangle', 0.3); setTimeout(() => tone(a, 780, 0.12, 'triangle', 0.3), 90); },
  fire(a) { noiseBurst(a, 0.5, 0.25, 2400); tone(a, 220, 0.4, 'sawtooth', 0.08, 110); },
  hurt(a) { tone(a, 180, 0.25, 'sawtooth', 0.35, 60); },
  wolfDie(a) { tone(a, 300, 0.5, 'sawtooth', 0.25, 60); },
  howl(a) {
    if (!ensure(a) || a.muted) return;
    const t = a.ctx.currentTime;
    const o = a.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(420, t);
    o.frequency.linearRampToValueAtTime(640, t + 0.7);
    o.frequency.linearRampToValueAtTime(380, t + 1.4);
    const g = a.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.5);
    o.connect(g).connect(a.master);
    o.start(t);
    o.stop(t + 1.6);
  },
  dawn(a) { tone(a, 392, 0.3, 'sine', 0.25); setTimeout(() => tone(a, 523, 0.35, 'sine', 0.25), 180); setTimeout(() => tone(a, 659, 0.4, 'sine', 0.25), 360); },
  dusk(a) { tone(a, 330, 0.4, 'sine', 0.22, 220); },
  click(a) { tone(a, 800, 0.05, 'square', 0.12); },
};

export function unlockAudio(a) { ensure(a); }
export function toggleMute(a) {
  a.muted = !a.muted;
  if (a.master) a.master.gain.value = a.muted ? 0 : 0.5;
  return a.muted;
}
