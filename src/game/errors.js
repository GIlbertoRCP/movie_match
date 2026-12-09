// User-facing copy for server error codes.
const MESSAGES = {
  room_not_found: "There's no room with that code. Check the letters and try again.",
  room_full: 'That room is full (8 players).',
  game_in_progress: 'Calibration is already underway in that room. Join after the reveal.',
  invalid_name: 'Enter a name to join the room.',
  not_host: 'Only the host can do that.',
  wrong_phase: 'Hold on, the room has moved to the next step.',
  already_finished: 'You already finished your calibration.',
  empty_pool: 'No movies match these filters. Try relaxing a streaming service, runtime, or decade.',
  rate_limited: 'Slow down a beat before tapping again.',
  invalid_session: 'Your seat in that room has expired. Join again with the code.',
  not_in_room: "You're not in a room any more.",
  session_not_found: 'Your solo session expired. Start a fresh calibration.',
  bad_request: 'Something went wrong. Try again.',
  offline: "Can't reach the MovieMatch server. Check your connection.",
  replaced: 'You opened this room in another tab, so this one stepped aside.',
};

export function errorMessage(code) {
  return MESSAGES[code] ?? (typeof code === 'string' && code.length > 0 ? code : MESSAGES.bad_request);
}
