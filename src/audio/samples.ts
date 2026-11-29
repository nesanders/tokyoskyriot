// Sample bank: every one-shot is rendered once at boot with OfflineAudioContext, then
// played back (and re-pitched) by the sequencer like a classic hardware sampler.

export type SampleBank = Record<string, AudioBuffer>;

const SR = 44100;

async function render(seconds: number, build: (ctx: OfflineAudioContext) => void, channels = 1): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(channels, Math.ceil(seconds * SR), SR);
  build(ctx);
  return ctx.startRendering();
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number, seed = 1): AudioBuffer {
  const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < d.length; i++) {
    s = (s * 9301 + 49297) % 233280;
    d[i] = (s / 233280) * 2 - 1;
  }
  return b;
}

function env(g: GainNode, t0: number, a: number, peak: number, d: number, sustain = 0, rel = 0.01) {
  const p = g.gain;
  p.setValueAtTime(0, t0);
  p.linearRampToValueAtTime(peak, t0 + a);
  p.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t0 + a + d);
  if (sustain) p.setTargetAtTime(0.0001, t0 + a + d, rel);
}

function shaper(ctx: BaseAudioContext, amount: number): WaveShaperNode {
  const ws = ctx.createWaveShaper();
  const n = 1024, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  ws.curve = curve;
  return ws;
}

// --- drums -----------------------------------------------------------------

const kick = () => render(0.5, (c) => {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(160, 0);
  o.frequency.exponentialRampToValueAtTime(48, 0.09);
  o.frequency.exponentialRampToValueAtTime(40, 0.4);
  const g = c.createGain(); env(g, 0, 0.002, 1, 0.42);
  const sh = shaper(c, 2.2);
  o.connect(g).connect(sh).connect(c.destination);
  o.start(0); o.stop(0.5);
  // click
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.02, 3);
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
  const ng = c.createGain(); env(ng, 0, 0.0005, 0.5, 0.012);
  n.connect(hp).connect(ng).connect(c.destination); n.start(0);
});

const snare = (tone = 190, snap = 0.9, len = 0.28) => render(len + 0.1, (c) => {
  const o = c.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(tone * 1.4, 0); o.frequency.exponentialRampToValueAtTime(tone, 0.04);
  const og = c.createGain(); env(og, 0, 0.001, 0.7, 0.1);
  o.connect(og).connect(c.destination); o.start(0); o.stop(0.3);
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, len + 0.1, 7);
  const bp = c.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = 1400;
  const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 4800; pk.gain.value = 6;
  const ng = c.createGain(); env(ng, 0, 0.001, snap, len);
  n.connect(bp).connect(pk).connect(ng).connect(c.destination); n.start(0);
});

const clap = () => render(0.4, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.4, 11);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.4;
  const g = c.createGain();
  g.gain.setValueAtTime(0, 0);
  for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(0.9, i * 0.011); g.gain.exponentialRampToValueAtTime(0.1, i * 0.011 + 0.009); }
  g.gain.setValueAtTime(0.8, 0.034); g.gain.exponentialRampToValueAtTime(0.0001, 0.3);
  n.connect(bp).connect(g).connect(c.destination); n.start(0);
});

const hat = (open: boolean) => render(open ? 0.45 : 0.09, (c) => {
  // 808-ish metallic cluster of square waves
  const ratios = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 10000; bp.Q.value = 0.8;
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
  const g = c.createGain(); env(g, 0, 0.001, 0.35, open ? 0.42 : 0.06);
  for (const r of ratios) {
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 40 * r * 4.1;
    o.connect(bp); o.start(0); o.stop(0.5);
  }
  bp.connect(hp).connect(g).connect(c.destination);
});

const shaker = () => render(0.12, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.12, 17);
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
  const g = c.createGain(); env(g, 0, 0.02, 0.35, 0.08);
  n.connect(hp).connect(g).connect(c.destination); n.start(0);
});

const crash = () => render(1.8, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 1.8, 23);
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4000;
  const g = c.createGain(); env(g, 0, 0.002, 0.5, 1.7);
  n.connect(hp).connect(g).connect(c.destination); n.start(0);
});

const tom = (f: number) => render(0.4, (c) => {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(f * 1.6, 0); o.frequency.exponentialRampToValueAtTime(f, 0.08);
  const g = c.createGain(); env(g, 0, 0.002, 0.8, 0.35);
  o.connect(g).connect(c.destination); o.start(0); o.stop(0.4);
});

