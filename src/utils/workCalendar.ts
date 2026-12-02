import type { CalendarEvent } from '../types';

export interface WorkCalendarLabel { key: string; name: string; color: string }
export type WorkCalendarSort = 'time' | 'title' | 'label' | 'newest';
const palette = [
  ['#0f766e','青緑'], ['#0891b2','水色'], ['#2563eb','青'], ['#4f46e5','藍'], ['#7c3aed','紫'],
  ['#c026d3','赤紫'], ['#db2777','桃'], ['#e11d48','濃い桃'], ['#dc2626','赤'], ['#ea580c','橙'],
  ['#ca8a04','黄'], ['#65a30d','黄緑'], ['#059669','緑'], ['#475569','グレー'],
];
export const defaultWorkCalendarLabels: WorkCalendarLabel[] = palette.map(([key, name]) => ({ key, name, color: key }));

export function normalizeWorkCalendarLabels(value: unknown): WorkCalendarLabel[] {
  if (!Array.isArray(value)) return defaultWorkCalendarLabels;
  const labels: WorkCalendarLabel[] = [];
  for (const entry of value) {
    const fallback = defaultWorkCalendarLabels.find((label) => label.key === entry?.key);
    if (!fallback || labels.some(({ key }) => key === fallback.key)) continue;
    const name = typeof entry.name === 'string' ? entry.name.trim().slice(0, 24) : '';
    const color = typeof entry.color === 'string' && /^#[0-9a-f]{6}$/i.test(entry.color) ? entry.color.toLowerCase() : fallback.color;
    labels.push({ key: fallback.key, name: name || fallback.name, color });
  }
  return [...labels, ...defaultWorkCalendarLabels.filter(({ key }) => !labels.some((label) => label.key === key))];
}

export function calendarLabelFor(key: string, labels: WorkCalendarLabel[]) {
  return labels.find((label) => label.key === key)
    || { key, name: '従来の色', color: /^#[0-9a-f]{6}$/i.test(key) ? key : '#475569' };
}

const japaneseSort = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });
export function compareCalendarEvents(a: CalendarEvent, b: CalendarEvent, mode: WorkCalendarSort, labels: WorkCalendarLabel[], byDate = false) {
  const time = (byDate ? a.date.localeCompare(b.date) : 0)
    || Number(b.allDay) - Number(a.allDay) || (a.startTime || '').localeCompare(b.startTime || '');
  const rank = (key: string) => { const index = labels.findIndex((label) => label.key === key); return index < 0 ? labels.length : index; };
  const title = japaneseSort.compare(a.title, b.title);
  const preferred = mode === 'title' ? title : mode === 'label' ? rank(a.color) - rank(b.color)
    : mode === 'newest' ? (b.createdAt || '').localeCompare(a.createdAt || '') : time;
  return preferred || time || title || a.id.localeCompare(b.id);
}
