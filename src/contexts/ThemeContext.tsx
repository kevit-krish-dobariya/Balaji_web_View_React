import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';

const THEME_KEY = 'balaji_theme';

interface ThemeContextValue {
  isDarkMode: boolean;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch (e) {
    console.warn('localStorage unavailable, theme defaulting to light mode.', e);
    return false;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(readInitialTheme);

  const toggle = useCallback(() => {
    setIsDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
      } catch (e) {
        console.warn('Failed to persist theme preference to localStorage.', e);
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
