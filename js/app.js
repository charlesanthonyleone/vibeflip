import { VibeEngine, VIBES, SHOWCASE_TRACKS } from "./engine.js";
import { Visualizer } from "./visualizer.js";
import { YouTubeFlip, YT_PRESETS, parseYouTubeId } from "./youtube.js";

const engine = new VibeEngine();
const viz = new Visualizer(document.getElementById("viz"));
const ytHost = document.getElementById("yt-stage");
const yt = new YouTubeFlip(ytHost);

const state = {
  mode: "engine",
  vibe: "studio",
  trackId: SHOWCASE_TRACKS[0].id,
  ytPreset: YT_PRESETS[0],
  customVersions: null,
};

const els = {
  play: document.getElementById("play-btn"),
  vibeGrid: document.getElementById("vibe-grid"),
  trackList: document.getElementById("track-list"),
  fileInput: document.getElementById("file-input"),
  drop: document.getElementById("dropzone"),
  scrub: document.getElementById("scrubber"),
  timeNow: document.getElementById("time-now"),
  timeEnd: document.getElementById("time-end"),
  nowTitle: document.getElementById("now-title"),
  nowSub: document.getElementById("now-sub"),
  status: document.getElementById("status-line"),
  share: document.getElementById("share-btn"),
  modeEngine: document.getElementById("mode-engine"),
  modeYt: document.getElementById("mode-yt"),
  vibeSection: document.getElementById("engine-vibes"),
  enginePanel: document.getElementById("engine-panel"),
  ytPanel: document.getElementById("yt-panel"),
  presetList: document.getElementById("preset-list"),
  ytVibes: document.getElementById("yt-vibe-grid"),
  nudgeList: document.getElementById("nudge-list"),
  customForm: document.getElementById("custom-form"),
  ytStatus: document.getElementById("yt-status"),
  loadYt: document.getElementById("load-yt"),
};

function fmt(t) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function setStatus(msg) {
  els.status.textContent = msg;
}

function currentShareUrl() {
  const url = new URL(window.location.href);
  url.hash = "";
  if (state.mode === "yt") {
    const versions = yt.versions.length ? yt.versions : state.ytPreset.versions;
    const packed = versions
      .map((v) => [v.videoId, v.vibe, v.rate, v.offset || 0].join(":"))
      .join(",");
    url.hash = `yt=${encodeURIComponent(state.ytPreset.id)}&flip=${encodeURIComponent(packed)}`;
  } else {
    url.hash = `engine=${encodeURIComponent(state.trackId)}&vibe=${encodeURIComponent(state.vibe)}`;
  }
  return url.toString();
}

function renderVibes() {
  els.vibeGrid.innerHTML = "";
  VIBES.forEach((v) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vibe-pill" + (state.vibe === v.id ? " is-active" : "");
    btn.dataset.vibe = v.id;
    btn.innerHTML = `<span class="vibe-key">${v.key}</span><span class="vibe-label">${v.label}</span><span class="vibe-hint">${v.hint}</span>`;
    btn.addEventListener("click", () => flipEngine(v.id));
    els.vibeGrid.appendChild(btn);
  });
}

function renderTracks() {
  els.trackList.innerHTML = "";
  SHOWCASE_TRACKS.forEach((t) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "track-card" + (state.trackId === t.id && engine.mode === "stems" ? " is-active" : "");
    btn.innerHTML = `<strong>${t.title}</strong><span>${t.subtitle}</span>`;
    btn.addEventListener("click", () => selectTrack(t.id));
    els.trackList.appendChild(btn);
  });
}

function renderPresets() {
  els.presetList.innerHTML = "";
  YT_PRESETS.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-card" + (state.ytPreset.id === p.id ? " is-active" : "");
    btn.innerHTML = `<strong>${p.title}</strong><span>${p.artist} · ${p.versions.length} versions</span>`;
    btn.addEventListener("click", () => loadPreset(p));
    els.presetList.appendChild(btn);
  });
}

function renderYtVibes() {
  els.ytVibes.innerHTML = "";
  const versions = yt.versions.length ? yt.versions : state.ytPreset.versions;
  versions.forEach((v, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vibe-pill" + (yt.active === i ? " is-active" : "");
    btn.innerHTML = `<span class="vibe-key">${i + 1}</span><span class="vibe-label">${v.label}</span><span class="vibe-hint">${v.note || v.videoId}</span>`;
    btn.addEventListener("click", async () => {
      await yt.flipTo(i);
      state.vibe = v.vibe;
      viz.setVibe(v.vibe);
      document.body.dataset.vibe = v.vibe;
      renderYtVibes();
      renderNudges();
    });
    els.ytVibes.appendChild(btn);
  });
}

