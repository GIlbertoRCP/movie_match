// Sliding-window in-memory rate limiter for authentication endpoints.
// Prevents brute-force password guessing and credential stuffing per IP + identifier.

export function createAuthRateLimiter({
  windowMs = 15 * 60 * 1000, // 15 minutes
  maxAttempts = 10,
  clock = () => Date.now(),
} = {}) {
  const buckets = new Map(); // key -> number[] timestamps

  function prune(timestamps, now) {
    const cutoff = now - windowMs;
    let firstValid = 0;
    while (firstValid < timestamps.length && timestamps[firstValid] <= cutoff) {
      firstValid++;
    }
    return firstValid > 0 ? timestamps.slice(firstValid) : timestamps;
  }

  const sweepTimer = setInterval(() => {
    const now = clock();
    for (const [k, list] of buckets) {
      const next = prune(list, now);
      if (next.length === 0) buckets.delete(k);
      else buckets.set(k, next);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  sweepTimer.unref?.();

  return {
    check(key) {
      const now = clock();
      const list = prune(buckets.get(key) || [], now);
      if (list.length === 0) {
        buckets.delete(key);
        return { allowed: true, remaining: maxAttempts, retryAfterSec: 0 };
      }
      buckets.set(key, list);
      if (list.length >= maxAttempts) {
        const retryAfterSec = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
        return { allowed: false, remaining: 0, retryAfterSec };
      }
      return { allowed: true, remaining: maxAttempts - list.length, retryAfterSec: 0 };
    },

    recordFailure(key) {
      const now = clock();
      const list = prune(buckets.get(key) || [], now);
      list.push(now);
      buckets.set(key, list);
    },

    reset(key) {
      buckets.delete(key);
    },
  };
}
