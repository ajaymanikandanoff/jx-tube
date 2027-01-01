import React from 'react';
import {
  Home,
  Flame,
  Tv,
  History,
  Clock,
  ThumbsUp,
  Download,
  ListVideo,
  Music,
  Gamepad2,
  Film,
  FlaskConical,
  Utensils,
  Trophy,
  GraduationCap,
  Cpu,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { initials } from '../utils/format.js';

const EXPLORE_ITEMS = [
  { id: 'Music', label: 'Music', icon: Music },
  { id: 'Tech', label: 'Tech', icon: Cpu },
  { id: 'Gaming', label: 'Gaming', icon: Gamepad2 },
  { id: 'Movies', label: 'Movies', icon: Film },
  { id: 'Science', label: 'Science', icon: FlaskConical },
  { id: 'Cooking', label: 'Cooking', icon: Utensils },
  { id: 'Sports', label: 'Sports', icon: Trophy },
  { id: 'Learning', label: 'Learning', icon: GraduationCap },
];

export default function Sidebar({
  activeView,
  activeCategory,
  expanded,
  drawerMode,
  drawerOpen,
  subscriptions = [],
  onCloseDrawer,
  onNavigate,
  onSelectCategory,
  onOpenChannel,
}) {
  const isMini = !drawerMode && !expanded;

  const sidebarClass = drawerMode
    ? `yt-sidebar drawer ${drawerOpen ? 'open' : ''}`
    : `yt-sidebar ${isMini ? 'mini' : ''}`;

  const handleNav = (view) => {
    onNavigate(view);
    if (drawerMode) onCloseDrawer();
  };

  const handleCat = (cat) => {
    onSelectCategory(cat);
    if (drawerMode) onCloseDrawer();
  };

  const handleChannel = (ch) => {
    onOpenChannel(ch.id, ch);
    if (drawerMode) onCloseDrawer();
  };

  if (isMini) {
    return (
      <aside className={sidebarClass} aria-label="Primary navigation">
        <button
          className={`yt-nav-item ${activeView === 'home' && activeCategory === 'All' ? 'active' : ''}`}
          onClick={() => handleCat('All')}
        >
          <span className="yt-nav-icon"><Home size={22} /></span>
          <span className="yt-nav-label">Home</span>
        </button>
        <button
          className={`yt-nav-item ${activeView === 'subscriptions' ? 'active' : ''}`}
          onClick={() => handleNav('subscriptions')}
        >
          <span className="yt-nav-icon"><Tv size={22} /></span>
          <span className="yt-nav-label">Subs</span>
        </button>
        <button
          className={`yt-nav-item ${activeView === 'home' && activeCategory === 'Trending' ? 'active' : ''}`}
          onClick={() => handleCat('Trending')}
        >
          <span className="yt-nav-icon"><Flame size={22} /></span>
          <span className="yt-nav-label">Trending</span>
        </button>
        <button
          className={`yt-nav-item ${activeView === 'downloads' ? 'active' : ''}`}
          onClick={() => handleNav('downloads')}
        >
          <span className="yt-nav-icon"><Download size={22} /></span>
          <span className="yt-nav-label">Downloads</span>
        </button>
        <button
          className={`yt-nav-item ${activeView === 'history' ? 'active' : ''}`}
          onClick={() => handleNav('history')}
        >
          <span className="yt-nav-icon"><History size={22} /></span>
          <span className="yt-nav-label">You</span>
        </button>
      </aside>
    );
  }

  return (
    <>
      {drawerMode && drawerOpen && (
        <div className="yt-sidebar-backdrop" onClick={onCloseDrawer} />
      )}
      <aside className={sidebarClass} aria-label="Full navigation">
        {/* Primary Section (No Shorts!) */}
        <div className="yt-sidebar-section">
          <button
            id="nav-home"
            className={`yt-nav-item ${activeView === 'home' && activeCategory === 'All' ? 'active' : ''}`}
            onClick={() => handleCat('All')}
          >
            <span className="yt-nav-icon"><Home size={20} /></span>
            <span className="yt-nav-label">Home</span>
          </button>
          <button
            id="nav-trending"
            className={`yt-nav-item ${activeView === 'home' && activeCategory === 'Trending' ? 'active' : ''}`}
            onClick={() => handleCat('Trending')}
          >
            <span className="yt-nav-icon"><Flame size={20} /></span>
            <span className="yt-nav-label">Trending</span>
          </button>
          <button
            id="nav-subscriptions"
            className={`yt-nav-item ${activeView === 'subscriptions' ? 'active' : ''}`}
            onClick={() => handleNav('subscriptions')}
          >
            <span className="yt-nav-icon"><Tv size={20} /></span>
            <span className="yt-nav-label">Subscriptions</span>
          </button>
        </div>

        {/* You / Library Section */}
        <div className="yt-sidebar-section">
          <div className="yt-sidebar-heading">
            You <ChevronRight size={16} color="var(--jx-text-secondary)" />
          </div>
          <button
            id="nav-history"
            className={`yt-nav-item ${activeView === 'history' ? 'active' : ''}`}
            onClick={() => handleNav('history')}
          >
            <span className="yt-nav-icon"><History size={20} /></span>
            <span className="yt-nav-label">History</span>
          </button>
          <button
            id="nav-playlists"
            className={`yt-nav-item ${activeView === 'playlists' ? 'active' : ''}`}
            onClick={() => handleNav('playlists')}
          >
            <span className="yt-nav-icon"><ListVideo size={20} /></span>
            <span className="yt-nav-label">Playlists</span>
          </button>
          <button
            id="nav-watch-later"
            className={`yt-nav-item ${activeView === 'watch-later' ? 'active' : ''}`}
            onClick={() => handleNav('watch-later')}
          >
            <span className="yt-nav-icon"><Clock size={20} /></span>
            <span className="yt-nav-label">Watch Later</span>
          </button>
          <button
            id="nav-liked"
            className={`yt-nav-item ${activeView === 'liked' ? 'active' : ''}`}
            onClick={() => handleNav('liked')}
          >
            <span className="yt-nav-icon"><ThumbsUp size={20} /></span>
            <span className="yt-nav-label">Liked Videos</span>
          </button>
          <button
            id="nav-downloads"
            className={`yt-nav-item ${activeView === 'downloads' ? 'active' : ''}`}
            onClick={() => handleNav('downloads')}
          >
            <span className="yt-nav-icon"><Download size={20} /></span>
            <span className="yt-nav-label">Downloads</span>
          </button>
        </div>

        {/* Subscriptions List */}
        {subscriptions.length > 0 && (
          <div className="yt-sidebar-section">
            <div className="yt-sidebar-heading">Subscriptions</div>
            {subscriptions.slice(0, 12).map((sub) => (
              <button
                key={sub.id}
                className="yt-nav-item"
                onClick={() => handleChannel(sub)}
              >
                {sub.avatar ? (
                  <img
                    src={sub.avatar}
                    alt={sub.name}
                    className="yt-sub-avatar"
                  />
                ) : (
                  <span
                    className="yt-sub-avatar"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      fontWeight: 700,
                      color: 'var(--jx-accent)',
                    }}
                  >
                    {initials(sub.name)}
                  </span>
                )}
                <span className="yt-nav-label">{sub.name}</span>
                <span className="yt-sub-dot" />
              </button>
            ))}
          </div>
        )}

        {/* Explore Section */}
        <div className="yt-sidebar-section">
          <div className="yt-sidebar-heading">Explore</div>
          {EXPLORE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`yt-nav-item ${activeView === 'home' && activeCategory === item.id ? 'active' : ''}`}
                onClick={() => handleCat(item.id)}
              >
                <span className="yt-nav-icon"><Icon size={20} /></span>
                <span className="yt-nav-label">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="yt-sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <ShieldCheck size={14} color="var(--jx-accent)" />
            <strong>Zero Ads • Zero Shorts</strong>
          </div>
          JX Tube — Neon Green Edition
          <br />
          Sister app to JX Music by AJAY
        </div>
      </aside>
    </>
  );
}
