# MovieMatch v2 — Portfolio Case Study Notes

Ready-to-paste summary, architecture diagram, and measured benchmark tables for `src/pages/projects/movie-matcher.mdx`.

## Executive Summary

MovieMatch v2 reframes movie night from endless Tinder-style swiping or lobby-dependent trivia into a **solo-first, active-learning discovery and consensus engine** with optional real-time multiplayer.

In **6 or 10 fast pairwise ("This or That") rounds**—or an **8-film Cinema Showdown elimination bracket**—a solo user calibrates a continuous 384-dimensional taste vector, watches their 6-axis **Taste Fingerprint** morph live, and converges on **3 explainable, watchable-right-now recommendations** filtered by regional streaming services, runtime, era, or an imported Letterboxd watchlist. Users can nudge recommendations live (`Darker`, `Faster`, `Weirder`, `Older`), extend for +3 rounds, or pair a complementary **Double-Feature Screening Ticket**. With friends, the same engine runs parallel per-player calibration over WebSockets and aggregates taste vectors using **Nash Social Welfare** so polarizing picks are penalized rather than hidden by a simple average.

## Architecture Diagram

```mermaid
flowchart LR
  TMDB["TMDB Discover & Details\n(3,772 films · 8 regions)"] --> Pipe["Offline Pipeline\nbuildCatalog.js + embedCatalog.py\n(BAAI/bge-small-en-v1.5, 384d)"]
  Pipe --> Bin["catalog.meta.json + catalog.vec.bin\n(5.53 MB Float32 / 2.91 MB Int8+gz)"]
  Bin --> Store["In-Memory VectorStore + 6 Axes\nIsotropic Centering + Fast Filters\n(p95: 0.323 ms / 3.8k films)"]
  Store --> Solo["Solo Active-Learning Engine\nBradley-Terry + Laplace-BALD\nSteering, Showdown, Double Feature"]
  Store --> Multi["Multiplayer Consensus Engine\nParallel WebSocket Calibration\nNash / Max-Min / Wildcard"]
  Solo --> UI["React + Framer Motion Programme UI\nLobbyCard3D, TasteFingerprint, ScreeningRoom"]
  Multi --> UI
```

## Key Engineering Highlights

1. **Zero Runtime LLM Cost & Sub-Millisecond Retrieval:** Film documents are embedded offline with `BAAI/bge-small-en-v1.5` (384d), mean-centered to correct sentence-transformer anisotropy, and loaded into a contiguous `Float32Array` in Node.js in **252 ms** (or shipped as a **2.91 MB** Int8 + gzip bundle).
2. **Coarse-to-Fine Laplace-BALD Active Learning:** Early rounds probe maximally contrasting, orthogonal iconic pairs across the catalog; later rounds pick high-information close-margin contenders via Laplace-BALD expected information gain, paired with exact TMDB `belongs_to_collection` franchise deduplication and vote-attribution explanations (*"Why It Won"*).
3. **Interactive Semantic Steering & Double-Feature Curation:** 6 normalized semantic pole axes (`Warm↔Dark`, `Slow Burn↔High Octane`, `Grounded↔Surreal`, `Serious↔Playful`, `Intimate↔Epic`, `Classic↔Modern`) precomputed in `<3 ms` power the live SVG Taste Fingerprint, post-results vector nudging, and complementary nightcap pairings.
4. **Fairness-Aware Group Consensus:** Normalizes per-player utilities via z-score logistic scaling and ranks candidates with Nash Social Welfare $\left(\prod_i (s_i(m) + \epsilon)\right)^{1/N}$, with live host switching to Max-Min (*No Vetoes*) and *Wildcard*.

## Measured Benchmarks

Run reproducibly via `npm --prefix server run benchmark`:

### Runtime & Memory
- **Catalog startup load (3,772 real TMDB films, 384d `BAAI/bge-small-en-v1.5`):** **252.3 ms** (`5.53 MB` Float32 buffer · `2.91 MB` compact Int8+gzip · `114.8 MB` RSS)
- **Filtered dot-product scoring (3,772 × 384d):** **p50 0.285 ms · p95 0.323 ms · p99 0.461 ms**

### Solo Convergence (6 Rounds, 3,772 Real BGE-Small-Embedded Films)
| Strategy | Top-10 Hit@3 (R6) | % of Oracle Similarity (R6) |
|---|---:|---:|
| Active Learning (Coarse → Fine Laplace-BALD) | **11.3%** | **15.3%** |
| Random Pairwise Baseline | 6.3% | 9.3% |

### Multiplayer Fairness (3,772 Real BGE-Small-Embedded Films)
| Group Size | Strategy | Avg Satisfaction | Worst-Off Player Utility |
|---|---|---:|---:|
| 2p | Nash Social Welfare (Balanced) | 94.8% | **92.7%** |
| 2p | Random 40-Card Swipe Overlap | 74.1% | 67.2% |
| 3p | Nash Social Welfare (Balanced) | 91.6% | **86.5%** |
| 3p | Random 40-Card Swipe Overlap | 74.3% | 62.9% |
| 4p | Nash Social Welfare (Balanced) | 88.0% | **79.3%** |
| 4p | Utilitarian Mean | 88.0% | 79.3% |
| 4p | Random 40-Card Swipe Overlap | 68.8% | 54.6% |
