import { describe, it, expect, vi } from 'vitest';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore } from '../engine/vectorStore.js';
import { createLocalMediaConnector } from '../content/localMedia.js';

describe('localMedia connector (Plex & Jellyfin)', () => {
  it('stays disabled when no local media env vars are configured', async () => {
    const store = createVectorStore(createStarterCatalog());
    const connector = createLocalMediaConnector({
      plexUrl: '',
      plexToken: '',
      jellyfinUrl: '',
      jellyfinApiKey: '',
    });
    expect(connector.enabled).toBe(false);
    expect(connector.provider).toBeNull();
    const res = await connector.getOwnedIds(store);
    expect(res.enabled).toBe(false);
    expect(res.ids.size).toBe(0);
  });

  it('resolves Plex movies via TMDB GUIDs and title+year fallback with TTL caching', async () => {
    const store = createVectorStore(createStarterCatalog());
    const fetchImpl = vi.fn(async (url) => {
      if (url.endsWith('/library/sections')) {
        return {
          ok: true,
          json: async () => ({
            MediaContainer: {
              Directory: [
                { key: '1', type: 'movie' },
                { key: '2', type: 'show' },
              ],
            },
          }),
        };
      }
      if (url.includes('/library/sections/1/all')) {
        return {
          ok: true,
          json: async () => ({
            MediaContainer: {
              Metadata: [
                { title: 'Parasite', year: 2019, Guid: [{ id: 'tmdb://496243' }] },
                { title: 'Spirited Away', year: 2001, Guid: [] },
                { title: 'Unknown Indie Short', year: 2024, Guid: [] },
              ],
            },
          }),
        };
      }
      return { ok: false, status: 404 };
    });

    const connector = createLocalMediaConnector({
      plexUrl: 'http://plex.local:32400/',
      plexToken: 'secret-token',
      jellyfinUrl: '',
      jellyfinApiKey: '',
      fetchImpl,
      ttlMs: 60_000,
    });

    expect(connector.enabled).toBe(true);
    expect(connector.provider).toBe('plex');

    const first = await connector.getOwnedIds(store);
    expect([...first.ids].sort((a, b) => a - b)).toEqual([129, 496243]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    // Second call hits TTL cache (no additional fetches).
    const second = await connector.getOwnedIds(store);
    expect([...second.ids].sort((a, b) => a - b)).toEqual([129, 496243]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('resolves Jellyfin library items via ProviderIds.Tmdb and title fallback', async () => {
    const store = createVectorStore(createStarterCatalog());
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        Items: [
          { Name: 'Arrival', ProductionYear: 2016, ProviderIds: { Tmdb: '329865' } },
          { Name: 'In the Mood for Love', ProductionYear: 2000, ProviderIds: {} },
        ],
      }),
    }));

    const connector = createLocalMediaConnector({
      plexUrl: '',
      plexToken: '',
      jellyfinUrl: 'http://jellyfin.local:8096',
      jellyfinApiKey: 'jf-key',
      fetchImpl,
    });

    expect(connector.enabled).toBe(true);
    expect(connector.provider).toBe('jellyfin');

    const res = await connector.getOwnedIds(store);
    expect([...res.ids].sort((a, b) => a - b)).toEqual([843, 329865]);
  });
});
