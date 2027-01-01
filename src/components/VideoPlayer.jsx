import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Volume1,
  Maximize,
  Minimize,
  RectangleHorizontal,
  PictureInPicture2,
  Settings,
  SkipForward,
  ShieldCheck,
  Sparkles,
  Check,
  Maximize2,
  X,
} from 'lucide-react';
import { formatTime } from '../utils/format.js';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const AUTO_HIDE_MS = 2000; // Hide controls strictly after 2 seconds of no mouse movement

// Load YouTube IFrame API once globally so custom neon-green controls work even on embed fallback
let ytApiPromise = null;
function loadYouTubeIframeAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(window.YT);
    };
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  });
  return ytApiPromise;
}

export default function VideoPlayer({
  video,
  playback,
  initialTime = 0,
  isMini = false,
  theaterMode = false,
  ambientMode = true,
  autoplay = true,
  onToggleTheater,
  onToggleAmbient,
  onNext,
  onExpandMini,
  onCloseMini,
  onProgress,
  onPlayingChange,
  seekSignal,
}) {
  const videoId = video?.id || '';
  const thumbnail = video?.thumbnail || '';

  const frameRef = useRef(null);
  const videoRef = useRef(null);
  const ytContainerRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const scrubRef = useRef(null);
  const hideTimerRef = useRef(null);
  const savedOnceRef = useRef(false);
  const userPausedRef = useRef(false);
  const ytPollRef = useRef(null);

  const [mode, setMode] = useState(
    playback?.hasDirectStream ? 'direct' : 'embed'
  );
  const [selectedItag, setSelectedItag] = useState(playback?.defaultItag || null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => {
    const saved = Number(localStorage.getItem('jx-tube-vol'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.85;
  });
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [flashIcon, setFlashIcon] = useState(null);

  // Refs for latest callback values inside timers / listeners
  const playingRef = useRef(playing);
  const settingsOpenRef = useRef(settingsOpen);
  const autoplayRef = useRef(autoplay);
  const onNextRef = useRef(onNext);
  const onProgressRef = useRef(onProgress);

  useEffect(() => {
    playingRef.current = playing;
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  useEffect(() => {
    settingsOpenRef.current = settingsOpen;
  }, [settingsOpen]);

  useEffect(() => {
    autoplayRef.current = autoplay;
  }, [autoplay]);

  useEffect(() => {
    onNextRef.current = onNext;
  }, [onNext]);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  // Reset only when videoId changes (never on Watch <-> Home switch!)
  useEffect(() => {
    if (!videoId) return;
    setMode(playback?.hasDirectStream ? 'direct' : 'embed');
    setSelectedItag(playback?.defaultItag || null);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    setBuffering(true);
    setSettingsOpen(false);
    setControlsVisible(true);
    savedOnceRef.current = false;
    userPausedRef.current = false;
  }, [videoId]);

  // If playback metadata arrives slightly after mount with direct streams available
  useEffect(() => {
    if (playback?.hasDirectStream && !selectedItag) {
      setSelectedItag(playback.defaultItag || null);
      setMode('direct');
    }
  }, [playback?.hasDirectStream, playback?.defaultItag, selectedItag]);

  const showFlash = useCallback((kind) => {
    setFlashIcon({ kind, id: Date.now() });
  }, []);

  // Strictly hide controls (and cursor) after 2 seconds of no mouse movement
  const scheduleHide = useCallback((delay = AUTO_HIDE_MS) => {
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (playingRef.current && !settingsOpenRef.current) {
        setControlsVisible(false);
      }
    }, delay);
  }, []);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide(AUTO_HIDE_MS);
  }, [scheduleHide]);

  // Immediately schedule 2s hide when playback begins
  useEffect(() => {
    if (playing && !settingsOpen) {
      scheduleHide(AUTO_HIDE_MS);
    } else {
      clearTimeout(hideTimerRef.current);
      setControlsVisible(true);
    }
  }, [playing, settingsOpen, scheduleHide]);

  useEffect(() => {
    return () => {
      clearTimeout(hideTimerRef.current);
      clearInterval(ytPollRef.current);
    };
  }, []);

  // Unified player controls (work identically for direct HTML5 <video> and YouTube IFrame API)
  const unifiedPlay = useCallback(() => {
    userPausedRef.current = false;
    if (mode === 'direct' && videoRef.current) {
      videoRef.current.play().catch(() => {});
    } else if (ytPlayerRef.current?.playVideo) {
      ytPlayerRef.current.playVideo();
    }
  }, [mode]);

  const unifiedPause = useCallback(() => {
    userPausedRef.current = true;
    if (mode === 'direct' && videoRef.current) {
      videoRef.current.pause();
    } else if (ytPlayerRef.current?.pauseVideo) {
      ytPlayerRef.current.pauseVideo();
    }
  }, [mode]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      unifiedPause();
      showFlash('pause');
      setControlsVisible(true);
      clearTimeout(hideTimerRef.current);
    } else {
      unifiedPlay();
      showFlash('play');
      bumpControls();
    }
  }, [unifiedPlay, unifiedPause, showFlash, bumpControls]);

  const seekToTime = useCallback(
    (secs) => {
      const target = Math.max(0, Math.min(duration || secs || 0, secs));
      if (mode === 'direct' && videoRef.current) {
        videoRef.current.currentTime = target;
      } else if (ytPlayerRef.current?.seekTo) {
        ytPlayerRef.current.seekTo(target, true);
      }
      setCurrentTime(target);
      bumpControls();
    },
    [mode, duration, bumpControls]
  );

  const seekBy = useCallback(
    (delta) => {
      let cur = currentTime;
      if (mode === 'direct' && videoRef.current) cur = videoRef.current.currentTime;
      else if (ytPlayerRef.current?.getCurrentTime) cur = ytPlayerRef.current.getCurrentTime();
      seekToTime(cur + delta);
    },
    [mode, currentTime, seekToTime]
  );

  // External seek signal (clickable timestamps in description!)
  useEffect(() => {
    if (seekSignal && typeof seekSignal.seconds === 'number') {
      seekToTime(seekSignal.seconds);
      unifiedPlay();
    }
  }, [seekSignal]);

  const applyVolume = useCallback(
    (nextVol, nextMuted) => {
      const v = Math.max(0, Math.min(1, Number(nextVol)));
      const m = Boolean(nextMuted);
      setVolume(v);
      setMuted(m);
      localStorage.setItem('jx-tube-vol', String(v));
      if (mode === 'direct' && videoRef.current) {
        videoRef.current.volume = v;
        videoRef.current.muted = m;
      } else if (ytPlayerRef.current) {
        ytPlayerRef.current.setVolume?.(Math.round(v * 100));
        if (m) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
      }
    },
    [mode]
  );

  const toggleMute = useCallback(() => {
    applyVolume(volume, !muted);
    bumpControls();
  }, [applyVolume, volume, muted, bumpControls]);

  const toggleFullscreen = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await v.requestPictureInPicture();
      }
    } catch {
      // ignore
    }
  }, []);

  // Initialize YouTube IFrame JS API when in embed mode (controls: 0 so JX Neon Green controls take over!)
  useEffect(() => {
    if (mode !== 'embed' || !videoId) return;
    let cancelled = false;

    const mountPlayer = async () => {
      const YT = await loadYouTubeIframeAPI();
      if (cancelled || !ytContainerRef.current) return;

      // Clean any previous player safely
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      ytContainerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      ytContainerRef.current.appendChild(mountEl);

      ytPlayerRef.current = new YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        videoId,
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          autoplay: 1,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          disablekb: 1,
          fs: 0,
          playsinline: 1,
          origin: window.location.origin,
          start: initialTime > 5 ? Math.floor(initialTime) : 0,
        },
        events: {
          onReady: (evt) => {
            if (cancelled) return;
            const p = evt.target;
            p.setVolume(Math.round(volume * 100));
            if (muted) p.mute();
            else p.unMute();
            p.setPlaybackRate(rate);
            setDuration(p.getDuration() || 0);
            p.playVideo();
            setBuffering(false);
          },
          onStateChange: (evt) => {
            if (cancelled) return;
            const st = evt.data;
            // YT.PlayerState: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
            if (st === 1) {
              setPlaying(true);
              setBuffering(false);
              setDuration(evt.target.getDuration?.() || 0);
            } else if (st === 2) {
              // If user switched tabs and didn't explicitly pause, keep playing in background!
              if (document.hidden && !userPausedRef.current) {
                setTimeout(() => {
                  if (!userPausedRef.current) evt.target.playVideo?.();
                }, 120);
                return;
              }
              setPlaying(false);
            } else if (st === 3) {
              setBuffering(true);
            } else if (st === 0) {
              setPlaying(false);
              if (autoplayRef.current) onNextRef.current?.();
            }
          },
        },
      });

      clearInterval(ytPollRef.current);
      ytPollRef.current = setInterval(() => {
        const p = ytPlayerRef.current;
        if (!p?.getCurrentTime) return;
        const cur = p.getCurrentTime() || 0;
        const dur = p.getDuration?.() || 0;
        const frac = p.getVideoLoadedFraction?.() || 0;
        setCurrentTime(cur);
        if (dur > 0) {
          setDuration(dur);
          setBuffered(frac * dur);
          if (Math.floor(cur) % 4 === 0) {
            onProgressRef.current?.(cur, dur);
          }
        }
      }, 250);
    };

    mountPlayer();

    return () => {
      cancelled = true;
      clearInterval(ytPollRef.current);
      try {
        ytPlayerRef.current?.destroy?.();
        ytPlayerRef.current = null;
      } catch {
        // ignore
      }
    };
  }, [mode, videoId]);

  // Keep playing continuously when user switches browser tabs or minimizes window
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        if (!userPausedRef.current && playingRef.current) {
          // Ensure playback does not get suspended on tab switch
          if (mode === 'direct' && videoRef.current?.paused) {
            videoRef.current.play().catch(() => {});
          } else if (mode === 'embed' && ytPlayerRef.current?.playVideo) {
            setTimeout(() => {
              if (!userPausedRef.current) {
                ytPlayerRef.current?.playVideo?.();
              }
            }, 150);
          }
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [mode]);

  // Media Session API: shows video artwork, title & background play/pause/next in Firefox & OS controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !video?.id) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: video.title || 'JX Tube',
        artist: video.channelName || 'JX Tube',
        album: 'JX Tube — Ad-Free',
        artwork: video.thumbnail
          ? [{ src: video.thumbnail, sizes: '1280x720', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => unifiedPlay());
      navigator.mediaSession.setActionHandler('pause', () => unifiedPause());
      navigator.mediaSession.setActionHandler('nexttrack', () => onNextRef.current?.());
      navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => seekBy(10));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekToTime(details.seekTime);
      });
    } catch {
      // ignore if unsupported
    }
  }, [video?.id, video?.title, video?.channelName, video?.thumbnail, unifiedPlay, unifiedPause, seekBy, seekToTime]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // YouTube-authentic Keyboard Shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();

      if (k === ' ' || k === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (k === 'm') {
        toggleMute();
      } else if (k === 'f' && !isMini) {
        toggleFullscreen();
      } else if (k === 't' && !isMini) {
        onToggleTheater?.();
      } else if (k === 'j') {
        seekBy(-10);
      } else if (k === 'l') {
        seekBy(10);
      } else if (k === 'arrowleft') {
        e.preventDefault();
        seekBy(-5);
      } else if (k === 'arrowright') {
        e.preventDefault();
        seekBy(5);
      } else if (k === 'arrowup' && !isMini) {
        e.preventDefault();
        applyVolume(volume + 0.05, false);
      } else if (k === 'arrowdown' && !isMini) {
        e.preventDefault();
        applyVolume(volume - 0.05, false);
      } else if (/^[0-9]$/.test(k) && duration > 0) {
        seekToTime(duration * (Number(k) / 10));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, toggleMute, toggleFullscreen, onToggleTheater, seekBy, seekToTime, applyVolume, volume, duration, isMini]);

  const handleQualitySwitch = (itag) => {
    const cur = videoRef.current?.currentTime || currentTime || 0;
    const wasPlaying = playingRef.current;
    setSelectedItag(itag);
    setSettingsOpen(false);
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = cur;
        if (wasPlaying) videoRef.current.play().catch(() => {});
      }
    }, 150);
  };

  const handleRateSwitch = (r) => {
    setRate(r);
    if (mode === 'direct' && videoRef.current) videoRef.current.playbackRate = r;
    else if (ytPlayerRef.current?.setPlaybackRate) ytPlayerRef.current.setPlaybackRate(r);
    setSettingsOpen(false);
    bumpControls();
  };

  const handleScrubMove = (e) => {
    if (!scrubRef.current || !duration) return;
    const rect = scrubRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPct(pct * 100);
    setHoverTime(pct * duration);
  };

  const handleScrubClick = (e) => {
    if (!scrubRef.current || !duration) return;
    const rect = scrubRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekToTime(pct * duration);
  };

  const streamUrl =
    mode === 'direct' && videoId
      ? `/api/stream/${encodeURIComponent(videoId)}${selectedItag ? `?itag=${selectedItag}` : ''}`
      : '';

  const playedPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const hideNow = playing && !controlsVisible && !settingsOpen;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {ambientMode && thumbnail && !theaterMode && !isMini && (
        <div
          className="yt-ambient-glow"
          style={{ backgroundImage: `url(${thumbnail})` }}
        />
      )}

      <div
        ref={frameRef}
        className={`yt-player-frame ${isMini ? 'mini-frame' : ''} ${hideNow ? 'controls-hidden' : ''}`}
        onMouseMove={bumpControls}
        onMouseEnter={bumpControls}
        onMouseLeave={() => {
          if (playing && !settingsOpen) {
            clearTimeout(hideTimerRef.current);
            setControlsVisible(false);
          }
        }}
      >
        {/* MEDIA LAYER */}
        {mode === 'direct' && streamUrl ? (
          <video
            ref={videoRef}
            key={`${videoId}-${selectedItag || 'def'}`}
            src={streamUrl}
            poster={thumbnail}
            className="yt-player-video"
            autoPlay
            playsInline
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setDuration(v.duration || 0);
              v.volume = volume;
              v.muted = muted;
              v.playbackRate = rate;
              if (!savedOnceRef.current && initialTime > 5 && initialTime < (v.duration || 0) - 10) {
                v.currentTime = initialTime;
                savedOnceRef.current = true;
              }
            }}
            onPlay={() => {
              setPlaying(true);
              setBuffering(false);
            }}
            onPause={() => {
              if (document.hidden && !userPausedRef.current) {
                videoRef.current?.play().catch(() => {});
                return;
              }
              setPlaying(false);
              setControlsVisible(true);
            }}
            onWaiting={() => setBuffering(true)}
            onCanPlay={() => setBuffering(false)}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              setCurrentTime(v.currentTime || 0);
              if (v.buffered.length > 0) {
                setBuffered(v.buffered.end(v.buffered.length - 1));
              }
              if (Math.floor(v.currentTime) % 4 === 0 && v.duration > 0) {
                onProgressRef.current?.(v.currentTime, v.duration);
              }
            }}
            onEnded={() => {
              setPlaying(false);
              setControlsVisible(true);
              if (autoplayRef.current) onNextRef.current?.();
            }}
            onError={() => {
              setMode('embed');
              setBuffering(true);
            }}
          />
        ) : (
          <div
            ref={ytContainerRef}
            className="yt-iframe-container"
            style={{ width: '100%', height: '100%', background: '#000' }}
          />
        )}

        {/* Transparent overlay catches mousemove & clicks even over YouTube IFrame so 2s auto-hide ALWAYS works in Firefox */}
        <div
          className="yt-player-overlay-click"
          onClick={() => {
            if (isMini) onExpandMini?.();
            else togglePlay();
          }}
          onDoubleClick={() => {
            if (!isMini) toggleFullscreen();
          }}
          onMouseMove={bumpControls}
        />

        {buffering && (
          <div className="yt-player-spinner">
            <div className="yt-spinner-ring" />
          </div>
        )}

        {flashIcon && !isMini && (
          <div key={flashIcon.id} className="yt-player-flash-icon">
            {flashIcon.kind === 'play' ? (
              <Play size={30} fill="currentColor" />
            ) : (
              <Pause size={30} fill="currentColor" />
            )}
          </div>
        )}

        {/* MINI-PLAYER OVERLAY CONTROLS */}
        {isMini ? (
          <>
            <div className={`yt-mini-hover-bar ${controlsVisible || !playing ? '' : 'hidden'}`}>
              <button
                className="yt-ctrl-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                }}
                title={playing ? 'Pause' : 'Play'}
              >
                {playing ? (
                  <Pause size={20} fill="currentColor" />
                ) : (
                  <Play size={20} fill="currentColor" />
                )}
              </button>
              <button
                className="yt-ctrl-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMute();
                }}
                title={muted ? 'Unmute' : 'Mute'}
              >
                <VolumeIcon size={18} />
              </button>
              <div style={{ flex: 1 }} />
              <button
                className="yt-ctrl-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onExpandMini?.();
                }}
                title="Expand to Watch page"
              >
                <Maximize2 size={17} />
              </button>
              <button
                className="yt-ctrl-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseMini?.();
                }}
                title="Close player"
              >
                <X size={18} />
              </button>
            </div>
            <div className="yt-mini-progress-bar">
              <div
                className="yt-mini-progress-fill"
                style={{ width: `${playedPct}%` }}
              />
            </div>
          </>
        ) : (
          <>
            {/* Top Ad-Free Badge (also auto-hides after 2s!) */}
            <div className={`yt-player-top-badge ${hideNow ? 'hidden' : ''}`}>
              <ShieldCheck size={14} />
              <span>{mode === 'direct' ? 'JX AD-FREE DIRECT' : 'JX AD-FREE PLAYER'}</span>
            </div>

            {settingsOpen && (
              <div className="yt-player-settings-pop" onClick={(e) => e.stopPropagation()}>
                {mode === 'direct' && playback?.options?.length > 0 && (
                  <>
                    <div className="yt-ps-heading">Quality</div>
                    {playback.options.map((opt) => (
                      <button
                        key={opt.itag}
                        className={`yt-ps-item ${selectedItag === opt.itag ? 'active' : ''}`}
                        onClick={() => handleQualitySwitch(opt.itag)}
                      >
                        <span>{opt.qualityLabel} MP4</span>
                        {selectedItag === opt.itag && <Check size={15} />}
                      </button>
                    ))}
                  </>
                )}
                <div className="yt-ps-heading" style={{ marginTop: 4 }}>Playback Speed</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 4,
                    padding: '4px 12px 8px',
                  }}
                >
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleRateSwitch(s)}
                      style={{
                        padding: '5px 0',
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: rate === s ? 700 : 500,
                        background: rate === s ? 'var(--jx-accent)' : '#2f2f2f',
                        color: rate === s ? 'var(--jx-accent-ink)' : '#fff',
                      }}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Full Custom Neon-Green Controls Bar (auto-hides strictly after 2s!) */}
            <div
              className={`yt-player-controls ${hideNow ? 'hidden' : ''}`}
              onClick={(e) => e.stopPropagation()}
              onMouseMove={bumpControls}
            >
              <div
                ref={scrubRef}
                className="yt-scrub-wrap"
                onMouseMove={handleScrubMove}
                onMouseLeave={() => setHoverTime(null)}
                onClick={handleScrubClick}
              >
                {hoverTime !== null && (
                  <div className="yt-scrub-tooltip" style={{ left: `${hoverPct}%` }}>
                    {formatTime(hoverTime)}
                  </div>
                )}
                <div className="yt-scrub-track">
                  <div className="yt-scrub-buffered" style={{ width: `${bufferedPct}%` }} />
                  <div className="yt-scrub-played" style={{ width: `${playedPct}%` }} />
                  <div className="yt-scrub-thumb" style={{ left: `${playedPct}%` }} />
                </div>
              </div>

              <div className="yt-ctrl-row">
                <div className="yt-ctrl-group">
                  <button
                    className="yt-ctrl-btn"
                    onClick={togglePlay}
                    title={playing ? 'Pause (k)' : 'Play (k)'}
                  >
                    {playing ? (
                      <Pause size={21} fill="currentColor" />
                    ) : (
                      <Play size={21} fill="currentColor" />
                    )}
                  </button>

                  {onNext && (
                    <button
                      className="yt-ctrl-btn"
                      onClick={onNext}
                      title="Next video"
                    >
                      <SkipForward size={19} fill="currentColor" />
                    </button>
                  )}

                  <div className="yt-volume-wrap">
                    <button
                      className="yt-ctrl-btn"
                      onClick={toggleMute}
                      title="Mute (m)"
                    >
                      <VolumeIcon size={20} />
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={muted ? 0 : volume}
                      onChange={(e) => applyVolume(e.target.value, Number(e.target.value) === 0)}
                      className="yt-volume-slider"
                      aria-label="Volume"
                    />
                  </div>

                  <span className="yt-time-display">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>

                <div className="yt-ctrl-group">
                  <button
                    className={`yt-ctrl-btn ${ambientMode ? 'active' : ''}`}
                    onClick={onToggleAmbient}
                    title="Ambient Mode Glow"
                  >
                    <Sparkles size={18} />
                  </button>

                  <button
                    className={`yt-ctrl-btn ${settingsOpen ? 'active' : ''}`}
                    onClick={() => setSettingsOpen((o) => !o)}
                    title="Quality & Speed"
                  >
                    <Settings size={18} />
                  </button>

                  {mode === 'direct' && (
                    <button
                      className="yt-ctrl-btn"
                      onClick={togglePiP}
                      title="Picture-in-Picture"
                    >
                      <PictureInPicture2 size={18} />
                    </button>
                  )}

                  <button
                    className={`yt-ctrl-btn ${theaterMode ? 'active' : ''}`}
                    onClick={onToggleTheater}
                    title="Theater mode (t)"
                  >
                    <RectangleHorizontal size={20} />
                  </button>

                  <button
                    className="yt-ctrl-btn"
                    onClick={toggleFullscreen}
                    title="Fullscreen (f)"
                  >
                    {isFullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
