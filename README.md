# HueForge

See your colours on a real website, then copy an accessible light and dark theme into your code. No dependencies and no build step.

## Features

- **The page is the preview**: a landing page, dashboard, online shop, mobile app or component set fills the window, with one toolbar over it.
- **Three colours**: choose a primary, and the secondary and accent are suggested to match until you set them yourself.
- **Lock and shuffle**: lock the colours you like and press space for new ideas.
- **Your own content**: add your logo, name, text, and heading and body fonts. The logo and text stay in your browser.
- **Accessible by default**: 35 theme roles each for light and dark, with the text pairs adjusted to meet WCAG AA (4.5:1).
- **Exact colours**: the hex you enter is kept, at the step of its 50–900 OKLCH scale that matches its lightness.
- **Contrast checker**: test any text and background pair. If it fails, you get the nearest colour that passes.
- **Undo, saved palettes and links**: a link reopens the same colours and fonts.
- **Export**: CSS variables, Tailwind v4, Tailwind v3, design tokens (DTCG) or JSON.

## Usage

Open `index.html` in a browser, or host the files on any static host.

## Tests

With Node 18 or later:

```bash
node --test
```