// --- tonal one-shots (rendered at C, repitched by playbackRate) --------------

const C2 = 65.406, C3 = 130.81, C4 = 261.63;

const slapBass = () => render(0.7, (c) => {
  const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = C2;
  const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = C2 * 1.002;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
  lp.frequency.setValueAtTime(2600, 0); lp.frequency.exponentialRampToValueAtTime(380, 0.14);
  const g = c.createGain(); env(g, 0, 0.002, 0.8, 0.6);
  const sh = shaper(c, 1.8);
  o.connect(lp); o2.connect(lp); lp.connect(sh).connect(g).connect(c.destination);
  o.start(0); o2.start(0); o.stop(0.7); o2.stop(0.7);
  // slap transient
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.03, 5);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 2;
  const ng = c.createGain(); env(ng, 0, 0.0005, 0.6, 0.02);
  n.connect(bp).connect(ng).connect(c.destination); n.start(0);
});

const subBass = () => render(0.9, (c) => {
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = C2;
  const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = C2 * 2;
  const g = c.createGain(); env(g, 0, 0.005, 0.9, 0.85);
  const g2 = c.createGain(); g2.gain.value = 0.2;
  o.connect(g); o2.connect(g2).connect(g); g.connect(c.destination);
  o.start(0); o2.start(0); o.stop(0.9); o2.stop(0.9);
});

const epiano = () => render(1.6, (c) => {
  // two-op FM tine piano
  const car = c.createOscillator(); car.frequency.value = C4;
  const mod = c.createOscillator(); mod.frequency.value = C4 * 14;
  const mg = c.createGain(); mg.gain.setValueAtTime(C4 * 2.2, 0); mg.gain.exponentialRampToValueAtTime(C4 * 0.05, 0.4);
  mod.connect(mg).connect(car.frequency);
  const mod2 = c.createOscillator(); mod2.frequency.value = C4;
  const mg2 = c.createGain(); mg2.gain.value = C4 * 0.6;
  mod2.connect(mg2).connect(car.frequency);
  const g = c.createGain(); env(g, 0, 0.003, 0.55, 1.5);
  car.connect(g).connect(c.destination);
  for (const o of [car, mod, mod2]) { o.start(0); o.stop(1.6); }
});

const brass = () => render(0.6, (c) => {
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
  lp.frequency.setValueAtTime(600, 0); lp.frequency.linearRampToValueAtTime(4200, 0.04); lp.frequency.exponentialRampToValueAtTime(1500, 0.4);
  const g = c.createGain(); env(g, 0, 0.012, 0.35, 0.5);
  for (const d of [-9, -3, 3, 9]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = C4; o.detune.value = d;
    o.connect(lp); o.start(0); o.stop(0.6);
  }
  lp.connect(g).connect(c.destination);
});

const orchHit = () => render(0.9, (c) => {
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, 0); lp.frequency.exponentialRampToValueAtTime(700, 0.6);
  const g = c.createGain(); env(g, 0, 0.003, 0.4, 0.8);
  for (const m of [0.5, 1, 1.5, 2, 3]) for (const d of [-12, 12]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = C3 * m; o.detune.value = d;
    o.connect(lp); o.start(0); o.stop(0.9);
  }
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.2, 9);
  const ng = c.createGain(); env(ng, 0, 0.001, 0.3, 0.15);
  n.connect(ng).connect(lp);
  n.start(0);
  lp.connect(g).connect(c.destination);
});

const wahGuitar = () => render(0.25, (c) => {
  // muted funk "chicken scratch" through an envelope wah
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 5;
  bp.frequency.setValueAtTime(500, 0); bp.frequency.exponentialRampToValueAtTime(2600, 0.06); bp.frequency.exponentialRampToValueAtTime(900, 0.2);
  const g = c.createGain(); env(g, 0, 0.001, 0.9, 0.18);
  for (const m of [1, 1.498, 2, 2.378]) {
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = C3 * m;
    o.connect(bp); o.start(0); o.stop(0.25);
  }
  const sh = shaper(c, 3);
  bp.connect(sh).connect(g).connect(c.destination);
});

