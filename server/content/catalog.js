// MovieMatch v2 catalog builder, rich document generator, binary vector I/O,
// and deterministic pure-JS fallback embedder (when Python sentence-transformers
// is not run).

import fs from 'fs/promises';
import path from 'path';
import zlib from 'zlib';

export const CATALOG_VERSION = 2;
export const EMBEDDING_DIM = 384;
export const SUPPORTED_PROVIDER_REGIONS = ['US', 'CA', 'GB', 'AU', 'DE', 'FR', 'ES', 'MX'];

const LANGUAGE_NAMES = {
  en: 'English',
  fr: 'French',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  it: 'Italian',
  de: 'German',
  zh: 'Chinese',
  cn: 'Cantonese',
  hi: 'Hindi',
  pt: 'Portuguese',
  sv: 'Swedish',
  da: 'Danish',
  ru: 'Russian',
  pl: 'Polish',
  fa: 'Persian',
  th: 'Thai',
  tr: 'Turkish',
  ar: 'Arabic',
  no: 'Norwegian',
};

export function yearOf(releaseDate) {
  const year = Number(String(releaseDate || '').slice(0, 4));
  return Number.isFinite(year) && year > 1880 ? year : null;
}

export function decadeOf(year) {
  if (!Number.isFinite(year)) return null;
  if (year < 1980) return 'Classic';
  return `${Math.floor(year / 10) * 10}s`;
}

export function runtimeBucketOf(runtime) {
  if (!Number.isFinite(runtime) || runtime <= 0) return 'Standard';
  if (runtime < 95) return 'Tight (<95m)';
  if (runtime <= 118) return 'Crisp (95–118m)';
  if (runtime <= 145) return 'Feature (119–145m)';
  return 'Epic (145m+)';
}

export function languageLabel(code) {
  if (!code) return 'Unknown';
  return LANGUAGE_NAMES[code.toLowerCase()] || code.toUpperCase();
}

// Builds a concise 1-line tone/vibe hook for pairwise cards.
export function buildToneHook({ tagline, overview, genres = [], keywords = [] }) {
  const cleanTagline = String(tagline || '').trim().replace(/\s+/g, ' ');
  if (cleanTagline && cleanTagline.length >= 18 && cleanTagline.length <= 115) {
    return cleanTagline;
  }
  const cleanOverview = String(overview || '').trim().replace(/\s+/g, ' ');
  if (cleanOverview) {
    const firstSentence = cleanOverview.split(/(?<=[.!?])\s+/)[0] || cleanOverview;
    if (firstSentence.length <= 125) return firstSentence;
    return `${firstSentence.slice(0, 122).replace(/\s+\S*$/, '')}…`;
  }
  const tags = [...genres.slice(0, 2), ...keywords.slice(0, 2)].filter(Boolean);
  return tags.length > 0 ? tags.join(' · ') : 'Curated film selection';
}

// Rich structured text document embedded offline into a 384-dim dense vector.
export function buildRichDocument(movie) {
  const genres = (movie.genres || []).join(', ');
  const keywords = (movie.keywords || []).slice(0, 12).join(', ');
  const directors = (movie.directors || []).slice(0, 2).join(', ');
  const cast = (movie.cast || []).slice(0, 5).join(', ');
  const decade = movie.decade || decadeOf(movie.year) || 'Unknown';
  const runtimeBucket = movie.runtimeBucket || runtimeBucketOf(movie.runtime);
  const lang = languageLabel(movie.language);

  const parts = [
    `Title: ${movie.title}${movie.year ? ` (${movie.year})` : ''}.`,
    genres ? `Genres: ${genres}.` : '',
    keywords ? `Themes & Keywords: ${keywords}.` : '',
    `Era: ${decade}. Pacing: ${runtimeBucket}. Language: ${lang}.`,
    directors ? `Directed by ${directors}.` : '',
    cast ? `Starring ${cast}.` : '',
    movie.tagline ? `Tone: ${movie.tagline}` : '',
    movie.overview ? `Synopsis: ${movie.overview}` : '',
  ];
  return parts.filter(Boolean).join(' ');
}

function extractRegionProviders(watchProviders, region = 'US') {
  const regional = watchProviders?.results?.[region];
  if (!regional) return { flatrate: [], free: [], rent: [], buy: [] };
  const ids = (list) => [...new Set((list ?? []).map((p) => p.provider_id).filter(Boolean))];
  return {
    flatrate: ids(regional.flatrate),
    free: [...new Set([...ids(regional.free), ...ids(regional.ads)])],
    rent: ids(regional.rent),
    buy: ids(regional.buy),
  };
}

