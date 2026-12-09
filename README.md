# Movie Match v2

[![CI](https://github.com/GIlbertoRCP/movie_match/actions/workflows/ci.yml/badge.svg)](https://github.com/GIlbertoRCP/movie_match/actions/workflows/ci.yml)

A solo-first, active-learning movie discovery and fairness-aware multiplayer consensus engine. Calibrate tonight's mood in **5–7 fast pairwise ("This or That") choices** (~30 seconds) and converge on **3 explainable, watchable picks**—solo by default, or with friends over WebSockets using Nash Social Welfare.

## Core Product Loops

- **Solo Mode ($N = 1$, Default Front Door):** Zero-friction entry straight into mood presets, streaming/runtime/decade filters, and a one-click 6-round pairwise calibration. Returns 3 ranked recommendations with a *Why It Won* breakdown (shared tags, pacing/era fit, and the exact pairwise choices that drove each pick) plus instant *Mark Seen*, *Not Tonight (Reroll)*, and *Save to List* actions.
- **Everyday Utility Layer:**
  - **Playable-Right-Now Filtering:** Filter candidates by TMDB watch providers (Netflix, Max, Prime Video, Disney+, Hulu, Apple TV+, Peacock, Paramount+, Criterion, MUBI, Free/Ads, Rent/Buy).
  - **Watchlist Clearing:** Drop in a Letterboxd `watchlist.csv` export or paste any plain-text list of titles to calibrate strictly against your backlog.
  - **Optional Local Media Connector:** Configure `PLEX_URL` + `PLEX_TOKEN` or `JELLYFIN_URL` + `JELLYFIN_API_KEY` to restrict or boost films on your self-hosted media server.
- **Optional Multiplayer Consensus Mode ($N > 1$):** Click *Watch with someone* to open a 4-letter WebSocket room. Every participant completes their own 5–7 pairwise choices independently in parallel; once everyone finishes (or the host clicks *Compute now*), the server merges all $N$ preference vectors and reveals the top 3 picks with per-player compatibility bars and a live host toggle between **Balanced (Nash Social Welfare)**, **No Vetoes (Max-Min)**, and **Wildcard (Peak)**.

## Architecture & Algorithm

```
TMDB Discover + Details ──▶ buildCatalog.js + embedCatalog.py (all-MiniLM-L6-v2, 384d)
                                      │
                       mean-centered + L2-normalized Float32Array
                                      ▼
                     server/data/catalog.meta.json + catalog.vec.bin
                                      │  (<100ms load into RAM)
                                      ▼
                        server/engine/vectorStore.js
                     (filtered dot-product search in ~1.5ms)
                           /                       \
                          ▼                         ▼
         Solo REST (/api/solo/*)           Multiplayer WS (room:*)
       Bradley-Terry online update       Independent per-player vectors
      + Coarse-to-Fine active pairs      + Nash Social Welfare consensus
```

- **Zero Runtime LLM Cost:** Film documents (title, genres, keywords, decade, runtime bucket, language, director, cast, tagline, overview) are embedded offline with `sentence-transformers/all-MiniLM-L6-v2` (384 dimensions), mean-centered to remove sentence-transformer anisotropy, L2-normalized, and saved as a flat `Float32Array` binary buffer.
- **Online Preference Learning (`server/engine/preference.js`):** Each session tracks a taste vector $u \in \mathbb{R}^{384}$ updated with regularized Bradley-Terry / logistic steps ($u \leftarrow u + \eta(1 - \sigma(u^\top \Delta))\Delta - \lambda u$) and negative pulls on *Neither*. Rounds 1–3 select recognizable, maximally contrasting orthogonal pairs (Coarse Split); Rounds 4–7 select close-margin high-information pairs (Fine Boundary) to sharpen the final top 3.
- **Fairness-Aware Group Ranking (`server/engine/consensus.js`):** Per-player scores are z-score sigmoid normalized into $s_i(m) \in (0, 1)$ before aggregation:
  - **Balanced (Nash Social Welfare):** $\left(\prod_{i=1}^N (s_i(m) + \epsilon)\right)^{1/N}$ — heavily penalizes polarizing picks.
  - **No Vetoes (Egalitarian):** maximizes $\min_i s_i(m)$.
  - **Wildcard:** blends peak player enthusiasm with group mean.

## Benchmarks (`npm --prefix server run benchmark`)

Measured on a **2,820-film TMDB catalog** embedded with `sentence-transformers/all-MiniLM-L6-v2` (384d):

- **Catalog startup load:** `68.8 ms` (`4.1 MB` binary vector buffer + `3.0 MB` metadata)
- **Filtered dot-product scoring (5,000 × 384d):** `p50 1.45 ms` · `p95 1.57 ms` · `p99 1.74 ms`
- **Solo 6-round Top-10 Hit@3:** `11.3%` Active Learning vs. `7.5%` Random Pairwise baseline (`+50%` relative lift across 2,820 films)
- **4-player worst-off utility:** `77.0%` Nash Social Welfare vs. `74.1%` Utilitarian Mean vs. `47.5%` Random 40-card Swipe Overlap

## API & WebSocket Contract

### Solo REST API
- `GET /api/health` — server health & loaded catalog stats
- `GET /api/providers?region=US` — supported watch providers, decades, mood presets, local media status
- `POST /api/watchlist/parse` — parses Letterboxd CSV or pasted title list into matched catalog IDs
- `POST /api/solo/start` — starts calibration session with optional filters/mood/watchlist, returns Round 1 pair
- `POST /api/solo/vote` — submits `{ sessionId, winnerId, loserId, neither }`, returns next pair or Top 3 picks
- `POST /api/solo/action` — handles `mark_seen` or `not_tonight` instant reroll

### Multiplayer Socket.io Events
- `room:create`, `room:join`, `room:resume`, `room:leave`, `room:filters`
- `room:start`, `room:vote`, `room:compute`, `room:consensusMode`, `room:action`
- Server broadcasts: `room:state`, `room:consensus`, `session:replaced`

## Run Locally

Requires Node.js 20+ (and optionally `uv` or Python 3.10+ for local `all-MiniLM-L6-v2` embedding generation).

```bash
npm install
(cd server && npm install)
```

Create `server/.env` with your TMDB read access token:

```bash
TMDB_READ_TOKEN=your_tmdb_read_access_token
```

Build the dense TMDB catalog (optional — without it the server boots immediately with a bundled 48-film starter catalog):

```bash
npm --prefix server run build-catalog
```

Start the backend and frontend in two terminals:

```bash
npm --prefix server run dev    # http://localhost:5001
npm run dev                    # http://localhost:5173
```

Run tests, lint, and benchmarks:

```bash
npm test                       # server unit + HTTP/Socket.io integration tests
npm run lint                   # oxlint
npm --prefix server run benchmark
```

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `TMDB_READ_TOKEN` (or `TMDB_API_KEY`) | server | TMDB credentials for building the catalog and proxy endpoints |
| `CATALOG_META_FILE` / `CATALOG_VEC_FILE` | server | Custom paths for `catalog.meta.json` and `catalog.vec.bin` |
| `PLEX_URL` & `PLEX_TOKEN` | server | Optional Plex connector to boost or restrict owned library films |
| `JELLYFIN_URL` & `JELLYFIN_API_KEY` | server | Optional Jellyfin connector to boost or restrict owned library films |
| `PORT` | server | Defaults to `5001` |
| `CLIENT_ORIGINS` / `FRONTEND_URL` | server | Allowed origins for CORS and WebSocket upgrades |
| `VITE_BACKEND_URL` | frontend | Backend origin when deployed on a separate host |

## Deploy

- **Docker:** `docker build -t movie-match .` then `docker run -p 8080:80 -e TMDB_READ_TOKEN=... movie-match`
- **Render:** Defined in `render.yaml` (Node web service + Vite static site).

---

This product uses the TMDB API but is not endorsed or certified by TMDB.
