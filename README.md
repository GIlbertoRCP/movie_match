# Movie Match v2

[![CI](https://github.com/GIlbertoRCP/movie_match/actions/workflows/ci.yml/badge.svg)](https://github.com/GIlbertoRCP/movie_match/actions/workflows/ci.yml)

A solo-first, active-learning movie discovery and fairness-aware social cinema engine. Spin the **Curved 3D IMAX Poster Vault**, calibrate tonight's mood in **6 or 10 fast pairwise ("This or That") choices**—or run an **8-film Cinema Showdown elimination bracket**—and converge on **3 explainable, watchable picks** in under 30 seconds, solo or blended with friends using **Nash Social Welfare**.

## Highlights & Product Experience

- **Curved 3D IMAX Poster Vault (`Vault`):** Full-viewport GPU-accelerated 3D poster cylinder (zero Three.js overhead) with inertia dragging, mood spotlighting, and 1-click poster seeding.
- **Director's Calibration Desk (`Calibrate`):**
  - **3D Perspective Format Monolith Stage:** Switch between **Quick Calibration (6 rounds)**, **Deep Dive (10 rounds)**, and **Cinema Showdown (8-film QF → SF → Final bracket)** with an overhead volumetric tungsten spotlight and kinetic schematics.
  - **Rotating Anamorphic Mood Aperture Wheel:** 8-stop optical color-grade filter turret with mechanical camera iris blades, fanning film previews, and inline **Seed-a-Film** autocomplete.
  - **Sticky Live Perforated Screening Ticket:** Live watchable pool counter, morphing pre-flight 6-axis `TasteFingerprint` SVG, 35mm Contact Sheet preview, and tear-off Launch CTA.
  - **Everyday Utility Filters:** Multi-region TMDB streaming providers (`US`, `CA`, `GB`, `AU`, `DE`, `FR`, `ES`, `MX`), runtime/decade bounds, discovery dial, drag-and-drop **Letterboxd `watchlist.csv`** importer, and optional **Plex / Jellyfin** local library connector.
- **Active-Learning Duels & Explainable Results:**
  - Live **Contrast Lens** micro-telemetry showing the active axis split, morphing 6-axis **Taste Fingerprint** radar, **Live Vector Steering** (`Darker`/`Lighter`, `Faster`/`Slower`, `Weirder`/`Grounded`, `Older`/`Newer`), **+3 rounds to sharpen**, **Double-Feature** nightcap pairing, and a **1200×675 PNG Screening Ticket** exporter.
- **Friends & Cinema Blend (`Friends`):**
  - **Multi-Friend Cinema Blend (`POST /api/friends/blend`):** Fuse 2–6 friends' 384D rolling taste vectors instantly with live fairness toggles (**Balanced / Nash**, **No Vetoes / Max-Min**, **Wildcard**), shared watchlist detection, animated interlocking orbital **Fusion Orb**, and overlaid **Group Taste Constellation** radar.
  - **Live Rooms, 1-Click Invites & 48h Async Watch Parties:** Real-time Socket.io calibration rooms (plus Live Group Showdown & Big-Screen TV spectator mode `?tv=CODE`), instant online friend invites, and 48-hour async links (`?party=CODE`).
- **Personal Cinematheque Archive (`Archive`):** Full-page **Saved Queue Poster Shelf**, **Watch Diary** (with `Loved / Liked / Meh` taste-prior toggle), **Perforated Past Programme Tickets**, clickable inline **YouTube Trailer & Streaming Inspector**, and portable JSON export/import.
- **5-Language i18n, Themes & Hardened Auth:**
  - Full interface translation in **English, Español, Français, Português, and 日本語** via the tabbed **Settings** modal (alongside **House Lights Down** dark / **Archival Paper** light themes and optional Web Audio 35mm foley).
  - Hardened **Email / `@handle` + Password** authentication using native `crypto.scrypt` salted hashing, constant-time anti-enumeration login, sliding-window brute-force rate limiting, `tokenVersion` session revocation, security headers, and dual-mode persistence (**PostgreSQL** via `DATABASE_URL` in production, atomic local JSON in dev).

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
                     (filtered dot-product search in ~0.35ms p95)
                           /                       \
                          ▼                         ▼
         Solo REST (/api/solo/*)        Friends Blend & Multiplayer WS
      Bradley-Terry + Laplace-BALD      384D Multi-User Taste Fusion
      + 6-Axis Steering & Brackets      + Nash Social Welfare Consensus
```

- **Zero Runtime LLM Cost:** 3,772 curated TMDB films embedded offline with `BAAI/bge-small-en-v1.5` (384d), mean-centered, L2-normalized, and scored in RAM via pure-JS dot products.
- **Online Preference Learning (`server/engine/preference.js`):** Regularized Bradley-Terry / logistic updates with **Laplace-BALD** active pair selection (orthogonal coarse splits early → high-information close-margin boundaries late) and exact `belongs_to_collection` franchise deduplication.
- **Fairness-Aware Group Ranking (`server/engine/consensus.js`):** Z-score sigmoid normalized per-player utilities combined with **Nash Social Welfare**, **Egalitarian Max-Min**, or **Wildcard** rules.

## Benchmarks (`npm --prefix server run benchmark`)

Measured on the **3,772-film TMDB catalog** (`BAAI/bge-small-en-v1.5`, 384d):

| Metric | Result |
|---|---|
| Catalog cold load into RAM | `251.5 ms` (`133.2 MB` RSS) |
| Filtered scoring latency (3,772 × 384d) | `p50 0.291 ms` · **`p95 0.353 ms`** · `p99 0.532 ms` |
| Solo 6-round Top-10 Hit@3 | **`11.3%`** Active Learning vs. `6.3%` Random (**1.79× lift**) |
| 2-player worst-off player utility | **`92.7%`** Nash Social Welfare vs. `67.2%` 40-card swipe overlap |
| 4-player worst-off player utility | **`79.3%`** Nash Social Welfare vs. `54.6%` 40-card swipe overlap |
| Frontend code-split entry bundle | **`153.1 kB`** gzip (`oxlint` 0 warnings / 0 errors) |
| Automated backend test suite | **12 / 12 files · 46 / 46 tests passing** (`1.06s`) |

## Run Locally

Requires **Node.js 20+** (and optionally `uv` or Python 3.10+ to rebuild embeddings).

```bash
npm install
(cd server && npm install)
```

Create `server/.env` with your TMDB read access token:

```bash
TMDB_READ_TOKEN=your_tmdb_read_access_token
```

Start the backend (`:5001`) and Vite frontend (`:5173`):

```bash
# Terminal 1
cd server && node index.js

# Terminal 2
npm run dev
```

## Production Deployment (Render)

`render.yaml` configures both the Node.js backend (`movie-match-backend`) and Vite static frontend (`movie-match-frontend`). Set these environment variables on `movie-match-backend`:

- `TMDB_READ_TOKEN` — TMDB API read token (trailers & watch links)
- `DATABASE_URL` — PostgreSQL URL (Neon / Supabase / Render Postgres) for persistent accounts, friends, and 384D taste vectors
- `CATALOG_META_URL` & `CATALOG_VEC_URL` — hosted URLs for the 3,772-film catalog bundle (optional; falls back to bundled catalog)
- `SESSION_SECRET` — auto-generated by `render.yaml`

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB.
