// In-memory vector store for MovieMatch v2.
// Loads catalog.meta.json + catalog.vec.bin into a flat Float32Array and runs
// filtered dot-product similarity search across 5,000+ 384-dim films in <10ms.

import fs from 'fs/promises';
import path from 'path';
import { loadCatalogArtifacts, EMBEDDING_DIM } from '../content/catalog.js';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { KNOWN_PROVIDERS, posterUrl, backdropUrl } from '../content/tmdbClient.js';
import { buildSemanticAxes } from './axes.js';

export const MOOD_PRESETS = [
  {
    id: 'cozy',
    label: 'Cozy & Warm',
    shortTag: 'Comfort & heart',
    description: 'Comforting, witty, or heartfelt picks',
    genres: ['Comedy', 'Family', 'Animation', 'Romance'],
    keywords: ['cozy', 'heartwarming', 'feel-good', 'whimsical', 'warm', 'found family', 'wholesome'],
  },
  {
    id: 'tense',
    label: 'Taut & Tense',
    shortTag: 'Knife-edge suspense',
    description: 'High-stakes thrillers, crime, and sharp suspense',
    genres: ['Thriller', 'Crime', 'Mystery'],
    keywords: ['taut', 'tense', 'cat and mouse', 'paranoia', 'obsession', 'high stakes', 'procedural', 'twist'],
  },
  {
    id: 'mind-bending',
    label: 'Mind-Bending',
    shortTag: 'Reality bends',
    description: 'Surreal sci-fi, puzzles, and reality twists',
    genres: ['Science Fiction', 'Mystery', 'Fantasy'],
    keywords: ['mind-bending', 'time loop', 'time travel', 'dreams', 'multiverse', 'surreal', 'memory', 'artificial intelligence'],
  },
  {
    id: 'laugh',
    label: 'Sharp Comedy',
    shortTag: 'Witty & bright',
    description: 'Clever satires, capers, and genuine laughs',
    genres: ['Comedy'],
    keywords: ['dark comedy', 'social satire', 'whodunit', 'british humor', 'buddy comedy', 'laugh out loud', 'breezy', 'clever'],
  },
  {
    id: 'prestige',
    label: 'Prestige Drama',
    shortTag: 'Rich craft',
    description: 'Acclaimed character studies and rich craft',
    genres: ['Drama', 'History'],
    keywords: ['prestige', 'slow burn', 'coming of age', 'intimate', 'lyrical', 'biopic', 'masterpiece'],
  },
  {
    id: 'late-night',
    label: 'Late Night',
    shortTag: 'Neon & midnight',
    description: 'Noir, horror, neon action, and midnight energy',
    genres: ['Horror', 'Thriller', 'Action'],
    keywords: ['late night', 'noir', 'neon', 'cyberpunk', 'psychological horror', 'folk horror', 'revenge', 'adrenaline'],
  },
  {
    id: 'international',
    label: 'World Cinema',
    shortTag: 'Global auteurs',
    description: 'Acclaimed non-English films from around the globe',
    genres: [],
    keywords: [],
    internationalOnly: true,
  },
];

const TITLE_STOP_WORDS = new Set([
  'the', 'of', 'and', 'in', 'to', 'a', 'an', 'for', 'on', 'at', 'by', 'with',
  'from', 'into', 'part', 'chapter', 'movie', 'film', 'story', 'tale',
]);

