// Direct InnerTube video + audio stream resolver for JX Tube
// Modeled on JX Music's multi-client strategy, extended for long-form HD video playback & downloads.

const STREAM_CACHE = new Map();
const STREAM_TTL_MS = 20 * 60 * 1000; // 20 minutes

const CLIENTS = [
  {
    name: 'VISIONOS',
    clientName: 'VISIONOS',
    clientVersion: '0.1',
    clientId: '101',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    osName: 'visionOS',
    osVersion: '1.3.21O771',
    deviceMake: 'Apple',
    deviceModel: 'RealityDevice14,1',
    sendOrigin: false,
  },
  {
    name: 'ANDROID_VR_1_65_10',
    clientName: 'ANDROID_VR',
    clientVersion: '1.65.10',
    clientId: '28',
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    osName: 'Android',
    osVersion: '12L',
    deviceMake: 'Oculus',
    deviceModel: 'Quest 3',
    androidSdkVersion: '32',
    sendOrigin: false,
  },
  {
    name: 'IOS',
    clientName: 'IOS',
    clientVersion: '21.03.1',
    clientId: '5',
    userAgent:
      'com.google.ios.youtube/21.03.1 (iPhone16,2; U; CPU iOS 18_2 like Mac OS X;)',
    osName: 'iOS',
    osVersion: '18.2.22C152',
    deviceMake: 'Apple',
    deviceModel: 'iPhone16,2',
    sendOrigin: false,
  },
  {
    name: 'ANDROID_NO_SDK',
    clientName: 'ANDROID',
    clientVersion: '21.03.38',
    clientId: '3',
    userAgent: 'com.google.android.youtube/21.03.38 (Linux; U; Android 14) gzip',
    osName: 'Android',
    osVersion: '14',
    androidSdkVersion: '34',
    sendOrigin: false,
  },
  {
    name: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
    clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
    clientVersion: '2.0',
    clientId: '85',
    userAgent:
      'Mozilla/5.0 (PlayStation; PlayStation 4/12.02) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.4 Safari/605.1.15',
    sendOrigin: false,
  },
];

let VISITOR_CACHE = { value: null, fetchedAt: 0 };

async function getVisitorData() {
  const now = Date.now();
  if (VISITOR_CACHE.value && now - VISITOR_CACHE.fetchedAt < 30 * 60 * 1000) {
    return VISITOR_CACHE.value;
  }
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({
        context: {
          client: { clientName: 'WEB', clientVersion: '2.20260213.01.00', gl: 'IN', hl: 'en' },
        },
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const vd = data?.responseContext?.visitorData;
      if (vd) {
        VISITOR_CACHE = { value: vd, fetchedAt: now };
        return vd;
      }
    }
  } catch {
    // ignore
  }
  return VISITOR_CACHE.value;
}

function estimateBytes(fmt, durationSec) {
  if (fmt.contentLength) return Number(fmt.contentLength);
  if (fmt.bitrate && durationSec > 0) {
    return Math.round((Number(fmt.bitrate) * durationSec) / 8);
  }
  return null;
}

