// Fairness-aware multiplayer consensus engine for MovieMatch v2.
//
// Aggregates N individual player taste vectors into a group ranking using:
//   - 'nash'        (Balanced, default): Nash Social Welfare — product of
//                   (s_i(m) + ε), heavily penalizing any film one player dislikes.
//   - 'egalitarian' (No Vetoes): Max-Min — maximizes the worst-off player's score.
//   - 'wildcard'    (Highest Peak): rewards passionate favorites blended with mean.

import { dotPairFlat, l2Normalize, sharesFranchise, toPublicMovie } from './vectorStore.js';
import { fameWeightForDiscovery, sigmoid } from './preference.js';
import { projectTasteFingerprint } from './axes.js';

export const PLAYER_COLORS = [
  '#E59A4D', // Warm Tungsten
  '#5CC8E6', // Cyan Projector
  '#E05A47', // Crimson Velvet
  '#58D69B', // Emerald Exit
  '#C06CF2', // Midnight Neon
  '#F2D06B', // Marquee Gold
  '#FF8FB1', // Rose Print
  '#8FB8FF', // Cobalt Reel
];

export const CONSENSUS_MODES = {
  NASH: 'nash',
  EGALITARIAN: 'egalitarian',
  WILDCARD: 'wildcard',
};

export const VALID_CONSENSUS_MODES = new Set(Object.values(CONSENSUS_MODES));

const DEFAULT_EPSILON = 0.02;

// Normalizes a single player's raw dot products across candidateIndices into
// comparable utilities s_i(m) in (0, 1) via z-score logistic scaling.
export function normalizePlayerScores(rawDots) {
  const n = rawDots.length;
  const utils = new Float32Array(n);
  if (n === 0) return utils;

  let mean = 0;
  for (let i = 0; i < n; i++) mean += rawDots[i];
  mean /= n;

  let variance = 0;
  for (let i = 0; i < n; i++) {
    const diff = rawDots[i] - mean;
    variance += diff * diff;
  }
  const std = Math.sqrt(variance / n);

  if (std < 1e-6) {
    utils.fill(0.5);
    return utils;
  }

  for (let i = 0; i < n; i++) {
    const z = (rawDots[i] - mean) / std;
    utils[i] = sigmoid(1.35 * z);
  }
  return utils;
}

// Pure aggregation functions over per-player normalized scores s_i in [0, 1].
// Optional `weights` array supports per-player Spotlight / Birthday Pick weighting.
export function scoreNash(playerUtilities, epsilon = DEFAULT_EPSILON, weights = null) {
  const n = playerUtilities.length;
  if (n === 0) return 0;
  let logSum = 0;
  let wSum = 0;
  for (let i = 0; i < n; i++) {
    const w = weights ? weights[i] : 1;
    logSum += w * Math.log(Math.max(0, playerUtilities[i]) + epsilon);
    wSum += w;
  }
  return Math.exp(logSum / Math.max(1e-6, wSum)) - epsilon;
}

export function scoreEgalitarian(playerUtilities, weights = null) {
  const n = playerUtilities.length;
  if (n === 0) return 0;
  let minVal = Infinity;
  let sum = 0;
  let wSum = 0;
  for (let i = 0; i < n; i++) {
    const w = weights ? weights[i] : 1;
    if (playerUtilities[i] < minVal) minVal = playerUtilities[i];
    sum += w * playerUtilities[i];
    wSum += w;
  }
  return minVal + 0.08 * (sum / Math.max(1e-6, wSum));
}

export function scoreWildcard(playerUtilities, weights = null) {
  const n = playerUtilities.length;
  if (n === 0) return 0;
  let maxVal = -Infinity;
  let sum = 0;
  let wSum = 0;
  for (let i = 0; i < n; i++) {
    const w = weights ? weights[i] : 1;
    if (playerUtilities[i] > maxVal) maxVal = playerUtilities[i];
    sum += w * playerUtilities[i];
    wSum += w;
  }
  return 0.65 * maxVal + 0.35 * (sum / Math.max(1e-6, wSum));
}

export function aggregateScores(
  playerUtilities,
  mode = CONSENSUS_MODES.NASH,
  epsilon = DEFAULT_EPSILON,
  weights = null
) {
  switch (mode) {
    case CONSENSUS_MODES.EGALITARIAN:
      return scoreEgalitarian(playerUtilities, weights);
    case CONSENSUS_MODES.WILDCARD:
      return scoreWildcard(playerUtilities, weights);
    case CONSENSUS_MODES.NASH:
    default:
      return scoreNash(playerUtilities, epsilon, weights);
  }
}

