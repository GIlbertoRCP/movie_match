// Optional Local Media Connector (Plex or Jellyfin).
// Configured via environment variables:
//   PLEX_URL + PLEX_TOKEN
//   or JELLYFIN_URL + JELLYFIN_API_KEY (+ optional JELLYFIN_USER_ID)
// Fetches owned library movies and maps them to catalog IDs via TMDB GUIDs or title+year.

const DEFAULT_TTL_MS = 15 * 60 * 1_000;

export function createLocalMediaConnector({
  plexUrl = process.env.PLEX_URL,
  plexToken = process.env.PLEX_TOKEN,
  jellyfinUrl = process.env.JELLYFIN_URL,
  jellyfinApiKey = process.env.JELLYFIN_API_KEY,
  fetchImpl = fetch,
  ttlMs = DEFAULT_TTL_MS,
} = {}) {
  const provider =
    plexUrl && plexToken ? 'plex' : jellyfinUrl && jellyfinApiKey ? 'jellyfin' : null;

  let cache = { fetchedAt: 0, tmdbIds: new Set(), titles: [] };

  async function fetchPlex() {
    const base = plexUrl.replace(/\/$/, '');
    const headers = { Accept: 'application/json', 'X-Plex-Token': plexToken };
    const sectionsRes = await fetchImpl(`${base}/library/sections`, { headers });
    if (!sectionsRes.ok) throw new Error(`Plex sections failed: HTTP ${sectionsRes.status}`);
    const sectionsData = await sectionsRes.json();
    const movieSections = (sectionsData.MediaContainer?.Directory ?? []).filter(
      (d) => d.type === 'movie'
    );

    const tmdbIds = new Set();
    const titles = [];

    for (const section of movieSections) {
      const itemsRes = await fetchImpl(
        `${base}/library/sections/${section.key}/all?includeGuids=1`,
        { headers }
      );
      if (!itemsRes.ok) continue;
      const itemsData = await itemsRes.json();
      for (const item of itemsData.MediaContainer?.Metadata ?? []) {
        const guids = item.Guid ?? [];
        for (const g of guids) {
          const match = String(g.id || '').match(/^tmdb:\/\/(\d+)/i);
          if (match) tmdbIds.add(Number(match[1]));
        }
        if (item.title) titles.push({ title: item.title, year: item.year ?? null });
      }
    }
    return { tmdbIds, titles };
  }

  async function fetchJellyfin() {
    const base = jellyfinUrl.replace(/\/$/, '');
    const headers = {
      Accept: 'application/json',
      'X-Emby-Token': jellyfinApiKey,
    };
    const url = `${base}/Items?IncludeItemTypes=Movie&Recursive=true&Fields=ProviderIds`;
    const res = await fetchImpl(url, { headers });
    if (!res.ok) throw new Error(`Jellyfin items failed: HTTP ${res.status}`);
    const data = await res.json();
    const tmdbIds = new Set();
    const titles = [];
    for (const item of data.Items ?? []) {
      const tmdbId = Number(item.ProviderIds?.Tmdb);
      if (Number.isFinite(tmdbId) && tmdbId > 0) tmdbIds.add(tmdbId);
      if (item.Name) titles.push({ title: item.Name, year: item.ProductionYear ?? null });
    }
    return { tmdbIds, titles };
  }

  async function getOwnedIds(store, { force = false } = {}) {
    if (!provider) return { enabled: false, provider: null, ids: new Set() };
    const now = Date.now();
    if (!force && now - cache.fetchedAt < ttlMs && cache.fetchedAt > 0) {
      return { enabled: true, provider, ids: resolveAgainstStore(store, cache) };
    }
    const fetched = provider === 'plex' ? await fetchPlex() : await fetchJellyfin();
    cache = { fetchedAt: now, ...fetched };
    return { enabled: true, provider, ids: resolveAgainstStore(store, cache) };
  }

  function resolveAgainstStore(store, { tmdbIds, titles }) {
    const matched = new Set();
    for (const id of tmdbIds) {
      if (store.hasId(id)) matched.add(id);
    }
    for (const { title, year } of titles) {
      const id = store.resolveTitle(title, year);
      if (id != null) matched.add(id);
    }
    return matched;
  }

  return {
    enabled: Boolean(provider),
    provider,
    getOwnedIds,
  };
}
