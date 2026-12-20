import { AsyncLocalStorage } from 'node:async_hooks';
import type { Person } from './repository';
import type { TextSize } from './text-size';

type ViewContext = { textSize: TextSize; account?: Person };

const requestView = new AsyncLocalStorage<ViewContext>();

export const withViewContext = <T>(context: ViewContext, run: () => T) =>
  requestView.run(context, run);
export const currentViewContext = (): ViewContext =>
  requestView.getStore() ?? { textSize: 'standard' };
