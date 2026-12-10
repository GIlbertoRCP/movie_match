import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as createClient } from 'socket.io-client';
import { createGameServer } from '../app.js';

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 4_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);
    function onEvent(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, onEvent);
        resolve(payload);
      }
    }
    socket.on(event, onEvent);
  });
}

describe('Multiplayer consensus room integration (Socket.io)', () => {
  let server;
  let url;
  let clients = [];

  beforeEach(async () => {
    clients = [];
    server = createGameServer({
      timings: { reconnectGraceMs: 250, idleRoomMs: 60_000 },
      logger: { error: () => {}, info: () => {} },
    });
    await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = server.httpServer.address();
    url = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    await server.close();
  });

  async function connectClient() {
    const socket = createClient(url, { transports: ['websocket'] });
    clients.push(socket);
    await waitForEvent(socket, 'connect');
    return socket;
  }

  it('runs parallel 3-player calibration to Nash consensus and supports live mode toggle & reroll', async () => {
    const [host, p2, p3] = await Promise.all([connectClient(), connectClient(), connectClient()]);

    const created = await host.emitWithAck('room:create', { name: 'Alex', filters: { totalRounds: 5 } });
    expect(created.ok).toBe(true);
    const code = created.code;

    const j2 = await p2.emitWithAck('room:join', { code, name: 'Sam' });
    const j3 = await p3.emitWithAck('room:join', { code, name: 'Maya' });
    expect(j2.ok).toBe(true);
    expect(j3.ok).toBe(true);

    // Guest merges titles into the room's combined watchlist, then host clears it for full catalog.
    const merged = await p2.emitWithAck('room:watchlist', { text: 'Parasite\nArrival\nSpirited Away' });
    expect(merged.ok).toBe(true);
    expect(merged.added).toBe(3);
    await host.emitWithAck('room:filters', { filters: { watchlistIds: [] } });

    // Track latest state per player.
    const latest = new Map();
    host.on('room:state', (s) => latest.set('host', s));
    p2.on('room:state', (s) => latest.set('p2', s));
    p3.on('room:state', (s) => latest.set('p3', s));

    const startStates = Promise.all([
      waitForEvent(host, 'room:state', (s) => s.phase === 'calibrating' && s.calibration?.pair),
      waitForEvent(p2, 'room:state', (s) => s.phase === 'calibrating' && s.calibration?.pair),
      waitForEvent(p3, 'room:state', (s) => s.phase === 'calibrating' && s.calibration?.pair),
    ]);
    const started = await host.emitWithAck('room:start', { totalRounds: 5 });
    expect(started.ok).toBe(true);
    await startStates;

    const consensusPromise = waitForEvent(host, 'room:consensus');

    // All 3 players complete their 5 independent pairwise rounds concurrently.
    async function finishCalibration(socket, key, pickIndex) {
      for (let r = 0; r < 5; r++) {
        const pair = latest.get(key).calibration.pair;
        const win = pair[pickIndex];
        const lose = pair[1 - pickIndex];
        const nextState =
          r < 4
            ? waitForEvent(
                socket,
                'room:state',
                (s) => s.phase === 'consensus' || s.calibration?.roundsDone === r + 1
              )
            : Promise.resolve();
        const ack = await socket.emitWithAck('room:vote', { winnerId: win.id, loserId: lose.id });
        expect(ack.ok).toBe(true);
        await nextState;
      }
    }

    await Promise.all([
      finishCalibration(host, 'host', 0),
      finishCalibration(p2, 'p2', 1),
      finishCalibration(p3, 'p3', 0),
    ]);

    const consensus = await consensusPromise;
    expect(consensus.mode).toBe('nash');
    expect(consensus.recommendations).toHaveLength(3);
    expect(consensus.recommendations[0].playerScores).toHaveLength(3);

    // Host toggles consensus mode live -> room:consensus re-emits with egalitarian mode.
    const egalPromise = waitForEvent(p2, 'room:consensus', (c) => c.mode === 'egalitarian');
    const toggleAck = await host.emitWithAck('room:consensusMode', { mode: 'egalitarian' });
    expect(toggleAck.ok).toBe(true);
    const egal = await egalPromise;
    expect(egal.mode).toBe('egalitarian');
    expect(egal.recommendations).toHaveLength(3);

    // Reroll / exclude top movie live.
    const excludedId = egal.recommendations[0].movie.id;
    const rerollPromise = waitForEvent(
      p3,
      'room:consensus',
      (c) => !c.recommendations.some((r) => r.movie.id === excludedId)
    );
    const actionAck = await p2.emitWithAck('room:action', { action: 'not_tonight', movieId: excludedId });
    expect(actionAck.ok).toBe(true);
    const rerolled = await rerollPromise;
    expect(rerolled.recommendations.map((r) => r.movie.id)).not.toContain(excludedId);
  });

  it('handles mid-session disconnect, reconnect with session token, and host Compute Now', async () => {
    const [host, guest] = await Promise.all([connectClient(), connectClient()]);
    const created = await host.emitWithAck('room:create', { name: 'Alex' });
    const joined = await guest.emitWithAck('room:join', { code: created.code, name: 'Jordan' });

    const hostCalib = waitForEvent(host, 'room:state', (s) => s.phase === 'calibrating');
    const guestCalib = waitForEvent(guest, 'room:state', (s) => s.phase === 'calibrating');
    await host.emitWithAck('room:start', { totalRounds: 5 });
    const [hState, gState] = await Promise.all([hostCalib, guestCalib]);

    // Guest submits 1 vote then drops mid-session.
    await guest.emitWithAck('room:vote', {
      winnerId: gState.calibration.pair[0].id,
      loserId: gState.calibration.pair[1].id,
    });
    const awayNotice = waitForEvent(
      host,
      'room:state',
      (s) => s.players.some((p) => p.name === 'Jordan' && !p.connected)
    );
    guest.disconnect();
    await awayNotice;

    // Guest reconnects with saved token and recovers their seat & progress!
    const guest2 = await connectClient();
    const resumed = await guest2.emitWithAck('room:resume', {
      code: created.code,
      token: joined.token,
    });
    expect(resumed.ok).toBe(true);
    expect(resumed.state.calibration.roundsDone).toBe(1);

    // Host submits 1 vote and clicks "Compute Now" early.
    await host.emitWithAck('room:vote', {
      winnerId: hState.calibration.pair[0].id,
      loserId: hState.calibration.pair[1].id,
    });
    const earlyConsensus = waitForEvent(guest2, 'room:consensus');
    const computeAck = await host.emitWithAck('room:compute', {});
    expect(computeAck.ok).toBe(true);
    const result = await earlyConsensus;
    expect(result.recommendations).toHaveLength(3);
    expect(result.chemistry.playerFingerprints).toHaveLength(2);

    // Host toggles Spotlight weighting and guest spends Golden Veto.
    const spotPromise = waitForEvent(guest2, 'room:consensus', (c) => c.spotlightPlayerId === created.playerId);
    const spotAck = await host.emitWithAck('room:spotlight', { playerId: created.playerId });
    expect(spotAck.ok).toBe(true);
    await spotPromise;

    const vetoTarget = result.recommendations[0].movie.id;
    const vetoPromise = waitForEvent(
      host,
      'room:consensus',
      (c) => !c.recommendations.some((r) => r.movie.id === vetoTarget)
    );
    const vetoAck = await guest2.emitWithAck('room:finalistVote', { vetoId: vetoTarget });
    expect(vetoAck.ok).toBe(true);
    await vetoPromise;
  });

  it('supports secret dealbreakers, Big-Screen TV spectator, and live Group Showdown bracket', async () => {
    const [host, guest, tv] = await Promise.all([connectClient(), connectClient(), connectClient()]);
    const created = await host.emitWithAck('room:create', { name: 'Alex' });
    await guest.emitWithAck('room:join', { code: created.code, name: 'Maya' });

    // TV joins as read-only spectator
    const tvJoined = await tv.emitWithAck('room:spectate', { code: created.code });
    expect(tvJoined.ok).toBe(true);
    expect(tvJoined.state.you).toBeNull();

    // Guest sets anonymous secret dealbreaker -> TV receives anonymous pill without exposing who set it
    const tvDbUpdate = waitForEvent(tv, 'room:state', (s) => s.dealbreakerCount === 1);
    await guest.emitWithAck('room:dealbreaker', { dealbreaker: { noGenre: 'Horror' } });
    const tvState = await tvDbUpdate;
    expect(tvState.anonymousDealbreakers).toContain('No Horror');

    // Host launches Live Group Showdown (8-film synchronized bracket)
    const sdStart = Promise.all([
      waitForEvent(host, 'room:state', (s) => s.phase === 'showdown' && s.showdown?.pair),
      waitForEvent(guest, 'room:state', (s) => s.phase === 'showdown' && s.showdown?.pair),
    ]);
    const startAck = await host.emitWithAck('room:start', { roomMode: 'showdown' });
    expect(startAck.ok).toBe(true);
    let [hSd] = await sdStart;

    // Both players vote on Match 1 -> advances cleanly to Match 2
    const match2 = waitForEvent(host, 'room:state', (s) => s.showdown?.matchNumber === 2);
    const winnerId = hSd.showdown.pair[0].id;
    await host.emitWithAck('room:bracketVote', { filmId: winnerId });
    await guest.emitWithAck('room:bracketVote', { filmId: winnerId });
    const m2State = await match2;
    expect(m2State.showdown.history).toHaveLength(1);
    expect(m2State.showdown.history[0].winner.id).toBe(winnerId);
  });
});
