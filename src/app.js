(function () {
  'use strict';

  const {
    hslToRgb,
    rgbToHsl,
    rgbToHex,
    hexToRgb,
    getContrastRatio,
    evaluateWcag,
    generatePalette,
  } = window.ColorMath;

  const { toCssVariables, toTailwindConfig, toJson } = window.ExportUtils;

  const SUN_ICON =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
  const MOON_ICON =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const state = {
    h: 221,
    s: 83,
    l: 53,
    stepCount: 10,
    appTheme: 'dark', // 'light' | 'dark'
    previewTheme: 'dark', // 'light' | 'dark'
    typo: {
      font: "'Inter', system-ui, sans-serif",
      weight: '400',
      italic: false,
      baseSize: 16,
      ratio: 1.2,
      bgKey: 'shade-8',
      fgKey: 'tint-1',
    },
    exportFormat: 'css', // 'css' | 'tailwind' | 'json'
    tokenName: 'brand',
    palette: null,
  };

  // DOM Elements
  const el = {
    headerBrandDot: document.getElementById('headerBrandDot'),
    baseSwatchPreview: document.getElementById('baseSwatchPreview'),
    baseSwatchHexLabel: document.getElementById('baseSwatchHexLabel'),
    hexInput: document.getElementById('hexInput'),
    nativeColorPicker: document.getElementById('nativeColorPicker'),
    hueRange: document.getElementById('hueRange'),
    hueNumber: document.getElementById('hueNumber'),
    satRange: document.getElementById('satRange'),
    satValue: document.getElementById('satValue'),
    lightRange: document.getElementById('lightRange'),
    lightValue: document.getElementById('lightValue'),
    appThemeToggle: document.getElementById('appThemeToggle'),
    appThemeIcon: document.getElementById('appThemeIcon'),
    appThemeLabel: document.getElementById('appThemeLabel'),
    randomizeBtn: document.getElementById('randomizeBtn'),

    tintsGrid: document.getElementById('tintsGrid'),
    shadesGrid: document.getElementById('shadesGrid'),
    tonesGrid: document.getElementById('tonesGrid'),
    tintsCountBadge: document.getElementById('tintsCountBadge'),
    shadesCountBadge: document.getElementById('shadesCountBadge'),
    tonesCountBadge: document.getElementById('tonesCountBadge'),

    previewStage: document.getElementById('previewStage'),
    previewThemeToggle: document.getElementById('previewThemeToggle'),
    previewThemeIcon: document.getElementById('previewThemeIcon'),
    previewThemeLabel: document.getElementById('previewThemeLabel'),
    pvPassRate: document.getElementById('pvPassRate'),
    pvSwatchCount: document.getElementById('pvSwatchCount'),

    fontPicker: document.getElementById('fontPicker'),
    fontWeight: document.getElementById('fontWeight'),
    italicToggle: document.getElementById('italicToggle'),
    baseSizeRange: document.getElementById('baseSizeRange'),
    baseSizeValue: document.getElementById('baseSizeValue'),
    scaleRatioPicker: document.getElementById('scaleRatioPicker'),
    typoBgSelect: document.getElementById('typoBgSelect'),
    typoFgSelect: document.getElementById('typoFgSelect'),
    swapTypoColors: document.getElementById('swapTypoColors'),
    typoContrastScoreboard: document.getElementById('typoContrastScoreboard'),
    typoSpecimenBox: document.getElementById('typoSpecimenBox'),
    specimenFontMeta: document.getElementById('specimenFontMeta'),
    specimenColorMeta: document.getElementById('specimenColorMeta'),
    specimenSample: document.getElementById('specimenSample'),
    specimenHeading: document.getElementById('specimenHeading'),
    specimenBody: document.getElementById('specimenBody'),
    typeScaleList: document.getElementById('typeScaleList'),

    tokenNameInput: document.getElementById('tokenNameInput'),
    exportCodeOutput: document.getElementById('exportCodeOutput'),
    copyExportBtn: document.getElementById('copyExportBtn'),
    downloadExportBtn: document.getElementById('downloadExportBtn'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, 1800);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label || `Copied ${text}`);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(label || `Copied ${text}`);
    }
  }

  function syncControlInputs() {
    const rgb = hslToRgb(state.h, state.s, state.l);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);

    el.hueRange.value = state.h;
    el.hueNumber.value = state.h;
    el.satRange.value = state.s;
    el.satValue.textContent = `${state.s}%`;
    el.lightRange.value = state.l;
    el.lightValue.textContent = `${state.l}%`;

    if (document.activeElement !== el.hexInput) {
      el.hexInput.value = hex;
    }
    el.nativeColorPicker.value = hex;
    el.baseSwatchPreview.style.backgroundColor = hex;
    el.baseSwatchHexLabel.textContent = hex;
    el.headerBrandDot.style.backgroundColor = hex;
    document.documentElement.style.setProperty('--studio-accent', hex);
  }

  function createWcagRow(label, wcag) {
    const aaClass = wcag.aaNormal ? 'wcag-pass' : 'wcag-fail';
    const aaaClass = wcag.aaaNormal ? 'wcag-pass' : 'wcag-fail';
    return `
      <div class="wcag-row">
        <span class="wcag-ref">${label} ${wcag.ratio.toFixed(1)}</span>
        <span class="wcag-badges">
          <span class="wcag-pill ${aaClass}">AA ${wcag.aaNormal ? '✓' : '✗'}</span>
          <span class="wcag-pill ${aaaClass}">AAA ${wcag.aaaNormal ? '✓' : '✗'}</span>
        </span>
      </div>
    `;
  }

  function renderScaleGrid(container, swatches) {
    container.innerHTML = '';
    swatches.forEach((sw) => {
      const card = document.createElement('div');
      card.className = 'swatch-card';

      const wcagHtml =
        createWcagRow('W', sw.contrastWhite) + createWcagRow('D', sw.contrastBlack);

      card.innerHTML = `
        <div class="swatch-color-box" style="background:${sw.hex}; color:${sw.bestInk}" title="Click to copy ${sw.hex}">
          <span class="swatch-step">${sw.step}</span>
          <button type="button" class="swatch-copy-icon" aria-label="Copy ${sw.hex}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
        </div>
        <div class="swatch-meta">
          <div class="swatch-hex-row">
            <span class="swatch-hex" title="Copy hex">${sw.hex}</span>
            <button type="button" class="swatch-copy-btn-mini" aria-label="Copy ${sw.hex}" title="Copy ${sw.hex}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
          </div>
          <div class="wcag-list">${wcagHtml}</div>
        </div>
      `;

      const handleCopy = () => copyText(sw.hex, `Copied ${sw.hex}`);
      card.querySelector('.swatch-color-box').addEventListener('click', handleCopy);
      card.querySelector('.swatch-hex').addEventListener('click', handleCopy);
      card.querySelector('.swatch-copy-btn-mini').addEventListener('click', handleCopy);

      container.appendChild(card);
    });
  }

  function renderPalettes() {
    const p = state.palette;
    renderScaleGrid(el.tintsGrid, p.tints);
    renderScaleGrid(el.shadesGrid, p.shades);
    renderScaleGrid(el.tonesGrid, p.tones);

    const badgeText = `${p.steps.length} steps`;
    el.tintsCountBadge.textContent = badgeText;
    el.shadesCountBadge.textContent = badgeText;
    el.tonesCountBadge.textContent = badgeText;

    // Update metrics in preview
    const allSwatches = [...p.tints, ...p.shades, ...p.tones];
    const passing = allSwatches.filter(
      (s) => s.contrastWhite.aaNormal || s.contrastBlack.aaNormal
    ).length;
    el.pvSwatchCount.textContent = String(allSwatches.length);
    el.pvPassRate.textContent = `${Math.round((passing / allSwatches.length) * 100)}%`;
  }

  function applyLivePreview() {
    const p = state.palette;
    const n = p.steps.length;
    const stage = el.previewStage;
    const isDark = state.previewTheme === 'dark';

    const tintLight = p.tints[0].hex;
    const tintSoft = p.tints[1].hex;
    const tintMid = p.tints[Math.min(3, n - 1)].hex;
    const shadeMid = p.shades[Math.min(2, n - 1)].hex;
    const shadeDeep = p.shades[Math.max(n - 3, 2)].hex;
    const shadeDarkest = p.shades[n - 1].hex;
    const toneBorder = p.tones[Math.max(n - 3, 2)].hex;
    const base = p.base.hex;

    // Accessible ink on primary button
    const baseContrastW = getContrastRatio(p.base.rgb, { r: 255, g: 255, b: 255 });
    const baseContrastB = getContrastRatio(p.base.rgb, { r: 15, g: 23, b: 42 });
    const primaryInk = baseContrastW >= baseContrastB ? '#FFFFFF' : '#0F172A';

    stage.setAttribute('data-preview-theme', state.previewTheme);
    stage.style.setProperty('--pv-base', base);
    stage.style.setProperty('--pv-tint-100', tintSoft);
    stage.style.setProperty('--pv-tint-200', tintMid);
    stage.style.setProperty('--pv-shade-700', shadeMid);
    stage.style.setProperty('--pv-shade-800', shadeDeep);
    stage.style.setProperty('--pv-shade-900', shadeDarkest);

    if (isDark) {
      stage.style.setProperty('--pv-bg', shadeDarkest);
      stage.style.setProperty('--pv-surface', shadeDeep);
      stage.style.setProperty('--pv-text', '#F8FAFC');
      stage.style.setProperty('--pv-muted', tintMid);
      stage.style.setProperty('--pv-border', shadeMid);
      stage.style.setProperty('--pv-border-strong', toneBorder);
      stage.style.setProperty('--pv-input-bg', shadeDarkest);
      stage.style.setProperty('--pv-primary', tintMid);
      stage.style.setProperty('--pv-primary-hover', tintSoft);
      stage.style.setProperty('--pv-primary-ink', '#0F172A');
      stage.style.setProperty('--pv-primary-text', tintSoft);
      stage.style.setProperty('--pv-tonal-bg', shadeMid);
      stage.style.setProperty('--pv-tonal-text', tintLight);
      stage.style.setProperty('--pv-focus-ring', 'rgba(255,255,255,0.22)');
    } else {
      stage.style.setProperty('--pv-bg', tintLight);
      stage.style.setProperty('--pv-surface', '#FFFFFF');
      stage.style.setProperty('--pv-text', '#0F172A');
      stage.style.setProperty('--pv-muted', '#475569');
      stage.style.setProperty('--pv-border', tintSoft);
      stage.style.setProperty('--pv-border-strong', tintMid);
      stage.style.setProperty('--pv-input-bg', '#FFFFFF');
      stage.style.setProperty('--pv-primary', base);
      stage.style.setProperty('--pv-primary-hover', shadeMid);
      stage.style.setProperty('--pv-primary-ink', primaryInk);
      stage.style.setProperty('--pv-primary-text', shadeMid);
      stage.style.setProperty('--pv-tonal-bg', tintSoft);
      stage.style.setProperty('--pv-tonal-text', shadeDeep);
      stage.style.setProperty('--pv-focus-ring', `${base}33`);
    }

    el.previewThemeIcon.innerHTML = isDark ? MOON_ICON : SUN_ICON;
    el.previewThemeLabel.textContent = isDark ? 'Dark Mode' : 'Light Mode';
    el.previewThemeToggle.setAttribute('aria-pressed', String(isDark));
  }

  function getTypoSwatchOptions() {
    const p = state.palette;
    const options = [
      { key: 'white', label: 'White (#FFFFFF)', hex: '#FFFFFF', rgb: { r: 255, g: 255, b: 255 } },
      { key: 'black', label: 'Ink (#0F172A)', hex: '#0F172A', rgb: { r: 15, g: 23, b: 42 } },
    ];
    p.tints.forEach((s, i) =>
      options.push({ key: `tint-${i}`, label: `Tint ${s.step} (${s.hex})`, hex: s.hex, rgb: s.rgb })
    );
    p.shades.forEach((s, i) =>
      options.push({ key: `shade-${i}`, label: `Shade ${s.step} (${s.hex})`, hex: s.hex, rgb: s.rgb })
    );
    p.tones.forEach((s, i) =>
      options.push({ key: `tone-${i}`, label: `Tone ${s.step} (${s.hex})`, hex: s.hex, rgb: s.rgb })
    );
    return options;
  }

  function populateTypoColorSelects() {
    const options = getTypoSwatchOptions();
    const build = (selectEl, selectedKey) => {
      const prev = selectEl.value || selectedKey;
      selectEl.innerHTML = '';
      options.forEach((opt) => {
        const o = document.createElement('option');
        o.value = opt.key;
        o.textContent = opt.label;
        selectEl.appendChild(o);
      });
      if (options.some((o) => o.key === prev)) {
        selectEl.value = prev;
      } else {
        selectEl.value = selectedKey;
      }
    };
    build(el.typoBgSelect, state.typo.bgKey);
    build(el.typoFgSelect, state.typo.fgKey);
    state.typo.bgKey = el.typoBgSelect.value;
    state.typo.fgKey = el.typoFgSelect.value;
  }

  function renderTypography() {
    const options = getTypoSwatchOptions();
    const bg = options.find((o) => o.key === state.typo.bgKey) || options[0];
    const fg = options.find((o) => o.key === state.typo.fgKey) || options[1];

    const ratio = getContrastRatio(bg.rgb, fg.rgb);
    const wcag = evaluateWcag(ratio);

    const badge = (pass) =>
      `<span class="wcag-pill ${pass ? 'wcag-pass' : 'wcag-fail'}">${pass ? 'PASS' : 'FAIL'}</span>`;

    el.typoContrastScoreboard.innerHTML = `
      <div class="score-ratio-box">
        <span class="field-label" style="margin:0">Contrast Ratio</span>
        <span class="score-ratio-num">${wcag.ratioText}</span>
      </div>
      <div class="score-item"><span>AA Normal (4.5:1)</span>${badge(wcag.aaNormal)}</div>
      <div class="score-item"><span>AA Large (3.0:1)</span>${badge(wcag.aaLarge)}</div>
      <div class="score-item"><span>AAA Normal (7.0:1)</span>${badge(wcag.aaaNormal)}</div>
      <div class="score-item"><span>AAA Large (4.5:1)</span>${badge(wcag.aaaLarge)}</div>
    `;

    // Apply styles to specimen box
    const { font, weight, italic, baseSize, ratio: scaleRatio } = state.typo;
    el.typoSpecimenBox.style.backgroundColor = bg.hex;
    el.typoSpecimenBox.style.color = fg.hex;
    el.typoSpecimenBox.style.fontFamily = font;
    el.typoSpecimenBox.style.fontWeight = weight;
    el.typoSpecimenBox.style.fontStyle = italic ? 'italic' : 'normal';

    const fontLabel = el.fontPicker.options[el.fontPicker.selectedIndex].text.split(' (')[0];
    el.specimenFontMeta.textContent = `${fontLabel} · ${weight}${italic ? ' Italic' : ''} · ${baseSize}px`;
    el.specimenColorMeta.textContent = `${fg.hex} on ${bg.hex} (${wcag.ratioText})`;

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

  function renderExport() {
    const p = state.palette;
    const n = p.steps.length;
    const isDark = state.appTheme === 'dark';
    const codeBg = isDark ? p.shades[n - 1].hex : p.tints[0].hex;
    const codeFg = isDark ? p.tints[0].hex : p.shades[n - 1].hex;
    document.documentElement.style.setProperty('--studio-code-bg', codeBg);
    document.documentElement.style.setProperty('--studio-code-fg', codeFg);

    const name = state.tokenName;
    let code = '';
    if (state.exportFormat === 'css') {
      code = toCssVariables(p, name);
    } else if (state.exportFormat === 'tailwind') {
      code = toTailwindConfig(p, name);
    } else {
      code = toJson(p, name);
    }
    el.exportCodeOutput.textContent = code;
  }

  function updateAll() {
    syncControlInputs();
    state.palette = generatePalette(state.h, state.s, state.l, state.stepCount);
    renderPalettes();
    applyLivePreview();
    populateTypoColorSelects();
    renderTypography();
    renderExport();
  }

  // Event Listeners
  function bindEvents() {
    el.hueRange.addEventListener('input', (e) => {
      state.h = Number(e.target.value);
      updateAll();
    });

    el.hueNumber.addEventListener('input', (e) => {
      const v = Math.min(360, Math.max(0, Number(e.target.value) || 0));
      state.h = v;
      updateAll();
    });

    el.satRange.addEventListener('input', (e) => {
      state.s = Number(e.target.value);
      updateAll();
    });

    el.lightRange.addEventListener('input', (e) => {
      state.l = Number(e.target.value);
      updateAll();
    });

    el.hexInput.addEventListener('input', (e) => {
      const cleaned = e.target.value.trim().replace(/^#/, '');
      if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        const rgb = hexToRgb(cleaned);
        if (rgb) {
          const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
          state.h = hsl.h;
          state.s = hsl.s;
          state.l = Math.min(95, Math.max(5, hsl.l));
          updateAll();
        }
      }
    });

    const commitHexInput = () => {
      const rgb = hexToRgb(el.hexInput.value);
      if (rgb) {
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        state.h = hsl.h;
        state.s = hsl.s;
        state.l = Math.min(95, Math.max(5, hsl.l));
        updateAll();
        el.hexInput.value = rgbToHex(rgb.r, rgb.g, rgb.b);
      } else if (state.palette) {
        el.hexInput.value = state.palette.base.hex;
      }
    };

    el.hexInput.addEventListener('blur', commitHexInput);
    el.hexInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        commitHexInput();
        el.hexInput.blur();
      }
    });

    el.nativeColorPicker.addEventListener('input', (e) => {
      const rgb = hexToRgb(e.target.value);
      if (rgb) {
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        state.h = hsl.h;
        state.s = hsl.s;
        state.l = Math.min(95, Math.max(5, hsl.l));
        updateAll();
      }
    });

    el.baseSwatchPreview.addEventListener('click', () => {
      copyText(state.palette.base.hex, `Copied base ${state.palette.base.hex}`);
    });

    el.appThemeToggle.addEventListener('click', () => {
      state.appTheme = state.appTheme === 'light' ? 'dark' : 'light';
      const isDark = state.appTheme === 'dark';
      document.documentElement.setAttribute('data-theme', state.appTheme);
      el.appThemeIcon.innerHTML = isDark ? MOON_ICON : SUN_ICON;
      el.appThemeLabel.textContent = isDark ? 'Dark' : 'Light';
      el.appThemeToggle.setAttribute('aria-pressed', String(isDark));

      state.previewTheme = state.appTheme;
      applyLivePreview();
      renderExport();

      if (isDark && (state.typo.bgKey === 'white' || state.typo.bgKey === 'tint-0')) {
        state.typo.bgKey = 'shade-8';
        state.typo.fgKey = 'tint-1';
        el.typoBgSelect.value = state.typo.bgKey;
        el.typoFgSelect.value = state.typo.fgKey;
        renderTypography();
      } else if (!isDark && (state.typo.bgKey === 'black' || state.typo.bgKey === 'shade-8')) {
        state.typo.bgKey = 'tint-0';
        state.typo.fgKey = 'shade-8';
        el.typoBgSelect.value = state.typo.bgKey;
        el.typoFgSelect.value = state.typo.fgKey;
        renderTypography();
      }
    });

    el.randomizeBtn.addEventListener('click', () => {
      state.h = Math.floor(Math.random() * 360);
      state.s = 68 + Math.floor(Math.random() * 25);
      state.l = 44 + Math.floor(Math.random() * 16);
      updateAll();
    });

    el.previewThemeToggle.addEventListener('click', () => {
      state.previewTheme = state.previewTheme === 'light' ? 'dark' : 'light';
      applyLivePreview();
    });

    document.querySelectorAll('.pv-mini-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.pv-mini-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
      });
    });

    // Typography events
    el.fontPicker.addEventListener('change', (e) => {
      state.typo.font = e.target.value;
      renderTypography();
    });

    el.fontWeight.addEventListener('change', (e) => {
      state.typo.weight = e.target.value;
      renderTypography();
    });

    el.italicToggle.addEventListener('click', () => {
      state.typo.italic = !state.typo.italic;
      el.italicToggle.setAttribute('aria-pressed', String(state.typo.italic));
      el.italicToggle.innerHTML = `<em>Italic</em>: ${state.typo.italic ? 'On' : 'Off'}`;
      renderTypography();
    });

    el.baseSizeRange.addEventListener('input', (e) => {
      state.typo.baseSize = Number(e.target.value);
      el.baseSizeValue.textContent = `${state.typo.baseSize}px`;
      renderTypography();
    });

    el.scaleRatioPicker.addEventListener('change', (e) => {
      state.typo.ratio = Number(e.target.value);
      renderTypography();
    });

    el.typoBgSelect.addEventListener('change', (e) => {
      state.typo.bgKey = e.target.value;
      renderTypography();
    });

    el.typoFgSelect.addEventListener('change', (e) => {
      state.typo.fgKey = e.target.value;
      renderTypography();
    });

    el.swapTypoColors.addEventListener('click', () => {
      const tmp = state.typo.bgKey;
      state.typo.bgKey = state.typo.fgKey;
      state.typo.fgKey = tmp;
      el.typoBgSelect.value = state.typo.bgKey;
      el.typoFgSelect.value = state.typo.fgKey;
      renderTypography();
    });

    // Export events
    el.tokenNameInput.addEventListener('input', (e) => {
      state.tokenName = e.target.value;
      renderExport();
    });

    document.querySelectorAll('[data-export-format]').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('[data-export-format]').forEach((t) => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        state.exportFormat = tab.dataset.exportFormat;
        renderExport();
      });
    });

    el.copyExportBtn.addEventListener('click', () => {
      copyText(el.exportCodeOutput.textContent, `Copied ${state.exportFormat.toUpperCase()} export`);
    });

    el.downloadExportBtn.addEventListener('click', () => {
      const extMap = { css: 'css', tailwind: 'js', json: 'json' };
      const ext = extMap[state.exportFormat] || 'txt';
      const name = (state.tokenName || 'brand').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
      const filename =
        state.exportFormat === 'tailwind' ? 'tailwind.config.js' : `${name}-palette.${ext}`;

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

  // Initialize
  bindEvents();
  updateAll();
})();