const lead = () => render(0.8, (c) => {
  const o = c.createOscillator(); o.type = 'square'; o.frequency.value = C4;
  const lfo = c.createOscillator(); lfo.frequency.value = 6;
  const lg = c.createGain(); lg.gain.setValueAtTime(0, 0); lg.gain.linearRampToValueAtTime(5, 0.3);
  lfo.connect(lg).connect(o.frequency);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const g = c.createGain(); env(g, 0, 0.005, 0.32, 0.7);
  o.connect(lp).connect(g).connect(c.destination);
  o.start(0); lfo.start(0); o.stop(0.8); lfo.stop(0.8);
});

const pad = () => render(2.5, (c) => {
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
  const g = c.createGain();
  g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.18, 0.35); g.gain.linearRampToValueAtTime(0.14, 2.0); g.gain.linearRampToValueAtTime(0, 2.5);
  for (const d of [-14, -5, 5, 14]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = C4; o.detune.value = d;
    o.connect(lp); o.start(0); o.stop(2.5);
  }
  lp.connect(g).connect(c.destination);
});

// --- vocal chops: formant synthesis --------------------------------------------

type Vowel = [number, number, number];
const VOWELS: Record<string, Vowel> = {
  a: [800, 1150, 2900], e: [400, 2000, 2550], i: [300, 2300, 3000], o: [450, 800, 2830], u: [325, 700, 2530], ae: [660, 1700, 2400],
};

/** A synthesised voiced syllable: optional fricative onset + gliding vowels. */
function voice(spec: { pitch: number; glide?: number; vowels: string[]; dur: number; onset?: 'h' | 'y' | 'g' | 'k' | 's' | null; gain?: number; growl?: number }) {
  return render(spec.dur + 0.15, (c) => {
    const out = c.createGain(); out.gain.value = spec.gain ?? 1;
    out.connect(c.destination);
    const src = c.createOscillator(); src.type = 'sawtooth';
    src.frequency.setValueAtTime(spec.pitch, 0);
    src.frequency.linearRampToValueAtTime(spec.pitch * (spec.glide ?? 1), spec.dur);
    const vib = c.createOscillator(); vib.frequency.value = 5.5;
    const vg = c.createGain(); vg.gain.value = spec.pitch * 0.015;
    vib.connect(vg).connect(src.frequency);
    const vgain = c.createGain();
    const on = spec.onset ? 0.05 : 0;
    vgain.gain.setValueAtTime(0, 0);
    vgain.gain.linearRampToValueAtTime(1, on + 0.02);
    vgain.gain.setValueAtTime(1, spec.dur * 0.75);
    vgain.gain.linearRampToValueAtTime(0, spec.dur);
    src.connect(vgain);
    const sh = shaper(c, spec.growl ?? 1.4);
    vgain.connect(sh);
    const fGains = [1, 0.55, 0.25];
    for (let k = 0; k < 3; k++) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9 + k * 3;
      const vs = spec.vowels;
      for (let i = 0; i < vs.length; i++) {
        const t = on + (i / Math.max(1, vs.length - 1)) * (spec.dur - on) * 0.8;
        const f = VOWELS[vs[i]][k];
        if (i === 0) bp.frequency.setValueAtTime(f, t); else bp.frequency.linearRampToValueAtTime(f, t);
      }
      const fg = c.createGain(); fg.gain.value = fGains[k] * 3.2;
      sh.connect(bp).connect(fg).connect(out);
    }
    if (spec.onset) {
      const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.12, 31);
      const f = c.createBiquadFilter();
      f.type = spec.onset === 's' ? 'highpass' : 'bandpass';
      f.frequency.value = spec.onset === 's' ? 5000 : spec.onset === 'k' || spec.onset === 'g' ? 1800 : 1200;
      f.Q.value = 1;
      const ng = c.createGain(); env(ng, 0, 0.004, spec.onset === 'h' ? 0.4 : 0.7, spec.onset === 'k' ? 0.03 : 0.07);
      n.connect(f).connect(ng).connect(out); n.start(0);
    }
    src.start(0); vib.start(0); src.stop(spec.dur + 0.1); vib.stop(spec.dur + 0.1);
  });
}