function parseFormats(streamingData, durationSec, client) {
  const muxed = [];
  const videoOnly = [];
  const audioOnly = [];

  for (const f of streamingData?.formats || []) {
    if (!f?.url || typeof f.mimeType !== 'string') continue;
    muxed.push({
      itag: f.itag,
      url: f.url,
      mimeType: f.mimeType.split(';')[0],
      codecs: f.mimeType,
      height: f.height || 0,
      width: f.width || 0,
      fps: f.fps || 30,
      qualityLabel: f.qualityLabel || (f.height ? `${f.height}p` : 'SD'),
      bitrate: f.bitrate || 0,
      contentLength: estimateBytes(f, durationSec),
      hasAudio: true,
      hasVideo: true,
      isMuxed: true,
      clientName: client.name,
      userAgent: client.userAgent,
    });
  }

  for (const f of streamingData?.adaptiveFormats || []) {
    if (!f?.url || typeof f.mimeType !== 'string') continue;
    const isVideo = f.mimeType.startsWith('video/');
    const isAudio = f.mimeType.startsWith('audio/');
    if (isVideo) {
      videoOnly.push({
        itag: f.itag,
        url: f.url,
        mimeType: f.mimeType.split(';')[0],
        codecs: f.mimeType,
        height: f.height || 0,
        width: f.width || 0,
        fps: f.fps || 30,
        qualityLabel: f.qualityLabel || (f.height ? `${f.height}p` : 'HD'),
        bitrate: f.bitrate || 0,
        contentLength: estimateBytes(f, durationSec),
        hasAudio: false,
        hasVideo: true,
        isMuxed: false,
        clientName: client.name,
        userAgent: client.userAgent,
      });
    } else if (isAudio) {
      audioOnly.push({
        itag: f.itag,
        url: f.url,
        mimeType: f.mimeType.split(';')[0],
        codecs: f.mimeType,
        bitrate: f.bitrate || 0,
        audioQuality: f.audioQuality || '',
        contentLength: estimateBytes(f, durationSec),
        hasAudio: true,
        hasVideo: false,
        isMuxed: false,
        clientName: client.name,
        userAgent: client.userAgent,
      });
    }
  }

  // Deduplicate videoOnly by qualityLabel, preferring MP4 (H.264/avc1) for widest compatibility
  const bestAdaptiveVideoByLabel = new Map();
  for (const v of videoOnly) {
    const key = v.height >= 720 ? `${v.height}p` : `${v.height}p`;
    const isMp4Avc = v.codecs.includes('video/mp4') && v.codecs.includes('avc1');
    const isMp4 = v.codecs.includes('video/mp4');
    const prev = bestAdaptiveVideoByLabel.get(key);
    if (!prev) {
      bestAdaptiveVideoByLabel.set(key, v);
      continue;
    }
    const prevIsMp4Avc = prev.codecs.includes('video/mp4') && prev.codecs.includes('avc1');
    const prevIsMp4 = prev.codecs.includes('video/mp4');
    if (isMp4Avc && !prevIsMp4Avc) {
      bestAdaptiveVideoByLabel.set(key, v);
    } else if (isMp4 && !prevIsMp4 && !prevIsMp4Avc) {
      bestAdaptiveVideoByLabel.set(key, v);
    } else if (isMp4Avc === prevIsMp4Avc && v.bitrate > prev.bitrate) {
      bestAdaptiveVideoByLabel.set(key, v);
    }
  }

  const dedupedAdaptive = [...bestAdaptiveVideoByLabel.values()].sort(
    (a, b) => b.height - a.height
  );
  const sortedMuxed = muxed.sort((a, b) => b.height - a.height);
  const sortedAudio = audioOnly.sort((a, b) => {
    const aM4a = a.mimeType.includes('audio/mp4') ? 1 : 0;
    const bM4a = b.mimeType.includes('audio/mp4') ? 1 : 0;
    if (aM4a !== bM4a) return bM4a - aM4a;
    return b.bitrate - a.bitrate;
  });

  return { muxed: sortedMuxed, adaptiveVideo: dedupedAdaptive, audioOnly: sortedAudio };
}

