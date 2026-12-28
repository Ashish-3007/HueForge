# HueForge

Turn one brand colour into an accessible light and dark theme, ready to paste into your code. No dependencies and no build step.

## Features

- **One 50–900 scale**: steps are evenly spaced in OKLCH. Your exact hex is kept, at the step that matches its lightness.
- **Light and dark theme roles**: background, surface, text, border, primary, success, warning, error and more. Text pairs are adjusted to meet WCAG AA (4.5:1).
- **Live preview**: see the theme on a landing page, dashboard, online shop, mobile app or component set, in light and dark.
- **Your own content**: add your logo, name, headline, text and font to the preview. It stays in your browser.
- **Contrast checker**: test any text and background pair. If it fails, you get the nearest colour that passes.
- **Undo, saved palettes and links**: your work is stored in the browser, and a link reopens the same palette.
- **Export**: CSS variables, Tailwind v4, Tailwind v3, design tokens (DTCG) or JSON. Tints, shades and tones are optional.

## Usage

Open `index.html` in a browser, or host the files on any static host.

## Tests

With Node 18 or later:

```bash
node --test
```
