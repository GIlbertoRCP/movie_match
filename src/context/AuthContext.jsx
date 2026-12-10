import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './auth';
import {
  changePasswordApi,
  deleteAccountApi,
  fetchAuthConfig,
  fetchCurrentUser,
  fetchFriendQuickOverlapApi,
  fetchFriendsApi,
  loginAccountApi,
  logoutApi,
  patchProfileApi,
  readAuthToken,
  registerAccountApi,
  removeFriendApi,
  respondFriendRequestApi,
  revokeSessionsApi,
  searchUsersApi,
  sendFriendRequestApi,
  writeAuthToken,
} from '../api/authApi';

const EMPTY_FRIENDS = { friends: [], incomingRequests: [], outgoingRequests: [] };

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readAuthToken);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(readAuthToken()));
  const [authConfig, setAuthConfig] = useState({ method: 'password', storageMode: 'file' });
  const [friendsData, setFriendsData] = useState(EMPTY_FRIENDS);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Load server auth capabilities (Google Client ID / local dev mode).
  useEffect(() => {
    let active = true;
    fetchAuthConfig()
      .then((cfg) => {
        if (active) setAuthConfig(cfg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const refreshFriends = useCallback(async () => {
    if (!readAuthToken()) {
      setFriendsData(EMPTY_FRIENDS);
      return EMPTY_FRIENDS;
    }
    try {
      const data = await fetchFriendsApi();
      setFriendsData(data);
      return data;
    } catch {
      return EMPTY_FRIENDS;
    }
  }, []);

  // Restore saved session on boot.
  useEffect(() => {
    let active = true;
    if (!token) {
      setLoading(false);
      setUser(null);
      setFriendsData(EMPTY_FRIENDS);
      return undefined;
    }
    setLoading(true);
    fetchCurrentUser(token)
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        refreshFriends();
      })
      .catch(() => {
        if (!active) return;
        writeAuthToken(null);
        setToken(null);
        setUser(null);
        setFriendsData(EMPTY_FRIENDS);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, refreshFriends]);

  const completeSignIn = useCallback(
    (res) => {
      writeAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
      setAuthModalOpen(false);
      refreshFriends();
      return res.user;
    },
    [refreshFriends]
  );

  const register = useCallback(
    async ({ name, email, password, handle }, localData = null) => {
      const res = await registerAccountApi({ name, email, password, handle, localData });
      return completeSignIn(res);
    },
    [completeSignIn]
  );

  const login = useCallback(
    async ({ identifier, password }, localData = null) => {
      const res = await loginAccountApi({ identifier, password, localData });
      return completeSignIn(res);
    },
    [completeSignIn]
  );

  const signOut = useCallback(async () => {
    try {
      await logoutApi();
    } catch {
      // ignore
    }
    writeAuthToken(null);
    setToken(null);
    setUser(null);
    setFriendsData(EMPTY_FRIENDS);
  }, []);

  const changePassword = useCallback(
    async ({ currentPassword, newPassword }) => {
      const res = await changePasswordApi({ currentPassword, newPassword });
      writeAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const revokeOtherSessions = useCallback(async () => {
    const res = await revokeSessionsApi();
    writeAuthToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const deleteAccount = useCallback(async ({ password }) => {
    await deleteAccountApi({ password });
    writeAuthToken(null);
    setToken(null);
    setUser(null);
    setFriendsData(EMPTY_FRIENDS);
  }, []);

  const syncProfile = useCallback(async (patch) => {
    if (!readAuthToken()) return null;
    try {
      const res = await patchProfileApi(patch);
      setUser(res.user);
      return res.user;
    } catch (err) {
      if (err.status === 401) {
        writeAuthToken(null);
        setToken(null);
        setUser(null);
      }
      throw err;
    }
  }, []);

  const sendFriendRequest = useCallback(
    async (payload) => {
      const res = await sendFriendRequestApi(payload);
      await refreshFriends();
      return res;
    },
    [refreshFriends]
  );

  const respondFriendRequest = useCallback(
    async ({ requesterId, accept }) => {
      const res = await respondFriendRequestApi({ requesterId, accept });
      await refreshFriends();
      return res;
    },
    [refreshFriends]
  );

  const removeFriend = useCallback(
    async (friendId) => {
      const res = await removeFriendApi(friendId);
      await refreshFriends();
      return res;
    },
    [refreshFriends]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      authConfig,
      friendsData,
      authModalOpen,
      setAuthModalOpen,
      register,
      login,
      signOut,
      logout: signOut,
      changePassword,
      revokeOtherSessions,
      deleteAccount,
      syncProfile,
      refreshFriends,
      searchUsers: searchUsersApi,
      sendFriendRequest,
      respondFriendRequest,
      removeFriend,
      fetchFriendQuickOverlap: fetchFriendQuickOverlapApi,
    }),
    [
      user,
      token,
      loading,
      authConfig,
      friendsData,
      authModalOpen,
      register,
      login,
      signOut,
      changePassword,
      revokeOtherSessions,
      deleteAccount,
      syncProfile,
      refreshFriends,
      sendFriendRequest,
      respondFriendRequest,
      removeFriend,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
