/**
 * Colour math, palette generation (Tints, Shades, Tones), and WCAG 2.1 contrast utilities.
 * Exposed on window.ColorMath so the app works both over HTTP and file:// without a bundler.
 */
(function (global) {
  'use strict';

  const STEP_LABELS = {
    9: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    10: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900],
    11: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950],
  };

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

  function rgbToHsl(r, g, b) {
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
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }

    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    return {
      h,
      s: Math.round(s * 100),
      l: Math.round(l * 100),
    };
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

  function buildSwatch(stepLabel, rgb, mixPercent, referenceTextRgb) {
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const whiteContrast = evaluateWcag(getContrastRatio(rgb, { r: 255, g: 255, b: 255 }));
    const blackContrast = evaluateWcag(getContrastRatio(rgb, { r: 15, g: 23, b: 42 }));
    const customContrast = referenceTextRgb
      ? evaluateWcag(getContrastRatio(rgb, referenceTextRgb))
      : null;

    // Best readable text color on this swatch
    const bestInk = whiteContrast.ratio >= blackContrast.ratio ? '#FFFFFF' : '#0F172A';

    return {
      step: stepLabel,
      rgb,
      hex,
      hsl,
      mixPercent: Math.round(mixPercent * 100),
      bestInk,
      contrastWhite: whiteContrast,
      contrastBlack: blackContrast,
      contrastCustom: customContrast,
    };
  }

  /**
   * Generates Tints (hue + white), Shades (hue + black), and Tones (hue + gray)
   * across 9, 10, or 11 steps.
   */
  function generatePalette(h, s, l, stepCount, referenceTextRgb) {
    const steps = STEP_LABELS[stepCount] || STEP_LABELS[11];
    const n = steps.length;
    const baseRgb = hslToRgb(h, s, l);
    const white = { r: 255, g: 255, b: 255 };
    const black = { r: 0, g: 0, b: 0 };
    const gray = { r: 128, g: 128, b: 128 };

    // Tints: from lightest (94% white) down to base colour (0% white)
    const tints = steps.map((label, idx) => {
      const t = idx / (n - 1);
      // Slight ease-out so light steps remain distinct
      const whiteWeight = 0.94 * Math.pow(1 - t, 1.12);
      const rgb = mixRgb(baseRgb, white, whiteWeight);
      return buildSwatch(label, rgb, whiteWeight, referenceTextRgb);
    });

    // Shades: from base colour (0% black) down to deepest shade (90% black)
    const shades = steps.map((label, idx) => {
      const t = idx / (n - 1);
      const blackWeight = 0.9 * Math.pow(t, 1.08);
      const rgb = mixRgb(baseRgb, black, blackWeight);
      return buildSwatch(label, rgb, blackWeight, referenceTextRgb);
    });

    // Tones: from pure base colour (0% gray) to muted neutral (92% gray)
    const tones = steps.map((label, idx) => {
      const t = idx / (n - 1);
      const grayWeight = 0.92 * t;
      const rgb = mixRgb(baseRgb, gray, grayWeight);
      return buildSwatch(label, rgb, grayWeight, referenceTextRgb);
    });

    return {
      base: {
        h,
        s,
        l,
        rgb: baseRgb,
        hex: rgbToHex(baseRgb.r, baseRgb.g, baseRgb.b),
      },
      steps,
      tints,
      shades,
      tones,
    };
  }

  global.ColorMath = {
    STEP_LABELS,
    hslToRgb,
    rgbToHsl,
    rgbToHex,
    hexToRgb,
    mixRgb,
    getRelativeLuminance,
    getContrastRatio,
    evaluateWcag,
    generatePalette,
  };
})(window);
