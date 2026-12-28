# HueForge

Pick a primary colour, find the colours that go with it, and see them together on real pages. No dependencies and no build step.

## Features

- **Five colours to set**: text, background, primary, secondary and accent, each with its own hex code. Click a colour to change it with the hue bar. Anything you haven't changed is matched to the primary. Text and background are separate for light and dark.
- **Eight combinations**: monochromatic, dual tone, contrast (complementary), analogous, split contrast, triad, square and rectangle (tetradic), shown on a colour wheel.
- **Live preview**: see the combination on a landing page, dashboard, online shop, mobile app or component set, in light and dark.
- **Hues, tints, shades and tones**: for each of your colours, plus a 50–900 scale with even steps in OKLCH. Your exact hex is always kept.
- **Light and dark theme roles**: background, surface, text, border, primary, secondary, accent, extra, success, warning, error and more. Matched text is adjusted to meet WCAG AA (4.5:1), and you get a warning with a fix if your own text colour is hard to read.
- **Your own content**: add your logo, name, headline, text and font to the preview. It stays in your browser.
- **Contrast checker**: test any text and background pair. If it fails, you get the nearest colour that passes.
- **Undo, saved palettes and links**: your work is stored in the browser, and a link reopens the same colours.
- **Export**: CSS variables, Tailwind v4, Tailwind v3, design tokens (DTCG) or JSON. Tints, shades and tones are optional.

## Usage

Open `index.html` in a browser, or host the files on any static host.

## Tests

With Node 18 or later:

```bash
node --test
```
