# Slime Mold Lab: notes for agents

An interactive lab where five real slime mold species grow vein networks on wood, agar, slate, mud, stone and maps. Plain HTML, CSS and JavaScript with WebGL2. No build step and no dependencies.

Public page: https://techdemos.app/project.html?p=slimemoldlab. Link to share, full screen: https://techdemos.app/slimemoldlab

## What the owner wants

- Realism first, in looks and in behaviour. The goal is a real plasmodium: a closed polygon mesh behind a lobed front, a few thick trunks, small veins that visibly become big ones. Parallel strands ("spaghetti") and blobs that pulse in and out are failures.
- Emergent behaviour: small changes should lead to surprising results.
- Glossy, lit, wet-looking graphics. Species must be easy to tell apart.
- Works on phones.
- The panel must explain itself: what each slider does, which live number it moves, what the circulation view shows.
- No lamp or light tool. The owner called it scope creep.
- The fine nets are the beauty, not the large veins (his words). Trunks stay slim, the net stays dense and clearly visible, and the slime is clear enough to see the ground through. If a mature colony turns into tubes, it has failed.
- Slime must sit in the terrain, not look like an overlay.
- Judge every visual change by looking at rendered pictures. A good number does not mean a good picture.

## Files

| File | Job |
|---|---|
| `sim.js` | The engine: `SPECIES`, `foam()`, `class Lab`, `class Flow` (circulation), and `class Host`, which answers messages in a Web Worker. Also loads in Node for tests |
| `stages.js` | `STAGES`: each returns `{mask, foods, salt, stones, start, fill, warm, p}`. `GROUNDS`: the surfaces of Build mode, with name, material, mask and `p.ground` (growth speed there). `GROUND_OF`: stage to surface |
| `relief.js` | `RELIEF`: height of the ground per surface, about -1 (damp crack) to 1 (dry ridge), read from the scans and maps |
| `scans.js` | `SCANS`: heights of the scanned surfaces and the outlines of the leaves. Made by `tests/bake.py`, never by hand |
| `scan-*.jpg`, `scan-leaves.webp` | The scanned surfaces as you see them, light included, and sixteen cut-out leaves |
| `kanto.js` | `KANTO`: heights, rail lines and 36 stations around Tokyo, in bench mm. Made once from Natural Earth and Mapzen terrain tiles |
| `norway.js` | `NORWAY`: the same for 41 Norwegian towns, Kristiansand to Bodø, lying along the bench with north to the right. 1 mm is 5.1 km |
| `boards.js` | `Boards`: the user's own experiments. Checks, saves on the device, packs into links |
| `gfx.js` | `class GFX`: bench, food, and slime drawing. All shaders are here |
| `film.js` | `Film`: the memory of a run for the time-lapse, packed small, and which film formats the browser can write |
| `app.js` | Panel, tools, camera, touch, live data, main loop |
| `index.html` | Markup and styles |
| `stage-*.jpg`, `ground-*.jpg` | Stage pictures cropped from real runs, and empty surfaces (made by `tests/u.js grounds`) |
| `preview.jpg` | Picture for shared links (1200 × 630): the agar dish, about 70% filled, as the owner asked. `tools/links.py` copies it to `techdemos.app/slimemoldlab`, the short link to share, and the museum's `project.html` uses it too |
| `readout.js` | `Readout`: the console of the live data: traces, heat map, clock |
| `intro.js` | The first visit (`I`, `intro`, `bait`, `stage`, `reveal`), camera flights (`fly`) and the cards that explain (`SAY`, `say`, `okay`) |
| `grown.js`, `grown-small.js` | The opening dish, already grown 900 steps, for large and small screens. Made by `tests/grow.js`: **rerun it after any change to the engine or the `culture` stage** |
| `kind-*.jpg` | One real picture per species for the picker in the bottom menu |
| `tests/` | See "Testing" |

## Units

One unit is 1 mm. The bench is 220 × 131.6. One step is about 25 s. Normal speed is 60 steps a second, timed by the clock, so a 120 Hz screen does not run twice as fast.

## Engine (`sim.js`)

The ground is a foam: walls and corners of Voronoi cells `CELLS` (1.3) mm wide, 1.6 on phones (`cell`). Tuning was done at 1.7, so counts are scaled by `fine` (how many more corners there are) and per-corner steps by `hop`. Use them for any new number that counts corners. The foam is stretched by a few smooth waves, so some patches have fine cells and others coarse. `rich` marks ground the slime likes or dislikes, which gives bare gaps and dense patches. Every corner has at most three neighbours; walls that would make a fourth are left out, or they would never be cleaned up. A corner belongs to one species (`own`) or none; a wall carries a tube of strength `D`.

