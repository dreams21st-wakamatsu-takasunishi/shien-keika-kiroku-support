import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { applyDisplayTheme, DISPLAY_THEME_KEY, normalizeDisplayTheme, readDisplayTheme, resolveDisplayTheme, SYSTEM_THEME_QUERY, watchSystemTheme, writeDisplayTheme, type DisplayTheme } from '../utils/displayTheme';

type ThemeContext = {
  mode: DisplayTheme;
  resolved: 'light' | 'dark';
  select: (mode: DisplayTheme) => void;
  persisted: boolean;
};
const Context = createContext<ThemeContext | null>(null);
const localStorageAccess = () => window.localStorage;

export function DisplayThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState(() => readDisplayTheme(localStorageAccess));
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(SYSTEM_THEME_QUERY).matches);
  const [persisted, setPersisted] = useState(true);
  const resolved = resolveDisplayTheme(mode, systemDark);

  useEffect(() => {
    const query = window.matchMedia(SYSTEM_THEME_QUERY);
    setSystemDark(query.matches);
    return watchSystemTheme(query, setSystemDark);
  }, []);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      try {
        if (event.storageArea !== window.localStorage || (event.key !== DISPLAY_THEME_KEY && event.key !== null)) return;
        setMode(normalizeDisplayTheme(event.newValue));
        setPersisted(true);
      } catch { /* Storage is optional and unrelated to authentication. */ }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useLayoutEffect(() => { applyDisplayTheme(resolved, document); }, [resolved]);

  return <Context.Provider value={{ mode, resolved, persisted, select: next => {
    setMode(next);
    setPersisted(writeDisplayTheme(localStorageAccess, next));
  } }}>{children}</Context.Provider>;
}

export function DisplayThemeControl({ compact = false, onDarkHeader = false }: { compact?: boolean; onDarkHeader?: boolean }) {
  const theme = useContext(Context);
  if (!theme) return null;
  const Icon = theme.mode === 'auto' ? Monitor : theme.mode === 'dark' ? Moon : Sun;
  return <label className={`display-theme-control${compact ? ' is-compact' : ''}${onDarkHeader ? ' is-on-header' : ''}`}
    title={theme.persisted ? `表示テーマ（現在：${theme.resolved === 'dark' ? 'ダーク' : 'ライト'}）` : '設定を保存できないため、このタブだけに適用しています。'}>
    <Icon size={16} aria-hidden="true" />
    {!compact && <span>表示テーマ</span>}
    <select aria-label="表示テーマ" data-input-appearance="plain" value={theme.mode} onChange={event => theme.select(normalizeDisplayTheme(event.target.value))}>
      <option value="auto">{compact ? '自動' : '自動（端末に合わせる）'}</option>
      <option value="light">ライト</option>
      <option value="dark">ダーク</option>
    </select>
    {!theme.persisted && !compact && <small role="status">設定はこのタブだけに適用されます。</small>}
  </label>;
}