/** Turntable scratch by resampling a source buffer with a back-and-forth position curve. */
function scratch(src: AudioBuffer, pattern: 'baby' | 'chirp' | 'transform'): AudioBuffer {
  const sd = src.getChannelData(0);
  const dur = pattern === 'transform' ? 0.5 : 0.36;
  const out = new AudioBuffer({ length: Math.ceil(dur * SR), sampleRate: SR, numberOfChannels: 1 });
  const od = out.getChannelData(0);
  const span = Math.min(sd.length - 1, Math.floor(0.22 * SR));
  for (let i = 0; i < od.length; i++) {
    const t = i / od.length;
    let pos: number, gate = 1;
    if (pattern === 'baby') pos = 0.5 - 0.5 * Math.cos(t * Math.PI * 4);
    else if (pattern === 'chirp') { pos = Math.sin(t * Math.PI * 3) ** 2; gate = Math.sin(t * Math.PI * 3) > 0 ? 1 : 0.2; }
    else { pos = 0.5 - 0.5 * Math.cos(t * Math.PI * 2); gate = Math.floor(t * 14) % 2 ? 1 : 0; }
    const idx = pos * span;
    const i0 = Math.floor(idx), fr = idx - i0;
    const s = sd[i0] * (1 - fr) + sd[Math.min(sd.length - 1, i0 + 1)] * fr;
    od[i] = Math.max(-0.95, Math.min(0.95, s * gate * 1.3 * Math.min(1, (1 - t) * 8)));
  }
  return out;
}

const riser = () => render(2, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 2, 41);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4;
  bp.frequency.setValueAtTime(300, 0); bp.frequency.exponentialRampToValueAtTime(9000, 1.95);
  const g = c.createGain(); g.gain.setValueAtTime(0.01, 0); g.gain.exponentialRampToValueAtTime(0.7, 1.9); g.gain.linearRampToValueAtTime(0, 2);
  n.connect(bp).connect(g).connect(c.destination); n.start(0);
});

const vinyl = () => render(2, (c) => {
  const b = c.createBuffer(1, 2 * SR, SR);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.6 : 0) + (Math.random() * 2 - 1) * 0.012;
  const s = c.createBufferSource(); s.buffer = b;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
  s.connect(lp).connect(c.destination); s.start(0);
});

// --- SFX ---------------------------------------------------------------------

const thump = (f: number, len: number) => render(len, (c) => {
  const o = c.createOscillator(); o.frequency.setValueAtTime(f * 2, 0); o.frequency.exponentialRampToValueAtTime(f, 0.05);
  const g = c.createGain(); env(g, 0, 0.001, 0.9, len * 0.9);
  o.connect(g).connect(c.destination); o.start(0); o.stop(len);
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.05, 2);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
  const ng = c.createGain(); env(ng, 0, 0.001, 0.4, 0.04);
  n.connect(lp).connect(ng).connect(c.destination); n.start(0);
});

const clank = () => render(0.7, (c) => {
  const g = c.createGain(); env(g, 0, 0.001, 0.5, 0.65);
  for (const f of [520, 1310, 2150, 3420]) {
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    o.connect(g); o.start(0); o.stop(0.7);
  }
  g.connect(c.destination);
});

const swish = () => render(0.5, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.5, 13);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.5;
  bp.frequency.setValueAtTime(1800, 0); bp.frequency.exponentialRampToValueAtTime(6000, 0.25);
  const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.6, 0.08); g.gain.exponentialRampToValueAtTime(0.001, 0.45);
  n.connect(bp).connect(g).connect(c.destination); n.start(0);
});

const grindLoop = () => render(1.0, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 1, 19); n.loop = true;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 6;
  const bp2 = c.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 5200; bp2.Q.value = 8;
  const g = c.createGain(); g.gain.value = 0.8;
  n.connect(bp).connect(g); n.connect(bp2).connect(g);
  const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 1900;
  const og = c.createGain(); og.gain.value = 0.04;
  o.connect(og).connect(g);
  g.connect(c.destination);
  n.start(0); o.start(0); o.stop(1);
});

const rollLoop = () => render(1.0, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 1, 29);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const g = c.createGain(); g.gain.value = 1.0;
  // wheel clatter AM
  const lfo = c.createOscillator(); lfo.frequency.value = 22;
  const lg = c.createGain(); lg.gain.value = 0.3;
  lfo.connect(lg).connect(g.gain);
  n.connect(lp).connect(g).connect(c.destination);
  n.start(0); lfo.start(0); lfo.stop(1);
});

