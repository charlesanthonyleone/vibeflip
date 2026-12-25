/* VibeFlip stem renderer — musical multi-stem loops via sample synthesis. */

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function n(name, oct) {
  const accidental = name.includes("#") ? 1 : name.includes("b") ? -1 : 0;
  const letter = name[0];
  return 12 * (oct + 1) + NOTE[letter] + accidental;
}

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function tanhMix(x) {
  return Math.tanh(x);
}

function envAR(t, attack, release, dur) {
  if (t < 0 || t > dur) return 0;
  if (t < attack) return t / attack;
  const relStart = Math.max(attack, dur - release);
  if (t > relStart) return Math.max(0, 1 - (t - relStart) / release);
  return 1;
}

function writeStereo(L, R, i, sample, pan) {
  if (i < 0 || i >= L.length) return;
  const p = clamp(pan, -1, 1);
  const left = Math.cos(((p + 1) * Math.PI) / 4);
  const right = Math.sin(((p + 1) * Math.PI) / 4);
  L[i] += sample * left;
  R[i] += sample * right;
}

function addKick(L, R, sr, startSec, amp) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(0.38 * sr);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const freq = 148 * Math.exp(-t * 18) + 42;
    const body = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 8.5);
    const click = Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 70) * 0.18;
    writeStereo(L, R, start + i, (body + click) * amp, 0);
  }
}

function addSnare(L, R, sr, startSec, amp, rng) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(0.22 * sr);
  let noiseState = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    noiseState = noiseState * 0.6 + (rng() * 2 - 1) * 0.4;
    const tone = Math.sin(2 * Math.PI * 196 * t) * Math.exp(-t * 16);
    const noise = noiseState * Math.exp(-t * 14);
    writeStereo(L, R, start + i, (tone * 0.45 + noise * 0.8) * amp, 0.04);
  }
}

function addHat(L, R, sr, startSec, amp, open, rng) {
  const start = Math.floor(startSec * sr);
  const dur = open ? 0.18 : 0.045;
  const len = Math.floor(dur * sr);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = rng() * 2 - 1;
    hp = 0.85 * (hp + white - prev);
    prev = white;
    const env = Math.exp(-t * (open ? 12 : 55));
    writeStereo(L, R, start + i, hp * env * amp, 0.28);
  }
}

function addRim(L, R, sr, startSec, amp) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(0.06 * sr);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const s = Math.sin(2 * Math.PI * 820 * t) * Math.exp(-t * 48);
    writeStereo(L, R, start + i, s * amp, -0.12);
  }
}

function addBass(L, R, sr, startSec, dur, midi, amp, tone) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  const freq = midiToFreq(midi);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const e = envAR(t, 0.008, 0.08, dur) * Math.exp(-t * 0.6);
    const saw = 2 * ((freq * t) % 1) - 1;
    const sine = Math.sin(2 * Math.PI * freq * t);
    const raw = tone === "sub" ? sine * 0.85 + saw * 0.15 : sine * 0.45 + saw * 0.55;
    lp += (raw - lp) * 0.12;
    writeStereo(L, R, start + i, lp * e * amp, 0);
  }
}

function addPiano(L, R, sr, startSec, dur, midi, amp, pan) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  const freq = midiToFreq(midi);
  const partials = [1, 2, 3, 4.02, 5.04, 6.1];
  const weights = [1, 0.45, 0.22, 0.12, 0.07, 0.04];
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const e = envAR(t, 0.004, 0.18, dur) * Math.exp(-t * 1.8);
    let s = 0;
    for (let p = 0; p < partials.length; p++) {
      s += Math.sin(2 * Math.PI * freq * partials[p] * t) * weights[p] * Math.exp(-t * (1.2 + p * 0.7));
    }
    writeStereo(L, R, start + i, s * e * amp, pan);
  }
}

function addRhodes(L, R, sr, startSec, dur, midi, amp, pan) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  const freq = midiToFreq(midi);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const e = envAR(t, 0.01, 0.22, dur) * Math.exp(-t * 1.15);
    const bell = Math.sin(2 * Math.PI * freq * 2.01 * t) * Math.exp(-t * 4.5) * 0.25;
    const body = Math.sin(2 * Math.PI * freq * t) + 0.18 * Math.sin(2 * Math.PI * freq * 3 * t);
    writeStereo(L, R, start + i, (body + bell) * e * amp, pan);
  }
}

function addPad(L, R, sr, startSec, dur, midi, amp, pan) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  const freq = midiToFreq(midi);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const e = envAR(t, 0.35, 0.5, dur);
    const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 4.6 * t);
    const a = Math.sin(2 * Math.PI * freq * vib * t);
    const b = Math.sin(2 * Math.PI * freq * 1.005 * t);
    const c = 0.25 * Math.sin(2 * Math.PI * freq * 2 * t);
    writeStereo(L, R, start + i, (a * 0.5 + b * 0.5 + c) * e * amp, pan);
  }
}

