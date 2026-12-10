const Requiem = (() => {
  const MODS = ['Fass', 'Jahu', 'Khra', 'Lohk', 'Netra', 'Ris', 'Vome', 'Xata', 'Oull'];
  const ALL = [];
  for (let a = 0; a < 8; a++)
    for (let b = 0; b < 8; b++)
      for (let c = 0; c < 8; c++) if (a !== b && a !== c && b !== c) ALL.push([a, b, c]);
  const hit = (s, g, i) => g[i] === 8 || s[i] === g[i];
  function outcome(s, g) {
    for (let i = 0; i < 3; i++) if (!hit(s, g, i)) return i;
    return 3;
  }
  function validEntry(h) {
    if (
      !h ||
      !Array.isArray(h.guess) ||
      h.guess.length !== 3 ||
      new Set(h.guess).size !== 3 ||
      !h.guess.every((x) => Number.isInteger(x) && x >= 0 && x <= 8)
    )
      return false;
    if (!Array.isArray(h.fb) || h.fb.length !== 3) return false;
    let stopped = false;
    for (let i = 0; i < 3; i++) {
      const v = h.fb[i];
      if (![-1, 0, 1].includes(v) || (stopped && v !== -1) || (h.guess[i] === 8 && v === 0))
        return false;
      if (v !== 1) stopped = true;
    }
    return h.fb.some((x) => x !== -1);
  }
  const matches = (s, h) => h.fb.every((v, i) => v === -1 || Number(hit(s, h.guess, i)) === v);
  const candidates = (facts, history) =>
    ALL.filter(
      (s) => facts.every((v, m) => !v || s.includes(m)) && history.every((h) => matches(s, h)),
    );
  function score(cands, g) {
    const buckets = [0, 0, 0, 0];
    cands.forEach((s) => buckets[outcome(s, g)]++);
    // A full success ends the hunt even if Oull leaves several possible secrets.
    const failures = buckets.slice(0, 3);
    return {
      worst: Math.max(...failures),
      success: buckets[3],
      mean: failures.reduce((n, b) => n + b * b, 0) / cands.length,
      buckets,
    };
  }
  function best(cands, available, useOull) {
    if (!cands.length) return null;
    const mods = MODS.map((_, i) => i).filter((i) => (i < 8 ? available[i] : useOull));
    let chosen = null;
    for (const a of mods)
      for (const b of mods)
        for (const c of mods) {
          if (a === b || a === c || b === c) continue;
          const guess = [a, b, c],
            s = score(cands, guess),
            oull = guess.includes(8) ? 1 : 0;
          if (
            !chosen ||
            s.worst < chosen.worst ||
            (s.worst === chosen.worst &&
              (s.success > chosen.success ||
                (s.success === chosen.success &&
                  (s.mean < chosen.mean || (s.mean === chosen.mean && oull < chosen.oull)))))
          )
            chosen = { guess, ...s, oull };
        }
    return chosen;
  }
  const fresh = () => ({
    version: 2,
    facts: Array(8).fill(false),
    available: Array(8).fill(true),
    useOull: false,
    history: [],
    draft: null,
    theme: 'auto',
    language: 'ru',
  });
  function validate(data) {
    if (!data || data.version !== 2)
      throw Error('Unknown progress format. A version 2 file is required.');
    for (const k of ['facts', 'available'])
      if (
        !Array.isArray(data[k]) ||
        data[k].length !== 8 ||
        !data[k].every((v) => typeof v === 'boolean')
      )
        throw Error('The mod list is invalid.');
    if (
      typeof data.useOull !== 'boolean' ||
      !['auto', 'light', 'dark'].includes(data.theme) ||
      !Array.isArray(data.history) ||
      data.history.length > 1000 ||
      !data.history.every(validEntry)
    )
      throw Error('The settings or attempt history are invalid.');
    if (data.history.some((h, i) => h.fb.every((v) => v === 1) && i !== data.history.length - 1))
      throw Error('No further attempts are allowed after a successful sequence.');
    if (!candidates(data.facts, data.history).length)
      throw Error('Murmurs and attempts contradict each other.');
    const removedLanguage = data.language === 'uk' || data.language === 'es';
    const language = removedLanguage ? 'en' : data.language === undefined ? 'ru' : data.language;
    if (!SiteI18n.hasLanguage(language))
      throw Error('The settings or attempt history are invalid.');
    const clean = {
      version: 2,
      facts: data.facts.slice(),
      available: data.available.slice(),
      useOull: data.useOull,
      theme: data.theme,
      language,
      history: data.history.map((h) => ({ guess: h.guess.slice(), fb: h.fb.slice() })),
      draft: null,
    };
    if (
      data.draft &&
      Array.isArray(data.draft.guess) &&
      data.draft.guess.length === 3 &&
      data.draft.guess.every((v) => Number.isInteger(v) && v >= 0 && v <= 8) &&
      Array.isArray(data.draft.fb) &&
      data.draft.fb.length === 3 &&
      data.draft.fb.every((v) => [-1, 0, 1].includes(v))
    )
      clean.draft = { guess: data.draft.guess.slice(), fb: data.draft.fb.slice() };
    return clean;
  }
  return { MODS, ALL, hit, outcome, validEntry, matches, candidates, score, best, fresh, validate };
})();

