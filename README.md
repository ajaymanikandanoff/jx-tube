# JX Tube — Neon Green Edition

Ad-free, long-form YouTube video player & downloader designed to match YouTube Dark's authentic interface — re-skinned in JX Music's signature neon green (`#CCFF00`), with **zero ads** and **zero Shorts**.

## Features

- **Exact YouTube Dark Interface** in signature JX Neon Green (`#CCFF00`, plus Emerald, Acid Green, and Hyper Mint swatches in Settings).
- **Zero Shorts Everywhere** — Shorts (`<= 65s`, `#shorts`, Reel shelves) are stripped across Home, Trending, Search, Watch Next, and Channel pages.
- **Ad-Free Custom HTML5 Player** — Direct InnerTube video streams with range seeking, quality switcher, playback speed (`0.25x`–`2x`), Picture-in-Picture, Theater mode, Fullscreen, Ambient Mode glow, keyboard shortcuts (`Space`/`K`, `F`, `T`, `M`, `J`/`L`, `←`/`→`, `0–9`), and automatic privacy-enhanced embed fallback.
- **Built-in Video & Audio Downloads** — Download direct MP4 videos, HD merged MP4 (when `ffmpeg` is available), and MP3 / M4A audio.
- **Full YouTube Experience** — Live search autocomplete suggestions, voice search, clickable description timestamps, live comments, channel pages (Videos / Popular / About), Subscriptions feed, History with watch-progress resume bars, Watch Later, Liked Videos, custom Playlists, and floating Mini-Player.

## Run Locally

```bash
npm install
npm run dev      # Starts Express API (:4320) + Vite client (:5175)
```

Or production build:

```bash
npm run build
npm start        # Serves both API and built UI on http://localhost:4320
```

> **Note:** For 1080p adaptive HD video+audio muxing and MP3 transcoding, install `ffmpeg` or allow the `ffmpeg-static` install script (`npm install-scripts approve ffmpeg-static`). Without `ffmpeg`, direct muxed MP4 and M4A audio downloads still work out of the box.
