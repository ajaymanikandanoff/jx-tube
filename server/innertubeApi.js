// Direct InnerTube REST API client for JX Tube (resilient, zero version-lock 400 errors)
// Fetches live long-form YouTube feeds, search, suggestions, video metadata, comments, and channels.

import { parseDurationToSeconds, formatDuration, isShortVideo } from './normalizer.js';

const WEB_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

const WEB_CLIENT = {
  clientName: 'WEB',
  clientVersion: '2.20260601.01.00',
  gl: 'IN',
  hl: 'en',
};

// YouTube search filter `sp` tokens (base64 protobuf filters for type=Video + option)
const SEARCH_SP = {
  all: 'EgIQAQ%3D%3D', // Video only
  long: 'EgIYAg%3D%3D', // Video > 20 minutes
  medium: 'EgIYAw%3D%3D', // Video 4-20 minutes
  recent: 'EgIIAw%3D%3D', // This week
  today: 'EgIIAg%3D%3D', // Today
  popular: 'CAMSAhAB', // Sort by view count (videos)
  date: 'CAISAhAB', // Sort by upload date (videos)
  hd: 'EgIgAQ%3D%3D', // HD
  '4k': 'EgJwAQ%3D%3D', // 4K
  live: 'EgJAAQ%3D%3D', // Live
};

export function runsText(obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj.trim();
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
  if (typeof obj.content === 'string') return obj.content.trim();
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r) => r?.text || '').join('').trim();
  }
  return '';
}

export function bestThumb(thumbs = [], fallbackId = '') {
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    const sorted = [...thumbs]
      .filter((t) => t && typeof t.url === 'string')
      .sort((a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0));
    const url = sorted[0]?.url || '';
    if (url.startsWith('//')) return `https:${url}`;
    if (url) return url;
  }
  return fallbackId ? `https://i.ytimg.com/vi/${fallbackId}/hqdefault.jpg` : '';
}

async function innertubePost(endpoint, payload = {}) {
  const res = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': WEB_UA,
      Origin: 'https://www.youtube.com',
      Referer: 'https://www.youtube.com/',
    },
    body: JSON.stringify({
      context: { client: WEB_CLIENT },
      ...payload,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`InnerTube ${endpoint} returned HTTP ${res.status}`);
  }
  return res.json();
}

function normalizeRenderer(vr, { minDurationSec = 66, allowLive = true } = {}) {
  if (!vr || typeof vr !== 'object') return null;

  const videoId = vr.videoId;
  if (!videoId || typeof videoId !== 'string') return null;

  const title = runsText(vr.title);
  if (!title) return null;

  const badgesArr = Array.isArray(vr.badges) ? vr.badges : [];
  const badgeLabels = badgesArr
    .map((b) => runsText(b?.metadataBadgeRenderer?.label))
    .filter(Boolean);

  const lengthOverlay = (vr.thumbnailOverlays || []).find(
    (o) => o?.thumbnailOverlayTimeStatusRenderer
  )?.thumbnailOverlayTimeStatusRenderer;
  const overlayStyle = String(lengthOverlay?.style || '').toUpperCase();
  const durationText =
    runsText(vr.lengthText) || runsText(lengthOverlay?.text) || '';

  const isLive =
    overlayStyle === 'LIVE' ||
    durationText.toUpperCase() === 'LIVE' ||
    badgeLabels.some((l) => l.toUpperCase() === 'LIVE');

  if (isLive && !allowLive) return null;
  if (overlayStyle === 'SHORTS') return null;

  const durationSec = isLive ? 0 : parseDurationToSeconds(durationText);

  if (!isLive) {
    const fakeRaw = {
      type: vr.videoId ? 'Video' : '',
      endpoint: { metadata: { url: vr?.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || '' } },
      thumbnail_overlays: overlayStyle ? [{ style: overlayStyle }] : [],
    };
    if (isShortVideo(fakeRaw, durationSec, title)) return null;
    if (durationSec > 0 && durationSec < minDurationSec) return null;
  }

  const ownerRun = vr.ownerText?.runs?.[0] || vr.shortBylineText?.runs?.[0] || vr.longBylineText?.runs?.[0];
  const channelName = ownerRun?.text || runsText(vr.ownerText) || runsText(vr.shortBylineText) || 'YouTube Creator';
  const channelId = ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
  const channelAvatar = bestThumb(
    vr.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails ||
      vr.channelThumbnail?.thumbnails
  );
  const isVerified = (vr.ownerBadges || []).some((b) => {
    const icon = b?.metadataBadgeRenderer?.icon?.iconType || '';
    return icon.includes('CHECK') || icon.includes('OFFICIAL') || icon.includes('MUSIC');
  });

  const views = runsText(vr.shortViewCountText) || runsText(vr.viewCountText) || '';
  const published = runsText(vr.publishedTimeText) || '';
  const description =
    runsText(vr.detailedMetadataSnippets?.[0]?.snippetText) ||
    runsText(vr.descriptionSnippet) ||
    '';

  return {
    id: videoId,
    title,
    thumbnail: bestThumb(vr.thumbnail?.thumbnails, videoId),
    fallbackThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: isLive ? 'LIVE' : durationText || formatDuration(durationSec),
    durationSeconds: durationSec,
    isLive,
    channelName,
    channelId,
    channelAvatar,
    isVerified,
    views,
    published,
    description,
    badges: badgeLabels.slice(0, 2),
  };
}

