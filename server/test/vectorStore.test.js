import { describe, it, expect } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  buildRichDocument,
  EMBEDDING_DIM,
  loadCatalogArtifacts,
  saveCatalogArtifacts,
  toCatalogEntry,
} from '../content/catalog.js';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore, l2Normalize, sharesFranchise } from '../engine/vectorStore.js';

describe('catalog & vectorStore', () => {
  it('builds rich documents and normalizes TMDB details', () => {
    const entry = toCatalogEntry({
      id: 42,
      title: 'Arrival',
      release_date: '2016-11-11',
      runtime: 116,
      original_language: 'en',
      genres: [{ name: 'Science Fiction' }, { name: 'Drama' }],
      keywords: { keywords: [{ name: 'linguistics' }, { name: 'first contact' }] },
      credits: {
        crew: [{ job: 'Director', name: 'Denis Villeneuve' }],
        cast: [{ name: 'Amy Adams' }, { name: 'Jeremy Renner' }],
      },
      overview: 'A linguist works with the military to communicate with alien lifeforms.',
      tagline: 'Why are they here.',
      vote_average: 7.6,
      vote_count: 17000,
      popularity: 70,
      poster_path: '/arrival.jpg',
      'watch/providers': {
        results: {
          US: {
            flatrate: [{ provider_id: 531 }],
            free: [{ provider_id: 207 }],
            rent: [{ provider_id: 9 }],
          },
        },
      },
    });

    expect(entry.decade).toBe('2010s');
    expect(entry.runtimeBucket).toBe('Crisp (95–118m)');
    expect(entry.providers.flatrate).toEqual([531]);
    expect(entry.providers.free).toEqual([207]);

    const doc = buildRichDocument(entry);
    expect(doc).toContain('Arrival (2016)');
    expect(doc).toContain('Denis Villeneuve');
    expect(doc).toContain('linguistics');
  });

  it('round-trips catalog.meta.json and catalog.vec.bin cleanly', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mm-v2-'));
    const metaFile = path.join(tmpDir, 'catalog.meta.json');
    const vecFile = path.join(tmpDir, 'catalog.vec.bin');

    const starter = createStarterCatalog();
    await saveCatalogArtifacts(metaFile, vecFile, {
      movies: starter.movies,
      vectors: starter.vectors,
      dim: starter.dim,
      model: 'test-model-384',
    });

    const loaded = await loadCatalogArtifacts(metaFile, vecFile);
    expect(loaded).not.toBeNull();
    expect(loaded.movies.length).toBe(starter.movies.length);
    expect(loaded.vectors.length).toBe(starter.movies.length * EMBEDDING_DIM);
    expect(loaded.vectors[0]).toBeCloseTo(starter.vectors[0], 5);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('round-trips gzipped metadata and Int8 quantized vectors with high cosine fidelity', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mm-v2-q8-'));
    const metaGz = path.join(tmpDir, 'catalog.meta.json.gz');
    const vecFile = path.join(tmpDir, 'catalog.vec.bin');

    const starter = createStarterCatalog();
    await saveCatalogArtifacts(metaGz, vecFile, {
      movies: starter.movies,
      vectors: starter.vectors,
      dim: starter.dim,
      model: 'test-q8-384',
      dtype: 'int8',
      compress: true,
    });

    const stat = await fs.stat(vecFile);
    expect(stat.size).toBe(starter.movies.length * EMBEDDING_DIM); // 1 byte/dim (4x smaller)

    // Loading by base .json path transparently reads .json.gz!
    const loaded = await loadCatalogArtifacts(path.join(tmpDir, 'catalog.meta.json'), vecFile);
    expect(loaded).not.toBeNull();
    expect(loaded.dtype).toBe('int8');
    expect(loaded.movies.length).toBe(starter.movies.length);

    // Check cosine similarity between original Float32 and dequantized Int8 vector #0.
    let dot = 0;
    for (let d = 0; d < EMBEDDING_DIM; d++) dot += starter.vectors[d] * loaded.vectors[d];
    expect(dot).toBeGreaterThan(0.995);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('filters by provider, runtime, decade, and watchlist accurately', () => {
    const store = createVectorStore(createStarterCatalog());

    const shortNetflix = store.filterIndices({ providers: [8], maxRuntime: 110 });
    expect(shortNetflix.length).toBeGreaterThan(0);
    for (const idx of shortNetflix) {
      const m = store.movies[idx];
      expect(m.runtime).toBeLessThanOrEqual(110);
      expect([...m.providers.flatrate, ...m.providers.free]).toContain(8);
    }

    const classics = store.filterIndices({ decades: ['Classic'] });
    expect(classics.length).toBeGreaterThan(0);
    for (const idx of classics) {
      expect(store.movies[idx].year).toBeLessThan(1980);
    }

    const watchlist = store.filterIndices({ watchlistIds: [496243, 129, 329865] });
    expect(watchlist.length).toBe(3);
  });

  it('scores 5,000 384-dim films in well under 25ms', () => {
    const count = 5000;
    const movies = Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      title: `Film ${i}`,
      year: 1990 + (i % 35),
      decade: `${1990 + Math.floor((i % 35) / 10) * 10}s`,
      runtime: 90 + (i % 60),
      genres: ['Drama'],
      keywords: ['test'],
      language: 'en',
      voteAverage: 7.5,
      voteCount: 1000,
      popularity: 20,
      posterPath: '/x.jpg',
      providers: { flatrate: [8], free: [], rent: [], buy: [] },
    }));
    const vectors = new Float32Array(count * EMBEDDING_DIM);
    for (let i = 0; i < vectors.length; i++) vectors[i] = Math.sin(i * 0.13) * 0.05;
    const store = createVectorStore({ movies, vectors, dim: EMBEDDING_DIM });

    const query = l2Normalize(new Float32Array(EMBEDDING_DIM).fill(1));
    const indices = store.filterIndices({ providers: [8] });
    // Warm up JIT once.
    store.scoreCandidates(query, indices);

    const t0 = performance.now();
    const scores = store.scoreCandidates(query, indices);
    const ms = performance.now() - t0;

    expect(scores.length).toBe(count);
    expect(ms).toBeLessThan(25);
  });

  it('deduplicates franchises by collectionId and filters regional watch providers', () => {
    expect(
      sharesFranchise(
        { title: 'Batman Begins', collectionId: 263 },
        { title: 'The Dark Knight', collectionId: 263 }
      )
    ).toBe(true);
    expect(
      sharesFranchise(
        { title: 'Batman Begins', collectionId: 263 },
        { title: 'Parasite', collectionId: null }
      )
    ).toBe(false);

    const movies = [
      {
        id: 1,
        title: 'UK Netflix Only',
        year: 2020,
        decade: '2020s',
        runtime: 100,
        genres: ['Drama'],
        keywords: [],
        language: 'en',
        voteAverage: 7.5,
        voteCount: 500,
        popularity: 10,
        posterPath: '/a.jpg',
        providers: { flatrate: [], free: [], rent: [], buy: [] },
        providersByRegion: { GB: { flatrate: [8], free: [], hasRent: false } },
      },
      {
        id: 2,
        title: 'US Max Only',
        year: 2021,
        decade: '2020s',
        runtime: 110,
        genres: ['Drama'],
        keywords: [],
        language: 'en',
        voteAverage: 7.8,
        voteCount: 600,
        popularity: 12,
        posterPath: '/b.jpg',
        providers: { flatrate: [1899], free: [], rent: [], buy: [] },
        providersByRegion: { US: { flatrate: [1899], free: [], hasRent: false } },
      },
    ];
    const vectors = new Float32Array(2 * EMBEDDING_DIM);
    vectors[0] = 1;
    vectors[EMBEDDING_DIM + 1] = 1;
    const store = createVectorStore({ movies, vectors, dim: EMBEDDING_DIM, region: 'US' });

    expect(store.filterIndices({ providers: [8], region: 'GB' })).toEqual([0]);
    expect(store.filterIndices({ providers: [8], region: 'US' })).toEqual([]);
    expect(store.filterIndices({ providers: [1899], region: 'US' })).toEqual([1]);
  });
});
