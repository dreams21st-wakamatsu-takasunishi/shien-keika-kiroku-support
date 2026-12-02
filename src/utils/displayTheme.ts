export const DISPLAY_THEME_KEY = 'd-support-display-theme-v1';
export const SYSTEM_THEME_QUERY = '(prefers-color-scheme: dark)';
export type DisplayTheme = 'auto' | 'light' | 'dark';
export type ResolvedDisplayTheme = Exclude<DisplayTheme, 'auto'>;

export function normalizeDisplayTheme(value: unknown): DisplayTheme {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

export function resolveDisplayTheme(mode: DisplayTheme, systemDark: boolean): ResolvedDisplayTheme {
  return mode === 'auto' ? (systemDark ? 'dark' : 'light') : mode;
}

export function readDisplayTheme(storage: () => Pick<Storage, 'getItem'>): DisplayTheme {
  try {
    return normalizeDisplayTheme(storage().getItem(DISPLAY_THEME_KEY));
  } catch {
    return 'auto';
  }
}

export function writeDisplayTheme(storage: () => Pick<Storage, 'setItem'>, mode: DisplayTheme): boolean {
  try {
    storage().setItem(DISPLAY_THEME_KEY, mode);
    return true;
  } catch {
    // Browser storage may be blocked or full. The selection still works in this tab.
    return false;
  }
}

export function watchSystemTheme(query: MediaQueryList, onChange: (dark: boolean) => void) {
  const listener = (event: MediaQueryListEvent) => onChange(event.matches);
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }
  query.addListener(listener);
  return () => query.removeListener(listener);
}

export function applyDisplayTheme(theme: ResolvedDisplayTheme, document: Document) {
  document.documentElement.dataset.displayTheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1220' : '#0f172a');
}
