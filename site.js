(() => {
  const languageKey = 'warframe-language';
  const nav = document.querySelector('.site-nav');
  const isLanguage = (value) => value === 'en' || Object.hasOwn(SiteCopy, value);

  function readLanguage() {
    try {
      const saved = localStorage.getItem(languageKey);
      if (isLanguage(saved)) return saved;
      const portau = localStorage.getItem('warframe-portau-language');
      if (isLanguage(portau)) return portau;
      const requiem = JSON.parse(localStorage.getItem('warframe-requiem-v2'));
      if (isLanguage(requiem?.language)) return requiem.language;
    } catch {
      // Fall back to the browser preference.
    }
    const browser = navigator.languages?.length ? navigator.languages : [navigator.language];
    return browser.map((code) => code?.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en';
  }

  const zoomOptions = SiteZoom.levels.map((level) => '<option value="' + level + '">' + level + '%</option>').join('');
  nav.insertAdjacentHTML('beforeend', `
    <div class="site-preferences">
      <label class="theme-label">
        <span data-site-text="language">Language</span>
        <select id="language">
          <option value="en">English</option>
          <option value="ru">Русский</option>
        </select>
      </label>
      <label class="theme-label">
        <span data-site-text="theme">Theme</span>
        <select id="theme">
          <option value="auto" data-site-text="system">System</option>
          <option value="light" data-site-text="light">Light</option>
          <option value="dark" data-site-text="dark">Dark</option>
        </select>
      </label>
      <label class="theme-label">
        <span data-site-text="zoom">Scale</span>
        <select id="site-zoom">${zoomOptions}</select>
      </label>
    </div>
  `);

  const languageSelect = document.getElementById('language');
  const themeSelect = document.getElementById('theme');
  const zoomSelect = document.getElementById('site-zoom');

  const localized = [];
  for (const [marker, attr] of [['data-site-text', null], ['data-site-label', 'aria-label'], ['data-site-content', 'content']]) {
    for (const el of document.querySelectorAll('[' + marker + ']')) {
      localized.push({ el, attr, key: el.getAttribute(marker), english: attr ? el.getAttribute(attr) : el.textContent });
    }
  }

  function applyLanguage(language) {
    const translations = SiteCopy[language];
    document.documentElement.lang = language;
    languageSelect.value = language;
    for (const { el, attr, key, english } of localized) {
      const text = translations?.[key] ?? english;
      if (attr) el.setAttribute(attr, text);
      else el.textContent = text;
    }
    const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' });
    for (const time of document.querySelectorAll('[data-site-date]')) {
      time.textContent = dateFormat.format(new Date(time.dateTime + 'T00:00:00Z'));
    }
    document.dispatchEvent(new CustomEvent('site-language-change', { detail: language }));
  }

  function updateTheme(theme) {
    themeSelect.value = theme;
    SiteTheme.apply(theme);
    document.dispatchEvent(new CustomEvent('site-theme-change', { detail: theme }));
  }

  languageSelect.addEventListener('change', () => {
    const language = languageSelect.value;
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // The language can still be changed for the current page.
    }
    applyLanguage(language);
  });
  themeSelect.addEventListener('change', () => {
    SiteTheme.save(themeSelect.value);
    updateTheme(themeSelect.value);
  });

  zoomSelect.value = SiteZoom.read();
  zoomSelect.addEventListener('change', () => SiteZoom.save(Number(zoomSelect.value)));

  window.addEventListener('storage', ({ key }) => {
    if (key === SiteZoom.storageKey) {
      const zoom = SiteZoom.read();
      zoomSelect.value = zoom;
      SiteZoom.apply(zoom);
    }
    if (key === languageKey) applyLanguage(readLanguage());
    if (key === SiteTheme.storageKey) updateTheme(SiteTheme.read());
  });

  applyLanguage(readLanguage());
  updateTheme(SiteTheme.read());
})();