function extractMultiRegionProviders(watchProviders, regions = SUPPORTED_PROVIDER_REGIONS) {
  const byRegion = {};
  for (const reg of regions) {
    const p = extractRegionProviders(watchProviders, reg);
    if (p.flatrate.length > 0 || p.free.length > 0 || p.rent.length > 0) {
      byRegion[reg] = {
        flatrate: p.flatrate,
        free: p.free,
        hasRent: p.rent.length > 0,
      };
    }
  }
  return Object.keys(byRegion).length > 0 ? byRegion : undefined;
}

// Converts a TMDB /movie/:id?append_to_response=credits,keywords,watch/providers
// response into a normalized MovieMatch v2 catalog record.
export function toCatalogEntry(details, { region = 'US' } = {}) {
  if (!details || details.adult || !details.title || !details.poster_path) return null;

  const year = yearOf(details.release_date);
  const runtime = Number.isFinite(details.runtime) && details.runtime > 0 ? details.runtime : null;
  const genres = (details.genres ?? []).map((g) => g.name).filter(Boolean);
  const keywords = (details.keywords?.keywords ?? details.keywords?.results ?? [])
    .map((k) => k.name)
    .filter(Boolean)
    .slice(0, 12);
  const directors = (details.credits?.crew ?? [])
    .filter((c) => c.job === 'Director')
    .map((c) => c.name)
    .slice(0, 3);
  const cast = (details.credits?.cast ?? [])
    .slice(0, 6)
    .map((c) => (typeof c === 'string' ? c : c.name))
    .filter(Boolean);
  const overview = String(details.overview || '').trim();
  const tagline = String(details.tagline || '').trim();
  const collectionId = details.belongs_to_collection?.id ?? undefined;

  const entry = {
    id: details.id,
    title: details.title,
    originalTitle:
      details.original_title && details.original_title !== details.title
        ? details.original_title
        : undefined,
    collectionId,
    year,
    decade: decadeOf(year),
    runtime,
    runtimeBucket: runtimeBucketOf(runtime),
    genres,
    keywords,
    language: details.original_language || 'en',
    directors,
    cast,
    overview,
    tagline: tagline || undefined,
    toneHook: buildToneHook({ tagline, overview, genres, keywords }),
    voteAverage: Number((details.vote_average ?? 0).toFixed(2)),
    voteCount: details.vote_count ?? 0,
    popularity: Number((details.popularity ?? 0).toFixed(2)),
    posterPath: details.poster_path,
    backdropPath: details.backdrop_path || undefined,
    providers: extractRegionProviders(details['watch/providers'], region),
    providersByRegion: extractMultiRegionProviders(details['watch/providers']),
  };

  return entry;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Discovers a balanced catalog of popular, acclaimed, classic, and international films.
export async function fetchCatalogFromTmdb(
  client,
  {
    targetCount = 4500,
    minVoteCount = 220,
    concurrency = 10,
    region = 'US',
    log = () => {},
  } = {}
) {
  const candidates = new Map();
  const addResults = (results, minVotes) => {
    for (const m of results ?? []) {
      if (!m || m.adult || !m.poster_path || !m.title) continue;
      if ((m.vote_count ?? 0) < minVotes) continue;
      if (!candidates.has(m.id)) candidates.set(m.id, m);
    }
  };

  // Multi-strata discovery queries to guarantee broad genre, decade, and world-cinema coverage.
  const strata = [
    {
      label: 'most voted',
      params: { sort_by: 'vote_count.desc', 'vote_count.gte': minVoteCount, include_adult: 'false' },
      pages: Math.min(160, Math.ceil((targetCount * 0.58) / 20)),
      minVotes: minVoteCount,
    },
    {
      label: 'top rated',
      params: { sort_by: 'vote_average.desc', 'vote_count.gte': Math.max(250, minVoteCount), include_adult: 'false' },
      pages: Math.min(80, Math.ceil((targetCount * 0.25) / 20)),
      minVotes: Math.max(250, minVoteCount),
    },
    {
      label: 'popular recent',
      params: {
        sort_by: 'popularity.desc',
        'primary_release_date.gte': '2018-01-01',
        'vote_count.gte': Math.min(140, minVoteCount),
        include_adult: 'false',
      },
      pages: Math.min(55, Math.ceil((targetCount * 0.22) / 20)),
      minVotes: Math.min(140, minVoteCount),
    },
    {
      label: 'international acclaimed',
      params: {
        sort_by: 'vote_count.desc',
        without_original_language: 'en',
        'vote_count.gte': Math.min(180, minVoteCount),
        include_adult: 'false',
      },
      pages: Math.min(55, Math.ceil((targetCount * 0.22) / 20)),
      minVotes: Math.min(180, minVoteCount),
    },
  ];

  for (const s of strata) {
    if (candidates.size >= targetCount * 1.15) break;
    log(`Catalog discovery: ${s.label} (${s.pages} pages)…`);
    for (let page = 1; page <= s.pages; page++) {
      if (candidates.size >= targetCount * 1.15) break;
      try {
        const { results = [] } = await client.get('/discover/movie', { ...s.params, page });
        if (results.length === 0) break;
        addResults(results, s.minVotes);
      } catch (err) {
        log(`Catalog discovery warning (${s.label} p.${page}): ${err.message}`);
        break;
      }
    }
  }

  const orderedIds = [...candidates.values()]
    .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))
    .slice(0, targetCount)
    .map((m) => m.id);

  log(`Catalog: fetching rich details for ${orderedIds.length} films…`);
  let done = 0;
  let failed = 0;

  const entries = await mapLimit(orderedIds, concurrency, async (id) => {
    try {
      const details = await client.get(`/movie/${id}`, {
        append_to_response: 'credits,keywords,watch/providers',
      });
      done++;
      if (done % 250 === 0 || done === orderedIds.length) {
        log(`Catalog details: ${done}/${orderedIds.length} (${failed} failed)`);
      }
      return toCatalogEntry(details, { region });
    } catch {
      failed++;
      return null;
    }
  });

  const movies = entries
    .filter(Boolean)
    .sort((a, b) => b.voteCount - a.voteCount);

  log(`Catalog ready: ${movies.length} films.`);
  return movies;
}

