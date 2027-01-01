import express from 'express';
import cors from 'cors';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { Innertube, UniversalCache } from 'youtubei.js';
import {
  searchYouTube,
  getSuggestionsYouTube,
  getVideoNextInfo,
  getCommentsYouTube,
  getChannelYouTube,
} from './innertubeApi.js';
import { resolveVideoStreams, clearVideoStreamCache } from './innertubeVideo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = process.env.JX_TUBE_DATA_DIR || path.join(ROOT_DIR, 'data');
const LIBRARY_FILE = path.join(DATA_DIR, 'library.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 4320);

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

let yt = null;
let ytInitPromise = null;
let cachedFfmpegPath = undefined;

async function getYT() {
  if (yt) return yt;
  if (!ytInitPromise) {
    ytInitPromise = Innertube.create({
      cache: new UniversalCache(false),
      generate_session_locally: true,
      lang: 'en',
      location: 'IN',
    })
      .then((instance) => {
        yt = instance;
        return yt;
      })
      .catch((err) => {
        ytInitPromise = null;
        throw err;
      });
  }
  return ytInitPromise;
}

async function getFfmpegPath() {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;
  try {
    const mod = await import('ffmpeg-static');
    if (mod?.default) {
      cachedFfmpegPath = mod.default;
      return cachedFfmpegPath;
    }
  } catch {
    // not installed
  }
  // Check system ffmpeg
  const found = await new Promise((resolve) => {
    const p = spawn('which', ['ffmpeg']);
    let out = '';
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', (code) => resolve(code === 0 ? out.trim() : null));
    p.on('error', () => resolve(null));
  });
  cachedFfmpegPath = found || null;
  return cachedFfmpegPath;
}

// Persistent Library
const DEFAULT_LIBRARY = {
  liked: [],
  disliked: [],
  watchLater: [],
  history: [],
  subscriptions: [],
  playlists: [
    {
      id: 'favorites',
      name: 'JX Favorites',
      description: 'Your handpicked long-form videos',
      videos: [],
      createdAt: Date.now(),
    },
  ],
  progress: {}, // { [videoId]: { currentTime, duration, updatedAt } }
  downloads: [],
  settings: {
    accentColor: '#CCFF00',
    defaultQuality: 'auto',
    autoplay: true,
    ambientMode: true,
    minDurationSec: 66,
    theaterDefault: false,
    adsBlockedCount: 142,
  },
};

async function readLibrary() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const raw = await fs.readFile(LIBRARY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_LIBRARY,
      ...parsed,
      settings: { ...DEFAULT_LIBRARY.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_LIBRARY);
  }
}

async function writeLibrary(data) {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(LIBRARY_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist library:', err.message);
  }
}

// Category search queries to ensure crisp long-form feeds with zero Shorts
const CATEGORY_QUERIES = {
  All: 'latest tech documentary science music cinema long form full video',
  Trending: 'trending viral full video 2026',
  Music: 'official music video full song 4k',
  Gaming: 'gaming gameplay walkthrough review full video',
  Tamil: 'tamil latest cinema review tech music vlog full video',
  Tech: 'technology review coding deep dive hardware 4k',
  Podcasts: 'full podcast episode interview conversation',
  Movies: 'movie breakdown essay cinema documentary full',
  Science: 'science space physics documentary explained',
  Cooking: 'cooking recipe full tutorial chef',
  Sports: 'sports highlights full analysis documentary',
  Learning: 'tutorial full course explain documentary',
  Live: 'live stream music news coding',
};

function sanitizeFilename(str = 'jx-tube-video') {
  return (
    String(str)
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90) || 'jx-tube-video'
  );
}

// --- API ROUTES ---

app.get('/api/health', async (_req, res) => {
  const ffmpegPath = await getFfmpegPath();
  res.json({
    ok: true,
    app: 'JX Tube',
    version: '1.0.0',
    ffmpegAvailable: Boolean(ffmpegPath),
  });
});

app.get('/api/library', async (_req, res) => {
  const lib = await readLibrary();
  res.json(lib);
});

app.put('/api/library', async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid library payload' });
  }
  const current = await readLibrary();
  const merged = {
    ...current,
    ...body,
    settings: { ...current.settings, ...(body.settings || {}) },
  };
  await writeLibrary(merged);
  res.json({ ok: true, library: merged });
});

