import React from 'react';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { GameProvider } from './game/GameContext';
import ServerColdStartBanner from './components/ServerColdStartBanner';
import GameScreens from './components/game/GameScreens';

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <GameProvider>
            <ServerColdStartBanner />
            <GameScreens />
          </GameProvider>
        </AuthProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
