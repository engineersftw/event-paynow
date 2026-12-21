import { type ReportRow, reportAmount, reportPerson } from './report';

export const reportCsvHeader =
  'reference,description,amount_sgd,status,billed_at,confirmed_at,created_by,confirmed_by,voided_by,payment_method,tags\r\n';

const singaporeTimestamp = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Singapore',
  timeZoneName: 'longOffset',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function csvTimestamp(date: Date) {
  const parts = Object.fromEntries(
    singaporeTimestamp.formatToParts(date).map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${parts.timeZoneName?.slice(3)}`;
}

function csvDescription(value: string) {
  // Spreadsheet apps may ignore leading whitespace before evaluating a formula.
  const text = /^(?:[\t\r\n]|[\s\u200b]*[=+@－＝＋＠-])/.test(value) ? `'${value}` : value;
  return /[,"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function reportCsvRow(row: ReportRow) {
  const fields = [
    row.reference,
    csvDescription(row.description ?? ''),
    reportAmount(BigInt(row.amount_cents)),
    row.status === 'received' ? 'confirmed' : row.status,
    csvTimestamp(row.created_at),
    row.received_at ? csvTimestamp(row.received_at) : '',
    // Names only: the file can leave the app, so emails are never written.
    ...(['created', 'confirmed', 'voided'] as const).map((role) =>
      csvDescription(reportPerson(row, role, false, 'Shopkeeper') ?? '')
    ),
    row.payment_method,
    row.tags?.length ? csvDescription(JSON.stringify(row.tags)) : '',
  ];
  return `${fields.join(',')}\r\n`;
}
