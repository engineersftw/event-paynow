export function isStale(expected: string | undefined, reported: string): boolean;
export function replaceIfStale(options: {
  container: { running: boolean; destroy(): Promise<void> | void };
  expected: string | undefined;
  reported: string;
  start(): void;
  ready(): Promise<string>;
  wait(ms: number): Promise<void>;
  log?: (message: string) => void;
}): Promise<string>;
