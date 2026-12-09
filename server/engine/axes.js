// Semantic Pole Axes & Double-Feature Pairing Engine for MovieMatch.
//
// Precomputes 6 normalized semantic axis vectors directly from the loaded
// catalog embeddings at startup (<3ms, zero LLM cost). Powers:
//   1. Live Animated Taste Fingerprint (6-axis radar projection of u)
//   2. Interactive Post-Results Vector Steering (+Darker, +Faster, +Weirder, etc.)
//   3. Complementary Double-Feature pairing (thematic bridge + pacing/era contrast)

import { dotPairFlat, l2Normalize, sharesFranchise, toPublicMovie } from './vectorStore.js';
import { sigmoid } from './preference.js';

export const AXIS_SPECS = [
  {
    id: 'tone',
    label: 'Atmosphere',
    negLabel: 'Warm',
    posLabel: 'Dark',
    posAction: 'Darker',
    negAction: 'Lighter',
    posGenres: ['Horror', 'Thriller', 'Crime'],
    posKeywords: ['bleak', 'dread', 'noir', 'paranoia', 'psychological horror', 'dark comedy', 'revenge', 'cult', 'late night'],
    negGenres: ['Family', 'Comedy', 'Romance', 'Animation'],
    negKeywords: ['cozy', 'heartwarming', 'feel-good', 'whimsical', 'warm', 'wholesome', 'joyful', 'found family'],
  },
  {
    id: 'pace',
    label: 'Pacing',
    negLabel: 'Slow Burn',
    posLabel: 'High Octane',
    posAction: 'Faster',
    negAction: 'Slower',
    posGenres: ['Action', 'Adventure'],
    posKeywords: ['adrenaline', 'car chase', 'kinetic', 'fast-paced', 'heist', 'martial arts', 'high stakes', 'chaotic', 'gun-fu'],
    negGenres: ['Drama', 'Romance'],
    negKeywords: ['slow burn', 'quiet', 'melancholy', 'longing', 'conversation', 'intimate', 'lyrical', 'memory', 'grief'],
  },
  {
    id: 'reality',
    label: 'Reality',
    negLabel: 'Grounded',
    posLabel: 'Surreal',
    posAction: 'Weirder',
    negAction: 'Grounded',
    posGenres: ['Science Fiction', 'Fantasy', 'Animation'],
    posKeywords: ['surreal', 'mind-bending', 'dreams', 'multiverse', 'time loop', 'time travel', 'magical realism', 'spirits', 'cyberpunk'],
    negGenres: ['History', 'War', 'Crime', 'Drama'],
    negKeywords: ['biopic', 'procedural', 'courtroom', 'journalism', 'historical', 'based on true story', 'realistic'],
  },
  {
    id: 'humor',
    label: 'Edge',
    negLabel: 'Serious',
    posLabel: 'Playful',
    posAction: 'Witty',
    negAction: 'Serious',
    posGenres: ['Comedy'],
    posKeywords: ['whodunit', 'social satire', 'british humor', 'buddy comedy', 'laugh out loud', 'breezy', 'quirky', 'capers', 'clever'],
    negGenres: ['Drama', 'War', 'Thriller'],
    negKeywords: ['grief', 'survival', 'trauma', 'obsession', 'tragedy', 'honor', 'bleak'],
  },
  {
    id: 'scale',
    label: 'Scale',
    negLabel: 'Intimate',
    posLabel: 'Epic',
    posAction: 'Bigger',
    negAction: 'Intimate',
    posGenres: ['Adventure', 'War', 'Science Fiction', 'History'],
    posKeywords: ['epic', 'space', 'world war ii', 'post-apocalyptic', 'masterpiece', 'odyssey'],
    negGenres: ['Romance', 'Comedy'],
    negKeywords: ['single location', 'chamber piece', 'walk and talk', 'coming of age', 'intimate', 'suburbia', 'short'],
    useRuntime: true,
  },
  {
    id: 'era',
    label: 'Era',
    negLabel: 'Classic',
    posLabel: 'Modern',
    posAction: 'Newer',
    negAction: 'Older',
    posGenres: [],
    posKeywords: [],
    negGenres: [],
    negKeywords: [],
    useEra: true,
  },
];

