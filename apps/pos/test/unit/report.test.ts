import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseReportQuery } from '../../src/report';

test('reports default to the current Singapore day and 100 rows', () => {
  assert.deepEqual(parseReportQuery({}, new Date('2026-12-20T15:59:59.999Z')), {
    from: '2026-12-20',
    to: '2026-12-20',
    status: 'all',
    sort: 'billed',
    direction: 'desc',
    size: 100,
    page: 1,
  });
  assert.equal(parseReportQuery({}, new Date('2026-12-20T16:00:00Z'))?.from, '2026-12-21');
});

test('reports validate calendar dates and allowed query options', () => {
  const dates = { from: '2024-02-29', to: '2024-03-03' };
  assert.deepEqual(
    parseReportQuery({
      ...dates,
      status: 'confirmed',
      sort: 'amount',
      direction: 'asc',
      size: '25',
      page: '2',
    }),
    { ...dates, status: 'confirmed', sort: 'amount', direction: 'asc', size: 25, page: 2 }
  );
  for (const input of [
    { from: '2023-02-29' },
    { to: '2024-04-31' },
    { to: '2024-2-2' },
    { from: '0000-01-01' },
    { from: '2024-03-04' },
    { from: ['2024-02-28', '2024-02-29'] },
    { status: 'received' },
    { sort: 'description' },
    { direction: 'up' },
    { size: '1000' },
    { page: '0' },
    { page: '1.5' },
  ]) {
    assert.equal(parseReportQuery({ ...dates, ...input }), undefined);
  }
});
