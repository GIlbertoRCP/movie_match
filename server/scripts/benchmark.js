// Offline evaluation harness for MovieMatch v2:
//   npm --prefix server run benchmark [--json]
//
// Measures:
//   1. Solo Convergence: Active Learning (Coarse-to-Fine) vs. Random Pairwise
//      (median rounds to top-10 target neighborhood, Hit@3, oracle similarity %).
//   2. Multiplayer Fairness: Nash Social Welfare vs. Utilitarian Mean vs.
//      Random Swipe Overlap across 2-, 3-, and 4-player rooms (mean utility &
//      worst-off player utility).
//   3. Server Footprint & Latency: startup load time, Float32 buffer MB, and
//      p50 / p95 / p99 filtered dot-product scoring latency on 5,000 films.

import { CATALOG_META_FILE, CATALOG_VEC_FILE } from '../content/paths.js';
import { EMBEDDING_DIM } from '../content/catalog.js';
import { createVectorStore, dotFlat, l2Normalize, loadVectorStore } from '../engine/vectorStore.js';
import {
  applyPairwiseUpdate,
  createCalibrationSession,
  recommendTopK,
  recordVote,
} from '../engine/preference.js';
import {
  computeConsensus,
  CONSENSUS_MODES,
  normalizePlayerScores,
} from '../engine/consensus.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function buildSyntheticStore(numFilms = 5000, dim = EMBEDDING_DIM, latentDim = 10) {
  const rng = mulberry32(2026);
  const basis = Array.from({ length: latentDim }, () => {
    const b = new Float32Array(dim);
    for (let d = 0; d < dim; d++) b[d] = rng() * 2 - 1;
    return l2Normalize(b);
  });
  const genres = [
    'Thriller', 'Comedy', 'Science Fiction', 'Romance', 'Horror',
    'Animation', 'Drama', 'Action', 'Mystery', 'Fantasy',
  ];
  const movies = new Array(numFilms);
  const vectors = new Float32Array(numFilms * dim);

  for (let i = 0; i < numFilms; i++) {
    const primary = i % latentDim;
    const secondary = (i * 3 + 1) % latentDim;
    const v = new Float32Array(dim);
    for (let k = 0; k < latentDim; k++) {
      const w = k === primary ? 1.45 : k === secondary ? 0.65 : (rng() * 2 - 1) * 0.4;
      for (let d = 0; d < dim; d++) v[d] += w * basis[k][d];
    }
    l2Normalize(v);
    vectors.set(v, i * dim);

    movies[i] = {
      id: 100_000 + i,
      title: `BenchFilm ${i}`,
      year: 1975 + (i % 50),
      decade: `${1970 + Math.floor(((1975 + (i % 50)) - 1970) / 10) * 10}s`,
      runtime: 88 + (i % 75),
      runtimeBucket: 'Crisp (95–118m)',
      genres: [genres[primary], genres[secondary]],
      keywords: [genres[primary].toLowerCase()],
      language: i % 5 === 0 ? 'ko' : 'en',
      directors: [`Director ${i % 200}`],
      cast: [`Actor ${i % 400}`],
      overview: `A ${genres[primary]} story.`,
      toneHook: `A ${genres[primary]} pick.`,
      voteAverage: 7.5,
      voteCount: 2500,
      popularity: 50,
      posterPath: '/bench.jpg',
      providers: { flatrate: [8, 1899], free: [], rent: [9], buy: [] },
    };
  }
  return { store: createVectorStore({ movies, vectors, dim, model: 'synthetic-384' }), basis };
}

