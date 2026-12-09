import { describe, it, expect } from 'vitest';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore } from '../engine/vectorStore.js';
import { parseWatchlistEntries, resolveWatchlist } from '../engine/watchlist.js';

describe('watchlist parser & resolver', () => {
  it('parses Letterboxd CSV including quoted titles with commas', () => {
    const csv = [
      'Date,Name,Year,Letterboxd URI',
      '2025-01-10,Parasite,2019,https://boxd.it/hTha',
      '2025-01-11,"The Good, the Bad and the Ugly",1966,https://boxd.it/2b5a',
      '2025-01-12,Spirited Away,2001,https://boxd.it/2aG6',
    ].join('\n');

    const entries = parseWatchlistEntries(csv);
    expect(entries).toEqual([
      { title: 'Parasite', year: 2019 },
      { title: 'The Good, the Bad and the Ugly', year: 1966 },
      { title: 'Spirited Away', year: 2001 },
    ]);

    const store = createVectorStore(createStarterCatalog());
    const resolved = resolveWatchlist(store, csv);
    expect(resolved.matchedIds).toEqual([496243, 429, 129]);
    expect(resolved.unmatched).toEqual([]);
    expect(resolved.matchRate).toBe(1);
  });

  it('parses pasted plain-text lists with bullets, years, and minor typos', () => {
    const raw = `
      1. Arrival (2016)
      - Spirted Away
      * In the Mood for Love - 2000
      • Completely Nonexistent Movie Title XYZ
    `;
    const store = createVectorStore(createStarterCatalog());
    const resolved = resolveWatchlist(store, raw);
    expect(resolved.matchedIds).toEqual([329865, 129, 843]);
    expect(resolved.unmatched).toEqual(['Completely Nonexistent Movie Title XYZ']);
    expect(resolved.total).toBe(4);
    expect(resolved.matchRate).toBe(0.75);
  });
});