// Builds 6 normalized pole vectors from the loaded VectorStore in <3ms.
export function buildSemanticAxes(store) {
  const { movies, vectors, dim, count } = store;
  const axes = [];

  for (const spec of AXIS_SPECS) {
    const pos = new Float32Array(dim);
    const neg = new Float32Array(dim);
    let posW = 0;
    let negW = 0;

    const posG = new Set(spec.posGenres.map((g) => g.toLowerCase()));
    const negG = new Set(spec.negGenres.map((g) => g.toLowerCase()));
    const posK = new Set(spec.posKeywords.map((k) => k.toLowerCase()));
    const negK = new Set(spec.negKeywords.map((k) => k.toLowerCase()));

    for (let i = 0; i < count; i++) {
      const m = movies[i];
      let wPos = 0;
      let wNeg = 0;

      if (spec.useEra) {
        if (m.year && m.year >= 2016) wPos = 1.5;
        else if (m.year && m.year <= 1995) wNeg = 1.5;
      } else {
        for (const g of m.genres || []) {
          const gl = g.toLowerCase();
          if (posG.has(gl)) wPos += 1.0;
          if (negG.has(gl)) wNeg += 1.0;
        }
        for (const k of m.keywords || []) {
          const kl = k.toLowerCase();
          if (posK.has(kl)) wPos += 2.0;
          if (negK.has(kl)) wNeg += 2.0;
        }
        if (spec.useRuntime && m.runtime) {
          if (m.runtime >= 145) wPos += 1.5;
          else if (m.runtime <= 100) wNeg += 1.5;
        }
      }

      const off = i * dim;
      if (wPos > wNeg) {
        const w = wPos - wNeg;
        for (let d = 0; d < dim; d++) pos[d] += vectors[off + d] * w;
        posW += w;
      } else if (wNeg > wPos) {
        const w = wNeg - wPos;
        for (let d = 0; d < dim; d++) neg[d] += vectors[off + d] * w;
        negW += w;
      }
    }

    const axisVec = new Float32Array(dim);
    if (posW > 0) for (let d = 0; d < dim; d++) axisVec[d] += pos[d] / posW;
    if (negW > 0) for (let d = 0; d < dim; d++) axisVec[d] -= neg[d] / negW;
    l2Normalize(axisVec);

    // Measure std of catalog projections on this axis so user scores calibrate cleanly to [0, 100].
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < count; i++) {
      const off = i * dim;
      let dot = 0;
      for (let d = 0; d < dim; d++) dot += vectors[off + d] * axisVec[d];
      sum += dot;
      sumSq += dot * dot;
    }
    const mean = count > 0 ? sum / count : 0;
    const std = Math.max(Math.sqrt(Math.max(0, sumSq / Math.max(1, count) - mean * mean)), 0.05);

    axes.push({
      id: spec.id,
      label: spec.label,
      negLabel: spec.negLabel,
      posLabel: spec.posLabel,
      posAction: spec.posAction,
      negAction: spec.negAction,
      vector: axisVec,
      mean,
      std,
    });
  }

  return axes;
}

// Projects a preference vector u onto all 6 semantic pole axes -> [0..100] coordinates.
export function projectTasteFingerprint(u, axes) {
  if (!u || !axes || axes.length === 0) return [];
  const uUnit = l2Normalize(new Float32Array(u));
  let normSq = 0;
  for (let d = 0; d < u.length; d++) normSq += u[d] * u[d];
  const hasSignal = normSq > 1e-6;

  return axes.map((axis) => {
    if (!hasSignal) {
      return {
        id: axis.id,
        label: axis.label,
        negLabel: axis.negLabel,
        posLabel: axis.posLabel,
        posAction: axis.posAction,
        negAction: axis.negAction,
        value: 50,
        lean: 'Balanced',
      };
    }
    let dot = 0;
    for (let d = 0; d < uUnit.length; d++) dot += uUnit[d] * axis.vector[d];
    const z = (dot - axis.mean) / axis.std;
    const value = Math.min(96, Math.max(4, Math.round(sigmoid(0.95 * z) * 100)));
    const lean =
      value >= 60 ? axis.posLabel : value <= 40 ? axis.negLabel : 'Balanced';
    return {
      id: axis.id,
      label: axis.label,
      negLabel: axis.negLabel,
      posLabel: axis.posLabel,
      posAction: axis.posAction,
      negAction: axis.negAction,
      value,
      lean,
    };
  });
}

