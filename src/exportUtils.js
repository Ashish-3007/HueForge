/**
 * Export formatters for CSS Variables, Tailwind Config, and JSON.
 */
(function (global) {
  'use strict';

  function sanitizeTokenName(name) {
    const cleaned = String(name || 'brand')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || 'brand';
  }

  function toCssVariables(palette, tokenName) {
    const prefix = sanitizeTokenName(tokenName);
    const lines = [
      `/* ${prefix} palette — Base Hue ${palette.base.h}° (${palette.base.hex}) */`,
      ':root {',
      `  --${prefix}-base: ${palette.base.hex};`,
      '',
      '  /* Tints (Hue + White) */',
      ...palette.tints.map((s) => `  --${prefix}-tint-${s.step}: ${s.hex};`),
      '',
      '  /* Shades (Hue + Black) */',
      ...palette.shades.map((s) => `  --${prefix}-shade-${s.step}: ${s.hex};`),
      '',
      '  /* Tones (Hue + Gray) */',
      ...palette.tones.map((s) => `  --${prefix}-tone-${s.step}: ${s.hex};`),
      '}',
    ];
    return lines.join('\n');
  }

  function toTailwindConfig(palette, tokenName) {
    const name = sanitizeTokenName(tokenName);
    const mapScale = (arr) => {
      const obj = {};
      arr.forEach((s) => {
        obj[s.step] = s.hex;
      });
      return obj;
    };

    const config = {
      theme: {
        extend: {
          colors: {
            [name]: {
              DEFAULT: palette.base.hex,
              tint: mapScale(palette.tints),
              shade: mapScale(palette.shades),
              tone: mapScale(palette.tones),
            },
          },
        },
      },
    };

    return `/** @type {import('tailwindcss').Config} */\nmodule.exports = ${JSON.stringify(config, null, 2)};\n`;
  }

  function toJson(palette, tokenName) {
    const name = sanitizeTokenName(tokenName);
    const formatScale = (arr) =>
      arr.map((s) => ({
        step: s.step,
        hex: s.hex,
        rgb: `rgb(${s.rgb.r}, ${s.rgb.g}, ${s.rgb.b})`,
        hsl: `hsl(${s.hsl.h}, ${s.hsl.s}%, ${s.hsl.l}%)`,
        wcag: {
          onWhite: {
            ratio: Number(s.contrastWhite.ratio.toFixed(2)),
            aa: s.contrastWhite.aaNormal,
            aaa: s.contrastWhite.aaaNormal,
          },
          onDark: {
            ratio: Number(s.contrastBlack.ratio.toFixed(2)),
            aa: s.contrastBlack.aaNormal,
            aaa: s.contrastBlack.aaaNormal,
          },
        },
      }));

    const payload = {
      name,
      base: {
        hex: palette.base.hex,
        hsl: `hsl(${palette.base.h}, ${palette.base.s}%, ${palette.base.l}%)`,
      },
      steps: palette.steps,
      tints: formatScale(palette.tints),
      shades: formatScale(palette.shades),
      tones: formatScale(palette.tones),
    };

    return JSON.stringify(payload, null, 2);
  }

  global.ExportUtils = {
    toCssVariables,
    toTailwindConfig,
    toJson,
  };
})(window);
