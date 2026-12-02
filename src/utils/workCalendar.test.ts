import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarLabelFor, compareCalendarEvents, defaultWorkCalendarLabels, normalizeWorkCalendarLabels } from './workCalendar';
import type { CalendarEvent } from '../types';

test('shared calendar labels keep the original event color as a stable key', () => {
  const key = '#65a30d';
  const labels = normalizeWorkCalendarLabels([{ key, name: ' 学校行事 ', color: '#479B41' }, { key, name: '重複', color: '#000000' }, { key: 'outside', name: '無効' }]);
  assert.equal(labels.length, defaultWorkCalendarLabels.length);
  assert.deepEqual(calendarLabelFor(key, labels), { key, name: '学校行事', color: '#479b41' });
  assert.equal(labels[0].key, key);
  assert.deepEqual(calendarLabelFor('#b45309', labels), { key: '#b45309', color: '#b45309', name: '従来の色' });
  assert.equal(calendarLabelFor('bad-value', labels).color, '#475569');
});

test('calendar sorting changes order without moving events to a different day', () => {
  const first = { id: '1', title: '会議2', date: '2026-12-02', allDay: false, startTime: '09:00', color: '#2563eb', createdAt: '2026-12-01' } as CalendarEvent;
  const second = { ...first, id: '2', title: '会議10', allDay: true, startTime: undefined, color: '#0f766e', createdAt: '2026-12-02' };
  assert.ok(compareCalendarEvents(first, second, 'time', defaultWorkCalendarLabels) > 0);
  assert.ok(compareCalendarEvents(first, second, 'title', defaultWorkCalendarLabels) < 0);
  assert.ok(compareCalendarEvents(first, second, 'label', defaultWorkCalendarLabels) > 0);
  assert.ok(compareCalendarEvents(first, second, 'newest', defaultWorkCalendarLabels) > 0);
  assert.ok(compareCalendarEvents(first, { ...second, date: '2026-12-03' }, 'time', defaultWorkCalendarLabels, true) < 0);
});
