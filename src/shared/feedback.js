import { $ } from './dom.js';

export function toast(t) {
  const elToast = $('#toast');
  if (!elToast) return;
  elToast.textContent = t;
  elToast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => elToast.classList.remove('show'), 3500);
}

export function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error(e);
      toast(e.message || 'Something went wrong. Please try again.');
    }
  };
}
