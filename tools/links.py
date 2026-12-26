"""Makes a page for every demo at techdemos.app/<slug>/: the demo alone, with a title and picture for link previews.
Run it after adding, renaming or removing a demo:  python3 tools/links.py  (needs Pillow)"""
import hashlib, html, json, os, shutil
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = "<!-- made by tools/links.py -->"
PAGE = """<!doctype html>
{mark}
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{blurb}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{blurb}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://techdemos.app/{slug}">
<meta property="og:image" content="https://techdemos.app/{slug}/preview.jpg{version}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="https://techdemos.app/{slug}">
{style}
<script src="/assets/count.js?v=1"></script>
<script src="/assets/solo.js?v=1"></script>
</head>
<body>
<iframe id="frame" allow="fullscreen; autoplay; clipboard-write"></iframe>
{poster}<script>solo({data});</script>
</body>
</html>
"""
STYLE = """<style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #111; }
iframe { position: fixed; left: 0; top: 0; width: 100%; height: 100%; border: 0; background: #fff; transform-origin: 0 0; }
#poster { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #111; transition: opacity .3s; pointer-events: none; }
.ready #poster { opacity: 0; }
</style>"""

projects = [p for p in json.load(open(ROOT + "/projects.json")) if not p.get("url")]
slugs = {p["slug"] for p in projects}
for name in os.listdir(ROOT):  # pages of demos that are gone
    page = f"{ROOT}/{name}/index.html"
    if name not in slugs and name != "p" and os.path.isfile(page) and MARK in open(page).read(200):
        shutil.rmtree(f"{ROOT}/{name}")
for p in projects:
    folder = f"{ROOT}/{p['slug']}"
    os.makedirs(folder, exist_ok=True)
    # A demo can bring its own wide picture, p/<slug>/preview.jpg (1200 x 630).
    own = f"{ROOT}/p/{p['slug']}/preview.jpg"
    if os.path.isfile(own):
        shutil.copyfile(own, folder + "/preview.jpg")
    else:
        # Link previews are wide: the square picture in the middle, on a blurred copy of itself.
        pic = Image.open(f"{ROOT}/thumbs/{p['slug']}.webp").convert("RGB")
        wide = pic.resize((24, 24)).resize((1200, 1200), Image.BICUBIC).crop((0, 285, 1200, 915)).point(lambda v: v * 0.6)
        wide.paste(pic.resize((630, 630), Image.LANCZOS), (285, 0))
        wide.save(folder + "/preview.jpg", quality=80)
    # An own picture carries its mark in the address, so that apps which remember link previews fetch a changed picture again.
    version = "?v=" + hashlib.md5(open(folder + "/preview.jpg", "rb").read()).hexdigest()[:8] if os.path.isfile(own) else ""
    # "poster": false is for a demo with its own loading screen: no thumbnail flashes past before it.
    poster = "" if p.get("poster") is False else f'<img id="poster" src="/thumbs/{p["slug"]}.webp" alt="">\n'
    data = json.dumps({k: p[k] for k in ("slug", "title", "entry", "fit", "startKey") if k in p}, ensure_ascii=False).replace("</", "<\\/")
    open(folder + "/index.html", "w").write(PAGE.format(mark=MARK, style=STYLE if poster else STYLE.replace("background: #fff", "background: #171310"), data=data, version=version, poster=poster, slug=p["slug"], title=html.escape(p["title"]), blurb=html.escape(p["blurb"])))
print(len(projects), "pages")
