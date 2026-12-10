// Client REST API helpers for MovieMatch v2 solo calibration, watchlists,
// streaming providers, semantic steering, brackets, double-features, and local Screening Room storage.

import { BACKEND_API } from '../config';

const SAVED_KEY = 'movie-match:saved';
const SEEN_KEY = 'movie-match:seen';
const DIARY_KEY = 'movie-match:diary';
const DIARY_PRIOR_KEY = 'movie-match:diary-prior';
const PROGRAMMES_KEY = 'movie-match:programmes';
const PROVIDERS_KEY = 'movie-match:providers';
const REGION_KEY = 'movie-match:region';

export const SUPPORTED_REGIONS = [
  { code: 'US', label: 'United States' },
  { code: 'CA', label: 'Canada' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'AU', label: 'Australia' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
  { code: 'ES', label: 'Spain' },
  { code: 'MX', label: 'Mexico' },
  { code: 'JP', label: 'Japan' },
];

async function request(path, options = {}) {
  const res = await fetch(`${BACKEND_API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.code = data.error || 'bad_request';
    throw err;
  }
  return data;
}

export function fetchProviders(region = 'US') {
  return request(`/providers?region=${encodeURIComponent(region)}`);
}

export function fetchShowcase(limit = 9, mood = null) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (mood) params.set('mood', mood);
  return request(`/catalog/showcase?${params.toString()}`);
}

export function searchCatalog(query, limit = 6) {
  const params = new URLSearchParams({ q: String(query || ''), limit: String(limit) });
  return request(`/catalog/search?${params.toString()}`);
}

export function fetchCatalogNebula() {
  return request('/catalog/nebula');
}

export function fetchCatalogVault() {
  return request('/catalog/vault');
}

export function parseWatchlist(text) {
  return request('/watchlist/parse', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export function fetchPoolCount({ filters, moodPreset, seenIds }) {
  return request('/solo/count', {
    method: 'POST',
    body: JSON.stringify({ filters, moodPreset, seenIds }),
  });
}

export function startSoloCalibration({
  filters,
  moodPreset,
  totalRounds,
  seenIds,
  seedMovieId = null,
  likedHistoryIds = [],
}) {
  return request('/solo/start', {
    method: 'POST',
    body: JSON.stringify({
      filters,
      moodPreset,
      totalRounds,
      seenIds,
      seedMovieId,
      likedHistoryIds,
    }),
  });
}

export function submitSoloVote({ sessionId, winnerId, loserId, neither = false }) {
  return request('/solo/vote', {
    method: 'POST',
    body: JSON.stringify({ sessionId, winnerId, loserId, neither }),
  });
}

export function undoSoloVote({ sessionId }) {
  return request('/solo/undo', {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  });
}

export function submitSoloAction({ sessionId, action, movieId }) {
  return request('/solo/action', {
    method: 'POST',
    body: JSON.stringify({ sessionId, action, movieId }),
  });
}

export function steerSoloVector({ sessionId, axisId, direction }) {
  return request('/solo/steer', {
    method: 'POST',
    body: JSON.stringify({ sessionId, axisId, direction }),
  });
}

export function extendSoloSession({ sessionId, extraRounds = 3 }) {
  return request('/solo/extend', {
    method: 'POST',
    body: JSON.stringify({ sessionId, extraRounds }),
  });
}

export function fetchDoubleFeature({ movieId, filters, seenIds }) {
  return request('/solo/double-feature', {
    method: 'POST',
    body: JSON.stringify({ movieId, filters, seenIds }),
  });
}

export function startBracket({ filters, moodPreset, seenIds }) {
  return request('/solo/bracket', {
    method: 'POST',
    body: JSON.stringify({ filters, moodPreset, seenIds }),
  });
}

export function fetchSimilarMovies({ movieId, filters, seenIds }) {
  return request('/solo/similar', {
    method: 'POST',
    body: JSON.stringify({ movieId, filters, seenIds }),
  });
}

// --- Async 48h Watch Party Links ("Send a Link, Watch Friday") ---------------

export function createAsyncParty({ title, hostName, filters }) {
  return request('/party/create', {
    method: 'POST',
    body: JSON.stringify({ title, hostName, filters }),
  });
}

export function fetchAsyncParty(code) {
  return request(`/party/${encodeURIComponent(code)}`);
}

export function setAsyncPartyMode(code, mode) {
  return request(`/party/${encodeURIComponent(code)}/mode`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export function startAsyncPartyCalibration(code, name) {
  return request(`/party/${encodeURIComponent(code)}/start`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function voteAsyncParty(code, { sessionId, winnerId, loserId, neither = false }) {
  return request(`/party/${encodeURIComponent(code)}/vote`, {
    method: 'POST',
    body: JSON.stringify({ sessionId, winnerId, loserId, neither }),
  });
}

export function undoAsyncParty(code, { sessionId }) {
  return request(`/party/${encodeURIComponent(code)}/undo`, {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  });
}

// On-demand official YouTube trailer lookup via the server's cached TMDB proxy.
export async function fetchMovieTrailer(movieId) {
  const data = await request(`/tmdb/videos/${encodeURIComponent(movieId)}`);
  const videos = Array.isArray(data.results) ? data.results : [];
  const yt = videos.filter((v) => v.site === 'YouTube' && v.key);
  const pick =
    yt.find((v) => v.type === 'Trailer' && v.official) ||
    yt.find((v) => v.type === 'Trailer') ||
    yt.find((v) => v.type === 'Teaser') ||
    yt[0];
  return pick ? { key: pick.key, name: pick.name || 'Trailer' } : null;
}

// On-demand TMDB / JustWatch regional watch link lookup.
export async function fetchMovieWatchLink(movieId, region = 'US') {
  const data = await request(`/tmdb/providers/${encodeURIComponent(movieId)}`);
  const reg = data.results?.[region] || data.results?.US;
  return reg?.link || null;
}

// --- Local persistence (Saved List, Seen IDs, Watch Diary, Past Programmes) ---

export function readSavedMovies() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeSavedMovies(list) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function readSeenIds() {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

export function writeSeenIds(ids) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // ignore
  }
}

export function readDiary() {
  try {
    const raw = localStorage.getItem(DIARY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeDiary(entries) {
  try {
    localStorage.setItem(DIARY_KEY, JSON.stringify(entries.slice(0, 200)));
  } catch {
    // ignore
  }
}

export function readUseDiaryPrior() {
  try {
    const raw = localStorage.getItem(DIARY_PRIOR_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function writeUseDiaryPrior(enabled) {
  try {
    localStorage.setItem(DIARY_PRIOR_KEY, String(Boolean(enabled)));
  } catch {
    // ignore
  }
}

export function readProgrammes() {
  try {
    const raw = localStorage.getItem(PROGRAMMES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeProgrammes(list) {
  try {
    localStorage.setItem(PROGRAMMES_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // ignore
  }
}

export function readPreferredProviders() {
  try {
    const raw = localStorage.getItem(PROVIDERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

export function writePreferredProviders(ids) {
  try {
    localStorage.setItem(PROVIDERS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function readRegion() {
  try {
    const val = localStorage.getItem(REGION_KEY);
    return val && /^[A-Z]{2}$/.test(val) ? val : 'US';
  } catch {
    return 'US';
  }
}

export function writeRegion(code) {
  try {
    localStorage.setItem(REGION_KEY, code);
  } catch {
    // ignore
  }
}