async function resolveWithClient(videoId, client, visitorData) {
  const clientPayload = {
    clientName: client.clientName,
    clientVersion: client.clientVersion,
    gl: 'IN',
    hl: 'en',
  };
  if (client.osName) clientPayload.osName = client.osName;
  if (client.osVersion) clientPayload.osVersion = client.osVersion;
  if (client.deviceMake) clientPayload.deviceMake = client.deviceMake;
  if (client.deviceModel) clientPayload.deviceModel = client.deviceModel;
  if (client.androidSdkVersion) clientPayload.androidSdkVersion = Number(client.androidSdkVersion);

  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': client.userAgent,
    'X-YouTube-Client-Name': client.clientId,
    'X-YouTube-Client-Version': client.clientVersion,
  };
  if (visitorData) headers['X-Goog-Visitor-Id'] = visitorData;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        context: { client: clientPayload },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });
    clearTimeout(timeout);
    if (!res.ok) return null;

    const data = await res.json();
    if (data?.playabilityStatus?.status !== 'OK') return null;

    const durationSec = Number(data?.videoDetails?.lengthSeconds || 0);
    const parsed = parseFormats(data?.streamingData, durationSec, client);
    if (!parsed.muxed.length && !parsed.adaptiveVideo.length) return null;

    // Quick HEAD check on best muxed or audio to confirm URL isn't 403
    const probe = parsed.muxed[0] || parsed.adaptiveVideo[0] || parsed.audioOnly[0];
    if (probe?.url) {
      const checkRes = await fetch(probe.url, {
        method: 'GET',
        headers: {
          'User-Agent': client.userAgent,
          Range: 'bytes=0-1024',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!checkRes.ok && checkRes.status !== 206) {
        return null;
      }
    }

    return {
      videoId,
      clientUsed: client.name,
      durationSeconds: durationSec,
      mediaHeaders: { 'User-Agent': client.userAgent },
      muxed: parsed.muxed,
      adaptiveVideo: parsed.adaptiveVideo,
      audioOnly: parsed.audioOnly,
      videoDetails: data?.videoDetails || null,
    };
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

export async function resolveVideoStreams(videoId, ytInstance = null) {
  const cached = STREAM_CACHE.get(videoId);
  if (cached && Date.now() - cached.cachedAt < STREAM_TTL_MS) {
    return cached.data;
  }

  const visitorData = await getVisitorData();
  for (const client of CLIENTS) {
    const result = await resolveWithClient(videoId, client, visitorData);
    if (result) {
      STREAM_CACHE.set(videoId, { data: result, cachedAt: Date.now() });
      return result;
    }
  }

  // Fallback to youtubei.js decipherer
  if (ytInstance) {
    try {
      const info = await ytInstance.getBasicInfo(videoId);
      const sd = info?.streaming_data;
      const durationSec = Number(info?.basic_info?.duration || 0);
      const fallbackClient = {
        name: 'YOUTUBEI_DECIPHER',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
      };
      const muxed = [];
      for (const f of sd?.formats || []) {
        const u = f.decipher?.(ytInstance.session.player) || f.url;
        if (!u) continue;
        muxed.push({
          itag: f.itag,
          url: u,
          mimeType: (f.mime_type || 'video/mp4').split(';')[0],
          codecs: f.mime_type || '',
          height: f.height || 0,
          width: f.width || 0,
          fps: f.fps || 30,
          qualityLabel: f.quality_label || (f.height ? `${f.height}p` : 'SD'),
          bitrate: f.bitrate || 0,
          contentLength: f.content_length ? Number(f.content_length) : null,
          hasAudio: true,
          hasVideo: true,
          isMuxed: true,
          clientName: fallbackClient.name,
          userAgent: fallbackClient.userAgent,
        });
      }
      const audioOnly = [];
      for (const f of sd?.adaptive_formats || []) {
        if (!String(f.mime_type || '').startsWith('audio/')) continue;
        const u = f.decipher?.(ytInstance.session.player) || f.url;
        if (!u) continue;
        audioOnly.push({
          itag: f.itag,
          url: u,
          mimeType: (f.mime_type || 'audio/mp4').split(';')[0],
          codecs: f.mime_type || '',
          bitrate: f.bitrate || 0,
          contentLength: f.content_length ? Number(f.content_length) : null,
          hasAudio: true,
          hasVideo: false,
          isMuxed: false,
          clientName: fallbackClient.name,
          userAgent: fallbackClient.userAgent,
        });
      }
      if (muxed.length || audioOnly.length) {
        const result = {
          videoId,
          clientUsed: 'YOUTUBEI_DECIPHER',
          durationSeconds: durationSec,
          mediaHeaders: { 'User-Agent': fallbackClient.userAgent },
          muxed: muxed.sort((a, b) => b.height - a.height),
          adaptiveVideo: [],
          audioOnly: audioOnly.sort((a, b) => b.bitrate - a.bitrate),
          videoDetails: null,
        };
        STREAM_CACHE.set(videoId, { data: result, cachedAt: Date.now() });
        return result;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export function clearVideoStreamCache(videoId) {
  STREAM_CACHE.delete(videoId);
}
