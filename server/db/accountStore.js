// Dual-mode Account & Friend persistence store for MovieMatch v2:
//   - Production (DATABASE_URL set): PostgreSQL (Render Postgres / Neon / Supabase)
//     with automatic schema bootstrap.
//   - Local dev (default): atomic JSON file store (server/data/accounts.json).
//   - Unit/integration tests (filePath: null): pure in-memory store.

import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ACCOUNTS_FILE = path.resolve(here, '../data/accounts.json');

export function sanitizeHandle(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

function defaultHandleBase(name, email) {
  const fromName = sanitizeHandle(name);
  if (fromName.length >= 3) return fromName;
  const fromEmail = sanitizeHandle(String(email || '').split('@')[0]);
  if (fromEmail.length >= 3) return fromEmail;
  return `cinephile${Math.floor(100 + Math.random() * 900)}`;
}

function defaultUserData() {
  return {
    savedMovies: [],
    seenIds: [],
    diary: [],
    programmes: [],
    providers: [],
    region: 'US',
    useDiaryPrior: true,
    tasteVector: null, // number[] (384-dim rolling long-term taste vector)
    tasteSessions: 0,
  };
}

export function mergeProfileData(existing = {}, incoming = {}) {
  const base = { ...defaultUserData(), ...(existing || {}) };
  if (!incoming || typeof incoming !== 'object') return base;

  // Merge savedMovies (dedupe by movie.id, newest first)
  if (Array.isArray(incoming.savedMovies)) {
    const map = new Map();
    for (const m of [...incoming.savedMovies, ...(base.savedMovies || [])]) {
      if (m && Number.isFinite(Number(m.id)) && !map.has(Number(m.id))) {
        map.set(Number(m.id), {
          id: Number(m.id),
          title: String(m.title || ''),
          year: m.year ?? null,
          runtime: m.runtime ?? null,
          posterUrl: m.posterUrl ?? null,
        });
      }
    }
    base.savedMovies = [...map.values()].slice(0, 250);
  }

  // Merge seenIds
  if (Array.isArray(incoming.seenIds)) {
    base.seenIds = [
      ...new Set([...(base.seenIds || []), ...incoming.seenIds.map(Number).filter(Number.isFinite)]),
    ].slice(0, 1000);
  }

  // Merge Watch Diary (dedupe by id)
  if (Array.isArray(incoming.diary)) {
    const map = new Map();
    for (const d of [...incoming.diary, ...(base.diary || [])]) {
      if (d && Number.isFinite(Number(d.id)) && !map.has(Number(d.id))) {
        map.set(Number(d.id), {
          id: Number(d.id),
          title: String(d.title || ''),
          year: d.year ?? null,
          runtime: d.runtime ?? null,
          posterUrl: d.posterUrl ?? null,
          rating: ['loved', 'liked', 'meh'].includes(d.rating) ? d.rating : 'liked',
          watchedAt: d.watchedAt || new Date().toISOString(),
        });
      }
    }
    base.diary = [...map.values()].slice(0, 300);
  }

  // Merge Past Programmes (dedupe by id, keep newest 20)
  if (Array.isArray(incoming.programmes)) {
    const map = new Map();
    for (const p of [...incoming.programmes, ...(base.programmes || [])]) {
      if (p && p.id && !map.has(p.id)) map.set(p.id, p);
    }
    base.programmes = [...map.values()].slice(0, 20);
  }

  if (Array.isArray(incoming.providers) && incoming.providers.length > 0 && base.providers.length === 0) {
    base.providers = incoming.providers.map(Number).filter(Number.isFinite);
  }
  if (typeof incoming.region === 'string' && /^[A-Z]{2}$/.test(incoming.region)) {
    base.region = incoming.region;
  }
  if (typeof incoming.useDiaryPrior === 'boolean') {
    base.useDiaryPrior = incoming.useDiaryPrior;
  }
  return base;
}

// --- Local JSON / In-Memory Store Adapter ------------------------------------

function createFileAccountStore({ filePath = DEFAULT_ACCOUNTS_FILE } = {}) {
  const users = new Map(); // id -> user
  const friendships = new Map(); // `${a}:${b}` (sorted) -> { id, requesterId, addresseeId, status, createdAt, updatedAt }
  let initialized = false;

  const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);

  async function init() {
    if (initialized) return;
    initialized = true;
    if (!filePath) return;
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      for (const u of parsed.users || []) users.set(u.id, u);
      for (const f of parsed.friendships || []) friendships.set(pairKey(f.requesterId, f.addresseeId), f);
    } catch {
      // Fresh store.
    }
  }

  async function persist() {
    if (!filePath) return;
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const payload = JSON.stringify(
      {
        version: 1,
        users: [...users.values()],
        friendships: [...friendships.values()],
      },
      null,
      2
    );
    const tmp = `${filePath}.tmp`;
    await fs.writeFile(tmp, payload, 'utf8');
    await fs.rename(tmp, filePath);
  }

  function allocateUniqueHandle(base, excludeUserId = null) {
    const taken = new Set(
      [...users.values()]
        .filter((u) => u.id !== excludeUserId)
        .map((u) => u.handle.toLowerCase())
    );
    if (!taken.has(base)) return base;
    for (let n = 2; n < 10_000; n++) {
      const candidate = `${base.slice(0, 20 - String(n).length)}${n}`;
      if (!taken.has(candidate)) return candidate;
    }
    return `user${crypto.randomBytes(3).toString('hex')}`;
  }

  return {
    mode: filePath ? 'file' : 'memory',
    init,

    async getUserById(id) {
      await init();
      return users.get(id) || null;
    },

    async getUserByHandle(handle) {
      await init();
      const norm = sanitizeHandle(handle);
      if (!norm) return null;
      for (const u of users.values()) {
        if (u.handle.toLowerCase() === norm) return u;
      }
      return null;
    },

    async getUserByEmail(email) {
      await init();
      const norm = String(email || '').trim().toLowerCase();
      if (!norm) return null;
      for (const u of users.values()) {
        if (u.email && u.email.toLowerCase() === norm) return u;
      }
      return null;
    },

    async getUserByIdentifier(identifier) {
      await init();
      const raw = String(identifier || '').trim();
      if (!raw) return null;
      if (raw.includes('@') && !raw.startsWith('@')) {
        return this.getUserByEmail(raw);
      }
      return this.getUserByHandle(raw);
    },

    async createPasswordUser({ email, passwordHash, name, preferredHandle = null, localData = null }) {
      await init();
      const normEmail = String(email || '').trim().toLowerCase();
      if (!normEmail) throw new Error('A valid email address is required.');
      for (const u of users.values()) {
        if (u.email && u.email.toLowerCase() === normEmail) {
          const err = new Error('An account with that email already exists.');
          err.code = 'email_taken';
          throw err;
        }
      }

      let handle;
      if (preferredHandle) {
        const cleaned = sanitizeHandle(preferredHandle);
        if (cleaned.length < 3) {
          throw new Error('Handle must be at least 3 letters or numbers.');
        }
        for (const u of users.values()) {
          if (u.handle.toLowerCase() === cleaned) {
            const err = new Error(`@${cleaned} is already taken.`);
            err.code = 'handle_taken';
            throw err;
          }
        }
        handle = cleaned;
      } else {
        handle = allocateUniqueHandle(defaultHandleBase(name, normEmail));
      }

      const now = new Date().toISOString();
      const id = crypto.randomUUID();
      const user = {
        id,
        email: normEmail,
        passwordHash,
        tokenVersion: 1,
        name: String(name || 'Cinephile').trim().slice(0, 40) || 'Cinephile',
        handle,
        avatarUrl: null,
        data: mergeProfileData(defaultUserData(), localData),
        createdAt: now,
        updatedAt: now,
      };
      users.set(id, user);
      await persist();
      return user;
    },

    async mergeLocalDataIntoUser(userId, localData) {
      await init();
      const existing = users.get(userId);
      if (!existing || !localData) return existing || null;
      const updated = {
        ...existing,
        data: mergeProfileData(existing.data, localData),
        updatedAt: new Date().toISOString(),
      };
      users.set(userId, updated);
      await persist();
      return updated;
    },

    async updateUser(userId, patch = {}) {
      await init();
      const existing = users.get(userId);
      if (!existing) return null;
      const now = new Date().toISOString();

      let nextHandle = existing.handle;
      if (typeof patch.handle === 'string') {
        const cleaned = sanitizeHandle(patch.handle);
        if (cleaned.length < 3) throw new Error('Handle must be at least 3 letters or numbers.');
        for (const u of users.values()) {
          if (u.id !== userId && u.handle.toLowerCase() === cleaned) {
            throw new Error(`@${cleaned} is already taken.`);
          }
        }
        nextHandle = cleaned;
      }

      const nextName =
        typeof patch.name === 'string' && patch.name.trim()
          ? patch.name.trim().slice(0, 40)
          : existing.name;

      const nextData = { ...defaultUserData(), ...(existing.data || {}) };
      if (patch.data && typeof patch.data === 'object') {
        if (Array.isArray(patch.data.savedMovies)) nextData.savedMovies = patch.data.savedMovies.slice(0, 250);
        if (Array.isArray(patch.data.seenIds)) {
          nextData.seenIds = [...new Set(patch.data.seenIds.map(Number).filter(Number.isFinite))].slice(0, 1000);
        }
        if (Array.isArray(patch.data.diary)) nextData.diary = patch.data.diary.slice(0, 300);
        if (Array.isArray(patch.data.programmes)) nextData.programmes = patch.data.programmes.slice(0, 20);
        if (Array.isArray(patch.data.providers)) {
          nextData.providers = patch.data.providers.map(Number).filter(Number.isFinite);
        }
        if (typeof patch.data.region === 'string' && /^[A-Z]{2}$/.test(patch.data.region)) {
          nextData.region = patch.data.region;
        }
        if (typeof patch.data.useDiaryPrior === 'boolean') {
          nextData.useDiaryPrior = patch.data.useDiaryPrior;
        }
        if (Array.isArray(patch.data.tasteVector)) {
          nextData.tasteVector = patch.data.tasteVector;
        }
        if (typeof patch.data.tasteSessions === 'number') {
          nextData.tasteSessions = patch.data.tasteSessions;
        }
      }

      const updated = {
        ...existing,
        name: nextName,
        handle: nextHandle,
        data: nextData,
        updatedAt: now,
      };
      users.set(userId, updated);
      await persist();
      return updated;
    },

    async updatePasswordHash(userId, passwordHash) {
      await init();
      const existing = users.get(userId);
      if (!existing) return null;
      const updated = {
        ...existing,
        passwordHash,
        tokenVersion: (Number(existing.tokenVersion) || 1) + 1,
        updatedAt: new Date().toISOString(),
      };
      users.set(userId, updated);
      await persist();
      return updated;
    },

    async bumpTokenVersion(userId) {
      await init();
      const existing = users.get(userId);
      if (!existing) return null;
      const updated = {
        ...existing,
        tokenVersion: (Number(existing.tokenVersion) || 1) + 1,
        updatedAt: new Date().toISOString(),
      };
      users.set(userId, updated);
      await persist();
      return updated;
    },

    async deleteUser(userId) {
      await init();
      const existed = users.delete(userId);
      for (const [k, rec] of friendships) {
        if (rec.requesterId === userId || rec.addresseeId === userId) {
          friendships.delete(k);
        }
      }
      if (existed) await persist();
      return existed;
    },

    async searchUsers(query, excludeUserId, limit = 8) {
      await init();
      const q = String(query || '').trim().toLowerCase().replace(/^@+/, '');
      if (!q) return [];
      const matches = [];
      for (const u of users.values()) {
        if (u.id === excludeUserId) continue;
        const h = u.handle.toLowerCase();
        const n = u.name.toLowerCase();
        if (h.includes(q) || n.includes(q)) {
          matches.push({
            user: u,
            score: h === q ? 100 : h.startsWith(q) ? 80 : n.startsWith(q) ? 60 : 30,
          });
        }
      }
      matches.sort((a, b) => b.score - a.score);
      return matches.slice(0, limit).map((m) => m.user);
    },

    async sendFriendRequest(fromUserId, toUserId) {
      await init();
      if (fromUserId === toUserId) throw new Error('Cannot add yourself as a friend.');
      if (!users.has(fromUserId) || !users.has(toUserId)) throw new Error('User not found.');
      const key = pairKey(fromUserId, toUserId);
      const existing = friendships.get(key);
      const now = new Date().toISOString();

      if (existing) {
        if (existing.status === 'accepted') return existing;
        // Mutual request auto-accepts!
        if (existing.addresseeId === fromUserId) {
          const accepted = { ...existing, status: 'accepted', updatedAt: now };
          friendships.set(key, accepted);
          await persist();
          return accepted;
        }
        return existing;
      }

      const rec = {
        requesterId: fromUserId,
        addresseeId: toUserId,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      friendships.set(key, rec);
      await persist();
      return rec;
    },

    async respondFriendRequest(userId, requesterId, accept) {
      await init();
      const key = pairKey(userId, requesterId);
      const existing = friendships.get(key);
      if (!existing || existing.status !== 'pending' || existing.addresseeId !== userId) {
        throw new Error('Friend request not found.');
      }
      if (!accept) {
        friendships.delete(key);
        await persist();
        return { removed: true };
      }
      const accepted = { ...existing, status: 'accepted', updatedAt: new Date().toISOString() };
      friendships.set(key, accepted);
      await persist();
      return accepted;
    },

    async removeFriend(userId, otherUserId) {
      await init();
      const key = pairKey(userId, otherUserId);
      const existed = friendships.delete(key);
      if (existed) await persist();
      return { removed: existed };
    },

    async areFriends(a, b) {
      await init();
      const rec = friendships.get(pairKey(a, b));
      return Boolean(rec && rec.status === 'accepted');
    },

    async listFriendsAndRequests(userId) {
      await init();
      const friends = [];
      const incoming = [];
      const outgoing = [];
      for (const rec of friendships.values()) {
        if (rec.requesterId !== userId && rec.addresseeId !== userId) continue;
        const otherId = rec.requesterId === userId ? rec.addresseeId : rec.requesterId;
        const other = users.get(otherId);
        if (!other) continue;
        if (rec.status === 'accepted') {
          friends.push(other);
        } else if (rec.addresseeId === userId) {
          incoming.push({ user: other, createdAt: rec.createdAt });
        } else {
          outgoing.push({ user: other, createdAt: rec.createdAt });
        }
      }
      return { friends, incoming, outgoing };
    },

    async close() {},
  };
}

