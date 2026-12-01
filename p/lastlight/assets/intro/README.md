# Intro stills

The intro (`src/intro.js`, `src/ui/intro.js`) shows these files when they exist. Until then, each page draws its own ink picture in code. Prompts are in `assets/PROMPTS.md`.

| File | Shown as |
|---|---|
| `01-power-cuts.webp` | Front page, 14 January: "Power cuts spread north" |
| `02-evacuation.webp` | Front page, 24 January: "Dark districts to be moved to lit zones" |
| `03-substation.webp` | Front page, 3 February: "Disconnections ordered from central control" |
| `04-last-bus.webp` | Front page, 6 February: "Last buses leave the northern districts" |
| `05-cabin-table.webp` | Full screen: the paper on the cabin table |
| `06-arrival.webp` | Full screen, optional: shown only if the file exists |

**In the game (2026-10-22):** all six stills from `game-art-current/` (the originals, not committed), converted to webp at their native 1672 × 941. They show the thaw, not snow, so the pages are now dated 3–24 March.

**Format:** 16:9, about 1920 × 1080, `.webp`, with no text in the picture. All six show full screen in colour, with the story lines set over the lower part. Keep that part of the picture calm enough for text.

**Testing:** `?intro=1` forces the intro, `?intro=0` turns it off.
