// Online active-learning preference engine for MovieMatch v2.
//
// Represents each user session as a continuous preference vector u in R^d
// updated via regularized Bradley-Terry / logistic gradient steps from fast
// pairwise ("This or That") votes, paired with Coarse-to-Fine active pair
// selection and explainable feature/vote attribution.

import { dotPairFlat, l2Normalize, sharesFranchise, toPublicMovie } from './vectorStore.js';
import { projectTasteFingerprint } from './axes.js';

export const DEFAULT_TOTAL_ROUNDS = 6;
export const MIN_ROUNDS = 5;
export const MAX_ROUNDS = 10;

export const DISCOVERY_MODES = Object.freeze({
  POPULAR: 'popular',
  BALANCED: 'balanced',
  DEEP_CUTS: 'deep_cuts',
});

const DISCOVERY_FAME_WEIGHT = {
  popular: 0.24,
  balanced: 0.14,
  deep_cuts: 0.02,
};

export function fameWeightForDiscovery(mode) {
  return DISCOVERY_FAME_WEIGHT[mode] ?? DISCOVERY_FAME_WEIGHT.balanced;
}

export const DEFAULT_HYPERPARAMS = {
  eta: 1.25, // Bradley-Terry logistic step size
  lambda: 0.04, // L2 weight decay regularization
  neitherEta: 0.25, // negative pull away from both films on "Neither"
  coarseRounds: 3, // Rounds 1..3: coarse orthogonal splits; 4..N: fine boundary
  priorNorm: 0.25, // gentle initial centroid norm
  moodPriorNorm: 0.65, // stronger prior when user chooses an explicit mood preset
  laplacePriorPrecision: 1.0, // isotropic prior precision for diagonal Laplace covariance
};