function benchmarkLatency(store, iterations = 300) {
  const rng = mulberry32(77);
  const query = new Float32Array(store.dim);
  for (let d = 0; d < store.dim; d++) query[d] = rng() * 2 - 1;
  l2Normalize(query);

  const filter = { providers: [8], maxRuntime: 145 };
  // Warm up JIT.
  for (let i = 0; i < 20; i++) {
    const idx = store.filterIndices(filter);
    store.scoreCandidates(query, idx);
  }

  const samples = [];
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    const idx = store.filterIndices(filter);
    store.scoreCandidates(query, idx);
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);

  return {
    catalogSize: store.count,
    dim: store.dim,
    vectorBufferMb: Number((store.vectors.byteLength / (1024 * 1024)).toFixed(2)),
    p50Ms: Number(percentile(samples, 50).toFixed(3)),
    p95Ms: Number(percentile(samples, 95).toFixed(3)),
    p99Ms: Number(percentile(samples, 99).toFixed(3)),
  };
}

function benchmarkSoloConvergence(store, numUsers = 80, maxRounds = 7) {
  const rng = mulberry32(42);
  const allIndices = store.movies.map((_, i) => i);

  const activeRoundsToTop10 = [];
  const randomRoundsToTop10 = [];
  let activeHit6 = 0;
  let randomHit6 = 0;
  let activeOracleRatio = 0;
  let randomOracleRatio = 0;

  for (let uIdx = 0; uIdx < numUsers; uIdx++) {
    // Target user profile: blend of 2 randomly sampled catalog films (realistic nuanced taste).
    const seedA = Math.floor(rng() * store.count);
    const seedB = Math.floor(rng() * store.count);
    const target = new Float32Array(store.dim);
    const vA = store.getVector(seedA);
    const vB = store.getVector(seedB);
    for (let d = 0; d < store.dim; d++) target[d] = 0.72 * vA[d] + 0.28 * vB[d];
    l2Normalize(target);

    const trueScores = store.scoreCandidates(target, allIndices);
    const sortedTrue = allIndices
      .map((idx, i) => ({ id: store.movies[idx].id, s: trueScores[i] }))
      .sort((a, b) => b.s - a.s);
    const oracleSim = sortedTrue[0].s;
    const top10 = new Set(sortedTrue.slice(0, 10).map((x) => x.id));

    // Active learning session
    const activeSess = createCalibrationSession(store, {
      totalRounds: maxRounds,
      random: mulberry32(1000 + uIdx),
    });
    let activeFirstHit = maxRounds + 1;
    let rNum = 0;
    while (!activeSess.done) {
      rNum++;
      const [a, b] = activeSess.currentPair;
      const [win, lose] =
        dotFlat(store.vectors, a * store.dim, target, store.dim) >=
        dotFlat(store.vectors, b * store.dim, target, store.dim)
          ? [a, b]
          : [b, a];
      recordVote(store, activeSess, {
        winnerId: store.movies[win].id,
        loserId: store.movies[lose].id,
      });
      const recs = recommendTopK(store, activeSess, 3);
      if (activeFirstHit > maxRounds && recs.some((r) => top10.has(r.movie.id))) {
        activeFirstHit = rNum;
      }
      if (rNum === 6) {
        if (recs.some((r) => top10.has(r.movie.id))) activeHit6++;
        activeOracleRatio +=
          dotFlat(store.vectors, store.getIndexById(recs[0].movie.id) * store.dim, target, store.dim) /
          oracleSim;
      }
    }
    activeRoundsToTop10.push(activeFirstHit);

    // Random pairwise baseline
    const rRng = mulberry32(9000 + uIdx);
    const rU = new Float32Array(store.dim);
    let randFirstHit = maxRounds + 1;
    for (let r = 1; r <= maxRounds; r++) {
      const a = Math.floor(rRng() * store.count);
      const b = (a + 1 + Math.floor(rRng() * (store.count - 1))) % store.count;
      const [win, lose] =
        dotFlat(store.vectors, a * store.dim, target, store.dim) >=
        dotFlat(store.vectors, b * store.dim, target, store.dim)
          ? [a, b]
          : [b, a];
      applyPairwiseUpdate(rU, store.getVector(win), store.getVector(lose), { outcome: 'A' });
      const recs = recommendTopK(
        store,
        { ...activeSess, u: rU, votes: [], seenIds: new Set(), rejectedIds: new Set() },
        3
      );
      if (randFirstHit > maxRounds && recs.some((rec) => top10.has(rec.movie.id))) {
        randFirstHit = r;
      }
      if (r === 6) {
        if (recs.some((rec) => top10.has(rec.movie.id))) randomHit6++;
        randomOracleRatio +=
          dotFlat(store.vectors, store.getIndexById(recs[0].movie.id) * store.dim, target, store.dim) /
          oracleSim;
      }
    }
    randomRoundsToTop10.push(randFirstHit);
  }

  return {
    usersEvaluated: numUsers,
    active: {
      medianRoundsToTop10: median(activeRoundsToTop10),
      top10HitAt6Pct: Number(((activeHit6 / numUsers) * 100).toFixed(1)),
      oracleSimilarityAt6Pct: Number(((activeOracleRatio / numUsers) * 100).toFixed(1)),
    },
    random: {
      medianRoundsToTop10: median(randomRoundsToTop10),
      top10HitAt6Pct: Number(((randomHit6 / numUsers) * 100).toFixed(1)),
      oracleSimilarityAt6Pct: Number(((randomOracleRatio / numUsers) * 100).toFixed(1)),
    },
  };
}

