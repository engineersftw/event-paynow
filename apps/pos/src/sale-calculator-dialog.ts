import type { createSaleCalculator } from './sale-calculator';

// Serialized with the calculator factory so the nonce permits only this checkout script.
export function initializeSaleCalculator(
  createCalculator: typeof createSaleCalculator,
  maxCents: number
) {
  const open = document.querySelector<HTMLButtonElement>('#open-sale-calculator');
  const dialog = document.querySelector<HTMLDialogElement>('#sale-calculator');
  const amount = document.querySelector<HTMLInputElement>('#amount');
  const apply = dialog?.querySelector<HTMLButtonElement>('[data-apply]');
  const cancel = dialog?.querySelector<HTMLButtonElement>('[data-cancel]');
  const entry = dialog?.querySelector<HTMLElement>('[data-entry]');
  const preview = dialog?.querySelector<HTMLOutputElement>('[data-preview]');
  const status = dialog?.querySelector<HTMLElement>('[data-status]');
  if (!open || !dialog || !amount || !apply || !cancel || !entry || !preview || !status) return;
  if (typeof dialog.showModal !== 'function') return;

  const calculator = createCalculator(maxCents);
  const symbols = { '+': '+', '-': '−', '*': '×', '/': '÷' };
  const messages = {
    incomplete: '',
    ready: '',
    range: status.dataset.range,
    divideByZero: status.dataset.divideByZero,
    tooLarge: status.dataset.tooLarge,
  };

  const render = () => {
    const result = calculator.read();
    entry.textContent = [result.pending && symbols[result.pending], result.entry]
      .filter(Boolean)
      .join(' ');
    preview.textContent = 'amount' in result && result.amount ? `SGD ${result.amount}` : '—';
    status.textContent = messages[result.status] ?? '';
    apply.disabled = result.status !== 'ready';
  };

  open.addEventListener('click', () => {
    calculator.set(amount.value.trim());
    render();
    dialog.showModal();
  });
  dialog.addEventListener('close', () => open.focus());
  cancel.addEventListener('click', () => dialog.close());
  apply.addEventListener('click', () => {
    const result = calculator.read();
    if (result.status !== 'ready' || !result.amount) return;
    amount.value = result.amount;
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    dialog.close();
  });
  dialog.addEventListener('click', (event) => {
    const key = (event.target as Element).closest<HTMLButtonElement>('button[data-key]')?.dataset
      .key;
    if (!key) return;
    calculator.press(key);
    render();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const key =
      event.key === 'Backspace' ? 'backspace' : event.key === 'Delete' ? 'clear' : event.key;
    if (!/^[0-9.+*/=-]$/.test(key) && key !== 'clear' && key !== 'backspace') return;
    event.preventDefault();
    calculator.press(key);
    render();
  });
  open.hidden = false;
}
