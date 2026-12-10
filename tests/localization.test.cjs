const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const context = vm.createContext({});
const page = path.join(root, 'requiem', 'index.html');
const html = fs.readFileSync(page, 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)(?:\?[^" ]*)?" defer><\/script>/g)]
  .map((match) => match[1])
  .filter((file) => !['site-copy.js', 'site.js'].includes(path.basename(file)));
for (const file of scripts) {
  const source = fs.readFileSync(path.resolve(path.dirname(page), file), 'utf8');
  // Load the solver without starting its browser UI.
  vm.runInContext(path.basename(file) === 'app.js' ? source.slice(0, source.indexOf('\n(() => {')) : source,
    context, { filename: file });
}
const i18n = vm.runInContext('SiteI18n', context);
const solver = vm.runInContext('Requiem', context);
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('Requiem uses English source strings and matching Russian placeholders', () => {
  for (const [code, pack] of i18n.languages()) {
    if (code === 'en') assert.equal(Object.keys(pack.messages).length, 0);
    assert.ok(pack.label && pack.metadata.title && pack.metadata.description, code);
    assert.doesNotThrow(() => new Intl.NumberFormat(pack.locale));
    for (const [key, value] of Object.entries(pack.messages)) {
      assert.equal(typeof value, 'string', `${code}: ${key}`);
      assert.ok(value.trim(), `${code}: ${key}`);
      assert.deepEqual(placeholders(value), placeholders(key), `${code}: ${key}`);
    }
  }
});

test('language detection respects browser preference order and regional tags', () => {
  assert.equal(i18n.detectLanguage(['fr-FR', 'uk-UA', 'ru-RU']), 'ru');
  assert.equal(i18n.detectLanguage(['es-MX']), 'en');
  assert.equal(i18n.detectLanguage(['EN-gb']), 'en');
  assert.equal(i18n.detectLanguage(['ru-RU']), 'ru');
  assert.equal(i18n.detectLanguage(['fr-FR']), 'en');
  assert.equal(i18n.detectLanguage([undefined]), 'en');
});

test('translation substitutes parameters and falls back safely', () => {
  const key = 'Mod in slot {n}';
  assert.equal(i18n.translate('en', key, { n: 0 }), 'Mod in slot 0');
  assert.equal(i18n.translate('en', key), 'Mod in slot {n}');
  assert.equal(i18n.translate('unknown', key, { n: 2 }), 'Mod in slot 2');
  assert.equal(i18n.translate('en', 'Unregistered {n}', { n: 3 }), 'Unregistered 3');
  i18n.register('test', { messages: {} });
  assert.equal(i18n.translate('test', key, { n: 1 }), 'Mod in slot 1');
  assert.equal(i18n.hasMessage(key), true);
  assert.equal(i18n.hasMessage('toString'), false);
  assert.throws(() => i18n.register('en', {}), /Duplicate language/);
});

test('saved hunts keep language and progress; old saves without language still load', () => {
  const saved = { ...solver.fresh(), language: 'ru', facts: [true, false, false, false, false, false, false, false],
    history: [{ guess: [0, 1, 2], fb: [1, 0, -1] }] };
  const restored = solver.validate(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.language, 'ru');
  assert.deepEqual(restored.facts, saved.facts);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.history)), saved.history);
  for (const language of ['uk', 'es']) {
    const migrated = solver.validate({ ...saved, language });
    assert.equal(migrated.language, 'en');
    assert.deepEqual(migrated.facts, saved.facts);
    assert.deepEqual(JSON.parse(JSON.stringify(migrated.history)), saved.history);
  }
  delete saved.language;
  assert.equal(solver.validate(saved).language, 'ru');
  assert.throws(() => solver.validate({ ...saved, language: 'unsupported' }));
});

test('Portau ships English and Russian with matching messages and placeholders', () => {
  const page = fs.readFileSync(path.join(root, 'portau', 'index.html'), 'utf8');
  const portau = vm.createContext({});
  for (const file of ['i18n.js', 'portau/en.js', 'portau/ru.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), portau, { filename: file });
  }
  const registry = vm.runInContext('SiteI18n', portau);
  assert.equal(Array.from(registry.languages(), ([code]) => code).join(','), 'en,ru');

  const english = registry.getLanguage('en').messages;
  const russian = registry.getLanguage('ru').messages;
  assert.deepEqual(Object.keys(english).sort(), Object.keys(russian).sort());
  for (const [key, value] of Object.entries(english)) {
    assert.ok(value.trim() && russian[key].trim(), key);
    assert.deepEqual(placeholders(value), placeholders(russian[key]), key);
  }
  for (const [, key] of page.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) {
    assert.ok(registry.hasMessage(key), key);
  }
});

test('every site page uses the shared controls and defines all its localized text', () => {
  const site = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, 'site-copy.js'), 'utf8'), site);
  const { ru } = vm.runInContext('SiteCopy', site);
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const entries = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => new URL(url));
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const siteRoot = new URL(home.match(/<link rel="canonical" href="([^"]+)">/)[1]);
  assert.ok(entries.some((entry) => entry.href === siteRoot.href));
  for (const entry of entries) {
    assert.equal(entry.origin, siteRoot.origin);
    assert.ok(entry.pathname.startsWith(siteRoot.pathname), entry.pathname);
    const route = entry.pathname.slice(siteRoot.pathname.length);
    const page = fs.readFileSync(path.join(root, route, 'index.html'), 'utf8');
    assert.match(page, /<script src="[^"]*site\.js" defer>/, route);
    for (const [, key] of page.matchAll(/data-site-(?:text|label|content)="([^"]+)"/g)) {
      assert.ok(ru[key]?.trim(), route + ' ' + key);
    }
  }
});
