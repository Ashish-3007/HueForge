(function () {
  'use strict';

  const {
    DEFAULT_SCHEME,
    hslToRgb,
    rgbToHslExact,
    rgbToHex,
    hexToRgb,
    oklchToRgb,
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
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
  const MOON_ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const LOCKED_ICON =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const UNLOCKED_ICON =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';

  const STORE_KEY = 'hueforge.v1';
  const COLOR_NAMES = { primary: 'Primary', secondary: 'Secondary', accent: 'Accent' };
  const PANEL_TITLES = { content: 'Your logo, text and fonts', saved: 'Saved palettes', export: 'Export' };
  const EMPTY_CONTENT = { brand: '', headline: '', text: '', cta: '', logo: '', logoOnly: false };

  const state = {
    // Exact hex values. Null means "suggest one from the primary" and follows it.
    colors: { primary: '#2563EB', secondary: null, accent: null },
    scheme: { ...DEFAULT_SCHEME }, // hue offsets behind the suggestions
    locks: { primary: false, secondary: false, accent: false },
    active: 'primary', // the colour open in the popover
    hsl: { h: 0, s: 0, l: 0 }, // slider positions for the active colour, unrounded
    theme: 'light', // 'light' | 'dark'
    template: 'landing',
    fonts: { heading: '', body: '' }, // filled from the font list at startup
    content: { ...EMPTY_CONTENT }, // only what the user typed; blanks use DEFAULT_CONTENT
    typo: {
      weight: '400',
      italic: false,
      baseSize: 16,
      ratio: 1.2,
      bgKey: '50',
      fgKey: '800',
      customHex: null, // text colour accepted from a contrast suggestion
      touched: false, // once the user picks a pair, theme changes leave it alone
    },
    exportFormat: 'css',
    view: 'code',
    includeMixes: false,
    tokenName: 'brand',
    saved: [],
    introSeen: false,
    palette: null,
  };

  const history = { items: [], index: -1 };

  const el = Object.fromEntries(
    [
      'previewStage', 'dock', 'colorPopover', 'popoverTitle', 'popoverClose', 'hexInput', 'nativeColorPicker',
      'hueRange', 'hueValue', 'satRange', 'satValue', 'lightRange', 'lightValue', 'contrastNote', 'autoBtn',
      'intro', 'introClose', 'templateSelect', 'themeToggle', 'shuffleBtn', 'undoBtn', 'redoBtn', 'shareBtn',
      'drawer', 'drawerTitle', 'drawerClose', 'logoInput', 'logoPickLabel', 'logoRemove', 'logoOnly', 'logoOnlyWrap',
      'headingFont', 'bodyFont', 'contentReset', 'tokenNameInput', 'saveBtn', 'savedEmpty', 'savedList', 'paneTabs',
      'scaleDesc', 'scaleGrid', 'secondaryGrid', 'accentGrid', 'tintsGrid', 'shadesGrid', 'tonesGrid',
      'rolesLight', 'rolesDark', 'pvPassRate', 'pvRoleCount', 'pvTableBody',
      'fontWeight', 'italicToggle', 'baseSizeRange', 'baseSizeValue', 'scaleRatioPicker',
      'typoBgSelect', 'typoFgSelect', 'swapTypoColors', 'typoContrastScoreboard', 'contrastFix',
      'typoSpecimenBox', 'specimenFontMeta', 'specimenColorMeta', 'specimenHeading', 'specimenBody', 'typeScaleList',
      'exportTabs', 'includeMixes', 'exportHint', 'exportCodeOutput', 'copyExportBtn', 'downloadExportBtn', 'toast',
    ].map((id) => [id, document.getElementById(id)])
  );
  const chips = Object.fromEntries(
    Object.keys(COLOR_NAMES).map((key) => [key, document.querySelector(`[data-chip="${key}"]`)])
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

  /** Points the sliders at the active colour. */
  function syncSliders() {
    const { r, g, b } = hexToRgb(state.palette.colors[state.active]);
    const hsl = rgbToHslExact(r, g, b);
    // Grays have no hue of their own, so leave the hue slider where it was.
    if (hsl.s === 0) hsl.h = state.hsl.h;
    state.hsl = hsl;
  }

  function setActiveHex(hex) {
    state.colors[state.active] = hex;
    updateColors();
  }

  function setChannel(channel, value) {
    state.hsl[channel] = value;
    const rgb = hslToRgb(state.hsl.h, state.hsl.s, state.hsl.l);
    state.colors[state.active] = rgbToHex(rgb.r, rgb.g, rgb.b);
    updateColors(false);
  }

  const snapshot = () => ({ colors: { ...state.colors }, scheme: { ...state.scheme } });

  function persist() {
    try {
      const { colors, scheme, locks, theme, template, fonts, content, tokenName, saved, introSeen } = state;
      const data = { colors, scheme, locks, theme, template, fonts, content, tokenName, saved, introSeen };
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

  function applyColors(set) {
    state.colors = { ...set.colors };
    state.scheme = { ...set.scheme };
    updateColors();
  }

  function travel(step) {
    const item = history.items[history.index + step];
    if (!item) return;
    history.index += step;
    applyColors(item);
    renderHistoryButtons();
    persist();
  }

  function renderHistoryButtons() {
    el.undoBtn.disabled = history.index <= 0;
    el.redoBtn.disabled = history.index >= history.items.length - 1;
  }

  /**
   * Reads a colour set from stored data. Earlier versions kept a single `hex`.
   * Returns null if there is no usable primary.
   */
  function parseColorSet(data) {
    const colors = data?.colors || { primary: data?.hex };
    const primary = normalizeHex(colors.primary || '');
    if (!primary) return null;
    const angle = (v, fallback) => (Number.isFinite(v) ? v : fallback);
    return {
      colors: {
        primary,
        secondary: normalizeHex(colors.secondary || ''),
        accent: normalizeHex(colors.accent || ''),
      },
      scheme: {
        secondary: angle(data.scheme?.secondary, DEFAULT_SCHEME.secondary),
        accent: angle(data.scheme?.accent, DEFAULT_SCHEME.accent),
      },
    };
  }

  const fontOptions = () => [...el.headingFont.options];
  const fontLabel = (value) => fontOptions().find((o) => o.value === value).text.split(' (')[0];
  const isFont = (value) => fontOptions().some((o) => o.value === value);

  /** Stored data and links can be edited by hand, so everything is validated. */
  function restore() {
    state.fonts = { heading: fontOptions()[0].value, body: fontOptions()[0].value };
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
      Object.assign(state, parseColorSet(data));
      Object.keys(state.locks).forEach((k) => {
        state.locks[k] = data.locks?.[k] === true;
      });
      const theme = data.theme || data.appTheme;
      if (theme === 'light' || theme === 'dark') state.theme = theme;
      if (Object.hasOwn(TEMPLATES, data.template)) state.template = data.template;
      if (typeof data.tokenName === 'string') state.tokenName = data.tokenName.slice(0, 24);
      state.introSeen = data.introSeen === true;
      const content = data.content || {};
      Object.keys(DEFAULT_CONTENT).forEach((k) => {
        if (typeof content[k] === 'string') state.content[k] = content[k].slice(0, 220);
      });
      if (/^data:image\/png;base64,/.test(content.logo)) state.content.logo = content.logo;
      state.content.logoOnly = content.logoOnly === true;
      ['heading', 'body'].forEach((k) => {
        const font = data.fonts?.[k] || content.font;
        if (isFont(font)) state.fonts[k] = font;
      });
      if (Array.isArray(data.saved)) {
        state.saved = data.saved
          .filter((p) => typeof p?.name === 'string' && parseColorSet(p))
          .map((p) => ({ name: p.name.slice(0, 24), ...parseColorSet(p) }));
      }
    } catch {
      // Nothing usable stored: keep the defaults.
    }

    const params = new URLSearchParams(location.search);
    const shared = normalizeHex(params.get('c') || '');
    if (!shared) return;
    state.colors = {
      primary: shared,
      secondary: normalizeHex(params.get('s') || ''),
      accent: normalizeHex(params.get('a') || ''),
    };
    state.scheme = { ...DEFAULT_SCHEME };
    [['heading', 'hf'], ['body', 'bf']].forEach(([k, param]) => {
      const match = fontOptions().find((o) => fontLabel(o.value) === params.get(param));
      if (match) state.fonts[k] = match.value;
    });
    if (params.get('name')) state.tokenName = params.get('name').slice(0, 24);
    try {
      // Drop the query so later edits aren't undone by a refresh.
      window.history.replaceState(null, '', location.pathname);
    } catch {
      // Not allowed on some file:// pages.
    }
  }

  /** New colours for everything unlocked. Unlocked companions go back to following the primary. */
  function shuffle() {
    const { locks, colors, scheme } = state;
    if (locks.primary && locks.secondary && locks.accent) {
      showToast('All three colours are locked. Unlock one to shuffle.');
      return;
    }
    const pick = (list) => list[Math.floor(Math.random() * list.length)] + Math.round(Math.random() * 24 - 12);
    if (!locks.primary) {
      const rgb = oklchToRgb(0.45 + Math.random() * 0.33, 0.1 + Math.random() * 0.14, Math.random() * 360);
      colors.primary = rgbToHex(rgb.r, rgb.g, rgb.b);
    }
    if (!locks.secondary) {
      colors.secondary = null;
      scheme.secondary = pick([-60, -35, 35, 60]);
    }
    if (!locks.accent) {
      colors.accent = null;
      scheme.accent = pick([90, 120, 150, 180, 210, 240, 270]);
    }
    updateColors();
    commit();
  }

  function toggleLock(key) {
    state.locks[key] = !state.locks[key];
    // Locking a suggestion pins it, so changing the primary can't move it.
    if (state.locks[key]) state.colors[key] = state.palette.colors[key];
    updateColors();
    commit();
  }

  function renderSaved() {
    el.savedEmpty.hidden = state.saved.length > 0;
    el.savedList.replaceChildren(
      ...state.saved.map((p, i) => {
        const { colors } = generatePalette(p.colors.primary, p.colors, p.scheme);
        const li = document.createElement('li');
        const apply = document.createElement('button');
        apply.type = 'button';
        apply.className = 'saved-apply';
        const dots = document.createElement('span');
        dots.className = 'saved-colors';
        Object.values(colors).forEach((hex) => {
          const dot = document.createElement('span');
          dot.className = 'saved-dot';
          dot.style.background = hex;
          dots.append(dot);
        });
        const label = document.createElement('span');
        label.textContent = `${p.name} ${colors.primary}`;
        apply.append(dots, label);
        apply.addEventListener('click', () => {
          state.tokenName = p.name;
          el.tokenNameInput.value = p.name;
          applyColors(p);
          commit();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'saved-delete';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `Delete ${p.name} ${colors.primary}`);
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

  /* ---------- Toolbar and popover ---------- */

  /** How a chosen colour reads as text on the page background. */
  function readability(key) {
    const theme = state.palette.themes[state.theme];
    const ratio = getContrastRatio(hexToRgb(state.palette.colors[key]), hexToRgb(theme.background));
    const text = `${ratio.toFixed(1)}:1 on the page background.`;
    if (ratio >= 4.5) return { mark: '✓', note: `${text} Fine for text and links.` };
    const helper = key === 'secondary' ? '' : ` Text uses ${theme[`${key}-text`]} instead.`;
    if (ratio >= 3) return { mark: '–', note: `${text} Fine for shapes and large text only.${helper}` };
    return { mark: '–', note: `${text} Too faint for text, fine as a fill.${helper}` };
  }

  function renderToolbar() {
    Object.entries(chips).forEach(([key, chip]) => {
      const hex = state.palette.colors[key];
      const locked = state.locks[key];
      const { mark, note } = readability(key);
      chip.style.background = hex;
      chip.style.color = bestInk(hexToRgb(hex)).hex;
      chip.querySelector('.chip-hex').textContent = hex;
      chip.querySelector('.chip-mark').textContent = mark;
      const main = chip.querySelector('.chip-main');
      main.title = note;
      main.setAttribute('aria-label', `${COLOR_NAMES[key]} ${hex}. ${note}`);
      const lock = chip.querySelector('.chip-lock');
      lock.innerHTML = locked ? LOCKED_ICON : UNLOCKED_ICON;
      lock.title = locked ? 'Unlock' : 'Lock, so shuffling keeps it';
      lock.setAttribute('aria-label', `Lock ${COLOR_NAMES[key].toLowerCase()} colour`);
      lock.setAttribute('aria-pressed', String(locked));
    });
  }

  function renderPopover() {
    const key = state.active;
    const hex = state.palette.colors[key];
    const h = Math.round(state.hsl.h), s = Math.round(state.hsl.s), l = Math.round(state.hsl.l);
    el.popoverTitle.textContent = `${COLOR_NAMES[key]} colour`;
    el.hueRange.value = h;
    el.hueValue.textContent = `${h}°`;
    el.satRange.value = s;
    el.satValue.textContent = `${s}%`;
    el.lightRange.value = l;
    el.lightValue.textContent = `${l}%`;
    el.satRange.style.background = `linear-gradient(to right, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))`;
    el.lightRange.style.background = `linear-gradient(to right, #000, hsl(${h} ${s}% 50%), #fff)`;
    if (document.activeElement !== el.hexInput) el.hexInput.value = hex;
    el.nativeColorPicker.value = hex.toLowerCase();
    el.contrastNote.textContent = readability(key).note;
    el.autoBtn.hidden = key === 'primary';
    const auto = state.colors[key] === null;
    el.autoBtn.disabled = auto;
    el.autoBtn.textContent = auto ? 'Matched to your primary' : 'Match to my primary';
  }

  function openPopover(key) {
    // Side by side there is room for both, so you can watch the code change.
    if (!window.matchMedia('(min-width: 1101px)').matches) closeDrawer();
    state.active = key;
    syncSliders();
    el.colorPopover.hidden = false;
    renderPopover();
    const dock = el.dock.getBoundingClientRect();
    const chip = chips[key].getBoundingClientRect();
    const left = Math.min(chip.left - dock.left, dock.width - el.colorPopover.offsetWidth);
    el.colorPopover.style.left = `${Math.max(0, left)}px`;
    Object.entries(chips).forEach(([k, c]) =>
      c.querySelector('.chip-main').setAttribute('aria-expanded', String(k === key))
    );
    el.hexInput.focus();
    el.hexInput.select();
  }

  function closePopover(returnFocus) {
    if (el.colorPopover.hidden) return;
    const main = chips[state.active].querySelector('.chip-main');
    if (returnFocus) main.focus(); // before hiding, so the hex field commits first
    el.colorPopover.hidden = true;
    Object.values(chips).forEach((c) => c.querySelector('.chip-main').setAttribute('aria-expanded', 'false'));
  }

  /* ---------- Side panel ---------- */

  const panelButtons = document.querySelectorAll('[data-panel]');
  let openPanel = null;

  function openDrawer(name) {
    closePopover(false);
    openPanel = name;
    document.body.dataset.panelOpen = name;
    el.drawer.hidden = false;
    el.drawer.classList.toggle('wide', name === 'export');
    el.drawerTitle.textContent = PANEL_TITLES[name];
    el.drawer.querySelectorAll('[data-pane]').forEach((pane) => {
      pane.hidden = pane.dataset.pane !== name;
    });
    panelButtons.forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.panel === name)));
    el.drawer.scrollTop = 0;
    if (name === 'export') renderDetails();
    el.drawerTitle.focus();
  }

  function closeDrawer() {
    if (!openPanel) return;
    const button = document.querySelector(`[data-panel="${openPanel}"]`);
    if (el.drawer.contains(document.activeElement)) button.focus();
    openPanel = null;
    delete document.body.dataset.panelOpen;
    el.drawer.hidden = true;
    panelButtons.forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }

  function renderView() {
    el.paneTabs.querySelectorAll('button').forEach((b) => {
      const active = b.dataset.view === state.view;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    el.drawer.querySelectorAll('[data-view-pane]').forEach((pane) => {
      pane.hidden = pane.dataset.viewPane !== state.view;
    });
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
          ${sw.isBase ? '<span class="swatch-base">Your colour</span>' : ''}
          <span class="swatch-hex">${sw.hex}</span>
          <span>${sw.ink.label} text</span>
          <span>${level} ${sw.ink.ratio.toFixed(1)}</span>
        </button>`;
      })
      .join('');
  }

  function renderPalettes() {
    const p = state.palette;
    el.scaleDesc.textContent =
      'Your exact colours are marked. Each step shows the text colour that reads best on it. Click to copy.';
    renderSwatches(el.scaleGrid, p.scale, '');
    renderSwatches(el.secondaryGrid, p.secondaryScale, '');
    renderSwatches(el.accentGrid, p.accentScale, '');
    renderSwatches(el.tintsGrid, p.tints, '', 'White has no tints.');
    renderSwatches(el.shadesGrid, p.shades, '', 'Black has no shades.');
    renderSwatches(el.tonesGrid, p.tones, '', 'Grays have no tones.');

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

  /* ---------- Sample site ---------- */

  // Older variable names used by the sample pages, mapped to theme roles.
  const ROLE_ALIASES = {
    bg: 'background',
    muted: 'text-muted',
    'input-bg': 'surface',
    'primary-ink': 'on-primary',
    'tonal-bg': 'primary-soft',
    'tonal-text': 'on-primary-soft',
    'focus-ring': 'ring',
  };

  function renderSite() {
    const p = state.palette;
    const theme = p.themes[state.theme];
    const step = (n) => p.scale.find((s) => s.step === n).hex;
    const vars = { ...theme, base: p.base.hex };
    Object.entries(ROLE_ALIASES).forEach(([alias, role]) => {
      vars[alias] = theme[role];
    });
    p.scale.forEach((s) => {
      vars[`s${s.step}`] = s.hex;
    });
    [100, 200].forEach((n) => (vars[`tint-${n}`] = step(n)));
    [700, 800, 900].forEach((n) => (vars[`shade-${n}`] = step(n)));
    Object.entries(vars).forEach(([k, v]) => el.previewStage.style.setProperty(`--pv-${k}`, v));
    document.body.style.background = theme.background;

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
  }

  function buildTemplates() {
    Object.entries(TEMPLATES).forEach(([key, t]) => {
      el.templateSelect.append(new Option(t.label, key));
      if (!t.html) return;
      const page = document.createElement('div');
      page.className = `tpl-${key}`;
      page.dataset.template = key;
      page.innerHTML = t.html;
      el.previewStage.append(page);
    });
    el.bodyFont.replaceChildren(...fontOptions().map((o) => new Option(o.text, o.value)));
  }

  function renderTemplate() {
    el.templateSelect.value = state.template;
    el.previewStage.querySelectorAll('[data-template]').forEach((page) => {
      page.hidden = page.dataset.template !== state.template;
    });
  }

  const contentFields = () => el.drawer.querySelectorAll('[data-content]');

  /** Fills the pages. User text only ever goes in through textContent. */
  function renderContent() {
    const { content, fonts } = state;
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
    el.previewStage.style.fontFamily = fonts.body;
    el.previewStage.style.setProperty('--pv-heading-font', fonts.heading);
    el.logoPickLabel.textContent = content.logo ? 'Change logo' : 'Add logo';
    el.logoRemove.hidden = !content.logo;
    el.logoOnlyWrap.hidden = !content.logo;
  }

  function syncContentInputs() {
    contentFields().forEach((input) => {
      input.value = state.content[input.dataset.content];
      input.placeholder = DEFAULT_CONTENT[input.dataset.content];
    });
    el.headingFont.value = state.fonts.heading;
    el.bodyFont.value = state.fonts.body;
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

  /* ---------- Contrast checker and export ---------- */

  function getTypoOptions() {
    const { colors, scale } = state.palette;
    const options = [
      { key: 'white', label: 'White #FFFFFF', hex: '#FFFFFF' },
      { key: 'ink', label: 'Ink #0F172A', hex: '#0F172A' },
      { key: 'secondary', label: `Secondary ${colors.secondary}`, hex: colors.secondary },
      { key: 'accent', label: `Accent ${colors.accent}`, hex: colors.accent },
      ...scale.map((s) => ({ key: String(s.step), label: `Primary ${s.step} ${s.hex}`, hex: s.hex })),
    ];
    const { customHex } = state.typo;
    if (customHex) options.push({ key: 'custom', label: `Suggested ${customHex}`, hex: customHex });
    return options;
  }

  function renderTypography() {
    const options = getTypoOptions();
    const { typo, fonts } = state;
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
      fontFamily: fonts.body,
      fontWeight: weight,
      fontStyle: italic ? 'italic' : 'normal',
    });
    el.specimenHeading.style.fontFamily = fonts.heading;
    el.specimenFontMeta.textContent = `${fontLabel(fonts.body)} · ${weight}${italic ? ' Italic' : ''} · ${baseSize}px`;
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
    const theme = p.themes[state.theme];
    document.documentElement.style.setProperty('--studio-code-bg', theme['surface-muted']);
    document.documentElement.style.setProperty('--studio-code-fg', theme.text);
    el.exportTabs.querySelectorAll('button').forEach((b) => {
      const active = b.dataset.format === state.exportFormat;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    el.exportHint.textContent = EXPORT_HINTS[state.exportFormat];
    el.exportCodeOutput.textContent = FORMATS[state.exportFormat].render(
      p,
      state.tokenName,
      state.includeMixes,
      state.fonts
    );
  }

  /** The export panel is heavy and usually closed, so it only renders while open. */
  function renderDetails() {
    if (openPanel !== 'export') return;
    renderPalettes();
    renderTypography();
    renderExport();
  }

  /** `sync` is false while a slider moves, so rounding never pulls the others along. */
  function updateColors(sync = true) {
    const { colors, scheme } = state;
    state.palette = generatePalette(colors.primary, colors, scheme);
    if (sync) syncSliders();
    const accent = state.palette.colors.primary;
    document.documentElement.style.setProperty('--studio-accent', accent);
    document.documentElement.style.setProperty('--studio-accent-ink', bestInk(hexToRgb(accent)).hex);
    renderSite();
    renderToolbar();
    renderPopover();
    renderDetails();
  }

  function applyTheme() {
    const isDark = state.theme === 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.style.colorScheme = state.theme;
    el.themeToggle.innerHTML = isDark ? MOON_ICON : SUN_ICON;
    el.themeToggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    if (!state.typo.touched) {
      state.typo.bgKey = isDark ? '900' : '50';
      state.typo.fgKey = isDark ? '100' : '800';
    }
  }

  /* ---------- Events ---------- */

  function bindToolbar() {
    Object.entries(chips).forEach(([key, chip]) => {
      chip.querySelector('.chip-main').addEventListener('click', () => {
        if (!el.colorPopover.hidden && state.active === key) closePopover(true);
        else openPopover(key);
      });
      chip.querySelector('.chip-lock').addEventListener('click', () => toggleLock(key));
    });
    el.popoverClose.addEventListener('click', () => closePopover(true));

    [
      [el.hueRange, 'h'],
      [el.satRange, 's'],
      [el.lightRange, 'l'],
    ].forEach(([input, channel]) => {
      input.addEventListener('input', () => setChannel(channel, Number(input.value)));
      input.addEventListener('change', commit);
    });

    // Update live once six digits are in; short forms wait for Enter or blur.
    el.hexInput.addEventListener('input', () => {
      const hex = normalizeHex(el.hexInput.value);
      if (hex && el.hexInput.value.replace('#', '').trim().length === 6) setActiveHex(hex);
    });
    el.hexInput.addEventListener('blur', () => {
      const hex = normalizeHex(el.hexInput.value);
      const current = state.palette.colors[state.active];
      if (hex && hex !== current) setActiveHex(hex);
      if (!hex) showToast('Enter a hex colour such as #2563EB');
      el.hexInput.value = state.palette.colors[state.active];
      commit();
    });
    el.hexInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') el.hexInput.blur();
    });
    el.nativeColorPicker.addEventListener('input', () => setActiveHex(normalizeHex(el.nativeColorPicker.value)));
    el.nativeColorPicker.addEventListener('change', commit);
    el.autoBtn.addEventListener('click', () => {
      state.locks[state.active] = false;
      setActiveHex(null);
      commit();
      el.hexInput.focus();
    });

    el.templateSelect.addEventListener('change', () => {
      state.template = el.templateSelect.value;
      renderTemplate();
      window.scrollTo(0, 0);
      persist();
    });
    el.themeToggle.addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      applyTheme();
      updateColors();
      persist();
    });
    el.shuffleBtn.addEventListener('click', shuffle);
    el.undoBtn.addEventListener('click', () => travel(-1));
    el.redoBtn.addEventListener('click', () => travel(1));
    el.shareBtn.addEventListener('click', () => {
      const { colors } = state.palette;
      const url = new URL(location.href);
      url.hash = '';
      url.search = new URLSearchParams({
        c: colors.primary.slice(1),
        s: colors.secondary.slice(1),
        a: colors.accent.slice(1),
        hf: fontLabel(state.fonts.heading),
        bf: fontLabel(state.fonts.body),
        name: sanitizeTokenName(state.tokenName),
      });
      copyText(
        url.href,
        location.protocol === 'file:' ? 'Copied. This link only works on this computer until the site is hosted.' : 'Copied link'
      );
    });
    el.introClose.addEventListener('click', () => {
      state.introSeen = true;
      el.intro.hidden = true;
      persist();
      el.shuffleBtn.focus();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el.colorPopover.hidden) closePopover(true);
        else closeDrawer();
        return;
      }
      const typing = e.target.matches('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), textarea');
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        // Text fields keep their own undo.
        if (typing || (key !== 'z' && key !== 'y')) return;
        e.preventDefault();
        travel(key === 'y' || e.shiftKey ? 1 : -1);
        return;
      }
      // Space keeps its normal job on anything that can be focused.
      const free = e.target === document.body || e.target === document.documentElement;
      if (e.key === ' ' && free && !e.repeat && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        shuffle();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (!el.dock.contains(e.target)) closePopover(false);
    });
  }

  function bindPanels() {
    panelButtons.forEach((b) =>
      b.addEventListener('click', () => {
        if (openPanel === b.dataset.panel) closeDrawer();
        else openDrawer(b.dataset.panel);
      })
    );
    el.drawerClose.addEventListener('click', closeDrawer);
    el.paneTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-view]');
      if (!tab) return;
      state.view = tab.dataset.view;
      renderView();
    });

    // Swatches and roles are re-rendered often, so one listener covers them all.
    el.drawer.addEventListener('click', (e) => {
      const target = e.target.closest('[data-copy]');
      if (target) copyText(target.dataset.copy);
    });

    contentFields().forEach((input) =>
      input.addEventListener('input', () => {
        state.content[input.dataset.content] = input.value;
        renderContent();
        persist();
      })
    );
    [['heading', el.headingFont], ['body', el.bodyFont]].forEach(([key, select]) =>
      select.addEventListener('change', () => {
        state.fonts[key] = select.value;
        renderContent();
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
      state.content = { ...EMPTY_CONTENT };
      state.fonts = { heading: fontOptions()[0].value, body: fontOptions()[0].value };
      syncContentInputs();
      renderContent();
      persist();
    });

    el.tokenNameInput.addEventListener('input', () => {
      state.tokenName = el.tokenNameInput.value;
      persist();
    });
    el.saveBtn.addEventListener('click', () => {
      const item = { name: state.tokenName.trim() || 'brand', ...snapshot() };
      if (state.saved.some((p) => JSON.stringify(p) === JSON.stringify(item))) {
        showToast('Already saved');
        return;
      }
      state.saved.unshift(item);
      renderSaved();
      showToast(persist() ? `Saved ${item.name}` : 'Saved until you close this tab. Browser storage is off.');
    });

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
    onTypo(el.typoBgSelect, 'change', (v) => Object.assign(state.typo, { bgKey: v, touched: true }));
    onTypo(el.typoFgSelect, 'change', (v) => Object.assign(state.typo, { fgKey: v, touched: true }));

    el.italicToggle.addEventListener('click', () => {
      state.typo.italic = !state.typo.italic;
      el.italicToggle.setAttribute('aria-pressed', String(state.typo.italic));
      el.italicToggle.innerHTML = `<em>Italic</em>: ${state.typo.italic ? 'On' : 'Off'}`;
      renderTypography();
    });

    el.swapTypoColors.addEventListener('click', () => {
      const { bgKey, fgKey } = state.typo;
      Object.assign(state.typo, { bgKey: fgKey, fgKey: bgKey, touched: true });
      renderTypography();
    });

    el.contrastFix.addEventListener('click', (e) => {
      const button = e.target.closest('[data-fix]');
      if (!button) return;
      Object.assign(state.typo, { customHex: button.dataset.fix, fgKey: 'custom', touched: true });
      renderTypography();
      el.typoFgSelect.focus();
    });

    // Code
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

  buildTemplates();
  restore();
  bindToolbar();
  bindPanels();
  el.tokenNameInput.value = state.tokenName;
  el.intro.hidden = state.introSeen;
  syncContentInputs();
  renderContent();
  renderTemplate();
  renderView();
  applyTheme();
  updateColors();
  commit();
  renderSaved();
})();
