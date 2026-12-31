import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCalendar, renderPond } from './activity-pond.mjs';

const cell = (date, count, level, id = date) => `<td data-date="${date}" data-level="${level}" id="${id}"></td><tool-tip for="${id}">${count ? count.toLocaleString('en-US') : 'No'} contributions on January 1st.</tool-tip>`;

test('parses and sorts public calendar days with zero and comma-separated counts', () => {
  assert.deepEqual(parseCalendar(cell('2026-01-02', 1200, 4) + cell('2026-01-01', 0, 0)), [
    { date: '2026-01-01', count: 0, level: 0 },
    { date: '2026-01-02', count: 1200, level: 4 },
  ]);
});

test('rejects missing counts, gaps, duplicate dates, invalid dates and out-of-range levels', () => {
  for (const html of ['', '<td data-date="2026-01-01" data-level="1" id="missing">', cell('2026-01-01', 1, 1) + cell('2026-01-03', 1, 1), cell('2026-01-01', 1, 1) + cell('2026-01-01', 1, 1, 'duplicate'), cell('2026-02-30', 1, 1), cell('2026-01-01', 1, 9), cell('2026-01-01', 1, 0)]) {
    assert.throws(() => parseCalendar(html));
  }
});

test('renders real activity with a static reduced-motion state and no external content', () => {
  const days = Array.from({ length: 368 }, (_, index) => ({ date: new Date(Date.UTC(2025, 11, 28) + index * 86_400_000).toISOString().slice(0, 10), count: index % 5, level: index % 5 }));
  for (const compact of [false, true]) {
    const svg = renderPond(days, compact);
    assert.equal((svg.match(/class="day"/g) || []).length, 368);
    assert(svg.includes(`${days.reduce((sum, day) => sum + day.count, 0)} contributions`));
    assert(svg.includes('prefers-reduced-motion:no-preference'));
    assert(svg.includes('The fish are decorative.'));
    assert(!/<script|foreignObject|<image|href="https?:/i.test(svg));
    assert.equal(renderPond(days, compact), svg);
    assert.deepEqual([...svg.matchAll(/class="day"[^>]*data-date="([^"]+)" data-count="(\d+)"/g)].map(match => ({ date: match[1], count: Number(match[2]) })), days.map(({ date, count }) => ({ date, count })));
    assert.equal((svg.match(/class="activity-ripple"/g) || []).length, 3);
  }
});

test('ripples select real busy days with stable ties and disappear for an empty year', () => {
  const days = [
    { date: '2026-01-01', level: 2, count: 5 },
    { date: '2026-01-02', level: 4, count: 9 },
    { date: '2026-01-03', level: 4, count: 9 },
    { date: '2026-01-04', level: 0, count: 0 },
  ];
  for (const compact of [false, true]) {
    const dates = [...renderPond(days, compact).matchAll(/class="activity-ripple" data-date="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(dates, ['2026-01-03', '2026-01-02', '2026-01-01']);
    assert(!renderPond(days.map(day => ({ ...day, count: 0, level: 0 })), compact).includes('class="activity-ripple"'));
  }
});