export function sigmoid(x) {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

function binaryEntropy(p) {
  const q = Math.min(1 - 1e-7, Math.max(1e-7, p));
  return -(q * Math.log2(q) + (1 - q) * Math.log2(1 - q));
}

// Diagonal Laplace posterior variance σ_d^2 = 1 / (λ_0 + Σ_t p_t (1 - p_t) Δ_{t,d}^2)
// under the Bradley-Terry logistic likelihood. Runs in <0.05ms for <=7 votes.
export function computePosteriorVariance(store, session) {
  const { vectors, dim } = store;
  const precision = new Float32Array(dim);
  precision.fill(session.params?.laplacePriorPrecision ?? DEFAULT_HYPERPARAMS.laplacePriorPrecision);

  for (const v of session.votes || []) {
    if (v.neither) continue;
    const idxA = store.getIndexById(v.filmAId);
    const idxB = store.getIndexById(v.filmBId);
    if (idxA < 0 || idxB < 0) continue;
    const offA = idxA * dim;
    const offB = idxB * dim;
    let margin = 0;
    for (let d = 0; d < dim; d++) {
      margin += session.u[d] * (vectors[offA + d] - vectors[offB + d]);
    }
    const p = sigmoid(margin);
    const fisherW = p * (1 - p);
    for (let d = 0; d < dim; d++) {
      const diff = vectors[offA + d] - vectors[offB + d];
      precision[d] += fisherW * diff * diff;
    }
  }

  const variance = new Float32Array(dim);
  for (let d = 0; d < dim; d++) variance[d] = 1 / precision[d];
  return variance;
}

// Closed-form Houlsby (2011) logistic BALD expected information gain for pair (A, B).
const BALD_C = Math.sqrt((Math.PI * Math.LN2) / 2);
export function expectedInfoGainBALD(margin, varianceDelta) {
  const denomMean = Math.sqrt(1 + (Math.PI / 8) * varianceDelta);
  const pMean = sigmoid(margin / denomMean);
  const hPredictive = binaryEntropy(pMean);

  const denomCond = Math.sqrt(1 + BALD_C * BALD_C * varianceDelta);
  const expectedConditionalH =
    (1 / denomCond) * Math.exp(-(margin * margin) / (2 * (1 + BALD_C * BALD_C * varianceDelta)));
  return Math.max(0, hPredictive - expectedConditionalH);
}

// Initializes u at the centroid of the filtered candidate pool, optionally
// steered by a mood preset, a loved seed film, or past diary favorites.
export function initPreferenceVector(
  store,
  candidateIndices,
  {
    moodPreset = null,
    seedMovieId = null,
    likedHistoryIds = [],
    priorNorm = DEFAULT_HYPERPARAMS.priorNorm,
    moodPriorNorm = DEFAULT_HYPERPARAMS.moodPriorNorm,
  } = {}
) {
  const { vectors, dim } = store;
  const u = new Float32Array(dim);

  if (candidateIndices.length > 0) {
    for (let k = 0; k < candidateIndices.length; k++) {
      const off = candidateIndices[k] * dim;
      for (let d = 0; d < dim; d++) u[d] += vectors[off + d];
    }
    l2Normalize(u);
  }

  const seedVec = seedMovieId != null ? store.getVectorById(seedMovieId) : null;
  const moodVec = moodPreset ? store.getMoodVector(moodPreset) : null;

  // Optional gentle personal prior from films the user loved in their Screening Room diary.
  let diaryVec = null;
  if (Array.isArray(likedHistoryIds) && likedHistoryIds.length > 0) {
    const tmp = new Float32Array(dim);
    let hits = 0;
    for (const id of likedHistoryIds.slice(0, 12)) {
      const v = store.getVectorById(id);
      if (v) {
        for (let d = 0; d < dim; d++) tmp[d] += v[d];
        hits++;
      }
    }
    if (hits > 0) {
      l2Normalize(tmp);
      diaryVec = tmp;
    }
  }

  if (seedVec) {
    for (let d = 0; d < dim; d++) {
      u[d] = 0.82 * seedVec[d] + (moodVec ? 0.12 * moodVec[d] : 0) + 0.06 * u[d];
    }
    l2Normalize(u);
    for (let d = 0; d < dim; d++) u[d] *= 0.85;
  } else if (moodVec) {
    for (let d = 0; d < dim; d++) {
      u[d] = 0.78 * moodVec[d] + (diaryVec ? 0.1 * diaryVec[d] : 0) + 0.12 * u[d];
    }
    l2Normalize(u);
    for (let d = 0; d < dim; d++) u[d] *= moodPriorNorm;
  } else if (diaryVec) {
    for (let d = 0; d < dim; d++) {
      u[d] = 0.65 * diaryVec[d] + 0.35 * u[d];
    }
    l2Normalize(u);
    for (let d = 0; d < dim; d++) u[d] *= priorNorm * 1.4;
  } else {
    for (let d = 0; d < dim; d++) u[d] *= priorNorm;
  }

  return u;
}

// Regularized Bradley-Terry / logistic gradient update (mutates and returns u).
//
//   Winner A over B: Δ = v_A - v_B
//     u <- u + η * (1 - σ(u^T Δ)) * Δ - λ * u
//
//   Neither:
//     u <- u - η_neg * (v_A + v_B) - λ * u
export function applyPairwiseUpdate(
  u,
  vecA,
  vecB,
  {
    outcome, // 'A' | 'B' | 'neither'
    eta = DEFAULT_HYPERPARAMS.eta,
    lambda = DEFAULT_HYPERPARAMS.lambda,
    neitherEta = DEFAULT_HYPERPARAMS.neitherEta,
  }
) {
  const dim = u.length;
  const decay = 1 - lambda;

  if (outcome === 'neither') {
    for (let d = 0; d < dim; d++) {
      u[d] = u[d] * decay - neitherEta * (vecA[d] + vecB[d]);
    }
    return u;
  }

  const win = outcome === 'A' ? vecA : vecB;
  const lose = outcome === 'A' ? vecB : vecA;

  let margin = 0;
  for (let d = 0; d < dim; d++) {
    margin += u[d] * (win[d] - lose[d]);
  }
  const gradScale = eta * (1 - sigmoid(margin));

  for (let d = 0; d < dim; d++) {
    u[d] = u[d] * decay + gradScale * (win[d] - lose[d]);
  }
  return u;
}

// Creates an active-learning solo calibration session.
export function createCalibrationSession(
  store,
  {
    filter = {},
    moodPreset = null,
    seedMovieId = null,
    likedHistoryIds = [],
    totalRounds = DEFAULT_TOTAL_ROUNDS,
    seenIds = [],
    rejectedIds = [],
    random = Math.random,
    hyperparams = {},
  } = {}
) {
  const clampedRounds = Math.min(
    MAX_ROUNDS,
    Math.max(MIN_ROUNDS, Math.floor(Number(totalRounds)) || DEFAULT_TOTAL_ROUNDS)
  );
  const params = {
    ...DEFAULT_HYPERPARAMS,
    coarseRounds: clampedRounds >= 9 ? 4 : DEFAULT_HYPERPARAMS.coarseRounds,
    ...hyperparams,
  };
  const effectiveFilter = {
    ...filter,
    internationalOnly: filter.internationalOnly || moodPreset === 'international',
  };

  const seenSet = new Set(seenIds.map(Number));
  if (seedMovieId != null && Number.isFinite(Number(seedMovieId))) {
    seenSet.add(Number(seedMovieId));
  }
  const rejectedSet = new Set(rejectedIds.map(Number));
  const excluded = new Set([...seenSet, ...rejectedSet]);

  let candidateIndices = store.filterIndices(effectiveFilter, excluded);
  let relaxedFilter = false;

  // Adapt round count down gracefully for small watchlists (e.g. 6-movie backlog -> 3-5 rounds).
  const maxFeasibleRounds = Math.max(1, Math.floor(candidateIndices.length / 2));
  const rounds = Math.min(clampedRounds, maxFeasibleRounds);

  const u0 = initPreferenceVector(store, candidateIndices, {
    moodPreset,
    seedMovieId,
    likedHistoryIds,
    priorNorm: params.priorNorm,
    moodPriorNorm: params.moodPriorNorm,
  });

  const session = {
    filter: effectiveFilter,
    moodPreset,
    seedMovieId: seedMovieId != null ? Number(seedMovieId) : null,
    relaxedFilter,
    totalRounds: rounds,
    round: 1,
    candidateIndices,
    u0,
    u: new Float32Array(u0),
    votes: [], // { round, filmAId, filmBId, winnerId, loserId, neither }
    steerHistory: [], // { axisId, label }
    seenIds: seenSet,
    rejectedIds: rejectedSet,
    shownIds: new Set(),
    probedGenres: new Set(),
    currentPair: null, // [indexA, indexB]
    done: candidateIndices.length < 2,
    params,
    random,
  };

  if (!session.done) {
    session.currentPair = selectNextPair(store, session);
    if (!session.currentPair) session.done = true;
  }

  return session;
}

// Active pair selection:
//   Rounds 1..3 (Coarse Split): pick two recognizable, high-contrast films near
//     the top of the candidate distribution with low cosine similarity (v_A^T v_B ~ 0)
//     and fresh genre coverage to slice taste space rapidly.
//   Rounds 4..N (Fine Boundary): pick two strong top candidates whose predicted
//     scores are nearly tied (|u^T v_A - u^T v_B| small) to resolve the final trade-off.
export function selectNextPair(store, session) {
  const { movies, vectors, dim, fameScores } = store;
  const { u, candidateIndices, shownIds, seenIds, rejectedIds, probedGenres, round, params, random } =
    session;

  const isEligible = (idx, allowShown = false) => {
    const id = movies[idx].id;
    if (seenIds.has(id) || rejectedIds.has(id)) return false;
    if (session.seedMovieId && id === session.seedMovieId) return false;
    if (!allowShown && shownIds.has(id)) return false;
    return true;
  };

  let eligible = candidateIndices.filter((idx) => isEligible(idx, false));
  if (eligible.length > 24 && shownIds.size > 0) {
    const shownTitles = [...shownIds]
      .map((id) => store.getMovieById(id)?.title)
      .filter(Boolean);
    const freshFranchise = eligible.filter(
      (idx) => !shownTitles.some((t) => sharesFranchise(t, movies[idx].title))
    );
    if (freshFranchise.length >= 10) eligible = freshFranchise;
  }
  if (eligible.length < 2) {
    // Tiny watchlist fallback: allow reusing previously shown (un-rejected) films.
    eligible = candidateIndices.filter((idx) => isEligible(idx, true));
  }
  if (eligible.length < 2) return null;

  const scores = store.scoreCandidates(u, eligible);
  const isCoarse = round <= params.coarseRounds;

  // Build ranked candidate entries.
  const ranked = new Array(eligible.length);
  for (let i = 0; i < eligible.length; i++) {
    const idx = eligible[i];
    const pred = scores[i];
    const fame = fameScores[idx];
    // Early rounds blend fame so anchors are recognizable; late rounds trust u^T v_i.
    const rankScore = isCoarse
      ? round === 1 && !session.moodPreset
        ? fame + 0.15 * pred
        : pred + 0.35 * fame
      : pred + 0.06 * fame;
    ranked[i] = { idx, pred, fame, rankScore };
  }
  ranked.sort((a, b) => b.rankScore - a.rankScore);

  let bestPair = null;

  if (isCoarse) {
    // Scale coarse pool with catalog size (up to 350 recognizable films) so
    // Round 1-3 contrasts cover diverse genres/vibes beyond just top-80 blockbusters.
    const topPool = ranked.slice(0, Math.min(350, ranked.length));
    const shownIndices = [];
    for (const id of shownIds) {
      const sIdx = store.getIndexById(id);
      if (sIdx >= 0) shownIndices.push(sIdx);
    }

    const maxSimToShown = (idx) => {
      if (shownIndices.length === 0) return 0;
      let maxSim = -1;
      const off = idx * dim;
      for (let s = 0; s < shownIndices.length; s++) {
        const sim = dotPairFlat(vectors, off, shownIndices[s] * dim, dim);
        if (sim > maxSim) maxSim = sim;
      }
      return maxSim;
    };

    // Anchor A: strong, recognizable candidate that explores a fresh direction
    // (penalize films too close to already-shown anchors so Rounds 1-3 slice orthogonal axes).
    const anchorCandidates = topPool.slice(0, Math.min(80, topPool.length));
    let bestAnchor = anchorCandidates[0];
    let bestAnchorScore = -Infinity;
    for (const c of anchorCandidates) {
      const m = movies[c.idx];
      const freshGenres = (m.genres || []).filter((g) => !probedGenres.has(g)).length;
      const novelty = 1 - Math.max(0, maxSimToShown(c.idx));
      const val =
        c.rankScore +
        (round > 1 ? 0.95 * novelty : 0) +
        0.15 * freshGenres +
        random() * 0.04;
      if (val > bestAnchorScore) {
        bestAnchorScore = val;
        bestAnchor = c;
      }
    }

    // Contrast B: maximally opposite cosine similarity to A and fresh relative to
    // previously shown films, distinct primary genre, while staying recognizable.
    const aGenres = new Set(movies[bestAnchor.idx].genres || []);
    let bestB = null;
    let bestBScore = -Infinity;
    const offA = bestAnchor.idx * dim;

    for (const c of topPool) {
      if (c.idx === bestAnchor.idx) continue;
      const cos = dotPairFlat(vectors, offA, c.idx * dim, dim);
      const bGenres = movies[c.idx].genres || [];
      const genreOverlap = bGenres.filter((g) => aGenres.has(g)).length;
      const freshGenres = bGenres.filter((g) => !probedGenres.has(g)).length;
      const contrast = 1 - cos;
      const novelty = 1 - Math.max(0, maxSimToShown(c.idx));
      const score =
        1.75 * contrast +
        0.4 * c.rankScore +
        (round > 1 ? 0.65 * novelty : 0) -
        0.25 * genreOverlap +
        0.1 * freshGenres +
        random() * 0.03;
      if (score > bestBScore) {
        bestBScore = score;
        bestB = c;
      }
    }
    if (bestB) bestPair = [bestAnchor.idx, bestB.idx];
  } else {
    // Fine Boundary (Rounds 4..N): Laplace-BALD Information-Gain pair selection.
    // Pick two strong top contenders maximizing Bayesian Active Learning by
    // Disagreement (BALD) expected information gain + high mean quality so every
    // fine vote cuts the remaining posterior taste cone right down the middle.
    const topPool = ranked.slice(0, Math.min(60, ranked.length));
    const postVar = computePosteriorVariance(store, session);

    let bestUtility = -Infinity;

    for (let i = 0; i < topPool.length; i++) {
      const a = topPool[i];
      const offA = a.idx * dim;
      for (let j = i + 1; j < topPool.length; j++) {
        const b = topPool[j];
        const offB = b.idx * dim;
        const cos = dotPairFlat(vectors, offA, offB, dim);
        if (cos > 0.88 && topPool.length > 4) continue;

        let varDelta = 0;
        for (let k = 0; k < dim; k++) {
          const diff = vectors[offA + k] - vectors[offB + k];
          varDelta += postVar[k] * diff * diff;
        }
        const margin = a.pred - b.pred;
        const bald = expectedInfoGainBALD(margin, varDelta);
        const meanPred = 0.5 * (a.pred + b.pred);
        const contrast = 1 - cos;

        const utility =
          0.95 * meanPred +
          2.6 * bald +
          0.35 * contrast +
          random() * 0.015;
        if (utility > bestUtility) {
          bestUtility = utility;
          bestPair = [a.idx, b.idx];
        }
      }
    }
  }

  if (!bestPair) bestPair = [ranked[0].idx, ranked[1].idx];

  // Randomly swap left/right presentation to prevent position bias.
  if (random() < 0.5) bestPair = [bestPair[1], bestPair[0]];

  for (const idx of bestPair) {
    shownIds.add(movies[idx].id);
    for (const g of movies[idx].genres || []) probedGenres.add(g);
  }
  return bestPair;
}

// Recomputes session.u cleanly from session.u0 + session.votes via regularized
// Bradley-Terry passes (~0.04ms for <=7 votes).
function recomputePreferenceVector(store, session) {
  const base = session.u0 ? new Float32Array(session.u0) : new Float32Array(store.dim);
  if (session.votes.length === 0) {
    session.u = base;
    return session.u;
  }
  const epochs = session.votes.length === 1 ? 1 : 8;
  const etaScale = session.votes.length === 1 ? 1 : 0.6;
  const neitherScale = session.votes.length === 1 ? 1 : 0.5;

  for (let epoch = 0; epoch < epochs; epoch++) {
    for (const v of session.votes) {
      const vA = store.getVectorById(v.filmAId);
      const vB = store.getVectorById(v.filmBId);
      if (!vA || !vB) continue;
      applyPairwiseUpdate(base, vA, vB, {
        outcome: v.neither ? 'neither' : 'A',
        eta: session.params.eta * etaScale,
        lambda: session.params.lambda,
        neitherEta: session.params.neitherEta * neitherScale,
      });
    }
  }
  session.u = base;
  return session.u;
}

// Records a pairwise vote, updates u, and advances to the next pair or final results.
export function recordVote(store, session, { winnerId = null, loserId = null, neither = false }) {
  if (session.done) return session;

  let idxA;
  let idxB;
  let outcome;

  if (neither) {
    if (winnerId != null && loserId != null) {
      idxA = store.getIndexById(winnerId);
      idxB = store.getIndexById(loserId);
    } else if (session.currentPair) {
      [idxA, idxB] = session.currentPair;
    } else {
      throw new Error('Missing pair for neither vote');
    }
    outcome = 'neither';
    if (idxA >= 0) session.rejectedIds.add(store.movies[idxA].id);
    if (idxB >= 0) session.rejectedIds.add(store.movies[idxB].id);
  } else {
    idxA = store.getIndexById(winnerId);
    idxB = store.getIndexById(loserId);
    if (idxA < 0 || idxB < 0) throw new Error('Invalid movie IDs in vote');
    outcome = 'A';
  }

  const vecA = store.getVector(idxA);
  const vecB = store.getVector(idxB);
  applyPairwiseUpdate(session.u, vecA, vecB, {
    outcome,
    eta: session.params.eta,
    lambda: session.params.lambda,
    neitherEta: session.params.neitherEta,
  });

  session.votes.push({
    round: session.round,
    filmAId: store.movies[idxA].id,
    filmBId: store.movies[idxB].id,
    winnerId: neither ? null : store.movies[idxA].id,
    loserId: neither ? null : store.movies[idxB].id,
    neither: Boolean(neither),
  });

  if (session.votes.length > 1 && session.u0) {
    recomputePreferenceVector(store, session);
  }

  if (session.round >= session.totalRounds) {
    session.done = true;
    session.currentPair = null;
  } else {
    session.round += 1;
    session.currentPair = selectNextPair(store, session);
    if (!session.currentPair) session.done = true;
  }

  return session;
}

// Steps back one pairwise vote, restoring the previous pair and recomputing u
// cleanly from u0 + remaining votes.
export function undoLastVote(store, session) {
  if (!session.votes || session.votes.length === 0) return false;
  const last = session.votes.pop();

  if (last.neither) {
    session.rejectedIds.delete(last.filmAId);
    session.rejectedIds.delete(last.filmBId);
  }

  // Drop the unused next pair from shownIds so it can be re-selected later.
  if (session.currentPair) {
    for (const idx of session.currentPair) {
      session.shownIds.delete(store.movies[idx].id);
    }
  }

  const idxA = store.getIndexById(last.filmAId);
  const idxB = store.getIndexById(last.filmBId);
  session.done = false;
  session.round = last.round;
  session.currentPair = idxA >= 0 && idxB >= 0 ? [idxA, idxB] : selectNextPair(store, session);
  recomputePreferenceVector(store, session);
  return true;
}

// Generates an explainable "Why It Won" breakdown for a recommended film.
export function buildExplanation(store, session, movieIdx, matchPct) {
  const { movies, vectors, dim } = store;
  const movie = movies[movieIdx];
  const offM = movieIdx * dim;

  // 1. Find pairwise choices that most positively drove this recommendation:
  //    impact = v_m^T (v_win - v_lose)
  const voteDrivers = [];
  const winGenres = new Map();
  const winKeywords = new Map();

  for (const v of session.votes) {
    if (v.neither || v.winnerId == null || v.loserId == null) continue;
    const winIdx = store.getIndexById(v.winnerId);
    const loseIdx = store.getIndexById(v.loserId);
    if (winIdx < 0 || loseIdx < 0) continue;

    const winMovie = movies[winIdx];
    const loseMovie = movies[loseIdx];
    const alignWin = dotPairFlat(vectors, offM, winIdx * dim, dim);
    const alignLose = dotPairFlat(vectors, offM, loseIdx * dim, dim);
    const impact = alignWin - alignLose;

    for (const g of winMovie.genres || []) winGenres.set(g, (winGenres.get(g) || 0) + 1);
    for (const k of winMovie.keywords || []) winKeywords.set(k.toLowerCase(), (winKeywords.get(k.toLowerCase()) || 0) + 1);

    if (impact > 0.02) {
      voteDrivers.push({
        winnerId: winMovie.id,
        winnerTitle: winMovie.title,
        loserId: loseMovie.id,
        loserTitle: loseMovie.title,
        impact: Number(impact.toFixed(3)),
      });
    }
  }
  voteDrivers.sort((a, b) => b.impact - a.impact);
  const influencingVotes = voteDrivers.slice(0, 2);

  // 2. Shared tonal tags (genres + keywords aligned with user's chosen films).
  const matchingGenres = (movie.genres || []).filter((g) => winGenres.has(g));
  const matchingKeywords = (movie.keywords || []).filter((k) =>
    winKeywords.has(k.toLowerCase())
  );
  const matchingTags = [
    ...matchingGenres,
    ...matchingKeywords,
    ...(movie.genres || []).filter((g) => !matchingGenres.includes(g)),
    ...(movie.keywords || []).filter((k) => !matchingKeywords.includes(k)),
  ].slice(0, 4);

  const pacingFit = [movie.decade, movie.runtime ? `${movie.runtime}m` : movie.runtimeBucket]
    .filter(Boolean)
    .join(' · ');

  let summary;
  if (influencingVotes.length > 0) {
    const top = influencingVotes[0];
    const toneSnippet = matchingTags.slice(0, 2).join(' & ').toLowerCase();
    summary = toneSnippet
      ? `Matches your ${toneSnippet} lean — driven by picking ${top.winnerTitle} over ${top.loserTitle}.`
      : `Strongly aligned with your pick of ${top.winnerTitle} over ${top.loserTitle}.`;
  } else if (session.moodPreset) {
    summary = `Top semantic fit for your ${session.moodPreset} mood (${pacingFit}).`;
  } else {
    summary = `High cosine alignment (${matchPct}%) across tone, pacing, and era (${pacingFit}).`;
  }

  return {
    matchPct,
    matchingTags,
    pacingFit,
    influencingVotes,
    summary,
  };
}

// Returns top K recommendations with calibrated match percentages and Why It Won metadata.
export function recommendTopK(store, session, k = 3) {
  const { movies, vectors, dim, fameScores } = store;
  const { u, candidateIndices, seenIds, rejectedIds, votes, filter } = session;

  // Collect explicit pairwise losers so we don't recommend a film the user just voted against
  // (unless the pool is tiny).
  const loserIds = new Set(
    votes.filter((v) => !v.neither && v.loserId != null).map((v) => v.loserId)
  );
  const localOwned = filter?.localOwnedIds instanceof Set ? filter.localOwnedIds : null;
  const prioritizeLocal = filter?.localMode === 'prioritize' && localOwned && localOwned.size > 0;

  // On full catalogs, surface fresh discoveries rather than repeating calibration
  // anchor films; on small watchlists (<=24 films), allow winning calibration films.
  const excludeShown = candidateIndices.length > 24 && session.shownIds?.size > 0;

  let eligible = candidateIndices.filter((idx) => {
    const id = movies[idx].id;
    if (seenIds.has(id) || rejectedIds.has(id) || loserIds.has(id)) return false;
    if (session.seedMovieId && id === session.seedMovieId) return false;
    if (excludeShown && session.shownIds.has(id)) return false;
    return true;
  });
  if (eligible.length < k) {
    eligible = candidateIndices.filter((idx) => {
      const id = movies[idx].id;
      if (session.seedMovieId && id === session.seedMovieId) return false;
      return !seenIds.has(id) && !rejectedIds.has(id) && !loserIds.has(id);
    });
  }
  if (eligible.length < k) {
    eligible = candidateIndices.filter((idx) => {
      const id = movies[idx].id;
      return !seenIds.has(id) && !rejectedIds.has(id);
    });
  }
  if (eligible.length === 0) return [];

  // Normalize u so cosine similarity always lives in [-1, 1], keeping quality
  // prior and local-media boost consistently calibrated across 5-7 rounds.
  const uUnit = l2Normalize(new Float32Array(u));
  const rawDots = store.scoreCandidates(uUnit, eligible);

  // Mean & std for smooth calibrated Match % across the pool.
  let mean = 0;
  for (let i = 0; i < rawDots.length; i++) mean += rawDots[i];
  mean /= rawDots.length;
  let variance = 0;
  for (let i = 0; i < rawDots.length; i++) {
    const diff = rawDots[i] - mean;
    variance += diff * diff;
  }
  const std = Math.max(Math.sqrt(variance / rawDots.length), 1e-4);

  const fameWeight = fameWeightForDiscovery(filter?.discovery);
  const scored = eligible.map((idx, i) => {
    const dot = rawDots[i];
    const localBoost = prioritizeLocal && localOwned.has(movies[idx].id) ? 0.08 : 0;
    const rankScore = dot + fameWeight * fameScores[idx] + localBoost;
    const z = (dot - mean) / std;
    const matchPct = Math.min(98, Math.max(55, Math.round(52 + 46 * sigmoid(0.78 * z))));
    const semanticPct = Math.min(99, Math.max(45, Math.round(50 + 49 * sigmoid(0.9 * z))));
    const acclaimPct = Math.min(99, Math.max(40, Math.round(40 + 58 * fameScores[idx])));
    return { idx, dot, rankScore, matchPct, semanticPct, acclaimPct };
  });

  scored.sort((a, b) => b.rankScore - a.rankScore);

  // Select top K with diversity & franchise-dedup guard.
  const chosen = [];
  for (const cand of scored) {
    if (chosen.length >= k) break;
    const candTitle = movies[cand.idx].title;
    const duplicateFranchise = chosen.some((prev) =>
      sharesFranchise(movies[prev.idx].title, candTitle)
    );
    const tooClose = chosen.some(
      (prev) => dotPairFlat(vectors, prev.idx * dim, cand.idx * dim, dim) > 0.68
    );
    if ((duplicateFranchise || tooClose) && scored.length > k + 5) continue;
    chosen.push(cand);
  }
  // Fill if diversity guard skipped too many.
  for (const cand of scored) {
    if (chosen.length >= k) break;
    if (!chosen.includes(cand)) chosen.push(cand);
  }

  return chosen.map((item) => {
    const why = buildExplanation(store, session, item.idx, item.matchPct);
    const tagCoverage = Math.min(98, Math.max(55, 58 + (why.matchingTags?.length || 0) * 10));
    return {
      movie: toPublicMovie(movies[item.idx]),
      score: Number(item.dot.toFixed(4)),
      matchPct: item.matchPct,
      whyItWon: {
        ...why,
        breakdown: {
          tone: item.semanticPct,
          themes: tagCoverage,
          acclaim: item.acclaimPct,
        },
      },
    };
  });
}

// Live taste signal & convergence telemetry returned after each pairwise vote.
export function computeTasteSignal(store, session) {
  const votesCount = session.votes?.length ?? 0;
  const totalRounds = Math.max(1, session.totalRounds || DEFAULT_TOTAL_ROUNDS);
  const progress = Math.min(1, votesCount / totalRounds);

  const voteHistory = (session.votes || []).map((v) => {
    const mA = store.getMovieById(v.filmAId);
    const mB = store.getMovieById(v.filmBId);
    return {
      round: v.round,
      neither: Boolean(v.neither),
      winnerTitle: v.neither ? null : mA?.title ?? 'Film A',
      loserTitle: v.neither ? null : mB?.title ?? 'Film B',
      filmATitle: mA?.title ?? 'Film A',
      filmBTitle: mB?.title ?? 'Film B',
    };
  });

  const fingerprint = projectTasteFingerprint(session.u, store.axes);

  if (votesCount === 0 && !session.moodPreset && !session.seedMovieId) {
    return {
      tags: [],
      convergencePct: 0,
      fingerprint,
      voteHistory,
    };
  }

  const uUnit = l2Normalize(new Float32Array(session.u));
  const pool = session.candidateIndices || [];
  if (pool.length === 0) {
    return { tags: [], convergencePct: Math.round(progress * 100), fingerprint, voteHistory };
  }

  const scores = store.scoreCandidates(uUnit, pool);
  const top = pool
    .map((idx, i) => ({ idx, s: scores[i] }))
    .sort((a, b) => b.s - a.s)
    .slice(0, Math.min(12, pool.length));

  const tagCounts = new Map();
  const decadeCounts = new Map();
  for (const { idx } of top) {
    const m = store.movies[idx];
    for (const g of m.genres || []) tagCounts.set(g, (tagCounts.get(g) || 0) + 2);
    for (const kw of (m.keywords || []).slice(0, 3)) {
      const label = kw.charAt(0).toUpperCase() + kw.slice(1);
      tagCounts.set(label, (tagCounts.get(label) || 0) + 1);
    }
    if (m.decade) decadeCounts.set(m.decade, (decadeCounts.get(m.decade) || 0) + 1);
  }

  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => t);

  const topDecade = [...decadeCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topDecade && topDecade[1] >= 5 && topTags.length < 4) {
    topTags.push(topDecade[0]);
  }

  // Convergence % blends round progress with top-shortlist semantic alignment strength.
  const topMean = top.slice(0, 3).reduce((acc, x) => acc + x.s, 0) / Math.max(1, Math.min(3, top.length));
  const alignmentBoost = Math.max(0, Math.min(1, (topMean + 0.1) / 0.65));
  const convergencePct = Math.min(
    99,
    Math.max(12, Math.round((0.68 * progress + 0.32 * alignmentBoost) * 98))
  );

  return {
    tags: topTags,
    convergencePct,
    fingerprint,
    voteHistory,
  };
}

