import type { normalizeTagKey } from './payment-tags';

// Serialized into the nonce-authorized counter script alongside its normalizer.
export function mountTagPickers(normalize: typeof normalizeTagKey) {
  for (const picker of document.querySelectorAll<HTMLElement>('[data-tag-picker]')) {
    const store = picker.querySelector('textarea')!;
    const enhanced = picker.querySelector<HTMLElement>('[data-tag-enhanced]')!;
    const input = enhanced.querySelector('input')!;
    const chips = enhanced.querySelector<HTMLElement>('[data-tag-chips]')!;
    const choices = enhanced.querySelector<HTMLElement>('[data-tag-choices]')!;
    const help = enhanced.querySelector<HTMLElement>('[data-tag-message]')!;
    let lookup: AbortController | undefined;

    const labels = () => store.value.split(/\r?\n/).filter((value) => value.trim());
    const button = (text: string, action: () => void) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = text;
      element.addEventListener('click', action);
      return element;
    };

    const showChips = () => {
      chips.replaceChildren(
        ...labels().map((label) => {
          const chip = button(`${label} ×`, () => {
            store.value = labels()
              .filter((value) => value !== label)
              .join('\n');
            showChips();
            input.focus();
            void suggest();
          });
          chip.setAttribute('aria-label', (picker.dataset.remove ?? '').replace('{tag}', label));
          return chip;
        })
      );
    };

    const add = (label: string) => {
      const value = label.trim().normalize('NFC');
      const selected = labels();
      if (!value) return;
      if ([...value].length > 40 || selected.length >= 10) {
        help.textContent = picker.dataset.invalid ?? '';
        return;
      }
      if (!selected.some((item) => normalize(item) === normalize(value))) {
        store.value = [...selected, value].join('\n');
      }
      help.textContent = '';
      input.value = '';
      showChips();
      input.focus();
      void suggest();
    };

    const suggest = async () => {
      lookup?.abort();
      const request = new AbortController();
      lookup = request;
      const query = input.value.trim();
      const key = normalize(query);
      const selected = new Set(labels().map(normalize));
      const render = (matches: string[]) => {
        if (lookup !== request || !picker.isConnected) return;
        const options = matches
          .filter((label) => !selected.has(normalize(label)))
          .map((label) => button(label, () => add(label)));
        if (key && !selected.has(key) && !matches.some((label) => normalize(label) === key)) {
          options.push(
            button((picker.dataset.create ?? '').replace('{tag}', query), () => add(query))
          );
        }
        choices.replaceChildren(...options);
      };
      choices.replaceChildren();
      const search = new URLSearchParams({ q: query, shop: picker.dataset.shop ?? '' });
      try {
        const response = await fetch(`/payment-tags?${search}`, { signal: request.signal });
        if (!response.ok) {
          render([]);
          return;
        }
        const matches: unknown = await response.json();
        render(
          Array.isArray(matches)
            ? matches.filter((label): label is string => typeof label === 'string')
            : []
        );
      } catch {
        if (!request.signal.aborted) render([]);
      }
    };

    input.addEventListener('focus', () => void suggest());
    input.addEventListener('input', () => {
      help.textContent = '';
      void suggest();
    });
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'ArrowDown' && choices.firstElementChild instanceof HTMLButtonElement) {
        event.preventDefault();
        choices.firstElementChild.focus();
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (input.value.trim()) choices.querySelector('button')?.click();
      }
    });
    const dismiss = () => {
      lookup?.abort();
      lookup = undefined;
      choices.replaceChildren();
    };
    picker.closest('form')?.addEventListener('click', (event) => {
      if (event.target instanceof Node && !picker.contains(event.target)) dismiss();
    });
    picker.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (document.activeElement !== input) input.focus();
      dismiss();
    });
    showChips();
    picker.querySelector<HTMLElement>('[data-tag-fallback]')!.hidden = true;
    enhanced.hidden = false;
  }
}
