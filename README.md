# Museum of Abandoned Tech Demos

A timeline of what Jens obsessed with at the time. Every project still runs, live, in the browser. A few made it out and are live sites.

Plain HTML/CSS/JS, no build step. Served by GitHub Pages from the `main` branch at https://techdemos.app (the domain is set in `CNAME`; DNS is at Cloudflare).

## Layout

- `index.html` – the museum's floor plan: live sites in the lobby, then a room per year (or per kind), with a small cube that cycles the colour themes. Rooms are laid out by `floorPlan` in `app.js`; a new year gets its own room by itself
- `project.html?p=<slug>` – one project running live in a frame, with stats, a note and, for some generative pieces, sliders
- `projects.json` – the list the pages read (title, category, date, blurb, stats, note, sliders); one project per block. The pages sort by `date` themselves
- `<slug>/` – one demo alone at `techdemos.app/<slug>`, for sharing, with a picture for link previews. Made by `python3 tools/links.py`: run it after adding, renaming or removing a demo
- `p/the-clearing/` – the playtest of the game The Clearing. One finished page, made by `scripts/site.mjs` in the game's own repository; do not edit it here
- `lastlight/` – sends old links on to `the-clearing/`, which had that name before. A demo that changes name also goes in `MOVED` in `app.js`
- `stats.html` – public stats: visits from the counter, and how the demos were made
- `privacy.html` – what is counted and what is not. Keep it true when the counter changes
- `assets/count.js` – the shared script for every project: visits, `track("step")`, and the coffee button. How to use it is at the top of the file
- `tools/counter.js` – the visit counter, a Cloudflare Worker (`techdemos-counter`, D1 database `techdemos-stats`, address `api.techdemos.app`). It keeps daily totals, one anonymous row per visit for projects that follow their steps, and never stores IP addresses. `tools/wrangler.jsonc` lets Cloudflare publish it when it changes on `main`: the Worker, Settings, Builds, Connect, this repository, root directory `tools`. Until that is connected, paste it in the dashboard
- `tools/analytics/` – Jens's private numbers page at `analytics.techdemos.app`, a Cloudflare Worker (`techdemos-analytics`) behind a Google sign-in. It only reads: all traffic and the steps from `techdemos-stats`, and the playtest of The Clearing from `clearing-playtest`. A project with `steps` in `projects.json` gets its own tab by itself. Cloudflare publishes it from `main` (Settings, Builds, root directory `tools/analytics`); `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `OWNER_EMAIL` are secrets in the dashboard, never in this repository. `node tools/analytics/test.mjs` checks who gets in
- `tools/work.py` – builds `assets/work.json` (commit dates per demo) from clones of the demos' repositories
- `p/<slug>/` – a snapshot copy of each project's browser files (the original repos are untouched)
- `thumbs/<slug>.webp` – 640×640 screenshots
- `assets/` – shared CSS (themes live at the top of `style.css`) and JS; `tweak.js` is the slider helper the pieces load

## Editing

- **Add a "why it stopped" note:** fill in `"note"` for a project in `projects.json`. Empty notes are hidden.
- **Show a project in several months on the timeline:** list the months it was worked on, `"months": ["2026-02", "2026-04"]`, in `projects.json`. Without it, the timeline uses the month of `date`.
- **A demo with its own loading screen:** add `"poster": false` in `projects.json`, so the thumbnail does not flash past before it.
- **Rename or re-describe:** edit `title` / `blurb` in `projects.json`.
- **Hide a project:** remove its entry from `projects.json`.
- **Give a piece more room:** `"wide": true` in `projects.json` puts it at full width with the details below. Use it for pieces with their own responsive layout, instead of `fit`, which scales the whole piece down.
- **Add a live site:** an entry with `"cat": "live"` and a `url` (no `p/` folder needed; the page frames the site itself). Add `repo` only if the source is public. Thumbnail goes in `thumbs/<slug>.webp` as usual.
- **Add sliders to a piece:** in its `index.html`, load `../../assets/tweak.js` before any other script. In the sketch, wrap a value in `P("name", value)`, computing the random value first so the seed still draws the same piece. Then list the slider in the project's `params` in `projects.json`: `{"k": "name", "label": "…", "min": …, "max": …, "step": …}` plus `"labels": [...]` for a choice such as a palette index. The page reloads the piece with `?seed=…&name=value`; redraw picks a new seed and keeps the values that were set.
- **After changing `style.css` or `app.js`:** raise the `?v=` number in `index.html` and `project.html`, so visitors do not get an old cached copy.
- **Follow what people do in a demo:** load `<script src="/assets/count.js" data-project="slug"></script>` in the demo, call `track("name")` where something happens, and list the names in the project's `steps` in `projects.json` (`[name, text on the stats page]`). `goals` are shares at the top: `[name, explanation, [any of these steps], optional step to count from]`. `track("preset:mud")` also counts `preset`.
- **The coffee button:** put the Ko-fi address in `COFFEE` in `assets/count.js`. Then every `<a data-coffee hidden>` shows, and `thank(element)` adds a small link after something nice happened.
- **A project on another address:** load `https://techdemos.app/assets/count.js` with `data-project="name"` there, and add its address to `SITES` in `tools/counter.js`.
- **Add a theme:** add a `[data-theme="name"]` block in `assets/style.css` and an entry in `THEMES` in `assets/app.js`.
- **Refresh a project after changing its repo:** copy its browser files into `p/<slug>/` again and retake the screenshot.

Run locally with any static server, e.g. `python3 -m http.server` and open http://localhost:8000.
