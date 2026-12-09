import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

export function addHandleFromUrl() {
  const raw = new URLSearchParams(window.location.search).get('add') || '';
  return raw.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 20);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
