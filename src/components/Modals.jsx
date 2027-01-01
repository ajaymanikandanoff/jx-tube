import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Film,
  Music,
  Check,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Loader2,
  ListPlus,
} from 'lucide-react';
import { ACCENT_PRESETS, formatBytes } from '../utils/format.js';

export function DownloadModal({ video, initialDownloads, onClose, onRecordDownload }) {
  const [downloads, setDownloads] = useState(initialDownloads || null);
  const [loading, setLoading] = useState(!initialDownloads);
  const [activeId, setActiveId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (initialDownloads) return;
    setLoading(true);
    fetch(`/api/video/${encodeURIComponent(video.id)}`)
      .then((r) => r.json())
      .then((json) => {
        setDownloads(json?.downloads || { ffmpegAvailable: false, options: [] });
        setLoading(false);
      })
      .catch(() => {
        setError('Could not fetch downloadable formats.');
        setLoading(false);
      });
  }, [video.id, initialDownloads]);

  const handleTriggerDownload = (opt) => {
    setActiveId(opt.id);
    const params = new URLSearchParams({
      videoId: video.id,
      itag: String(opt.itag),
      format: opt.format,
      kind: opt.kind,
      title: video.title || 'jx-tube-video',
    });
    const url = `/api/download?${params.toString()}`;

    onRecordDownload?.({
      id: `${video.id}-${opt.id}-${Date.now()}`,
      videoId: video.id,
      title: video.title,
      thumbnail: video.thumbnail,
      channelName: video.channelName,
      label: opt.label,
      format: opt.format,
      kind: opt.kind,
      url,
      timestamp: Date.now(),
    });

    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', `${video.title}.${opt.format}`);
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => setActiveId(null), 1500);
  };

  return (
    <div className="yt-modal-backdrop" onClick={onClose}>
      <div className="yt-modal" role="dialog" aria-modal="true" aria-label="Download Media" onClick={(e) => e.stopPropagation()}>
        <div className="yt-modal-head">
          <h2>
            <Download size={20} color="var(--jx-accent)" /> Download Media
          </h2>
          <button className="yt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="yt-modal-body">
          <div style={{ display: 'flex', gap: 12, marginBottom: 18, alignItems: 'center' }}>
            <img
              src={video.thumbnail}
              alt={video.title}
              style={{ width: 112, aspectRatio: '16/9', objectFit: 'cover', borderRadius: 8 }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.35, marginBottom: 4 }}>
                {video.title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--jx-text-secondary)' }}>
                {video.channelName}
              </div>
            </div>
          </div>

          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 36, gap: 10 }}>
              <Loader2 size={20} className="spin" color="var(--jx-accent)" />
              <span style={{ color: 'var(--jx-text-secondary)', fontSize: 14 }}>
                Fetching available HD video & audio streams...
              </span>
            </div>
          ) : error ? (
            <div style={{ color: 'var(--jx-danger)', fontSize: 14, padding: 16 }}>{error}</div>
          ) : !downloads?.options?.length ? (
            <div style={{ color: 'var(--jx-text-secondary)', fontSize: 14, padding: 16 }}>
              No direct downloadable formats were exposed by YouTube for this video.
            </div>
          ) : (
            <>
              <div style={{ fontSize: 12, color: 'var(--jx-text-secondary)', marginBottom: 10 }}>
                {downloads.ffmpegAvailable
                  ? 'HD muxing & MP3 conversion enabled via ffmpeg.'
                  : 'Direct MP4 & Audio downloads ready (install ffmpeg locally for 1080p merging & MP3 transcoding).'}
              </div>
              {downloads.options.map((opt) => (
                <button
                  key={opt.id}
                  className="yt-dl-option"
                  disabled={opt.needsFfmpeg && !downloads.ffmpegAvailable}
                  onClick={() => handleTriggerDownload(opt)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {opt.kind === 'audio' ? (
                      <Music size={19} color="var(--jx-accent)" />
                    ) : (
                      <Film size={19} color="var(--jx-accent)" />
                    )}
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{opt.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--jx-text-secondary)' }}>
                        {opt.sublabel}
                        {opt.contentLength ? ` • ~${formatBytes(opt.contentLength)}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className={`yt-dl-tag ${opt.kind === 'audio' ? 'audio' : ''}`}>
                    {activeId === opt.id ? 'STARTED' : opt.format.toUpperCase()}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SavePlaylistModal({ video, playlists = [], onToggleInPlaylist, onCreatePlaylist, onClose }) {
  const [name, setName] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCreate = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, video);
    setName('');
  };

  return (
    <div className="yt-modal-backdrop" onClick={onClose}>
      <div className="yt-modal" role="dialog" aria-modal="true" aria-label="Save video to playlist" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="yt-modal-head">
          <h2>
            <ListPlus size={20} color="var(--jx-accent)" /> Save video to...
          </h2>
          <button className="yt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="yt-modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
            {playlists.map((pl) => {
              const inside = pl.videos?.some((v) => v.id === video.id);
              return (
                <button
                  key={pl.id}
                  className="yt-dl-option"
                  style={{ marginBottom: 0 }}
                  onClick={() => onToggleInPlaylist(pl.id, video)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        border: `2px solid ${inside ? 'var(--jx-accent)' : '#666'}`,
                        background: inside ? 'var(--jx-accent)' : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--jx-accent-ink)',
                      }}
                    >
                      {inside && <Check size={14} strokeWidth={3} />}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{pl.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--jx-text-secondary)' }}>
                        {pl.videos?.length || 0} videos
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="yt-input-field"
              placeholder="New playlist name..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              type="submit"
              className="yt-sub-btn"
              style={{ marginLeft: 0, flexShrink: 0 }}
            >
              <Plus size={16} /> Create
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({ settings, serverHealth, onUpdateSettings, onClearHistory, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="yt-modal-backdrop" onClick={onClose}>
      <div className="yt-modal" role="dialog" aria-modal="true" aria-label="JX Tube Settings" onClick={(e) => e.stopPropagation()}>
        <div className="yt-modal-head">
          <h2>
            <Settings size={20} color="var(--jx-accent)" /> JX Tube Settings
          </h2>
          <button className="yt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="yt-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Neon Green Accent Palette */}
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color="var(--jx-accent)" /> Neon Green Accent Theme
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.hex}
                  className={`yt-accent-swatch ${settings.accentColor === p.hex ? 'active' : ''}`}
                  style={{ background: p.hex }}
                  title={p.name}
                  onClick={() => onUpdateSettings({ accentColor: p.hex })}
                />
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Autoplay next video</div>
              <div style={{ fontSize: 12, color: 'var(--jx-text-secondary)' }}>
                Automatically queue the next long-form video
              </div>
            </div>
            <button
              className={`yt-switch ${settings.autoplay !== false ? 'on' : ''}`}
              onClick={() => onUpdateSettings({ autoplay: settings.autoplay === false })}
            >
              <span className="yt-switch-knob" />
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Ambient Mode Glow</div>
              <div style={{ fontSize: 12, color: 'var(--jx-text-secondary)' }}>
                Subtle dynamic glow behind the video player
              </div>
            </div>
            <button
              className={`yt-switch ${settings.ambientMode !== false ? 'on' : ''}`}
              onClick={() => onUpdateSettings({ ambientMode: settings.ambientMode === false })}
            >
              <span className="yt-switch-knob" />
            </button>
          </div>

          {/* Strict Long-Form Duration Filter */}
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
              Strict Long-Form Filter (Hide Shorts)
            </div>
            <select
              className="yt-input-field"
              value={settings.minDurationSec ?? 66}
              onChange={(e) => onUpdateSettings({ minDurationSec: Number(e.target.value) })}
            >
              <option value={66}>Hide videos under 1:06 (Default — Zero Shorts)</option>
              <option value={120}>Hide videos under 2:00</option>
              <option value={240}>Hide videos under 4:00 (Medium & Long only)</option>
              <option value={600}>Hide videos under 10:00 (Deep-Dive Long Form)</option>
            </select>
          </div>

          {/* Status box */}
          <div
            style={{
              background: '#161616',
              border: '1px solid var(--jx-border)',
              borderRadius: 12,
              padding: 14,
              fontSize: 12.5,
              color: 'var(--jx-text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--jx-accent)', fontWeight: 700 }}>
              <ShieldCheck size={15} /> Engine Status
            </div>
            <div>Server: {serverHealth?.ok ? 'Online (InnerTube Direct)' : 'Offline'}</div>
            <div>FFmpeg (HD Merge / MP3): {serverHealth?.ffmpegAvailable ? 'Available' : 'Not detected (Direct MP4 & M4A active)'}</div>
            <div>Shorts Filter: Always On</div>
          </div>

          <button
            className="yt-pill-btn"
            style={{ alignSelf: 'flex-start', color: 'var(--jx-danger)' }}
            onClick={onClearHistory}
          >
            Clear Watch History
          </button>
        </div>
      </div>
    </div>
  );
}
