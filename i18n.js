// Classic scripts keep the static site usable over HTTP and directly from disk.
const SiteI18n = (() => {
  'use strict';
  const packs = new Map();
  const fallbackLanguage = 'en';

  function register(code, pack) {
    if (packs.has(code)) throw new Error(`Duplicate language: ${code}`);
    packs.set(code, pack);
  }

  function getLanguage(code) {
    return packs.get(code) || packs.get(fallbackLanguage);
  }

  function detectLanguage(preferences = []) {
    for (const language of preferences) {
      const code = language?.toLowerCase().split('-')[0];
      if (packs.has(code)) return code;
    }
    return packs.has('en') ? 'en' : fallbackLanguage;
  }

  function translate(code, key, args = {}) {
    const messages = getLanguage(code).messages;
    const fallback = getLanguage(fallbackLanguage).messages;
    const text = Object.hasOwn(messages, key) ? messages[key]
      : Object.hasOwn(fallback, key) ? fallback[key] : key;
    return text.replace(/\{(\w+)\}/g, (_, name) => args[name] ?? `{${name}}`);
  }

  return {
    register,
    getLanguage,
    detectLanguage,
    translate,
    languages: () => [...packs.entries()],
    hasLanguage: (code) => packs.has(code),
    hasMessage: (key) => [...packs.values()].some(({ messages }) => Object.hasOwn(messages, key)),
  };
})();
