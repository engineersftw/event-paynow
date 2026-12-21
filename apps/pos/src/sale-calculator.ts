// Kept self-contained so checkout can run the same calculator under its script nonce.
export function createSaleCalculator(maxCents: number) {
  type Fraction = { numerator: bigint; denominator: bigint };
  type Operator = '+' | '-' | '*' | '/';
  type ErrorCode = 'divideByZero' | 'tooLarge';

  const limit = 10n ** 36n;
  let entry = '';
  let total: Fraction | undefined;
  let pending: Operator | undefined;
  let error: ErrorCode | undefined;

  function clear() {
    entry = '';
    total = undefined;
    pending = undefined;
    error = undefined;
  }

  /** Starts from an amount typed in the sale form; anything that is not a plain amount starts empty. */
  function set(value: string) {
    clear();
    const amount = value.replace(/^0+(?=\d)/, '');
    if (/^\d+(\.\d{0,2})?$/.test(amount) && amount.length <= 12) entry = amount;
  }

  function operand(value: string): Fraction {
    const [whole = '', decimal = ''] = value.split('.');
    return { numerator: BigInt(whole + decimal), denominator: 10n ** BigInt(decimal.length) };
  }

  function calculate(left: Fraction, operator: Operator, right: Fraction) {
    const { numerator: a, denominator: b } = left;
    const { numerator: c, denominator: d } = right;
    if (operator === '/' && c === 0n) return 'divideByZero';
    let numerator: bigint;
    let denominator: bigint;
    if (operator === '*') {
      numerator = a * c;
      denominator = b * d;
    } else if (operator === '/') {
      numerator = a * d;
      denominator = b * c;
    } else {
      numerator = operator === '+' ? a * d + b * c : a * d - b * c;
      denominator = b * d;
    }
    let divisor = numerator < 0n ? -numerator : numerator;
    let remainder = denominator;
    while (remainder !== 0n) {
      [divisor, remainder] = [remainder, divisor % remainder];
    }
    numerator /= divisor;
    denominator /= divisor;
    if (numerator >= limit || numerator <= -limit || denominator >= limit) return 'tooLarge';
    return { numerator, denominator };
  }

  function result() {
    if (!entry) return pending ? undefined : total;
    const right = operand(entry);
    return pending && total ? calculate(total, pending, right) : right;
  }

  function press(key: string) {
    if (key === 'clear') return clear();
    if (key === 'backspace') {
      if (error) clear();
      else entry = entry.slice(0, -1);
      return;
    }
    if (/^[0-9.]$/.test(key)) {
      if (error || (!pending && total)) clear();
      if (key === '.' && entry.includes('.')) return;
      if (entry.length < 12) {
        if (!entry && key === '.') entry = '0.';
        else if (entry === '0' && key !== '.') entry = key;
        else entry += key;
      }
      return;
    }
    if (error) return;
    if (key !== '+' && key !== '-' && key !== '*' && key !== '/' && key !== '=') return;
    if (pending && !entry) {
      if (key !== '=') pending = key;
      return;
    }
    const next = result();
    if (typeof next === 'string') {
      error = next;
      return;
    }
    if (!next) return;
    total = next;
    entry = '';
    pending = key === '=' ? undefined : key;
  }

  function read() {
    const next = error ?? result();
    if (typeof next === 'string') return { entry, pending, status: next };
    if (!next) return { entry, pending, status: 'incomplete' as const };
    const { numerator, denominator } = next;
    const magnitude = numerator < 0n ? -numerator : numerator;
    const cents = (magnitude * 200n + denominator) / (denominator * 2n);
    const negative = numerator < 0n && cents !== 0n;
    const amount = `${negative ? '-' : ''}${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
    const status: 'range' | 'ready' =
      numerator <= 0n || cents === 0n || cents > BigInt(maxCents) ? 'range' : 'ready';
    return { entry, pending, status, amount };
  }

  return { clear, set, press, read };
}
