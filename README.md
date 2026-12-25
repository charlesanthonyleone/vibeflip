# VibeFlip — Beat-Synced Vibe Toggle

Flip a song mid-verse between **Studio**, **Slowed + Reverb**, **Nightcore**, **2 AM Lo-Fi Rain**, **Acoustic**, and **Orchestral / 8D** without losing the beat.

Live site: [https://charlesanthonyleone.github.io/vibeflip/](https://charlesanthonyleone.github.io/vibeflip/)

## Modes

1. **Live Vibe Engine** — three original multi-stem showcase loops (Web Audio), plus drag-and-drop for any MP3, WAV, or M4A. No login.
2. **YouTube Beat-Sync** — curated song versions plus a Build Your Own Flip panel. Seek + volume crossfade keeps the verse aligned. Each version has a ±0.1s nudge.

## Local preview

```bash
python3 -m http.server 8000
```

Open `http://127.0.0.1:8000`.

## GitHub Pages

This repo is a static site (`index.html`, `styles.css`, `js/`). The workflow in `.github/workflows/pages.yml` deploys on push to `main` using the official Pages actions.

In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions** if it is not already.
