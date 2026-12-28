(function () {
  'use strict';

  const {
    HARMONIES,
    DEFAULT_HARMONY,
    combine,
    explore,
    wheelHue,
    hslToRgb,
    rgbToHslExact,
    rgbToHex,
    hexToRgb,
    getContrastRatio,
    evaluateWcag,
    bestInk,
    ensureContrast,
    checkTheme,
    generatePalette,
  } = window.ColorMath;

  const { FORMATS, sanitizeTokenName } = window.ExportUtils;
  const { TEMPLATES, DEFAULT_CONTENT } = window.PreviewTemplates;

  const SUN_ICON =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
  const MOON_ICON =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const STORE_KEY = 'hueforge.v1';
  const ROLE_NAMES = {
    text: 'Text',
    background: 'Background',
    primary: 'Primary',
    secondary: 'Secondary',
    accent: 'Accent',
    extra: 'Extra',
  };
  const PAGE_FIELDS = ['text', 'background']; // these two are set separately for light and dark
  const COMPANIONS = ['secondary', 'accent', 'extra'];
  const NO_CUSTOM = {
    secondary: null,
    accent: null,
    extra: null,
    light: { text: null, background: null },
    dark: { text: null, background: null },
  };

  const state = {
    hex: '#2563EB', // the exact primary colour; everything else is matched to it
    harmony: DEFAULT_HARMONY, // a key of HARMONIES
    turn: 0, // how many places the supporting colours have moved between roles
    explore: 'primary', // the colour shown under hues, tints, shades and tones
    custom: structuredClone(NO_CUSTOM), // colours the user picked instead of the matched ones
    appTheme: 'dark', // 'light' | 'dark'
    typo: {
      weight: '400',
      italic: false,
      baseSize: 16,
      ratio: 1.2,
      bgKey: 'background',
      fgKey: 'text',
      customHex: null, // text colour accepted from a contrast suggestion
    },
    exportFormat: 'css',
    includeMixes: false,
    tokenName: 'brand',
    saved: [],
    template: 'landing',
    // Only what the user typed. Empty fields fall back to DEFAULT_CONTENT.
    content: { brand: '', headline: '', text: '', cta: '', font: '', logo: '', logoOnly: false },
    palette: null,
  };

  const history = { items: [], index: -1 };

  const el = Object.fromEntries(
    [
      'fields', 'textWarning',
      'randomizeBtn', 'undoBtn', 'redoBtn', 'saveBtn', 'shareBtn', 'savedWrap', 'savedList',
      'comboGrid', 'comboSelect', 'wheel', 'comboName', 'comboDesc', 'comboSwap',
      'exploreTabs', 'scaleDesc', 'scaleGrid', 'huesGrid', 'tintsGrid', 'shadesGrid', 'tonesGrid', 'rolesLight', 'rolesDark',
      'previewStage', 'previewThemeToggle', 'previewThemeIcon', 'previewThemeLabel',
      'templateTabs', 'contentToggle', 'contentEditor', 'contentFont', 'contentReset',
      'logoInput', 'logoPickLabel', 'logoRemove', 'logoOnly', 'logoOnlyWrap',
      'pvPassRate', 'pvRoleCount', 'pvTableBody',
      'fontPicker', 'fontWeight', 'italicToggle', 'baseSizeRange', 'baseSizeValue', 'scaleRatioPicker',
      'typoBgSelect', 'typoFgSelect', 'swapTypoColors', 'typoContrastScoreboard', 'contrastFix',
      'typoSpecimenBox', 'specimenFontMeta', 'specimenColorMeta', 'specimenHeading', 'specimenBody', 'typeScaleList',
      'tokenNameInput', 'exportTabs', 'includeMixes', 'exportHint', 'exportCodeOutput', 'copyExportBtn',
      'downloadExportBtn', 'toast',
    ].map((id) => [id, document.getElementById(id)])
  );

  let toastTimer = null;

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
  }

  async function copyText(text, label) {
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(ok ? label || `Copied ${text}` : "Couldn't copy. Your browser blocked the clipboard.");
  }

  /* ---------- Colour state, history and storage ---------- */

  /** Accepts 3 or 6 digit hex, with or without #. Returns #RRGGBB or null. */
  function normalizeHex(value) {
    const rgb = hexToRgb(value);
    return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : null;
  }

  /** The colour a field shows in the current theme. Null for a fourth colour the combination lacks. */
  function fieldHex(field) {
    if (PAGE_FIELDS.includes(field)) return state.palette.themes[state.appTheme][field];
    const { combo } = state.palette;
    const own = combo.find((c) => c.role === field);
    if (own) return own.hex;
    return field === 'accent' ? combo[1].hex : null;
  }

  /** Where a field's own value lives: per theme for text and background, shared for the rest. */
  const customSlot = (field) => (PAGE_FIELDS.includes(field) ? state.custom[state.appTheme] : state.custom);
  const isCustom = (field) => Boolean(customSlot(field)[field]);

  /** Sets a field to an exact hex, or back to the matched colour with null. */
  function setField(field, hex) {
    if (field === 'primary') state.hex = hex;
    else customSlot(field)[field] = hex;
    updateAll();
  }

  // Unrounded HSL behind each hue bar, so dragging away and back loses nothing.
  const barHsl = {};

  function hslFor(field) {
    const hex = fieldHex(field);
    if (barHsl[field]?.hex === hex) return barHsl[field];
    const { r, g, b } = hexToRgb(hex);
    const hsl = rgbToHslExact(r, g, b);
    // Grays have no hue of their own, so leave the bar where it was.
    if (hsl.s < 1) hsl.h = barHsl[field]?.h ?? 0;
    barHsl[field] = { ...hsl, hex };
    return barHsl[field];
  }

  /** Turns a colour around the wheel and leaves its strength and lightness alone. */
  function setHue(field, h) {
    const hsl = { ...hslFor(field), h };
    if (PAGE_FIELDS.includes(field)) {
      // Near-black and near-white need some strength before a hue shows.
      hsl.s = Math.max(hsl.s, 35);
      hsl.l = Math.min(95, Math.max(8, hsl.l));
    } else if (hsl.s < 1) {
      // Grays look the same at every hue, so start those from a clear colour.
      Object.assign(hsl, { s: 70, l: 50 });
    }
    const rgb = hslToRgb(hsl.h, hsl.s, hsl.l);
    hsl.hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    barHsl[field] = hsl;
    setField(field, hsl.hex);
  }

  /** A copy of everything that defines the palette, for undo, saving and storage. */
  const snapshot = () => {
    const { hex, harmony, turn, custom } = state;
    return structuredClone({ hex, harmony, turn, custom });
  };

  function persist() {
    try {
      const { tokenName, appTheme, saved, template, content } = state;
      const data = { ...snapshot(), tokenName, appTheme, saved, template, content };
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false; // storage is off or full; everything else still works
    }
  }

  /** Records a finished change as one undo step. Dragging a slider counts once. */
  function commit() {
    const next = snapshot();
    if (JSON.stringify(history.items[history.index]) !== JSON.stringify(next)) {
      history.items = [...history.items.slice(0, history.index + 1).slice(-99), next];
      history.index = history.items.length - 1;
    }
    renderHistoryButtons();
    persist();
  }

  function travel(step) {
    const item = history.items[history.index + step];
    if (!item) return;
    history.index += step;
    Object.assign(state, structuredClone(item));
    updateAll();
    renderHistoryButtons();
    persist();
  }

  function renderHistoryButtons() {
    el.undoBtn.disabled = history.index <= 0;
    el.redoBtn.disabled = history.index >= history.items.length - 1;
  }

  /** Reads a colour, its combination and the user's own colours from stored data. Returns null without a usable colour. */
  function parseSet(data) {
    // One earlier version stored its main colour as colors.primary.
    const hex = normalizeHex(data?.hex || data?.colors?.primary || '');
    if (!hex) return null;
    const harmony = Object.hasOwn(HARMONIES, data.harmony) ? data.harmony : DEFAULT_HARMONY;
    const turn = Number(data.turn);
    const from = data.custom || data.colors || {};
    const own = (source, keys) => Object.fromEntries(keys.map((k) => [k, normalizeHex(source?.[k] || '')]));
    return {
      hex,
      harmony,
      turn: turn > 0 && turn < HARMONIES[harmony].angles.length ? Math.floor(turn) : 0,
      custom: {
        ...own(from, COMPANIONS),
        light: own(from.light, PAGE_FIELDS),
        dark: own(from.dark, PAGE_FIELDS),
      },
    };
  }

  /** Stored data and links can be edited by hand, so everything is validated. */
  function restore() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
      Object.assign(state, parseSet(data));
      if (typeof data.tokenName === 'string') state.tokenName = data.tokenName.slice(0, 24);
      if (data.appTheme === 'light' || data.appTheme === 'dark') state.appTheme = data.appTheme;
      if (Object.hasOwn(TEMPLATES, data.template)) state.template = data.template;
      const content = data.content || {};
      Object.keys(DEFAULT_CONTENT).forEach((k) => {
        if (typeof content[k] === 'string') state.content[k] = content[k].slice(0, 220);
      });
      if ([...el.fontPicker.options].some((o) => o.value === content.font)) state.content.font = content.font;
      if (/^data:image\/png;base64,/.test(content.logo)) state.content.logo = content.logo;
      state.content.logoOnly = content.logoOnly === true;
      if (Array.isArray(data.saved)) {
        state.saved = data.saved
          .filter((p) => typeof p?.name === 'string' && parseSet(p))
          .map((p) => ({ name: p.name.slice(0, 24), ...parseSet(p) }));
      }
    } catch {
      // Nothing usable stored: keep the defaults.
    }

    const params = new URLSearchParams(location.search);
    const shared = parseSet({
      hex: params.get('c'),
      harmony: params.get('h'),
      turn: params.get('t'),
      custom: {
        secondary: params.get('s'),
        accent: params.get('a'),
        extra: params.get('e'),
        light: { text: params.get('lt'), background: params.get('lb') },
        dark: { text: params.get('dt'), background: params.get('db') },
      },
    });
    if (shared) {
      Object.assign(state, shared);
      if (params.get('m') === 'light' || params.get('m') === 'dark') state.appTheme = params.get('m');
      if (params.get('name')) state.tokenName = params.get('name').slice(0, 24);
      try {
        // Drop the query so later edits aren't undone by a refresh.
        window.history.replaceState(null, '', location.pathname + location.hash);
      } catch {
        // Not allowed on some file:// pages.
      }
    }
  }

  function renderSaved() {
    el.savedWrap.hidden = state.saved.length === 0;
    el.savedList.replaceChildren(
      ...state.saved.map((p, i) => {
        const li = document.createElement('li');
        const apply = document.createElement('button');
        apply.type = 'button';
        apply.className = 'saved-apply';
        const dots = document.createElement('span');
        dots.className = 'saved-colors';
        generatePalette(p.hex, p.harmony, p.turn, p.custom).combo.forEach((c) => {
          const dot = document.createElement('span');
          dot.className = 'saved-dot';
          dot.style.background = c.hex;
          dots.append(dot);
        });
        const label = document.createElement('span');
        label.textContent = `${p.name}, ${HARMONIES[p.harmony].label.toLowerCase()}`;
        apply.append(dots, label);
        apply.title = p.hex;
        apply.addEventListener('click', () => {
          state.tokenName = p.name;
          el.tokenNameInput.value = p.name;
          const { name, ...set } = p;
          Object.assign(state, structuredClone(set));
          updateAll();
          commit();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'saved-delete';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `Delete ${label.textContent} ${p.hex}`);
        remove.addEventListener('click', () => {
          state.saved.splice(i, 1);
          persist();
          renderSaved();
          (el.savedList.querySelector('button') || el.saveBtn).focus();
        });
        li.append(apply, remove);
        return li;
      })
    );
  }

  /* ---------- Rendering ---------- */

  function buildFields() {
    el.fields.innerHTML = Object.entries(ROLE_NAMES)
      .map(
        ([field, name]) => `
      <div class="field" data-field="${field}">
        <input type="color" class="field-swatch" aria-label="${name} colour picker" title="Open the colour picker" />
        <div class="field-row">
          <label class="field-name" for="hex-${field}">${name}</label>
          <input type="text" id="hex-${field}" class="studio-input mono-input" maxlength="7" spellcheck="false" autocomplete="off" />
        </div>
        <input type="range" class="range-slider hue-slider" min="0" max="360" aria-label="${name} hue" />
        <div class="field-note"></div>
      </div>`
      )
      .join('');
    el.fields.querySelectorAll('.field').forEach((node) => {
      const { field } = node.dataset;
      const [picker, hexInput, hueBar] = node.querySelectorAll('input');

      hueBar.addEventListener('input', () => setHue(field, Number(hueBar.value)));
      hueBar.addEventListener('change', commit);
      picker.addEventListener('input', () => setField(field, normalizeHex(picker.value)));
      picker.addEventListener('change', commit);

      // Update live once six digits are in; short forms wait for Enter or blur.
      hexInput.addEventListener('input', () => {
        const hex = normalizeHex(hexInput.value);
        if (hex && hexInput.value.replace('#', '').trim().length === 6) setField(field, hex);
      });
      hexInput.addEventListener('blur', () => {
        const hex = normalizeHex(hexInput.value);
        if (!hex) showToast('Enter a hex colour such as #2563EB');
        // Leaving a field untouched must not turn a matched colour into a chosen one.
        else if (hex !== fieldHex(field)) setField(field, hex);
        hexInput.value = fieldHex(field) || '';
        commit();
      });
      hexInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') hexInput.blur();
      });
      node.querySelector('.field-note').addEventListener('click', (e) => {
        if (!e.target.closest('button')) return;
        setField(field, null);
        commit();
        hexInput.focus();
      });
    });
  }

  function fieldNote(field) {
    if (field === 'primary') return 'Everything else follows this';
    if (isCustom(field)) return '<button type="button">Match to primary</button>';
    if (field === 'accent' && !state.palette.combo[2]) return 'Same as secondary';
    return 'Matched to primary';
  }

  function renderFields() {
    el.fields.querySelectorAll('.field').forEach((node) => {
      const { field } = node.dataset;
      const hex = fieldHex(field);
      node.hidden = !hex;
      if (!hex) return;
      const [picker, hexInput, hueBar] = node.querySelectorAll('input');
      picker.value = hex.toLowerCase();
      if (document.activeElement !== hexInput) hexInput.value = hex;
      hueBar.value = Math.round(hslFor(field).h);
      const note = node.querySelector('.field-note');
      const html = fieldNote(field);
      if (note.innerHTML !== html) note.innerHTML = html;
    });

    const bg = hexToRgb(fieldHex('background'));
    const text = hexToRgb(fieldHex('text'));
    const ratio = getContrastRatio(text, bg);
    el.textWarning.hidden = ratio >= 4.5;
    if (ratio < 4.5) {
      const fix = ensureContrast(text, [bg], 4.5);
      const fixHex = rgbToHex(fix.r, fix.g, fix.b);
      el.textWarning.innerHTML = `
        <span>Your text is hard to read on this background: ${ratio.toFixed(1)}:1, and 4.5:1 is the minimum.</span>
        <button type="button" class="btn-studio btn-studio-outline" data-fix="${fixHex}">
          <span class="saved-dot" style="background:${fixHex}"></span>Use ${fixHex} for text
        </button>`;
    }

    const { hex } = state;
    document.documentElement.style.setProperty('--studio-accent', hex);
    document.documentElement.style.setProperty('--studio-accent-ink', bestInk(hexToRgb(hex)).hex);
  }

  function renderSwatches(container, swatches, name, emptyText) {
    if (!swatches.length) {
      container.innerHTML = `<p class="scale-empty">${emptyText}</p>`;
      return;
    }
    container.innerHTML = swatches
      .map((sw) => {
        const level = sw.ink.ratio >= 7 ? 'AAA' : 'AA';
        return `
        <button type="button" class="swatch" data-copy="${sw.hex}" style="background:${sw.hex};color:${sw.ink.hex}"
          title="Copy ${sw.hex}. Text ${sw.ink.hex}, contrast ${sw.ink.ratio.toFixed(1)}:1">
          <span class="swatch-step">${name}${sw.step}</span>
          ${sw.isBase ? '<span class="swatch-base">Exact</span>' : ''}
          <span class="swatch-hex">${sw.hex}</span>
          <span>${sw.ink.label} text</span>
          <span>${level} ${sw.ink.ratio.toFixed(1)}</span>
        </button>`;
      })
      .join('');
  }

  /** Where the colours sit on the wheel, joined up to show the shape of the combination. */
  function renderWheel() {
    const { combo, harmony } = state.palette;
    const start = wheelHue(combo[0].rgb);
    const taken = [];
    const dots = combo.map((c) => {
      const angle = (c.angle + 720) % 360;
      // Colours that share a hue step inwards so none is hidden.
      const radius = 86 - 30 * taken.filter((a) => Math.min(Math.abs(a - angle), 360 - Math.abs(a - angle)) < 9).length;
      taken.push(angle);
      const rad = ((start + angle - 90) * Math.PI) / 180;
      return { ...c, angle, x: 100 + radius * Math.cos(rad), y: 100 + radius * Math.sin(rad) };
    });
    const around = [...dots].sort((a, b) => a.angle - b.angle);
    const points = around.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ');
    el.wheel.innerHTML = `<svg viewBox="0 0 200 200" aria-hidden="true">
      <polygon class="wheel-line" points="${points}"/>
      ${[...dots]
        .reverse()
        .map((d) => `<circle class="wheel-dot" cx="${d.x}" cy="${d.y}" r="${d.role === 'primary' ? 17 : 13}" fill="${d.hex}"/>`)
        .join('')}
    </svg>`;
    el.wheel.setAttribute('aria-label', `${HARMONIES[harmony].label} colours on the colour wheel`);
  }

  function buildCombos() {
    const entries = Object.entries(HARMONIES);
    el.comboGrid.innerHTML = entries
      .map(([key, h]) => `<button type="button" class="combo-card" data-harmony="${key}"><span class="combo-bars"></span>${h.label}</button>`)
      .join('');
    el.comboSelect.replaceChildren(...entries.map(([key, h]) => new Option(h.label, key)));
  }

  function renderCombos() {
    const { hex, harmony, turn, palette } = state;
    // Updated in place, so the chosen card keeps keyboard focus.
    el.comboGrid.querySelectorAll('.combo-card').forEach((card) => {
      const key = card.dataset.harmony;
      const colors = combine(hex, key, key === harmony ? turn : 0);
      card.firstElementChild.innerHTML = colors.map((c) => `<span style="background:${c.hex}"></span>`).join('');
      card.setAttribute('aria-pressed', String(key === harmony));
    });
    el.comboSelect.value = harmony;
    const { label, desc, use } = HARMONIES[harmony];
    el.comboName.textContent = label;
    const changed = palette.combo.some((c) => c.custom);
    el.comboDesc.textContent = `${desc} ${use}${changed ? ' You have changed some of its colours.' : ''}`;
    el.comboSwap.hidden = palette.combo.length < 3;
    renderWheel();
  }

  function setHarmony(key) {
    state.harmony = key;
    state.turn = 0;
    COMPANIONS.forEach((k) => (state.custom[k] = null));
    updateAll();
    commit();
  }

  function renderPalettes() {
    const p = state.palette;
    // A smaller combination may no longer have the colour being explored.
    if (!fieldHex(state.explore)) state.explore = 'primary';
    const hex = fieldHex(state.explore);
    const sets = explore(hex);
    el.scaleDesc.textContent = `Every version of ${hex}, with the text colour that reads best on it. Click to copy.`;
    el.exploreTabs.innerHTML = Object.keys(ROLE_NAMES)
      .filter(fieldHex)
      .map((field) => {
        const active = field === state.explore;
        return `<button type="button" class="export-tab${active ? ' active' : ''}" data-explore="${field}" aria-pressed="${active}"><span class="explore-dot" style="background:${fieldHex(field)}"></span>${ROLE_NAMES[field]}</button>`;
      })
      .join('');
    renderSwatches(el.huesGrid, sets.hues, '', 'Grays have no hue to turn.');
    renderSwatches(el.tintsGrid, sets.tints, '', 'White has no tints.');
    renderSwatches(el.shadesGrid, sets.shades, '', 'Black has no shades.');
    renderSwatches(el.tonesGrid, sets.tones, '', 'Grays have no tones.');
    renderSwatches(el.scaleGrid, sets.scale, '');

    const roles = (theme) =>
      Object.entries(theme)
        .map(
          ([role, hex]) => `
        <button type="button" class="role" data-copy="${hex}" title="Copy ${hex}">
          <span class="role-chip" style="background:${hex}"></span>
          <span>${role}<span class="role-hex">${hex}</span></span>
        </button>`
        )
        .join('');
    el.rolesLight.innerHTML = roles(p.themes.light);
    el.rolesDark.innerHTML = roles(p.themes.dark);
  }

  function applyLivePreview() {
    const p = state.palette;
    const theme = p.themes[state.appTheme];
    const isDark = state.appTheme === 'dark';
    const step = (n) => p.scale.find((s) => s.step === n).hex;

    const vars = {
      bg: theme.background,
      surface: theme.surface,
      text: theme.text,
      muted: theme['text-muted'],
      border: theme.border,
      'border-strong': theme['border-strong'],
      'input-bg': theme.surface,
      primary: theme.primary,
      'primary-hover': theme['primary-hover'],
      'primary-ink': theme['on-primary'],
      'primary-text': theme['primary-text'],
      'tonal-bg': theme['primary-soft'],
      'tonal-text': theme['on-primary-soft'],
      'focus-ring': theme.ring,
      secondary: theme.secondary,
      'secondary-hover': theme['secondary-hover'],
      'on-secondary': theme['on-secondary'],
      accent: theme.accent,
      'accent-hover': theme['accent-hover'],
      'on-accent': theme['on-accent'],
      'accent-soft': theme['accent-soft'],
      'on-accent-soft': theme['on-accent-soft'],
      extra: theme.extra,
      'extra-hover': theme['extra-hover'],
      'on-extra': theme['on-extra'],
      error: theme.error,
      'on-error': theme['on-error'],
      base: p.base.hex,
      'surface-muted': theme['surface-muted'],
      'tint-100': step(100),
      'tint-200': step(200),
      'shade-700': step(700),
      'shade-800': step(800),
      'shade-900': step(900),
    };
    ['success', 'warning', 'error'].forEach((k) => {
      vars[`${k}-soft`] = theme[`${k}-soft`];
      vars[`on-${k}-soft`] = theme[`on-${k}-soft`];
    });
    p.scale.forEach((s) => {
      vars[`s${s.step}`] = s.hex;
    });
    Object.entries(vars).forEach(([k, v]) => el.previewStage.style.setProperty(`--pv-${k}`, v));
    el.previewStage.style.colorScheme = state.appTheme;
    el.previewStage.setAttribute('data-preview-theme', state.appTheme);

    const checks = [...checkTheme(p.themes.light), ...checkTheme(p.themes.dark)];
    el.pvPassRate.textContent = `${checks.filter((c) => c.pass).length}/${checks.length}`;
    el.pvRoleCount.textContent = String(Object.keys(theme).length);
    const current = checkTheme(theme);
    el.pvTableBody.innerHTML = ['primary', 'secondary', 'accent']
      .map((bg) => {
        const { fg, ratio } = current.find((c) => c.bg === bg);
        return `<tr><td><code>${bg}</code></td><td>${fg}</td><td><span class="pv-pill pv-pill-tonal">${ratio.toFixed(1)}:1</span></td></tr>`;
      })
      .join('');

    el.previewThemeIcon.innerHTML = isDark ? MOON_ICON : SUN_ICON;
    el.previewThemeLabel.textContent = isDark ? 'Dark' : 'Light';
    el.previewThemeToggle.setAttribute('aria-pressed', String(isDark));
  }

  /* ---------- Preview pages and content ---------- */

  function buildTemplates() {
    Object.entries(TEMPLATES).forEach(([key, t]) => {
      if (!t.html) return;
      const page = document.createElement('div');
      page.className = `tpl-${key}`;
      page.dataset.template = key;
      page.innerHTML = t.html;
      el.previewStage.append(page);
    });
    el.templateTabs.innerHTML = Object.entries(TEMPLATES)
      .map(([key, t]) => `<button type="button" class="export-tab" data-tab="${key}">${t.label}</button>`)
      .join('');
    el.contentFont.replaceChildren(...[...el.fontPicker.options].map((o) => new Option(o.text, o.value)));
  }

  function renderTemplate() {
    el.previewStage.querySelectorAll('[data-template]').forEach((page) => {
      page.hidden = page.dataset.template !== state.template;
    });
    el.templateTabs.querySelectorAll('button').forEach((b) => {
      const active = b.dataset.tab === state.template;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }

  const contentFields = () => el.contentEditor.querySelectorAll('[data-content]');

  /** Fills the pages. User text only ever goes in through textContent. */
  function renderContent() {
    const { content } = state;
    el.previewStage.querySelectorAll('[data-c]').forEach((node) => {
      const key = node.dataset.c;
      node.textContent = content[key].trim() || DEFAULT_CONTENT[key];
    });
    el.previewStage.querySelectorAll('[data-logo]').forEach((mark) => {
      mark.classList.toggle('has-image', Boolean(content.logo));
      if (!content.logo) {
        mark.replaceChildren();
        return;
      }
      const img = new Image();
      img.src = content.logo;
      img.alt = '';
      mark.replaceChildren(img);
    });
    el.previewStage.classList.toggle('logo-only', Boolean(content.logo) && content.logoOnly);
    el.previewStage.style.fontFamily = content.font || el.contentFont.options[0].value;
    el.logoPickLabel.textContent = content.logo ? 'Change logo' : 'Add logo';
    el.logoRemove.hidden = !content.logo;
    el.logoOnlyWrap.hidden = !content.logo;
  }

  function syncContentInputs() {
    contentFields().forEach((input) => {
      input.value = state.content[input.dataset.content];
      input.placeholder = DEFAULT_CONTENT[input.dataset.content];
    });
    el.contentFont.value = state.content.font || el.contentFont.options[0].value;
    el.fontPicker.value = el.contentFont.value;
    el.logoOnly.checked = state.content.logoOnly;
  }

  /** Redraws the logo as a small PNG so it fits in browser storage. */
  function readLogo(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        // Some SVGs have no size of their own.
        const w = img.naturalWidth || 256;
        const h = img.naturalHeight || 256;
        // Vector files can be enlarged cleanly; photos and PNGs are only ever shrunk.
        const fit = Math.min(480 / w, 160 / h);
        const scale = file.type === 'image/svg+xml' ? fit : Math.min(1, fit);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('unreadable image'));
      };
      img.src = url;
    });
  }

  function getTypoOptions() {
    const options = [
      ...Object.keys(ROLE_NAMES)
        .filter((field) => field !== 'primary' && fieldHex(field))
        .map((field) => ({ key: field, label: `${ROLE_NAMES[field]} ${fieldHex(field)}`, hex: fieldHex(field) })),
      ...state.palette.scale.map((s) => ({ key: String(s.step), label: `Primary ${s.step} ${s.hex}`, hex: s.hex })),
      { key: 'white', label: 'White #FFFFFF', hex: '#FFFFFF' },
      { key: 'ink', label: 'Ink #0F172A', hex: '#0F172A' },
    ];
    const { customHex } = state.typo;
    if (customHex) options.push({ key: 'custom', label: `Suggested ${customHex}`, hex: customHex });
    return options;
  }

  function renderTypography() {
    const options = getTypoOptions();
    const { typo } = state;
    // The combination may have lost the colour that was picked here.
    if (!options.some((o) => o.key === typo.bgKey)) typo.bgKey = 'background';
    if (!options.some((o) => o.key === typo.fgKey)) typo.fgKey = 'text';
    const fill = (select, key) => {
      select.replaceChildren(...options.map((o) => new Option(o.label, o.key, false, o.key === key)));
    };
    fill(el.typoBgSelect, typo.bgKey);
    fill(el.typoFgSelect, typo.fgKey);
    const bg = options.find((o) => o.key === typo.bgKey);
    const fg = options.find((o) => o.key === typo.fgKey);
    const bgRgb = hexToRgb(bg.hex);
    const wcag = evaluateWcag(getContrastRatio(bgRgb, hexToRgb(fg.hex)));

    const badge = (pass) =>
      `<span class="wcag-pill ${pass ? 'wcag-pass' : 'wcag-fail'}">${pass ? 'Pass' : 'Fail'}</span>`;
    el.typoContrastScoreboard.innerHTML = `
      <div class="score-ratio-box">
        <span class="field-label" style="margin:0">Contrast ratio</span>
        <span class="score-ratio-num">${wcag.ratioText}</span>
      </div>
      <div class="score-item"><span>AA normal</span>${badge(wcag.aaNormal)}</div>
      <div class="score-item"><span>AA large</span>${badge(wcag.aaLarge)}</div>
      <div class="score-item"><span>AAA normal</span>${badge(wcag.aaaNormal)}</div>
      <div class="score-item"><span>AAA large</span>${badge(wcag.aaaLarge)}</div>
    `;

    el.contrastFix.hidden = wcag.aaNormal;
    if (!wcag.aaNormal) {
      const fix = ensureContrast(hexToRgb(fg.hex), [bgRgb], 4.5);
      const fixHex = rgbToHex(fix.r, fix.g, fix.b);
      el.contrastFix.innerHTML = `
        <span>Nearest text colour that passes AA: <strong>${fixHex}</strong></span>
        <button type="button" class="btn-studio btn-studio-outline" data-fix="${fixHex}">
          <span class="saved-dot" style="background:${fixHex}"></span>Use it
        </button>`;
    }

    const { weight, italic, baseSize, ratio: scaleRatio } = typo;
    Object.assign(el.typoSpecimenBox.style, {
      backgroundColor: bg.hex,
      color: fg.hex,
      fontFamily: state.content.font || el.fontPicker.options[0].value,
      fontWeight: weight,
      fontStyle: italic ? 'italic' : 'normal',
    });

    const fontLabel = el.fontPicker.options[el.fontPicker.selectedIndex].text.split(' (')[0];
    el.specimenFontMeta.textContent = `${fontLabel} · ${weight}${italic ? ' Italic' : ''} · ${baseSize}px`;
    el.specimenColorMeta.textContent = `${fg.hex} on ${bg.hex}`;
    el.specimenHeading.style.fontSize = `${Math.round(baseSize * Math.pow(scaleRatio, 2))}px`;
    el.specimenBody.style.fontSize = `${baseSize}px`;

    // Modular scale list
    const scaleSteps = [
      { tag: '3xl', pow: 4 },
      { tag: '2xl', pow: 3 },
      { tag: 'xl', pow: 2 },
      { tag: 'lg', pow: 1 },
      { tag: 'base', pow: 0 },
      { tag: 'sm', pow: -1 },
    ];
    el.typeScaleList.innerHTML = scaleSteps
      .map((st) => {
        const px = Math.round(baseSize * Math.pow(scaleRatio, st.pow));
        return `
          <div class="type-scale-row">
            <span class="type-scale-tag">${st.tag} · ${px}px</span>
            <span class="type-scale-sample" style="font-size:${px}px">The quick brown fox jumps over the lazy dog</span>
          </div>
        `;
      })
      .join('');
  }

  const EXPORT_HINTS = {
    css: 'Set data-theme="dark" on <html> for the dark theme.',
    tailwind4: 'Replace your main CSS file, or merge it in.',
    tailwind3: 'Also add the CSS export, which defines the role colours.',
    tokens: 'DTCG format, for plugins such as Tokens Studio for Figma.',
    json: 'Every value, with contrast ratios.',
  };

  function renderExport() {
    const p = state.palette;
    const code = p.themes[state.appTheme];
    document.documentElement.style.setProperty('--studio-code-bg', code['surface-muted']);
    document.documentElement.style.setProperty('--studio-code-fg', code.text);
    el.exportTabs.querySelectorAll('button').forEach((b) => {
      const active = b.dataset.format === state.exportFormat;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    el.exportHint.textContent = EXPORT_HINTS[state.exportFormat];
    el.exportCodeOutput.textContent = FORMATS[state.exportFormat].render(p, state.tokenName, state.includeMixes);
  }

  function updateAll() {
    const { hex, harmony, turn, custom } = state;
    state.palette = generatePalette(hex, harmony, turn, custom);
    renderFields();
    renderCombos();
    renderPalettes();
    applyLivePreview();
    renderTypography();
    renderExport();
  }

  function applyAppTheme() {
    document.documentElement.setAttribute('data-theme', state.appTheme);
    document.documentElement.style.colorScheme = state.appTheme;
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.mode === state.appTheme));
    });
  }

  function setTheme(mode) {
    state.appTheme = mode;
    applyAppTheme();
    updateAll();
    persist();
  }

  /* ---------- Events ---------- */

  function bindEvents() {
    el.textWarning.addEventListener('click', (e) => {
      const button = e.target.closest('[data-fix]');
      if (!button) return;
      setField('text', button.dataset.fix);
      commit();
    });

    // Swatches and roles are re-rendered often, so one listener covers them all.
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-copy]');
      if (target) copyText(target.dataset.copy);
    });

    el.comboGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-harmony]');
      if (card) setHarmony(card.dataset.harmony);
    });
    el.comboSelect.addEventListener('change', () => setHarmony(el.comboSelect.value));
    el.comboSwap.addEventListener('click', () => {
      const { custom, harmony } = state;
      // The user's own colours move along with the suggested ones.
      const roles = COMPANIONS.slice(0, state.palette.combo.length - 1);
      const own = roles.map((k) => custom[k]);
      const { angles } = HARMONIES[harmony];
      if (roles.length > angles.length) {
        // Two-colour combination plus the user's own accent: trade the two directly.
        [custom.secondary, custom.accent] = [fieldHex('accent'), fieldHex('secondary')];
      } else {
        roles.forEach((k, i) => (custom[k] = own[(i + 1) % own.length]));
        state.turn = (state.turn + 1) % angles.length;
      }
      updateAll();
      commit();
    });
    el.exploreTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-explore]');
      if (!tab) return;
      state.explore = tab.dataset.explore;
      renderPalettes();
      el.exploreTabs.querySelector('.active').focus();
    });

    el.randomizeBtn.addEventListener('click', () => {
      const rgb = hslToRgb(
        Math.floor(Math.random() * 360),
        68 + Math.floor(Math.random() * 25),
        44 + Math.floor(Math.random() * 16)
      );
      // A fresh idea: everything goes back to being matched.
      state.custom = structuredClone(NO_CUSTOM);
      setField('primary', rgbToHex(rgb.r, rgb.g, rgb.b));
      commit();
    });

    el.undoBtn.addEventListener('click', () => travel(-1));
    el.redoBtn.addEventListener('click', () => travel(1));
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      // Text fields keep their own undo.
      if (e.target.matches('input[type="text"], input[type="number"]')) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      travel(key === 'y' || e.shiftKey ? 1 : -1);
    });

    el.saveBtn.addEventListener('click', () => {
      const name = state.tokenName.trim() || 'brand';
      const item = { name, ...snapshot() };
      if (state.saved.some((p) => JSON.stringify(p) === JSON.stringify(item))) {
        showToast('Already saved');
        return;
      }
      state.saved.unshift(item);
      renderSaved();
      showToast(persist() ? `Saved ${name} ${state.hex}` : "Saved until you close this tab. Browser storage is off.");
    });

    el.shareBtn.addEventListener('click', () => {
      const url = new URL(location.href);
      url.hash = '';
      url.search = new URLSearchParams({
        c: state.hex.slice(1),
        h: state.harmony,
        m: state.appTheme,
        name: sanitizeTokenName(state.tokenName),
      });
      // Only the choices that differ from the matched colours go in the link.
      const { turn, custom } = state;
      const own = {
        s: custom.secondary,
        a: custom.accent,
        e: custom.extra,
        lt: custom.light.text,
        lb: custom.light.background,
        dt: custom.dark.text,
        db: custom.dark.background,
      };
      if (turn) url.searchParams.set('t', turn);
      Object.entries(own).forEach(([k, hex]) => {
        if (hex) url.searchParams.set(k, hex.slice(1));
      });
      copyText(
        url.href,
        location.protocol === 'file:' ? 'Copied. This link only works on this computer until the site is hosted.' : 'Copied link'
      );
    });

    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.mode)));
    el.previewThemeToggle.addEventListener('click', () => setTheme(state.appTheme === 'light' ? 'dark' : 'light'));

    // Preview pages: tabs and the shop bag respond, so interactive states can be seen.
    let bag = 0;
    el.previewStage.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const group = button.closest('.pv-mini-tabs, .td-nav, .tm-tabs');
      if (group) group.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
      if (button.matches('[data-add]')) {
        bag += 1;
        el.previewStage.querySelector('[data-bag]').textContent = String(bag);
      }
    });

    el.templateTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (!tab) return;
      state.template = tab.dataset.tab;
      renderTemplate();
      persist();
    });

    el.contentToggle.addEventListener('click', () => {
      const open = el.contentEditor.hidden;
      el.contentEditor.hidden = !open;
      el.contentToggle.setAttribute('aria-expanded', String(open));
      if (open) contentFields()[0].focus();
    });
    contentFields().forEach((input) =>
      input.addEventListener('input', () => {
        state.content[input.dataset.content] = input.value;
        renderContent();
        persist();
      })
    );
    // One font, with a picker beside the preview and another under typography.
    [el.contentFont, el.fontPicker].forEach((select) =>
      select.addEventListener('change', () => {
        state.content.font = select.value;
        syncContentInputs();
        renderContent();
        renderTypography();
        persist();
      })
    );
    el.logoInput.addEventListener('change', async () => {
      const file = el.logoInput.files[0];
      el.logoInput.value = ''; // lets the same file be picked again
      if (!file) return;
      try {
        state.content.logo = await readLogo(file);
      } catch {
        showToast("Couldn't read that file. Use a PNG, JPG, WebP or SVG image.");
        return;
      }
      renderContent();
      if (!persist()) showToast('Logo added until you close this tab. Browser storage is full or off.');
    });
    el.logoRemove.addEventListener('click', () => {
      state.content.logo = '';
      renderContent();
      persist();
      el.logoInput.focus();
    });
    el.logoOnly.addEventListener('change', () => {
      state.content.logoOnly = el.logoOnly.checked;
      renderContent();
      persist();
    });
    el.contentReset.addEventListener('click', () => {
      Object.assign(state.content, { brand: '', headline: '', text: '', cta: '', font: '', logo: '', logoOnly: false });
      syncContentInputs();
      renderContent();
      renderTypography();
      persist();
    });

    // Typography
    const onTypo = (input, event, apply) =>
      input.addEventListener(event, () => {
        apply(input.value);
        renderTypography();
      });
    onTypo(el.fontWeight, 'change', (v) => (state.typo.weight = v));
    onTypo(el.scaleRatioPicker, 'change', (v) => (state.typo.ratio = Number(v)));
    onTypo(el.baseSizeRange, 'input', (v) => {
      state.typo.baseSize = Number(v);
      el.baseSizeValue.textContent = `${v}px`;
    });
    onTypo(el.typoBgSelect, 'change', (v) => (state.typo.bgKey = v));
    onTypo(el.typoFgSelect, 'change', (v) => (state.typo.fgKey = v));

    el.italicToggle.addEventListener('click', () => {
      state.typo.italic = !state.typo.italic;
      el.italicToggle.setAttribute('aria-pressed', String(state.typo.italic));
      el.italicToggle.innerHTML = `<em>Italic</em>: ${state.typo.italic ? 'On' : 'Off'}`;
      renderTypography();
    });

    el.swapTypoColors.addEventListener('click', () => {
      const { bgKey, fgKey } = state.typo;
      Object.assign(state.typo, { bgKey: fgKey, fgKey: bgKey });
      renderTypography();
    });

    el.contrastFix.addEventListener('click', (e) => {
      const button = e.target.closest('[data-fix]');
      if (!button) return;
      Object.assign(state.typo, { customHex: button.dataset.fix, fgKey: 'custom' });
      renderTypography();
      el.typoFgSelect.focus();
    });

    // Export
    el.exportTabs.innerHTML = Object.entries(FORMATS)
      .map(([key, f]) => `<button type="button" class="export-tab" data-format="${key}">${f.label}</button>`)
      .join('');
    el.exportTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-format]');
      if (!tab) return;
      state.exportFormat = tab.dataset.format;
      renderExport();
    });
    el.includeMixes.addEventListener('change', () => {
      state.includeMixes = el.includeMixes.checked;
      renderExport();
    });
    el.tokenNameInput.addEventListener('input', () => {
      state.tokenName = el.tokenNameInput.value;
      renderExport();
      persist();
    });
    el.copyExportBtn.addEventListener('click', () => {
      copyText(el.exportCodeOutput.textContent, `Copied ${FORMATS[state.exportFormat].label}`);
    });
    el.downloadExportBtn.addEventListener('click', () => {
      const filename = FORMATS[state.exportFormat].file(sanitizeTokenName(state.tokenName));
      const blob = new Blob([el.exportCodeOutput.textContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename}`);
    });
  }

  buildFields();
  buildTemplates();
  buildCombos();
  restore();
  bindEvents();
  syncContentInputs();
  renderContent();
  renderTemplate();
  el.tokenNameInput.value = state.tokenName;
  applyAppTheme();
  updateAll();
  commit();
  renderSaved();
})();
