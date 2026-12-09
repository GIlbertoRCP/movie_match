import { createContext, useContext } from 'react';

export const GameContext = createContext(null);

export function roomCodeFromUrl() {
  const code = new URLSearchParams(window.location.search).get('room') || '';
  return code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

export function tvCodeFromUrl() {
  const code = new URLSearchParams(window.location.search).get('tv') || '';
  return code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

export function partyCodeFromUrl() {
  const code = new URLSearchParams(window.location.search).get('party') || '';
  return code.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) throw new Error('useGame must be used within a GameProvider');
  return context;
}