app.get('/api/home', async (req, res) => {
  const category = String(req.query.category || 'All').trim();
  const minDuration = Math.max(0, Number(req.query.minDuration ?? 66));

  try {
    let videos = [];
    if (category === 'All') {
      const [a, b] = await Promise.all([
        searchYouTube('tamil official music video tech review', 'all', minDuration),
        searchYouTube('science documentary gaming review full video 4k', 'all', minDuration),
      ]);
      const seen = new Set();
      for (const v of [...a, ...b]) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          videos.push(v);
        }
      }
      // Interleave nicely for YouTube-like variety
      const mixed = [];
      const maxLen = Math.max(a.length, b.length);
      const used = new Set();
      for (let i = 0; i < maxLen; i++) {
        for (const src of [a, b]) {
          const item = src[i];
          if (item && !used.has(item.id)) {
            used.add(item.id);
            mixed.push(item);
          }
        }
      }
      videos = mixed.slice(0, 40);
    } else if (category === 'Live') {
      videos = (await searchYouTube('live music lofi news coding', 'live', 0)).slice(0, 32);
    } else if (category === 'Trending') {
      videos = (await searchYouTube(CATEGORY_QUERIES.Trending, 'popular', minDuration)).slice(0, 36);
    } else {
      const query = CATEGORY_QUERIES[category] || `${category} full video`;
      videos = (await searchYouTube(query, 'all', minDuration)).slice(0, 36);
    }

    res.json({ category, videos, shortsFiltered: true });
  } catch (err) {
    console.error('Home feed error:', err.message);
    res.status(502).json({ error: err.message, videos: [] });
  }
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const filter = String(req.query.filter || 'all').toLowerCase();
  const minDuration = Math.max(0, Number(req.query.minDuration ?? 66));

  if (!q) return res.json({ query: '', videos: [] });

  try {
    const videos = (
      await searchYouTube(q, filter, filter === 'all' ? minDuration : 66)
    ).slice(0, 36);
    res.json({ query: q, filter, videos, shortsFiltered: true });
  } catch (err) {
    console.error('Search error:', err.message);
    res.status(502).json({ error: err.message, videos: [] });
  }
});

app.get('/api/suggestions', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ suggestions: [] });

  try {
    const suggestions = await getSuggestionsYouTube(q);
    res.json({ suggestions });
  } catch {
    res.json({ suggestions: [] });
  }
});

