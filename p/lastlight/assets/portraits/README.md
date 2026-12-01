# Portraits

The dialogue box (`src/portraits.js`) shows these files when they exist. Otherwise it draws a flat ink bust, or the radio set, in code. Prompts are in `assets/PROMPTS.md`.

`elias.webp`, `radio.webp`, `radio-signal.webp`, `sigrid.webp`, `boy.webp`, `greycoat.webp`, `dogman.webp`, `ragnhild.webp`, and from 2026-10-30 `nils.webp` (for the tinker, not in the game yet), `drifter.webp`, `watchers.webp` (mirrored, like Elias and Sigrid).

**In the game (2026-10-22):** the 8 portraits from `game-art-current/` (the originals, not committed), converted to 720 × 720 webp with transparency kept. Elias and Sigrid were painted turned a little to the right, so the box mirrors them (`FLIP` in `src/portraits.js`). Still to make: `nils`, `tor`.

**Format:** square, 1024 × 1024 or larger, `.webp` with a transparent background. A bust from mid-chest up, facing **left**, cut off at the bottom edge, lit from the upper left.
