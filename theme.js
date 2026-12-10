const SiteTheme = (() => {
  const key = 'warframe-theme';
  const isTheme = (value) => ['auto', 'light', 'dark'].includes(value);

  function read() {
    try {
      const selected = localStorage.getItem(key);
      if (isTheme(selected)) return selected;
      const saved = JSON.parse(localStorage.getItem('warframe-requiem-v2'));
      if (isTheme(saved?.theme)) return saved.theme;
    } catch {
      // Fall back to the browser's color scheme.
    }
    return 'auto';
  }

  function apply(theme) {
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = theme;
  }

  function save(theme) {
    try {
      localStorage.setItem(key, theme);
    } catch {
      // The theme still applies to the current page.
    }
  }

  apply(read());
  return { apply, read, save, storageKey: key };
})();

const SiteZoom = (() => {
  const storageKey = 'warframe-zoom';
  const levels = [80, 90, 100, 110, 125, 150];

  function read() {
    try {
      const level = Number(localStorage.getItem(storageKey));
      if (levels.includes(level)) return level;
    } catch {
      // Use the default scale when storage is unavailable.
    }
    return 100;
  }

  function apply(level) {
    document.documentElement.style.zoom = level === 100 ? '' : level + '%';
  }

  function save(level) {
    apply(level);
    try {
      localStorage.setItem(storageKey, level);
    } catch {
      // The scale still applies to the current page.
    }
  }

  apply(read());
  return { apply, read, save, levels, storageKey };
})();
