export type PaymentTag = { label: string; key: string };
export type PaymentDetailsDraft = { description: string; tags: string };
export type SubmittedDetails = { description: string | null; tags: string[] };

export function normalizeTagKey(label: string) {
  return label.trim().normalize('NFC').toLowerCase().normalize('NFC');
}

export function parsePaymentTags(input: unknown): PaymentTag[] | undefined {
  if (input === undefined) return [];
  if (typeof input !== 'string') return;
  const tags = new Map<string, PaymentTag>();
  for (const line of input.split(/\r?\n/)) {
    const label = line.trim().normalize('NFC');
    if (!label) continue;
    if ([...label].length > 40 || [...label].some((char) => char.charCodeAt(0) < 32)) return;
    const key = normalizeTagKey(label);
    if (!tags.has(key)) tags.set(key, { label, key });
    if (tags.size > 10) return;
  }
  return [...tags.keys()].sort().map((key) => tags.get(key)!);
}

// One tag name from Store settings: the same rules as a line at checkout.
export function parseTagName(input: unknown): PaymentTag | undefined {
  if (typeof input !== 'string') return;
  const tags = parsePaymentTags(input.replace(/[\r\n]+/g, ' '));
  return tags?.length === 1 ? tags[0] : undefined;
}