// --- Deterministic pure-JS fallback embedder ---------------------------------
// Produces L2-normalized 384-dim vectors using weighted feature hashing over
// structured metadata (genres, keywords, era, pacing, language, director, cast)
// plus synopsis tokens/bigrams. Used in tests and zero-Python setups; the real
// offline build uses sentence-transformers (all-MiniLM-L6-v2) via embedCatalog.py.

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'where',
  'their', 'they', 'them', 'about', 'after', 'before', 'while', 'which', 'would',
  'could', 'should', 'have', 'has', 'had', 'been', 'being', 'were', 'was', 'are',
  'his', 'her', 'she', 'him', 'who', 'whom', 'whose', 'what', 'only', 'just',
  'over', 'under', 'through', 'between', 'must', 'will', 'can', 'not', 'but',
  'out', 'off', 'one', 'two', 'new', 'all', 'own', 'man', 'woman', 'life', 'film',
  'movie', 'story', 'finds', 'takes', 'makes', 'goes', 'comes', 'young', 'old',
]);

function fnv1a(str, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

// Signed multi-probe random projection into Float32Array(dim).
function projectFeature(vec, feature, weight, dim) {
  const probes = 3;
  for (let p = 0; p < probes; p++) {
    const h = fnv1a(`${feature}#${p}`, 2166136261 + p * 1013904223);
    const idx = h % dim;
    const sign = (h >>> 31) === 0 ? 1 : -1;
    vec[idx] += sign * (weight / Math.sqrt(probes));
  }
}

export function tokenizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

export function embedMovieFallback(movie, dim = EMBEDDING_DIM) {
  const vec = new Float32Array(dim);

  for (const g of movie.genres || []) {
    projectFeature(vec, `genre:${g.toLowerCase()}`, 3.2, dim);
  }
  for (const k of movie.keywords || []) {
    const norm = k.toLowerCase().trim();
    projectFeature(vec, `kw:${norm}`, 2.1, dim);
    for (const tok of tokenizeText(norm)) {
      projectFeature(vec, `kwt:${tok}`, 0.9, dim);
    }
  }
  if (movie.decade) projectFeature(vec, `decade:${movie.decade}`, 1.4, dim);
  if (movie.runtimeBucket) projectFeature(vec, `pace:${movie.runtimeBucket}`, 1.1, dim);
  if (movie.language) {
    projectFeature(vec, `lang:${movie.language.toLowerCase()}`, 1.4, dim);
    if (movie.language !== 'en') projectFeature(vec, 'international:true', 1.2, dim);
  }
  for (const d of movie.directors || []) {
    projectFeature(vec, `dir:${d.toLowerCase()}`, 1.8, dim);
  }
  for (const c of (movie.cast || []).slice(0, 4)) {
    projectFeature(vec, `cast:${c.toLowerCase()}`, 0.7, dim);
  }

  const tokens = tokenizeText(`${movie.tagline || ''} ${movie.overview || ''}`);
  for (let i = 0; i < tokens.length; i++) {
    projectFeature(vec, `tok:${tokens[i]}`, 0.75, dim);
    if (i + 1 < tokens.length) {
      projectFeature(vec, `bi:${tokens[i]}_${tokens[i + 1]}`, 0.45, dim);
    }
  }

  // L2-normalize.
  let normSq = 0;
  for (let i = 0; i < dim; i++) normSq += vec[i] * vec[i];
  const invNorm = normSq > 0 ? 1 / Math.sqrt(normSq) : 0;
  for (let i = 0; i < dim; i++) vec[i] *= invNorm;
  return vec;
}

export function computeFallbackEmbeddings(movies, dim = EMBEDDING_DIM) {
  const flat = new Float32Array(movies.length * dim);
  for (let i = 0; i < movies.length; i++) {
    const v = embedMovieFallback(movies[i], dim);
    flat.set(v, i * dim);
  }
  return flat;
}

// --- Artifact I/O (Float32 / Int8 quantization + optional gzip metadata) -----

export function quantizeInt8(vectors) {
  const out = new Int8Array(vectors.length);
  for (let i = 0; i < vectors.length; i++) {
    const clamped = Math.max(-1, Math.min(1, vectors[i]));
    out[i] = Math.round(clamped * 127);
  }
  return out;
}

export function dequantizeInt8(int8Buf, count, dim) {
  const out = new Float32Array(count * dim);
  for (let i = 0; i < count; i++) {
    const off = i * dim;
    let normSq = 0;
    for (let d = 0; d < dim; d++) {
      const val = int8Buf[off + d] / 127;
      out[off + d] = val;
      normSq += val * val;
    }
    const inv = normSq > 1e-12 ? 1 / Math.sqrt(normSq) : 0;
    for (let d = 0; d < dim; d++) out[off + d] *= inv;
  }
  return out;
}

export async function saveCatalogArtifacts(
  metaFile,
  vecFile,
  {
    movies,
    vectors,
    dim = EMBEDDING_DIM,
    model = 'fallback-hash-384',
    region = 'US',
    dtype = 'float32', // 'float32' | 'int8'
    compress = metaFile.endsWith('.gz'),
  }
) {
  await fs.mkdir(path.dirname(metaFile), { recursive: true });
  await fs.mkdir(path.dirname(vecFile), { recursive: true });

  const meta = {
    version: CATALOG_VERSION,
    builtAt: new Date().toISOString(),
    model,
    dim,
    dtype,
    region,
    count: movies.length,
    movies,
  };

  const jsonBytes = Buffer.from(JSON.stringify(meta), 'utf8');
  const metaPayload = compress ? zlib.gzipSync(jsonBytes, { level: 9 }) : jsonBytes;
  const metaTmp = `${metaFile}.tmp`;
  await fs.writeFile(metaTmp, metaPayload);
  await fs.rename(metaTmp, metaFile);

  if (vectors) {
    const expected = movies.length * dim;
    if (vectors.length !== expected) {
      throw new Error(`Vector buffer length mismatch: got ${vectors.length}, expected ${expected}`);
    }
    const typed = dtype === 'int8' ? quantizeInt8(vectors) : vectors;
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const vecTmp = `${vecFile}.tmp`;
    await fs.writeFile(vecTmp, buf);
    await fs.rename(vecTmp, vecFile);
  }
}

async function readMetaBuffer(metaFile) {
  try {
    const buf = await fs.readFile(metaFile);
    return metaFile.endsWith('.gz') ? zlib.gunzipSync(buf) : buf;
  } catch {
    if (!metaFile.endsWith('.gz')) {
      const gzBuf = await fs.readFile(`${metaFile}.gz`);
      return zlib.gunzipSync(gzBuf);
    }
    throw new Error('Metadata file not found');
  }
}

export async function loadCatalogArtifacts(metaFile, vecFile) {
  try {
    const [metaBuf, rawVec] = await Promise.all([readMetaBuffer(metaFile), fs.readFile(vecFile)]);
    const meta = JSON.parse(metaBuf.toString('utf8'));
    if (meta.version !== CATALOG_VERSION || !Array.isArray(meta.movies) || meta.movies.length === 0) {
      return null;
    }
    const dim = meta.dim || EMBEDDING_DIM;
    const count = meta.movies.length;
    const dtype = meta.dtype || 'float32';

    let vectors;
    if (dtype === 'int8') {
      if (rawVec.byteLength !== count * dim) return null;
      const int8 = new Int8Array(rawVec.buffer, rawVec.byteOffset, rawVec.byteLength);
      vectors = dequantizeInt8(int8, count, dim);
    } else {
      const expectedBytes = count * dim * 4;
      if (rawVec.byteLength !== expectedBytes) return null;
      // Copy into an aligned ArrayBuffer so Float32Array view is always safe.
      const ab = new ArrayBuffer(rawVec.byteLength);
      new Uint8Array(ab).set(rawVec);
      vectors = new Float32Array(ab);
    }

    return {
      version: meta.version,
      builtAt: meta.builtAt,
      model: meta.model || 'unknown',
      dim,
      dtype,
      region: meta.region || 'US',
      movies: meta.movies,
      vectors,
    };
  } catch {
    return null;
  }
}
