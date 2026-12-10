// Client REST helpers for Google Sign-In, Cloud Screening Room sync, and Friends Graph.

import { BACKEND_API } from '../config';

const TOKEN_KEY = 'movie-match:auth-token';

export function readAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function writeAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function authRequest(path, options = {}) {
  const token = options.token !== undefined ? options.token : readAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BACKEND_API}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data.error || 'bad_request';
    throw err;
  }
  return data;
}

export function fetchAuthConfig() {
  return authRequest('/auth/config', { token: null });
}

export function registerAccountApi({ name, email, password, handle, localData }) {
  return authRequest('/auth/register', {
    method: 'POST',
    token: null,
    body: JSON.stringify({ name, email, password, handle, localData }),
  });
}

export function loginAccountApi({ identifier, password, localData }) {
  return authRequest('/auth/login', {
    method: 'POST',
    token: null,
    body: JSON.stringify({ identifier, password, localData }),
  });
}

export function fetchCurrentUser(token) {
  return authRequest('/auth/me', { token });
}

export function logoutApi() {
  return authRequest('/auth/logout', { method: 'POST' });
}

export function changePasswordApi({ currentPassword, newPassword }) {
  return authRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export function revokeSessionsApi() {
  return authRequest('/auth/revoke-sessions', { method: 'POST' });
}

export function deleteAccountApi({ password }) {
  return authRequest('/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password }),
  });
}

export function patchProfileApi(patch) {
  return authRequest('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function fetchFriendsApi() {
  return authRequest('/friends');
}

export function searchUsersApi(q) {
  return authRequest(`/friends/search?q=${encodeURIComponent(q || '')}`);
}

export function sendFriendRequestApi({ handle, userId }) {
  return authRequest('/friends/request', {
    method: 'POST',
    body: JSON.stringify({ handle, userId }),
  });
}

export function respondFriendRequestApi({ requesterId, accept }) {
  return authRequest('/friends/respond', {
    method: 'POST',
    body: JSON.stringify({ requesterId, accept }),
  });
}

export function removeFriendApi(friendId) {
  return authRequest(`/friends/${encodeURIComponent(friendId)}`, {
    method: 'DELETE',
  });
}

export function fetchFriendQuickOverlapApi(friendId, filters = {}) {
  return authRequest(`/friends/${encodeURIComponent(friendId)}/quick-overlap`, {
    method: 'POST',
    body: JSON.stringify({ filters }),
  });
}

export function fetchFriendsBlendApi({ friendIds, mode = 'nash', moodPreset = null, filters = {}, k = 6 }) {
  return authRequest('/friends/blend', {
    method: 'POST',
    body: JSON.stringify({ friendIds, mode, moodPreset, filters, k }),
  });
}
