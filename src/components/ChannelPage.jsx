import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2 } from 'lucide-react';
import { VideoCard, VideoGridSkeleton } from './VideoCard.jsx';
import { initials } from '../utils/format.js';

export default function ChannelPage({
  channelId,
  initialChannel,
  library,
  onPlayVideo,
  onToggleSubscribe,
  onToggleWatchLater,
  onOpenSavePlaylist,
  onOpenDownload,
  onShare,
}) {
  const [tab, setTab] = useState('videos');
  const [channel, setChannel] = useState(initialChannel || null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/channel/${encodeURIComponent(channelId)}?tab=${tab}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        if (json?.channel) setChannel(json.channel);
        setVideos(Array.isArray(json?.videos) ? json.videos : []);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [channelId, tab]);

  const isSubscribed = library.subscriptions?.some((s) => s.id === channelId);
  const ch = channel || initialChannel || { id: channelId, name: 'Channel' };

  return (
    <div className="yt-feed-container" style={{ maxWidth: 1420, margin: '0 auto' }}>
      {ch.banner ? (
        <img src={ch.banner} alt={ch.name} className="yt-channel-banner" />
      ) : (
        <div className="yt-channel-banner" />
      )}

      <div className="yt-channel-head">
        {ch.avatar ? (
          <img src={ch.avatar} alt={ch.name} className="yt-channel-avatar-lg" />
        ) : (
          <div
            className="yt-channel-avatar-lg"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 36,
              fontWeight: 800,
              color: 'var(--jx-accent)',
            }}
          >
            {initials(ch.name)}
          </div>
        )}

        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 className="yt-channel-name-lg">
            <span>{ch.name}</span>
            {ch.isVerified && <CheckCircle2 size={22} color="var(--jx-accent)" />}
          </h1>
          <div
            style={{
              fontSize: 14,
              color: 'var(--jx-text-secondary)',
              marginTop: 6,
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            {ch.handle && <span>{ch.handle}</span>}
            {ch.subscribers && <span>• {ch.subscribers}</span>}
            {ch.videosCount && <span>• {ch.videosCount}</span>}
          </div>
          {ch.description && (
            <p
              style={{
                fontSize: 13.5,
                color: 'var(--jx-text-secondary)',
                marginTop: 8,
                maxWidth: 680,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {ch.description}
            </p>
          )}
          <div style={{ marginTop: 14 }}>
            <button
              className={`yt-sub-btn ${isSubscribed ? 'subscribed' : ''}`}
              style={{ marginLeft: 0 }}
              onClick={() =>
                onToggleSubscribe({
                  id: channelId,
                  name: ch.name,
                  avatar: ch.avatar,
                  subscribers: ch.subscribers,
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
        </div>
      </div>

      {/* Zero Shorts Tab — Only Videos, Popular, About */}
      <div className="yt-channel-tabs">
        {[
          { id: 'videos', label: 'Videos' },
          { id: 'popular', label: 'Popular' },
          { id: 'about', label: 'About' },
        ].map((t) => (
          <button
            key={t.id}
            className={`yt-channel-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'about' ? (
        <div
          style={{
            background: '#181818',
            border: '1px solid var(--jx-border)',
            borderRadius: 16,
            padding: 24,
            maxWidth: 820,
            lineHeight: 1.6,
            whiteSpace: 'pre-wrap',
            fontSize: 14.5,
            color: '#e2e2e2',
          }}
        >
          {ch.description || 'No channel description provided.'}
        </div>
      ) : loading ? (
        <VideoGridSkeleton count={8} />
      ) : videos.length === 0 ? (
        <div className="yt-empty-state">
          <h3>No long-form videos found</h3>
          <p>Shorts are automatically hidden in JX Tube.</p>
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
                onToggleWatchLater={onToggleWatchLater}
                onOpenSavePlaylist={onOpenSavePlaylist}
                onDownload={onOpenDownload}
                onShare={onShare}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
