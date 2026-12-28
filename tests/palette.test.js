// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');

global.window = global;
require('../src/colorMath.js');
require('../src/exportUtils.js');
const { ColorMath, ExportUtils } = global;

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
    const out = f.render(p, 'My Brand', true);
    assert.ok(out.includes('#2563EB'), key);
    assert.ok(!out.includes('undefined'), key);
    if (key === 'json' || key === 'tokens') JSON.parse(out);
  }
  const mod = { exports: {} };
  new Function('module', ExportUtils.FORMATS.tailwind3.render(p, 'primary', false))(mod);
  assert.equal(mod.exports.theme.extend.colors.primary.DEFAULT, 'var(--primary)');
});

test('every combination keeps the main colour, has the right size and meets AA', () => {
  for (const hex of SAMPLES) {
    for (const [key, h] of Object.entries(ColorMath.HARMONIES)) {
      for (let turn = 0; turn < h.angles.length; turn++) {
        const p = ColorMath.generatePalette(hex, key, turn);
        assert.equal(p.combo[0].hex, hex);
        assert.equal(p.combo.length, h.angles.length + 1);
        assert.equal(new Set(p.combo.map((c) => c.hex)).size, p.combo.length, `${hex} ${key} repeats a colour`);
        for (const mode of ['light', 'dark']) {
          assert.deepEqual(ColorMath.checkTheme(p.themes[mode]).filter((c) => !c.pass), [], `${hex} ${key} ${mode}`);
        }
      }
    }
  }
});

test('swapping moves the supporting colours between roles without changing them', () => {
  const hexes = (turn) => ColorMath.combine('#2563EB', 'square', turn).map((c) => c.hex);
  const [main, a, b, c] = hexes(0);
  assert.deepEqual(hexes(1), [main, b, c, a]);
  assert.deepEqual(hexes(3), hexes(0));
});

test('exports define each CSS variable once per block and include every colour', () => {
  for (const key of Object.keys(ColorMath.HARMONIES)) {
    const p = ColorMath.generatePalette('#2563EB', key);
    for (const name of ['brand', 'primary', 'secondary', 'extra']) {
      const css = ExportUtils.FORMATS.css.render(p, name, true);
      for (const block of css.split('}')) {
        const vars = [...block.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]);
        assert.equal(new Set(vars).size, vars.length, `${key} ${name}`);
      }
      for (const c of p.combo) assert.ok(css.includes(c.hex), `${key} ${c.role}`);
    }
  }
});

test('chosen colours are kept exactly, and matched text stays readable on any background', () => {
  for (const background of SAMPLES) {
    for (const mode of ['light', 'dark']) {
      const p = ColorMath.generatePalette('#2563EB', 'triad', 0, { accent: '#123456', [mode]: { background } });
      const theme = p.themes[mode];
      assert.equal(theme.background, background);
      assert.equal(p.combo[2].hex, '#123456');
      assert.deepEqual(ColorMath.checkTheme(theme).filter((c) => !c.pass), [], `${background} ${mode}`);
    }
  }
  const p = ColorMath.generatePalette('#2563EB', 'triad', 0, { light: { text: '#ABCDEF' } });
  assert.equal(p.themes.light.text, '#ABCDEF');
  assert.notEqual(p.themes.dark.text, '#ABCDEF');
});

test('a two-colour combination gains a third with a chosen accent', () => {
  assert.equal(ColorMath.generatePalette('#2563EB', 'dualtone').combo.length, 2);
  const { combo } = ColorMath.generatePalette('#2563EB', 'dualtone', 0, { accent: '#FF0000', extra: '#00FF00' });
  assert.deepEqual(combo.map((c) => c.role), ['primary', 'secondary', 'accent']);
});
