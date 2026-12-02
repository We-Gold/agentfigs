import { byId, element } from './dom.js';

/** Show a notice for a few seconds; errors stay longer. */
export function toast(message, isError = false) {
  const notice = element('div', { className: isError ? 'toast error' : 'toast', textContent: message });
  byId('toasts').append(notice);
  setTimeout(() => notice.remove(), isError ? 8000 : 3500);
}

/** Show an error as a notice. */
export function showError(error) {
  toast(error.message ?? String(error), true);
}
