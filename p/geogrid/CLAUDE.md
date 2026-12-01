# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the project

No build step. Open `index.html` in a browser, or serve with any static file server:

```bash
python3 -m http.server 8080
# or
npx serve .
```

There are no tests, no package.json, and no npm dependencies.

## Architecture

GeoGrid is a vanilla JS generative art tool built on p5.js (loaded from CDN). The app runs in p5's global mode — `setup` and `draw` are assigned to `window` in `sketch.js`. All project files except `themes.js` use ES modules.

### Module responsibilities

| File | Role |
|---|---|
| `sketch.js` | Entry point. p5.js `setup`/`draw`, canvas sizing, wires modules together |
| `state.js` | Single mutable `state` object, seed generation, hash encode/decode, URL sync, favorites CRUD |
| `controls.js` | All DOM event handlers and UI wiring; receives callbacks from `sketch.js` via `initControls()` |
| `modes.js` | Pattern generation algorithms (`triangle`, `circle`) and cell rendering |
| `gallery.js` | Favorites gallery modal, mini preview rendering, cycle/load favorites |
| `export.js` | High-res PNG export via `html2canvas` (temporarily resizes DOM then restores) |
| `themes.js` | Color palette definitions; loaded as a regular `<script>` (not a module), exposes `window.THEME_LIST` and `window.THEMES_BY_ID` |

### Data flow

1. `state.js` holds all app state. Controls and other modules mutate it directly.
2. `sketch.js` calls `initControls({ generate, redraw, resize, exportFn })` — controls never call p5 directly, only these callbacks.
3. Pattern generation is **deterministic**: seed string → FNV-1a 32-bit hash → `p5.randomSeed()` → `random()` calls in `modes.js`.
4. Favorites are persisted to `localStorage` (`geogrid_favorites`), bootstrapped from `favorites.json` on first load.

### Hash/seed format

The URL parameter `?h=` encodes the full artwork state as:

```
{seed}-{themeIndex_b36}-{complexity_b36}-{aspectIndex_b36}-{bgIndex_b36}-{sigColorIndex_b36}-{mode}
```

- `seed`: 12-char alphanumeric token (DDMMYY + 6 random chars)
- `mode`: `t` = triangle, `c` = circle
- `sigColorIndex`: `a` = auto

`generateHash()` and `parseHash()` in `state.js` handle encoding/decoding.

### Adding a new drawing mode

1. Add an entry to `MODES` in `modes.js`
2. Add a `generate*Pattern()` function and a `draw*Cell()` function in `modes.js`
3. Wire into `generatePatternForMode()` and `drawCellForMode()`
4. Add a button in `index.html` and handle it in `setupModeButtons()` in `controls.js`
5. Update hash encode/decode in `state.js` if the mode character mapping changes

### Adding a new color theme

Add an object to `window.THEME_LIST` in `themes.js`. Each theme needs `id`, `name`, and `colors` (array of 5 hex strings). The background and signature palettes are derived from theme colors — `getBackgroundPalette()` prepends `#000000` to the theme colors.
