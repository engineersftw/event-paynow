import { AsyncLocalStorage } from 'node:async_hooks';

export const textSizes = ['standard', 'large', 'larger'] as const;
export type TextSize = (typeof textSizes)[number];

export function isTextSize(value: string): value is TextSize {
  return (textSizes as readonly string[]).includes(value);
}

export function textSizeFromPreference(value?: string): TextSize {
  return value && isTextSize(value) ? value : 'standard';
}

// Pages are rendered by pure functions, so the request's size travels here instead of
// through every view signature.
const requestTextSize = new AsyncLocalStorage<TextSize>();
export const withTextSize = <T>(size: TextSize, run: () => T) => requestTextSize.run(size, run);
export const currentTextSize = () => requestTextSize.getStore() ?? 'standard';
