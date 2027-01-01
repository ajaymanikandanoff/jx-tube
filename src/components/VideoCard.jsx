import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ListPlus,
  MoreVertical,
  Share2,
  Trash2,
} from 'lucide-react';
import { initials } from '../utils/format.js';

export function VideoCard({
  video,
  variant = 'grid', // 'grid' | 'search' | 'compact'
  progressPct = 0,
  isInWatchLater = false,
  onPlay,
  onOpenChannel,
  onToggleWatchLater,
  onOpenSavePlaylist,
  onDownload,
  onShare,
  onRemove,
  removeLabel = 'Remove',
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [imgSrc, setImgSrc] = useState(video.thumbnail);
  const menuRef = useRef(null);

  useEffect(() => {
    setImgSrc(video.thumbnail);
  }, [video.thumbnail]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const handleThumbError = () => {
    if (video.fallbackThumbnail && imgSrc !== video.fallbackThumbnail) {
      setImgSrc(video.fallbackThumbnail);
    } else {
      setImgSrc(`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`);
    }
  };

  const handleChannelClick = (e) => {
    e.stopPropagation();
    if (video.channelId && onOpenChannel) {
      onOpenChannel(video.channelId, {
        id: video.channelId,
        name: video.channelName,
        avatar: video.channelAvatar,
      });
    }
  };

  const thumbNode = (
    <div className="yt-thumb-wrap">
      <img
        src={imgSrc}
        alt={video.title}
        className="yt-thumb-img"
        loading="lazy"
        onError={handleThumbError}
      />
      {video.duration && (
        <span className={`yt-duration-badge ${video.isLive ? 'live' : ''}`}>
          {video.duration}
        </span>
      )}
      {progressPct > 2 && (
        <div className="yt-thumb-progress">
          <div
            className="yt-thumb-progress-fill"
            style={{ width: `${Math.min(100, progressPct)}%` }}
          />
        </div>
      )}
      <div className="yt-thumb-actions">
        <button
          className="yt-thumb-action-btn"
          title={isInWatchLater ? 'Remove from Watch Later' : 'Watch Later'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWatchLater?.(video);
          }}
        >
          <Clock size={15} color={isInWatchLater ? 'var(--jx-accent)' : 'currentColor'} />
        </button>
        <button
          className="yt-thumb-action-btn"
          title="Download Video / Audio"
          onClick={(e) => {
            e.stopPropagation();
            onDownload?.(video);
          }}
        >
          <Download size={15} />
        </button>
      </div>
    </div>
  );

  const menuNode = (
    <div ref={menuRef} style={{ position: 'relative' }}>
      <button
        className={`yt-card-menu-btn ${menuOpen ? 'open' : ''}`}
        aria-label="More options"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((o) => !o);
        }}
      >
        <MoreVertical size={18} />
      </button>
      {menuOpen && (
        <div className="yt-context-menu" onClick={(e) => e.stopPropagation()}>
          <button
            className="yt-context-item"
            onClick={() => {
              onToggleWatchLater?.(video);
              setMenuOpen(false);
            }}
          >
            <Clock size={16} />
            {isInWatchLater ? 'Remove from Watch Later' : 'Save to Watch Later'}
          </button>
          <button
            className="yt-context-item"
            onClick={() => {
              onOpenSavePlaylist?.(video);
              setMenuOpen(false);
            }}
          >
            <ListPlus size={16} /> Save to playlist
          </button>
          <button
            className="yt-context-item"
            onClick={() => {
              onDownload?.(video);
              setMenuOpen(false);
            }}
          >
            <Download size={16} /> Download Video / MP3
          </button>
          <button
            className="yt-context-item"
            onClick={() => {
              onShare?.(video);
              setMenuOpen(false);
            }}
          >
            <Share2 size={16} /> Share link
          </button>
          {onRemove && (
            <button
              className="yt-context-item"
              onClick={() => {
                onRemove(video);
                setMenuOpen(false);
              }}
            >
              <Trash2 size={16} /> {removeLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );

  const statsLine = [video.views, video.published].filter(Boolean).join(' • ');

  if (variant === 'compact') {
    return (
      <article className="yt-compact-card" onClick={() => onPlay(video)}>
        {thumbNode}
        <div style={{ minWidth: 0, display: 'flex', gap: 4 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 className="yt-compact-title" title={video.title}>
              {video.title}
            </h3>
            <div className="yt-compact-sub" onClick={handleChannelClick}>
              {video.channelName}
              {video.isVerified && (
                <CheckCircle2
                  size={12}
                  style={{ display: 'inline', marginLeft: 4, verticalAlign: -1 }}
                />
              )}
            </div>
            {statsLine && <div className="yt-compact-sub">{statsLine}</div>}
          </div>
          {menuNode}
        </div>
      </article>
    );
  }

  if (variant === 'search') {
    return (
      <article className="yt-search-card" onClick={() => onPlay(video)}>
        {thumbNode}
        <div style={{ minWidth: 0, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h3 className="yt-search-card-title">{video.title}</h3>
            {statsLine && <div className="yt-search-card-stats">{statsLine}</div>}
            <div className="yt-search-card-channel" onClick={handleChannelClick}>
              {video.channelAvatar ? (
                <img src={video.channelAvatar} alt={video.channelName} />
              ) : (
                <div
                  className="yt-card-avatar"
                  style={{ width: 24, height: 24, fontSize: 10 }}
                >
                  {initials(video.channelName)}
                </div>
              )}
              <span>{video.channelName}</span>
              {video.isVerified && <CheckCircle2 size={14} />}
            </div>
            {video.description && (
              <p className="yt-search-card-desc">{video.description}</p>
            )}
          </div>
          {menuNode}
        </div>
      </article>
    );
  }

  // Default Home 16:9 Grid Card
  return (
    <article className="yt-card" onClick={() => onPlay(video)}>
      {thumbNode}
      <div className="yt-card-body">
        <div
          className="yt-card-avatar"
          onClick={handleChannelClick}
          title={video.channelName}
        >
          {video.channelAvatar ? (
            <img
              src={video.channelAvatar}
              alt={video.channelName}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            initials(video.channelName)
          )}
        </div>
        <div className="yt-card-meta">
          <h3 className="yt-card-title" title={video.title}>
            {video.title}
          </h3>
          <div className="yt-card-channel" onClick={handleChannelClick}>
            <span>{video.channelName}</span>
            {video.isVerified && <CheckCircle2 size={14} />}
          </div>
          {statsLine && <div className="yt-card-stats">{statsLine}</div>}
        </div>
        {menuNode}
      </div>
    </article>
  );
}

export function VideoGridSkeleton({ count = 12 }) {
  return (
    <div className="yt-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="yt-card" style={{ cursor: 'default' }}>
          <div className="yt-skeleton" style={{ aspectRatio: '16 / 9', borderRadius: 12 }} />
          <div style={{ display: 'flex', gap: 12 }}>
            <div className="yt-skeleton" style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="yt-skeleton" style={{ height: 15, width: '92%' }} />
              <div className="yt-skeleton" style={{ height: 14, width: '68%' }} />
              <div className="yt-skeleton" style={{ height: 12, width: '48%' }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