Each `step()`:

1. **Smell** (`chem`): oat/leaf, mushroom and salt fields spread over the mesh. Food being eaten stops smelling, so the front looks for the next meal.
2. **Growth**: corners with activity `act` push threads along free walls. New threads link to one parent only. Cross-links between fresh threads close later, which makes the cells.
   The rim never advances everywhere at once. `surge` is a slowly drifting field of waves 15 to 45 mm long: where it is high the rim pushes ahead, where it is low it rests (`urge`, contrast `p.wild`, scaled by `lobes`). Smell halves the effect and a meal within reach ignores it. Without it the body grows in rings, like tree rings, which the owner disliked. To check, colour each corner by the step it was first reached: the bands must be uneven.
3. **Feeding**: see below. A new meal wakes only the side facing onwards, so a new fan starts there and not a ring. The beat of the veins (`th`) is kept slow and weak on purpose: a strong one made whole blobs throb.
4. **Flow** (`parts`, `flow`): each joined piece is numbered and its inflow and outflow are balanced, then pressure is solved by conjugate gradient, warm-started. Meals feed the rim. Every meal also keeps one steady line to the `heart` of the body (the starting blob, or the most central meal), and a few pairs trade.
5. **Tubes**: flow thickens a wall (after Tero et al. 2010), idleness thins it. The strongest tube in a patch takes flow from its neighbours (`strong`, `rival`). This, with the steady lines to the heart, is what makes one fat trunk per meal among hair-thin veins.
6. **Coarsening**: where a patch is denser than its goal, idle walls die and cells merge. Only a wall that is part of a small closed cell may go (`loop`), so merging never cuts the body. Truly idle walls on large rings may still snap now and then (`snap`). The goal falls with age towards `mesh`.
7. **Clean-up**: dead ends retract and scraps cut off from the body dry up.

A colony with no meals left gets `hungry`: it gives up old ground, searches harder and moves. A starved one shrinks to a small resting body that wakes when food is near.

### Blockers

`blk` counts how many things cover a corner; `open` is the ground that is left. `block(nodes, ±1)` adds or removes one, so overlapping blockers are safe. `wall(x0,y0,x1,y1,gate,shut)` makes a wall or gate, `toggle(i)` opens or shuts a gate. `props()` sends stones, walls and gates in `salts` with kind 4, 6 (wall), 7 (gate shut) and 8 (gate open).

### Host: build, live, undo

`make` is either `{stage, who, seed}` or `{board, seed, build}`. With `build` nothing grows and the Host keeps `items`, the list that becomes the board; `edit` handles tools there. An act batch marked with `mark` first stores a snapshot (`keep`, at most 10, arrays in `FIXED` are shared and not copied). `undo` puts the last one back, so in Live mode it also turns the clock back to that moment. A stroke is one mark.

### Relief

`rel` holds the height at each corner (`Lab` option `relief`, a name in `RELIEF`). `hold()` turns it into growth liking (`rich`) and tube strength (`qual`), scaled by the slider `grip`. Threads creep faster in low ground and tubes there last longer. Slope counts too: climbing slows a thread, going down speeds it up a little, and steep tubes are weaker, so veins run along valleys and cross ridges low. `settle` finds where each corner's thread comes to rest, a little downhill (`rx`, `ry`). Sheets last longer in hollows and thin out on ridges. The cracks in the picture come from the same scan, so never paint a crack in the picture alone. Keep a surface's average near 0, or growth slows everywhere.

Surfaces: `trunk`, `log`, `bark`, `mud`, `stones`, `slate`, `rings`, and the maps `map` (Tokyo) and `norway`.

### Scanned surfaces

The owner found drawn surfaces too stylized and wants photo realism, except for the maps and the dishes. So every other surface is a CC0 photo scan. `python3 tests/bake.py <folder with scans> <out>` makes both files of a surface from the same scan: the picture, lit from the upper left with shadows and dampness from its height and normal map, and the heights in `scans.js`. So what you see is what the slime feels.

