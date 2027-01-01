// Normalizers for YouTube InnerTube video, channel, and comment entities
// Strictly filters out YouTube Shorts so JX Tube stays pure long-form video.

export function extractText(val) {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val.text === 'string') return val.text.trim();
  if (typeof val.simpleText === 'string') return val.simpleText.trim();
  if (typeof val.toString === 'function') {
    const s = val.toString();
    if (s && s !== '[object Object]') return s.trim();
  }
  if (Array.isArray(val.runs)) {
    return val.runs.map((r) => r?.text || '').join('').trim();
  }
  return '';
}

export function extractBestThumb(thumbnails = []) {
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return '';
  const sorted = [...thumbnails]
    .filter((t) => t && typeof t.url === 'string' && t.url.length > 0)
    .sort((a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0));
  const best = sorted[0]?.url || '';
  if (best.startsWith('//')) return `https:${best}`;
  return best;
}

export function parseDurationToSeconds(text = '') {
  if (!text) return 0;
  const cleaned = String(text).trim().toUpperCase();
  if (cleaned === 'LIVE' || cleaned === 'SHORTS') return cleaned === 'LIVE' ? -1 : 30;
  const parts = cleaned.split(':').map((p) => Number(p.replace(/\D/g, '')));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

export function formatDuration(seconds = 0) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (s === 0) return '';
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactViews(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${n} views`;
}

export function isShortVideo(raw, durationSec, title = '') {
  const typeStr = String(raw?.type || '').toLowerCase();
  if (typeStr.includes('reel') || typeStr.includes('shorts')) return true;

  const navUrl =
    raw?.endpoint?.metadata?.url ||
    raw?.on_tap_endpoint?.metadata?.url ||
    raw?.endpoint?.payload?.url ||
    '';
  if (typeof navUrl === 'string' && navUrl.toLowerCase().includes('/shorts/')) {
    return true;
  }

  // Duration overlay check
  const overlayStyle = String(raw?.thumbnail_overlays?.[0]?.style || '').toUpperCase();
  if (overlayStyle === 'SHORTS') return true;

  const lowerTitle = String(title || '').toLowerCase();
  if (
    lowerTitle.includes('#shorts') ||
    lowerTitle.includes('#short ') ||
    lowerTitle.endsWith('#short') ||
    lowerTitle.includes('#youtubeshorts') ||
    lowerTitle.includes('#ytshorts')
  ) {
    return true;
  }

  // Strictly drop ultra-short vertical clips (<= 65s) unless live (-1) or unknown (0)
  if (durationSec > 0 && durationSec <= 65) return true;

  return false;
}

export function normalizeVideoNode(raw, { minDurationSec = 66, allowLive = true } = {}) {
  if (!raw || typeof raw !== 'object') return null;

  const typeName = String(raw.type || '');
  if (
    typeName.includes('Reel') ||
    typeName.includes('Short') ||
    typeName.includes('Ad') ||
    typeName.includes('Promoted') ||
    typeName.includes('Shelf')
  ) {
    return null;
  }

  const videoId = raw.id || raw.video_id || raw.content_id || '';
  if (!videoId || typeof videoId !== 'string' || videoId.length < 8 || videoId.length > 20) {
    return null;
  }

  const title = extractText(raw.title) || extractText(raw?.metadata?.title);
  if (!title) return null;

  let durationText = extractText(raw.duration) || extractText(raw.length_text);
  let durationSec = 0;
  if (typeof raw.duration === 'object' && typeof raw.duration?.seconds === 'number') {
    durationSec = raw.duration.seconds;
    if (!durationText) durationText = formatDuration(durationSec);
  } else if (typeof raw.duration?.text === 'string') {
    durationText = raw.duration.text;
    durationSec = parseDurationToSeconds(durationText);
  } else {
    durationSec = parseDurationToSeconds(durationText);
  }

  const isLive =
    Boolean(raw.is_live) ||
    String(durationText).toUpperCase() === 'LIVE' ||
    durationSec === -1;

  if (isLive && !allowLive) return null;

  if (!isLive) {
    if (isShortVideo(raw, durationSec, title)) return null;
    if (durationSec > 0 && durationSec < minDurationSec) return null;
  }

  const author = raw.author || raw.channel || null;
  const channelName =
    extractText(author?.name) ||
    extractText(raw.short_byline_text) ||
    extractText(raw.owner_text) ||
    'YouTube Creator';
  const channelId =
    author?.id ||
    author?.endpoint?.payload?.browseId ||
    raw.channel_id ||
    '';
  const channelAvatar =
    extractBestThumb(author?.thumbnails) ||
    extractBestThumb(raw.channel_thumbnail?.thumbnails) ||
    '';
  const isVerified = Boolean(
    author?.is_verified ||
      author?.is_verified_artist ||
      (Array.isArray(raw.owner_badges) && raw.owner_badges.length > 0)
  );

  const viewsText =
    extractText(raw.short_view_count) ||
    extractText(raw.view_count) ||
    extractText(raw.views) ||
    '';
  const publishedText =
    extractText(raw.published) ||
    extractText(raw.published_time) ||
    extractText(raw.published_time_text) ||
    '';
  const descriptionSnippet =
    extractText(raw.description_snippet) ||
    extractText(raw.description) ||
    '';

  const thumbUrl =
    extractBestThumb(raw.thumbnails) ||
    extractBestThumb(raw.thumbnail) ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const badges = [];
  if (Array.isArray(raw.badges)) {
    for (const b of raw.badges) {
      const label = extractText(b?.label) || extractText(b);
      if (label && !label.toLowerCase().includes('ad') && badges.length < 2) {
        badges.push(label);
      }
    }
  }
  if (isLive && !badges.includes('LIVE')) badges.unshift('LIVE');

  return {
    id: videoId,
    title,
    thumbnail: thumbUrl,
    fallbackThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: isLive ? 'LIVE' : durationText || formatDuration(durationSec),
    durationSeconds: isLive ? 0 : durationSec,
    isLive,
    channelName,
    channelId,
    channelAvatar,
    isVerified,
    views: viewsText,
    published: publishedText,
    description: descriptionSnippet,
    badges,
  };
}

export function extractVideosFromList(items = [], opts = {}) {
  const seen = new Set();
  const results = [];

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const el of node) visit(el);
      return;
    }

    const typeName = String(node.type || '');
    if (typeName.includes('ReelShelf') || typeName.includes('Shorts') || typeName.includes('Ad')) {
      return;
    }

    const vid = normalizeVideoNode(node, opts);
    if (vid && !seen.has(vid.id)) {
      seen.add(vid.id);
      results.push(vid);
      return;
    }

    if (Array.isArray(node.contents)) visit(node.contents);
    if (Array.isArray(node.items)) visit(node.items);
    if (node.content && typeof node.content === 'object') visit(node.content);
  };

  visit(items);
  return results;
}

export function normalizeComment(thread) {
  const comment = thread?.comment || thread;
  if (!comment) return null;

  const content = extractText(comment.content);
  if (!content) return null;

  const author = comment.author || {};
  return {
    id: comment.comment_id || `${author.id || 'u'}-${Math.random().toString(36).slice(2, 8)}`,
    authorName: extractText(author.name) || 'Viewer',
    authorId: author.id || '',
    authorAvatar: extractBestThumb(author.thumbnails) || '',
    isVerified: Boolean(author.is_verified || author.is_verified_artist),
    isChannelOwner: Boolean(author.is_moderator || comment.author_is_channel_owner),
    text: content,
    published: extractText(comment.published_time) || extractText(comment.published) || '',
    likes: extractText(comment.vote_count) || extractText(comment.like_count) || '',
    isPinned: Boolean(comment.is_pinned),
    replyCount: Number(comment.reply_count || 0),
  };
}