// Extends a completed calibration session by extraRounds (default 3) more
// high-information Laplace-BALD rounds starting from the user's current vector.
export function extendCalibrationSession(store, session, extraRounds = 3) {
  const add = Math.min(5, Math.max(1, Math.floor(Number(extraRounds)) || 3));
  session.totalRounds = Math.min(15, session.totalRounds + add);
  session.done = false;
  session.round = session.votes.length + 1;
  session.currentPair = selectNextPair(store, session);
  if (!session.currentPair) session.done = true;
  return session;
}

// Selects 8 high-contrast, acclaimed, franchise-deduplicated films from the
// filtered pool (or watchlist) for an 8-film Cinema Showdown elimination bracket.
export function selectBracketFilms(
  store,
  { filter = {}, moodPreset = null, seenIds = [], size = 8, random = Math.random } = {}
) {
  const effectiveFilter = {
    ...filter,
    internationalOnly: filter.internationalOnly || moodPreset === 'international',
  };
  const seenSet = new Set(seenIds.map(Number));
  const indices = store.filterIndices(effectiveFilter, seenSet);
  if (indices.length < 4) return { films: [], poolSize: indices.length };

  const targetSize = indices.length >= size ? size : 4;
  const { movies, vectors, dim, fameScores } = store;

  // Score by mood affinity (if chosen) + discovery-scaled acclaim + slight jitter.
  const moodVec = moodPreset ? store.getMoodVector(moodPreset) : null;
  const moodScores = moodVec ? store.scoreCandidates(moodVec, indices) : null;
  const fameW = fameWeightForDiscovery(effectiveFilter.discovery);

  const ranked = indices
    .map((idx, i) => ({
      idx,
      score:
        (moodScores ? moodScores[i] * 1.1 : 0) +
        (0.4 + fameW) * fameScores[idx] +
        random() * 0.22,
    }))
    .sort((a, b) => b.score - a.score);

  // Greedy max-diversity selection from top slice so all 8 films feel distinct & exciting.
  const topSlice = ranked.slice(0, Math.min(180, ranked.length));
  const picked = [topSlice[0]];

  while (picked.length < targetSize) {
    let best = null;
    let bestVal = -Infinity;
    for (const cand of topSlice) {
      if (picked.includes(cand)) continue;
      const candTitle = movies[cand.idx].title;
      if (picked.some((p) => sharesFranchise(movies[p.idx].title, candTitle)) && topSlice.length > targetSize + 6) {
        continue;
      }
      let maxCos = -1;
      for (const p of picked) {
        const c = dotPairFlat(vectors, p.idx * dim, cand.idx * dim, dim);
        if (c > maxCos) maxCos = c;
      }
      const val = cand.score + 0.55 * (1 - maxCos);
      if (val > bestVal) {
        bestVal = val;
        best = cand;
      }
    }
    if (!best) break;
    picked.push(best);
  }

  return {
    films: picked.map(({ idx }) => toPublicMovie(movies[idx])),
    poolSize: indices.length,
  };
}