function renderNudges() {
  els.nudgeList.innerHTML = "";
  const versions = yt.versions.length ? yt.versions : state.ytPreset.versions;
  versions.forEach((v, i) => {
    const row = document.createElement("div");
    row.className = "nudge-row";
    row.innerHTML = `
      <div>
        <strong>${v.label}</strong>
        <span>${v.videoId} · offset ${(v.offset || 0).toFixed(1)}s · rate ${v.rate || 1}</span>
      </div>
      <div class="nudge-btns">
        <button type="button" data-nudge="-0.1" data-i="${i}">−0.1s</button>
        <button type="button" data-nudge="0.1" data-i="${i}">+0.1s</button>
      </div>`;
    els.nudgeList.appendChild(row);
  });
  els.nudgeList.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.i);
      yt.nudge(i, Number(btn.dataset.nudge));
      if (yt.versions[i]) yt.versions[i].offset = (yt.versions[i].offset || 0);
      renderNudges();
    });
  });
}

async function selectTrack(id) {
  const wasPlaying = engine.playing;
  state.trackId = id;
  setStatus("Rendering stems…");
  await engine.loadShowcase(id);
  const track = SHOWCASE_TRACKS.find((t) => t.id === id);
  els.nowTitle.textContent = track.title;
  els.nowSub.textContent = track.subtitle;
  renderTracks();
  if (wasPlaying) {
    await engine.play();
    setStatus(`${track.title} is playing. Flip a vibe mid-bar.`);
  } else {
    setStatus("Stems locked. Press play, then tap a vibe mid-bar.");
  }
}

async function flipEngine(vibe) {
  state.vibe = vibe;
  document.body.dataset.vibe = vibe;
  viz.setVibe(vibe);
  engine.setVibe(vibe);
  renderVibes();
  const meta = VIBES.find((v) => v.id === vibe);
  setStatus(`Vibe flipped to ${meta.label} on the same beat.`);
}

async function loadPreset(preset, versions) {
  state.ytPreset = preset;
  state.customVersions = versions || null;
  renderPresets();
  els.nowTitle.textContent = `${preset.title} — ${preset.artist}`;
  els.nowSub.textContent = "YouTube beat-sync mode";
  els.ytStatus.textContent = "Loading YouTube players…";
  try {
    await yt.mount(versions || preset.versions);
    renderYtVibes();
    renderNudges();
  } catch (err) {
    els.ytStatus.textContent = err.message || "YouTube failed to load.";
  }
}

function setMode(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  els.modeEngine.classList.toggle("is-active", mode === "engine");
  els.modeYt.classList.toggle("is-active", mode === "yt");
  els.enginePanel.hidden = mode !== "engine";
  els.ytPanel.hidden = mode !== "yt";
  els.vibeSection.hidden = mode !== "engine";
  if (mode === "yt") {
    engine.pause();
    if (!yt.ready) loadPreset(state.ytPreset, state.customVersions);
    els.nowTitle.textContent = `${state.ytPreset.title} — ${state.ytPreset.artist}`;
    els.nowSub.textContent = "YouTube beat-sync mode";
  } else {
    yt.pause();
    const track = SHOWCASE_TRACKS.find((t) => t.id === state.trackId);
    if (engine.mode === "file" && engine.fileName) {
      els.nowTitle.textContent = engine.fileName;
      els.nowSub.textContent = "Your file · live DSP vibe engine";
    } else {
      els.nowTitle.textContent = track.title;
      els.nowSub.textContent = track.subtitle;
    }
  }
}

async function togglePlay() {
  if (state.mode === "yt") {
    yt.toggle();
    els.play.classList.toggle("is-playing", yt.playing);
    els.play.setAttribute("aria-label", yt.playing ? "Pause" : "Play");
    return;
  }
  await engine.toggle();
  els.play.classList.toggle("is-playing", engine.playing);
  els.play.setAttribute("aria-label", engine.playing ? "Pause" : "Play");
}

function tick() {
  const freq = new Uint8Array(engine.analyser ? engine.analyser.frequencyBinCount : 1024);
  const time = new Uint8Array(engine.analyser ? engine.analyser.fftSize : 2048);
  if (state.mode === "engine") engine.getAnalyserData(freq, time);
  const playing = state.mode === "yt" ? yt.playing : engine.playing;
  const phase = state.mode === "engine" ? engine.beatPhase() : ((yt.getTime() * 2) % 1);
  viz.draw(freq, time, phase, playing);

  let now = 0;
  let dur = 1;
  if (state.mode === "yt") {
    now = yt.getTime();
    dur = yt.getDuration() || 1;
  } else {
    now = engine.currentTime();
    dur = engine.duration || 1;
  }
  els.timeNow.textContent = fmt(now);
  els.timeEnd.textContent = fmt(dur);
  if (document.activeElement !== els.scrub) {
    els.scrub.value = String(Math.round((now / dur) * 1000));
  }
  els.play.classList.toggle("is-playing", playing);
  els.play.setAttribute("aria-label", playing ? "Pause" : "Play");
  requestAnimationFrame(tick);
}

