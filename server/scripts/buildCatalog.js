// Builds (or rebuilds) the MovieMatch v2 catalog and dense vector artifacts:
//   npm run build-catalog
//
// Options:
//   --target=3500           Target number of TMDB films to fetch (default 3500)
//   --min-votes=250         Minimum TMDB vote_count (default 250)
//   --region=US             Watch-provider region code (default US)
//   --model=<hf-id>         SentenceTransformer model (default all-MiniLM-L6-v2)
//   --from-pool             Convert existing server/data/pool.json instead of fetching TMDB
//   --fallback-embed        Use deterministic pure-JS embeddings (skip Python step)
//   --skip-embed            Only write catalog.meta.json

import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { createTmdbClient } from '../content/tmdbClient.js';
import {
  buildToneHook,
  computeFallbackEmbeddings,
  decadeOf,
  EMBEDDING_DIM,
  fetchCatalogFromTmdb,
  runtimeBucketOf,
  saveCatalogArtifacts,
} from '../content/catalog.js';
import { CATALOG_META_FILE, CATALOG_VEC_FILE, POOL_FILE } from '../content/paths.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const EMBED_SCRIPT = path.join(here, 'embedCatalog.py');

function parseArgs(argv) {
  const opts = {
    target: 3500,
    minVotes: 250,
    region: 'US',
    model: 'sentence-transformers/all-MiniLM-L6-v2',
    fromPool: false,
    fallbackEmbed: false,
    skipEmbed: false,
  };
  for (const arg of argv) {
    if (arg === '--from-pool') opts.fromPool = true;
    else if (arg === '--fallback-embed') opts.fallbackEmbed = true;
    else if (arg === '--skip-embed') opts.skipEmbed = true;
    else if (arg.startsWith('--target=')) opts.target = Number(arg.split('=')[1]) || opts.target;
    else if (arg.startsWith('--min-votes=')) opts.minVotes = Number(arg.split('=')[1]) || opts.minVotes;
    else if (arg.startsWith('--region=')) opts.region = arg.split('=')[1].toUpperCase();
    else if (arg.startsWith('--model=')) opts.model = arg.split('=')[1];
  }
  return opts;
}

async function loadFromLegacyPool(poolFile) {
  const raw = JSON.parse(await fs.readFile(poolFile, 'utf8'));
  return (raw.movies || []).map((m) => ({
    id: m.id,
    title: m.title,
    year: m.year ?? null,
    decade: decadeOf(m.year),
    runtime: m.runtime ?? null,
    runtimeBucket: runtimeBucketOf(m.runtime),
    genres: m.genres ?? [],
    keywords: m.keywords ?? [],
    language: m.language || 'en',
    directors: m.directors ?? [],
    cast: (m.cast ?? []).map((c) => (typeof c === 'string' ? c : c.name)).slice(0, 6),
    overview: m.overview || '',
    toneHook: buildToneHook({ overview: m.overview, genres: m.genres, keywords: m.keywords }),
    voteAverage: m.voteAverage ?? 7.5,
    voteCount: m.voteCount ?? 0,
    popularity: m.popularity ?? 0,
    posterPath: m.posterPath,
    backdropPath: m.backdropPaths?.[0],
    providers: { flatrate: [], free: [], rent: [], buy: [] },
  }));
}

function spawnInherit(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

async function runPythonEmbedder(metaFile, vecFile, model) {
  const candidates = [
    ['uv', ['run', '--script', EMBED_SCRIPT, '--meta', metaFile, '--out', vecFile, '--model', model]],
    ['python3', [EMBED_SCRIPT, '--meta', metaFile, '--out', vecFile, '--model', model]],
  ];
  let lastError;
  for (const [cmd, args] of candidates) {
    try {
      await spawnInherit(cmd, args);
      return true;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Could not invoke embedCatalog.py');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const t0 = Date.now();

  let movies;
  if (opts.fromPool) {
    console.log(`Bootstrapping catalog from legacy pool: ${POOL_FILE}`);
    movies = await loadFromLegacyPool(POOL_FILE);
  } else {
    const client = createTmdbClient();
    if (!client) {
      console.error('Set TMDB_READ_TOKEN (or TMDB_API_KEY) in server/.env first, or pass --from-pool.');
      process.exit(1);
    }
    movies = await fetchCatalogFromTmdb(client, {
      targetCount: opts.target,
      minVoteCount: opts.minVotes,
      region: opts.region,
      log: console.log,
    });
  }

  if (opts.skipEmbed) {
    await saveCatalogArtifacts(CATALOG_META_FILE, CATALOG_VEC_FILE, {
      movies,
      vectors: null,
      dim: EMBEDDING_DIM,
      model: 'unembedded',
      region: opts.region,
    });
    console.log(`Saved ${movies.length} films to ${CATALOG_META_FILE} (skipped embeddings).`);
    return;
  }

  if (opts.fallbackEmbed) {
    const vectors = computeFallbackEmbeddings(movies, EMBEDDING_DIM);
    await saveCatalogArtifacts(CATALOG_META_FILE, CATALOG_VEC_FILE, {
      movies,
      vectors,
      dim: EMBEDDING_DIM,
      model: 'fallback-hash-384',
      region: opts.region,
    });
    console.log(
      `Saved ${movies.length} films + fallback ${EMBEDDING_DIM}-dim vectors in ${((Date.now() - t0) / 1000).toFixed(1)}s.`
    );
    return;
  }

  // Write metadata first, then let Python encode directly to catalog.vec.bin.
  await saveCatalogArtifacts(CATALOG_META_FILE, CATALOG_VEC_FILE, {
    movies,
    vectors: null,
    dim: EMBEDDING_DIM,
    model: opts.model,
    region: opts.region,
  });

  try {
    await runPythonEmbedder(CATALOG_META_FILE, CATALOG_VEC_FILE, opts.model);
  } catch (err) {
    console.warn(`Python embedder unavailable (${err.message}); falling back to deterministic JS embeddings.`);
    const vectors = computeFallbackEmbeddings(movies, EMBEDDING_DIM);
    await saveCatalogArtifacts(CATALOG_META_FILE, CATALOG_VEC_FILE, {
      movies,
      vectors,
      dim: EMBEDDING_DIM,
      model: 'fallback-hash-384',
      region: opts.region,
    });
  }

  console.log(`Catalog build finished in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
