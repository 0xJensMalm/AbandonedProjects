# Abandoned Projects

A museum of half-built things. Every project still runs, live, in the browser.

Plain HTML/CSS/JS, no build step. Served by GitHub Pages from the `main` branch.

## Layout

- `index.html` – the museum: all projects as little windows, grouped by category, with a colour-theme picker
- `project.html?p=<slug>` – one project running live in a frame, with stats and a note
- `projects.json` – the list the pages read (title, category, date, blurb, stats, note)
- `p/<slug>/` – a snapshot copy of each project's browser files (the original repos are untouched)
- `thumbs/<slug>.webp` – 640×640 screenshots
- `assets/` – shared CSS (themes live at the top of `style.css`) and JS

## Editing

- **Add a "why it stopped" note:** fill in `"note"` for a project in `projects.json`. Empty notes are hidden.
- **Rename or re-describe:** edit `title` / `blurb` in `projects.json`.
- **Hide a project:** remove its entry from `projects.json`.
- **Add a theme:** add a `[data-theme="name"]` block in `assets/style.css` and an entry in `THEMES` in `assets/app.js`.
- **Refresh a project after changing its repo:** copy its browser files into `p/<slug>/` again and retake the screenshot.

Run locally with any static server, e.g. `python3 -m http.server` and open http://localhost:8000.
