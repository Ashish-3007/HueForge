/**
 * Colour math, OKLCH palette and theme generation, and WCAG 2.1 contrast utilities.
 * Exposed on window.ColorMath so the app works both over HTTP and file:// without a bundler.
 */
(function (global) {
  'use strict';

  const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
  const WHITE = { r: 255, g: 255, b: 255 };
  const INK = { r: 15, g: 23, b: 42 };
  const BLACK = { r: 0, g: 0, b: 0 };

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function hslToRgb(h, s, l) {
    const hue = ((h % 360) + 360) % 360;
    const sat = clamp(s, 0, 100) / 100;
    const light = clamp(l, 0, 100) / 100;

    const c = (1 - Math.abs(2 * light - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light - c / 2;

    let r1 = 0, g1 = 0, b1 = 0;
    if (hue < 60) {
      r1 = c; g1 = x; b1 = 0;
    } else if (hue < 120) {
      r1 = x; g1 = c; b1 = 0;
    } else if (hue < 180) {
      r1 = 0; g1 = c; b1 = x;
    } else if (hue < 240) {
      r1 = 0; g1 = x; b1 = c;
    } else if (hue < 300) {
      r1 = x; g1 = 0; b1 = c;
    } else {
      r1 = c; g1 = 0; b1 = x;
    }

    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255),
    };
  }

  /** Unrounded HSL, so moving one slider never disturbs the other channels. */
  function rgbToHslExact(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;

    let h = 0;
    if (d !== 0) {
      if (max === rn) {
        h = ((gn - bn) / d) % 6;
      } else if (max === gn) {
        h = (bn - rn) / d + 2;
      } else {
        h = (rn - gn) / d + 4;
      }
      h *= 60;
      if (h < 0) h += 360;
    }

    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    return { h, s: s * 100, l: l * 100 };
  }

  function rgbToHsl(r, g, b) {
    const hsl = rgbToHslExact(r, g, b);
    return { h: Math.round(hsl.h) % 360, s: Math.round(hsl.s), l: Math.round(hsl.l) };
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hexToRgb(hex) {
    const cleaned = String(hex).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
      return {
        r: parseInt(cleaned[0] + cleaned[0], 16),
        g: parseInt(cleaned[1] + cleaned[1], 16),
        b: parseInt(cleaned[2] + cleaned[2], 16),
      };
    }
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return {
        r: parseInt(cleaned.slice(0, 2), 16),
        g: parseInt(cleaned.slice(2, 4), 16),
        b: parseInt(cleaned.slice(4, 6), 16),
      };
    }
    return null;
  }

  function mixRgb(rgbA, rgbB, weightB) {
    const w = clamp(weightB, 0, 1);
    return {
      r: Math.round(rgbA.r * (1 - w) + rgbB.r * w),
      g: Math.round(rgbA.g * (1 - w) + rgbB.g * w),
      b: Math.round(rgbA.b * (1 - w) + rgbB.b * w),
    };
  }

  /**
   * WCAG 2.1 relative luminance (0 to 1)
   */
  function getRelativeLuminance(rgb) {
    const channel = (v) => {
      const srgb = v / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
  }

  function getContrastRatio(rgb1, rgb2) {
    const l1 = getRelativeLuminance(rgb1);
    const l2 = getRelativeLuminance(rgb2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function evaluateWcag(ratio) {
    return {
      ratio,
      ratioText: `${ratio.toFixed(2)}:1`,
      aaNormal: ratio >= 4.5,
      aaLarge: ratio >= 3.0,
      aaaNormal: ratio >= 7.0,
      aaaLarge: ratio >= 4.5,
    };
  }

  /**
   * Most readable of white, ink and black. If neither white nor ink reaches AA,
   * black always does, so the result is never below 4.5:1.
   */
  function bestInk(rgb) {
    const white = getContrastRatio(rgb, WHITE);
    const ink = getContrastRatio(rgb, INK);
    if (white >= ink && white >= 4.5) return { rgb: WHITE, hex: '#FFFFFF', label: 'White', ratio: white };
    if (ink >= 4.5) return { rgb: INK, hex: '#0F172A', label: 'Dark', ratio: ink };
    return { rgb: BLACK, hex: '#000000', label: 'Dark', ratio: getContrastRatio(rgb, BLACK) };
  }

  /* ---------- OKLCH ---------- */

  const toLinear = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255;

  function rgbToOklch({ r, g, b }) {
    const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const c = Math.hypot(A, B);
    // Grays carry a tiny rounding chroma; drop it so they stay truly neutral.
    return { l: L, c: c < 0.0005 ? 0 : c, h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
  }

  function oklchToLinear(L, c, h) {
    const rad = (h * Math.PI) / 180;
    const A = c * Math.cos(rad), B = c * Math.sin(rad);
    const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
    const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
    const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }

  /** OKLCH to sRGB. Chroma is reduced until the colour fits the sRGB gamut. */
  function oklchToRgb(L, c, h) {
    const light = clamp(L, 0, 1);
    const fits = (chroma) => oklchToLinear(light, chroma, h).every((v) => v >= -0.0005 && v <= 1.0005);
    let chroma = c;
    if (!fits(chroma)) {
      let lo = 0, hi = c;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      chroma = lo;
    }
    const [r, g, b] = oklchToLinear(light, chroma, h).map((v) => clamp(Math.round(toGamma(Math.max(0, v))), 0, 255));
    return { r, g, b };
  }

  /** Nearest colour by lightness that meets `target` contrast on every background. */
  function ensureContrast(rgb, backgrounds, target) {
    const passes = (c) => backgrounds.every((bg) => getContrastRatio(c, bg) >= target);
    if (passes(rgb)) return rgb;
    const { l, c, h } = rgbToOklch(rgb);
    for (let d = 0.005; d <= 1; d += 0.005) {
      for (const next of [l - d, l + d]) {
        if (next < 0 || next > 1) continue;
        const candidate = oklchToRgb(next, c, h);
        if (passes(candidate)) return candidate;
      }
    }
    const worst = (c2) => Math.min(...backgrounds.map((bg) => getContrastRatio(c2, bg)));
    return worst(WHITE) > worst(BLACK) ? WHITE : BLACK;
  }

  /* ---------- Palette ---------- */

  function buildSwatch(step, rgb) {
    return {
      step,
      rgb,
      hex: rgbToHex(rgb.r, rgb.g, rgb.b),
      hsl: rgbToHsl(rgb.r, rgb.g, rgb.b),
      ink: bestInk(rgb),
      contrastWhite: evaluateWcag(getContrastRatio(rgb, WHITE)),
      contrastBlack: evaluateWcag(getContrastRatio(rgb, INK)),
    };
  }

  const SCALE_LIGHTNESS = [0.975, 0.94, 0.885, 0.81, 0.715, 0.62, 0.54, 0.46, 0.38, 0.3];

  /**
   * One 50–900 scale, evenly spaced in OKLCH lightness. The exact base colour takes
   * the step closest to its own lightness and the others are stretched around it.
   */
  function generateScale(baseRgb) {
    const base = rgbToOklch(baseRgb);
    let pin = 0;
    SCALE_LIGHTNESS.forEach((l, i) => {
      if (Math.abs(l - base.l) < Math.abs(SCALE_LIGHTNESS[pin] - base.l)) pin = i;
    });
    const first = SCALE_LIGHTNESS[0];
    const last = SCALE_LIGHTNESS[SCALE_LIGHTNESS.length - 1];
    const pinned = SCALE_LIGHTNESS[pin];

    return STEPS.map((step, i) => {
      if (i === pin) return Object.assign(buildSwatch(step, baseRgb), { isBase: true });
      const target = SCALE_LIGHTNESS[i];
      const l =
        i < pin
          ? first + ((target - first) / (pinned - first)) * (base.l - first)
          : last + ((target - last) / (pinned - last)) * (base.l - last);
      // Ease colourfulness off towards white so light steps work as backgrounds.
      const ease = l > base.l ? Math.pow((1 - l) / (1 - base.l), 0.75) : 1;
      return buildSwatch(step, oklchToRgb(l, base.c * ease, base.h));
    });
  }

  /** Classic mixes. The base itself is left out, as it already sits in the main scale. */
  function generateMixes(baseRgb) {
    const n = STEPS.length;
    const gray = { r: 128, g: 128, b: 128 };
    const mix = (target, weight) => STEPS.map((step, i) => buildSwatch(step, mixRgb(baseRgb, target, weight(i))));
    // Mixing white with white (or gray with gray) gives one repeated colour: not a scale.
    const useful = (scale) => (new Set(scale.map((s) => s.hex)).size > 1 ? scale : []);
    const isGray = baseRgb.r === baseRgb.g && baseRgb.g === baseRgb.b;
    return {
      tints: useful(mix(WHITE, (i) => 0.94 * Math.pow(1 - i / n, 1.12))),
      shades: useful(mix(BLACK, (i) => 0.9 * Math.pow((i + 1) / n, 1.08))),
      tones: isGray ? [] : useful(mix(gray, (i) => (0.92 * (i + 1)) / n)),
    };
  }

  /* ---------- Companion colours ---------- */

  /* ---------- Colour combinations ---------- */

  /**
   * `angles` are turns around the HSL colour wheel from the primary colour, the same
   * wheel the hue slider uses. The first companion becomes secondary, then accent, then extra.
   */
  const HARMONIES = {
    monochromatic: {
      label: 'Monochromatic',
      desc: 'Lighter and darker versions of one hue. Calm, and very hard to get wrong.',
      use: 'Good for minimal sites, portfolios and dashboards.',
      angles: [0, 0],
    },
    dualtone: {
      label: 'Dual tone',
      desc: 'Two colours only, one light and one deep, a short way apart on the wheel.',
      use: 'Good for posters, covers and bold landing pages.',
      angles: [-60],
    },
    complementary: {
      label: 'Contrast',
      desc: 'The colour directly opposite yours, also called complementary. The strongest pull between two hues.',
      use: 'Good for making buttons and offers stand out.',
      angles: [180],
    },
    analogous: {
      label: 'Analogous',
      desc: 'The neighbours on either side of your colour. They blend naturally.',
      use: 'Good for wellness, nature and storytelling.',
      angles: [30, -30],
    },
    split: {
      label: 'Split contrast',
      desc: 'The two colours beside the opposite one. Strong contrast, but softer than a direct opposite.',
      use: 'Good when you want energy without the clash.',
      angles: [150, 210],
    },
    triad: {
      label: 'Triad',
      desc: 'Three colours evenly spaced around the wheel. Lively and balanced.',
      use: 'Good for playful brands, apps and education.',
      angles: [120, 240],
    },
    square: {
      label: 'Square',
      desc: 'Four colours evenly spaced around the wheel. Rich, so let your primary lead.',
      use: 'Good for illustration, events and charts.',
      angles: [90, 180, 270],
    },
    rectangle: {
      label: 'Rectangle',
      desc: 'Two pairs of opposites, also called tetradic. Varied, with a warm side and a cool side.',
      use: 'Good for shops and brands with several product lines.',
      angles: [60, 180, 240],
    },
  };
  const DEFAULT_HARMONY = 'analogous';
  const ROLES = ['primary', 'secondary', 'accent', 'extra'];

  /** The hue a combination turns from. Grays have none, so they borrow a blue. */
  function wheelHue(rgb) {
    const hsl = rgbToHslExact(rgb.r, rgb.g, rgb.b);
    return rgbToOklch(rgb).c < 0.02 ? 220 : hsl.h;
  }

  /** Colours that go with `rgb`, in role order and without the primary colour itself. */
  function companionsFor(rgb, key) {
    const base = rgbToOklch(rgb);
    if (key === 'monochromatic') {
      // Two steps of the main scale that sit well clear of the primary colour.
      const scale = generateScale(rgb);
      const pin = scale.findIndex((s) => s.isBase);
      const steps = pin <= 2 ? [5, 8] : pin <= 5 ? [8, 1] : [3, pin >= 8 ? 5 : 9];
      return steps.map((i) => scale[i].rgb);
    }
    const hue = wheelHue(rgb);
    const { s, l } = rgbToHslExact(rgb.r, rgb.g, rgb.b);
    return HARMONIES[key].angles.map((angle) => {
      const turned = hslToRgb((hue + angle + 360) % 360, Math.max(s, 60), clamp(l, 45, 60));
      const natural = rgbToOklch(turned);
      if (key === 'dualtone') return oklchToRgb(base.l > 0.68 ? 0.4 : 0.86, Math.min(natural.c, 0.13), natural.h);
      // Lean towards the lightness where the new hue looks its best, and tame neon greens and pinks.
      const lightness = clamp(base.l, 0.5, 0.8) * 0.25 + natural.l * 0.75;
      return oklchToRgb(lightness, Math.min(natural.c, 0.19), natural.h);
    });
  }

  /** Full list for one combination: [{ role, rgb, hex, angle }]. `turn` moves companions between roles. */
  function combine(hex, key, turn = 0) {
    const rgb = hexToRgb(hex);
    const { angles } = HARMONIES[key];
    const companions = companionsFor(rgb, key).map((c, i) => ({ rgb: c, angle: angles[i] }));
    const shift = turn % companions.length;
    return [{ rgb, angle: 0 }, ...companions.slice(shift), ...companions.slice(0, shift)].map((c, i) => ({
      ...c,
      role: ROLES[i],
      hex: rgbToHex(c.rgb.r, c.rgb.g, c.rgb.b),
    }));
  }

  /** The same colour at ten points around the wheel. */
  function generateHues(rgb) {
    const { h, s, l } = rgbToHslExact(rgb.r, rgb.g, rgb.b);
    if (s === 0) return [];
    return STEPS.map((_, i) => {
      if (i === 0) return Object.assign(buildSwatch('0°', rgb), { isBase: true });
      return buildSwatch(`+${i * 36}°`, hslToRgb((h + i * 36) % 360, s, l));
    });
  }

  /** Scale, hues, tints, shades and tones of any one colour. */
  function explore(hex) {
    const rgb = hexToRgb(hex);
    return { scale: generateScale(rgb), hues: generateHues(rgb), ...generateMixes(rgb) };
  }

  /* ---------- Theme roles ---------- */

  const STATUS = {
    success: { h: 150, c: 0.15, light: 0.52, dark: 0.74 },
    warning: { h: 75, c: 0.16, light: 0.78, dark: 0.8 },
    error: { h: 27, c: 0.2, light: 0.55, dark: 0.7 },
  };

  /** Text/background role pairs that must reach AA in both themes. */
  const TEXT_PAIRS = [
    ['text', 'background'],
    ['text', 'surface'],
    ['text', 'surface-muted'],
    ['text-muted', 'background'],
    ['text-muted', 'surface'],
    ['text-muted', 'surface-muted'],
    ['on-primary', 'primary'],
    ['on-primary', 'primary-hover'],
    ['primary-text', 'background'],
    ['primary-text', 'surface'],
    ['primary-text', 'primary-soft'],
    ['on-primary-soft', 'primary-soft'],
    ['on-secondary', 'secondary'],
    ['on-secondary', 'secondary-hover'],
    ['on-accent', 'accent'],
    ['on-accent', 'accent-hover'],
    ['on-extra', 'extra'],
    ['on-extra', 'extra-hover'],
    ['accent-text', 'background'],
    ['accent-text', 'surface'],
    ['on-accent-soft', 'accent-soft'],
    ['on-success', 'success'],
    ['on-success-soft', 'success-soft'],
    ['on-warning', 'warning'],
    ['on-warning-soft', 'warning-soft'],
    ['on-error', 'error'],
    ['on-error-soft', 'error-soft'],
  ];

  /** Page, card and quiet panel colours. A chosen background sets the tone for all three. */
  function pagePlanes(chosen, neutral, mode) {
    if (!chosen) {
      const dark = mode === 'dark';
      const planes = [neutral(dark ? 0.16 : 0.985), dark ? neutral(0.205) : WHITE, neutral(dark ? 0.25 : 0.955)];
      return { dark, planes, neutral };
    }
    const { l, c, h } = rgbToOklch(chosen);
    const own = (l2) => oklchToRgb(clamp(l2, 0, 1), c, h);
    // What matters is how light the page really is, not which theme it was chosen in.
    const dark = getContrastRatio(chosen, WHITE) > getContrastRatio(chosen, BLACK);
    // Mid-tones step away from the text colour, so it stays readable on every plane.
    let steps;
    if (dark) steps = l < 0.42 ? [0.045, 0.09] : [-0.04, -0.07];
    else steps = l > 0.8 ? [0.015, -0.03] : [0.04, 0.07];
    return { dark, planes: [chosen, own(l + steps[0]), own(l + steps[1])], neutral: own };
  }

  /** `chosen` may hold the user's own text and background as rgb. */
  function generateTheme(baseRgb, companions, mode, chosen = {}) {
    const base = rgbToOklch(baseRgb);
    const gray = (l) => oklchToRgb(l, Math.min(base.c, 0.014), base.h);
    const { dark, planes, neutral } = pagePlanes(chosen.background, gray, mode);
    const [background, surface, muted] = planes;
    const lift = chosen.background ? rgbToOklch(chosen.background).l : null;
    const border = lift === null ? neutral(dark ? 0.32 : 0.9) : neutral(lift + (dark ? 0.16 : -0.085));
    const text = chosen.text || ensureContrast(gray(dark ? 0.97 : 0.21), planes, 4.5);

    /** Solid fill, hover and label for one chosen colour. */
    const solid = (rgb) => {
      // Keep the exact colour unless a button would vanish into the surface.
      const visible = getContrastRatio(rgb, surface) >= (dark ? 3 : 1.2);
      const fill = visible ? rgb : ensureContrast(rgb, planes, 3);
      const label = bestInk(fill);
      const o = rgbToOklch(fill);
      // Hover darkens when the label has contrast to spare, otherwise it moves away from the label.
      const hoverL =
        label.label === 'White' ? o.l + (o.l < 0.25 ? 0.12 : -0.06) : o.l + (label.ratio > 8 ? -0.05 : 0.05);
      return { fill, hover: oklchToRgb(hoverL, o.c, o.h), label: label.rgb };
    };
    const primary = solid(baseRgb);
    const secondary = solid(companions.secondary);
    const accent = solid(companions.accent);
    const extra = solid(companions.extra);
    const accentLch = rgbToOklch(companions.accent);
    const accentSoft = oklchToRgb(dark ? 0.3 : 0.95, Math.min(accentLch.c, dark ? 0.07 : 0.045), accentLch.h);
    const soft = oklchToRgb(dark ? 0.3 : 0.95, Math.min(base.c, dark ? 0.07 : 0.035), base.h);
    const primaryText = ensureContrast(baseRgb, [...planes, soft], 4.5);

    const roles = {
      background,
      surface,
      'surface-muted': muted,
      border,
      'border-strong': ensureContrast(gray(dark ? 0.5 : 0.65), planes, 3),
      text,
      'text-muted': ensureContrast(
        chosen.text ? mixRgb(chosen.text, background, 0.3) : gray(dark ? 0.74 : 0.5),
        planes,
        4.5
      ),
      primary: primary.fill,
      'primary-hover': primary.hover,
      'on-primary': primary.label,
      'primary-text': primaryText,
      'primary-soft': soft,
      'on-primary-soft': ensureContrast(oklchToRgb(dark ? 0.9 : 0.4, base.c * 0.6, base.h), [soft], 4.5),
      secondary: secondary.fill,
      'secondary-hover': secondary.hover,
      'on-secondary': secondary.label,
      accent: accent.fill,
      'accent-hover': accent.hover,
      'on-accent': accent.label,
      extra: extra.fill,
      'extra-hover': extra.hover,
      'on-extra': extra.label,
      'accent-text': ensureContrast(companions.accent, planes, 4.5),
      'accent-soft': accentSoft,
      'on-accent-soft': ensureContrast(
        oklchToRgb(dark ? 0.9 : 0.4, accentLch.c * 0.6, accentLch.h),
        [accentSoft],
        4.5
      ),
      ring: primaryText,
    };

    Object.entries(STATUS).forEach(([name, s]) => {
      const fill = oklchToRgb(dark ? s.dark : s.light, s.c, s.h);
      const softBg = oklchToRgb(dark ? 0.29 : 0.955, dark ? 0.06 : 0.04, s.h);
      roles[name] = fill;
      roles[`on-${name}`] = bestInk(fill).rgb;
      roles[`${name}-soft`] = softBg;
      roles[`on-${name}-soft`] = ensureContrast(oklchToRgb(dark ? 0.88 : 0.4, 0.1, s.h), [softBg], 4.5);
    });

    const hex = {};
    Object.entries(roles).forEach(([k, c]) => {
      hex[k] = rgbToHex(c.r, c.g, c.b);
    });
    return hex;
  }

  function checkTheme(theme) {
    return TEXT_PAIRS.map(([fg, bg]) => {
      const ratio = getContrastRatio(hexToRgb(theme[fg]), hexToRgb(theme[bg]));
      return { fg, bg, ratio, pass: ratio >= 4.5 };
    });
  }

  /**
   * Everything the page needs for a primary colour and one combination. `custom` holds the
   * user's own hexes: { secondary, accent, extra, light: { text, background }, dark: { … } }.
   */
  function generatePalette(hex, harmony = DEFAULT_HARMONY, turn = 0, custom = {}) {
    const rgb = hexToRgb(hex);
    const combo = combine(hex, harmony, turn);
    ROLES.slice(1).forEach((role, i) => {
      // A two-colour combination gains a third if the user picks their own accent.
      if (!custom[role] || i + 1 > combo.length || (role === 'extra' && !combo[3])) return;
      const own = hexToRgb(custom[role]);
      combo[i + 1] = { role, rgb: own, hex: custom[role], angle: wheelHue(own) - wheelHue(rgb), custom: true };
    });
    combo.forEach((c) => {
      c.scale = generateScale(c.rgb);
    });
    // Smaller combinations reuse their colours, so every role always has a value.
    const secondary = combo[1].rgb;
    const accent = (combo[2] || combo[1]).rgb;
    const companions = { secondary, accent, extra: (combo[3] || combo[1]).rgb };
    const theme = (mode) => {
      const { text, background } = custom[mode] || {};
      return generateTheme(rgb, companions, mode, {
        text: text ? hexToRgb(text) : null,
        background: background ? hexToRgb(background) : null,
      });
    };
    const { scale } = combo[0];
    return {
      harmony,
      base: {
        rgb,
        hex: rgbToHex(rgb.r, rgb.g, rgb.b),
        hsl: rgbToHsl(rgb.r, rgb.g, rgb.b),
        step: scale.find((s) => s.isBase).step,
      },
      combo,
      scale,
      ...generateMixes(rgb),
      themes: { light: theme('light'), dark: theme('dark') },
    };
  }

  global.ColorMath = {
    STEPS,
    HARMONIES,
    DEFAULT_HARMONY,
    combine,
    explore,
    wheelHue,
    hslToRgb,
    rgbToHsl,
    rgbToHslExact,
    rgbToHex,
    hexToRgb,
    rgbToOklch,
    getContrastRatio,
    evaluateWcag,
    bestInk,
    ensureContrast,
    checkTheme,
    generatePalette,
  };
})(window);
