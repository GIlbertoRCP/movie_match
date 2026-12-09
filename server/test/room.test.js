import { describe, it, expect } from 'vitest';
import { createRoom, reduce, toPublicState } from '../game/room.js';
import { ERRORS, PHASES } from '../game/constants.js';
import { CONSENSUS_MODES } from '../engine/consensus.js';

function dispatch(state, event) {
  const out = reduce(state, { now: 1_000, ...event });
  if (out.error) throw new Error(out.error);
  return out.state;
}

describe('v2 multiplayer room reducer', () => {
  it('makes the first player host and deduplicates names', () => {
    let state = createRoom({ code: 'ABCD', now: 100 });
    state = dispatch(state, { type: 'join', playerId: 'p1', name: '  Alex  ' });
    state = dispatch(state, { type: 'join', playerId: 'p2', name: 'Alex' });
    expect(state.hostId).toBe('p1');
    expect(state.players.p1.name).toBe('Alex');
    expect(state.players.p2.name).toBe('Alex 2');
  });

  it('rejects empty names, late joins during calibration, and non-host start', () => {
    let state = createRoom({ code: 'ABCD', now: 100 });
    expect(reduce(state, { type: 'join', playerId: 'p1', name: '   ', now: 100 }).error).toBe(
      ERRORS.INVALID_NAME
    );

    state = dispatch(state, { type: 'join', playerId: 'p1', name: 'Alex' });
    state = dispatch(state, { type: 'join', playerId: 'p2', name: 'Sam' });
    expect(
      reduce(state, { type: 'start', playerId: 'p2', poolSize: 40, totalRounds: 6, now: 200 }).error
    ).toBe(ERRORS.NOT_HOST);

    state = dispatch(state, { type: 'start', playerId: 'p1', poolSize: 40, totalRounds: 6, now: 200 });
    expect(state.phase).toBe(PHASES.CALIBRATING);
    expect(reduce(state, { type: 'join', playerId: 'p3', name: 'Jo', now: 210 }).error).toBe(
      ERRORS.GAME_IN_PROGRESS
    );
  });

  it('transitions to consensus when all connected players finish or on host compute_now', () => {
    let state = createRoom({ code: 'ABCD', now: 100 });
    state = dispatch(state, { type: 'join', playerId: 'p1', name: 'Alex' });
    state = dispatch(state, { type: 'join', playerId: 'p2', name: 'Sam' });
    state = dispatch(state, { type: 'start', playerId: 'p1', poolSize: 40, totalRounds: 5, now: 200 });

    state = dispatch(state, { type: 'vote_progress', playerId: 'p1', roundsDone: 5, finished: true, now: 300 });
    expect(state.phase).toBe(PHASES.CALIBRATING);

    // If p2 disconnects while p1 is already finished, remaining connected players are all done -> consensus!
    state = dispatch(state, { type: 'disconnect', playerId: 'p2', now: 350 });
    expect(state.phase).toBe(PHASES.CONSENSUS);
  });

  it('supports host compute_now, consensus mode toggling, and movie exclusion', () => {
    let state = createRoom({ code: 'ABCD', now: 100 });
    state = dispatch(state, { type: 'join', playerId: 'p1', name: 'Alex' });
    state = dispatch(state, { type: 'join', playerId: 'p2', name: 'Sam' });
    state = dispatch(state, { type: 'start', playerId: 'p1', poolSize: 40, totalRounds: 6, now: 200 });

    state = dispatch(state, { type: 'compute_now', playerId: 'p1', now: 300 });
    expect(state.phase).toBe(PHASES.CONSENSUS);
    expect(state.consensusMode).toBe(CONSENSUS_MODES.NASH);

    expect(
      reduce(state, { type: 'set_consensus_mode', playerId: 'p2', mode: CONSENSUS_MODES.EGALITARIAN, now: 310 }).error
    ).toBe(ERRORS.NOT_HOST);

    state = dispatch(state, {
      type: 'set_consensus_mode',
      playerId: 'p1',
      mode: CONSENSUS_MODES.EGALITARIAN,
      now: 320,
    });
    expect(state.consensusMode).toBe(CONSENSUS_MODES.EGALITARIAN);

    state = dispatch(state, { type: 'exclude_movie', playerId: 'p2', movieId: 496243, now: 330 });
    expect(state.excludedMovieIds).toEqual([496243]);

    const pub = toPublicState(state, 'p1', { now: 340, consensus: { mode: 'egalitarian', recommendations: [] } });
    expect(pub.phase).toBe(PHASES.CONSENSUS);
    expect(pub.consensusMode).toBe(CONSENSUS_MODES.EGALITARIAN);
  });

  it('re-elects host on disconnect and lets host update shared filters', () => {
    let state = createRoom({ code: 'ABCD', now: 100 });
    state = dispatch(state, { type: 'join', playerId: 'p1', name: 'Alex' });
    state = dispatch(state, { type: 'join', playerId: 'p2', name: 'Sam' });

    state = dispatch(state, {
      type: 'set_filters',
      playerId: 'p1',
      filters: { providers: [8, 1899], maxRuntime: 120, moodPreset: 'tense', totalRounds: 5 },
      now: 150,
    });
    expect(state.filters.providers).toEqual([8, 1899]);
    expect(state.filters.maxRuntime).toBe(120);
    expect(state.totalRounds).toBe(5);

    state = dispatch(state, { type: 'disconnect', playerId: 'p1', now: 200 });
    expect(state.hostId).toBe('p2');
  });
});