// Helper to expose a session's current pair as public movie objects.
export function getPublicPair(store, session) {
  if (!session.currentPair) return null;
  const [idxA, idxB] = session.currentPair;
  return [toPublicMovie(store.movies[idxA]), toPublicMovie(store.movies[idxB])];
}

// Instant nearest-neighbor lookup ("More like this") using the in-memory
// Float32Array embeddings, with franchise deduplication and filter support.
export function findSimilarMovies(
  store,
  { movieId, filter = {}, excludedIds = new Set(), k = 3 }
) {
  const seedIdx = store.getIndexById(movieId);
  if (seedIdx < 0) return null;

  const { movies, vectors, dim, fameScores } = store;
  const seedMovie = movies[seedIdx];
  const seedVec = store.getVector(seedIdx);

  const allExcluded = new Set(excludedIds);
  allExcluded.add(seedMovie.id);

  let eligible = store.filterIndices(filter, allExcluded);
  if (eligible.length === 0) {
    // Fallback to full catalog if filters exclude all neighbors.
    eligible = store.filterIndices({}, allExcluded);
  }
  if (eligible.length === 0) return [];

  const sims = store.scoreCandidates(seedVec, eligible);
  const scored = eligible.map((idx, i) => {
    const sim = sims[i];
    const rankScore = sim + 0.14 * fameScores[idx];
    const matchPct = Math.min(98, Math.max(60, Math.round(55 + 43 * sigmoid(2.8 * (sim - 0.25)))));
    return { idx, sim, rankScore, matchPct };
  });
  scored.sort((a, b) => b.rankScore - a.rankScore);

  const chosen = [];
  for (const cand of scored) {
    if (chosen.length >= k) break;
    const candTitle = movies[cand.idx].title;
    if (sharesFranchise(seedMovie.title, candTitle) && scored.length > k + 5) continue;
    const dup = chosen.some(
      (prev) =>
        sharesFranchise(movies[prev.idx].title, candTitle) ||
        dotPairFlat(vectors, prev.idx * dim, cand.idx * dim, dim) > 0.72
    );
    if (dup && scored.length > k + 5) continue;
    chosen.push(cand);
  }

  const seedGenres = new Set(seedMovie.genres || []);
  const seedKeywords = new Set((seedMovie.keywords || []).map((kw) => kw.toLowerCase()));

  return chosen.map((item) => {
    const m = movies[item.idx];
    const sharedGenres = (m.genres || []).filter((g) => seedGenres.has(g));
    const sharedKw = (m.keywords || []).filter((kw) => seedKeywords.has(kw.toLowerCase()));
    const matchingTags = [
      ...sharedGenres,
      ...sharedKw,
      ...(m.genres || []).filter((g) => !sharedGenres.includes(g)),
    ].slice(0, 4);
    const pacingFit = [m.decade, m.runtime ? `${m.runtime}m` : m.runtimeBucket]
      .filter(Boolean)
      .join(' · ');

    return {
      movie: toPublicMovie(m),
      score: Number(item.sim.toFixed(4)),
      matchPct: item.matchPct,
      whyItWon: {
        matchPct: item.matchPct,
        matchingTags,
        pacingFit,
        influencingVotes: [],
        summary: `Semantic neighbor to ${seedMovie.title} (${sharedGenres.slice(0, 2).join(' & ') || 'matching tone'}).`,
      },
    };
  });
}
