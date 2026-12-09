export const PHASES = Object.freeze({
  LOBBY: 'lobby',
  CALIBRATING: 'calibrating',
  SHOWDOWN: 'showdown',
  CONSENSUS: 'consensus',
});

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L, O
export const ROOM_CODE_LENGTH = 4;

export const LIMITS = Object.freeze({
  maxPlayers: 8,
  nameMaxLength: 20,
  minRoundCount: 5,
  defaultRoundCount: 6,
  maxRoundCount: 10,
});

export const DEFAULT_TIMINGS = Object.freeze({
  reconnectGraceMs: 30_000,
  idleRoomMs: 30 * 60 * 1_000,
});

export const ERRORS = Object.freeze({
  ROOM_NOT_FOUND: 'room_not_found',
  ROOM_FULL: 'room_full',
  GAME_IN_PROGRESS: 'game_in_progress',
  INVALID_NAME: 'invalid_name',
  NOT_HOST: 'not_host',
  WRONG_PHASE: 'wrong_phase',
  ALREADY_FINISHED: 'already_finished',
  EMPTY_POOL: 'empty_pool',
  RATE_LIMITED: 'rate_limited',
  INVALID_SESSION: 'invalid_session',
  NOT_IN_ROOM: 'not_in_room',
  UNKNOWN_PLAYER: 'unknown_player',
  BAD_REQUEST: 'bad_request',
});
