export const textSizes = ['standard', 'large', 'larger'] as const;
export type TextSize = (typeof textSizes)[number];

export function isTextSize(value: string): value is TextSize {
  return (textSizes as readonly string[]).includes(value);
}

export function textSizeFromPreference(value?: string): TextSize {
  return value && isTextSize(value) ? value : 'standard';
}