- Scans (2K JPG). Poly Haven: jolcham_oak_bark_01 (trunk, log), bark_brown_02, mud_cracked_dry_03, mossy_cobblestone, dark_rock (slate), oak_wood_planks (board, no heights). ambientCG: TreeEnd002 (rings), LeafSet030 (leaves). `quant.json` goes in the same folder.
- `quant.json` is the spread of heights the engine was tuned on. New heights are matched to it by rank, so a new scan keeps the growth speed. Slate has the same spread at 45%.
- The picture reaches 36 mm past the bench on every side. That number is also in `gfx.js` (`BENCH`, `COPY`).
- TreeEnd002 has only estimated heights and no drying cracks. The cracks are drawn by `bake.py`. Height 0 means off the slice, so cracks must stay above it (they once became walls).
- To add a surface: a line in `bake.py`, an entry in `GROUNDS` with `photo` and `relief`, its name in `RELIEF`.
- A leaf's angle also picks which of the sixteen it is, in `PROP` and in `leafy()` alike.
- Mushrooms, oats and crumbs are still drawn by shader. Prompts for pictures of them are in /surfaces/image-prompts.md in the project files.

Basis: on 3D terrain Physarum mostly went around high ground and crossed at the lowest place (Adamatzky, arXiv 1305.0300). The authors suggest gravity and drier heights as the reason. Following fine cracks is our extension of that, not a measured result.

### Railways

`RELIEF.MAPS` names the maps that have rail lines; both use the same scoring and panel. A map gives `RAILS`, `TOWNS` (`[name, x, y, label side, no railway]`), `km` per mm and `credit`. Norway has 40 oats and a blob at Oslo; five towns have no railway and do not count in the hull. It needs about 9000 steps to reach Bodø (engine run, seed 0: 73% matched, 50% for luck).

Tokyo: 35 oats and a blob at Tokyo, 36 towns as in Tero et al. 2010, all on real stations. The slime never gets the rail lines, only heights. `rail()` scores it: share of the railway (inside the hull of the towns, double tracks once) with a main vein (radius over `MAIN`) within 3 mm, which is 5 km. `luck` is the share of all land that close to a main vein, which is what veins laid at random would score. Always show both. 1 mm is 1.67 km.

### Food

Kinds: 0 oat, 1 mushroom (the engine still knows it, but the owner took it out of the tools and presets for now, and `Boards.clean` turns it into an oat), 2 the starting blob (invisible), 5 leaf, 9 bread (liked as oats are). In drawing, 3 is salt and 4 is stone.

A meal is made of crumbs 1/3 mm wide (`plate`). `eat` removes crumbs that slime touches, fastest where an edge is already open. `bite` holds the eaten amount for the whole bench (660 × 395 bytes) and goes to the drawing as a texture. Energy comes only from what was eaten. `skin` is the slime that creeps over a meal and engulfs it: small blobs that start where the slime touches, spread to their neighbours, bulge with the food under them and sink as it is eaten. Eaten oats leave husk; eaten leaves leave a skeleton (`done`).

### Numbers that matter

- `gamma` about 1.3 and trade about .42: lower gamma or more trade gives parallel bundles.
- `wide`: tube radius from strength. Its low power keeps trunks slim and hair veins visible. `MAIN` is set to the same strength as before, so railway scores stay comparable.
- Slider `mesh` ("Net or trunks") also sets how fast old web goes and how thick trunks get.
- `mesh` and `tau`: how fine the lasting web is, and how fast it coarsens.
- `body`: size limit. `branch`, `lobes`: shape of the front. `fan`, `sheet`: how much sheet it makes and how long it lasts.
- Stage `p` overrides: `trade`, `its` (solver rounds), `keep` (upkeep), `mesh`, `gamma` (added), `eat` (eating speed). `rival`, `rim` (share of flow drawn by the front) and `snap` also exist. The maze needs `mesh:0`, extra gamma, strong trade, almost no rim flow, high snap, low upkeep and slow eating, or it starves or never lets go of the long ways round.

### Circulation (`Flow`)

A second, slow clock: 20 real seconds per second at Normal, while growth still takes one step per 25 s. Walls squeeze in one wave that spans the body and repeats every 120 s (Alim et al. 2013, PMC3746869). Pressure is linear in the squeeze, so `set` solves two halves of the beat plus the steady flow once, and each frame only mixes them. Dye is carried with an implicit upwind step that cannot blow up. Meals are sorted into at most 8 groups by closeness (`sort`, `HUES`), one dye and one colour per group, so a colour never means two things. `look` switches dye, specks and pulse on and off. `tell` gives the legend shares (`fed`), and the points the first-time labels sit on (`marks`). `bits` are specks that follow the current. Peak speeds come out near 1 mm/s without tuning. The page calls the view simplified; keep it so.

### Traps

- An unbalanced or stale piece makes pressure run away. Call `parts` before `flow` after any change to the web.

- Trading pairs must keep one direction for about 24 steps, or the pressure never settles and paths break.
- Never remove the largest piece of a body in the clean-up, or starved colonies die out.
- Walls inside a living oat or mushroom must not be pruned, or paths break inside the meal.
- `stats` refreshes by steps passed, not on multiples, because fast speeds skip numbers.

