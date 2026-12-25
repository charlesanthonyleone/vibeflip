const YT_SRC = "https://www.youtube.com/iframe_api";

export const YT_PRESETS = [
  {
    id: "as-it-was",
    title: "As It Was",
    artist: "Harry Styles",
    versions: [
      { vibe: "studio", label: "Studio", videoId: "H5v3kku4y6Q", rate: 1, offset: 0, note: "Official video · HarryStylesVEVO" },
      { vibe: "acoustic", label: "Acoustic / Live", videoId: "VaF92M2dKmQ", rate: 1, offset: 0, note: "BBC Radio 1 Live Lounge" },
      { vibe: "slowed", label: "Slowed + Reverb", videoId: "vqdyR_DWKGA", rate: 0.85, offset: 0, note: "Slowed + reverb upload" },
      { vibe: "orchestral", label: "Piano", videoId: "4DtagVmnrlQ", rate: 1, offset: 0, note: "Piano cover" },
    ],
  },
  {
    id: "perfect",
    title: "Perfect",
    artist: "Ed Sheeran",
    versions: [
      { vibe: "studio", label: "Studio", videoId: "2Vv-BfVoq4g", rate: 1, offset: 0, note: "Official music video" },
      { vibe: "acoustic", label: "Acoustic", videoId: "9vDIzVuDzTs", rate: 1, offset: 0, note: "Perfect (Acoustic) · Ed Sheeran Topic" },
      { vibe: "slowed", label: "Official Audio", videoId: "1UQzJfsT2eo", rate: 1, offset: 0, note: "Official audio" },
      { vibe: "orchestral", label: "Orchestral", videoId: "eiDiKwbGfIY", rate: 1, offset: 0, note: "Perfect Symphony with Andrea Bocelli" },
    ],
  },
  {
    id: "thinking-out-loud",
    title: "Thinking Out Loud",
    artist: "Ed Sheeran",
    versions: [
      { vibe: "studio", label: "Studio", videoId: "lp-EO5I60KA", rate: 1, offset: 0, note: "Official music video" },
      { vibe: "acoustic", label: "Acoustic", videoId: "f6Cswdm601A", rate: 1, offset: 0, note: "Official x Acoustic Session" },
      { vibe: "slowed", label: "Studio alt", videoId: "lp-EO5I60KA", rate: 1, offset: 0, note: "Same studio master — paste a slowed URL to replace" },
      { vibe: "orchestral", label: "Acoustic Session", videoId: "f6Cswdm601A", rate: 1, offset: 0, note: "Acoustic session as the stripped flip" },
    ],
  },
  {
    id: "hello",
    title: "Hello",
    artist: "Adele",
    versions: [
      { vibe: "studio", label: "Studio", videoId: "YQHsXMglC9A", rate: 1, offset: 0, note: "Official music video" },
      { vibe: "acoustic", label: "Live", videoId: "DfG6VKnjrVw", rate: 1, offset: 0, note: "Live at the NRJ Awards" },
      { vibe: "slowed", label: "Acoustic cover", videoId: "oTJSkiwILkc", rate: 1, offset: 0, note: "Acoustic cover · Perfectly Pia" },
      { vibe: "orchestral", label: "Piano / Live", videoId: "DfG6VKnjrVw", rate: 1, offset: 0, note: "Live piano-led performance" },
    ],
  },
];

export function parseYouTubeId(input) {
  if (!input) return "";
  const raw = String(input).trim();
  if (/^[\w-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.hostname.includes("youtu.be")) return url.pathname.replace("/", "").slice(0, 11);
    if (url.searchParams.get("v")) return url.searchParams.get("v").slice(0, 11);
    const parts = url.pathname.split("/");
    const embed = parts.indexOf("embed");
    if (embed >= 0 && parts[embed + 1]) return parts[embed + 1].slice(0, 11);
    const shorts = parts.indexOf("shorts");
    if (shorts >= 0 && parts[shorts + 1]) return parts[shorts + 1].slice(0, 11);
  } catch (_) {
    const m = raw.match(/[\w-]{11}/);
    return m ? m[0] : "";
  }
  return "";
}

function loadApi() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === "function") prev();
      resolve();
    };
    if (!document.querySelector(`script[src="${YT_SRC}"]`)) {
      const tag = document.createElement("script");
      tag.src = YT_SRC;
      tag.onerror = () => reject(new Error("YouTube IFrame API failed to load"));
      document.head.appendChild(tag);
    }
    setTimeout(() => {
      if (window.YT && window.YT.Player) resolve();
    }, 8000);
  });
}

export class YouTubeFlip {
  constructor(host) {
    this.host = host;
    this.players = [];
    this.versions = [];
    this.active = 0;
    this.ready = false;
    this.playing = false;
    this.status = "";
    this.onStatus = null;
  }

  setStatus(msg) {
    this.status = msg;
    if (this.onStatus) this.onStatus(msg);
  }