// Parse newer YouTube `lockupViewModel` cards used in Watch Next & Home feeds
function normalizeLockup(lvm, { minDurationSec = 66, allowLive = true } = {}) {
  if (!lvm || typeof lvm !== 'object') return null;
  const videoId =
    lvm.contentId ||
    lvm.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint?.videoId;
  if (!videoId || videoId.length < 8 || videoId.length > 16) return null;

  const meta = lvm.metadata?.lockupMetadataViewModel;
  const title = runsText(meta?.title);
  if (!title) return null;

  // Extract duration badge from thumbnail overlays
  const overlays =
    lvm.contentImage?.thumbnailViewModel?.overlays || [];
  let durationText = '';
  let isLive = false;
  for (const ov of overlays) {
    const badges = ov?.thumbnailBottomOverlayViewModel?.badges || [];
    for (const b of badges) {
      const txt = b?.thumbnailBadgeViewModel?.text;
      if (txt) {
        if (txt.toUpperCase() === 'LIVE') isLive = true;
        else if (/\d+:\d+/.test(txt)) durationText = txt;
      }
    }
  }
  if (isLive && !allowLive) return null;
  const durationSec = isLive ? 0 : parseDurationToSeconds(durationText);
  if (!isLive) {
    if (isShortVideo({}, durationSec, title)) return null;
    if (durationSec > 0 && durationSec < minDurationSec) return null;
  }

  const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
  const channelName = rows?.[0]?.metadataParts?.[0]?.text?.content || 'YouTube Creator';
  const statParts = rows?.[1]?.metadataParts || [];
  const views = statParts?.[0]?.text?.content || '';
  const published = statParts?.[1]?.text?.content || '';
  const channelAvatar = bestThumb(
    meta?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources
  );
  const channelId =
    meta?.image?.decoratedAvatarViewModel?.rendererContext?.commandContext?.onTap?.innertubeCommand?.browseEndpoint?.browseId || '';

  return {
    id: videoId,
    title,
    thumbnail: bestThumb(
      lvm.contentImage?.thumbnailViewModel?.image?.sources,
      videoId
    ),
    fallbackThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: isLive ? 'LIVE' : durationText || formatDuration(durationSec),
    durationSeconds: durationSec,
    isLive,
    channelName,
    channelId,
    channelAvatar,
    isVerified: false,
    views,
    published,
    description: '',
    badges: isLive ? ['LIVE'] : [],
  };
}

function collectVideosFromJson(root, opts = {}) {
  const seen = new Set();
  const out = [];

  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const el of node) walk(el);
      return;
    }

    // Explicitly skip ad slots and Shorts/Reel shelves
    if (
      node.reelShelfRenderer ||
      node.reelItemRenderer ||
      node.adSlotRenderer ||
      node.promotedSparklesWebRenderer ||
      node.richShelfRenderer?.title?.runs?.[0]?.text?.toLowerCase?.() === 'shorts'
    ) {
      return;
    }

    if (node.videoRenderer) {
      const v = normalizeRenderer(node.videoRenderer, opts);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
      }
      return;
    }
    if (node.compactVideoRenderer) {
      const v = normalizeRenderer(node.compactVideoRenderer, opts);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
      }
      return;
    }
    if (node.gridVideoRenderer) {
      const v = normalizeRenderer(node.gridVideoRenderer, opts);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
      }
      return;
    }
    if (node.lockupViewModel) {
      const v = normalizeLockup(node.lockupViewModel, opts);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
      }
      return;
    }

    for (const k of Object.keys(node)) {
      if (k === 'responseContext' || k === 'trackingParams') continue;
      walk(node[k]);
    }
  };

  walk(root);
  return out;
}

