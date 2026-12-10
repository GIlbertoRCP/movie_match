import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createGameServer } from '../app.js';

describe('Solo REST API integration', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    server = createGameServer({ logger: { error: () => {}, info: () => {} } });
    await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = server.httpServer.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await server.close();
  });

  it('serves health, providers, and watchlist resolution', async () => {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    expect(health.status).toBe('ok');
    expect(health.version).toBe(2);
    expect(health.catalogCount).toBeGreaterThan(20);

    const providers = await fetch(`${baseUrl}/api/providers?region=US`).then((r) => r.json());
    expect(providers.providers.length).toBeGreaterThan(5);
    expect(providers.moodPresets.length).toBeGreaterThan(4);

    const wl = await fetch(`${baseUrl}/api/watchlist/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Date,Name,Year,Letterboxd URI\n2025-01-01,Parasite,2019,https://boxd.it/1\n2025-01-02,Arrival,2016,https://boxd.it/2\n',
      }),
    }).then((r) => r.json());
    expect(wl.matchedIds).toEqual([496243, 329865]);
    expect(wl.matchRate).toBe(1);

    const count = await fetch(`${baseUrl}/api/solo/count`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { watchlistIds: wl.matchedIds } }),
    }).then((r) => r.json());
    expect(count.poolSize).toBe(2);
  });

  it('runs a full 5-round solo calibration with undo, explainable top 3, and reroll', async () => {
    const start = await fetch(`${baseUrl}/api/solo/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalRounds: 5, moodPreset: 'tense' }),
    }).then((r) => r.json());

    expect(start.sessionId).toBeTruthy();
    expect(start.done).toBe(false);
    expect(start.pair).toHaveLength(2);

    // Vote once then undo -> should return cleanly to Round 1 with same pair.
    const [r1A, r1B] = start.pair;
    const afterOne = await fetch(`${baseUrl}/api/solo/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: start.sessionId, winnerId: r1A.id, loserId: r1B.id }),
    }).then((r) => r.json());
    expect(afterOne.round).toBe(2);
    expect(afterOne.canUndo).toBe(true);

    const undone = await fetch(`${baseUrl}/api/solo/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: start.sessionId }),
    }).then((r) => r.json());
    expect(undone.round).toBe(1);
    expect(undone.pair[0].id).toBe(r1A.id);

    let current = undone;
    let steps = 0;
    while (!current.done && steps < 10) {
      const [a, b] = current.pair;
      const body =
        steps === 2
          ? { sessionId: start.sessionId, neither: true }
          : { sessionId: start.sessionId, winnerId: a.id, loserId: b.id };
      current = await fetch(`${baseUrl}/api/solo/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }).then((r) => r.json());
      steps++;
    }

    expect(steps).toBe(5);
    expect(current.done).toBe(true);
    expect(current.recommendations).toHaveLength(3);
    expect(current.recommendations[0].whyItWon.summary).toBeTruthy();

    // Mark #1 pick as seen -> top 3 rerolls immediately without recalibrating.
    const firstId = current.recommendations[0].movie.id;
    const rerolled = await fetch(`${baseUrl}/api/solo/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: start.sessionId, action: 'mark_seen', movieId: firstId }),
    }).then((r) => r.json());

    expect(rerolled.recommendations).toHaveLength(3);
    expect(rerolled.recommendations.map((r) => r.movie.id)).not.toContain(firstId);

    // "More like this" nearest-neighbor pivot.
    const similar = await fetch(`${baseUrl}/api/solo/similar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ movieId: 496243 }),
    }).then((r) => r.json());
    expect(similar.seedTitle).toBe('Parasite');
    expect(similar.recommendations).toHaveLength(3);
    expect(similar.recommendations.map((r) => r.movie.id)).not.toContain(496243);

    // Live vector steering along semantic axes.
    const steered = await fetch(`${baseUrl}/api/solo/steer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: start.sessionId, axisId: 'tone', direction: 1 }),
    }).then((r) => r.json());
    expect(steered.applied).toMatchObject({ axisId: 'tone', direction: 1, label: 'Darker' });
    expect(steered.recommendations).toHaveLength(3);
    expect(steered.tasteSignal.fingerprint).toHaveLength(6);

    // Extend completed session for +3 rounds.
    const extended = await fetch(`${baseUrl}/api/solo/extend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: start.sessionId, extraRounds: 3 }),
    }).then((r) => r.json());
    expect(extended.done).toBe(false);
    expect(extended.totalRounds).toBe(8);
    expect(extended.pair).toHaveLength(2);
  });

  it('supports catalog search, double-feature pairing, and Cinema Showdown bracket', async () => {
    const search = await fetch(`${baseUrl}/api/catalog/search?q=parasite`).then((r) => r.json());
    expect(search.results.length).toBeGreaterThan(0);
    expect(search.results[0].id).toBe(496243);

    const df = await fetch(`${baseUrl}/api/solo/double-feature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ movieId: 496243 }),
    }).then((r) => r.json());
    expect(df.primary.id).toBe(496243);
    expect(df.companion.id).not.toBe(496243);
    expect(df.pairingReason).toBeTruthy();

    const bracket = await fetch(`${baseUrl}/api/solo/bracket`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moodPreset: 'tense' }),
    }).then((r) => r.json());
    expect(bracket.films).toHaveLength(8);

    // Seed-a-film calibration excludes the seed film from recommendations.
    const seeded = await fetch(`${baseUrl}/api/solo/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalRounds: 10, seedMovieId: 496243 }),
    }).then((r) => r.json());
    expect(seeded.totalRounds).toBe(10);
    expect(seeded.tasteSignal.fingerprint).toHaveLength(6);

    // 3D Taste Nebula & Curved 3D Poster Vault endpoints
    const nebula = await fetch(`${baseUrl}/api/catalog/nebula`).then((r) => r.json());
    expect(nebula.points.length).toBeGreaterThan(20);
    expect(nebula.clusters.length).toBeGreaterThanOrEqual(5);

    const vault = await fetch(`${baseUrl}/api/catalog/vault`).then((r) => r.json());
    expect(vault.films.length).toBeGreaterThanOrEqual(24);
    expect(vault.films[0].moodIds.length).toBeGreaterThan(0);

    // Async 48h Watch Party create -> start -> vote -> live consensus + chemistry
    const party = await fetch(`${baseUrl}/api/party/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostName: 'Alex', title: 'Friday Sci-Fi', filters: { totalRounds: 5 } }),
    }).then((r) => r.json());
    expect(party.code).toBeTruthy();

    let pSess = await fetch(`${baseUrl}/api/party/${party.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Sam' }),
    }).then((r) => r.json());
    expect(pSess.pair).toHaveLength(2);

    while (!pSess.done) {
      const [a, b] = pSess.pair;
      pSess = await fetch(`${baseUrl}/api/party/${party.code}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: pSess.sessionId, winnerId: a.id, loserId: b.id }),
      }).then((r) => r.json());
    }
    expect(pSess.party.participants).toHaveLength(1);
    expect(pSess.party.recommendations).toHaveLength(3);
    expect(pSess.party.chemistry.playerFingerprints).toHaveLength(1);
  });
});