// Detects when two films belong to the same franchise via exact TMDB
// `belongs_to_collection` ID (when available) or title/bigram heuristics.
export function sharesFranchise(aOrTitle, bOrTitle) {
  if (
    aOrTitle &&
    bOrTitle &&
    typeof aOrTitle === 'object' &&
    typeof bOrTitle === 'object' &&
    aOrTitle.collectionId &&
    bOrTitle.collectionId &&
    aOrTitle.collectionId === bOrTitle.collectionId
  ) {
    return true;
  }
  const titleA = typeof aOrTitle === 'object' ? aOrTitle?.title : aOrTitle;
  const titleB = typeof bOrTitle === 'object' ? bOrTitle?.title : bOrTitle;

  const norm = (t) =>
    String(t || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const a = norm(titleA);
  const b = norm(titleB);
  if (!a || !b) return false;
  if (a === b) return true;

  const stripColon = (s) => s.replace(/\s+(ii|iii|iv|v|vi|\d+)$/, '').trim();
  const baseA = stripColon(String(titleA || '').split(/[:\-–—]/)[0].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim());
  const baseB = stripColon(String(titleB || '').split(/[:\-–—]/)[0].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim());
  if (baseA.length >= 4 && baseA === baseB) return true;

  // Shared 2+ consecutive content words (catches "planet [of the] apes", "lord [of the] rings", etc.)
  const tokensA = a.split(' ').filter((w) => w.length >= 3 && !TITLE_STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const tokensB = b.split(' ').filter((w) => w.length >= 3 && !TITLE_STOP_WORDS.has(w) && !/^\d+$/.test(w));
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    const bigramsA = new Set();
    for (let i = 0; i < tokensA.length - 1; i++) bigramsA.add(`${tokensA[i]} ${tokensA[i + 1]}`);
    for (let i = 0; i < tokensB.length - 1; i++) {
      if (bigramsA.has(`${tokensB[i]} ${tokensB[i + 1]}`)) return true;
    }
  }
  return false;
}

export function normalizeTitleKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function l2Normalize(vec) {
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) normSq += vec[i] * vec[i];
  if (normSq <= 1e-12) return vec;
  const inv = 1 / Math.sqrt(normSq);
  for (let i = 0; i < vec.length; i++) vec[i] *= inv;
  return vec;
}

export function dotFlat(vectors, offset, query, dim) {
  let sum = 0;
  for (let i = 0; i < dim; i++) {
    sum += vectors[offset + i] * query[i];
  }
  return sum;
}

export function dotPairFlat(vectors, offsetA, offsetB, dim) {
  let sum = 0;
  for (let i = 0; i < dim; i++) {
    sum += vectors[offsetA + i] * vectors[offsetB + i];
  }
  return sum;
}

// Formats a movie entry into the compact card payload sent to clients.
export function toPublicMovie(movie) {
  const providerLookup = new Map(KNOWN_PROVIDERS.map((p) => [p.id, p]));
  const flatrate = (movie.providers?.flatrate ?? [])
    .map((id) => providerLookup.get(id))
    .filter(Boolean);
  const free = (movie.providers?.free ?? [])
    .map((id) => providerLookup.get(id))
    .filter(Boolean);

  return {
    id: movie.id,
    title: movie.title,
    year: movie.year,
    decade: movie.decade,
    runtime: movie.runtime,
    runtimeBucket: movie.runtimeBucket,
    language: movie.language,
    genres: movie.genres,
    keywords: (movie.keywords || []).slice(0, 6),
    directors: movie.directors || [],
    cast: (movie.cast || []).slice(0, 4),
    toneHook: movie.toneHook,
    overview: movie.overview,
    voteAverage: movie.voteAverage,
    voteCount: movie.voteCount,
    posterUrl: posterUrl(movie.posterPath, 'w500'),
    backdropUrl: backdropUrl(movie.backdropPath, 'w780'),
    providers: {
      flatrate,
      free,
      hasRent: (movie.providers?.rent?.length ?? 0) > 0,
    },
  };
}