function readHash() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (hash.get("flip")) {
    const packed = decodeURIComponent(hash.get("flip"));
    const versions = packed.split(",").map((part, i) => {
      const [videoId, vibe, rate, offset] = part.split(":");
      return {
        vibe: vibe || ["studio", "acoustic", "slowed", "orchestral"][i] || "studio",
        label: (vibe || "Version").replace(/^\w/, (c) => c.toUpperCase()),
        videoId,
        rate: Number(rate) || 1,
        offset: Number(offset) || 0,
        note: videoId,
      };
    }).filter((v) => v.videoId);
    if (versions.length >= 2) {
      const id = hash.get("yt") || "custom";
      const preset = YT_PRESETS.find((p) => p.id === id) || {
        id: "custom",
        title: "Shared Flip",
        artist: "Custom YouTube versions",
        versions,
      };
      setMode("yt");
      loadPreset(preset, versions);
      return;
    }
  }
  if (hash.get("engine")) {
    const id = hash.get("engine");
    if (SHOWCASE_TRACKS.some((t) => t.id === id)) state.trackId = id;
    if (hash.get("vibe")) state.vibe = hash.get("vibe");
  }
}

els.play.addEventListener("click", togglePlay);
els.modeEngine.addEventListener("click", () => setMode("engine"));
els.modeYt.addEventListener("click", () => setMode("yt"));
els.scrub.addEventListener("input", () => {
  const ratio = Number(els.scrub.value) / 1000;
  if (state.mode === "yt") yt.seekRatio(ratio);
  else engine.seek(ratio);
});

async function loadUserFile(file) {
  const wasPlaying = engine.playing;
  setStatus("Decoding audio…");
  try {
    await engine.loadFile(file);
    els.nowTitle.textContent = file.name;
    els.nowSub.textContent = "Your file · live DSP vibe engine";
    renderTracks();
    if (wasPlaying) {
      await engine.play();
      setStatus("File loaded and playing. Flip vibes mid-verse.");
    } else {
      setStatus("File loaded. Press play, then flip vibes mid-verse.");
    }
  } catch (err) {
    setStatus("Could not decode that file. Try MP3, WAV, or M4A.");
  }
}

els.fileInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  await loadUserFile(file);
});

["dragenter", "dragover"].forEach((ev) => {
  els.drop.addEventListener(ev, (e) => {
    e.preventDefault();
    els.drop.classList.add("is-hot");
  });
});
["dragleave", "drop"].forEach((ev) => {
  els.drop.addEventListener(ev, (e) => {
    e.preventDefault();
    els.drop.classList.remove("is-hot");
  });
});
els.drop.addEventListener("drop", async (e) => {
  const file = e.dataTransfer.files && e.dataTransfer.files[0];
  if (!file) return;
  await loadUserFile(file);
});

els.share.addEventListener("click", async () => {
  const link = currentShareUrl();
  const text = `VibeFlip — flip the vibe without losing the beat\n${link}`;
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (_) {
    copied = false;
  }
  if (!copied) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    try {
      copied = document.execCommand("copy");
    } catch (_) {
      copied = false;
    }
    area.remove();
  }
  if (copied) setStatus("Share link copied. Send the exact flip.");
  else {
    window.prompt("Copy this VibeFlip link", link);
    setStatus("Copy the share link from the prompt.");
  }
});

els.customForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const ids = [1, 2, 3, 4]
    .map((n) => parseYouTubeId(document.getElementById(`yt-url-${n}`).value))
    .filter(Boolean);
  if (ids.length < 2) {
    els.ytStatus.textContent = "Paste at least two YouTube URLs or IDs.";
    return;
  }
  const labels = ["Studio", "Acoustic", "Slowed + Reverb", "Orchestral / Piano"];
  const vibes = ["studio", "acoustic", "slowed", "orchestral"];
  const versions = ids.map((videoId, i) => ({
    vibe: vibes[i],
    label: labels[i],
    videoId,
    rate: i === 2 ? 0.85 : 1,
    offset: 0,
    note: videoId,
  }));
  const preset = { id: "custom", title: "Custom Flip", artist: "Your YouTube versions", versions };
  await loadPreset(preset, versions);
});

els.loadYt.addEventListener("click", () => loadPreset(state.ytPreset, state.customVersions));

yt.onStatus = (msg) => {
  els.ytStatus.textContent = msg;
};

window.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea")) return;
  if (e.code === "Space") {
    e.preventDefault();
    togglePlay();
  }
  const num = Number(e.key);
  if (num >= 1 && num <= 6) {
    if (state.mode === "engine") {
      const vibe = VIBES[num - 1];
      if (vibe) flipEngine(vibe.id);
    } else if (yt.versions[num - 1]) {
      yt.flipTo(num - 1).then(() => {
        renderYtVibes();
        renderNudges();
      });
    }
  }
});

window.addEventListener("resize", () => viz.resize());

async function boot() {
  document.body.dataset.vibe = "studio";
  document.body.dataset.mode = "engine";
  renderVibes();
  renderTracks();
  renderPresets();
  renderYtVibes();
  renderNudges();
  readHash();
  viz.resize();
  tick();
  const track = SHOWCASE_TRACKS.find((t) => t.id === state.trackId) || SHOWCASE_TRACKS[0];
  const beat = 60 / track.bpm;
  engine.duration = track.bars * 4 * beat;
  engine.bpm = track.bpm;
  els.timeEnd.textContent = fmt(engine.duration);
  setStatus("Tap a showcase track, press play, then flip a vibe mid-bar.");
}

boot();
