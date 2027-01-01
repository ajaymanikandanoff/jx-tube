import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Maximize2,
  ShieldCheck,
  SlidersHorizontal,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import Header from './components/Header.jsx';
import Sidebar from './components/Sidebar.jsx';
import { VideoCard, VideoGridSkeleton } from './components/VideoCard.jsx';
import WatchPage from './components/WatchPage.jsx';
import VideoPlayer from './components/VideoPlayer.jsx';
import ChannelPage from './components/ChannelPage.jsx';
import {
  DownloadsView,
  LibraryGridView,
  PlaylistsView,
  SubscriptionsView,
} from './components/LibraryViews.jsx';
import {
  DownloadModal,
  SavePlaylistModal,
  SettingsModal,
} from './components/Modals.jsx';
import { ACCENT_PRESETS, CATEGORIES } from './utils/format.js';
import {
  fetchServerLibrary,
  loadLocalLibrary,
  syncLibraryToServer,
} from './utils/storage.js';

const SEARCH_FILTERS = [
  { id: 'all', label: 'All (Long-form)' },
  { id: 'long', label: 'Over 20 min' },
  { id: 'medium', label: '4–20 min' },
  { id: 'recent', label: 'This week' },
  { id: 'popular', label: 'Most viewed' },
  { id: 'hd', label: 'HD' },
  { id: '4k', label: '4K' },
];

