import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { ReportRow } from '../../src/report';
import { reportCsvHeader, reportCsvRow } from '../../src/report-csv';

const row: ReportRow = {
  reference: 'ABCDEF2345',
  description: '茶, "热"\n少糖',
  amount_cents: 725,
  status: 'received',
  payment_method: 'paynow',
  created_at: new Date('2026-07-05T16:00:00Z'),
  received_at: new Date('2026-07-06T17:01:22Z'),
  created_by: null,
  created_by_name: null,
  created_by_email: null,
  confirmed_by: null,
  confirmed_by_name: null,
  confirmed_by_email: null,
  voided_by: null,
  voided_by_name: null,
  voided_by_email: null,
};

test('CSV fields use stable headers, quoted UTF-8 text, SGD and Singapore timestamps', () => {
  assert.equal(
    reportCsvHeader,
    'reference,description,amount_sgd,status,billed_at,confirmed_at,created_by,confirmed_by,voided_by,payment_method,tags\r\n'
  );
  assert.equal(
    reportCsvRow(row),
    'ABCDEF2345,"茶, ""热""\n少糖",7.25,confirmed,2026-07-06T00:00:00+08:00,2026-07-07T01:01:22+08:00,,,,paynow,\r\n'
  );
  assert.equal(
    reportCsvRow({ ...row, description: null, status: 'voided', received_at: null }),
    'ABCDEF2345,,7.25,voided,2026-07-06T00:00:00+08:00,,,,,paynow,\r\n'
  );
});

test('CSV descriptions with formula prefixes are exported as text', () => {
  for (const description of [' =1+1', '\t+1', '-2', '@SUM(A1)', '\u200b＝1']) {
    assert.ok(reportCsvRow({ ...row, description }).startsWith(`ABCDEF2345,'${description},`));
  }
});

test('CSV people columns hold names only, with a fallback and formula-safe text', () => {
  const people = {
    ...row,
    created_by: 'a',
    created_by_name: '=HYPERLINK("x")',
    created_by_email: 'a@example.com',
    confirmed_by: 'b',
    confirmed_by_name: null,
    confirmed_by_email: 'b@example.com',
    voided_by: null,
  };
  const line = reportCsvRow(people);
  assert.ok(line.endsWith(`+08:00,"'=HYPERLINK(""x"")",Shopkeeper,,paynow,\r\n`));
  assert.ok(!line.includes('@example.com'));
});
