// Apply before the first paint. The same preference also reaches same-origin previews.
(() => {
  const key = 'pps-theme';
  const root = document.documentElement;
  const operatorKey = 'pps-operator-appearance';
  const operatorRoute = ['/studio', '/editor', '/library', '/host'].includes(location.pathname.replace(/\/$/, ''));
  const systemDark = operatorRoute && matchMedia('(prefers-color-scheme: dark)');
  let operatorPreference = 'quiz';
  const applyOperator = value => {
    operatorPreference = ['auto', 'light', 'dark'].includes(value) ? value : 'quiz';
    const appearance = operatorPreference === 'auto' ? (systemDark.matches ? 'dark' : 'light') : operatorPreference;
    if (appearance === 'quiz') delete root.dataset.operatorAppearance;
    else root.dataset.operatorAppearance = appearance;
    const picker = document.querySelector('#operator-appearance');
    if (picker) picker.value = operatorPreference;
  };
  const apply = value => {
    const theme = ['classic', 'pop'].includes(value) ? value : 'arcade';
    root.dataset.theme = theme;
    const picker = document.querySelector('#theme-picker');
    if (picker) picker.value = theme;
  };
  try { apply(localStorage.getItem(key)); } catch { apply(null); }
  if (operatorRoute) {
    try { applyOperator(localStorage.getItem(operatorKey)); } catch { applyOperator(null); }
    systemDark.addEventListener('change', () => {
      if (operatorPreference === 'auto') applyOperator('auto');
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
    if (operatorRoute && (event.key === operatorKey || event.key === null)) applyOperator(event.newValue);
  });
  document.addEventListener('DOMContentLoaded', () => {
    const picker = document.querySelector('#theme-picker');
    picker.value = root.dataset.theme;
    picker.addEventListener('change', () => {
      try { localStorage.setItem(key, picker.value); } catch { /* Switching still works on this page. */ }
      apply(picker.value);
    });
    if (operatorRoute) {
      const operatorPicker = document.querySelector('#operator-appearance');
      operatorPicker.closest('label').hidden = false;
      operatorPicker.value = operatorPreference;
      operatorPicker.addEventListener('change', () => {
        try { localStorage.setItem(operatorKey, operatorPicker.value); } catch { /* Apply for this page. */ }
        applyOperator(operatorPicker.value);
      });
    }
  });
})();