export async function searchYouTube(query, filter = 'all', minDurationSec = 66) {
  const spKey = SEARCH_SP[filter] ? filter : 'all';
  const payload = {
    query: String(query || '').trim(),
    params: decodeURIComponent(SEARCH_SP[spKey]),
  };
  const data = await innertubePost('search', payload);
  return collectVideosFromJson(data?.contents, {
    minDurationSec,
    allowLive: true,
  });
}

export async function getSuggestionsYouTube(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const res = await fetch(
    `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`,
    { signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.[1]) ? data[1].slice(0, 10) : [];
}

export async function getVideoNextInfo(videoId, minDurationSec = 66) {
  const data = await innertubePost('next', { videoId });
  const twoCol = data?.contents?.twoColumnWatchNextResults;
  const contentList = twoCol?.results?.results?.contents || [];

  const primary = contentList.find((c) => c.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer;
  const secondary = contentList.find((c) => c.videoSecondaryInfoRenderer)?.videoSecondaryInfoRenderer;
  const owner = secondary?.owner?.videoOwnerRenderer;

  const title = runsText(primary?.title) || 'Video';
  const viewsFull = runsText(primary?.viewCount?.videoViewCountRenderer?.viewCount) || '';
  const viewsShort = runsText(primary?.viewCount?.videoViewCountRenderer?.shortViewCount) || viewsFull;
  const published = runsText(primary?.relativeDateText) || runsText(primary?.dateText) || '';

  // Extract likes text from segmentedLikeDislikeButtonViewModel or topLevelButtons
  let likes = '';
  const topButtons = primary?.videoActions?.menuRenderer?.topLevelButtons || [];
  for (const btn of topButtons) {
    const seg = btn?.segmentedLikeDislikeButtonViewModel?.likeButtonViewModel?.likeButtonViewModel?.toggleButtonViewModel?.toggleButtonViewModel?.defaultButtonViewModel?.buttonViewModel;
    if (seg?.title && seg.title !== 'Like') {
      likes = seg.title;
      break;
    }
    const legacy = btn?.segmentedLikeDislikeButtonRenderer?.likeButton?.toggleButtonRenderer?.defaultText;
    if (legacy) {
      likes = runsText(legacy);
      break;
    }
  }

  const collabItem =
    owner?.navigationEndpoint?.showDialogCommand?.panelLoadingStrategy?.inlineContent
      ?.dialogViewModel?.customContent?.listViewModel?.listItems?.[0]?.listItemViewModel;

  const channelName =
    runsText(owner?.title) ||
    collabItem?.title?.content ||
    'YouTube Creator';
  const channelId =
    owner?.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
    owner?.navigationEndpoint?.browseEndpoint?.browseId ||
    collabItem?.title?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId ||
    collabItem?.rendererContext?.commandContext?.onTap?.innertubeCommand?.browseEndpoint?.browseId ||
    '';
  const channelAvatar =
    bestThumb(owner?.thumbnail?.thumbnails) ||
    bestThumb(collabItem?.leadingAccessory?.avatarViewModel?.image?.sources) ||
    '';
  const subscriberCount =
    runsText(owner?.subscriberCountText) ||
    collabItem?.subtitle?.content ||
    '';
  const isVerified = (owner?.badges || []).some((b) =>
    String(b?.metadataBadgeRenderer?.icon?.iconType || '').includes('CHECK')
  );

  const description =
    runsText(secondary?.attributedDescription) ||
    runsText(secondary?.description) ||
    '';

  const relatedRaw = twoCol?.secondaryResults?.secondaryResults?.results || [];
  const related = collectVideosFromJson(relatedRaw, {
    minDurationSec,
    allowLive: true,
  })
    .filter((v) => v.id !== videoId)
    .slice(0, 24);

  // Locate comments continuation token if present
  let commentsToken = null;
  const commentSection = contentList.find(
    (c) => c?.itemSectionRenderer?.sectionIdentifier === 'comment-item-section'
  )?.itemSectionRenderer;
  commentsToken =
    commentSection?.contents?.[0]?.continuationItemRenderer?.continuationEndpoint
      ?.continuationCommand?.token || null;

  return {
    video: {
      id: videoId,
      title,
      description,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      fallbackThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      channelId,
      channelName,
      channelAvatar,
      subscriberCount,
      isVerified,
      views: viewsShort,
      viewsFull,
      published,
      likes,
    },
    related,
    commentsToken,
  };
}

export async function getCommentsYouTube(videoId) {
  const next = await getVideoNextInfo(videoId);
  if (!next.commentsToken) return { totalCount: '', comments: [] };

  const data = await innertubePost('next', { continuation: next.commentsToken });
  const endpoints = data?.onResponseReceivedEndpoints || [];

  let totalCount = '';
  const comments = [];

  for (const ep of endpoints) {
    const items =
      ep?.reloadContinuationItemsCommand?.continuationItems ||
      ep?.appendContinuationItemsAction?.continuationItems ||
      [];
    for (const item of items) {
      if (item?.commentsHeaderRenderer?.countText) {
        totalCount = runsText(item.commentsHeaderRenderer.countText);
      }
      const c = item?.commentThreadRenderer?.comment?.commentRenderer;
      if (c) {
        comments.push({
          id: c.commentId,
          authorName: runsText(c.authorText) || 'Viewer',
          authorAvatar: bestThumb(c.authorThumbnail?.thumbnails),
          isChannelOwner: Boolean(c.authorIsChannelOwner),
          isPinned: Boolean(c.pinnedCommentBadge),
          text: runsText(c.contentText),
          published: runsText(c.publishedTimeText),
          likes: runsText(c.voteCount),
          replyCount: Number(c.replyCount || 0),
        });
      }
    }
  }

  // Also check newer entityBatchUpdate format (`commentEntityPayload`)
  if (comments.length === 0) {
    const mutations = data?.frameworkUpdates?.entityBatchUpdate?.mutations || [];
    for (const m of mutations) {
      const p = m?.payload?.commentEntityPayload;
      if (!p?.properties?.content?.content) continue;
      comments.push({
        id: p.properties.commentId || `c-${comments.length}`,
        authorName: p.author?.displayName || 'Viewer',
        authorAvatar: p.author?.avatarThumbnailUrl || '',
        isChannelOwner: Boolean(p.author?.isCreator),
        isPinned: false,
        text: p.properties.content.content,
        published: p.properties.publishedTime || '',
        likes: p.toolbar?.likeCountNotliked || '',
        replyCount: Number(p.properties.replyLevel || 0),
      });
    }
  }

  return { totalCount, comments: comments.slice(0, 30) };
}

export async function getChannelYouTube(channelId, tab = 'videos') {
  // EgZ2aWRlb3PyBgQKAjoA = Videos tab protobuf param
  const data = await innertubePost('browse', {
    browseId: channelId,
    params: 'EgZ2aWRlb3PyBgQKAjoA',
  });

  const meta = data?.metadata?.channelMetadataRenderer || {};
  const header = data?.header?.pageHeaderRenderer || data?.header?.c4TabbedHeaderRenderer || {};
  const pageView = header?.content?.pageHeaderViewModel;

  const name =
    meta.title ||
    runsText(header.title) ||
    pageView?.title?.dynamicTextViewModel?.text?.content ||
    'Channel';
  const avatar =
    bestThumb(meta.avatar?.thumbnails) ||
    bestThumb(header.avatar?.thumbnails) ||
    bestThumb(pageView?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources);
  const banner =
    bestThumb(header.banner?.thumbnails) ||
    bestThumb(pageView?.banner?.imageBannerViewModel?.image?.sources);

  const metaRows = pageView?.metadata?.contentMetadataViewModel?.metadataRows || [];
  const handle = metaRows?.[0]?.metadataParts?.[0]?.text?.content || '';
  const subscribers =
    runsText(header.subscriberCountText) ||
    metaRows?.[1]?.metadataParts?.[0]?.text?.content ||
    '';
  const videosCount =
    runsText(header.videosCountText) ||
    metaRows?.[1]?.metadataParts?.[1]?.text?.content ||
    '';

  let videos = collectVideosFromJson(data?.contents, {
    minDurationSec: 66,
    allowLive: true,
  });

  if (tab === 'popular' && videos.length > 1) {
    const parseViews = (v = '') => {
      const s = String(v).replace(/,/g, '').toUpperCase();
      const m = s.match(/([\d.]+)\s*([KMB]?)/);
      if (!m) return 0;
      const n = parseFloat(m[1]);
      if (m[2] === 'B') return n * 1e9;
      if (m[2] === 'M') return n * 1e6;
      if (m[2] === 'K') return n * 1e3;
      return n;
    };
    videos = [...videos].sort((a, b) => parseViews(b.views) - parseViews(a.views));
  }

  return {
    channel: {
      id: channelId,
      name,
      handle,
      description: meta.description || '',
      avatar,
      banner,
      subscribers,
      videosCount,
      isVerified: false,
    },
    videos: videos.slice(0, 36),
  };
}
