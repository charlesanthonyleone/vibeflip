const PALETTES = {
  studio: { a: "#f4efe4", b: "#e8c872", c: "#ffffff", glow: "rgba(232,200,114,0.35)" },
  slowed: { a: "#7c6cff", b: "#3b2d8f", c: "#c9c2ff", glow: "rgba(124,108,255,0.4)" },
  nightcore: { a: "#39f0ff", b: "#ff4fd8", c: "#f4ffff", glow: "rgba(57,240,255,0.4)" },
  lofi: { a: "#e0a15a", b: "#8a4b22", c: "#f3d2a2", glow: "rgba(224,161,90,0.38)" },
  acoustic: { a: "#e8d3b0", b: "#a56b3c", c: "#fff6e8", glow: "rgba(232,211,176,0.32)" },
  orchestral: { a: "#e8c872", b: "#1f8a62", c: "#f7efd2", glow: "rgba(31,138,98,0.38)" },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  const n = hex.replace("#", "");
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

function mixHex(h1, h2, t) {
  const a = hexToRgb(h1);
  const b = hexToRgb(h2);
  const r = Math.round(lerp(a.r, b.r, t));
  const g = Math.round(lerp(a.g, b.g, t));
  const bl = Math.round(lerp(a.b, b.b, t));
  return `rgb(${r},${g},${bl})`;
}

export class Visualizer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.vibe = "studio";
    this.target = "studio";
    this.mix = 1;
    this.freq = new Uint8Array(1024);
    this.time = new Uint8Array(2048);
    this.drops = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.4 + Math.random() * 0.8,
    }));
    this.energy = 0;
    this.running = false;
  }

  setVibe(vibe) {
    if (vibe === this.target) return;
    this.vibe = this.target;
    this.target = vibe;
    this.mix = 0;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  palette() {
    const t = this.mix;
    const a = PALETTES[this.vibe] || PALETTES.studio;
    const b = PALETTES[this.target] || PALETTES.studio;
    return {
      a: mixHex(a.a, b.a, t),
      b: mixHex(a.b, b.b, t),
      c: mixHex(a.c, b.c, t),
    };
  }

  draw(freq, time, beatPhase, playing) {
    this.resize();
    if (this.mix < 1) this.mix = Math.min(1, this.mix + 0.045);
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pal = this.palette();
    ctx.clearRect(0, 0, w, h);

    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) * 0.55);
    g.addColorStop(0, "rgba(255,255,255,0.04)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (freq) this.freq = freq;
    if (time) this.time = time;

    let sum = 0;
    const bins = Math.min(96, this.freq.length);
    for (let i = 0; i < bins; i++) sum += this.freq[i];
    const avg = sum / bins / 255;
    this.energy = lerp(this.energy, playing ? avg : 0.04, 0.18);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.28;
    const pulse = radius * (1 + this.energy * 0.18 + (playing ? (1 - beatPhase) * 0.04 : 0));

    ctx.beginPath();
    ctx.arc(cx, cy, pulse * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = pal.b;
    ctx.globalAlpha = 0.18 + this.energy * 0.25;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(cx, cy, pulse * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = pal.c;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;

    for (let i = 0; i < bins; i++) {
      const mag = (this.freq[i] || 0) / 255;
      const angle = (i / bins) * Math.PI * 2 - Math.PI / 2;
      const inner = pulse;
      const outer = pulse + mag * Math.min(w, h) * 0.18;
      ctx.strokeStyle = i % 2 === 0 ? pal.a : pal.b;
      ctx.lineWidth = Math.max(2, w * 0.006);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }

    ctx.beginPath();
    const waveR = pulse * 0.72;
    for (let i = 0; i < 128; i++) {
      const v = ((this.time[i * 8] || 128) - 128) / 128;
      const angle = (i / 128) * Math.PI * 2;
      const r = waveR + v * 16 * (w / 400);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = pal.c;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (this.target === "lofi" || this.vibe === "lofi") {
      ctx.strokeStyle = pal.a;
      ctx.globalAlpha = 0.28 + (this.target === "lofi" ? this.mix : 1 - this.mix) * 0.25;
      for (const d of this.drops) {
        d.y += 0.008 * d.s;
        if (d.y > 1.05) {
          d.y = -0.05;
          d.x = Math.random();
        }
        const x = d.x * w;
        const y = d.y * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 1.5, y + 12 * d.s);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
}
