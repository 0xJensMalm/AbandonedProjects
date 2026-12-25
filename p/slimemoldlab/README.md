# Slime Mold Lab

Five real slime mold species grow, feed, pulse and prune their vein networks on wood, agar, slate, mud, stone and maps. Place food, walls, gates and salt, cut veins, and watch the network find its routes. Build your own experiment, save it, and share it as a link.

Live: https://0xjensmalm.github.io/AbandonedProjects/project.html?p=slimemoldlab

Plain HTML, CSS and JavaScript with WebGL2. No build step: serve the folder (`python3 -m http.server`) and open it.

## Files

- `sim.js` – the engine, run in a Web Worker. Veins are the walls of an irregular foam. Threads creep along them, flow thickens the busy ones (after Tero et al. 2010), and idle ones wither
- `stages.js` – the preset stages
- `relief.js`, `kanto.js`, `norway.js` – the height of the ground, and the real maps of Tokyo and Norway
- `scans.js`, `scan-*` – photo-scanned surfaces: heights and pictures
- `boards.js` – saving and sharing your own experiments
- `gfx.js` – WebGL2 drawing: bench, food, slime
- `app.js` – the panel, tools, camera and live data
- `tests/` – `s.js` draws contact sheets of a stage, `lab.js` checks behaviour (new food, cuts, starvation, stone walls), `t.js` renders any moment and `u.js` clicks through the page with Playwright

## What is real and what is estimated

- Nuclei are estimated from a mean spacing of 6.63 µm (Gerber et al. 2022) times body volume. A plasmodium is one giant cell
- Energy is a model value, shown as a share of a full reserve
- Species traits are approximations chosen by eye and from general descriptions, not measured values

## Data

- Rail lines and coast: Natural Earth, public domain
- Heights around Tokyo: Terrain Tiles by Mapzen. SRTM and GMTED2010 courtesy of the U.S. Geological Survey, ETOPO1 by the U.S. National Oceanic and Atmospheric Administration
- Heights in Norway: Terrain Tiles by Mapzen, with data from Kartverket and from the Copernicus programme (EU-DEM, funded by the European Union)
- Surfaces and leaves: photo scans from Poly Haven and ambientCG, both CC0