export function createVectorStore({
  movies,
  vectors,
  dim = EMBEDDING_DIM,
  model = 'unknown',
  region = 'US',
  builtAt = null,
}) {
  const count = movies.length;
  if (vectors.length !== count * dim) {
    throw new Error(`Vector store size mismatch: ${vectors.length} !== ${count} * ${dim}`);
  }

  // Isotropy guard: raw sentence-transformer embeddings share a strong template
  // mean cone (mean-vector norm > 0.35), compressing all pairwise cosines above 0.
  // Mean-centering + L2 re-normalizing spreads films across [-1, 1] so contrasting
  // genres have genuine negative cosine similarity.
  let workingVectors = vectors;
  if (count >= 30) {
    const mean = new Float32Array(dim);
    for (let i = 0; i < count; i++) {
      const off = i * dim;
      for (let d = 0; d < dim; d++) mean[d] += vectors[off + d];
    }
    let meanNormSq = 0;
    for (let d = 0; d < dim; d++) {
      mean[d] /= count;
      meanNormSq += mean[d] * mean[d];
    }
    if (Math.sqrt(meanNormSq) > 0.3) {
      workingVectors = new Float32Array(vectors.length);
      for (let i = 0; i < count; i++) {
        const off = i * dim;
        let normSq = 0;
        for (let d = 0; d < dim; d++) {
          const val = vectors[off + d] - mean[d];
          workingVectors[off + d] = val;
          normSq += val * val;
        }
        const inv = normSq > 1e-12 ? 1 / Math.sqrt(normSq) : 0;
        for (let d = 0; d < dim; d++) workingVectors[off + d] *= inv;
      }
    }
  }
  vectors = workingVectors;

  const idToIndex = new Map();
  // Normalized title -> array of indices (handles remakes/same-title films across years).
  const titleToIndices = new Map();
  // Precomputed provider membership sets per movie for O(1) filtering.
  const providerSets = new Array(count);
  const freeFlags = new Uint8Array(count);
  const rentFlags = new Uint8Array(count);
  const genreSets = new Array(count);
  const keywordSets = new Array(count);
  // Popularity / acclaim prior in [0, 1] for coarse-split selection & tie-breaking.
  const fameScores = new Float32Array(count);

  const maxLogVotes = Math.max(
    1,
    ...movies.map((m) => Math.log10((m.voteCount || 0) + 10))
  );

  for (let i = 0; i < count; i++) {
    const m = movies[i];
    idToIndex.set(m.id, i);

    const addTitle = (t) => {
      const key = normalizeTitleKey(t);
      if (!key) return;
      let list = titleToIndices.get(key);
      if (!list) {
        list = [];
        titleToIndices.set(key, list);
      }
      if (!list.includes(i)) list.push(i);
    };
    addTitle(m.title);
    if (m.originalTitle) addTitle(m.originalTitle);

    const p = m.providers || {};
    const allSubs = new Set([...(p.flatrate || []), ...(p.free || [])]);
    providerSets[i] = allSubs;
    freeFlags[i] = (p.free?.length ?? 0) > 0 ? 1 : 0;
    rentFlags[i] = (p.rent?.length ?? 0) > 0 || (p.buy?.length ?? 0) > 0 ? 1 : 0;

    genreSets[i] = new Set((m.genres || []).map((g) => g.toLowerCase()));
    keywordSets[i] = new Set((m.keywords || []).map((k) => k.toLowerCase()));

    const voteNorm = Math.log10((m.voteCount || 0) + 10) / maxLogVotes;
    // Bayesian-shrunk rating prior so acclaimed films naturally outrank mediocre
    // blockbusters with equal semantic fit (prior mean 6.6 with weight 500 votes).
    const votes = m.voteCount || 0;
    const avg = m.voteAverage || 6.6;
    const bayesianRating = (votes * avg + 500 * 6.6) / (votes + 500);
    const ratingNorm = Math.min(1, Math.max(0, (bayesianRating - 5.5) / 3.0));
    fameScores[i] = 0.42 * voteNorm + 0.58 * ratingNorm;
  }

  // Precompute mood preset vectors + top representative poster films per mood.
  const moodVectors = new Map();
  const moodShowcaseIndices = new Map();
  const usedMoodPosters = new Set();

  for (const preset of MOOD_PRESETS) {
    const centroid = new Float32Array(dim);
    let totalWeight = 0;
    const targetGenres = new Set(preset.genres.map((g) => g.toLowerCase()));
    const targetKeywords = new Set(preset.keywords.map((k) => k.toLowerCase()));
    const scoredMatches = [];

    for (let i = 0; i < count; i++) {
      let w = 0;
      if (preset.internationalOnly) {
        if ((movies[i].language || 'en') !== 'en') w = 1 + fameScores[i];
      } else {
        for (const g of targetGenres) {
          if (genreSets[i].has(g)) w += 1.0;
        }
        for (const k of targetKeywords) {
          if (keywordSets[i].has(k)) w += 2.2;
        }
      }
      if (w > 0) {
        const off = i * dim;
        for (let d = 0; d < dim; d++) centroid[d] += vectors[off + d] * w;
        totalWeight += w;
        if (movies[i].posterPath) {
          scoredMatches.push({ i, score: w * 0.55 + fameScores[i] * 1.4 });
        }
      }
    }
    if (totalWeight > 0) {
      l2Normalize(centroid);
      moodVectors.set(preset.id, centroid);
    }
    scoredMatches.sort((a, b) => b.score - a.score);
    // Prefer distinct flagship posters across moods so every mood card feels visually unique.
    const chosen = [];
    for (const cand of scoredMatches) {
      if (chosen.length >= 10) break;
      const id = movies[cand.i].id;
      if (chosen.length < 2 && usedMoodPosters.has(id) && scoredMatches.length > 10) continue;
      chosen.push(cand.i);
      if (chosen.length <= 2) usedMoodPosters.add(id);
    }
    moodShowcaseIndices.set(preset.id, chosen);
  }

  // Precompute provider counts across the catalog.
  const providerCounts = new Map();
  for (let i = 0; i < count; i++) {
    for (const pid of providerSets[i]) {
      providerCounts.set(pid, (providerCounts.get(pid) || 0) + 1);
    }
  }

  function filterIndices(filter = {}, excludedIds = null) {
    const {
      providers = null, // array of TMDB provider IDs (flatrate/free)
      includeFree = false,
      includeRent = false,
      region: filterRegion = null,
      maxRuntime = null,
      minYear = null,
      decades = null, // array of decade strings e.g. ['1990s', '2000s', 'Classic']
      genres = null, // optional genre names
      excludeGenres = null, // optional banned genres (from anonymous secret dealbreakers)
      watchlistIds = null, // array/Set of TMDB IDs to restrict pool to
      localOwnedIds = null, // optional Set of Plex/Jellyfin IDs
      localMode = 'off', // 'off' | 'restrict' | 'prioritize'
      internationalOnly = false,
    } = filter || {};

    const normRegion = typeof filterRegion === 'string' && filterRegion.length === 2 ? filterRegion.toUpperCase() : null;
    const useRegionalMap = Boolean(normRegion && normRegion !== region);

    const providerFilter = Array.isArray(providers) && providers.length > 0 ? providers.map(Number) : null;
    const decadeFilter = Array.isArray(decades) && decades.length > 0 ? new Set(decades) : null;
    const genreFilter =
      Array.isArray(genres) && genres.length > 0 ? genres.map((g) => g.toLowerCase()) : null;
    const excludeGenreFilter =
      Array.isArray(excludeGenres) && excludeGenres.length > 0
        ? excludeGenres.map((g) => g.toLowerCase())
        : null;
    const watchlistSet =
      watchlistIds && (watchlistIds.size > 0 || watchlistIds.length > 0)
        ? watchlistIds instanceof Set
          ? watchlistIds
          : new Set(watchlistIds.map(Number))
        : null;
    const localSet =
      localOwnedIds && localOwnedIds.size > 0 ? localOwnedIds : null;

    const indices = [];
    for (let i = 0; i < count; i++) {
      const m = movies[i];
      if (excludedIds && excludedIds.has(m.id)) continue;
      if (watchlistSet && !watchlistSet.has(m.id)) continue;
      if (localMode === 'restrict' && localSet && !localSet.has(m.id)) continue;
      if (maxRuntime && Number.isFinite(maxRuntime) && m.runtime && m.runtime > maxRuntime) continue;
      if (minYear && Number.isFinite(minYear) && m.year && m.year < minYear) continue;
      if (decadeFilter && m.decade && !decadeFilter.has(m.decade)) continue;
      if (internationalOnly && (m.language || 'en') === 'en') continue;
      if (genreFilter && !genreFilter.some((g) => genreSets[i].has(g))) continue;
      if (excludeGenreFilter && excludeGenreFilter.some((g) => genreSets[i].has(g))) continue;

      if (providerFilter || includeFree || includeRent) {
        let playable = false;
        const regEntry = useRegionalMap ? m.providersByRegion?.[normRegion] : null;
        if (regEntry) {
          if (providerFilter) {
            for (let j = 0; j < providerFilter.length; j++) {
              const pid = providerFilter[j];
              if (regEntry.flatrate?.includes(pid) || regEntry.free?.includes(pid)) {
                playable = true;
                break;
              }
            }
          }
          if (!playable && includeFree && (regEntry.free?.length ?? 0) > 0) playable = true;
          if (!playable && includeRent && regEntry.hasRent) playable = true;
        } else {
          if (providerFilter) {
            const pset = providerSets[i];
            for (let j = 0; j < providerFilter.length; j++) {
              if (pset.has(providerFilter[j])) {
                playable = true;
                break;
              }
            }
          }
          if (!playable && includeFree && freeFlags[i] === 1) playable = true;
          if (!playable && includeRent && rentFlags[i] === 1) playable = true;
        }
        if (!playable && localSet && localSet.has(m.id)) playable = true;
        if (!playable) continue;
      }

      indices.push(i);
    }
    return indices;
  }

  // Computes dot(query, v_i) for every index in `candidateIndices`.
  function scoreCandidates(query, candidateIndices) {
    const scores = new Float32Array(candidateIndices.length);
    for (let k = 0; k < candidateIndices.length; k++) {
      scores[k] = dotFlat(vectors, candidateIndices[k] * dim, query, dim);
    }
    return scores;
  }

  // Resolves a title (plus optional year) to a catalog TMDB ID.
  function resolveTitle(title, year = null) {
    const key = normalizeTitleKey(title);
    if (!key) return null;
    const matches = titleToIndices.get(key);
    if (matches && matches.length > 0) {
      if (year && Number.isFinite(Number(year))) {
        const y = Number(year);
        const exactYear = matches.find((idx) => movies[idx].year === y);
        if (exactYear != null) return movies[exactYear].id;
        const nearYear = matches.find(
          (idx) => movies[idx].year && Math.abs(movies[idx].year - y) <= 1
        );
        if (nearYear != null) return movies[nearYear].id;
      }
      // Prefer the most voted film on title collision.
      return movies[matches[0]].id;
    }
    // Strip leading articles ("the ", "a ", "an ") and retry.
    const stripped = key.replace(/^(the|a|an)\s+/, '');
    if (stripped !== key) {
      for (const [k, idxs] of titleToIndices) {
        if (k.replace(/^(the|a|an)\s+/, '') === stripped) {
          if (year && Number.isFinite(Number(year))) {
            const exact = idxs.find((idx) => movies[idx].year === Number(year));
            if (exact != null) return movies[exact].id;
          }
          return movies[idxs[0]].id;
        }
      }
    }
    return null;
  }

  function getVector(index) {
    return vectors.subarray(index * dim, (index + 1) * dim);
  }

  function getVectorById(id) {
    const idx = idToIndex.get(Number(id));
    return idx == null ? null : getVector(idx);
  }

  function getMovieById(id) {
    const idx = idToIndex.get(Number(id));
    return idx == null ? null : movies[idx];
  }

  function getIndexById(id) {
    return idToIndex.get(Number(id)) ?? -1;
  }

  function getMoodVector(moodId) {
    return moodVectors.get(moodId) || null;
  }

  function getMoodShowcaseMovies(moodId, limit = 5) {
    const indices = moodShowcaseIndices.get(moodId) || [];
    return indices.slice(0, limit).map((idx) => movies[idx]);
  }

  function getSupportedProviders() {
    return KNOWN_PROVIDERS.map((p) => ({
      ...p,
      count: providerCounts.get(p.id) || 0,
    }));
  }

  // Fast fuzzy prefix/substring catalog search (<2ms) for "Seed from a film you love".
  function searchCatalog(rawQuery, limit = 6) {
    const q = normalizeTitleKey(rawQuery);
    if (!q || q.length < 2) return [];
    const scored = [];
    for (let i = 0; i < count; i++) {
      const m = movies[i];
      const normTitle = normalizeTitleKey(m.title);
      let matchScore = 0;
      if (normTitle === q) matchScore = 10;
      else if (normTitle.startsWith(q)) matchScore = 6;
      else if (normTitle.includes(q)) matchScore = 3;
      else {
        const dirMatch = (m.directors || []).some((d) => normalizeTitleKey(d).includes(q));
        if (dirMatch) matchScore = 2;
      }
      if (matchScore > 0) {
        scored.push({ idx: i, score: matchScore + fameScores[i] * 2 });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(({ idx }) => toPublicMovie(movies[idx]));
  }

  const storeObj = {
    movies,
    vectors,
    dim,
    count,
    model,
    region,
    builtAt,
    fameScores,
    hasId: (id) => idToIndex.has(Number(id)),
    getIndexById,
    getMovieById,
    getVector,
    getVectorById,
    filterIndices,
    scoreCandidates,
    cosineBetweenIndices: (idxA, idxB) => dotPairFlat(vectors, idxA * dim, idxB * dim, dim),
    resolveTitle,
    searchCatalog,
    getMoodVector,
    getMoodShowcaseMovies,
    getSupportedProviders,
    titleToIndices,
    axes: [],
  };

  storeObj.axes = buildSemanticAxes(storeObj);
  return storeObj;
}

async function downloadToFile(url, destFile, fetchImpl = fetch) {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Download ${url} failed: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(path.dirname(destFile), { recursive: true });
  const tmp = `${destFile}.tmp`;
  await fs.writeFile(tmp, buf);
  await fs.rename(tmp, destFile);
}

// Loads persisted catalog.meta.json(.gz) + catalog.vec.bin if available;
// optionally fetches remote artifacts when CATALOG_META_URL & CATALOG_VEC_URL
// are set; otherwise boots instantaneously with the curated starter catalog.
export async function loadVectorStore({
  metaFile,
  vecFile,
  metaUrl = process.env.CATALOG_META_URL,
  vecUrl = process.env.CATALOG_VEC_URL,
  fetchImpl = fetch,
  logger = console,
} = {}) {
  const t0 = performance.now();
  if (metaFile && vecFile) {
    let loaded = await loadCatalogArtifacts(metaFile, vecFile);
    if (!loaded && metaUrl && vecUrl) {
      try {
        const targetMeta = metaUrl.endsWith('.gz') && !metaFile.endsWith('.gz') ? `${metaFile}.gz` : metaFile;
        logger.info?.(`[catalog] Downloading remote catalog artifacts…`);
        await Promise.all([
          downloadToFile(metaUrl, targetMeta, fetchImpl),
          downloadToFile(vecUrl, vecFile, fetchImpl),
        ]);
        loaded = await loadCatalogArtifacts(metaFile, vecFile);
      } catch (err) {
        logger.error?.(`[catalog] Remote catalog download failed: ${err.message}`);
      }
    }
    if (loaded) {
      const store = createVectorStore(loaded);
      const ms = (performance.now() - t0).toFixed(1);
      logger.info?.(
        `[catalog] Loaded ${store.count} films (${store.dim}d ${loaded.dtype || 'float32'}, ${store.model}) in ${ms}ms`
      );
      return store;
    }
  }
  const starter = createStarterCatalog();
  const store = createVectorStore(starter);
  const ms = (performance.now() - t0).toFixed(1);
  logger.info?.(
    `[catalog] Using bundled starter catalog (${store.count} films, ${store.dim}d) in ${ms}ms — run "npm --prefix server run build-catalog" for the full TMDB catalog.`
  );
  return store;
}