// Computes Group Chemistry + Overlaid 6-Axis Taste Fingerprints for N players.
export function computeGroupChemistry(store, players) {
  const active = (players || []).filter((p) => p && p.u);
  if (active.length === 0) {
    return {
      playerFingerprints: [],
      consensusFingerprint: [],
      avgAlignmentPct: 100,
      soulmates: null,
      wildcard: null,
    };
  }

  const unitVecs = active.map((p) => l2Normalize(new Float32Array(p.u)));
  const centroid = new Float32Array(store.dim);
  for (const v of unitVecs) {
    for (let d = 0; d < store.dim; d++) centroid[d] += v[d];
  }
  l2Normalize(centroid);

  const playerFingerprints = active.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    fingerprint: projectTasteFingerprint(p.u, store.axes),
  }));

  const consensusFingerprint = projectTasteFingerprint(centroid, store.axes);

  if (active.length < 2) {
    return {
      playerFingerprints,
      consensusFingerprint,
      avgAlignmentPct: 100,
      soulmates: null,
      wildcard: null,
    };
  }

  const simMatrix = Array.from({ length: active.length }, () => new Float32Array(active.length));
  let bestPair = null;
  let bestPairSim = -Infinity;
  let totalPairs = 0;
  let totalSimPct = 0;

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      let dot = 0;
      for (let d = 0; d < store.dim; d++) dot += unitVecs[i][d] * unitVecs[j][d];
      const pct = Math.min(99, Math.max(18, Math.round(54 + 45 * Math.tanh(dot * 1.45))));
      simMatrix[i][j] = pct;
      simMatrix[j][i] = pct;
      totalSimPct += pct;
      totalPairs++;
      if (pct > bestPairSim) {
        bestPairSim = pct;
        bestPair = {
          names: [active[i].name, active[j].name],
          similarityPct: pct,
        };
      }
    }
  }

  let wildcard = null;
  if (active.length >= 3) {
    let worstIdx = 0;
    let worstAvg = Infinity;
    for (let i = 0; i < active.length; i++) {
      let sum = 0;
      for (let j = 0; j < active.length; j++) {
        if (i !== j) sum += simMatrix[i][j];
      }
      const avg = sum / (active.length - 1);
      if (avg < worstAvg) {
        worstAvg = avg;
        worstIdx = i;
      }
    }
    const fp = playerFingerprints[worstIdx].fingerprint;
    const topLean = [...fp].sort((a, b) => Math.abs(b.value - 50) - Math.abs(a.value - 50))[0];
    wildcard = {
      playerId: active[worstIdx].id,
      name: active[worstIdx].name,
      color: playerFingerprints[worstIdx].color,
      avgAlignmentPct: Math.round(worstAvg),
      signatureLean: topLean && topLean.lean !== 'Balanced' ? topLean.lean : null,
    };
  }

  return {
    playerFingerprints,
    consensusFingerprint,
    avgAlignmentPct: Math.round(totalSimPct / Math.max(1, totalPairs)),
    soulmates: bestPair,
    wildcard,
  };
}

