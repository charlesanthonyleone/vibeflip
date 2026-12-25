import {
  SHOWCASE_TRACKS,
  renderTrackStems,
  buffersFromRender,
  makeImpulse,
  makeNoiseBuffer,
  makeVinylBuffer,
} from "./synth.js";

export const VIBES = [
  { id: "studio", label: "Studio", key: "1", hint: "Full mix" },
  { id: "slowed", label: "Slowed + Reverb", key: "2", hint: "0.84× tape" },
  { id: "nightcore", label: "Nightcore", key: "3", hint: "1.22× lift" },
  { id: "lofi", label: "2 AM Lo-Fi Rain", key: "4", hint: "Tape + rain" },
  { id: "acoustic", label: "Acoustic", key: "5", hint: "Stripped stems" },
  { id: "orchestral", label: "Orchestral / 8D", key: "6", hint: "Hall + orbit" },
];

const STEM_MIX = {
  studio: { drums: 1, bass: 1, keys: 0.9, lead: 0.95, acoustic: 0.04, strings: 0.12 },
  slowed: { drums: 0.92, bass: 1, keys: 0.95, lead: 0.9, acoustic: 0.08, strings: 0.22 },
  nightcore: { drums: 1, bass: 0.95, keys: 0.85, lead: 1, acoustic: 0.02, strings: 0.08 },
  lofi: { drums: 0.7, bass: 0.85, keys: 0.8, lead: 0.7, acoustic: 0.35, strings: 0.18 },
  acoustic: { drums: 0.22, bass: 0.38, keys: 0.18, lead: 0.22, acoustic: 1, strings: 0.08 },
  orchestral: { drums: 0.18, bass: 0.42, keys: 0.4, lead: 0.38, acoustic: 0.12, strings: 1 },
};

const FILE_MIX = {
  studio: { drums: 1, bass: 1, keys: 1, lead: 1, acoustic: 1, strings: 1 },
  slowed: { drums: 1, bass: 1, keys: 1, lead: 1, acoustic: 1, strings: 1 },
  nightcore: { drums: 1, bass: 1, keys: 1, lead: 1, acoustic: 1, strings: 1 },
  lofi: { drums: 1, bass: 1, keys: 1, lead: 1, acoustic: 1, strings: 1 },
  acoustic: { drums: 1, bass: 1, keys: 1, lead: 1, acoustic: 1, strings: 1 },
  orchestral: { drums: 1, bass: 1, keys: 1, lead: 1, acoustic: 1, strings: 1 },
};

const DSP = {
  studio: { rate: 1, reverb: 0.08, hall: 0.04, lpf: 18000, hpf: 20, rain: 0, vinyl: 0, panHz: 0, panDepth: 0 },
  slowed: { rate: 0.84, reverb: 0.58, hall: 0.22, lpf: 8200, hpf: 30, rain: 0, vinyl: 0.04, panHz: 0, panDepth: 0 },
  nightcore: { rate: 1.22, reverb: 0.12, hall: 0.06, lpf: 18000, hpf: 40, rain: 0, vinyl: 0, panHz: 0, panDepth: 0 },
  lofi: { rate: 0.94, reverb: 0.3, hall: 0.1, lpf: 2600, hpf: 80, rain: 0.34, vinyl: 0.22, panHz: 0, panDepth: 0 },
  acoustic: { rate: 1, reverb: 0.2, hall: 0.08, lpf: 12000, hpf: 70, rain: 0, vinyl: 0.02, panHz: 0, panDepth: 0 },
  orchestral: { rate: 1, reverb: 0.28, hall: 0.62, lpf: 14000, hpf: 30, rain: 0, vinyl: 0, panHz: 0.12, panDepth: 0.85 },
};

function ramp(param, value, now, seconds = 0.18) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

