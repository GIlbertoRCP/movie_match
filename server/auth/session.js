// Stateless HMAC-SHA256 session token signer/verifier using Node built-in crypto.
// Works cleanly via Authorization: Bearer <token> across cross-origin Render deployments
// as well as localhost, with zero external JWT dependencies.

import crypto from 'crypto';

const DEFAULT_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
let ephemeralSecret = null;

function getSecret(explicitSecret) {
  if (explicitSecret) return explicitSecret;
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (!ephemeralSecret) {
    // Stable within process lifetime; set SESSION_SECRET in production Render env.
    ephemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralSecret;
}

function b64urlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function b64urlDecode(str) {
  const pad = (4 - (str.length % 4)) % 4;
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signSessionToken(payload, { secret, ttlSec = DEFAULT_TTL_SEC, nowSec = Math.floor(Date.now() / 1000) } = {}) {
  const header = b64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64urlEncode(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + ttlSec,
    })
  );
  const data = `${header}.${body}`;
  const sig = b64urlEncode(crypto.createHmac('sha256', getSecret(secret)).update(data).digest());
  return `${data}.${sig}`;
}

export function verifySessionToken(token, { secret, nowSec = Math.floor(Date.now() / 1000) } = {}) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expected = b64urlEncode(crypto.createHmac('sha256', getSecret(secret)).update(data).digest());
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(b64urlDecode(body));
    if (!parsed || typeof parsed !== 'object' || !parsed.uid) return null;
    if (typeof parsed.exp === 'number' && parsed.exp < nowSec) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const auth = req.headers?.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookie = req.headers?.cookie || '';
  const match = cookie.match(/(?:^|;\s*)mm_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}