export default function App() {
  const [library, setLibrary] = useState(() => loadLocalLibrary());
  const [serverHealth, setServerHealth] = useState({ ok: false, ffmpegAvailable: false });

  // Navigation state
  const [view, setView] = useState('home'); // home | search | watch | channel | subscriptions | history | watch-later | liked | playlists | downloads
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);

  // Feed state
  const [activeCategory, setActiveCategory] = useState('All');
  const [homeVideos, setHomeVideos] = useState([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState('');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState('all');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Active persistent video & channel
  const [activeVideo, setActiveVideo] = useState(null);
  const [activeVideoMeta, setActiveVideoMeta] = useState(null); // { playback, downloads, related }
  const [isPlayingNow, setIsPlayingNow] = useState(false);
  const [seekSignal, setSeekSignal] = useState(null);
  const [playerRect, setPlayerRect] = useState(null);
  const [activeChannel, setActiveChannel] = useState(null);

  // Modals & toast
  const [downloadModal, setDownloadModal] = useState(null);
  const [playlistModalVideo, setPlaylistModalVideo] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const chipsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const playerSlotRef = useRef(null);

  // Keep browser tab title updated while playing in background tabs
  useEffect(() => {
    if (activeVideo?.title) {
      document.title = `${isPlayingNow ? '▶ ' : ''}${activeVideo.title} — JX Tube`;
    } else {
      document.title = 'JX Tube — Ad-Free Video Streaming';
    }
  }, [activeVideo?.title, isPlayingNow]);

  // Measure the Watch page anchor slot so the persistent player docks seamlessly without unmounting
  useEffect(() => {
    if (view !== 'watch' || !activeVideo) return;
    const measure = () => {
      const el = playerSlotRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPlayerRect({
        top: r.top + window.scrollY,
        left: r.left + window.scrollX,
        width: r.width,
        height: r.height,
      });
    };
    measure();
    const t1 = setTimeout(measure, 60);
    const t2 = setTimeout(measure, 240);
    const ro = new ResizeObserver(measure);
    if (playerSlotRef.current) ro.observe(playerSlotRef.current);
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [view, activeVideo?.id, theaterMode, sidebarExpanded]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Apply chosen neon green accent CSS variables
  useEffect(() => {
    const hex = library.settings?.accentColor || '#CCFF00';
    const preset = ACCENT_PRESETS.find((p) => p.hex === hex) || ACCENT_PRESETS[0];
    document.documentElement.style.setProperty('--jx-accent', preset.hex);
    document.documentElement.style.setProperty('--jx-accent-hover', preset.hover);
  }, [library.settings?.accentColor]);

  // Hydrate library from Express backend & check ffmpeg
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((h) => setServerHealth(h))
      .catch(() => {});

    fetchServerLibrary().then((srv) => {
      if (srv) setLibrary(srv);
    });
  }, []);

  // Helper to update & sync library
  const updateLibrary = useCallback((updater) => {
    setLibrary((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      syncLibraryToServer(next);
      return next;
    });
  }, []);

  // Load Home Feed whenever category or minDuration changes
  const minDuration = library.settings?.minDurationSec ?? 66;
  const loadHome = useCallback(
    async (category) => {
      setHomeLoading(true);
      setHomeError('');
      try {
        const res = await fetch(
          `/api/home?category=${encodeURIComponent(category)}&minDuration=${minDuration}`
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to load videos');
        setHomeVideos(Array.isArray(json.videos) ? json.videos : []);
      } catch (err) {
        setHomeError(err.message);
        setHomeVideos([]);
      } finally {
        setHomeLoading(false);
      }
    },
    [minDuration]
  );

  useEffect(() => {
    if (view === 'home') {
      loadHome(activeCategory);
    }
  }, [activeCategory, minDuration]);

  // Search fetcher
  const runSearch = useCallback(
    async (query, filter = 'all') => {
      const q = String(query || '').trim();
      if (!q) return;
      setSearchQuery(q);
      setSearchFilter(filter);
      setView('search');
      setSearchLoading(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(filter)}&minDuration=${minDuration}`
        );
        const json = await res.json();
        setSearchResults(Array.isArray(json.videos) ? json.videos : []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    },
    [minDuration]
  );

  // Navigation helpers (persistent player automatically docks into mini mode when leaving Watch!)
  const navigateTo = useCallback((nextView) => {
    setView(nextView);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectCategory = useCallback((cat) => {
    setActiveCategory(cat);
    setView('home');
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handlePlayVideo = useCallback(
    (video) => {
      if (!video?.id) return;
      if (activeVideo?.id !== video.id) {
        setActiveVideoMeta(null);
      }
      setActiveVideo(video);
      setView('watch');
      setDrawerOpen(false);

      // Add to history & increment blocked-ads counter
      updateLibrary((prev) => {
        const filtered = (prev.history || []).filter((v) => v.id !== video.id);
        return {
          ...prev,
          history: [video, ...filtered].slice(0, 100),
          settings: {
            ...prev.settings,
            adsBlockedCount: (prev.settings?.adsBlockedCount || 0) + 2,
          },
        };
      });
    },
    [updateLibrary, activeVideo?.id]
  );

  const handleOpenChannel = useCallback((channelId, initialChannel) => {
    if (!channelId) return;
    setActiveChannel({ id: channelId, initial: initialChannel });
    setView('channel');
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Library actions
  const handleToggleLike = useCallback(
    (video) => {
      updateLibrary((prev) => {
        const exists = (prev.liked || []).some((v) => v.id === video.id);
        const liked = exists
          ? prev.liked.filter((v) => v.id !== video.id)
          : [video, ...(prev.liked || [])];
        const disliked = (prev.disliked || []).filter((v) => v.id !== video.id);
        showToast(exists ? 'Removed from Liked Videos' : 'Added to Liked Videos');
        return { ...prev, liked, disliked };
      });
    },
    [updateLibrary, showToast]
  );

  const handleToggleDislike = useCallback(
    (video) => {
      updateLibrary((prev) => {
        const exists = (prev.disliked || []).some((v) => v.id === video.id);
        const disliked = exists
          ? prev.disliked.filter((v) => v.id !== video.id)
          : [video, ...(prev.disliked || [])];
        const liked = (prev.liked || []).filter((v) => v.id !== video.id);
        return { ...prev, liked, disliked };
      });
    },
    [updateLibrary]
  );

  const handleToggleWatchLater = useCallback(
    (video) => {
      updateLibrary((prev) => {
        const exists = (prev.watchLater || []).some((v) => v.id === video.id);
        const watchLater = exists
          ? prev.watchLater.filter((v) => v.id !== video.id)
          : [video, ...(prev.watchLater || [])];
        showToast(exists ? 'Removed from Watch Later' : 'Saved to Watch Later');
        return { ...prev, watchLater };
      });
    },
    [updateLibrary, showToast]
  );

  const handleToggleSubscribe = useCallback(
    (channel) => {
      updateLibrary((prev) => {
        const exists = (prev.subscriptions || []).some((c) => c.id === channel.id);
        const subscriptions = exists
          ? prev.subscriptions.filter((c) => c.id !== channel.id)
          : [channel, ...(prev.subscriptions || [])];
        showToast(exists ? `Unsubscribed from ${channel.name}` : `Subscribed to ${channel.name}`);
        return { ...prev, subscriptions };
      });
    },
    [updateLibrary, showToast]
  );

  const handleToggleInPlaylist = useCallback(
    (playlistId, video) => {
      updateLibrary((prev) => {
        const playlists = (prev.playlists || []).map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = (pl.videos || []).some((v) => v.id === video.id);
          showToast(exists ? `Removed from ${pl.name}` : `Saved to ${pl.name}`);
          return {
            ...pl,
            videos: exists
              ? pl.videos.filter((v) => v.id !== video.id)
              : [video, ...(pl.videos || [])],
          };
        });
        return { ...prev, playlists };
      });
    },
    [updateLibrary, showToast]
  );

  const handleCreatePlaylist = useCallback(
    (name, initialVideo = null) => {
      updateLibrary((prev) => {
        const newPl = {
          id: `pl-${Date.now()}`,
          name,
          description: '',
          videos: initialVideo ? [initialVideo] : [],
          createdAt: Date.now(),
        };
        showToast(`Created playlist "${name}"`);
        return { ...prev, playlists: [...(prev.playlists || []), newPl] };
      });
    },
    [updateLibrary, showToast]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId) => {
      updateLibrary((prev) => ({
        ...prev,
        playlists: (prev.playlists || []).filter((p) => p.id !== playlistId),
      }));
      showToast('Playlist deleted');
    },
    [updateLibrary, showToast]
  );

  const handleSaveProgress = useCallback(
    (videoId, currentTime, duration) => {
      if (!videoId || !duration) return;
      updateLibrary((prev) => ({
        ...prev,
        progress: {
          ...(prev.progress || {}),
          [videoId]: { currentTime, duration, updatedAt: Date.now() },
        },
      }));
    },
    [updateLibrary]
  );

  const handleRecordDownload = useCallback(
    (entry) => {
      updateLibrary((prev) => ({
        ...prev,
        downloads: [entry, ...(prev.downloads || [])].slice(0, 50),
      }));
      showToast(`Download started: ${entry.label}`);
    },
    [updateLibrary, showToast]
  );

  const handleShare = useCallback(
    async (video) => {
      const url = `https://www.youtube.com/watch?v=${video.id}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Video link copied to clipboard');
      } catch {
        showToast(url);
      }
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(
    (patch) => {
      updateLibrary((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [updateLibrary]
  );

  const isDrawerMode = view === 'watch';
  const mainClass = isDrawerMode
    ? 'yt-main watch-full'
    : `yt-main ${sidebarExpanded ? '' : 'mini'}`;

  return (
    <div className="yt-app">
      <Header
        searchQuery={searchQuery}
        onSearchSubmit={(q) => runSearch(q, 'all')}
        onToggleSidebar={() => {
          if (isDrawerMode) setDrawerOpen((o) => !o);
          else setSidebarExpanded((e) => !e);
        }}
        onGoHome={() => handleSelectCategory('All')}
        onOpenDownloads={() => navigateTo('downloads')}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenHistory={() => navigateTo('history')}
        downloadsCount={library.downloads?.length || 0}
        adsBlocked={library.settings?.adsBlockedCount || 0}
      />

      <div className="yt-layout">
        <Sidebar
          activeView={view}
          activeCategory={activeCategory}
          expanded={sidebarExpanded}
          drawerMode={isDrawerMode}
          drawerOpen={drawerOpen}
          subscriptions={library.subscriptions || []}
          onCloseDrawer={() => setDrawerOpen(false)}
          onNavigate={navigateTo}
          onSelectCategory={handleSelectCategory}
          onOpenChannel={handleOpenChannel}
        />

        <main className={mainClass}>
          {/* HOME FEED */}
          {view === 'home' && (
            <>
              <div className="yt-chips-wrap">
                <button
                  className="yt-chip-arrow"
                  aria-label="Scroll categories left"
                  onClick={() => chipsRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                >
                  <ChevronLeft size={18} />
                </button>
                <div className="yt-chips-scroll" ref={chipsRef}>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      className={`yt-chip ${activeCategory === cat ? 'active' : ''}`}
                      onClick={() => setActiveCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <button
                  className="yt-chip-arrow"
                  aria-label="Scroll categories right"
                  onClick={() => chipsRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div className="yt-feed-container">
                {homeLoading ? (
                  <VideoGridSkeleton count={12} />
                ) : homeError ? (
                  <div className="yt-empty-state">
                    <ShieldCheck size={40} color="var(--jx-accent)" />
                    <h3>Unable to load live feed</h3>
                    <p>{homeError}</p>
                    <button
                      className="yt-sub-btn"
                      style={{ marginLeft: 0, marginTop: 16 }}
                      onClick={() => loadHome(activeCategory)}
                    >
                      Retry Feed
                    </button>
                  </div>
                ) : homeVideos.length === 0 ? (
                  <div className="yt-empty-state">
                    <h3>No long-form videos found for {activeCategory}</h3>
                    <p>Try another category or lower the duration filter in Settings.</p>
                  </div>
                ) : (
                  <div className="yt-grid">
                    {homeVideos.map((v) => {
                      const p = library.progress?.[v.id];
                      const pct = p?.duration ? (p.currentTime / p.duration) * 100 : 0;
                      return (
                        <VideoCard
                          key={v.id}
                          video={v}
                          progressPct={pct}
                          isInWatchLater={library.watchLater?.some((w) => w.id === v.id)}
                          onPlay={handlePlayVideo}
                          onOpenChannel={handleOpenChannel}
                          onToggleWatchLater={handleToggleWatchLater}
                          onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
                          onDownload={(vid) => setDownloadModal({ video: vid })}
                          onShare={handleShare}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* SEARCH RESULTS */}
          {view === 'search' && (
            <div className="yt-search-page">
              <div className="yt-search-filters">
                <SlidersHorizontal size={16} color="var(--jx-accent)" style={{ flexShrink: 0 }} />
                {SEARCH_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    className={`yt-chip ${searchFilter === f.id ? 'active' : ''}`}
                    onClick={() => runSearch(searchQuery, f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {searchLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 16 }}>
                      <div className="yt-skeleton" style={{ aspectRatio: '16/9', borderRadius: 12 }} />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div className="yt-skeleton" style={{ height: 20, width: '75%' }} />
                        <div className="yt-skeleton" style={{ height: 14, width: '35%' }} />
                        <div className="yt-skeleton" style={{ height: 14, width: '85%' }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="yt-empty-state">
                  <h3>No long-form results for "{searchQuery}"</h3>
                  <p>Shorts are filtered out automatically. Try a broader search query.</p>
                </div>
              ) : (
                searchResults.map((v) => {
                  const p = library.progress?.[v.id];
                  const pct = p?.duration ? (p.currentTime / p.duration) * 100 : 0;
                  return (
                    <VideoCard
                      key={v.id}
                      video={v}
                      variant="search"
                      progressPct={pct}
                      isInWatchLater={library.watchLater?.some((w) => w.id === v.id)}
                      onPlay={handlePlayVideo}
                      onOpenChannel={handleOpenChannel}
                      onToggleWatchLater={handleToggleWatchLater}
                      onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
                      onDownload={(vid) => setDownloadModal({ video: vid })}
                      onShare={handleShare}
                    />
                  );
                })
              )}
            </div>
          )}

          {/* WATCH PAGE */}
          {view === 'watch' && activeVideo && (
            <WatchPage
              videoId={activeVideo.id}
              initialVideo={activeVideo}
              library={library}
              theaterMode={theaterMode}
              playerSlotRef={playerSlotRef}
              onToggleAutoplay={() =>
                handleUpdateSettings({ autoplay: library.settings?.autoplay === false })
              }
              onPlayVideo={handlePlayVideo}
              onOpenChannel={handleOpenChannel}
              onToggleLike={handleToggleLike}
              onToggleDislike={handleToggleDislike}
              onToggleSubscribe={handleToggleSubscribe}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid, dl) => setDownloadModal({ video: vid, downloads: dl })}
              onShare={handleShare}
              onSeekTo={(seconds) => setSeekSignal({ seconds, id: Date.now() })}
              onVideoLoaded={(fullVid, fullJson) => {
                setActiveVideo(fullVid);
                setActiveVideoMeta(fullJson);
              }}
            />
          )}

          {/* CHANNEL PAGE */}
          {view === 'channel' && activeChannel && (
            <ChannelPage
              channelId={activeChannel.id}
              initialChannel={activeChannel.initial}
              library={library}
              onPlayVideo={handlePlayVideo}
              onToggleSubscribe={handleToggleSubscribe}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid) => setDownloadModal({ video: vid })}
              onShare={handleShare}
            />
          )}

          {/* SUBSCRIPTIONS */}
          {view === 'subscriptions' && (
            <SubscriptionsView
              library={library}
              onPlayVideo={handlePlayVideo}
              onOpenChannel={handleOpenChannel}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid) => setDownloadModal({ video: vid })}
              onShare={handleShare}
            />
          )}

          {/* HISTORY */}
          {view === 'history' && (
            <LibraryGridView
              icon={History}
              title="Watch History"
              subtitle="Resume where you left off — stored locally"
              videos={library.history || []}
              emptyTitle="No watch history yet"
              emptyDesc="Videos you watch in JX Tube will appear here."
              library={library}
              headerAction={
                (library.history?.length || 0) > 0 && (
                  <button
                    className="yt-pill-btn"
                    onClick={() => {
                      updateLibrary((prev) => ({ ...prev, history: [] }));
                      showToast('Watch history cleared');
                    }}
                  >
                    <Trash2 size={15} /> Clear History
                  </button>
                )
              }
              onPlayVideo={handlePlayVideo}
              onOpenChannel={handleOpenChannel}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid) => setDownloadModal({ video: vid })}
              onShare={handleShare}
              onRemoveItem={(vid) =>
                updateLibrary((prev) => ({
                  ...prev,
                  history: prev.history.filter((h) => h.id !== vid.id),
                }))
              }
              removeLabel="Remove from history"
            />
          )}

          {/* WATCH LATER */}
          {view === 'watch-later' && (
            <LibraryGridView
              icon={Clock}
              title="Watch Later"
              subtitle={`${library.watchLater?.length || 0} saved long-form videos`}
              videos={library.watchLater || []}
              emptyTitle="Watch Later is empty"
              emptyDesc="Hover any thumbnail and click the clock icon to queue videos for later."
              library={library}
              onPlayVideo={handlePlayVideo}
              onOpenChannel={handleOpenChannel}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid) => setDownloadModal({ video: vid })}
              onShare={handleShare}
              onRemoveItem={handleToggleWatchLater}
              removeLabel="Remove from Watch Later"
            />
          )}

          {/* LIKED VIDEOS */}
          {view === 'liked' && (
            <LibraryGridView
              icon={ThumbsUp}
              title="Liked Videos"
              subtitle={`${library.liked?.length || 0} videos you liked`}
              videos={library.liked || []}
              emptyTitle="No liked videos yet"
              emptyDesc="Videos you like while watching appear here."
              library={library}
              onPlayVideo={handlePlayVideo}
              onOpenChannel={handleOpenChannel}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid) => setDownloadModal({ video: vid })}
              onShare={handleShare}
              onRemoveItem={handleToggleLike}
              removeLabel="Unlike video"
            />
          )}

          {/* PLAYLISTS */}
          {view === 'playlists' && (
            <PlaylistsView
              library={library}
              onCreatePlaylist={handleCreatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onPlayVideo={handlePlayVideo}
              onOpenChannel={handleOpenChannel}
              onToggleWatchLater={handleToggleWatchLater}
              onOpenSavePlaylist={(vid) => setPlaylistModalVideo(vid)}
              onOpenDownload={(vid) => setDownloadModal({ video: vid })}
              onShare={handleShare}
              onRemoveFromPlaylist={(plId, vidId) =>
                updateLibrary((prev) => ({
                  ...prev,
                  playlists: prev.playlists.map((p) =>
                    p.id === plId ? { ...p, videos: p.videos.filter((v) => v.id !== vidId) } : p
                  ),
                }))
              }
            />
          )}

          {/* DOWNLOADS */}
          {view === 'downloads' && (
            <DownloadsView
              downloads={library.downloads || []}
              onPlayVideo={handlePlayVideo}
              onClearDownloads={() => {
                updateLibrary((prev) => ({ ...prev, downloads: [] }));
                showToast('Download list cleared');
              }}
            />
          )}
        </main>
      </div>

      {/* Single Persistent Live VideoPlayer — docks over Watch slot OR bottom-right Mini-Player without ever unmounting! */}
      {activeVideo && (
        <div
          className={`yt-persistent-player ${view === 'watch' ? 'docked' : 'mini'}`}
          style={
            view === 'watch' && playerRect
              ? {
                  position: 'absolute',
                  top: `${playerRect.top}px`,
                  left: `${playerRect.left}px`,
                  width: `${playerRect.width}px`,
                  height: `${playerRect.height}px`,
                  zIndex: 25,
                }
              : view === 'watch'
                ? { visibility: 'hidden', position: 'fixed', width: 0, height: 0 }
                : undefined
          }
        >
          <div className="yt-persistent-media">
            <VideoPlayer
              video={activeVideo}
              playback={activeVideoMeta?.playback}
              initialTime={library.progress?.[activeVideo.id]?.currentTime || 0}
              isMini={view !== 'watch'}
              theaterMode={theaterMode}
              ambientMode={library.settings?.ambientMode !== false}
              autoplay={library.settings?.autoplay !== false}
              onToggleTheater={() => setTheaterMode((t) => !t)}
              onToggleAmbient={() =>
                handleUpdateSettings({ ambientMode: library.settings?.ambientMode === false })
              }
              onNext={() => {
                const nextVid = activeVideoMeta?.related?.[0];
                if (nextVid) handlePlayVideo(nextVid);
              }}
              onExpandMini={() => setView('watch')}
              onCloseMini={() => {
                setActiveVideo(null);
                setActiveVideoMeta(null);
                setIsPlayingNow(false);
              }}
              onProgress={(cur, dur) => handleSaveProgress(activeVideo.id, cur, dur)}
              onPlayingChange={(p) => setIsPlayingNow(p)}
              seekSignal={seekSignal}
            />
          </div>

          {view !== 'watch' && (
            <div className="yt-mini-info">
              <div className="yt-mini-title" onClick={() => setView('watch')}>
                <strong>{activeVideo.title}</strong>
                <span>{activeVideo.channelName || 'JX Tube'}</span>
              </div>
              <button
                className="yt-icon-btn"
                style={{ width: 30, height: 30 }}
                onClick={() => setView('watch')}
                title="Expand to Watch page"
                aria-label="Expand mini player"
              >
                <Maximize2 size={15} />
              </button>
              <button
                className="yt-icon-btn"
                style={{ width: 30, height: 30 }}
                onClick={() => {
                  setActiveVideo(null);
                  setActiveVideoMeta(null);
                  setIsPlayingNow(false);
                }}
                title="Close player"
                aria-label="Close mini player"
              >
                <X size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {downloadModal && (
        <DownloadModal
          video={downloadModal.video}
          initialDownloads={downloadModal.downloads}
          onClose={() => setDownloadModal(null)}
          onRecordDownload={handleRecordDownload}
        />
      )}

      {playlistModalVideo && (
        <SavePlaylistModal
          video={playlistModalVideo}
          playlists={library.playlists || []}
          onToggleInPlaylist={handleToggleInPlaylist}
          onCreatePlaylist={handleCreatePlaylist}
          onClose={() => setPlaylistModalVideo(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={library.settings || {}}
          serverHealth={serverHealth}
          onUpdateSettings={handleUpdateSettings}
          onClearHistory={() => {
            updateLibrary((prev) => ({ ...prev, history: [] }));
            showToast('Watch history cleared');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="yt-toast" role="status">
          <ShieldCheck size={16} color="var(--jx-accent)" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