function benchmarkConsensusFairness(store, groupSizes = [2, 3, 4], trialsPerSize = 40) {
  const rng = mulberry32(31415);
  const allIndices = store.movies.map((_, i) => i);
  const results = {};

  for (const n of groupSizes) {
    const agg = {
      nash: { mean: 0, min: 0 },
      mean: { mean: 0, min: 0 },
      swipe: { mean: 0, min: 0 },
    };

    for (let t = 0; t < trialsPerSize; t++) {
      // Sample N distinct taste vectors (realistic differing preferences).
      const players = Array.from({ length: n }, (_, p) => {
        const seed = Math.floor(rng() * store.count);
        const u = new Float32Array(store.getVector(seed));
        return { id: `p${p}`, name: `P${p}`, u };
      });

      const perPlayerUtils = players.map((p) =>
        normalizePlayerScores(store.scoreCandidates(p.u, allIndices))
      );

      // 1. Nash Social Welfare pick
      const nashPicks = computeConsensus(store, {
        players,
        candidateIndices: allIndices,
        mode: CONSENSUS_MODES.NASH,
        k: 1,
      });
      const nashIdx = store.getIndexById(nashPicks[0].movie.id);
      const nashUtils = perPlayerUtils.map((u) => u[nashIdx]);
      agg.nash.mean += nashUtils.reduce((a, b) => a + b, 0) / n;
      agg.nash.min += Math.min(...nashUtils);

      // 2. Simple Mean (Utilitarian) pick
      let bestMeanIdx = 0;
      let bestMeanVal = -1;
      for (let i = 0; i < allIndices.length; i++) {
        let sum = 0;
        for (let p = 0; p < n; p++) sum += perPlayerUtils[p][i];
        if (sum > bestMeanVal) {
          bestMeanVal = sum;
          bestMeanIdx = i;
        }
      }
      const meanUtils = perPlayerUtils.map((u) => u[bestMeanIdx]);
      agg.mean.mean += meanUtils.reduce((a, b) => a + b, 0) / n;
      agg.mean.min += Math.min(...meanUtils);

      // 3. Random Swipe Overlap baseline (first film in 40 random cards liked by all >= 0.55)
      let swipeIdx = Math.floor(rng() * allIndices.length);
      for (let card = 0; card < 40; card++) {
        const c = Math.floor(rng() * allIndices.length);
        if (perPlayerUtils.every((u) => u[c] >= 0.55)) {
          swipeIdx = c;
          break;
        }
      }
      const swipeUtils = perPlayerUtils.map((u) => u[swipeIdx]);
      agg.swipe.mean += swipeUtils.reduce((a, b) => a + b, 0) / n;
      agg.swipe.min += Math.min(...swipeUtils);
    }

    const fmt = (bucket) => ({
      avgSatisfactionPct: Number(((bucket.mean / trialsPerSize) * 100).toFixed(1)),
      worstOffPlayerPct: Number(((bucket.min / trialsPerSize) * 100).toFixed(1)),
    });

    results[`${n}p`] = {
      nash: fmt(agg.nash),
      simpleMean: fmt(agg.mean),
      randomSwipe: fmt(agg.swipe),
    };
  }
  return results;
}

