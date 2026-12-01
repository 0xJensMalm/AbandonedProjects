# Icons

Painted icons, one transparent square `.webp` per game id. The interface shows them once they have loaded (`preloadIcons` in `src/itemart.js`, called at the start of `src/main.js`). When a file is missing, the icon drawn in code is shown instead. Things lying in the world are always drawn in code.

| Folder | What | Size | Shown in |
|---|---|---|---|
| `items/<item id>.webp` | every item in `src/items.js` | 128 px | inventory grids, clothing slots, item info, trade, trips, the materials in the top bar |
| `objects/<type>.webp` | every type in `src/types.js` | 192 px | the build shelf, the info panel's picture (people keep their portraits) |

**Source:** two sheets with labels (2026-10-22), kept in `assets/game-art-current/icons/` (not committed). They were cut with `scripts/cut-icons.py`, which needs Pillow, NumPy and SciPy (a throwaway venv is fine):

```
python3 scripts/cut-icons.py assets/game-art-current/icons/4246e6a6-981f-4a89-8c89-d6354c6bfbeb.png assets/icons/objects 192 objects
python3 scripts/cut-icons.py assets/game-art-current/icons/75ae4b9f-61bf-4f0d-9bf9-6a068a1fc357.png assets/icons/items 128 items
```

**A new item or object:** draw its fallback in code as before. Add a painted icon if you have one: one picture on a plain light background, then cut it, or save it as a transparent square webp named after its id.
