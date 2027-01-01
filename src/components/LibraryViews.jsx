import React, { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  History,
  ListVideo,
  Plus,
  ThumbsUp,
  Trash2,
  Tv,
  Play,
  ExternalLink,
} from 'lucide-react';
import { VideoCard, VideoGridSkeleton } from './VideoCard.jsx';
import { initials } from '../utils/format.js';

export function LibraryGridView({
  icon: Icon,
  title,
  subtitle,
  videos = [],
  emptyTitle,
  emptyDesc,
  library,
  headerAction,
  onPlayVideo,
  onOpenChannel,
  onToggleWatchLater,
  onOpenSavePlaylist,
  onOpenDownload,
  onShare,
  onRemoveItem,
  removeLabel,
}) {
  return (
    <div className="yt-feed-container">
      <div className="yt-page-header">
        <div>
          <h1 className="yt-page-title">
            <Icon size={28} /> {title}
          </h1>
          {subtitle && (
            <p style={{ fontSize: 13.5, color: 'var(--jx-text-secondary)', marginTop: 4 }}>
              {subtitle}
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {videos.length > 0 && (
            <button
              className="yt-sub-btn"
              style={{ marginLeft: 0 }}
              onClick={() => onPlayVideo(videos[0])}
            >
              <Play size={15} fill="currentColor" /> Play All
            </button>
          )}
          {headerAction}
        </div>
      </div>

      {videos.length === 0 ? (
        <div className="yt-empty-state">
          <Icon size={40} color="var(--jx-accent)" />
          <h3>{emptyTitle}</h3>
          <p>{emptyDesc}</p>
        </div>
      ) : (
        <div className="yt-grid">
          {videos.map((v) => {
            const p = library.progress?.[v.id];
            const pct = p?.duration ? (p.currentTime / p.duration) * 100 : 0;
            return (
              <VideoCard
                key={v.id}
                video={v}
                progressPct={pct}
                isInWatchLater={library.watchLater?.some((w) => w.id === v.id)}
                onPlay={onPlayVideo}
                onOpenChannel={onOpenChannel}
                onToggleWatchLater={onToggleWatchLater}
                onOpenSavePlaylist={onOpenSavePlaylist}
                onDownload={onOpenDownload}
                onShare={onShare}
                onRemove={onRemoveItem}
                removeLabel={removeLabel}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SubscriptionsView({
  library,
  onPlayVideo,
  onOpenChannel,
  onToggleWatchLater,
  onOpenSavePlaylist,
  onOpenDownload,
  onShare,
}) {
  const subs = library.subscriptions || [];
  const [feedVideos, setFeedVideos] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (subs.length === 0) {
      setFeedVideos([]);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all(
      subs.slice(0, 6).map((ch) =>
        fetch(`/api/channel/${encodeURIComponent(ch.id)}?tab=videos`)
          .then((r) => r.json())
          .then((j) => (j?.videos || []).slice(0, 4))
          .catch(() => [])
      )
    ).then((arrays) => {
      if (!active) return;
      const merged = arrays.flat();
      const seen = new Set();
      const deduped = merged.filter((v) => {
        if (seen.has(v.id)) return false;
        seen.add(v.id);
        return true;
      });
      setFeedVideos(deduped);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [subs.length]);

  return (
    <div className="yt-feed-container">
      <div className="yt-page-header">
        <h1 className="yt-page-title">
          <Tv size={28} /> Subscriptions
        </h1>
      </div>

      {subs.length === 0 ? (
        <div className="yt-empty-state">
          <Tv size={42} color="var(--jx-accent)" />
          <h3>No subscriptions yet</h3>
          <p>Subscribe to your favorite creators to build your ad-free long-form feed.</p>
        </div>
      ) : (
        <>
          <div className="yt-sub-strip">
            {subs.map((ch) => (
              <button
                key={ch.id}
                className="yt-sub-pill-card"
                onClick={() => onOpenChannel(ch.id, ch)}
              >
                {ch.avatar ? (
                  <img src={ch.avatar} alt={ch.name} />
                ) : (
                  <div
                    className="yt-card-avatar"
                    style={{
                      width: 58,
                      height: 58,
                      border: '2px solid var(--jx-accent)',
                    }}
                  >
                    {initials(ch.name)}
                  </div>
                )}
                <span>{ch.name}</span>
              </button>
            ))}
          </div>

          {loading ? (
            <VideoGridSkeleton count={8} />
          ) : (
            <div className="yt-grid">
              {feedVideos.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  isInWatchLater={library.watchLater?.some((w) => w.id === v.id)}
                  onPlay={onPlayVideo}
                  onOpenChannel={onOpenChannel}
                  onToggleWatchLater={onToggleWatchLater}
                  onOpenSavePlaylist={onOpenSavePlaylist}
                  onDownload={onOpenDownload}
                  onShare={onShare}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function PlaylistsView({
  library,
  onCreatePlaylist,
  onDeletePlaylist,
  onPlayVideo,
  onOpenChannel,
  onToggleWatchLater,
  onOpenSavePlaylist,
  onOpenDownload,
  onShare,
  onRemoveFromPlaylist,
}) {
  const playlists = library.playlists || [];
  const [selectedId, setSelectedId] = useState(playlists[0]?.id || null);
  const [newName, setNewName] = useState('');

  const selected = playlists.find((p) => p.id === selectedId) || playlists[0] || null;

  return (
    <div className="yt-feed-container">
      <div className="yt-page-header">
        <h1 className="yt-page-title">
          <ListVideo size={28} /> Playlists
        </h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onCreatePlaylist(newName.trim());
            setNewName('');
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input
            type="text"
            className="yt-input-field"
            style={{ width: 220 }}
            placeholder="New playlist name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="yt-sub-btn" style={{ marginLeft: 0 }}>
            <Plus size={16} /> Create
          </button>
        </form>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 24 }}>
        {playlists.map((pl) => (
          <button
            key={pl.id}
            className={`yt-chip ${selected?.id === pl.id ? 'active' : ''}`}
            style={{ height: 38, padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 8 }}
            onClick={() => setSelectedId(pl.id)}
          >
            <span>{pl.name}</span>
            <span style={{ opacity: 0.72, fontSize: 12 }}>({pl.videos?.length || 0})</span>
          </button>
        ))}
      </div>

      {selected ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>{selected.name}</h2>
              <div style={{ fontSize: 13, color: 'var(--jx-text-secondary)' }}>
                {selected.videos?.length || 0} saved videos
              </div>
            </div>
            {playlists.length > 1 && (
              <button
                className="yt-pill-btn"
                style={{ color: 'var(--jx-danger)' }}
                onClick={() => onDeletePlaylist(selected.id)}
              >
                <Trash2 size={15} /> Delete Playlist
              </button>
            )}
          </div>
          {!selected.videos?.length ? (
            <div className="yt-empty-state">
              <ListVideo size={40} color="var(--jx-accent)" />
              <h3>Playlist is empty</h3>
              <p>Click "Save" on any video to add it to {selected.name}.</p>
            </div>
          ) : (
            <div className="yt-grid">
              {selected.videos.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  isInWatchLater={library.watchLater?.some((w) => w.id === v.id)}
                  onPlay={onPlayVideo}
                  onOpenChannel={onOpenChannel}
                  onToggleWatchLater={onToggleWatchLater}
                  onOpenSavePlaylist={onOpenSavePlaylist}
                  onDownload={onOpenDownload}
                  onShare={onShare}
                  onRemove={(vid) => onRemoveFromPlaylist(selected.id, vid.id)}
                  removeLabel="Remove from playlist"
                />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

export function DownloadsView({ downloads = [], onPlayVideo, onClearDownloads }) {
  return (
    <div className="yt-feed-container" style={{ maxWidth: 1040, margin: '0 auto' }}>
      <div className="yt-page-header">
        <div>
          <h1 className="yt-page-title">
            <Download size={28} /> Downloads
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--jx-text-secondary)', marginTop: 4 }}>
            Your recent MP4 video and MP3/M4A audio downloads from JX Tube
          </p>
        </div>
        {downloads.length > 0 && (
          <button className="yt-pill-btn" onClick={onClearDownloads}>
            <Trash2 size={15} /> Clear List
          </button>
        )}
      </div>

      {downloads.length === 0 ? (
        <div className="yt-empty-state">
          <Download size={42} color="var(--jx-accent)" />
          <h3>No downloads yet</h3>
          <p>Click the Download button on any video card or Watch page to save MP4 or audio files.</p>
        </div>
      ) : (
        downloads.map((d) => (
          <div key={d.id} className="yt-download-row">
            <img
              src={d.thumbnail}
              alt={d.title}
              style={{ cursor: 'pointer' }}
              onClick={() =>
                onPlayVideo({
                  id: d.videoId,
                  title: d.title,
                  thumbnail: d.thumbnail,
                  channelName: d.channelName,
                })
              }
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>{d.title}</div>
              <div style={{ fontSize: 12.5, color: 'var(--jx-text-secondary)', marginBottom: 6 }}>
                {d.channelName} • {new Date(d.timestamp).toLocaleString()}
              </div>
              <span className={`yt-dl-tag ${d.kind === 'audio' ? 'audio' : ''}`}>
                {d.label}
              </span>
            </div>
            <a
              href={d.url}
              download
              className="yt-pill-btn download"
              title="Download again"
            >
              <ExternalLink size={15} /> Save Again
            </a>
          </div>
        ))
      )}
    </div>
  );
}

export { Clock, History, ThumbsUp };
