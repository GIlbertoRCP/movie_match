// 3D Taste Nebula projection engine for MovieMatch v2.
//
// Projects the loaded 384-dim BGE-small film catalog into 3D space via fast
// deflated Power Iteration PCA (~20ms for 3,772 films, zero external deps),
// assigns each film to its strongest cinema mood cluster, and returns compact
// coordinates + cluster centroids for the Three.js 3D Cinema Stage.

import { dotFlat, l2Normalize, MOOD_PRESETS } from './vectorStore.js';
import { posterUrl } from '../content/tmdbClient.js';

export const CLUSTER_PALETTE = [
  { id: 'cozy', label: 'Cozy & Warm', color: '#F3B664' },
  { id: 'tense', label: 'Taut & Tense', color: '#E05A47' },
  { id: 'mind-bending', label: 'Mind-Bending', color: '#5CC8E6' },
  { id: 'laugh', label: 'Sharp Comedy', color: '#F2D06B' },
  { id: 'prestige', label: 'Prestige Drama', color: '#E59A4D' },
  { id: 'late-night', label: 'Late Night', color: '#C06CF2' },
  { id: 'international', label: 'World Cinema', color: '#58D69B' },
];

// Computes top-k principal directions of X (count x dim) using deterministic
// deflated power iteration on X^T X without ever allocating a full dim x dim matrix.
function computeTopPrincipalComponents(vectors, count, dim, k = 3, iterations = 14) {
  const components = [];
  const sampleStride = count > 1800 ? Math.floor(count / 1500) : 1;

  for (let c = 0; c < k; c++) {
    // Deterministic seeded initial vector (orthogonal across components).
    const v = new Float32Array(dim);
    for (let d = 0; d < dim; d++) {
      v[d] = Math.sin((d + 1) * (c + 1) * 1.6180339 + c * 7.3);
    }
    l2Normalize(v);

    const next = new Float32Array(dim);
    for (let it = 0; it < iterations; it++) {
      next.fill(0);
      for (let i = 0; i < count; i += sampleStride) {
        const off = i * dim;
        let dot = 0;
        for (let d = 0; d < dim; d++) dot += vectors[off + d] * v[d];
        for (let d = 0; d < dim; d++) next[d] += vectors[off + d] * dot;
      }
      // Gram-Schmidt orthogonalization against previously found components.
      for (const prev of components) {
        let proj = 0;
        for (let d = 0; d < dim; d++) proj += next[d] * prev[d];
        for (let d = 0; d < dim; d++) next[d] -= proj * prev[d];
      }
      l2Normalize(next);
      v.set(next);
    }
    components.push(v);
  }
  return components;
}

export function buildNebulaProjection(store) {
  const { movies, vectors, dim, count, fameScores } = store;
  if (!count) return { count: 0, clusters: [], points: [] };

  const pcs = computeTopPrincipalComponents(vectors, count, dim, 3, 14);
  const [pc0, pc1, pc2] = pcs;

  // Project every film onto the 3 principal axes and record std for clean [-1, 1] scaling.
  const rawX = new Float32Array(count);
  const rawY = new Float32Array(count);
  const rawZ = new Float32Array(count);
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (let i = 0; i < count; i++) {
    const off = i * dim;
    const x = dotFlat(vectors, off, pc0, dim);
    const y = dotFlat(vectors, off, pc1, dim);
    const z = dotFlat(vectors, off, pc2, dim);
    rawX[i] = x;
    rawY[i] = y;
    rawZ[i] = z;
    sx += x * x;
    sy += y * y;
    sz += z * z;
  }
  const scaleX = Math.max(Math.sqrt(sx / count) * 2.15, 1e-4);
  const scaleY = Math.max(Math.sqrt(sy / count) * 2.15, 1e-4);
  const scaleZ = Math.max(Math.sqrt(sz / count) * 2.15, 1e-4);

  // Assign each film to its closest mood cluster centroid.
  const moodVecs = CLUSTER_PALETTE.map((c) => store.getMoodVector(c.id));
  const clusterAccum = CLUSTER_PALETTE.map((c) => ({
    ...c,
    sumX: 0,
    sumY: 0,
    sumZ: 0,
    count: 0,
    bestFame: -1,
    flagship: null,
  }));

  const points = new Array(count);
  for (let i = 0; i < count; i++) {
    const m = movies[i];
    const x = Math.max(-1.6, Math.min(1.6, rawX[i] / scaleX));
    const y = Math.max(-1.6, Math.min(1.6, rawY[i] / scaleY));
    const z = Math.max(-1.6, Math.min(1.6, rawZ[i] / scaleZ));

    let bestCluster = 4; // prestige default
    let bestSim = -Infinity;
    const off = i * dim;
    for (let c = 0; c < moodVecs.length; c++) {
      const mv = moodVecs[c];
      if (!mv) continue;
      let sim = dotFlat(vectors, off, mv, dim);
      // Slight boost for non-English films on World Cinema cluster
      if (CLUSTER_PALETTE[c].id === 'international' && m.language && m.language !== 'en') {
        sim += 0.14;
      }
      if (sim > bestSim) {
        bestSim = sim;
        bestCluster = c;
      }
    }

    const acc = clusterAccum[bestCluster];
    acc.sumX += x;
    acc.sumY += y;
    acc.sumZ += z;
    acc.count += 1;
    if (fameScores[i] > acc.bestFame && m.posterPath) {
      acc.bestFame = fameScores[i];
      acc.flagship = {
        id: m.id,
        title: m.title,
        year: m.year,
        posterUrl: posterUrl(m.posterPath, 'w342'),
      };
    }

    // Compact tuple: [id, title, year, x, y, z, clusterIdx, fame, posterPath, primaryGenre]
    points[i] = [
      m.id,
      m.title,
      m.year ?? null,
      Number(x.toFixed(3)),
      Number(y.toFixed(3)),
      Number(z.toFixed(3)),
      bestCluster,
      Number(fameScores[i].toFixed(3)),
      m.posterPath || null,
      m.genres?.[0] || 'Film',
    ];
  }

  const clusters = clusterAccum.map((c, idx) => ({
    index: idx,
    id: c.id,
    label: c.label,
    color: c.color,
    count: c.count,
    x: c.count > 0 ? Number((c.sumX / c.count).toFixed(3)) : 0,
    y: c.count > 0 ? Number((c.sumY / c.count).toFixed(3)) : 0,
    z: c.count > 0 ? Number((c.sumZ / c.count).toFixed(3)) : 0,
    flagship: c.flagship,
    description: MOOD_PRESETS.find((p) => p.id === c.id)?.description || '',
  }));

  return {
    count,
    model: store.model,
    clusters,
    points,
  };
}
