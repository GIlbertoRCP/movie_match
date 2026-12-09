# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: a solo movie watcher (or recruiter/engineer reviewing this as a portfolio piece) deciding what to watch tonight on phone or desktop with ~30 seconds of attention. They want zero login friction, real streaming/watchlist utility, and high-confidence explainable recommendations.

Secondary: couples or friend groups of 2–8 people in a WebSocket room joined by a 4-letter code who want to converge on a fair group pick without endless swiping or polarizing compromises.

## Product Purpose

MovieMatch v2 is a solo-first, active-learning movie discovery and fairness-aware multiplayer consensus engine. In 5–7 fast pairwise ("This or That") rounds (~30 seconds), a user calibrates a continuous 384-dimensional preference vector and converges on 3 high-confidence, watchable-right-now picks with explainable "Why It Won" breakdowns.

When watching with others, the same engine runs parallel independent calibration on each player's device and merges taste vectors with Nash Social Welfare (with live host toggles for No Vetoes / Max-Min and Wildcard).

## Positioning

Zero runtime LLM cost, sub-2ms in-memory vector retrieval over dense offline `all-MiniLM-L6-v2` embeddings, principled Bradley-Terry active learning, and game-theoretic group fairness—packaged in an editorial warm-stone cinema programme interface.

## Operating Context

- Solo mode opens immediately on the front door with mood presets, TMDB watch-provider filters, runtime/era bounds, Letterboxd CSV / pasted watchlist clearing, and optional Plex/Jellyfin local library connectors.
- Multiplayer rooms use 4-letter room codes or share links (`?room=CODE`); nicknames only, no accounts; 30-second reconnect grace windows.
- Movie metadata, posters, trailers, and watch links come from TMDB through a cached, rate-limited server proxy.
- Hosted as a unified Node + Vite app (Docker / Render).

## Capabilities and Constraints

- Solo REST API: `/api/solo/start`, `/api/solo/vote`, `/api/solo/undo`, `/api/solo/count`, `/api/solo/action`, `/api/watchlist/parse`, `/api/providers`.
- Multiplayer Socket.io protocol: `server/game/socket.js` (`room:create`, `room:join`, `room:resume`, `room:leave`, `room:filters`, `room:watchlist`, `room:start`, `room:vote`, `room:undo`, `room:compute`, `room:consensusMode`, `room:action`; broadcasts `room:state` and `room:consensus`).
- Offline catalog pipeline: `npm --prefix server run build-catalog` (`catalog.meta.json` + `catalog.vec.bin`), packable to ~2 MB via `pack-catalog` (gzip + Int8).
- TMDB attribution is required wherever TMDB data is shown.

## Brand Commitments

- Voice: warm, editorial, cinephile—like a repertory cinema programme ("The Late Screening Programme"). Confident and quiet, never loud or gamified.
- Monochrome warm-stone ground with two inks only; movie posters are the only colour on screen.

## Product Principles

1. Thirty seconds to a great pick: zero lobby wall, zero sign-up, instant solo calibration.
2. Playable right now: filter by real streaming subscriptions, personal Letterboxd watchlists, or local Plex/Jellyfin libraries.
3. Explainable & fair by construction: show why each film won and use Nash Social Welfare so no single player dominates group picks.
4. Accessible and keyboard-first: `ArrowLeft`/`ArrowRight`/`Space`/`Z` shortcuts, light and dark equal citizens, reduced-motion instant transitions.
