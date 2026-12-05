import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeMode = 'deep-space' | 'report-light' | 'boardroom';

interface ThemeContextType {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  isReportLight: boolean;
  isBoardroom: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const THEME_STORAGE_KEY = 'openfair_app_theme';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'report-light' || saved === 'boardroom' || saved === 'deep-space') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'deep-space';
  });

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }

    const root = document.documentElement;
    root.classList.remove('dark', 'light', 'theme-deep-space', 'theme-report-light', 'theme-boardroom');
    root.removeAttribute('data-theme');
    root.style.colorScheme = 'dark';

    if (theme === 'report-light') {
      root.classList.add('light', 'theme-report-light');
      root.setAttribute('data-theme', 'report-light');
      root.style.colorScheme = 'light';
    } else if (theme === 'boardroom') {
      root.classList.add('theme-boardroom');
      root.setAttribute('data-theme', 'boardroom');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.add('dark', 'theme-deep-space');
      root.setAttribute('data-theme', 'deep-space');
      root.style.colorScheme = 'dark';
    }
  }, [theme]);

  const toggleTheme = () => {
    setThemeState(prev => {
      if (prev === 'deep-space') return 'report-light';
      if (prev === 'report-light') return 'boardroom';
      return 'deep-space';
    });
  };

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        isReportLight: theme === 'report-light',
        isBoardroom: theme === 'boardroom'
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
