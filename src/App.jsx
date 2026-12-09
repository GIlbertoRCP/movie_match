import React from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { GameProvider } from './game/GameContext';
import ServerColdStartBanner from './components/ServerColdStartBanner';
import GameScreens from './components/game/GameScreens';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <GameProvider>
          <ServerColdStartBanner />
          <GameScreens />
        </GameProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