async function main() {
  const asJson = process.argv.includes('--json');

  const tBoot = performance.now();
  const liveStore = await loadVectorStore({
    metaFile: CATALOG_META_FILE,
    vecFile: CATALOG_VEC_FILE,
    logger: { info: () => {} },
  });
  const bootMs = Number((performance.now() - tBoot).toFixed(2));

  // Use live catalog if >= 500 films, otherwise also run a 5,000-film scale benchmark.
  const evalStore = liveStore.count >= 500 ? liveStore : buildSyntheticStore(500, 128, 8).store;
  const scaleStore = liveStore.count >= 3000 ? liveStore : buildSyntheticStore(5000, EMBEDDING_DIM, 10).store;

  const latency = benchmarkLatency(scaleStore);
  const solo = benchmarkSoloConvergence(evalStore, 80, 7);
  const consensus = benchmarkConsensusFairness(evalStore, [2, 3, 4], 40);
  const rssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));

  const report = {
    liveCatalog: {
      count: liveStore.count,
      dim: liveStore.dim,
      model: liveStore.model,
      bootMs,
      rssMb,
    },
    latency5k: latency,
    soloConvergence: solo,
    consensusFairness: consensus,
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('# MovieMatch v2 Benchmark Summary\n');
  console.log(`- **Live catalog loaded:** ${liveStore.count} films (${liveStore.dim}d, \`${liveStore.model}\`) in **${bootMs} ms** (RSS: ${rssMb} MB)`);
  console.log(`- **Filtered scoring latency (${latency.catalogSize.toLocaleString()} films × ${latency.dim}d, ${latency.vectorBufferMb} MB Float32Array):** p50 **${latency.p50Ms} ms** · p95 **${latency.p95Ms} ms** · p99 **${latency.p99Ms} ms**\n`);

  console.log('## Solo Convergence (Active Learning vs. Random Pairs, 6 Rounds)\n');
  console.log('| Strategy | Median Rounds to Top-10 | Top-10 Hit@3 (R6) | % of Oracle Similarity (R6) |');
  console.log('|---|---:|---:|---:|');
  console.log(`| Active Learning (Coarse → Fine) | ${solo.active.medianRoundsToTop10} | ${solo.active.top10HitAt6Pct}% | ${solo.active.oracleSimilarityAt6Pct}% |`);
  console.log(`| Random Pairwise Baseline | ${solo.random.medianRoundsToTop10} | ${solo.random.top10HitAt6Pct}% | ${solo.random.oracleSimilarityAt6Pct}% |\n`);

  console.log('## Multiplayer Consensus Fairness (Nash Social Welfare vs. Baselines)\n');
  console.log('| Group Size | Strategy | Avg Satisfaction | Worst-Off Player Utility |');
  console.log('|---|---|---:|---:|');
  for (const [size, data] of Object.entries(consensus)) {
    console.log(`| ${size} | Nash Social Welfare (Balanced) | ${data.nash.avgSatisfactionPct}% | **${data.nash.worstOffPlayerPct}%** |`);
    console.log(`| ${size} | Utilitarian Mean | ${data.simpleMean.avgSatisfactionPct}% | ${data.simpleMean.worstOffPlayerPct}% |`);
    console.log(`| ${size} | Random 40-Card Swipe Overlap | ${data.randomSwipe.avgSatisfactionPct}% | ${data.randomSwipe.worstOffPlayerPct}% |`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
