# Movie Match v2

[![CI](https://github.com/GIlbertoRCP/movie_match/actions/workflows/ci.yml/badge.svg)](https://github.com/GIlbertoRCP/movie_match/actions/workflows/ci.yml)

A solo-first, active-learning movie discovery and fairness-aware multiplayer consensus engine. Calibrate tonight's mood in **6 or 10 fast pairwise ("This or That") choices**—or run an **8-film Cinema Showdown elimination bracket**—and converge on **3 explainable, watchable picks**—solo by default, or with friends over WebSockets using Nash Social Welfare.

## Core Product Loops

- **Solo Discovery Formats ($N = 1$, Default Front Door):** Zero-friction entry straight into animated cinema mood vignettes, **Quick (6 rounds)**, **Deep Dive (10 rounds)**, **Cinema Showdown (8-film QF → SF → Final bracket)**, and **Seed-a-Film** autocomplete (*"Start from a film you love"*). Returns 3 ranked recommendations with a *Why It Won* breakdown, a live morphing 6-axis **Taste Fingerprint** SVG, **Live Vector Steering** (`Darker`/`Lighter`, `Faster`/`Slower`, `Weirder`/`Grounded`, `Older`/`Newer`), **+3 more rounds to sharpen**, and a perforated **Double-Feature Screening Ticket** nightcap pairing.
- **Everyday Utility & Personal Screening Room:**
  - **Multi-Region Playable-Right-Now Filtering:** Filter candidates by TMDB watch providers across 8 regions (`US`, `CA`, `GB`, `AU`, `DE`, `FR`, `ES`, `MX`) — Netflix, Max, Prime Video, Disney+, Hulu, Apple TV+, Peacock, Paramount+, Criterion, MUBI, Free/Ads, Rent/Buy.
  - **Watchlist Clearing:** Drag & drop a Letterboxd `watchlist.csv` export or paste any plain-text list of titles to calibrate strictly against your backlog.
  - **Zero-Login Screening Room:** Persistent local **Saved List** (one-click calibrate or Showdown), **Watch Diary** (with `Loved / Liked / Meh` ratings that optionally act as a gentle personal taste prior), **Past Programmes** archive (with Taste Fingerprint stamps), and portable JSON export/import.
  - **Optional Local Media Connector:** Configure `PLEX_URL` + `PLEX_TOKEN` or `JELLYFIN_URL` + `JELLYFIN_API_KEY` to restrict or boost films on your self-hosted media server.
- **Optional Multiplayer Consensus Mode ($N > 1$):** Click *Watch with someone* to open a 4-letter WebSocket room (with instant QR code). Every participant completes their own pairwise choices independently in parallel; once everyone finishes (or the host clicks *Compute now*), the server merges all $N$ preference vectors and reveals the top 3 picks with per-player compatibility bars and a live host toggle between **Balanced (Nash Social Welfare)**, **No Vetoes (Max-Min)**, and **Wildcard (Peak)**.

## Architecture & Algorithm

```
TMDB Discover + Details ──▶ buildCatalog.js + embedCatalog.py (BAAI/bge-small-en-v1.5, 384d)
                                      │
                       mean-centered + L2-normalized Float32Array
                                      ▼
                     server/data/catalog.meta.json + catalog.vec.bin
                        (or 2.91 MB compact Int8 + gzip bundle)
                                      │  (~250ms load into RAM)
                                      ▼
                        server/engine/vectorStore.js + axes.js
                     (filtered dot-product search in ~0.32ms p95)
                           /                       \
                          ▼                         ▼
         Solo REST (/api/solo/*)           Multiplayer WS (room:*)
      Bradley-Terry + Laplace-BALD       Independent per-player vectors
      + 6-Axis Steering & Brackets       + Nash Social Welfare consensus
```

- **Zero Runtime LLM Cost:** Film documents (title, genres, keywords, decade, runtime bucket, language, director, cast, tagline, overview) are embedded offline with `BAAI/bge-small-en-v1.5` (384 dimensions), mean-centered to remove sentence-transformer anisotropy, L2-normalized, and saved as a flat `Float32Array` binary buffer (or quantized 8-bit compact bundle).
- **Online Preference Learning (`server/engine/preference.js`):** Each session tracks a taste vector $u \in \mathbb{R}^{384}$ updated with regularized Bradley-Terry / logistic passes and negative pulls on *Neither*. Early rounds select recognizable, maximally contrasting orthogonal pairs (Coarse Split); later rounds use **Laplace-BALD** expected information gain to pick high-information close-margin pairs (Fine Boundary) with exact TMDB `belongs_to_collection` franchise deduplication.
- **Semantic Axes & Double Features (`server/engine/axes.js`):** Precomputes 6 normalized pole axes at startup (`Warm↔Dark`, `Slow Burn↔High Octane`, `Grounded↔Surreal`, `Serious↔Playful`, `Intimate↔Epic`, `Classic↔Modern`) powering the live Taste Fingerprint radar SVG, real-time post-results vector steering, and complementary Double-Feature nightcap pairing.
- **Fairness-Aware Group Ranking (`server/engine/consensus.js`):** Per-player scores are z-score sigmoid normalized into $s_i(m) \in (0, 1)$ before aggregation:
  - **Balanced (Nash Social Welfare):** $\left(\prod_{i=1}^N (s_i(m) + \epsilon)\right)^{1/N}$ — heavily penalizes polarizing picks.
  - **No Vetoes (Egalitarian):** maximizes $\min_i s_i(m)$.
  - **Wildcard:** blends peak player enthusiasm with group mean.

## Benchmarks (`npm --prefix server run benchmark`)

Measured on a **3,772-film TMDB catalog** embedded with `BAAI/bge-small-en-v1.5` (384d):

- **Catalog startup load:** `252.3 ms` (`5.53 MB` Float32 buffer; `2.91 MB` compact Int8 + gzip bundle)
- **Filtered dot-product scoring (3,772 × 384d):** `p50 0.285 ms` · `p95 0.323 ms` · `p99 0.461 ms`
- **Solo 6-round Top-10 Hit@3:** `11.3%` Active Learning vs. `6.3%` Random Pairwise baseline (`+79%` relative lift across 3,772 films)
- **4-player worst-off utility:** `79.3%` Nash Social Welfare vs. `54.6%` Random 40-card Swipe Overlap

## API & WebSocket Contract

### Solo REST API
- `GET /api/health` — server health & loaded catalog stats
- `GET /api/providers?region=US` — supported watch providers, decades, mood presets, local media status
- `GET /api/catalog/search?q=...` — `<2ms` fuzzy title/director autocomplete for Seed-a-Film & Watch Diary
- `POST /api/watchlist/parse` — parses Letterboxd CSV or pasted title list into matched catalog IDs
- `POST /api/solo/start` — starts calibration session with optional filters, mood, watchlist, `seedMovieId`, and `likedHistoryIds`
- `POST /api/solo/vote` / `POST /api/solo/undo` — records or undoes a pairwise choice; returns live Taste Fingerprint + next pair or Top 3 picks
- `POST /api/solo/steer` — nudges the session preference vector live along any of the 6 semantic pole axes
- `POST /api/solo/extend` — extends a completed session into 3 more Laplace-BALD rounds
- `POST /api/solo/double-feature` — curates a complementary nightcap companion film + pairing rationale
- `POST /api/solo/bracket` — selects 8 diverse films for the Cinema Showdown elimination bracket
- `POST /api/solo/action` / `POST /api/solo/similar` — handles `mark_seen`, `not_tonight` reroll, and nearest-neighbor pivots

### Multiplayer Socket.io Events
- `room:create`, `room:join`, `room:resume`, `room:leave`, `room:filters`
- `room:start`, `room:vote`, `room:undo`, `room:compute`, `room:consensusMode`, `room:action`
- Server broadcasts: `room:state`, `room:consensus`, `session:replaced`

## Run Locally

Requires Node.js 20+ (and optionally `uv` or Python 3.10+ for local `BAAI/bge-small-en-v1.5` embedding generation).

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
| `GOOGLE_CLIENT_ID` | server | Optional Google OAuth Client ID for Sign in with Google (local dev quick-switch enabled automatically when unset) |
| `SESSION_SECRET` | server | Secret for HMAC-SHA256 session tokens (auto-generated on Render via `render.yaml`) |
| `DATABASE_URL` | server | Optional PostgreSQL connection string (Neon / Supabase / Render Postgres); falls back to local `server/data/accounts.json` |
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
