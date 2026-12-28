// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');

global.window = global;
require('../src/colorMath.js');
require('../src/exportUtils.js');
const { ColorMath, ExportUtils } = global;

const FONTS = { heading: "'DM Sans', sans-serif", body: "'Inter', sans-serif" };
const EDGE = ['#2563EB', '#FFE600', '#808080', '#FFFFFF', '#000000', '#FF0000', '#00FF00', '#0000FF', '#0A0A0A', '#FEFEFE'];
const SAMPLES = [...EDGE];
for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) SAMPLES.push(ColorMath.rgbToHex(r, g, b));

test('the exact base colour appears once in the scale', () => {
  for (const hex of SAMPLES) {
    const p = ColorMath.generatePalette(hex);
    assert.equal(p.base.hex, hex);
    assert.equal(p.scale.filter((s) => s.hex === hex).length, 1, hex);
  }
});

test('the scale runs from light to dark with distinct steps', () => {
  for (const hex of SAMPLES) {
    const l = ColorMath.generatePalette(hex).scale.map((s) => ColorMath.rgbToOklch(s.rgb).l);
    for (let i = 1; i < l.length; i++) assert.ok(l[i] < l[i - 1], `${hex} step ${i}: ${l[i - 1]} -> ${l[i]}`);
  }
});

test('every text role pair meets AA in both themes, and swatch ink always passes', () => {
  for (const hex of SAMPLES) {
    const p = ColorMath.generatePalette(hex);
    for (const mode of ['light', 'dark']) {
      const failing = ColorMath.checkTheme(p.themes[mode]).filter((c) => !c.pass);
      assert.deepEqual(failing, [], `${hex} ${mode}`);
    }
    for (const s of p.scale) assert.ok(s.ink.ratio >= 4.5, `${hex} ${s.step}`);
  }
});

test('ensureContrast returns a colour that passes', () => {
  for (const a of EDGE) for (const b of EDGE) {
    const bg = ColorMath.hexToRgb(b);
    assert.ok(ColorMath.getContrastRatio(ColorMath.ensureContrast(ColorMath.hexToRgb(a), [bg], 4.5), bg) >= 4.5, `${a} on ${b}`);
  }
});

test('gray bases have no tones; other mixes never repeat the base', () => {
  assert.deepEqual(ColorMath.generatePalette('#808080').tones, []);
  const p = ColorMath.generatePalette('#2563EB');
  for (const s of [...p.tints, ...p.shades, ...p.tones]) assert.notEqual(s.hex, '#2563EB');
});

test('exports contain the exact base and parse', () => {
  const p = ColorMath.generatePalette('#2563EB');
  for (const [key, f] of Object.entries(ExportUtils.FORMATS)) {
    const out = f.render(p, 'My Brand', true, FONTS);
    assert.ok(out.includes('#2563EB'), key);
    assert.ok(!out.includes('undefined'), key);
    if (key === 'json' || key === 'tokens') JSON.parse(out);
  }
  const mod = { exports: {} };
  new Function('module', ExportUtils.FORMATS.tailwind3.render(p, 'primary', false, FONTS))(mod);
  assert.equal(mod.exports.theme.extend.colors.primary.DEFAULT, 'var(--primary)');
});

test('themes meet AA for any mix of primary, secondary and accent', () => {
  for (const primary of EDGE) for (const secondary of EDGE) for (const accent of EDGE) {
    const p = ColorMath.generatePalette(primary, { secondary, accent });
    assert.deepEqual(p.colors, { primary, secondary, accent });
    for (const mode of ['light', 'dark']) {
      const failing = ColorMath.checkTheme(p.themes[mode]).filter((c) => !c.pass);
      assert.deepEqual(failing, [], `${primary} ${secondary} ${accent} ${mode}`);
    }
  }
});

test('exported CSS never declares the same variable twice in a block', () => {
  for (const name of ['brand', 'primary', 'secondary', 'accent']) {
    for (const key of ['css', 'tailwind4']) {
      const out = ExportUtils.FORMATS[key].render(ColorMath.generatePalette('#2563EB'), name, true, FONTS);
      for (const block of out.split('}')) {
        const names = [...block.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]);
        assert.equal(new Set(names).size, names.length, `${key} ${name}`);
      }
    }
  }
});