app.get('/api/video/:id', async (req, res) => {
  const videoId = String(req.params.id || '').trim();
  const minDuration = Math.max(0, Number(req.query.minDuration ?? 66));
  if (!videoId) return res.status(400).json({ error: 'Missing video id' });

  try {
    const instance = await getYT().catch(() => null);
    const [nextRes, streamRes, ffmpegPath] = await Promise.allSettled([
      getVideoNextInfo(videoId, minDuration),
      resolveVideoStreams(videoId, instance),
      getFfmpegPath(),
    ]);

    const nextData = nextRes.status === 'fulfilled' ? nextRes.value : null;
    const streams = streamRes.status === 'fulfilled' ? streamRes.value : null;
    const hasFfmpeg = ffmpegPath.status === 'fulfilled' && Boolean(ffmpegPath.value);

    const video = nextData?.video || {
      id: videoId,
      title: streams?.videoDetails?.title || 'YouTube Video',
      description: streams?.videoDetails?.shortDescription || '',
      thumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      fallbackThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      channelId: '',
      channelName: streams?.videoDetails?.author || 'YouTube Creator',
      channelAvatar: '',
      subscriberCount: '',
      isVerified: false,
      views: '',
      viewsFull: '',
      published: '',
      likes: '',
    };
    video.durationSeconds = Number(streams?.durationSeconds || 0);

    const related = nextData?.related || [];

    // Build unified quality options for Player & Downloads
    const playbackOptions = [];
    const downloadOptions = [];

    if (streams) {
      for (const m of streams.muxed) {
        playbackOptions.push({
          itag: m.itag,
          qualityLabel: m.qualityLabel,
          height: m.height,
          mimeType: m.mimeType,
          contentLength: m.contentLength,
          type: 'muxed',
          fps: m.fps,
          hasAudio: true,
        });
        downloadOptions.push({
          id: `muxed-${m.itag}`,
          itag: m.itag,
          label: `${m.qualityLabel} MP4`,
          sublabel: 'Video + Audio • Direct',
          qualityLabel: m.qualityLabel,
          height: m.height,
          format: 'mp4',
          kind: 'video',
          muxed: true,
          contentLength: m.contentLength,
          available: true,
        });
      }

      const bestAudio = streams.audioOnly[0];
      const existingHeights = new Set(streams.muxed.map((m) => m.height));

      for (const v of streams.adaptiveVideo) {
        if (v.height < 360) continue;
        if (existingHeights.has(v.height)) continue;
        const estBytes =
          (v.contentLength || 0) + (bestAudio?.contentLength || 0) || null;
        downloadOptions.push({
          id: `adaptive-${v.itag}`,
          itag: v.itag,
          label: `${v.qualityLabel}${v.height >= 720 ? ' HD' : ''} MP4`,
          sublabel: hasFfmpeg
            ? 'Video + Audio • Merged HD'
            : 'Requires ffmpeg (falls back to direct MP4)',
          qualityLabel: v.qualityLabel,
          height: v.height,
          format: 'mp4',
          kind: 'video',
          muxed: false,
          contentLength: estBytes,
          available: hasFfmpeg,
          needsFfmpeg: true,
        });
      }

      if (bestAudio) {
        downloadOptions.push({
          id: `audio-mp3-${bestAudio.itag}`,
          itag: bestAudio.itag,
          label: hasFfmpeg ? 'Audio MP3 (192kbps)' : 'Audio M4A (Best)',
          sublabel: hasFfmpeg ? 'Audio only • MP3' : 'Audio only • Direct M4A',
          qualityLabel: 'Audio',
          height: 0,
          format: hasFfmpeg ? 'mp3' : 'm4a',
          kind: 'audio',
          muxed: false,
          contentLength: bestAudio.contentLength,
          available: true,
        });
        if (hasFfmpeg) {
          downloadOptions.push({
            id: `audio-m4a-${bestAudio.itag}`,
            itag: bestAudio.itag,
            label: 'Audio M4A (Original)',
            sublabel: 'Audio only • Fast Direct',
            qualityLabel: 'Audio',
            height: 0,
            format: 'm4a',
            kind: 'audio',
            muxed: false,
            contentLength: bestAudio.contentLength,
            available: true,
          });
        }
      }
    }

    downloadOptions.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'video' ? -1 : 1;
      return (b.height || 0) - (a.height || 0);
    });

    res.json({
      video,
      playback: {
        hasDirectStream: playbackOptions.length > 0,
        clientUsed: streams?.clientUsed || null,
        options: playbackOptions,
        defaultItag: playbackOptions[0]?.itag || null,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`,
      },
      downloads: {
        ffmpegAvailable: hasFfmpeg,
        options: downloadOptions,
      },
      related,
    });
  } catch (err) {
    console.error('Video details error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/video/:id/comments', async (req, res) => {
  const videoId = String(req.params.id || '').trim();
  if (!videoId) return res.status(400).json({ error: 'Missing video id' });

  try {
    const result = await getCommentsYouTube(videoId);
    res.json(result);
  } catch (err) {
    res.json({ totalCount: '', comments: [], error: err.message });
  }
});

// Range-aware ad-free video stream proxy
app.get('/api/stream/:id', async (req, res) => {
  const videoId = String(req.params.id || '').trim();
  const itag = req.query.itag ? Number(req.query.itag) : null;
  if (!videoId) return res.status(400).json({ error: 'Missing video id' });

  try {
    const instance = await getYT();
    let streams = await resolveVideoStreams(videoId, instance);
    if (!streams || (!streams.muxed.length && !streams.audioOnly.length)) {
      clearVideoStreamCache(videoId);
      streams = await resolveVideoStreams(videoId, instance);
    }
    if (!streams) {
      return res.status(404).json({ error: 'No direct playable stream found' });
    }

    const chosen =
      (itag && streams.muxed.find((f) => f.itag === itag)) ||
      streams.muxed[0] ||
      (itag && streams.audioOnly.find((f) => f.itag === itag)) ||
      streams.audioOnly[0];

    if (!chosen?.url) {
      return res.status(404).json({ error: 'Requested format unavailable' });
    }

    const upstreamHeaders = {
      'User-Agent': chosen.userAgent || streams.mediaHeaders['User-Agent'],
    };
    if (req.headers.range) {
      upstreamHeaders.Range = req.headers.range;
    }

    let upstream = await fetch(chosen.url, { headers: upstreamHeaders });
    if ((upstream.status === 403 || upstream.status === 410) && req.query.retry !== '1') {
      clearVideoStreamCache(videoId);
      const fresh = await resolveVideoStreams(videoId, instance);
      const freshFmt =
        (itag && fresh?.muxed.find((f) => f.itag === itag)) ||
        fresh?.muxed[0];
      if (freshFmt?.url) {
        upstream = await fetch(freshFmt.url, {
          headers: {
            'User-Agent': freshFmt.userAgent,
            ...(req.headers.range ? { Range: req.headers.range } : {}),
          },
        });
      }
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).send('Upstream media error');
    }

    res.status(upstream.status);
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || chosen.mimeType || 'video/mp4'
    );
    const cl = upstream.headers.get('content-length');
    const cr = upstream.headers.get('content-range');
    const ar = upstream.headers.get('accept-ranges') || 'bytes';
    if (cl) res.setHeader('Content-Length', cl);
    if (cr) res.setHeader('Content-Range', cr);
    res.setHeader('Accept-Ranges', ar);

    if (!upstream.body) return res.end();
    const nodeStream = Readable.fromWeb(upstream.body);
    req.on('close', () => {
      nodeStream.destroy();
    });
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    console.error('Stream proxy error:', err.message);
    if (!res.headersSent) res.status(502).json({ error: err.message });
  }
});

// Helper to pipe upstream download body cleanly
async function pipeUpstream(upstream, req, res) {
  if (!upstream.body) return res.end();
  const nodeStream = Readable.fromWeb(upstream.body);
  return new Promise((resolve) => {
    req.on('close', () => {
      nodeStream.destroy();
      resolve();
    });
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
      resolve();
    });
    nodeStream.on('end', () => resolve());
    nodeStream.pipe(res);
  });
}

// Download video (MP4 direct / HD muxed via ffmpeg) or audio (MP3 / M4A)
app.get('/api/download', async (req, res) => {
  const videoId = String(req.query.videoId || '').trim();
  const itag = req.query.itag ? Number(req.query.itag) : null;
  const format = String(req.query.format || 'mp4').toLowerCase();
  const kind = String(req.query.kind || (format === 'mp3' || format === 'm4a' ? 'audio' : 'video'));
  const title = sanitizeFilename(req.query.title || `jx-tube-${videoId}`);

  if (!videoId) return res.status(400).json({ error: 'Missing videoId' });

  const tempFiles = [];
  const cleanupTemps = async () => {
    for (const f of tempFiles) {
      await fs.unlink(f).catch(() => {});
    }
  };

  try {
    const instance = await getYT();
    const streams = await resolveVideoStreams(videoId, instance);
    if (!streams) return res.status(404).json({ error: 'Could not resolve download streams' });

    const ffmpegPath = await getFfmpegPath();

    // Audio-only download
    if (kind === 'audio' || format === 'mp3' || format === 'm4a') {
      const audioFmt =
        (itag && streams.audioOnly.find((a) => a.itag === itag)) ||
        streams.audioOnly[0];
      if (!audioFmt?.url) {
        return res.status(404).json({ error: 'No audio format available' });
      }
      const upstream = await fetch(audioFmt.url, {
        headers: { 'User-Agent': audioFmt.userAgent },
      });
      if (!upstream.ok) return res.status(502).json({ error: 'Audio upstream error' });

      if (format === 'm4a' || !ffmpegPath) {
        const ext = audioFmt.mimeType.includes('webm') ? 'webm' : 'm4a';
        res.setHeader('Content-Type', audioFmt.mimeType || 'audio/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${title}.${ext}"`);
        const cl = upstream.headers.get('content-length');
        if (cl) res.setHeader('Content-Length', cl);
        await pipeUpstream(upstream, req, res);
        return;
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${title}.mp3"`);
      const ff = spawn(ffmpegPath, [
        '-loglevel',
        'error',
        '-i',
        'pipe:0',
        '-vn',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        '-f',
        'mp3',
        'pipe:1',
      ]);
      req.on('close', () => ff.kill('SIGKILL'));
      ff.stdout.pipe(res);
      const nodeIn = Readable.fromWeb(upstream.body);
      nodeIn.pipe(ff.stdin);
      await new Promise((resolve) => ff.on('close', resolve));
      return;
    }

    // Video download — check muxed first
    const muxedMatch = itag ? streams.muxed.find((m) => m.itag === itag) : null;
    if (muxedMatch?.url) {
      const upstream = await fetch(muxedMatch.url, {
        headers: { 'User-Agent': muxedMatch.userAgent },
      });
      if (!upstream.ok) return res.status(502).json({ error: 'Video upstream error' });
      res.setHeader('Content-Type', muxedMatch.mimeType || 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${title} (${muxedMatch.qualityLabel}).mp4"`
      );
      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      await pipeUpstream(upstream, req, res);
      return;
    }

    // Adaptive HD video + audio mux via ffmpeg
    const adaptiveMatch = itag
      ? streams.adaptiveVideo.find((v) => v.itag === itag)
      : null;
    const bestAudio = streams.audioOnly[0];

    if (adaptiveMatch?.url && bestAudio?.url && ffmpegPath) {
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const vidTmp = path.join(os.tmpdir(), `jxt-v-${stamp}.mp4`);
      const audTmp = path.join(os.tmpdir(), `jxt-a-${stamp}.m4a`);
      const outTmp = path.join(os.tmpdir(), `jxt-o-${stamp}.mp4`);
      tempFiles.push(vidTmp, audTmp, outTmp);

      const [vRes, aRes] = await Promise.all([
        fetch(adaptiveMatch.url, { headers: { 'User-Agent': adaptiveMatch.userAgent } }),
        fetch(bestAudio.url, { headers: { 'User-Agent': bestAudio.userAgent } }),
      ]);
      if (!vRes.ok || !aRes.ok) {
        throw new Error('Failed to fetch adaptive HD streams');
      }

      const [vBuf, aBuf] = await Promise.all([vRes.arrayBuffer(), aRes.arrayBuffer()]);
      await Promise.all([
        fs.writeFile(vidTmp, Buffer.from(vBuf)),
        fs.writeFile(audTmp, Buffer.from(aBuf)),
      ]);

      await new Promise((resolve, reject) => {
        const ff = spawn(ffmpegPath, [
          '-y',
          '-loglevel',
          'error',
          '-i',
          vidTmp,
          '-i',
          audTmp,
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-movflags',
          '+faststart',
          outTmp,
        ]);
        ff.on('close', (code) =>
          code === 0 ? resolve() : reject(new Error(`ffmpeg mux exited ${code}`))
        );
        ff.on('error', reject);
      });

      const stat = await fs.stat(outTmp);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', stat.size);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${title} (${adaptiveMatch.qualityLabel}).mp4"`
      );
      const rs = (await import('node:fs')).createReadStream(outTmp);
      rs.on('close', cleanupTemps);
      rs.pipe(res);
      return;
    }

    // Fallback to highest muxed MP4
    const fallbackMuxed = streams.muxed[0];
    if (!fallbackMuxed?.url) {
      return res.status(404).json({ error: 'No direct MP4 format available for download' });
    }
    const upstream = await fetch(fallbackMuxed.url, {
      headers: { 'User-Agent': fallbackMuxed.userAgent },
    });
    if (!upstream.ok) return res.status(502).json({ error: 'Fallback download failed' });
    res.setHeader('Content-Type', fallbackMuxed.mimeType || 'video/mp4');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${title} (${fallbackMuxed.qualityLabel}).mp4"`
    );
    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    await pipeUpstream(upstream, req, res);
  } catch (err) {
    console.error('Download error:', err.message);
    await cleanupTemps();
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

// Channel details + long-form videos (no Shorts tab!)
app.get('/api/channel/:id', async (req, res) => {
  const channelId = String(req.params.id || '').trim();
  const tab = String(req.query.tab || 'videos').toLowerCase();
  if (!channelId) return res.status(400).json({ error: 'Missing channel id' });

  try {
    const result = await getChannelYouTube(channelId, tab);
    res.json(result);
  } catch (err) {
    console.error('Channel error:', err.message);
    res.status(502).json({ error: err.message, videos: [] });
  }
});

// Serve built production frontend
app.use(express.static(DIST_DIR));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(DIST_DIR, 'index.html'), (err) => {
    if (err) {
      res.status(200).send('JX Tube server is running. Build the frontend with `npm run build` or run `npm run dev`.');
    }
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🟢 JX Tube Server listening at http://localhost:${PORT}`);
  console.log(`   Mode: Ad-Free • Zero Shorts • Neon Green Edition\n`);
});
