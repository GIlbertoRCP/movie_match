# MovieMatch v2 — Portfolio Case Study Notes

Ready-to-paste summary, architecture diagram, and measured benchmark tables for `src/pages/projects/movie-matcher.mdx`.

## Executive Summary

MovieMatch v2 reframes movie night from endless Tinder-style swiping or lobby-dependent trivia into a **solo-first, active-learning discovery and consensus engine** with optional real-time multiplayer.

In **6 fast pairwise ("This or That") rounds (~30 seconds)**, a solo user calibrates a continuous 384-dimensional taste vector and converges on **3 explainable, watchable-right-now recommendations** filtered by streaming services, runtime, era, or an imported Letterboxd watchlist. With friends, the same engine runs parallel per-player calibration over WebSockets and aggregates taste vectors using **Nash Social Welfare** so polarizing picks are penalized rather than hidden by a simple average.

## Architecture Diagram

```mermaid
flowchart LR
  TMDB["TMDB Discover & Details\n(2,820+ films)"] --> Pipe["Offline Pipeline\nbuildCatalog.js + embedCatalog.py\n(all-MiniLM-L6-v2, 384d)"]
  Pipe --> Bin["catalog.meta.json (3.0 MB)\ncatalog.vec.bin (4.1 MB Float32)"]
  Bin --> Store["In-Memory VectorStore\nIsotropic Centering + Fast Filters\n(p95: 1.57 ms / 5k films)"]
  Store --> Solo["Solo Active-Learning Engine\nBradley-Terry Logistic Updates\nCoarse -> Fine Pair Selection"]
  Store --> Multi["Multiplayer Consensus Engine\nParallel WebSocket Calibration\nNash / Max-Min / Wildcard"]
  Solo --> UI["React + Tailwind Programme UI\nContextBar, PairwiseRound, MatchBreakdown"]
  Multi --> UI
```

## Key Engineering Highlights

1. **Zero Runtime LLM Cost & Sub-2ms Retrieval:** Film documents are embedded offline with `all-MiniLM-L6-v2` (384d), mean-centered to correct sentence-transformer anisotropy (spreading pairwise cosine similarity from `[+0.02, +0.87]` to `[-0.30, +0.83]`), and loaded into a contiguous `Float32Array` in Node.js in **69 ms**.
2. **Coarse-to-Fine Active Learning:** Rounds 1–3 probe maximally contrasting, orthogonal iconic pairs across the catalog; Rounds 4–7 pick high-information close-margin contenders to sharpen the final shortlist, paired with franchise deduplication and vote-attribution explanations (*"Why It Won"*).
3. **Fairness-Aware Group Consensus:** Normalizes per-player utilities via z-score logistic scaling and ranks candidates with Nash Social Welfare $\left(\prod_i (s_i(m) + \epsilon)\right)^{1/N}$, with live host switching to Max-Min (*No Vetoes*) and *Wildcard*.

## Measured Benchmarks

Run reproducibly via `npm --prefix server run benchmark`:

### Runtime & Memory
- **Catalog startup load (2,820 real TMDB films, 384d MiniLM):** **68.8 ms** (`4.1 MB` Float32 buffer + `3.0 MB` metadata)
- **Filtered dot-product scoring (5,000 × 384d):** **p50 1.45 ms · p95 1.57 ms · p99 1.74 ms**

### Solo Convergence (6 Rounds, 2,820 Real MiniLM-Embedded Films)
| Strategy | Top-10 Hit@3 (R6) | % of Oracle Similarity (R6) |
|---|---:|---:|
| Active Learning (Coarse → Fine) | **11.3%** | **13.2%** |
| Random Pairwise Baseline | 7.5% | 10.6% |

### Multiplayer Fairness (2,820 Real MiniLM-Embedded Films)
| Group Size | Strategy | Avg Satisfaction | Worst-Off Player Utility |
|---|---|---:|---:|
| 2p | Nash Social Welfare (Balanced) | 95.4% | **93.7%** |
| 2p | Random 40-Card Swipe Overlap | 75.2% | 68.7% |
| 3p | Nash Social Welfare (Balanced) | 89.5% | **82.1%** |
| 3p | Random 40-Card Swipe Overlap | 72.7% | 63.2% |
| 4p | Nash Social Welfare (Balanced) | 86.8% | **77.0%** |
| 4p | Utilitarian Mean | 87.0% | 74.1% |
| 4p | Random 40-Card Swipe Overlap | 63.0% | 47.5% |
