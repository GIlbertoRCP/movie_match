// Minimal TMDB v3 client for server-side catalog building & watch-provider lookup.
// Credentials come only from the server's environment.

const API_BASE = 'https://api.themoviedb.org/3';
export const IMAGE_BASE = 'https://image.tmdb.org/t/p';

// Major streaming/free/rental providers with canonical TMDB provider IDs.
export const KNOWN_PROVIDERS = [
  { id: 8, name: 'Netflix', type: 'flatrate' },
  { id: 1899, name: 'Max', type: 'flatrate' },
  { id: 9, name: 'Prime Video', type: 'flatrate' },
  { id: 337, name: 'Disney+', type: 'flatrate' },
  { id: 15, name: 'Hulu', type: 'flatrate' },
  { id: 350, name: 'Apple TV+', type: 'flatrate' },
  { id: 386, name: 'Peacock', type: 'flatrate' },
  { id: 531, name: 'Paramount+', type: 'flatrate' },
  { id: 258, name: 'Criterion', type: 'flatrate' },
  { id: 11, name: 'MUBI', type: 'flatrate' },
  { id: 73, name: 'Tubi', type: 'free' },
  { id: 207, name: 'Kanopy', type: 'free' },
];

export function posterUrl(posterPath, size = 'w500') {
  if (!posterPath) return null;
  if (posterPath.startsWith('http://') || posterPath.startsWith('https://')) return posterPath;
  return `${IMAGE_BASE}/${size}${posterPath}`;
}

export function backdropUrl(backdropPath, size = 'w1280') {
  if (!backdropPath) return null;
  if (backdropPath.startsWith('http://') || backdropPath.startsWith('https://')) return backdropPath;
  return `${IMAGE_BASE}/${size}${backdropPath}`;
}

export function createTmdbClient({
  readToken = process.env.TMDB_READ_TOKEN,
  apiKey = process.env.TMDB_API_KEY,
  fetchImpl = fetch,
  maxRetries = 3,
} = {}) {
  if (!readToken && !apiKey) return null;

  async function get(path, params = {}) {
    const search = new URLSearchParams({ language: 'en-US', ...params });
    const headers = {};
    if (readToken) headers.Authorization = `Bearer ${readToken}`;
    else search.set('api_key', apiKey);

    for (let attempt = 0; ; attempt++) {
      const res = await fetchImpl(`${API_BASE}${path}?${search}`, { headers });
      if (res.ok) return res.json();
      // Back off on rate limiting and transient server errors.
      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
        const retryAfter = Number(res.headers.get?.('retry-after')) || 2 ** attempt;
        await new Promise((r) => setTimeout(r, retryAfter * 1_000));
        continue;
      }
      throw new Error(`TMDB ${path} failed: HTTP ${res.status}`);
    }
  }

  async function getWatchProviders(region = 'US') {
    const data = await get('/watch/providers/movie', { watch_region: region });
    return (data.results ?? []).map((p) => ({
      id: p.provider_id,
      name: p.provider_name,
      logoPath: p.logo_path ? `${IMAGE_BASE}/w92${p.logo_path}` : null,
      displayPriority: p.display_priority ?? 999,
    }));
  }

  async function getMovieWatchProviders(movieId, region = 'US') {
    const data = await get(`/movie/${movieId}/watch/providers`);
    const regional = data.results?.[region];
    if (!regional) return { flatrate: [], free: [], rent: [], buy: [], link: null };
    const extract = (list) => (list ?? []).map((p) => p.provider_id);
    return {
      flatrate: extract(regional.flatrate),
      free: [...new Set([...extract(regional.free), ...extract(regional.ads)])],
      rent: extract(regional.rent),
      buy: extract(regional.buy),
      link: regional.link || null,
    };
  }

  return { get, getWatchProviders, getMovieWatchProviders };
}

export async function fetchImage(path, size, fetchImpl = fetch) {
  const res = await fetchImpl(`${IMAGE_BASE}/${size}${path}`);
  if (!res.ok) throw new Error(`TMDB image ${size}${path} failed: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
