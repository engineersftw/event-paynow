import { MAX_CENTS } from '@engineersftw/sg-payment-qr';
import { describe, expect, it } from 'vitest';
import { createSaleCalculator } from '../../src/sale-calculator';

function enter(keys: string) {
  const calculator = createSaleCalculator(MAX_CENTS);
  for (const key of keys) calculator.press(key);
  return calculator;
}

describe('sale calculator', () => {
  it.each([
    ['4.80+2.35+1.10', '8.25'],
    ['3.75*4=', '15.00'],
    ['0.1+0.2', '0.30'],
    ['1.01/2', '0.51'],
    ['1/3*3=', '1.00'],
    ['2+3*4', '20.00'],
    ['2-3+2', '1.00'],
    ['100000', '100000.00'],
    ['.5', '0.50'],
  ])('calculates %s in cents', (keys, amount) => {
    expect(enter(keys).read()).toMatchObject({ status: 'ready', amount });
  });

  it.each([
    ['', 'incomplete'],
    ['2+=', 'incomplete'],
    ['1/0', 'divideByZero'],
    ['1/0=+', 'divideByZero'],
    ['0', 'range'],
    ['2-3', 'range'],
    ['0.001', 'range'],
    ['100000.005', 'range'],
    ['999999999999*999999999999*999999999999*999999999999=', 'tooLarge'],
  ])('prevents applying %s', (keys, status) => {
    expect(enter(keys).read().status).toBe(status);
  });

  it('supports correcting input, replacing an operator, clearing and entering a fresh calculation', () => {
    const calculator = enter('5+-2.33');
    calculator.press('backspace');
    expect(calculator.read()).toMatchObject({ status: 'ready', amount: '2.70' });
    calculator.press('=');
    calculator.press('3');
    expect(calculator.read()).toMatchObject({ status: 'ready', amount: '3.00' });
    calculator.press('clear');
    expect(calculator.read()).toMatchObject({ status: 'incomplete', entry: '' });
    calculator.press('0');
    calculator.press('5');
    expect(calculator.read().entry).toBe('5');
  });
});
