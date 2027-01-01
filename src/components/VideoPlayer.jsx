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
} from 'lucide-react';
import { formatTime } from '../utils/format.js';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export default function VideoPlayer({
  videoId,
  thumbnail,
  playback,
  initialTime = 0,
  theaterMode,
  ambientMode,
  autoplay,
  onToggleTheater,
  onToggleAmbient,
  onNext,
  onProgress,
  onVideoRefReady,
}) {
  const frameRef = useRef(null);
  const videoRef = useRef(null);
  const scrubRef = useRef(null);
  const hideTimerRef = useRef(null);
  const savedOnceRef = useRef(false);

  const [mode, setMode] = useState(
    playback?.hasDirectStream ? 'direct' : 'embed'
  );
  const [selectedItag, setSelectedItag] = useState(playback?.defaultItag || null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => {
    const saved = Number(localStorage.getItem('jx-tube-vol'));
    return Number.isFinite(saved) ? saved : 0.85;
  });
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [flashIcon, setFlashIcon] = useState(null);

  useEffect(() => {
    if (videoRef.current) onVideoRefReady?.(videoRef.current);
  }, [onVideoRefReady, mode]);

  useEffect(() => {
    setMode(playback?.hasDirectStream ? 'direct' : 'embed');
    setSelectedItag(playback?.defaultItag || null);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    setBuffering(Boolean(playback?.hasDirectStream));
    savedOnceRef.current = false;
  }, [videoId, playback?.hasDirectStream, playback?.defaultItag]);

  const showFlash = useCallback((kind) => {
    setFlashIcon({ kind, id: Date.now() });
  }, []);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused && !settingsOpen) {
        setControlsVisible(false);
      }
    }, 2800);
  }, [settingsOpen]);

  useEffect(() => {
    return () => clearTimeout(hideTimerRef.current);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      showFlash('play');
    } else {
      v.pause();
      showFlash('pause');
    }
    bumpControls();
  }, [bumpControls, showFlash]);

  const seekBy = useCallback(
    (delta) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
      bumpControls();
    },
    [bumpControls]
  );

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const next = !muted;
    setMuted(next);
    v.muted = next;
    bumpControls();
  }, [muted, bumpControls]);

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
      } else if (k === 'f') {
        toggleFullscreen();
      } else if (k === 't') {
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
      } else if (k === 'arrowup') {
        e.preventDefault();
        const next = Math.min(1, volume + 0.05);
        setVolume(next);
        if (videoRef.current) videoRef.current.volume = next;
        localStorage.setItem('jx-tube-vol', String(next));
      } else if (k === 'arrowdown') {
        e.preventDefault();
        const next = Math.max(0, volume - 0.05);
        setVolume(next);
        if (videoRef.current) videoRef.current.volume = next;
        localStorage.setItem('jx-tube-vol', String(next));
      } else if (/^[0-9]$/.test(k) && videoRef.current?.duration) {
        const pct = Number(k) / 10;
        videoRef.current.currentTime = videoRef.current.duration * pct;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, toggleMute, toggleFullscreen, onToggleTheater, seekBy, volume]);

  const handleVolumeChange = (val) => {
    const num = Number(val);
    setVolume(num);
    setMuted(num === 0);
    localStorage.setItem('jx-tube-vol', String(num));
    if (videoRef.current) {
      videoRef.current.volume = num;
      videoRef.current.muted = num === 0;
    }
  };

  const handleQualitySwitch = (itag) => {
    const v = videoRef.current;
    const savedTime = v?.currentTime || 0;
    const wasPlaying = v ? !v.paused : true;
    setSelectedItag(itag);
    setSettingsOpen(false);
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = savedTime;
        if (wasPlaying) videoRef.current.play().catch(() => {});
      }
    }, 150);
  };

  const handleRateSwitch = (r) => {
    setRate(r);
    if (videoRef.current) videoRef.current.playbackRate = r;
    setSettingsOpen(false);
  };

  const handleScrubMove = (e) => {
    if (!scrubRef.current || !duration) return;
    const rect = scrubRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPct(pct * 100);
    setHoverTime(pct * duration);
  };

  const handleScrubClick = (e) => {
    if (!scrubRef.current || !videoRef.current || !duration) return;
    const rect = scrubRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = pct * duration;
    bumpControls();
  };

  const streamUrl =
    mode === 'direct' && videoId
      ? `/api/stream/${encodeURIComponent(videoId)}${selectedItag ? `?itag=${selectedItag}` : ''}`
      : '';

  const playedPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = duration > 0 ? (buffered / duration) * 100 : 0;
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div style={{ position: 'relative' }}>
      {ambientMode && thumbnail && !theaterMode && (
        <div
          className="yt-ambient-glow"
          style={{ backgroundImage: `url(${thumbnail})` }}
        />
      )}

      <div
        ref={frameRef}
        className="yt-player-frame"
        onMouseMove={bumpControls}
        onMouseLeave={() => {
          if (playing && !settingsOpen) setControlsVisible(false);
        }}
      >
        {mode === 'direct' && streamUrl ? (
          <>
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
                bumpControls();
              }}
              onPause={() => {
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
                  onProgress?.(v.currentTime, v.duration);
                }
              }}
              onEnded={() => {
                setPlaying(false);
                setControlsVisible(true);
                if (autoplay) onNext?.();
              }}
              onError={() => {
                // Graceful fallback to privacy-enhanced embed player so playback never fails
                setMode('embed');
                setBuffering(false);
              }}
            />

            <div
              className="yt-player-overlay-click"
              onClick={togglePlay}
              onDoubleClick={toggleFullscreen}
            />

            {buffering && (
              <div className="yt-player-spinner">
                <div className="yt-spinner-ring" />
              </div>
            )}

            {flashIcon && (
              <div key={flashIcon.id} className="yt-player-flash-icon">
                {flashIcon.kind === 'play' ? <Play size={30} fill="currentColor" /> : <Pause size={30} fill="currentColor" />}
              </div>
            )}

            <div className={`yt-player-top-badge ${controlsVisible ? '' : 'hidden'}`}>
              <ShieldCheck size={14} />
              <span>JX AD-FREE DIRECT</span>
            </div>

            {settingsOpen && (
              <div className="yt-player-settings-pop" onClick={(e) => e.stopPropagation()}>
                {playback?.options?.length > 0 && (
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
                <div className="yt-ps-heading" style={{ marginTop: 6 }}>Playback Speed</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, padding: '4px 12px 8px' }}>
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

            <div
              className={`yt-player-controls ${controlsVisible ? '' : 'hidden'}`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Neon Green Scrub Bar */}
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

              {/* Control Buttons Row */}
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
                      onChange={(e) => handleVolumeChange(e.target.value)}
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

                  <button
                    className="yt-ctrl-btn"
                    onClick={togglePiP}
                    title="Picture-in-Picture"
                  >
                    <PictureInPicture2 size={18} />
                  </button>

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
        ) : (
          <div style={{ width: '100%', height: '100%', position: 'relative' }}>
            <iframe
              src={
                playback?.embedUrl ||
                `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`
              }
              title="JX Tube Player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              style={{ width: '100%', height: '100%', border: 'none' }}
            />
            {playback?.hasDirectStream && (
              <button
                onClick={() => setMode('direct')}
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  padding: '6px 12px',
                  borderRadius: 999,
                  background: 'var(--jx-accent)',
                  color: 'var(--jx-accent-ink)',
                  fontWeight: 700,
                  fontSize: 12,
                }}
              >
                Switch to Ad-Free Direct
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
