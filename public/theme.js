// Apply before the first paint. The same preference also reaches same-origin previews.
(() => {
  const key = 'pps-theme';
  const root = document.documentElement;
  const apply = value => {
    const theme = ['classic', 'pop'].includes(value) ? value : 'arcade';
    root.dataset.theme = theme;
    const picker = document.querySelector('#theme-picker');
    if (picker) picker.value = theme;
  };
  try { apply(localStorage.getItem(key)); } catch { apply(null); }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener('DOMContentLoaded', () => {
    const picker = document.querySelector('#theme-picker');
    picker.value = root.dataset.theme;
    picker.addEventListener('change', () => {
      try { localStorage.setItem(key, picker.value); } catch { /* Switching still works on this page. */ }
      apply(picker.value);
    });
  });
})();