function addLead(L, R, sr, startSec, dur, midi, amp, pan, bright) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  const freq = midiToFreq(midi);
  let lp = 0;
  const cutoff = bright ? 0.28 : 0.16;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const e = envAR(t, 0.02, 0.12, dur);
    const vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.2 * t);
    const saw = 2 * ((freq * vib * t) % 1) - 1;
    const sq = Math.sin(2 * Math.PI * freq * vib * t) > 0 ? 0.35 : -0.35;
    lp += ((saw * 0.7 + sq) - lp) * cutoff;
    writeStereo(L, R, start + i, lp * e * amp, pan);
  }
}

function addPluck(L, R, sr, startSec, dur, midi, amp, pan, rng) {
  const freq = midiToFreq(midi);
  const period = Math.max(2, Math.round(sr / freq));
  const delay = new Float32Array(period);
  for (let i = 0; i < period; i++) delay[i] = rng() * 2 - 1;
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const next = (idx + 1) % period;
    const sample = delay[idx];
    delay[idx] = 0.996 * 0.5 * (delay[idx] + delay[next]);
    idx = next;
    const t = i / sr;
    const e = Math.exp(-t * 1.4) * envAR(t, 0.002, 0.08, dur);
    writeStereo(L, R, start + i, sample * e * amp, pan);
  }
}

function addStrings(L, R, sr, startSec, dur, midi, amp, pan) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(dur * sr);
  const freq = midiToFreq(midi);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const e = envAR(t, 0.45, 0.55, dur);
    const vib = 1 + 0.005 * Math.sin(2 * Math.PI * 5 * t + midi);
    let s = 0;
    s += Math.sin(2 * Math.PI * freq * 0.997 * vib * t);
    s += Math.sin(2 * Math.PI * freq * 1.003 * vib * t);
    s += 0.35 * Math.sin(2 * Math.PI * freq * 2 * t);
    s += 0.12 * Math.sin(2 * Math.PI * freq * 3 * t);
    writeStereo(L, R, start + i, s * 0.28 * e * amp, pan);
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalize(L, R, peak = 0.89) {
  let max = 0.0001;
  for (let i = 0; i < L.length; i++) {
    max = Math.max(max, Math.abs(L[i]), Math.abs(R[i]));
  }
  const g = peak / max;
  for (let i = 0; i < L.length; i++) {
    L[i] = tanhMix(L[i] * g);
    R[i] = tanhMix(R[i] * g);
  }
}

function chordNotes(rootMidi, quality) {
  if (quality === "min") return [rootMidi, rootMidi + 3, rootMidi + 7];
  if (quality === "maj") return [rootMidi, rootMidi + 4, rootMidi + 7];
  if (quality === "min7") return [rootMidi, rootMidi + 3, rootMidi + 7, rootMidi + 10];
  if (quality === "maj7") return [rootMidi, rootMidi + 4, rootMidi + 7, rootMidi + 11];
  return [rootMidi, rootMidi + 4, rootMidi + 7];
}

export const SHOWCASE_TRACKS = [
  {
    id: "neon-afterglow",
    title: "Neon Afterglow",
    subtitle: "Synth-pop · A minor · 108 BPM",
    bpm: 108,
    bars: 8,
    seed: 11,
    progression: [
      { root: n("A", 3), q: "min7" },
      { root: n("F", 3), q: "maj7" },
      { root: n("C", 3), q: "maj" },
      { root: n("G", 3), q: "maj" },
    ],
    melody: [n("A", 4), n("C", 5), n("E", 5), n("D", 5), n("C", 5), n("A", 4), n("G", 4), n("E", 4)],
    style: "pop",
  },
  {
    id: "harbor-lights",
    title: "Harbor Lights",
    subtitle: "Warm soul · D major · 92 BPM",
    bpm: 92,
    bars: 8,
    seed: 29,
    progression: [
      { root: n("D", 3), q: "maj7" },
      { root: n("A", 3), q: "maj" },
      { root: n("B", 3), q: "min7" },
      { root: n("G", 3), q: "maj7" },
    ],
    melody: [n("F#", 4), n("A", 4), n("B", 4), n("A", 4), n("F#", 4), n("E", 4), n("D", 4), n("A", 4)],
    style: "soul",
  },
  {
    id: "midnight-circuit",
    title: "Midnight Circuit",
    subtitle: "Club drive · F minor · 124 BPM",
    bpm: 124,
    bars: 8,
    seed: 47,
    progression: [
      { root: n("F", 3), q: "min" },
      { root: n("Db", 3), q: "maj" },
      { root: n("Ab", 3), q: "maj" },
      { root: n("Eb", 3), q: "maj" },
    ],
    melody: [n("F", 5), n("Eb", 5), n("Db", 5), n("C", 5), n("Ab", 4), n("C", 5), n("Db", 5), n("F", 5)],
    style: "club",
  },
];

function emptyBuffers(len) {
  return { L: new Float32Array(len), R: new Float32Array(len) };
}