export class VibeEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.playing = false;
    this.mode = "stems";
    this.vibe = "studio";
    this.trackId = SHOWCASE_TRACKS[0].id;
    this.fileName = "";
    this.duration = 1;
    this.bpm = 108;
    this.sources = [];
    this.stemGains = {};
    this.startedAt = 0;
    this.offset = 0;
    this.rate = 1;
    this.analyser = null;
    this.fileBuffer = null;
    this.stemBuffers = null;
    this.cache = new Map();
    this.onTick = null;
  }

  async ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.buildGraph();
    this.ready = true;
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.mix = ctx.createGain();
    this.dry = ctx.createGain();
    this.reverbSend = ctx.createGain();
    this.hallSend = ctx.createGain();
    this.reverbSend.gain.value = 0.08;
    this.hallSend.gain.value = 0.04;
    this.lpf = ctx.createBiquadFilter();
    this.lpf.type = "lowpass";
    this.lpf.frequency.value = 18000;
    this.lpf.Q.value = 0.7;
    this.hpf = ctx.createBiquadFilter();
    this.hpf.type = "highpass";
    this.hpf.frequency.value = 20;
    this.panner = ctx.createStereoPanner();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = makeImpulse(ctx, 1.8, 2.4);
    this.hall = ctx.createConvolver();
    this.hall.buffer = makeImpulse(ctx, 3.4, 1.8);
    this.reverbReturn = ctx.createGain();
    this.hallReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.9;
    this.hallReturn.gain.value = 0.95;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    this.vinylGain = ctx.createGain();
    this.vinylGain.gain.value = 0;
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = "bandpass";
    this.rainFilter.frequency.value = 1800;
    this.rainFilter.Q.value = 0.6;

    this.mix.connect(this.hpf);
    this.hpf.connect(this.lpf);
    this.lpf.connect(this.dry);
    this.lpf.connect(this.reverbSend);
    this.lpf.connect(this.hallSend);
    this.dry.connect(this.panner);
    this.reverbSend.connect(this.convolver);
    this.convolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.panner);
    this.hallSend.connect(this.hall);
    this.hall.connect(this.hallReturn);
    this.hallReturn.connect(this.panner);

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = makeNoiseBuffer(ctx, 3);
    rainSrc.loop = true;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.panner);
    rainSrc.start();

    const vinylSrc = ctx.createBufferSource();
    vinylSrc.buffer = makeVinylBuffer(ctx, 2.5);
    vinylSrc.loop = true;
    vinylSrc.connect(this.vinylGain);
    this.vinylGain.connect(this.master);
    vinylSrc.start();

    this.panner.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.panLfo = ctx.createOscillator();
    this.panDepth = ctx.createGain();
    this.panLfo.frequency.value = 0.12;
    this.panDepth.gain.value = 0;
    this.panLfo.connect(this.panDepth);
    this.panDepth.connect(this.panner.pan);
    this.panLfo.start();

    for (const name of ["drums", "bass", "keys", "lead", "acoustic", "strings", "file"]) {
      const g = ctx.createGain();
      g.gain.value = name === "file" ? 1 : 0;
      g.connect(this.mix);
      this.stemGains[name] = g;
    }
  }

  currentTime() {
    if (!this.playing || !this.ctx) return this.offset;
    const elapsed = (this.ctx.currentTime - this.startedAt) * this.rate;
    return (this.offset + elapsed) % this.duration;
  }

  beatPhase() {
    const t = this.currentTime();
    const beat = 60 / this.bpm;
    return (t / beat) % 1;
  }

  async loadShowcase(trackId) {
    await this.ensure();
    this.stopSources();
    this.mode = "stems";
    this.trackId = trackId;
    this.fileName = "";
    this.fileBuffer = null;
    const track = SHOWCASE_TRACKS.find((t) => t.id === trackId) || SHOWCASE_TRACKS[0];
    this.bpm = track.bpm;
    if (!this.cache.has(track.id)) {
      const rendered = renderTrackStems(track, 32000);
      this.cache.set(track.id, {
        duration: rendered.duration,
        buffers: buffersFromRender(this.ctx, rendered),
      });
    }
    const cached = this.cache.get(track.id);
    this.stemBuffers = cached.buffers;
    this.duration = cached.duration;
    this.offset = 0;
    this.applyVibe(this.vibe, true);
  }

  async loadFile(file) {
    await this.ensure();
    this.stopSources();
    const data = await file.arrayBuffer();
    this.fileBuffer = await this.ctx.decodeAudioData(data.slice(0));
    this.mode = "file";
    this.fileName = file.name;
    this.stemBuffers = null;
    this.duration = this.fileBuffer.duration;
    this.bpm = 100;
    this.offset = 0;
    this.applyVibe(this.vibe, true);
  }

  stopSources() {
    for (const src of this.sources) {
      try {
        src.stop();
      } catch (_) {
        /* already stopped */
      }
      try {
        src.disconnect();
      } catch (_) {
        /* noop */
      }
    }
    this.sources = [];
    this.playing = false;
  }

  startSources(offset) {
    this.stopSources();
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.02;
    const startOffset = ((offset % this.duration) + this.duration) % this.duration;
    if (this.mode === "file" && this.fileBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.fileBuffer;
      src.loop = true;
      src.playbackRate.value = this.rate;
      src.connect(this.stemGains.file);
      src.start(when, startOffset);
      this.sources.push(src);
    } else if (this.stemBuffers) {
      for (const [name, buffer] of Object.entries(this.stemBuffers)) {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.playbackRate.value = this.rate;
        src.connect(this.stemGains[name]);
        src.start(when, startOffset);
        this.sources.push(src);
      }
    }
    this.offset = startOffset;
    this.startedAt = when;
    this.playing = true;
  }

  async play() {
    await this.ensure();
    if (!this.stemBuffers && !this.fileBuffer) {
      await this.loadShowcase(this.trackId);
    }
    if (this.playing) return;
    this.startSources(this.offset);
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.currentTime();
    this.stopSources();
  }

  async toggle() {
    if (this.playing) this.pause();
    else await this.play();
  }

  seek(ratio) {
    const t = Math.max(0, Math.min(0.999, ratio)) * this.duration;
    this.offset = t;
    if (this.playing) this.startSources(t);
  }

  setVibe(vibeId) {
    this.vibe = vibeId;
    this.applyVibe(vibeId, false);
  }

  applyVibe(vibeId, immediate) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const fade = immediate ? 0.02 : 0.18;
    const dsp = DSP[vibeId] || DSP.studio;
    const mix = this.mode === "file" ? FILE_MIX[vibeId] : STEM_MIX[vibeId];

    if (this.playing && Math.abs(this.rate - dsp.rate) > 0.001) {
      const pos = this.currentTime();
      this.offset = pos;
      this.startedAt = now;
      this.rate = dsp.rate;
      for (const src of this.sources) {
        src.playbackRate.cancelScheduledValues(now);
        src.playbackRate.setValueAtTime(dsp.rate, now);
      }
    } else {
      this.rate = dsp.rate;
    }

    if (this.mode === "file") {
      ramp(this.stemGains.file.gain, 1, now, fade);
      for (const name of ["drums", "bass", "keys", "lead", "acoustic", "strings"]) {
        ramp(this.stemGains[name].gain, 0, now, fade);
      }
    } else {
      ramp(this.stemGains.file.gain, 0, now, fade);
      for (const name of ["drums", "bass", "keys", "lead", "acoustic", "strings"]) {
        ramp(this.stemGains[name].gain, mix[name], now, fade);
      }
    }

    ramp(this.reverbSend.gain, dsp.reverb, now, fade);
    ramp(this.hallSend.gain, dsp.hall, now, fade);
    ramp(this.lpf.frequency, dsp.lpf, now, fade);
    ramp(this.hpf.frequency, dsp.hpf, now, fade);
    ramp(this.rainGain.gain, dsp.rain, now, fade);
    ramp(this.vinylGain.gain, dsp.vinyl, now, fade);
    ramp(this.panLfo.frequency, Math.max(0.0001, dsp.panHz), now, fade);
    ramp(this.panDepth.gain, dsp.panDepth, now, fade);
  }

  getAnalyserData(freq, time) {
    if (!this.analyser) return;
    this.analyser.getByteFrequencyData(freq);
    this.analyser.getByteTimeDomainData(time);
  }
}

export { SHOWCASE_TRACKS };
