export const counterViewHeader = 'X-POS-Counter-View';
export const counterViewVersion = '1';

export type CounterReply =
  | { kind: 'view'; path: string; title: string; html: string; scope: string }
  | { kind: 'navigate'; path: string }
  | { kind: 'blocked'; message: string };
