import React, { useEffect, useRef, useState } from 'react';
import {
  Menu,
  Search,
  Mic,
  X,
  Download,
  ShieldCheck,
  Settings,
} from 'lucide-react';

export default function Header({
  searchQuery,
  onSearchSubmit,
  onToggleSidebar,
  onGoHome,
  onOpenDownloads,
  onOpenSettings,
  onOpenHistory,
  downloadsCount = 0,
  adsBlocked = 0,
}) {
  const [input, setInput] = useState(searchQuery || '');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [listening, setListening] = useState(false);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setInput(searchQuery || '');
  }, [searchQuery]);

  // Fetch live YouTube autocomplete suggestions
  useEffect(() => {
    const q = input.trim();
    if (!q || !showSuggest) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggestions?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
          setActiveIdx(-1);
        }
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [input, showSuggest]);

  // Close dropdown on outside click
  useEffect(() => {
    const onClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setShowSuggest(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // '/' shortcut focuses search bar like YouTube
  useEffect(() => {
    const onKey = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submitQuery = (val) => {
    const q = String(val || '').trim();
    if (!q) return;
    setInput(q);
    setShowSuggest(false);
    onSearchSubmit(q);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIdx >= 0 && suggestions[activeIdx]) {
        submitQuery(suggestions[activeIdx]);
      } else {
        submitQuery(input);
      }
    } else if (e.key === 'Escape') {
      setShowSuggest(false);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    if (listening) return;
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (evt) => {
      const text = evt.results?.[0]?.[0]?.transcript || '';
      if (text) submitQuery(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <header className="yt-header" role="banner">
      {/* Left: Hamburger + JX Tube Brand */}
      <div className="yt-header-left">
        <button
          id="btn-toggle-sidebar"
          className="yt-icon-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
          title="Menu"
        >
          <Menu size={22} />
        </button>

        <button
          id="btn-brand-home"
          className="yt-brand"
          onClick={onGoHome}
          aria-label="JX Tube Home"
        >
          <img
            src="/jx-tube-logo.svg"
            alt="JX Tube logo"
            className="yt-brand-logo"
          />
          <span className="yt-brand-text">
            JX<span>Tube</span>
          </span>
          <span className="yt-brand-sup">IN</span>
        </button>
      </div>

      {/* Center: Exact YouTube Pill Search Bar */}
      <div className="yt-header-center" ref={wrapRef}>
        <form
          className="yt-search-shell"
          onSubmit={(e) => {
            e.preventDefault();
            submitQuery(input);
          }}
        >
          <div className="yt-search-input-wrap">
            {showSuggest && (
              <Search size={17} className="yt-search-leading-icon" />
            )}
            <input
              ref={inputRef}
              id="jx-search-input"
              className="yt-search-input"
              type="text"
              placeholder="Search long-form videos..."
              value={input}
              onFocus={() => setShowSuggest(true)}
              onChange={(e) => {
                setInput(e.target.value);
                setShowSuggest(true);
              }}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              aria-label="Search videos"
            />
            {input && (
              <button
                type="button"
                className="yt-search-clear"
                onClick={() => {
                  setInput('');
                  setSuggestions([]);
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
              >
                <X size={18} />
              </button>
            )}
          </div>
          <button
            id="btn-search-submit"
            type="submit"
            className="yt-search-btn"
            aria-label="Search"
            title="Search"
          >
            <Search size={20} />
          </button>
        </form>

        <button
          id="btn-voice-search"
          type="button"
          className={`yt-mic-btn ${listening ? 'listening' : ''}`}
          onClick={handleVoiceSearch}
          aria-label="Search with your voice"
          title="Voice search"
        >
          <Mic size={19} />
        </button>

        {showSuggest && suggestions.length > 0 && (
          <div className="yt-suggestions" role="listbox">
            {suggestions.map((s, idx) => (
              <button
                key={`${s}-${idx}`}
                type="button"
                className={`yt-suggestion-item ${idx === activeIdx ? 'active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  submitQuery(s);
                }}
              >
                <Search size={16} color="var(--jx-text-secondary)" />
                <span>{s}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Ad-Free Shield + Downloads + Settings + Avatar */}
      <div className="yt-header-right">
        <div
          className="yt-shield-pill"
          title="Zero YouTube ads & zero Shorts in JX Tube"
        >
          <ShieldCheck size={15} />
          <span className="hide-md">Ad-Free • {adsBlocked}</span>
        </div>

        <button
          id="btn-header-downloads"
          className="yt-icon-btn"
          onClick={onOpenDownloads}
          aria-label="Downloads"
          title="Downloads"
        >
          <Download size={20} />
          {downloadsCount > 0 && (
            <span className="yt-badge-dot">{downloadsCount > 9 ? '9+' : downloadsCount}</span>
          )}
        </button>

        <button
          id="btn-header-settings"
          className="yt-icon-btn"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="JX Tube Settings"
        >
          <Settings size={20} />
        </button>

        <button
          id="btn-header-profile"
          className="yt-avatar-btn"
          onClick={onOpenHistory}
          title="Your Library & History"
          aria-label="Your Library"
        >
          JX
        </button>
      </div>
    </header>
  );
}