// Computes top-K group consensus recommendations with per-player compatibility bars.
export function computeConsensus(
  store,
  {
    players, // Array<{ id, name, u: Float32Array, votes?, seenIds?, rejectedIds? }>
    candidateIndices,
    excludedIds = new Set(),
    mode = CONSENSUS_MODES.NASH,
    spotlightPlayerId = null,
    boostCounts = null, // Map<movieId, number> from finalist Boost Stars
    discovery = 'balanced',
    k = 3,
    epsilon = DEFAULT_EPSILON,
  }
) {
  const activePlayers = (players || []).filter((p) => p && p.u);
  if (activePlayers.length === 0 || !candidateIndices || candidateIndices.length === 0) {
    return [];
  }

  const { movies, vectors, dim, fameScores } = store;

  // Union of room exclusions + per-player seen/rejected films.
  const allExcluded = new Set(excludedIds);
  const allLosers = new Set();
  for (const p of activePlayers) {
    if (p.seenIds) for (const id of p.seenIds) allExcluded.add(id);
    if (p.rejectedIds) for (const id of p.rejectedIds) allExcluded.add(id);
    for (const v of p.votes || []) {
      if (!v.neither && v.loserId != null) allLosers.add(v.loserId);
    }
  }

  let eligible = candidateIndices.filter((idx) => !allExcluded.has(movies[idx].id));
  if (eligible.length === 0) eligible = [...candidateIndices];

  // Score every eligible film for every player and normalize to [0, 1].
  const perPlayerUtils = activePlayers.map((p) => {
    const raw = store.scoreCandidates(p.u, eligible);
    return normalizePlayerScores(raw);
  });

  const nPlayers = activePlayers.length;
  const scratch = new Array(nPlayers);
  const weights = spotlightPlayerId
    ? activePlayers.map((p) => (p.id === spotlightPlayerId ? 1.6 : 1.0))
    : null;

  const ranked = new Array(eligible.length);
  for (let i = 0; i < eligible.length; i++) {
    const idx = eligible[i];
    let minU = Infinity;
    let sumU = 0;
    for (let p = 0; p < nPlayers; p++) {
      const val = perPlayerUtils[p][i];
      scratch[p] = val;
      if (val < minU) minU = val;
      sumU += val;
    }

    const baseScore = aggregateScores(scratch, mode, epsilon, weights);
    // Acclaim tie-breaker scaled by Discovery Dial + gentle penalty if someone voted against it + finalist boosts.
    const acclaimWeight = fameWeightForDiscovery(discovery) * 0.25;
    const loserPenalty = allLosers.has(movies[idx].id) && eligible.length > k + 5 ? -0.04 : 0;
    const boostBonus = boostCounts ? (boostCounts.get(movies[idx].id) || 0) * 0.09 : 0;
    const rankScore = baseScore + acclaimWeight * fameScores[idx] + loserPenalty + boostBonus;

    ranked[i] = {
      idx,
      eligiblePos: i,
      rankScore,
      groupScore: Math.min(99, Math.max(10, Math.round(Math.max(0, baseScore) * 100))),
      minPlayerScore: Math.min(99, Math.max(1, Math.round(minU * 100))),
      meanPlayerScore: Math.min(99, Math.max(1, Math.round((sumU / nPlayers) * 100))),
    };
  }

  ranked.sort((a, b) => b.rankScore - a.rankScore);

  // Diversity guard so top 3 offer distinct options (no franchise duplicates).
  const chosen = [];
  for (const cand of ranked) {
    if (chosen.length >= k) break;
    const candMovie = movies[cand.idx];
    const sameFranchise = chosen.some((prev) =>
      sharesFranchise(movies[prev.idx], candMovie)
    );
    const tooClose = chosen.some(
      (prev) => dotPairFlat(vectors, prev.idx * dim, cand.idx * dim, dim) > 0.68
    );
    if ((sameFranchise || tooClose) && ranked.length > k + 5) continue;
    chosen.push(cand);
  }
  for (const cand of ranked) {
    if (chosen.length >= k) break;
    if (!chosen.includes(cand)) chosen.push(cand);
  }

  return chosen.map((item) => {
    const movie = movies[item.idx];
    const playerScores = activePlayers.map((p, pIdx) => {
      const uVal = perPlayerUtils[pIdx][item.eligiblePos];
      return {
        playerId: p.id,
        name: p.name,
        matchPct: Math.min(99, Math.max(5, Math.round(uVal * 100))),
        utility: Number(uVal.toFixed(4)),
      };
    });

    const sortedByScore = [...playerScores].sort((a, b) => b.matchPct - a.matchPct);
    const topFan = sortedByScore[0];
    const lowest = sortedByScore[sortedByScore.length - 1];

    const modeSummary =
      mode === CONSENSUS_MODES.EGALITARIAN
        ? `No-veto pick: everyone clears ${lowest.matchPct}%+ compatibility.`
        : mode === CONSENSUS_MODES.WILDCARD
          ? `Peak pick for ${topFan.name} (${topFan.matchPct}%), averaging ${item.meanPlayerScore}% across the room.`
          : nPlayers === 1
            ? `Strongest overall alignment at ${item.groupScore}%.`
            : `Balanced group favorite: ${lowest.matchPct}%–${topFan.matchPct}% compatibility across all ${nPlayers} players.`;

    return {
      movie: toPublicMovie(movie),
      groupScore: item.groupScore,
      minPlayerScore: item.minPlayerScore,
      meanPlayerScore: item.meanPlayerScore,
      playerScores,
      whyItWon: {
        matchPct: item.groupScore,
        matchingTags: [...(movie.genres || []).slice(0, 2), ...(movie.keywords || []).slice(0, 2)],
        pacingFit: [movie.decade, movie.runtime ? `${movie.runtime}m` : movie.runtimeBucket]
          .filter(Boolean)
          .join(' · '),
        influencingVotes: [],
        summary: modeSummary,
      },
    };
  });
}
