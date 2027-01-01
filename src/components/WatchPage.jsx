import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Download,
  ListPlus,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Clock,
  Pin,
  MessageSquare,
} from 'lucide-react';
import VideoPlayer from './VideoPlayer.jsx';
import { VideoCard } from './VideoCard.jsx';
import { initials, parseTimestampToSeconds } from '../utils/format.js';

export default function WatchPage({
  videoId,
  initialVideo,
  library,
  theaterMode,
  onToggleTheater,
  onToggleAmbient,
  onToggleAutoplay,
  onPlayVideo,
  onOpenChannel,
  onToggleLike,
  onToggleDislike,
  onToggleSubscribe,
  onToggleWatchLater,
  onOpenSavePlaylist,
  onOpenDownload,
  onShare,
  onSaveProgress,
  onVideoLoaded,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState([]);
  const [commentCount, setCommentCount] = useState('');
  const [descExpanded, setDescExpanded] = useState(false);
  const [relatedFilter, setRelatedFilter] = useState('All');
  const videoElRef = useRef(null);

  const minDuration = library.settings?.minDurationSec ?? 66;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDescExpanded(false);
    setRelatedFilter('All');
    setComments([]);
    setCommentCount('');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    fetch(`/api/video/${encodeURIComponent(videoId)}?minDuration=${minDuration}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        setData(json);
        setLoading(false);
        if (json?.video) onVideoLoaded?.(json.video, json);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    fetch(`/api/video/${encodeURIComponent(videoId)}/comments`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        setComments(Array.isArray(json?.comments) ? json.comments : []);
        setCommentCount(json?.totalCount || '');
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [videoId, minDuration]);

  const video = data?.video || initialVideo || { id: videoId, title: 'Loading video...' };
  const isLiked = library.liked?.some((v) => v.id === video.id);
  const isDisliked = library.disliked?.some((v) => v.id === video.id);
  const isWatchLater = library.watchLater?.some((v) => v.id === video.id);
  const isSubscribed = Boolean(
    video.channelId && library.subscriptions?.some((c) => c.id === video.channelId)
  );
  const savedProgress = library.progress?.[video.id]?.currentTime || 0;

  const filteredRelated = useMemo(() => {
    const list = data?.related || [];
    if (relatedFilter === 'From Channel') {
      return list.filter(
        (v) =>
          (video.channelId && v.channelId === video.channelId) ||
          v.channelName === video.channelName
      );
    }
    if (relatedFilter === 'Long (15+ min)') {
      return list.filter((v) => (v.durationSeconds || 0) >= 900);
    }
    return list;
  }, [data?.related, relatedFilter, video.channelId, video.channelName]);

  const handleTimestampSeek = (ts) => {
    const secs = parseTimestampToSeconds(ts);
    if (videoElRef.current) {
      videoElRef.current.currentTime = secs;
      videoElRef.current.play?.().catch(() => {});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const renderDescriptionWithTimestamps = (text = '') => {
    const regex = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;
    const parts = text.split(regex);
    return parts.map((part, idx) =>
      /^\d{1,2}:\d{2}(?::\d{2})?$/.test(part) ? (
        <button
          key={idx}
          type="button"
          className="yt-timestamp-link"
          onClick={(e) => {
            e.stopPropagation();
            handleTimestampSeek(part);
          }}
        >
          {part}
        </button>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  const playerEl = (
    <VideoPlayer
      videoId={videoId}
      thumbnail={video.thumbnail || initialVideo?.thumbnail}
      playback={data?.playback}
      initialTime={savedProgress}
      theaterMode={theaterMode}
      ambientMode={library.settings?.ambientMode !== false}
      autoplay={library.settings?.autoplay !== false}
      onToggleTheater={onToggleTheater}
      onToggleAmbient={onToggleAmbient}
      onNext={() => {
        const nextVid = data?.related?.[0];
        if (nextVid) onPlayVideo(nextVid);
      }}
      onProgress={(cur, dur) => onSaveProgress?.(video.id, cur, dur)}
      onVideoRefReady={(el) => (videoElRef.current = el)}
    />
  );

  const metaAndComments = (
    <div className="yt-watch-primary">
      {!theaterMode && playerEl}

      <h1 className="yt-watch-title">{video.title}</h1>

      <div className="yt-watch-bar">
        <div className="yt-watch-channel">
          <div
            className="yt-card-avatar"
            style={{ width: 40, height: 40 }}
            onClick={() =>
              video.channelId &&
              onOpenChannel(video.channelId, {
                id: video.channelId,
                name: video.channelName,
                avatar: video.channelAvatar,
              })
            }
          >
            {video.channelAvatar ? (
              <img
                src={video.channelAvatar}
                alt={video.channelName}
                className="yt-watch-avatar"
              />
            ) : (
              initials(video.channelName)
            )}
          </div>
          <div>
            <div
              className="yt-watch-channel-name"
              onClick={() =>
                video.channelId &&
                onOpenChannel(video.channelId, {
                  id: video.channelId,
                  name: video.channelName,
                  avatar: video.channelAvatar,
                })
              }
            >
              {video.channelName}
              {video.isVerified && <CheckCircle2 size={15} color="var(--jx-accent)" />}
            </div>
            {video.subscriberCount && (
              <div className="yt-watch-subcount">{video.subscriberCount}</div>
            )}
          </div>
          <button
            id="btn-subscribe"
            className={`yt-sub-btn ${isSubscribed ? 'subscribed' : ''}`}
            onClick={() =>
              onToggleSubscribe({
                id: video.channelId || video.channelName,
                name: video.channelName,
                avatar: video.channelAvatar,
                subscribers: video.subscriberCount,
              })
            }
          >
            {isSubscribed ? (
              <>
                <Bell size={16} /> Subscribed
              </>
            ) : (
              'Subscribe'
            )}
          </button>
        </div>

        <div className="yt-watch-actions">
          <div className="yt-like-group">
            <button
              id="btn-like-video"
              className={`yt-like-btn ${isLiked ? 'active' : ''}`}
              onClick={() => onToggleLike(video)}
            >
              <ThumbsUp size={18} fill={isLiked ? 'currentColor' : 'none'} />
              <span>{video.likes || (isLiked ? 'Liked' : 'Like')}</span>
            </button>
            <div className="yt-like-divider" />
            <button
              className={`yt-like-btn ${isDisliked ? 'active' : ''}`}
              onClick={() => onToggleDislike(video)}
              aria-label="Dislike"
            >
              <ThumbsDown size={18} fill={isDisliked ? 'currentColor' : 'none'} />
            </button>
          </div>

          <button className="yt-pill-btn" onClick={() => onShare(video)}>
            <Share2 size={17} /> Share
          </button>

          <button
            id="btn-watch-download"
            className="yt-pill-btn download"
            onClick={() => onOpenDownload(video, data?.downloads)}
          >
            <Download size={17} /> Download
          </button>

          <button
            className="yt-pill-btn"
            onClick={() => onToggleWatchLater(video)}
          >
            <Clock
              size={17}
              color={isWatchLater ? 'var(--jx-accent)' : 'currentColor'}
            />
            {isWatchLater ? 'Saved' : 'Later'}
          </button>

          <button
            className="yt-pill-btn"
            onClick={() => onOpenSavePlaylist(video)}
          >
            <ListPlus size={17} /> Save
          </button>
        </div>
      </div>

      {/* Expandable Description Box */}
      <div
        className={`yt-desc-box ${descExpanded ? 'expanded' : ''}`}
        onClick={() => !descExpanded && setDescExpanded(true)}
      >
        <div className="yt-desc-stats">
          <span>{video.viewsFull || video.views}</span>
          {video.published && <span>{video.published}</span>}
          <span style={{ color: 'var(--jx-accent)' }}>Ad-Free Playback</span>
        </div>
        {video.description ? (
          <>
            <div className={`yt-desc-text ${descExpanded ? '' : 'clamped'}`}>
              {renderDescriptionWithTimestamps(video.description)}
            </div>
            <button
              className="yt-desc-toggle"
              onClick={(e) => {
                e.stopPropagation();
                setDescExpanded((v) => !v);
              }}
            >
              {descExpanded ? 'Show less' : '...more'}
            </button>
          </>
        ) : (
          <div className="yt-desc-text" style={{ color: 'var(--jx-text-secondary)' }}>
            {loading ? 'Loading video details...' : 'No description provided.'}
          </div>
        )}
      </div>

      {/* Comments Section */}
      <section className="yt-comments" aria-label="Comments">
        <div className="yt-comments-header">
          <MessageSquare size={20} color="var(--jx-accent)" />
          <span>{commentCount ? `${commentCount} Comments` : 'Comments'}</span>
        </div>

        {comments.length === 0 ? (
          <div style={{ color: 'var(--jx-text-secondary)', fontSize: 14, paddingBottom: 24 }}>
            {loading ? 'Loading comments...' : 'Comments are unavailable or empty for this video.'}
          </div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="yt-comment-item">
              {c.authorAvatar ? (
                <img
                  src={c.authorAvatar}
                  alt={c.authorName}
                  className="yt-comment-avatar"
                />
              ) : (
                <div
                  className="yt-card-avatar"
                  style={{ width: 40, height: 40 }}
                >
                  {initials(c.authorName)}
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="yt-comment-author">
                  <span
                    className={c.isChannelOwner ? 'yt-comment-owner-pill' : ''}
                  >
                    {c.authorName}
                  </span>
                  {c.isPinned && (
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--jx-accent)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <Pin size={11} /> Pinned
                    </span>
                  )}
                  <span className="yt-comment-time">{c.published}</span>
                </div>
                <div className="yt-comment-text">{c.text}</div>
                <div className="yt-comment-meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <ThumbsUp size={13} /> {c.likes || ''}
                  </span>
                  {c.replyCount > 0 && (
                    <span style={{ color: 'var(--jx-accent)', fontWeight: 600 }}>
                      {c.replyCount} replies
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );

  const relatedSidebar = (
    <aside className="yt-related-col" aria-label="Up next videos">
      <div className="yt-related-header">
        <span style={{ fontWeight: 700, fontSize: 15 }}>Up Next</span>
        <div className="yt-toggle-row">
          <span>Autoplay</span>
          <button
            className={`yt-switch ${library.settings?.autoplay !== false ? 'on' : ''}`}
            onClick={onToggleAutoplay}
            aria-label="Toggle autoplay"
          >
            <span className="yt-switch-knob" />
          </button>
        </div>
      </div>

      <div className="yt-related-chips">
        {['All', 'From Channel', 'Long (15+ min)'].map((chip) => (
          <button
            key={chip}
            className={`yt-chip ${relatedFilter === chip ? 'active' : ''}`}
            onClick={() => setRelatedFilter(chip)}
          >
            {chip}
          </button>
        ))}
      </div>

      {loading && !data?.related ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '168px 1fr', gap: 10 }}>
              <div className="yt-skeleton" style={{ aspectRatio: '16/9' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="yt-skeleton" style={{ height: 14, width: '92%' }} />
                <div className="yt-skeleton" style={{ height: 12, width: '65%' }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        filteredRelated.map((rv) => {
          const p = library.progress?.[rv.id];
          const pct = p?.duration ? (p.currentTime / p.duration) * 100 : 0;
          return (
            <VideoCard
              key={rv.id}
              video={rv}
              variant="compact"
              progressPct={pct}
              isInWatchLater={library.watchLater?.some((w) => w.id === rv.id)}
              onPlay={onPlayVideo}
              onOpenChannel={onOpenChannel}
              onToggleWatchLater={onToggleWatchLater}
              onOpenSavePlaylist={onOpenSavePlaylist}
              onDownload={onOpenDownload}
              onShare={onShare}
            />
          );
        })
      )}
    </aside>
  );

  if (theaterMode) {
    return (
      <div className="yt-watch-page theater">
        <div className="yt-watch-theater-band">{playerEl}</div>
        <div className="yt-watch-theater-body">
          {metaAndComments}
          {relatedSidebar}
        </div>
      </div>
    );
  }

  return (
    <div className="yt-watch-page">
      {metaAndComments}
      {relatedSidebar}
    </div>
  );
}
