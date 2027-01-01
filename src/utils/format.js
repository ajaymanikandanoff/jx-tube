export function formatTime(seconds = 0) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

export function parseTimestampToSeconds(ts = '') {
  const parts = String(ts)
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export function initials(name = 'JX') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'JX';
}

export const CATEGORIES = [
  'All',
  'Music',
  'Tamil',
  'Tech',
  'Gaming',
  'Movies',
  'Podcasts',
  'Science',
  'Cooking',
  'Sports',
  'Learning',
  'Live',
];

export const ACCENT_PRESETS = [
  { name: 'JX Neon Lime', hex: '#CCFF00', hover: '#DBFF4D' },
  { name: 'Cyber Emerald', hex: '#00FF87', hover: '#47FFA9' },
  { name: 'Acid Green', hex: '#8CFF00', hover: '#AAFF47' },
  { name: 'Hyper Mint', hex: '#00F5A0', hover: '#47F7BC' },
];