export function renderTrackStems(track, sampleRate = 44100) {
  const beat = 60 / track.bpm;
  const duration = track.bars * 4 * beat;
  const len = Math.floor(duration * sampleRate);
  const rng = mulberry32(track.seed);
  const drums = emptyBuffers(len);
  const bass = emptyBuffers(len);
  const keys = emptyBuffers(len);
  const lead = emptyBuffers(len);
  const acoustic = emptyBuffers(len);
  const strings = emptyBuffers(len);

  for (let bar = 0; bar < track.bars; bar++) {
    const chord = track.progression[bar % track.progression.length];
    const notes = chordNotes(chord.root, chord.q);
    const barStart = bar * 4 * beat;

    for (let b = 0; b < 4; b++) {
      const t = barStart + b * beat;
      if (track.style === "club") {
        addKick(drums.L, drums.R, sampleRate, t, 0.95);
        if (b === 1 || b === 3) addSnare(drums.L, drums.R, sampleRate, t, 0.55, rng);
        addHat(drums.L, drums.R, sampleRate, t, 0.16, false, rng);
        addHat(drums.L, drums.R, sampleRate, t + beat * 0.5, 0.12, b === 3, rng);
      } else if (track.style === "soul") {
        if (b === 0 || b === 2) addKick(drums.L, drums.R, sampleRate, t, 0.72);
        if (b === 1 || b === 3) addRim(drums.L, drums.R, sampleRate, t, 0.42);
        addHat(drums.L, drums.R, sampleRate, t + beat * 0.5, 0.1, false, rng);
      } else {
        addKick(drums.L, drums.R, sampleRate, t, 0.88);
        if (b === 1 || b === 3) addSnare(drums.L, drums.R, sampleRate, t, 0.5, rng);
        addHat(drums.L, drums.R, sampleRate, t, 0.14, false, rng);
        addHat(drums.L, drums.R, sampleRate, t + beat * 0.5, 0.1, false, rng);
      }

      const bassNote = chord.root - 12;
      addBass(bass.L, bass.R, sampleRate, t, beat * 0.92, bassNote, track.style === "club" ? 0.55 : 0.42, track.style === "club" ? "sub" : "warm");
      if (track.style !== "soul") {
        addBass(bass.L, bass.R, sampleRate, t + beat * 0.5, beat * 0.4, bassNote + 7, 0.18, "warm");
      }
    }

    notes.forEach((midi, idx) => {
      const pan = (idx - 1) * 0.28;
      if (track.style === "soul") {
        addRhodes(keys.L, keys.R, sampleRate, barStart, beat * 3.8, midi + 12, 0.16, pan);
      } else {
        addPad(keys.L, keys.R, sampleRate, barStart, beat * 3.9, midi + 12, 0.13, pan);
        addPiano(keys.L, keys.R, sampleRate, barStart, beat * 1.6, midi + 12, 0.12, pan);
      }
      addStrings(strings.L, strings.R, sampleRate, barStart, beat * 3.95, midi + 12, 0.2, pan * 1.2);
      addPluck(acoustic.L, acoustic.R, sampleRate, barStart + idx * beat * 0.5, beat * 1.8, midi + 12, 0.28, pan, rng);
    });

    for (let step = 0; step < 8; step++) {
      const t = barStart + step * beat * 0.5;
      const mel = track.melody[(bar * 2 + Math.floor(step / 2)) % track.melody.length];
      if (step % 2 === 0) {
        addLead(lead.L, lead.R, sampleRate, t, beat * 0.46, mel, 0.16, 0.1, track.style === "club");
        addPiano(acoustic.L, acoustic.R, sampleRate, t, beat * 0.7, mel, 0.1, -0.18);
      }
      if (track.style === "club") {
        const arp = notes[step % notes.length] + 24;
        addLead(lead.L, lead.R, sampleRate, t, beat * 0.22, arp, 0.08, -0.2, true);
      }
    }
  }

  normalize(drums.L, drums.R, 0.9);
  normalize(bass.L, bass.R, 0.86);
  normalize(keys.L, keys.R, 0.8);
  normalize(lead.L, lead.R, 0.78);
  normalize(acoustic.L, acoustic.R, 0.82);
  normalize(strings.L, strings.R, 0.8);

  return {
    duration,
    sampleRate,
    bpm: track.bpm,
    stems: { drums, bass, keys, lead, acoustic, strings },
  };
}

export function buffersFromRender(ctx, rendered) {
  const out = {};
  for (const [name, stem] of Object.entries(rendered.stems)) {
    const buf = ctx.createBuffer(2, stem.L.length, rendered.sampleRate);
    buf.copyToChannel(stem.L, 0);
    buf.copyToChannel(stem.R, 1);
    out[name] = buf;
  }
  return out;
}

export function makeImpulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (c === 0 ? 1 : 0.92);
    }
  }
  return buf;
}

export function makeNoiseBuffer(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.97 + white * 0.03;
      data[i] = last;
    }
  }
  return buf;
}

export function makeVinylBuffer(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.015;
    if (Math.random() > 0.9992) data[i] += (Math.random() * 2 - 1) * 0.55;
  }
  return buf;
}
