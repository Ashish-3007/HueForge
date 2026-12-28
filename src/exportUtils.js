/**
 * Export formatters: CSS variables, Tailwind v4 and v3, design tokens (DTCG) and JSON.
 */
(function (global) {
  'use strict';

  const MIXES = [
    ['tint', 'tints'],
    ['shade', 'shades'],
    ['tone', 'tones'],
  ];

  function sanitizeTokenName(name) {
    const cleaned = String(name || 'brand')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    // These names belong to the companion scales.
    if (cleaned === 'secondary' || cleaned === 'accent') return `${cleaned}-brand`;
    return cleaned || 'brand';
  }

  /** [step, hex] pairs: 50…900, then tint-50… when the classic mixes are included. */
  function brandEntries(palette, includeMixes) {
    const entries = palette.scale.map((s) => [String(s.step), s.hex]);
    if (includeMixes) {
      MIXES.forEach(([label, key]) => palette[key].forEach((s) => entries.push([`${label}-${s.step}`, s.hex])));
    }
    return entries;
  }

  /** Every named scale as [name, [step, hex][]]. */
  function namedScales(palette, name, includeMixes) {
    const plain = (scale) => scale.map((s) => [String(s.step), s.hex]);
    return [
      [name, brandEntries(palette, includeMixes)],
      ['secondary', plain(palette.secondaryScale)],
      ['accent', plain(palette.accentScale)],
    ];
  }

  const scaleLines = (palette, name, includeMixes, prefix) =>
    namedScales(palette, name, includeMixes).flatMap(([scale, entries]) =>
      entries.map(([k, hex]) => `  --${prefix}${scale}-${k}: ${hex};`)
    );

  const roleLines = (theme, indent) => Object.entries(theme).map(([k, hex]) => `${indent}--${k}: ${hex};`);

  const header = (palette, name) => `/* ${name}: base ${palette.base.hex} is ${name}-${palette.base.step} */`;

  function toCssVariables(palette, tokenName, includeMixes, fonts) {
    const name = sanitizeTokenName(tokenName);
    return [
      header(palette, name),
      ':root {',
      `  --font-heading: ${fonts.heading};`,
      `  --font-body: ${fonts.body};`,
      '',
      ...scaleLines(palette, name, includeMixes, ''),
      '',
      '  /* Light theme */',
      '  color-scheme: light;',
      ...roleLines(palette.themes.light, '  '),
      '}',
      '',
      '/* Dark theme: add data-theme="dark" to <html> */',
      "[data-theme='dark'] {",
      '  color-scheme: dark;',
      ...roleLines(palette.themes.dark, '  '),
      '}',
      '',
    ].join('\n');
  }

  function toTailwindV4(palette, tokenName, includeMixes, fonts) {
    const name = sanitizeTokenName(tokenName);
    return [
      header(palette, name),
      '@import "tailwindcss";',
      '',
      '@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));',
      '',
      '@theme {',
      `  --font-heading: ${fonts.heading};`,
      `  --font-body: ${fonts.body};`,
      ...scaleLines(palette, name, includeMixes, 'color-'),
      '}',
      '',
      '/* Roles become utilities such as bg-surface and text-on-primary */',
      '@theme inline {',
      ...Object.keys(palette.themes.light).map((k) => `  --color-${k}: var(--${k});`),
      '}',
      '',
      ':root {',
      ...roleLines(palette.themes.light, '  '),
      '}',
      '',
      "[data-theme='dark'] {",
      ...roleLines(palette.themes.dark, '  '),
      '}',
      '',
    ].join('\n');
  }

  function toTailwindV3(palette, tokenName, includeMixes, fonts) {
    const name = sanitizeTokenName(tokenName);
    const colors = {};
    Object.keys(palette.themes.light).forEach((k) => {
      colors[k] = `var(--${k})`;
    });
    // A scale named after a role (such as "secondary") keeps that role as its default.
    namedScales(palette, name, includeMixes).forEach(([scale, entries]) => {
      colors[scale] = { DEFAULT: colors[scale] || palette.base.hex, ...Object.fromEntries(entries) };
    });
    const fontFamily = { heading: fonts.heading.split(', '), body: fonts.body.split(', ') };
    const config = { darkMode: ['selector', '[data-theme="dark"]'], theme: { extend: { colors, fontFamily } } };
    return [
      '// Role colours use var(), so also add the CSS Variables export to your stylesheet.',
      "/** @type {import('tailwindcss').Config} */",
      `module.exports = ${JSON.stringify(config, null, 2)};`,
      '',
    ].join('\n');
  }

  /** Design Tokens Community Group format, read by plugins such as Tokens Studio for Figma. */
  function toDesignTokens(palette, tokenName, includeMixes, fonts) {
    const name = sanitizeTokenName(tokenName);
    const group = (entries) => ({
      $type: 'color',
      ...Object.fromEntries(entries.map(([k, hex]) => [k, { $value: hex }])),
    });
    return JSON.stringify(
      {
        palette: Object.fromEntries(
          namedScales(palette, name, includeMixes).map(([scale, entries]) => [scale, group(entries)])
        ),
        light: group(Object.entries(palette.themes.light)),
        dark: group(Object.entries(palette.themes.dark)),
        font: {
          $type: 'fontFamily',
          heading: { $value: fonts.heading.replace(/'/g, '').split(', ') },
          body: { $value: fonts.body.replace(/'/g, '').split(', ') },
        },
      },
      null,
      2
    );
  }

  function toJson(palette, tokenName, includeMixes, fonts) {
    const formatScale = (arr) =>
      arr.map((s) => ({
        step: s.step,
        hex: s.hex,
        rgb: `rgb(${s.rgb.r}, ${s.rgb.g}, ${s.rgb.b})`,
        hsl: `hsl(${s.hsl.h}, ${s.hsl.s}%, ${s.hsl.l}%)`,
        textColor: s.ink.hex,
        contrast: {
          onWhite: Number(s.contrastWhite.ratio.toFixed(2)),
          onDark: Number(s.contrastBlack.ratio.toFixed(2)),
        },
      }));
    const payload = {
      name: sanitizeTokenName(tokenName),
      base: { hex: palette.base.hex, step: palette.base.step },
      colors: palette.colors,
      fonts,
      scale: formatScale(palette.scale),
      secondaryScale: formatScale(palette.secondaryScale),
      accentScale: formatScale(palette.accentScale),
      themes: palette.themes,
    };
    if (includeMixes) MIXES.forEach(([, key]) => (payload[key] = formatScale(palette[key])));
    return JSON.stringify(payload, null, 2);
  }

  const FORMATS = {
    css: { label: 'CSS', render: toCssVariables, file: (n) => `${n}-theme.css` },
    tailwind4: { label: 'Tailwind v4', render: toTailwindV4, file: (n) => `${n}-tailwind.css` },
    tailwind3: { label: 'Tailwind v3', render: toTailwindV3, file: () => 'tailwind.config.js' },
    tokens: { label: 'Design tokens', render: toDesignTokens, file: (n) => `${n}.tokens.json` },
    json: { label: 'JSON', render: toJson, file: (n) => `${n}-palette.json` },
  };

  global.ExportUtils = { FORMATS, sanitizeTokenName };
})(window);
