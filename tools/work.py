"""Builds assets/work.json: when the demos were worked on, from git history. Only dates and counts leave the repos.

  python3 tools/work.py <folder with clones>

The folder holds bare or normal clones of the demos' own repositories, named like the repository in lower case.
Demos made in this repository are read from here. A demo with no history counts as one day, its "date"."""
import collections, datetime, json, os, subprocess, sys
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLONES = sys.argv[1]
OSLO = ZoneInfo("Europe/Oslo")
PRIVATE = {"the-clearing": "LastLightV2", "simfactory": "SimFactory", "particlesoup": "ParticleSoup", "daylight": "Daylight", "greatoilpaintings": "GreatOilPaintings", "dailyfungi": "DailyFungi", "puzzlefactory": "PuzzleFactory", "particlesandbox": "ParticleSandbox", "leafcutter": "LeafCutterSimulator", "roguelite": "Roguelite", "mining-tycoon-2026": "Mining-Tycoon-Summer-2026", "nordavind": "Nordavind", "zorbchain": "zorbchain"}
ARCHIVED = "2026-12-02"  # the day all the old folders were put on GitHub at once: not work on the demos
ROBOTS = ("nettsiden",)  # edits saved from a site's own admin page

projects = json.load(open(ROOT + "/projects.json"))
slugs = {p["slug"] for p in projects}
commits = []  # (local datetime, slug)

def git(folder, *args):
    return subprocess.run(["git", "-C", folder, *args], capture_output=True, text=True).stdout

for p in projects:
    repo = p.get("repo") or PRIVATE.get(p["slug"])
    if not repo or not os.path.isdir(f"{CLONES}/{repo.lower()}"):
        continue
    for line in git(f"{CLONES}/{repo.lower()}", "log", "--no-merges", "--format=%aI|%an", "HEAD").splitlines():
        when, who = line.split("|", 1)
        if not when.startswith(ARCHIVED) and not any(r in who for r in ROBOTS):
            commits.append((datetime.datetime.fromisoformat(when).astimezone(OSLO), p["slug"]))
# This repository: a commit counts for the demos it touches, unless it touches many (site-wide changes).
for block in git(ROOT, "log", "--no-merges", "--name-only", "--format=@%aI", "--", "p").split("@")[1:]:
    when, *files = block.split("\n")
    touched = {f.split("/")[1] for f in files if f.startswith("p/")} & slugs
    if len(touched) <= 2:
        commits += [(datetime.datetime.fromisoformat(when).astimezone(OSLO), s) for s in touched]

hours, weekdays, days = [0] * 24, [0] * 7, collections.defaultdict(collections.Counter)
for when, slug in commits:
    hours[when.hour] += 1
    weekdays[when.weekday()] += 1
    days[when.date().isoformat()][slug] += 1
known = {s for _, s in commits}
for p in projects:
    if p["slug"] not in known and p.get("date"):
        days[p["date"]][p["slug"]] += 1

json.dump({"commits": len(commits), "hours": hours, "weekdays": weekdays,
           "days": {d: dict(days[d]) for d in sorted(days)}}, open(ROOT + "/assets/work.json", "w"), separators=(",", ":"))
print(len(commits), "commits,", len(days), "days,", hours, weekdays)
