import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDisplayTheme, DISPLAY_THEME_KEY, readDisplayTheme, resolveDisplayTheme, watchSystemTheme, writeDisplayTheme } from './displayTheme';

test('follows the device by default and honors explicit choices', () => {
  assert.equal(resolveDisplayTheme('auto', false), 'light');
  assert.equal(resolveDisplayTheme('auto', true), 'dark');
  assert.equal(resolveDisplayTheme('light', true), 'light');
  assert.equal(resolveDisplayTheme('dark', false), 'dark');
});

test('persists a valid browser preference and ignores old or invalid values', () => {
  const items = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value); },
  });
  assert.equal(readDisplayTheme(storage), 'auto');
  assert.equal(writeDisplayTheme(storage, 'dark'), true);
  assert.equal(readDisplayTheme(storage), 'dark');
  assert.equal(writeDisplayTheme(storage, 'auto'), true);
  assert.equal(readDisplayTheme(storage), 'auto');
  items.set(DISPLAY_THEME_KEY, 'unknown');
  assert.equal(readDisplayTheme(storage), 'auto');
});

test('blocked or full browser storage is non-fatal', () => {
  const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
  assert.equal(readDisplayTheme(blocked), 'auto');
  assert.equal(writeDisplayTheme(blocked, 'light'), false);
  assert.equal(writeDisplayTheme(() => ({ setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } }), 'dark'), false);
});

for (const modern of [true, false]) {
  test(`observes and removes system changes on ${modern ? 'modern browsers' : 'older Safari'}`, () => {
    const target = new EventTarget();
    const query = (modern ? target : {
      addListener: (listener: EventListener) => target.addEventListener('change', listener),
      removeListener: (listener: EventListener) => target.removeEventListener('change', listener),
    }) as unknown as MediaQueryList;
    const seen: boolean[] = [];
    const unwatch = watchSystemTheme(query, value => seen.push(value));
    const change = (matches: boolean) => target.dispatchEvent(Object.assign(new Event('change'), { matches }));
    change(true);
    change(false);
    unwatch();
    change(true);
    assert.deepEqual(seen, [true, false]);
  });
}

test('reflects the resolved theme on the document and browser chrome', () => {
  const dataset: Record<string, string> = {};
  const meta = new Map<string, string>();
  const doc = {
    documentElement: { dataset },
    querySelector: (selector: string) => selector === 'meta[name="theme-color"]' ? { setAttribute: meta.set.bind(meta) } : null,
  } as unknown as Document;
  applyDisplayTheme('dark', doc);
  assert.equal(dataset.displayTheme, 'dark');
  assert.equal(meta.get('content'), '#0b1220');
  applyDisplayTheme('light', doc);
  assert.equal(dataset.displayTheme, 'light');
});
