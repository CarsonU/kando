import { useCallback, useEffect, useState } from 'react';
import { ACCENT_PRESETS } from './palette';

export type ThemeMode = 'system' | 'light' | 'dark';

interface ThemePrefs {
  mode: ThemeMode;
  accentId: string;
}

const STORAGE_KEY = 'kanban-theme-v1';

function loadPrefs(): ThemePrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { mode: 'system', accentId: 'violet' };
    const parsed = JSON.parse(raw) as Partial<ThemePrefs>;
    const mode: ThemeMode =
      parsed.mode === 'light' || parsed.mode === 'dark' ? parsed.mode : 'system';
    const accentId = ACCENT_PRESETS.some((p) => p.id === parsed.accentId)
      ? parsed.accentId!
      : 'violet';
    return { mode, accentId };
  } catch {
    return { mode: 'system', accentId: 'violet' };
  }
}

export function useTheme() {
  const [prefs, setPrefs] = useState<ThemePrefs>(loadPrefs);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore write errors */
    }
  }, [prefs]);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');

    function apply() {
      const isDark = prefs.mode === 'dark' || (prefs.mode === 'system' && mql.matches);
      const resolved = isDark ? 'dark' : 'light';
      document.documentElement.dataset.theme = resolved;

      const preset = ACCENT_PRESETS.find((p) => p.id === prefs.accentId) ?? ACCENT_PRESETS[0];
      const tokens = isDark ? preset.dark : preset.light;
      document.documentElement.style.setProperty('--accent', tokens.accent);
      document.documentElement.style.setProperty('--accent-strong', tokens.strong);
      document.documentElement.style.setProperty('--accent-soft', tokens.soft);
    }

    apply();
    mql.addEventListener('change', apply);
    return () => mql.removeEventListener('change', apply);
  }, [prefs]);

  const setMode = useCallback((mode: ThemeMode) => {
    setPrefs((prev) => ({ ...prev, mode }));
  }, []);

  const setAccentId = useCallback((accentId: string) => {
    setPrefs((prev) => ({ ...prev, accentId }));
  }, []);

  return {
    mode: prefs.mode,
    accentId: prefs.accentId,
    setMode,
    setAccentId,
  };
}

export type ThemeApi = ReturnType<typeof useTheme>;