const blip = (f: number, len = 0.12, type: OscillatorType = 'square') => render(len, (c) => {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, 0); o.frequency.exponentialRampToValueAtTime(f * 1.5, len);
  const g = c.createGain(); env(g, 0, 0.002, 0.25, len * 0.9);
  o.connect(g).connect(c.destination); o.start(0); o.stop(len);
});

const whoosh = () => render(0.45, (c) => {
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.45, 37);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
  bp.frequency.setValueAtTime(400, 0); bp.frequency.exponentialRampToValueAtTime(2500, 0.2); bp.frequency.exponentialRampToValueAtTime(600, 0.44);
  const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.7, 0.15); g.gain.linearRampToValueAtTime(0, 0.45);
  n.connect(bp).connect(g).connect(c.destination); n.start(0);
});

export async function buildSampleBank(onProgress?: (p: number) => void): Promise<SampleBank> {
  const jobs: [string, () => Promise<AudioBuffer>][] = [
    ['kick', kick], ['snare', () => snare(190, 0.9, 0.24)], ['snare2', () => snare(240, 1, 0.16)], ['rim', () => snare(420, 0.4, 0.05)],
    ['clap', clap], ['hat', () => hat(false)], ['ohat', () => hat(true)], ['shaker', shaker], ['crash', crash],
    ['tomL', () => tom(90)], ['tomH', () => tom(150)],
    ['slap', slapBass], ['sub', subBass], ['ep', epiano], ['brass', brass], ['orch', orchHit], ['wah', wahGuitar], ['lead', lead], ['pad', pad],
    ['vHey', () => voice({ pitch: 210, glide: 1.15, vowels: ['e', 'i'], dur: 0.32, onset: 'h', growl: 2 })],
    ['vYeah', () => voice({ pitch: 170, glide: 0.8, vowels: ['i', 'e', 'ae', 'a'], dur: 0.5, onset: 'y', growl: 1.6 })],
    ['vUh', () => voice({ pitch: 140, glide: 0.85, vowels: ['u', 'a'], dur: 0.18, onset: null, growl: 2.5 })],
    ['vOh', () => voice({ pitch: 260, glide: 1.25, vowels: ['o', 'u'], dur: 0.4, onset: null })],
    ['vGo', () => voice({ pitch: 190, glide: 1.1, vowels: ['o', 'u'], dur: 0.3, onset: 'g', growl: 2 })],
    ['vAh', () => voice({ pitch: 330, glide: 1.0, vowels: ['a', 'a', 'ae'], dur: 0.36, onset: null, gain: 0.8 })],
    ['vKo', () => voice({ pitch: 300, glide: 0.9, vowels: ['o'], dur: 0.16, onset: 'k', growl: 1.5 })],
    ['vSay', () => voice({ pitch: 230, glide: 0.95, vowels: ['e', 'i'], dur: 0.28, onset: 's' })],
    ['riser', riser], ['vinyl', vinyl],
    ['thump', () => thump(70, 0.25)], ['land', () => thump(55, 0.18)], ['bounce', () => thump(110, 0.14)],
    ['clank', clank], ['swish', swish], ['grind', grindLoop], ['roll', rollLoop], ['whoosh', whoosh],
    ['blipHi', () => blip(880)], ['blipLo', () => blip(440)], ['ding', () => blip(1320, 0.3, 'triangle')], ['tick', () => blip(2000, 0.03)],
  ];
  const bank: SampleBank = {};
  let done = 0;
  // render in small parallel batches to keep the main thread responsive
  for (let i = 0; i < jobs.length; i += 6) {
    const batch = jobs.slice(i, i + 6);
    const res = await Promise.all(batch.map(([, f]) => f()));
    batch.forEach(([k], j) => { bank[k] = res[j]; });
    done += batch.length;
    onProgress?.(done / jobs.length);
  }
  // tame anything that renders hotter than full scale
  for (const b of Object.values(bank)) {
    for (let ch = 0; ch < b.numberOfChannels; ch++) {
      const d = b.getChannelData(ch);
      let pk = 0;
      for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
      if (pk > 0.95) { const k = 0.95 / pk; for (let i = 0; i < d.length; i++) d[i] *= k; }
    }
  }
  bank.scratchBaby = scratch(bank.vAh, 'baby');
  bank.scratchChirp = scratch(bank.vHey, 'chirp');
  bank.scratchTrans = scratch(bank.vYeah, 'transform');
  return bank;
}