## Page (`app.js`)

- `S` is the whole state. `boot()` starts the worker from it, `ui()` syncs buttons, `data()` the numbers, `say()` the card that explains.
- `S.mode` is `build` or `live`. `S.board` is set when the experiment is the user's own; Start over keeps it.
- Tools are groups (`TOOLS`) with an option strip above them (`strip`): food kind and size, species, blocker kind.
- `DIAL` holds each slider's explanation and the live number shown under it.
- Boards are `{v, n, g, s, p, i}`: name, surface, seed, sliders, items. Links are `#b=` plus deflated JSON. **A link is untrusted input**: everything goes through `Boards.clean`, and names are only ever set as text.
- Build opens on an empty board with the surface of the current preset (`Boards.blank`), never with its food, slime or stones.
- Scripts carry `?v=` in `index.html`, and so does the worker in `app.js`. Raise all of them together at each release, or returning visitors mix old and new files.
- Saved boards live in `localStorage` under `slime-boards`. The private artifact cannot make useful links to itself, so links made there point to the public page.

### First visit, cards and panel

- The lab opens on `culture`, restored from `grown*.js` by `Host.grown()`. If that fails it grows a young dish instead.
- The first visit, as the owner wants it (`I.step`): `wake`, the dish stands still under a card that says what this is and asks for an oat; `fed`, time runs until the slime has the oat; `zoom`, the camera goes there; `flow`, circulation with the card "Food becomes energy"; its button leads back to the whole lab (`reveal`), and ten seconds later comes a card on zooming and moving. `localStorage['slime-opening-2']` ends it for good. Give the flag a new number when the opening changes, or everyone who saw the old one misses the new. Shared links skip it. "Show the intro" in the menu starts it again.
- There is one card, `#say`, with one text per moment in `SAY`. Circulation always shows the same card as the first visit, and nothing else that teaches. Build has its own card, once (`slime-build`).
- No step may cover the ring that asks for the oat (`BAIT`).
- Presets and surfaces show three rows and scroll. While "Adjust DNA" is open on a screen lower than 1000 px they shrink to one row, so the live data stays in view. The panel must fit 1366 × 680 without scrolling, open or closed.
- Species are chosen only in the bottom menu (tool Slime). "Grow it here" restarts the stage with that species.
- Live data is one console (`#con`, monospace, `readout.js`): energy, net per hour, seekers and area as traces on one time axis, a heat map of seekers in 24 directions over time (`seek` from `stats()`), and a log. Pointing at the plots reads all of them at that moment. `note()` writes a log line, `watch()` finds events in the numbers, `DID` names what the user does. The owner turned down needle dials, number wheels, a paper strip and a radar scope: do not bring them back. `grown*.js` carries the history of the opening dish (`past`). On low screens the log shrinks first.

### Tracking and coffee

- The page loads `/assets/count.js`, the museum's shared script (how to use it is at its top). `did('step')` in `app.js` notes that a visitor did something; each step counts once per visit. The names and their texts for the stats page are `steps` and `goals` of this project in `projects.json`: a new `did` needs a line there.
- The private artifact and local copies don't have the script. There `window.track` is the railway box (`id="track"`), so always call `did`, never `window.track`.
- Never send what people type, such as the name of an experiment. `privacy.html` in the museum says what is noted; keep it true.
- The coffee button is the last line of the "…" menu, and `thank` adds a small coffee link once per visit after a shared link or a saved film. Keep it that quiet.

### Time-lapse

- `got()` hands every live picture to `film.add`. It keeps one every `every` steps. When there are 300, or the memory limit is reached (90 MB, 30 MB on phones), every other one goes and the gap doubles. Going back with undo drops the later ones; `boot()` clears all.
- The lab hands its buffers back to the worker, so `Film` must copy what it keeps.
- `reel(on)` opens and closes it, `moment(dt)` picks the picture to draw, `F` is its state. While it is open the lab waits, and tools only move the picture.
- `shoot()` records the canvas as it plays (`captureStream` and `MediaRecorder`): mp4 where the browser can, else webm. The canvas must not change size meanwhile, so `size()` waits, and the hint line under the bar keeps its height.

## Drawing (`gfx.js`)

Bench: baked once per stage into one texture (`BENCH`). Materials: 0 board, 1 light agar dish, 2 maze, 3 map, 5 any other photographed ground, 6 dark agar dish. A stage with a `photo` waits for it and keeps the old bench until it is here. Its cost does not matter per frame.