// --- PostgreSQL Store Adapter (Production Render / Neon / Supabase) ----------

function createPostgresAccountStore({ databaseUrl }) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false },
  });
  let initialized = false;

  const pairOrder = (a, b) => (a < b ? [a, b] : [b, a]);

  const mapRow = (row) =>
    row
      ? {
          id: row.id,
          email: row.email,
          passwordHash: row.password_hash || null,
          tokenVersion: Number(row.token_version) || 1,
          name: row.name,
          handle: row.handle,
          avatarUrl: row.avatar_url,
          data: row.data || defaultUserData(),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
      : null;

  async function init() {
    if (initialized) return;
    initialized = true;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS mm_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE,
        password_hash TEXT,
        token_version INT NOT NULL DEFAULT 1,
        name TEXT NOT NULL,
        handle TEXT UNIQUE NOT NULL,
        avatar_url TEXT,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE mm_users ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE mm_users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 1;
      CREATE TABLE IF NOT EXISTS mm_friendships (
        user_a TEXT NOT NULL REFERENCES mm_users(id) ON DELETE CASCADE,
        user_b TEXT NOT NULL REFERENCES mm_users(id) ON DELETE CASCADE,
        requester_id TEXT NOT NULL,
        addressee_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_a, user_b)
      );
    `);
  }

  async function allocateUniqueHandle(base) {
    for (let n = 1; n < 500; n++) {
      const candidate = n === 1 ? base : `${base.slice(0, 20 - String(n).length)}${n}`;
      const { rowCount } = await pool.query('SELECT 1 FROM mm_users WHERE LOWER(handle) = $1', [candidate]);
      if (rowCount === 0) return candidate;
    }
    return `user${crypto.randomBytes(3).toString('hex')}`;
  }

  return {
    mode: 'postgres',
    init,

    async getUserById(id) {
      await init();
      const { rows } = await pool.query('SELECT * FROM mm_users WHERE id = $1', [id]);
      return mapRow(rows[0]);
    },

    async getUserByHandle(handle) {
      await init();
      const norm = sanitizeHandle(handle);
      if (!norm) return null;
      const { rows } = await pool.query('SELECT * FROM mm_users WHERE LOWER(handle) = $1', [norm]);
      return mapRow(rows[0]);
    },

    async getUserByEmail(email) {
      await init();
      const norm = String(email || '').trim().toLowerCase();
      if (!norm) return null;
      const { rows } = await pool.query('SELECT * FROM mm_users WHERE LOWER(email) = $1', [norm]);
      return mapRow(rows[0]);
    },

    async getUserByIdentifier(identifier) {
      await init();
      const raw = String(identifier || '').trim();
      if (!raw) return null;
      if (raw.includes('@') && !raw.startsWith('@')) {
        return this.getUserByEmail(raw);
      }
      return this.getUserByHandle(raw);
    },

    async createPasswordUser({ email, passwordHash, name, preferredHandle = null, localData = null }) {
      await init();
      const normEmail = String(email || '').trim().toLowerCase();
      if (!normEmail) throw new Error('A valid email address is required.');
      const existingEmail = await pool.query('SELECT 1 FROM mm_users WHERE LOWER(email) = $1', [normEmail]);
      if (existingEmail.rowCount > 0) {
        const err = new Error('An account with that email already exists.');
        err.code = 'email_taken';
        throw err;
      }

      let handle;
      if (preferredHandle) {
        const cleaned = sanitizeHandle(preferredHandle);
        if (cleaned.length < 3) {
          throw new Error('Handle must be at least 3 letters or numbers.');
        }
        const existingHandle = await pool.query('SELECT 1 FROM mm_users WHERE LOWER(handle) = $1', [cleaned]);
        if (existingHandle.rowCount > 0) {
          const err = new Error(`@${cleaned} is already taken.`);
          err.code = 'handle_taken';
          throw err;
        }
        handle = cleaned;
      } else {
        handle = await allocateUniqueHandle(defaultHandleBase(name, normEmail));
      }

      const id = crypto.randomUUID();
      const data = mergeProfileData(defaultUserData(), localData);
      const { rows: inserted } = await pool.query(
        'INSERT INTO mm_users (id, email, password_hash, name, handle, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb) RETURNING *',
        [id, normEmail, passwordHash, String(name || 'Cinephile').trim().slice(0, 40) || 'Cinephile', handle, JSON.stringify(data)]
      );
      return mapRow(inserted[0]);
    },

    async mergeLocalDataIntoUser(userId, localData) {
      await init();
      const existing = await this.getUserById(userId);
      if (!existing || !localData) return existing;
      const merged = mergeProfileData(existing.data, localData);
      const { rows } = await pool.query(
        'UPDATE mm_users SET data = $2::jsonb, updated_at = NOW() WHERE id = $1 RETURNING *',
        [userId, JSON.stringify(merged)]
      );
      return mapRow(rows[0]);
    },

    async updateUser(userId, patch = {}) {
      await init();
      const existing = await this.getUserById(userId);
      if (!existing) return null;

      let nextHandle = existing.handle;
      if (typeof patch.handle === 'string') {
        const cleaned = sanitizeHandle(patch.handle);
        if (cleaned.length < 3) throw new Error('Handle must be at least 3 letters or numbers.');
        const { rowCount } = await pool.query(
          'SELECT 1 FROM mm_users WHERE LOWER(handle) = $1 AND id <> $2',
          [cleaned, userId]
        );
        if (rowCount > 0) throw new Error(`@${cleaned} is already taken.`);
        nextHandle = cleaned;
      }

      const nextName =
        typeof patch.name === 'string' && patch.name.trim()
          ? patch.name.trim().slice(0, 40)
          : existing.name;

      const nextData = { ...defaultUserData(), ...(existing.data || {}), ...(patch.data || {}) };
      const { rows } = await pool.query(
        'UPDATE mm_users SET name = $2, handle = $3, data = $4::jsonb, updated_at = NOW() WHERE id = $1 RETURNING *',
        [userId, nextName, nextHandle, JSON.stringify(nextData)]
      );
      return mapRow(rows[0]);
    },

    async updatePasswordHash(userId, passwordHash) {
      await init();
      const { rows } = await pool.query(
        'UPDATE mm_users SET password_hash = $2, token_version = token_version + 1, updated_at = NOW() WHERE id = $1 RETURNING *',
        [userId, passwordHash]
      );
      return mapRow(rows[0]);
    },

    async bumpTokenVersion(userId) {
      await init();
      const { rows } = await pool.query(
        'UPDATE mm_users SET token_version = token_version + 1, updated_at = NOW() WHERE id = $1 RETURNING *',
        [userId]
      );
      return mapRow(rows[0]);
    },

    async deleteUser(userId) {
      await init();
      const { rowCount } = await pool.query('DELETE FROM mm_users WHERE id = $1', [userId]);
      return rowCount > 0;
    },

    async searchUsers(query, excludeUserId, limit = 8) {
      await init();
      const q = String(query || '').trim().toLowerCase().replace(/^@+/, '');
      if (!q) return [];
      const { rows } = await pool.query(
        'SELECT * FROM mm_users WHERE id <> $1 AND (LOWER(handle) LIKE $2 OR LOWER(name) LIKE $2) ORDER BY (LOWER(handle) = $3) DESC, (LOWER(handle) LIKE $4) DESC LIMIT $5',
        [excludeUserId, `%${q}%`, q, `${q}%`, limit]
      );
      return rows.map(mapRow);
    },

    async sendFriendRequest(fromUserId, toUserId) {
      await init();
      if (fromUserId === toUserId) throw new Error('Cannot add yourself as a friend.');
      const [ua, ub] = pairOrder(fromUserId, toUserId);
      const { rows } = await pool.query('SELECT * FROM mm_friendships WHERE user_a = $1 AND user_b = $2', [ua, ub]);
      if (rows[0]) {
        if (rows[0].status === 'accepted') return rows[0];
        if (rows[0].addressee_id === fromUserId) {
          const { rows: upd } = await pool.query(
            "UPDATE mm_friendships SET status = 'accepted', updated_at = NOW() WHERE user_a = $1 AND user_b = $2 RETURNING *",
            [ua, ub]
          );
          return upd[0];
        }
        return rows[0];
      }
      const { rows: ins } = await pool.query(
        "INSERT INTO mm_friendships (user_a, user_b, requester_id, addressee_id, status) VALUES ($1, $2, $3, $4, 'pending') RETURNING *",
        [ua, ub, fromUserId, toUserId]
      );
      return ins[0];
    },

    async respondFriendRequest(userId, requesterId, accept) {
      await init();
      const [ua, ub] = pairOrder(userId, requesterId);
      if (!accept) {
        await pool.query(
          "DELETE FROM mm_friendships WHERE user_a = $1 AND user_b = $2 AND addressee_id = $3 AND status = 'pending'",
          [ua, ub, userId]
        );
        return { removed: true };
      }
      const { rows } = await pool.query(
        "UPDATE mm_friendships SET status = 'accepted', updated_at = NOW() WHERE user_a = $1 AND user_b = $2 AND addressee_id = $3 AND status = 'pending' RETURNING *",
        [ua, ub, userId]
      );
      if (!rows[0]) throw new Error('Friend request not found.');
      return rows[0];
    },

    async removeFriend(userId, otherUserId) {
      await init();
      const [ua, ub] = pairOrder(userId, otherUserId);
      const { rowCount } = await pool.query('DELETE FROM mm_friendships WHERE user_a = $1 AND user_b = $2', [ua, ub]);
      return { removed: rowCount > 0 };
    },

    async areFriends(a, b) {
      await init();
      const [ua, ub] = pairOrder(a, b);
      const { rowCount } = await pool.query(
        "SELECT 1 FROM mm_friendships WHERE user_a = $1 AND user_b = $2 AND status = 'accepted'",
        [ua, ub]
      );
      return rowCount > 0;
    },

    async listFriendsAndRequests(userId) {
      await init();
      const { rows } = await pool.query(
        `SELECT f.*, u.*
         FROM mm_friendships f
         JOIN mm_users u ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
         WHERE f.requester_id = $1 OR f.addressee_id = $1`,
        [userId]
      );
      const friends = [];
      const incoming = [];
      const outgoing = [];
      for (const r of rows) {
        const other = mapRow(r);
        if (r.status === 'accepted') friends.push(other);
        else if (r.addressee_id === userId) incoming.push({ user: other, createdAt: r.created_at });
        else outgoing.push({ user: other, createdAt: r.created_at });
      }
      return { friends, incoming, outgoing };
    },

    async close() {
      await pool.end();
    },
  };
}

export function createAccountStore({
  databaseUrl = process.env.DATABASE_URL || null,
  filePath = DEFAULT_ACCOUNTS_FILE,
} = {}) {
  if (databaseUrl) {
    return createPostgresAccountStore({ databaseUrl });
  }
  return createFileAccountStore({ filePath });
}
