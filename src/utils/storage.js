const STORAGE_KEY = 'jx-tube-library-v1';

export const DEFAULT_LIBRARY = {
  liked: [],
  disliked: [],
  watchLater: [],
  history: [],
  subscriptions: [],
  playlists: [
    {
      id: 'favorites',
      name: 'JX Favorites',
      description: 'Your handpicked long-form videos',
      videos: [],
      createdAt: Date.now(),
    },
  ],
  progress: {},
  downloads: [],
  settings: {
    accentColor: '#CCFF00',
    defaultQuality: 'auto',
    autoplay: true,
    ambientMode: true,
    minDurationSec: 66,
    theaterDefault: false,
    adsBlockedCount: 142,
  },
};

export function loadLocalLibrary() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_LIBRARY);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_LIBRARY,
      ...parsed,
      settings: { ...DEFAULT_LIBRARY.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_LIBRARY);
  }
}

export function saveLocalLibrary(lib) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lib));
  } catch {
    // ignore quota issues
  }
}

export async function syncLibraryToServer(lib) {
  saveLocalLibrary(lib);
  try {
    await fetch('/api/library', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lib),
    });
  } catch {
    // localStorage keeps state safe if offline
  }
}

export async function fetchServerLibrary() {
  try {
    const res = await fetch('/api/library');
    if (res.ok) {
      const serverLib = await res.json();
      saveLocalLibrary(serverLib);
      return serverLib;
    }
  } catch {
    // fallback to localStorage
  }
  return loadLocalLibrary();
}
