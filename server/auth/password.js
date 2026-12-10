// Production-grade password hashing and validation using Node's native crypto.scrypt.
// Zero external dependencies; constant-time verification + dummy verification to prevent timing enumeration.

import crypto from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(crypto.scrypt);

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const SALT_BYTES = 16;

// Precomputed dummy scrypt hash used when an email isn't found during login so
// response timing stays indistinguishable from a real account with a wrong password.
const DUMMY_SALT = '0123456789abcdef0123456789abcdef';
const DUMMY_HASH =
  '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';
const DUMMY_STORED = `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${DUMMY_SALT}$${DUMMY_HASH}`;

const COMMON_WEAK = new Set([
  'password1',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'iloveyou1',
  'moviematch1',
  'admin123',
]);

export function normalizeEmail(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned || cleaned.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return null;
  return cleaned;
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    return { ok: false, message: 'Password is required.' };
  }
  if (password.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters.' };
  }
  if (password.length > 128) {
    return { ok: false, message: 'Password must be 128 characters or fewer.' };
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return { ok: false, message: 'Password must include at least one letter and one number.' };
  }
  if (COMMON_WEAK.has(password.toLowerCase())) {
    return { ok: false, message: 'Please choose a less common password.' };
  }
  return { ok: true };
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derived = await scryptAsync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, nStr, rStr, pStr, salt, expectedHex] = parts;
  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derived = await scryptAsync(password, salt, expectedBuf.length, { N, r, p });
    const derivedBuf = Buffer.from(derived);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(password) {
  await verifyPassword(String(password || 'dummy'), DUMMY_STORED);
  return false;
}