Per frame: copy bench → food and stones (`PROP`) → slime as capsules blended by maximum into a height field, one channel per species (`CAP`) → blur → light it (`LOOK`). In the circulation view the bench is dimmed (`DIM`) and tubes, dye and specks are drawn straight on top (`FLOW`), brightest wins.

- `ground()` uploads the height of a map, `photo()` and `upload()` load the pictures, `print()` draws rail lines, town names and handwriting (`TEXT` in `app.js`) to a texture once: red rail bed, green dashes, blue writing. Writing can follow an arc. It is chalk on slate and pen on dishes, and is printed again when the Caveat font has loaded. The rail switch re-bakes the bench, and `OVER` lays the lines on top.
- `feel()` uploads the ground as the slime feels it, with its average over 2 mm. `LOOK` uses it to fill hollows, thin the slime over ridges, tilt its surface with the ground, and put it in the shadow of ridges.
- Thin veins use `THIN` and thick ones `DEEP`, mixed by height: lemon to orange.
- The mesh must never look like a honeycomb. `LOOK` reads the heights through a small wobble (`v`) and fills the corners where strands meet (`web`), and `foam()` in `sim.js` scatters its points widely.
- The wet film is a second normal (`nw`) with fine wrinkles, which breaks the light into small glints. Wrinkles smaller than a pixel are left out (`f1`, `f2`), or the picture flickers.
- Dog vomit slime (species 2) is a froth of soft knobs (`froth`). Hard bubble edges looked like cracked tiles.
- Don't lay a full-width opaque toolbar over the canvas. Chrome then left a blank strip at the top.
- Resolution drops by itself when frames are slow (`Q` in `app.js`).

## Facts and estimates

Keep these honest in the interface.

- A plasmodium is one cell. "Cells" is always 1; nuclei are estimated from a mean spacing of 6.63 µm (Gerber et al. 2022, PMC8865844) times body volume.
- Energy is a model value shown as a share of a full reserve. No source gave absolute figures.
- Species traits are approximations, and the red of *Physarum roseum* is unconfirmed.
- Time is scaled: the front moves about 7 mm an hour.

## Testing

Run from anywhere with Node. `t.js` and `u.js` need Playwright and Chrome, and write to `$OUT` (default `/tmp`). `s.js` writes to the current folder and needs ImageMagick.

- `node tests/s.js <stage> <species|-> 2000,6000`: pictures and numbers without a browser. Start here.
- `node tests/iso.js <out> <stage>:<seed>:<steps> …`: when each spot was first reached, as coloured bands.
- `node tests/lab.js <species> a|b|c`: new food and healed cuts; starving and waking; stone walls and clearing.
- `node tests/t.js shot <stage>:<steps>:<species>:<zoom>:<x>:<y> …`: real rendering at any moment.
- `node tests/t.js flow <stage>:<steps>:<seconds> 1440 900 x.png [group]`: the circulation view.
- `node tests/u.js <mode>`: clicks through the page. `build` (tools, walls, gates, undo), `share` (save, reload, link, delete), `bad` (damaged links), `live`, `live2`, `circ [W H]`, `map [W H]`, `touch W H`, `film [W H]` (scrub, save, file plays), `look W H file [build]`. Each reports overlaps, sideways scrolling and small buttons.

- `node tests/first.js W H tap|button|skip`: a first visit, every card (prints OVERLAP if one covers something; over the tools on a phone is fine), and coming back.
- `node tests/grow.js`: makes `grown.js` and `grown-small.js`.

Before a release: `first.js` at 1440 790, 390 844 and 844 390, every stage by picture, all five species through `lab.js … b`, species 0 through `a` and `c`, every `u.js` mode, and `touch` at 390 844 and 844 390.

## Releasing

There is no separate GitHub repository. The owner wants each stable version uploaded to Abandoned Projects.

1. Copy the site files and this file to `p/slimemoldlab/` in `0xJensMalm/AbandonedProjects`. Leave `tests/` out.
2. Update `lines` and `files` in its `projects.json`. If the look changed, also remake **both** pictures: `thumbs/slimemoldlab.webp` (640 × 640, the museum card) and `preview.jpg` here (1200 × 630, link previews; its `?v=` in `index.html` and in `project.html` of the museum follows `slimemoldlab/index.html`). The entry has `"poster": false`, so that no thumbnail flashes past before the loading sign.
3. Run `python3 tools/links.py` there, which remakes the page and preview at `techdemos.app/slimemoldlab`. Commit to `main`. GitHub Pages serves it in about a minute. Open the live page and check it.
4. Update the private artifact and the shared project copy with the same files.
