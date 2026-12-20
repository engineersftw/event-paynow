import type { Payment } from './repository';

export const reportPageSizes = [25, 50, 100, 250] as const;
export const reportSorts = ['billed', 'reference', 'amount', 'status', 'confirmed'] as const;
export const reportStatuses = ['all', 'pending', 'confirmed', 'voided'] as const;

type PageSize = (typeof reportPageSizes)[number];
type ReportSort = (typeof reportSorts)[number];
type ReportStatus = (typeof reportStatuses)[number];

export type ReportQuery = {
  from: string;
  to: string;
  status: ReportStatus;
  sort: ReportSort;
  direction: 'asc' | 'desc';
  page: number;
  size: PageSize;
};

export type ReportRow = Pick<
  Payment,
  'reference' | 'description' | 'amount_cents' | 'status' | 'created_at' | 'received_at'
>;

export type ShopReport = {
  billed: bigint;
  confirmed: bigint;
  count: number;
  page: number;
  rows: ReportRow[];
};

export function reportAmount(cents: bigint) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

const singaporeDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' });

function calendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value);
  return (
    !value.startsWith('0000') &&
    Number.isFinite(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function option<T extends string>(choices: readonly T[], value: unknown, fallback: T) {
  return value === undefined ? fallback : choices.find((choice) => choice === value);
}

export function parseReportQuery(
  input: Record<string, unknown>,
  now = new Date()
): ReportQuery | undefined {
  const today = singaporeDate.format(now);
  const { from = today, to = today } = input;
  const status = option(reportStatuses, input.status, 'all');
  const sort = option(reportSorts, input.sort, 'billed');
  const direction = option(['asc', 'desc'] as const, input.direction, 'desc');
  const size = reportPageSizes.find((choice) => String(choice) === (input.size ?? '100'));
  const page = input.page === undefined ? '1' : input.page;
  if (
    !calendarDate(from) ||
    !calendarDate(to) ||
    from > to ||
    !status ||
    !sort ||
    !direction ||
    !size ||
    typeof page !== 'string' ||
    !/^[1-9][0-9]{0,8}$/.test(page)
  ) {
    return undefined;
  }
  return { from, to, status, sort, direction, size, page: Number(page) };
}

export function reportPath(shop: string, query: ReportQuery, csv = false) {
  const params = new URLSearchParams({
    shop,
    from: query.from,
    to: query.to,
    status: query.status,
    sort: query.sort,
    direction: query.direction,
  });
  if (!csv) {
    params.set('size', String(query.size));
    params.set('page', String(query.page));
  }
  return `/reports${csv ? '.csv' : ''}?${params}`;
}