// Nudges session preference vector u along a named semantic pole axis.
export function applyAxisSteer(u, axes, { axisId, direction = 1, step = 0.55 }) {
  const axis = axes.find((a) => a.id === axisId);
  if (!axis) return null;
  const dir = direction >= 0 ? 1 : -1;
  // Scale nudge proportional to current ||u|| (minimum 1.0) so steering always feels responsive.
  let normSq = 0;
  for (let d = 0; d < u.length; d++) normSq += u[d] * u[d];
  const scale = Math.max(1.0, Math.sqrt(normSq) * 0.42) * step * dir;
  for (let d = 0; d < u.length; d++) {
    u[d] += scale * axis.vector[d];
  }
  return {
    axisId: axis.id,
    direction: dir,
    label: dir > 0 ? axis.posAction : axis.negAction,
  };
}

// Curates a complementary Double-Feature companion for a primary film:
// looks for strong thematic resonance (cos ~ 0.25..0.62) paired with contrasting
// pacing or era so the two films converse without feeling repetitive.
export function findDoubleFeature(store, { movieId, filter = {}, excludedIds = new Set() }) {
  const primaryIdx = store.getIndexById(movieId);
  if (primaryIdx < 0) return null;

  const { movies, vectors, dim, fameScores } = store;
  const primary = movies[primaryIdx];
  const offP = primaryIdx * dim;

  const excluded = new Set(excludedIds);
  excluded.add(primary.id);

  let eligible = store.filterIndices(filter, excluded);
  if (eligible.length < 5) eligible = store.filterIndices({}, excluded);
  if (eligible.length === 0) return null;

  let bestIdx = -1;
  let bestScore = -Infinity;

  const primaryGenres = new Set(primary.genres || []);

  for (const idx of eligible) {
    const m = movies[idx];
    if (sharesFranchise(primary.title, m.title)) continue;
    const cos = dotPairFlat(vectors, offP, idx * dim, dim);
    // Sweet spot: thematically connected (~0.42 cosine), penalize near-clones (>0.72).
    const sweetSpot = 1 - Math.abs(cos - 0.42) * 1.4;
    const clonePenalty = cos > 0.72 ? -0.6 : 0;

    // Contrast bonuses: different decade or shorter breezy companion + shared thematic bridge.
    const eraContrast = primary.decade && m.decade && primary.decade !== m.decade ? 0.14 : 0;
    const runtimeBonus = m.runtime && m.runtime <= 115 ? 0.1 : 0;
    const sharedGenres = (m.genres || []).filter((g) => primaryGenres.has(g)).length;
    const bridgeBonus = sharedGenres >= 1 && sharedGenres <= 2 ? 0.12 : 0;

    const total =
      0.9 * sweetSpot +
      clonePenalty +
      eraContrast +
      runtimeBonus +
      bridgeBonus +
      0.32 * fameScores[idx];

    if (total > bestScore) {
      bestScore = total;
      bestIdx = idx;
    }
  }

  if (bestIdx < 0) return null;
  const companion = movies[bestIdx];
  const shared = (companion.genres || []).filter((g) => primaryGenres.has(g));
  const combinedRuntime =
    primary.runtime && companion.runtime ? primary.runtime + companion.runtime : null;

  const contrastNote =
    primary.decade && companion.decade && primary.decade !== companion.decade
      ? `bridges ${primary.decade} and ${companion.decade}`
      : 'shifts the tempo for a crisp second act';
  const themeNote = shared.length > 0 ? `connected through ${shared.slice(0, 2).join(' & ').toLowerCase()}` : 'linked by tonal resonance';

  return {
    primary: toPublicMovie(primary),
    companion: toPublicMovie(companion),
    combinedRuntime,
    pairingReason: `A complementary nightcap ${themeNote} that ${contrastNote}.`,
  };
}