  async mount(versions) {
    this.destroy();
    this.versions = versions.map((v) => ({ ...v }));
    this.host.innerHTML = "";
    await loadApi();
    const slots = [];
    for (let i = 0; i < this.versions.length; i++) {
      const wrap = document.createElement("div");
      wrap.className = "yt-slot" + (i === 0 ? " is-active" : "");
      wrap.dataset.index = String(i);
      const mount = document.createElement("div");
      mount.id = `yt-player-${i}-${Date.now()}`;
      wrap.appendChild(mount);
      this.host.appendChild(wrap);
      slots.push({ wrap, mountId: mount.id });
    }

    this.players = await Promise.all(
      slots.map(
        (slot, i) =>
          new Promise((resolve) => {
            const player = new window.YT.Player(slot.mountId, {
              videoId: this.versions[i].videoId,
              width: "100%",
              height: "100%",
              playerVars: {
                rel: 0,
                modestbranding: 1,
                playsinline: 1,
                controls: 1,
                enablejsapi: 1,
                origin: window.location.origin,
                widget_referrer: window.location.href,
              },
              events: {
                onReady: (e) => {
                  e.target.setVolume(i === 0 ? 100 : 0);
                  e.target.pauseVideo();
                  const finish = (error) => resolve({ player: e.target, wrap: slot.wrap, error });
                  setTimeout(() => {
                    let duration = 0;
                    try {
                      duration = e.target.getDuration() || 0;
                    } catch (_) {
                      duration = 0;
                    }
                    if (!duration) {
                      finish("This video did not start in the embed player. It may be blocked here, private, or not embeddable — paste another URL.");
                    } else {
                      finish(null);
                    }
                  }, 1800);
                },
                onError: (e) => {
                  const code = e.data;
                  const reason =
                    code === 101 || code === 150
                      ? "This video cannot be embedded. Paste another URL."
                      : code === 100
                        ? "Video not found or private."
                        : `YouTube error ${code}.`;
                  resolve({ player: e.target, wrap: slot.wrap, error: reason });
                },
                onStateChange: (e) => {
                  if (i === this.active && e.data === window.YT.PlayerState.PLAYING) this.playing = true;
                  if (i === this.active && (e.data === window.YT.PlayerState.PAUSED || e.data === window.YT.PlayerState.ENDED)) {
                    this.playing = false;
                  }
                },
              },
            });
            setTimeout(() => {
              resolve({ player, wrap: slot.wrap, error: "Player timed out. Check the video ID." });
            }, 16000);
          })
      )
    );

    const failed = this.players.filter((p) => p.error);
    if (failed.length) {
      const unique = [...new Set(failed.map((p) => p.error))];
      this.setStatus(unique.join(" "));
    } else {
      this.setStatus("YouTube players ready. Press play, then tap a vibe.");
    }
    this.active = 0;
    this.ready = this.players.some((p) => p.player && !p.error);
    this.showActive();
  }

  showActive() {
    this.players.forEach((p, i) => {
      if (p.wrap) p.wrap.classList.toggle("is-active", i === this.active);
    });
  }

  currentPlayer() {
    return this.players[this.active];
  }

  getTime() {
    const p = this.currentPlayer();
    if (!p || !p.player || !p.player.getCurrentTime) return 0;
    try {
      return p.player.getCurrentTime() || 0;
    } catch (_) {
      return 0;
    }
  }

  getDuration() {
    const p = this.currentPlayer();
    if (!p || !p.player || !p.player.getDuration) return 0;
    try {
      return p.player.getDuration() || 0;
    } catch (_) {
      return 0;
    }
  }

  play() {
    const p = this.currentPlayer();
    if (!p || !p.player) return;
    p.player.unMute();
    p.player.setVolume(100);
    p.player.playVideo();
    this.playing = true;
  }

  pause() {
    this.players.forEach((p) => {
      try {
        p.player.pauseVideo();
      } catch (_) {
        /* noop */
      }
    });
    this.playing = false;
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seekRatio(ratio) {
    const dur = this.getDuration();
    const p = this.currentPlayer();
    if (!p || !p.player || !dur) return;
    p.player.seekTo(dur * ratio, true);
  }

  mappedTime(fromIndex, toIndex, time) {
    const from = this.versions[fromIndex];
    const to = this.versions[toIndex];
    const fromRate = from.rate || 1;
    const toRate = to.rate || 1;
    return Math.max(0, time * (fromRate / toRate) + (to.offset || 0) - (from.offset || 0) * (fromRate / toRate));
  }

  async flipTo(index) {
    if (!this.ready || index === this.active) return;
    const from = this.players[this.active];
    const to = this.players[index];
    if (!to || to.error) {
      this.setStatus(to && to.error ? to.error : "That version is unavailable.");
      return;
    }
    const t = this.getTime();
    const target = this.mappedTime(this.active, index, t);
    const wasPlaying = this.playing;
    try {
      to.player.seekTo(target, true);
      to.player.unMute();
      if (wasPlaying) to.player.playVideo();
    } catch (err) {
      this.setStatus("Could not seek the target version.");
      return;
    }

    const steps = 10;
    for (let s = 1; s <= steps; s++) {
      const a = 100 * (1 - s / steps);
      const b = 100 * (s / steps);
      try {
        from.player.setVolume(a);
        to.player.setVolume(b);
      } catch (_) {
        /* noop */
      }
      await new Promise((r) => setTimeout(r, 28));
    }
    try {
      from.player.setVolume(0);
      from.player.pauseVideo();
      to.player.setVolume(100);
    } catch (_) {
      /* noop */
    }
    this.active = index;
    this.showActive();
    this.setStatus(`Flipped to ${this.versions[index].label} at ${target.toFixed(1)}s`);
  }

  nudge(index, delta) {
    if (!this.versions[index]) return;
    this.versions[index].offset = Math.round(((this.versions[index].offset || 0) + delta) * 10) / 10;
  }

  destroy() {
    this.players.forEach((p) => {
      try {
        p.player.destroy();
      } catch (_) {
        /* noop */
      }
    });
    this.players = [];
    this.ready = false;
    this.playing = false;
    if (this.host) this.host.innerHTML = "";
  }
}
