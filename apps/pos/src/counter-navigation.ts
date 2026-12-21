import type { CounterReply } from './counter-view';

export function initializeCounterNavigation(
  mountCalculator: () => void,
  viewHeader: string,
  version: string
) {
  const content = document.querySelector<HTMLElement>('#counter-content');
  const status = document.querySelector<HTMLElement>('#counter-status');
  const notice = status?.querySelector<HTMLElement>('[role=status]');
  const retry = status?.querySelector<HTMLButtonElement>('button');
  const reopen = status?.querySelector<HTMLAnchorElement>('a');
  if (!content || !status || !notice || !retry || !reopen) return;
  if (!('inert' in content) || !AbortSignal.any || !AbortSignal.timeout) return;

  const labels = status.dataset;
  let reading: AbortController | undefined;
  let writing = false;
  let pendingHistory = false;
  let retrySale: (() => void) | undefined;

  const isCounterPath = (path: string) => /^(?:\/|\/payments\/[A-Z2-7]{10})$/.test(path);
  const isLocalPath = (path: string) =>
    path.startsWith('/') &&
    !path.startsWith('//') &&
    new URL(path, location.origin).origin === location.origin;

  const showStatus = (message = '', path?: string, recovery?: () => void) => {
    notice.textContent = message;
    status.hidden = !message;
    retrySale = recovery;
    retry.hidden = !recovery;
    reopen.hidden = !path;
    reopen.textContent = path === '/' ? (labels.checkout ?? '') : (labels.reopen ?? '');
    if (path) reopen.href = path;
  };

  const focusHeading = () => {
    const target =
      content.querySelector<HTMLElement>('[role=alert]') ??
      content.querySelector<HTMLElement>('h1');
    if (!target) return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };

  const getReply = async (path: string, signal: AbortSignal, body?: URLSearchParams) => {
    const response = await fetch(path, {
      headers: { [viewHeader]: version },
      credentials: 'same-origin',
      redirect: 'manual',
      signal,
      ...(body ? { method: 'POST', body } : {}),
    });
    if (response.headers.get(viewHeader) !== version) throw new Error('Unknown counter response');
    const result = (await response.json()) as CounterReply;
    return { result, statusCode: response.status };
  };

  const mount = (reply: Extract<CounterReply, { kind: 'view' }>, push: boolean) => {
    if (!isCounterPath(reply.path)) throw new Error('Invalid counter path');
    if (reply.scope !== content.dataset.scope) {
      goTo(reply.path, !push);
      return;
    }
    if (typeof reply.html !== 'string' || typeof reply.title !== 'string') {
      throw new Error('Invalid counter view');
    }
    const view = document.createElement('template');
    view.innerHTML = reply.html;
    if (!view.content.querySelector('h1') || view.content.querySelector('script')) {
      throw new Error('Invalid counter content');
    }
    if (push && reply.path !== location.pathname) history.pushState(null, '', reply.path);
    content.replaceChildren(view.content);
    document.title = reply.title;
    for (const field of document.querySelectorAll<HTMLInputElement>(
      'header input[name=returnTo]'
    )) {
      field.value = reply.path;
    }
    const shopLink = document.querySelector('header .active-shop');
    if (reply.path === '/') shopLink?.setAttribute('aria-current', 'page');
    else shopLink?.removeAttribute('aria-current');
    mountCalculator();
    showStatus();
    content.inert = false;
    focusHeading();
  };

  const goTo = (path: string, replace: boolean) => {
    if (!isLocalPath(path)) throw new Error('Invalid destination');
    if (replace) location.replace(path);
    else location.assign(path);
  };

  const read = async (path: string, fromHistory = false) => {
    reading?.abort();
    const request = new AbortController();
    reading = request;
    showStatus(labels.loading);
    try {
      const { result, statusCode } = await getReply(
        path,
        AbortSignal.any([request.signal, AbortSignal.timeout(20000)])
      );
      if (request !== reading) return;
      if (result.kind === 'view' && statusCode === 200 && result.path === path) {
        mount(result, !fromHistory);
      } else {
        goTo(result.kind === 'navigate' ? result.path : path, fromHistory);
      }
    } catch {
      if (request === reading) goTo(path, fromHistory);
    } finally {
      if (request === reading) reading = undefined;
    }
  };

  const write = async (action: string, body: URLSearchParams) => {
    if (writing) return;
    reading?.abort();
    reading = undefined;
    writing = true;
    content.inert = true;
    const receiving = action.endsWith('/receive');
    const recoveryPath = receiving ? action.slice(0, -'/receive'.length) : '/';
    showStatus(labels.saving);
    const uncertain = (message = receiving ? labels.receiptUncertain : labels.uncertain) => {
      const retryOriginal = receiving ? undefined : () => void write(action, body);
      showStatus(message, recoveryPath, retryOriginal);
      (retryOriginal ? retry : reopen).focus();
    };
    try {
      const { result, statusCode } = await getReply(action, AbortSignal.timeout(20000), body);
      if (pendingHistory) return;
      if (result.kind === 'navigate') {
        goTo(result.path, false);
      } else if (statusCode === 503) {
        uncertain(result.kind === 'blocked' ? result.message : undefined);
      } else if (result.kind === 'view') {
        const expected = receiving
          ? result.path === recoveryPath
          : statusCode === 200
            ? isCounterPath(result.path) && result.path !== '/'
            : result.path === '/';
        if (!expected || ![200, 409, 422].includes(statusCode))
          throw new Error('Invalid sale response');
        mount(result, true);
      } else if (result.kind === 'blocked' && [403, 404, 409, 422].includes(statusCode)) {
        content.replaceChildren();
        showStatus(result.message, '/');
        reopen.focus();
      } else {
        uncertain();
      }
    } catch {
      if (!pendingHistory) uncertain();
    } finally {
      writing = false;
      if (pendingHistory) {
        pendingHistory = false;
        readCurrentEntry();
      }
    }
  };

  const readCurrentEntry = () => {
    if (isCounterPath(location.pathname) && !location.search) void read(location.pathname, true);
    else location.reload();
  };

  retry.addEventListener('click', () => retrySale?.());
  content.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('.recent a, .payment a');
    if (
      !link ||
      link.target ||
      link.hasAttribute('download') ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.search || url.hash || !isCounterPath(url.pathname))
      return;
    event.preventDefault();
    if (!writing && !content.inert) void read(url.pathname);
  });
  content.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || event.defaultPrevented) return;
    const url = new URL(form.action);
    if (
      url.origin !== location.origin ||
      form.method !== 'post' ||
      url.search ||
      url.hash ||
      !/^\/payments\/(?:checkout|[A-Z2-7]{10}\/receive)$/.test(url.pathname)
    )
      return;
    event.preventDefault();
    if (writing || content.inert) return;
    const body = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === 'string') body.append(key, value);
    }
    void write(url.pathname, body);
  });
  window.addEventListener('popstate', () => {
    if (writing) {
      pendingHistory = true;
      return;
    }
    content.inert = true;
    readCurrentEntry();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && !writing) readCurrentEntry();
  });
}