(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    R = Requiem,
    KEY = 'warframe-requiem-v2';
  const I18n = SiteI18n;
  let state = R.fresh(),
    cands = [],
    recommendation = null,
    storageOK = true,
    restoreError = '';
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = R.validate(JSON.parse(raw));
  } catch (e) {
    storageOK = false;
    restoreError =
      e instanceof SyntaxError ? 'The progress file is invalid. Valid JSON is required.' : e.message;
  }
  state.language = document.documentElement.lang;
  state.theme = SiteTheme.read();
  const SLOTS = [0, 1, 2];
  const FEEDBACK = [
    [1, '✓', 'Correct'],
    [0, '✕', 'Wrong'],
    [-1, '?', 'Untested'],
  ];
  const t = (text, args) => I18n.translate(state.language, text, args);
  const glyph = (m) => `<span class="glyph" data-mod="${m}" aria-hidden="true"></span>`;
  const modLabel = (m) => `<span class="mod-name">${glyph(m)}<span>${R.MODS[m]}</span></span>`;
  const sequence = (g) =>
    `<span class="sequence">${g
      .map((m) => `<span class="sequence-mod">${modLabel(m)}</span>`)
      .join('<span class="arrow" aria-hidden="true">→</span>')}</span>`;
  const translatedNodes = [];
  const textWalker = document.createTreeWalker(
    document.querySelector('main'),
    NodeFilter.SHOW_TEXT,
  );
  while (textWalker.nextNode()) {
    const node = textWalker.currentNode;
    const source = node.nodeValue;
    if (I18n.hasMessage(source.trim())) translatedNodes.push({ node, source });
  }
  let renderedLanguage = null;
  function localizeStatic() {
    if (renderedLanguage === state.language) return;
    for (const { node, source } of translatedNodes) {
      if (node.isConnected) node.nodeValue = source.replace(source.trim(), t(source.trim()));
    }
    renderedLanguage = state.language;
    $('copy-account').title = t('Copy username');
    const metadata = I18n.getLanguage(state.language).metadata;
    document.title = metadata.title;
    document.querySelector('meta[name=description]').content = metadata.description;
    for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
      document.querySelector(selector).content = metadata.title;
    }
    for (const selector of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      document.querySelector(selector).content = metadata.description;
    }
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOK = true;
    } catch (e) {
      storageOK = false;
    }
    $('storage').textContent = t(
      storageOK
        ? 'Progress is saved in this browser. Download JSON to transfer or back it up.'
        : 'Autosave is unavailable. Download your progress before closing the page.',
    );
  }
  function readDraft() {
    return {
      guess: SLOTS.map((i) => +$('mod' + i).value),
      fb: SLOTS.map((i) => {
        const e = document.querySelector('input[name="fb' + i + '"]:checked');
        return e ? +e.value : -1;
      }),
    };
  }
  function setDraft(d) {
    SLOTS.forEach((i) => {
      $('mod' + i).value = d.guess[i];
      $('fb' + i + '-' + d.fb[i]).checked = true;
    });
    sync();
  }
  function sync() {
    let stopped = false;
    for (let i = 0; i < 3; i++) {
      const mod = +$('mod' + i).value;
      for (const [value] of FEEDBACK) {
        $('fb' + i + '-' + value).disabled = stopped || (mod === 8 && value === 0);
      }
      if (stopped || (mod === 8 && $('fb' + i + '-0').checked)) $('fb' + i + '--1').checked = true;
      $('slot' + i).classList.toggle('inactive', stopped);
      $('selected-glyph' + i).dataset.mod = mod;
      if (!$('fb' + i + '-1').checked) stopped = true;
    }
    state.draft = readDraft();
    $('apply').disabled = !R.validEntry(state.draft);
  }
  function buildSlots() {
    $('slots').innerHTML = SLOTS.map(
      (i) =>
        `<fieldset class="slot" id="slot${i}"><legend>${t('Slot ' + (i + 1))}</legend><span class="glyph selected-glyph" id="selected-glyph${i}" data-mod="0" aria-hidden="true"></span><select id="mod${i}" aria-label="${t('Mod in slot {n}', { n: i + 1 })}">${R.MODS.map((n, m) => `<option value="${m}">${n}</option>`).join('')}</select><div class="seg">${FEEDBACK.map(
          ([v, sign, label]) =>
            `<input type="radio" name="fb${i}" id="fb${i}-${v}" value="${v}"><label for="fb${i}-${v}"><span class="d">${sign}</span>${t(label)}</label>`,
        ).join('')}</div></fieldset>`,
    ).join('');
  }
  function percent(n) {
    return (
      ((100 * n) / cands.length).toLocaleString(I18n.getLanguage(state.language).locale, {
        maximumFractionDigits: 1,
      }) + '%'
    );
  }
  function updateMetrics() {
    const d = readDraft();
    if (new Set(d.guess).size !== 3) {
      $('metrics').textContent = t('Choose three distinct mods: the Parazon does not allow duplicates.');
      return;
    }
    const s = R.score(cands, d.guess);
    $('metrics').textContent =
      t('Selected sequence: {p} success chance', { p: percent(s.success) }) +
      t(
        s.success === cands.length
          ? ' · full sequence guaranteed.'
          : ' · a failed attempt leaves at most {worst} of {n} secrets.',
        { worst: s.worst, n: cands.length },
      );
  }

  function renderFacts() {
    $('facts').innerHTML = state.facts
      .map(
        (v, m) =>
          `<button class="fact" type="button" data-m="${m}" data-s="${v ? 1 : 0}" aria-pressed="${v}"><span class="n">${modLabel(m)}</span><span class="st">${t(v ? 'revealed' : 'unknown')}</span></button>`,
      )
      .join('');
    $('known-count').textContent = t('{n} / 3 revealed', { n: state.facts.filter(Boolean).length });
    $('inventory').innerHTML = state.available
      .map(
        (v, m) =>
          `<label class="inventory-label"><input type="checkbox" data-m="${m}" ${v ? 'checked' : ''}>${modLabel(m)}</label>`,
      )
      .join('');
  }

  function renderRecommendation() {
    const won = state.history.some((h) => h.fb.every((v) => v === 1)),
      guaranteed = recommendation && recommendation.success === cands.length;
    $('entry').hidden = won;
    $('finished').hidden = !won;
    $('recommendation').classList.toggle('success', won || !!guaranteed);
    if (won)
      $('recommendation').textContent = t(
        'The sequence worked. The planetary hunt is complete.',
      );
    else if (!recommendation)
      $('recommendation').textContent = t(
        'Not enough available mods for a sequence. Update your inventory or enable Oull. This does not change the secret.',
      );
    else
      $('recommendation').innerHTML = `<span class="recommendation-title">${t(
        guaranteed
          ? 'Recommendation: confirmed sequence'
          : 'Recommendation for the next attempt',
      )}</span>${sequence(recommendation.guess)}`;
    function note(s) {
      const e = document.createElement('span');
      e.className = 'solution-note';
      e.textContent = s;
      $('recommendation').append(e);
    }
    if (cands.length === 1)
      note(t('Exact secret:') + ' ' + cands[0].map((m) => R.MODS[m]).join(' → ') + '.');
    else if (guaranteed)
      note(t('Oull lets you complete the sequence even though the hidden word is still unknown.'));
    if (!won && cands.length === 1 && !guaranteed)
      note(t('You need the missing mods or Oull for a guaranteed attempt.'));
    $('exact').innerHTML =
      cands.length === 1 ? cands[0].map((m) => `<span>${modLabel(m)}</span>`).join('') : '';
    $('exact').hidden = cands.length !== 1;
  }

  function renderPossibilities() {
    $('positions').innerHTML = SLOTS.map((i) => {
      const counts = Array(8).fill(0);
      cands.forEach((s) => counts[s[i]]++);
      return `<div><strong>${t('Slot ' + (i + 1))}</strong>${counts
        .map((n, m) =>
          n ? `<span class="position-row">${modLabel(m)}<span>${percent(n)}</span></span>` : '',
        )
        .join('')}</div>`;
    }).join('');
    $('candidates-title').textContent = t('Remaining combinations') + ' · ' + cands.length;
    $('candidates').innerHTML = cands
      .map(
        (s, i) => `<tr><td>${i + 1}</td>${s.map((m) => `<td>${modLabel(m)}</td>`).join('')}</tr>`,
      )
      .join('');
  }

  function renderHistory() {
    $('history').innerHTML = state.history
      .map(
        (h, i) =>
          `<li><span class="turn">${i + 1}</span><span class="chips">${h.guess
            .map(
              (m, j) =>
                `<span class="chip ${h.fb[j] === 1 ? 'pass' : h.fb[j] === 0 ? 'fail' : 'unknown'}">${modLabel(m)}<small>${h.fb[j] === 1 ? '✓' : h.fb[j] === 0 ? '✕' : '?'}</small></span>`,
            )
            .join(
              '',
            )}</span><button type="button" data-delete="${i}" aria-label="${t('Delete attempt {n}', { n: i + 1 })}">×</button></li>`,
      )
      .join('');
    $('hist-empty').hidden = !!state.history.length;
  }

  function render(keepDraft = false) {
    cands = R.candidates(state.facts, state.history);
    recommendation = R.best(cands, state.available, state.useOull);
    renderFacts();
    $('use-oull').checked = state.useOull;
    $('count').textContent = cands.length;
    $('turn-no').textContent = state.history.length + 1;
    renderRecommendation();
    const d =
      keepDraft && state.draft
        ? state.draft
        : { guess: recommendation ? recommendation.guess : cands[0], fb: [-1, -1, -1] };
    buildSlots();
    setDraft(d);
    updateMetrics();
    $('suggest').disabled = !recommendation;
    $('undo').disabled = $('undo-finished').disabled = state.history.length === 0;
    renderPossibilities();
    renderHistory();
    localizeStatic();
    save();
  }
  function clearMessages() {
    for (const id of ['msg', 'fmsg', 'save-msg', 'copy-status']) $(id).textContent = '';
  }
  function undo() {
    state.history.pop();
    $('msg').textContent = '';
    render();
  }
  $('slots').addEventListener('change', (e) => {
    if (e.target.tagName === 'SELECT') {
      const i = +e.target.id.slice(3);
      for (let j = i; j < 3; j++) $('fb' + j + '--1').checked = true;
    }
    $('msg').textContent = '';
    sync();
    save();
    updateMetrics();
  });
  $('facts').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-m]');
    if (!b) return;
    const facts = state.facts.slice();
    facts[+b.dataset.m] = !facts[+b.dataset.m];
    if (!R.candidates(facts, state.history).length) {
      $('fmsg').textContent = t(
        'This Murmur conflicts with your history, or three words are already selected. Check your selections and attempts.',
      );
      return;
    }
    $('fmsg').textContent = '';
    state.facts = facts;
    render();
  });
  $('inventory').addEventListener('change', (e) => {
    state.available[+e.target.dataset.m] = e.target.checked;
    render();
  });
  $('use-oull').addEventListener('change', (e) => {
    state.useOull = e.target.checked;
    render();
  });
  document.addEventListener('site-theme-change', ({ detail }) => {
    state.theme = detail;
    save();
  });
  document.addEventListener('site-language-change', ({ detail }) => {
    state.language = detail;
    clearMessages();
    render(true);
  });
  $('apply').addEventListener('click', () => {
    const h = readDraft();
    if (!R.validEntry(h)) {
      $('msg').textContent = t('Enter three distinct mods and check results from left to right.');
      return;
    }
    const next = R.candidates(state.facts, state.history.concat(h));
    if (!next.length) {
      $('msg').textContent = t(
        'This result conflicts with your Murmurs or earlier attempts. Check the mods and the first failed slot.',
      );
      return;
    }
    $('msg').textContent =
      next.length === cands.length && !h.fb.every((v) => v === 1)
        ? t(
            'This check adds no information about the secret (for example, only Oull was tested). The attempt is saved.',
          )
        : '';
    state.history.push(h);
    render();
  });
  $('suggest').addEventListener('click', () => {
    if (recommendation) {
      setDraft({ guess: recommendation.guess, fb: [-1, -1, -1] });
      $('msg').textContent = '';
      updateMetrics();
      save();
    }
  });
  $('undo').addEventListener('click', undo);
  $('undo-finished').addEventListener('click', undo);
  $('history').addEventListener('click', (e) => {
    const b = e.target.closest('[data-delete]');
    if (b) {
      state.history.splice(+b.dataset.delete, 1);
      $('msg').textContent = '';
      render();
    }
  });
  $('reset').addEventListener('click', () => {
    if (
      (state.history.length || state.facts.some(Boolean)) &&
      !confirm(
        t(
          'Start a new hunt? Current Murmurs and attempt history will be cleared. Download your progress first if you want a backup.',
        ),
      )
    )
      return;
    const prev = state;
    state = R.fresh();
    state.available = prev.available;
    state.useOull = prev.useOull;
    state.theme = prev.theme;
    state.language = prev.language;
    clearMessages();
    render();
  });
  $('export').addEventListener('click', () => {
    state.draft = readDraft();
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'requiem-progress.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw Error('File too large (1 MB maximum).');
      const data = R.validate(JSON.parse(await file.text()));
      if (
        (state.history.length || state.facts.some(Boolean)) &&
        !confirm(t('Replace the current hunt with the data from this file?'))
      )
        return;
      const { language, theme } = state;
      state = { ...data, language, theme };
      clearMessages();
      render(true);
      $('save-msg').textContent = t('Progress loaded.');
    } catch (err) {
      $('save-msg').textContent = t('Could not load progress: {error}', {
        error: t(
          err instanceof SyntaxError
            ? 'The progress file is invalid. Valid JSON is required.'
            : err.message,
        ),
      });
    } finally {
      e.target.value = '';
    }
  });
  let copyNoticeTimer;
  function showCopyNotice(message) {
    clearTimeout(copyNoticeTimer);
    $('copy-status').textContent = t(message);
    copyNoticeTimer = setTimeout(() => { $('copy-status').textContent = ''; }, 4000);
  }
  $('copy-account').addEventListener('click', async () => {
    const account = document.querySelector('.account');
    try {
      await navigator.clipboard.writeText(account.textContent.trim());
      showCopyNotice('Username copied, thank you!');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(account);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      showCopyNotice('Username selected. You can copy it manually.');
    }
  });
  render(true);
  if (restoreError)
    $('save-msg').textContent = t(
      'Could not restore progress: {error} You can load a backup JSON file.',
      { error: t(restoreError) },
    );
})();
