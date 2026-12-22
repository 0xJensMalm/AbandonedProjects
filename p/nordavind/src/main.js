import { advanceSwell } from "./presentation.js";
// Application composition, DOM presentation and input. The model owns voyage rules.
import {
  createGameState,
  chartMiles,
  portAt,
  vesselMapPoint,
  planPassage,
  remainingMiles,
  clamp,
  weatherAt,
  groundAt,
  atPort,
  selectedLine,
  lineGround,
  setCourse,
  advanceVoyage,
  advanceApproach,
  applySwellImpact,
  canTakeStation,
  takeStation,
  daylightAt,
  calendarText,
  speciesOf,
  rollCatch,
  catchTotals,
  lineWorkReason,
  startLineWork,
  startWait,
  advanceFishing,
  sellCatch,
  fuelRate,
  catchQuality,
  departureReason,
  resolveRecovery,
  acknowledgeRecovery,
  serviceQuote,
  serviceBoat,
  passagePlan,
  passageAdvice,
} from "./model.js";
import {
  PORT,
  PORTS,
  GROUNDS,
  WAYPOINTS,
  ROUTE,
  WEATHER,
  FISHING,
} from "./content/world.js";
import { NB } from "./content/nb.js";
import { INTRO_NB, INTRO_EN } from "./content/story.js";
import { LOFOTEN_LAND, RIDGES } from "./content/geography.js";
import { createAudio } from "./audio.js";
import { createRenderer } from "./renderer.js";

function main() {
  const G = createGameState(crypto.getRandomValues(new Uint32Array(1))[0]);
  const DEV = { holdTime: false, previewClock: null };
  const P = {
    mode: 0,
    px: 2,
    expo: 1,
    grainSize: 1,
    ditherStrength: 0.5,
    brightness: 1,
    contrast: 1,
    saturation: 1,
    haze: 1,
    rainDensity: 1,
    rainLength: 1,
    windScale: 1,
    foam: true,
    blight: true,
    fixedCamera: true,
    wind: 0.25,
  };
  const HELM = {
    autoSea: true,
    toastUntil: 0,
    hold: 0,
    holding: false,
    swellClock: 0,
    swellPhase: -1,
    swellHit: false,
    swellHeight: 0,
    front: 0,
    crest: 0,
    impact: 0,
    liveWaves: 0.13,
    revealAt: 0,
    fishAt: -99,
    fishId: "cod",
  };
  const scene = {
    now: 0,
    frame: 0,
    lightState: daylightAt(G.clock),
    weatherName: "calm",
    skyWeather: "overcast",
    recoveryVisual: null,
  };
  let rafId = 0,
    last = performance.now();
  const glc = document.getElementById("gl"),
    ovc = document.getElementById("ov");
  const audio = createAudio();
  const renderer = createRenderer({
    G,
    P,
    DEV,
    HELM,
    scene,
    glc,
    ovc,
    helmElement: document.getElementById("helm"),
    getViewClock: viewClock,
    onLocatorBeep: () => audio.locatorBeep(G, scene.now),
  });
  const { resize, redraw } = renderer;
  function updateAudio() {
    audio.update(G, {
      moored: atPort(G),
      wind: WEATHER[scene.weatherName].wind,
      sea: HELM.liveWaves,
      hidden: document.hidden,
      intro: introOpen,
    });
  }
  let language = "nb";
  function t(english) {
    return language === "nb" ? (NB[english] ?? english) : english;
  }
  function L(en, nb) {
    return language === "nb" ? nb : en;
  }
  function reasonText(reason) {
    if (language !== "nb") return reason;
    let m = reason.match(/^Return to (.+) to haul\.$/);
    if (m) return `Gå tilbake til ${m[1]} for å hale.`;
    m = reason.match(/^Line (\d+) is at (.+)\.$/);
    if (m) return `Line ${m[1] === "1" ? "A" : "B"} står på ${m[2]}.`;
    return t(reason);
  }
  function calendarDisplay(clock) {
    return calendarText(clock).replace(/^DAY /, L("DAY ", "DØGN "));
  }
  const staticText = [],
    staticAttributes = [];
  const PIXEL_FONT = {
    A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    I: ["111", "010", "010", "010", "010", "010", "111"],
    K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    Ø: ["01111", "10011", "10101", "10101", "11001", "10001", "11110"],
    Å: ["00100", "01010", "01110", "10001", "11111", "10001", "10001"],
    "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
    " ": ["000", "000", "000", "000", "000", "000", "000"],
  };
  const headingSources = new Map();
  function localizeHeadings() {
    for (const [id, name] of [
      ["handlingTitle", "HANDLING"],
      ["courseTitle", "COURSE"],
      ["storageTitle", "STORAGE"],
      ["fishingTitle", "FISHING"],
      ["conditionTitle", "SHIP & CREW"],
    ]) {
      const el = $(id);
      if (!headingSources.has(id)) headingSources.set(id, el.innerHTML);
      if (language === "en") {
        el.innerHTML = headingSources.get(id);
        el.querySelector(".sr-only").textContent = name;
        continue;
      }
      const label = t(name);
      let x = 0,
        path = "";
      for (const char of label) {
        const glyph = PIXEL_FONT[char];
        if (!glyph) throw new Error("Missing heading glyph: " + char);
        glyph.forEach((row, y) =>
          [...row].forEach((v, dx) => {
            if (v === "1") path += `M${x + dx} ${y}h1v1h-1z`;
          }),
        );
        x += glyph[0].length + 1;
      }
      el.innerHTML = `<span class="sr-only">${label}</span><svg class="pixel-heading" width="${(x - 1) * 2}" height="14" viewBox="0 0 ${x - 1} 7" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;
    }
  }
  function applyLanguage() {
    document.documentElement.lang = language;
    document.title = t("Nordavind — Skreifiske in Vestfjorden");
    for (const item of staticText)
      if (item.node.isConnected)
        item.node.nodeValue = item.before + t(item.source) + item.after;
    for (const item of staticAttributes)
      if (item.node.isConnected)
        item.node.setAttribute(item.attr, t(item.source));
    localizeHeadings();
    $("language").value = language;
    renderIntro();
    renderChartCopy();
    document
      .querySelectorAll(".gear-name")
      .forEach(
        (el, i) =>
          (el.textContent = L("Longline ", "Line ") + (i === 0 ? "A" : "B")),
      );
    chartStops.forEach((el) => {
      const w = WAYPOINTS.find((w) => w.id === el.dataset.waypoint);
      el.setAttribute("aria-label", L("Inspect ", "Se på ") + w.name);
    });
    $("buoySound").textContent = t(audio.enabled ? "Sound on" : "Sound off");
    contextAction.title = t(
      "Hold E or hold this button. Keyboard alternative: focus the button and press Enter.",
    );
    renderGraphicsControls();
    syncGraphicsControls();
    holdSignature = "";
    chartSignature = "";
    updateHUD();
    if (G.reveal) renderReveal(false);
    if (G.recovery?.phase === "returned") presentRecoveryReport(G.recovery);
    if (lastCrewMessage) renderCrewMessage();
    resize();
  }
  function initLanguage() {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      if (node.parentElement.closest("script,style,textarea")) continue;
      const match = node.nodeValue.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const source = match?.[2].replace(/\s+/g, " ");
      if (match && Object.hasOwn(NB, source))
        staticText.push({
          node,
          before: match[1],
          source,
          after: match[3],
        });
    }
    for (const node of document.querySelectorAll("[title],[aria-label]"))
      for (const attr of ["title", "aria-label"]) {
        const source = node.getAttribute(attr);
        if (source && Object.hasOwn(NB, source))
          staticAttributes.push({ node, attr, source });
      }
    $("language").onchange = (e) => {
      language = e.target.value;
      applyLanguage();
    };
    applyLanguage();
  }
  const $ = (id) => document.getElementById(id);
  const money = (value) =>
    value.toLocaleString(language === "nb" ? "nb-NO" : "en-US") + " kr";
  function durationText(seconds) {
    const m = Math.floor(Math.max(0, seconds) / 60),
      h = Math.floor(m / 60);
    return L(
      `${h}h ${String(m % 60).padStart(2, "0")}m`,
      `${h >= 24 ? Math.floor(h / 24) + " døgn " : ""}${h % 24} t ${m % 60} min`,
    );
  }
  function fishIcon(id = "cod", className = "") {
    const body =
      id === "storskrei"
        ? "M8 7L12 3H23V5H28V7H31V11H27V13H12L8 10Z"
        : "M8 7L13 4H23V6H28V8H30V10H26V12H13L8 10Z";
    return `<svg class="${className}" viewBox="0 0 32 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 3H4L10 7V10L4 14H2V10H4V7H2Z ${body} M16 4V2H20V5 M17 12V15H20V12" fill="currentColor"/><path d="M11 10H24V12H13V11H11Z M13 5H20V6H13Z M23 6H26V8H23Z" fill="#e7e3c8" opacity=".65"/><path d="M24 6H25V7H24Z M22 8H23V11H22Z M10 7H12V8H10Z M15 6H17V7H15Z M18 8H20V9H18Z M14 9H16V10H14Z" fill="#15291d"/></svg>`;
  }
  function viewClock() {
    return DEV.holdTime && DEV.previewClock !== null
      ? DEV.previewClock
      : G.clock;
  }
  function leavePreview() {
    DEV.holdTime = false;
    DEV.previewClock = null;
    $("holdTime").checked = false;
  }
  function notice(title, text) {
    crew(title, text);
  }
  function chooseCourse(destination) {
    if (setCourse(G, destination)) {
      leavePreview();
      closePanels();
      notice(t("Course set."), () =>
        L(
          `Bound for ${WAYPOINTS.find((w) => w.position === destination).name}. Deployed lines keep fishing while you travel.`,
          `Kurs mot ${WAYPOINTS.find((w) => w.position === destination).name}. Bruket fisker videre mens dere går.`,
        ),
      );
    }
    updateHUD();
  }
  function togglePause() {
    if (G.recovery) return;
    G.paused = !G.paused;
    HELM.holding = false;
    updateAudio();
    cancelAnimationFrame(rafId);
    last = performance.now();
    updateHUD();
    if (!G.paused) rafId = requestAnimationFrame(tick);
  }
  function setThrottle(value) {
    if (
      !G.paused &&
      !G.recovery &&
      !G.work &&
      !G.reveal &&
      G.destination !== null
    )
      G.throttle =
        Math.round(clamp(value, G.approach ? -0.35 : 0, 1) * 20) / 20;
    updateHUD();
  }
  // The engine only answers once a course is set. Asking for more throttle
  // before that opens the chart, instead of doing nothing.
  function pushThrottle(value) {
    const blocked = G.paused || G.recovery || G.work || G.reveal;
    if (G.destination === null && !blocked && value > G.throttle) {
      if (!$("chartPanel").open) toggleChart();
      return false;
    }
    setThrottle(value);
    return true;
  }
  $("pause").onclick = togglePause;
  let chartSelection = null;
  $("chartArt").innerHTML =
    `<defs><pattern id="chartGrid" width="90" height="95" patternUnits="userSpaceOnUse"><path d="M90 0H0V95" fill="none" stroke="#6e654e" stroke-width=".7" opacity=".22"/></pattern><pattern id="chartGrain" width="7" height="9" patternUnits="userSpaceOnUse"><path d="M1 2h1M5 6h1" stroke="#796746" stroke-width=".55" opacity=".25"/></pattern><pattern id="landHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(25)"><path d="M0 0V5" stroke="#7d7153" stroke-width=".6" opacity=".20"/></pattern><clipPath id="mapTrim"><rect x="14" y="14" width="872" height="542"/></clipPath></defs>
<rect width="900" height="570" fill="#d9c89f"/><g clip-path="url(#mapTrim)"><rect width="900" height="570" fill="url(#chartGrid)"/><g fill="#b9b38a" stroke="#605b43" stroke-width=".8" stroke-linejoin="round">${LOFOTEN_LAND}</g><g fill="url(#landHatch)">${LOFOTEN_LAND}</g>${RIDGES}</g>
<rect x="14" y="14" width="872" height="542" fill="none" stroke="#766447"/><rect x="20" y="20" width="860" height="530" fill="none" stroke="#766447" stroke-width=".5"/>
<g class="geography-labels"><text x="407" y="157" transform="rotate(-38 407 157)">VESTVÅGØYA</text><text x="691" y="78" transform="rotate(-18 691 78)">AUSTVÅGØYA</text><text x="529" y="100" transform="rotate(-32 529 100)">GIMSØYA</text><text x="225" y="301" transform="rotate(-59 225 301)">FLAKSTADØYA</text><text x="107" y="431" transform="rotate(-60 107 431)">MOSKENESØYA</text><text x="454" y="494" class="fjord-label">V E S T F J O R D E N</text><text x="127" y="207" class="outer-label" transform="rotate(-34 127 207)">N O R S K E H A V E T</text><text x="844" y="501" transform="rotate(-55 844 501)">STEIGEN</text></g>
<g transform="translate(91 100)" stroke="#65593f"><circle r="31" fill="none"/><circle r="24" fill="none" stroke-width=".5"/><path d="M0-45L7-7 0 0-7-7Z M45 0L7 7 0 0 7-7Z M0 45L-7 7 0 0 7 7Z M-45 0L-7-7 0 0-7 7Z" fill="#645840"/><path d="M0-45V45M-45 0H45" fill="none"/><text x="0" y="-53" text-anchor="middle">N</text></g>
<g transform="translate(335 535)"><path d="M0-6v6h${(ROUTE.unitsPerMile * 10).toFixed(1)}v-6 M${(ROUTE.unitsPerMile * 5).toFixed(1)}-5v5" stroke="#655940" fill="none"/><text x="0" y="-10" class="scale-label">0</text><text x="${ROUTE.unitsPerMile * 5}" y="-10" text-anchor="middle" class="scale-label">5</text><text x="${ROUTE.unitsPerMile * 10}" y="-10" text-anchor="end" class="scale-label">10 nm</text></g><rect width="900" height="570" fill="url(#chartGrain)" pointer-events="none"/>`;
  $("miniArt").innerHTML =
    `<rect x="0" y="0" width="900" height="570" fill="#cbbb92"/><g fill="#8c9477" stroke="#5c624f" stroke-width=".8">${LOFOTEN_LAND}</g>${PORTS.map((p) => `<circle cx="${p.map[0]}" cy="${p.map[1]}" r="3" fill="#5e4931"/>`).join("")}`;
  const MARK_OFFSETS = {
    aa: [-17, 16, "end"],
    sorvagen: [18, 9, "start"],
    reine: [19, 5, "start"],
    nusfjord: [-16, 17, "end"],
    port: [-17, 11, "end"],
    stamsund: [15, 18, "start"],
    henningsvaer: [16, 20, "start"],
    kabelvag: [-16, 6, "end"],
    svolvaer: [16, 0, "start"],
    uvaer: [16, 23, "start"],
  };
  $("chartNodes").innerHTML = WAYPOINTS.map((w) => {
    const [x, y] = w.map,
      [dx, dy, anchor] = MARK_OFFSETS[w.id] || [0, -18, "middle"],
      labelWidth = w.name.length * 7,
      left = Math.min(
        -19,
        dx -
          (anchor === "end"
            ? labelWidth
            : anchor === "middle"
              ? labelWidth / 2
              : 0),
      ),
      right = Math.max(
        19,
        dx +
          (anchor === "start"
            ? labelWidth
            : anchor === "middle"
              ? labelWidth / 2
              : 0),
      ),
      top = Math.min(-19, dy - 14),
      bottom = Math.max(19, dy + 4);
    return `<g class="chart-stop ${w.kind}" data-waypoint="${w.id}" role="button" tabindex="0" aria-label="Inspect ${w.name}" aria-pressed="false"><rect x="${x + left}" y="${y + top}" width="${right - left}" height="${bottom - top}" fill="transparent" pointer-events="all"/><circle class="stop-ring" cx="${x}" cy="${y}" r="${w.kind === "port" ? 6.5 : 9}"/><text class="mark-symbol" x="${x}" y="${y + 4}" text-anchor="middle">${w.kind === "port" ? "⚓" : w.kind === "danger" ? "×" : "◇"}</text><text x="${x + dx}" y="${y + dy}" text-anchor="${anchor}" class="node-label">${w.name}</text></g>`;
  }).join("");
  function renderChartCopy() {
    $("chartEyebrow").textContent = L(
      "THE LOFOTEN FISHERY · COAST & GROUNDS",
      "LOFOTFISKET · FARVANN OG FISKEGRUNNER",
    );
    $("chartHelp").textContent = L(
      "Ballstad is home. Select a mark for the outlook, dockside talk and a course.",
      "Ballstad er hjemmehavn. Velg et merke for vær, rykter og kurs.",
    );
    $("chartLegend").textContent = L(
      "⚓ Harbour · ◇ Fishing ground · × Exposed water",
      "⚓ Havn · ◇ Fiskegrunn · × Utsatt farvann",
    );
    $("chartDisclaimer").textContent = L(
      "Game chart · fishing marks are fictional",
      "Spillkart · fiskegrunnene er fiktive",
    );
    $("sourceNote").textContent = L(
      "Simplified coastline and land contours",
      "Forenklet kystlinje og terreng",
    );
  }
  let introOpen = true;
  function renderIntro() {
    $("introText").replaceChildren(
      ...(language === "nb" ? INTRO_NB : INTRO_EN).map((text) => {
        const p = document.createElement("p");
        p.textContent = text;
        return p;
      }),
    );
    $("acceptKeys").textContent = L("TAKE THE KEYS →", "TA IMOT NØKLENE →");
    $("introFoot").textContent = L(
      "BALLSTAD · LATE WINTER",
      "BALLSTAD · SEN VINTER",
    );
  }
  $("replayIntro").onclick = () => {
    closePanels();
    introOpen = true;
    updateAudio();
    renderIntro();
    $("introDialog").showModal();
  };
  $("introDialog").addEventListener("cancel", (e) => e.preventDefault());
  $("acceptKeys").onclick = () => {
    introOpen = false;
    updateAudio();
    $("introDialog").close();
    last = performance.now();
    $("chartToggle").focus();
  };
  const chartStops = [...document.querySelectorAll("[data-waypoint]")];
  function inspectWaypoint(id) {
    chartSelection = WAYPOINTS.find((w) => w.id === id);
    $("coursePopup").hidden = false;
    chartStops.forEach((el) =>
      el.setAttribute("aria-pressed", String(el.dataset.waypoint === id)),
    );
    updateCoursePreview();
    $("chartPanel").classList.add("has-selection");
    $("dismissCourse").focus();
  }
  chartStops.forEach((el) => {
    el.onclick = () => inspectWaypoint(el.dataset.waypoint);
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        inspectWaypoint(el.dataset.waypoint);
      }
    };
  });
  $("dismissCourse").onclick = () => {
    const selected = chartSelection;
    chartSelection = null;
    $("coursePopup").hidden = true;
    $("chartPanel").classList.remove("has-selection");
    $("previewCourse").setAttribute("points", "");
    document.querySelector(`[data-waypoint="${selected?.id}"]`)?.focus();
    chartStops.forEach((el) => el.setAttribute("aria-pressed", "false"));
  };
  $("confirmCourse").onclick = () => {
    if (chartSelection) chooseCourse(chartSelection.position);
  };
  let passagePreviewKey = "";
  function updateCoursePreview() {
    if (!chartSelection || !$("chartPanel").open) return;
    const w = chartSelection,
      key = [
        w.id,
        language,
        Math.floor(G.clock / 60),
        G.position.toFixed(2),
        G.destination,
        G.throttle,
        G.fuel.toFixed(1),
        G.supplies.toFixed(2),
        G.hull,
        G.crewHealth,
        G.paused,
        !!G.recovery,
        !!G.work,
        !!G.reveal,
        HELM.autoSea,
        scene.weatherName,
        scene.skyWeather,
      ].join("|");
    if (key === passagePreviewKey) return;
    passagePreviewKey = key;
    const text = (id, value) => {
      if ($(id).textContent !== value) $(id).textContent = value;
    };
    const num = (v, d = 1) =>
      v.toLocaleString(language === "nb" ? "nb-NO" : "en-GB", {
        maximumFractionDigits: d,
      });
    const range = (a) => a.map((v) => num(v)).join("–");
    const data = (id, rows) => {
      $(id).replaceChildren(
        ...rows.flatMap(([label, value, highlight]) => {
          const dt = document.createElement("dt"),
            dd = document.createElement("dd");
          dt.textContent = label;
          dd.textContent = value;
          if (highlight) dd.className = "planning-alert";
          return [dt, dd];
        }),
      );
    };
    const plan = passagePlan(G, w.position, HELM.autoSea, scene.weatherName),
      f = plan.outward,
      here = G.destination === null && G.position === w.position;
    text("courseName", w.name);
    text(
      "courseKind",
      w.kind === "port"
        ? L("Harbour", "Havn")
        : w.kind === "danger"
          ? L("Exposed water", "Utsatt farvann")
          : L("Fishing ground", "Fiskegrunn"),
    );
    text("sailingTitle", L("PASSAGE", "SEILAS"));
    text("forecastTitle", L("WEATHER ALONG THE ROUTE", "VÆR LANGS LEIA"));
    const route = planPassage(G, w.position).points;
    $("previewCourse").setAttribute(
      "points",
      route.map((p) => p.join(",")).join(" "),
    );
    const rows = [
      [L("Distance", "Avstand"), num(f.distance) + L(" nm", " sjømil")],
      [
        L("Passage time", "Seilingstid"),
        here ? "—" : "~ " + durationText(f.minutes * 60),
      ],
      [L("Planning speed", "Regnet fart"), num(f.cruise) + " kn"],
      [
        L("Arrival", "Ankomst"),
        here
          ? "—"
          : calendarDisplay(plan.arrivalClock).replace(" · ", " / ") +
            (plan.nightArrival ? " ☾" : ""),
      ],
      [
        L("Fuel · this leg", "Diesel · etappen"),
        "~ " + Math.ceil(plan.fuel) + " L",
      ],
    ];
    if (w.kind !== "port")
      rows.push([
        L("Onward to ", "Videre til ") + plan.refuge.name,
        "~ " + Math.ceil(plan.returnFuel) + " L",
      ]);
    rows.push(
      [L("Fuel aboard", "På tanken"), num(G.fuel, 0) + " L"],
      [
        L("Fuel remaining¹", "Igjen etterpå¹"),
        num(plan.reserve, 0) + " L",
        plan.reserve < 36,
      ],
      [
        L("Provisions aboard", "Proviant om bord"),
        num(G.supplies) + L(" days", " døgn"),
      ],
    );
    data("sailingData", rows);
    text(
      "planNote",
      L(
        "Sea-appropriate speed. ¹After reaching harbour; fishing, waiting and approaches cost extra.",
        "Sjøtilpasset fart. ¹Etter ferd til havn; fiske, venting og innseiling kommer i tillegg.",
      ),
    );
    const warning =
      plan.reserve < 0
        ? L(
            "Not enough fuel to complete the passage and reach harbour.",
            "For lite diesel til etappen og videre ferd til havn.",
          )
        : plan.foodAfter < 0
          ? L(
              "Provisions will run out before you reach harbour.",
              "Provianten rekker ikke fram til havn.",
            )
          : plan.reserve < 36
            ? L(
                "Little fuel left for fishing or a change in weather.",
                "Lite diesel igjen til fiske eller værskifte.",
              )
            : plan.foodAfter < 0.5
              ? L(
                  "Little food left if the trip takes longer.",
                  "Lite proviant igjen om turen trekker ut.",
                )
              : "";
    $("planWarning").hidden = !warning;
    text("planWarning", warning);
    let leg = null,
      longest = 0;
    for (let i = 1; i < route.length; i++) {
      const distance = chartMiles(route[i - 1], route[i]);
      if (distance > longest) {
        longest = distance;
        leg = [route[i - 1], route[i]];
      }
    }
    const heading = leg
      ? ((Math.atan2(leg[1][0] - leg[0][0], leg[0][1] - leg[1][1]) * 180) /
          Math.PI +
          360) %
        360
      : null;
    const angle =
      heading === null
        ? null
        : Math.abs(((f.peak.windFrom - heading + 540) % 360) - 180);
    const seaDirection =
      angle === null
        ? ""
        : angle <= 55
          ? L(" · head seas", " · motsjø")
          : angle >= 125
            ? L(" · following seas", " · medsjø")
            : L(" · beam seas", " · sidesjø");
    const rain = scene.skyWeather === "overcast" && f.peak.rain > 0,
      heavy = rain && f.peak.level >= 4;
    data("weatherData", [
      [L("Wind", "Vind"), L("NW · ", "NV · ") + range(f.peak.windMps) + " m/s"],
      [L("Sea", "Sjø"), range(f.peak.seaMetres) + " m" + seaDirection],
      [
        L("Visibility", "Sikt"),
        heavy
          ? L("1–3 km in squalls", "1–3 km i bygene")
          : rain
            ? L("4–8 km in showers", "4–8 km i byger")
            : L("Over 10 km", "Over 10 km"),
      ],
      [
        L("Sky / rain", "Skyer / nedbør"),
        scene.skyWeather === "clear"
          ? t("Clear sky")
          : heavy
            ? L("Heavy rain showers", "Kraftige regnbyger")
            : rain
              ? L("Overcast, showers", "Overskyet, regnbyger")
              : L("Overcast, dry", "Overskyet, opphold"),
      ],
      [
        L("Sea at destination", "Sjø ved målet"),
        range(f.arrival.seaMetres) + " m",
      ],
    ]);
    const start =
      WEATHER[HELM.autoSea ? weatherAt(G.position) : scene.weatherName];
    const outlook =
      f.arrival.level < f.peak.level
        ? L(
            "Most exposed en route; quieter water at the destination.",
            "Mest utsatt underveis. Roligere sjø ved målet.",
          )
        : f.arrival.level > start.level
          ? L(
              "Increasing exposure toward the outer grounds.",
              "Grovere sjø utover mot feltet.",
            )
          : L(
              "Similar exposure along this passage.",
              "Omtrent samme sjø langs denne leia.",
            );
    text(
      "forecastNote",
      HELM.autoSea
        ? outlook
        : L("Manual weather preview.", "Manuelt vær i utviklerverktøy."),
    );
    const voice = passageAdvice(G, w, plan);
    text(
      "voiceTitle",
      voice.local
        ? L("QUAY TALK", "KAIPRAT")
        : L("LOCAL KNOWLEDGE", "LOKALKUNNSKAP"),
    );
    text("courseQuote", "«" + (language === "nb" ? voice.nb : voice.en) + "»");
    text(
      "quoteSpeaker",
      voice.local
        ? L("— Fisherman on the quay, ", "— Fisker på kaia i ") + voice.port
        : L("— Lars, foreman", "— Lars, bas"),
    );
    const blocked =
      G.paused ||
      !!G.recovery ||
      !!G.work ||
      !!G.reveal ||
      here ||
      G.destination === w.position;
    const reason = reasonText(departureReason(G));
    $("confirmCourse").disabled = blocked || !!reason;
    text(
      "confirmCourse",
      reason ||
        (here
          ? t("Already here")
          : G.destination === w.position
            ? t("Current course")
            : G.work
              ? t("Crew working")
              : G.paused
                ? t("Resume to depart")
                : t("Confirm course")),
    );
  }
  $("lineCards").innerHTML = G.lines
    .map(
      (l) =>
        `<button class="line-card" data-line="${l.id}" aria-pressed="${l.id === 1}"><span class="gear-description"><strong class="gear-name">${L("Longline", "Line")} ${l.id === 1 ? "A" : "B"}</strong><b id="lineName${l.id}">Aboard</b><small id="lineDetail${l.id}">40 hooks · ready</small></span></button>`,
    )
    .join("");
  const lineButtons = [...document.querySelectorAll("[data-line]")];
  lineButtons.forEach(
    (b) =>
      (b.onclick = () => {
        G.selectedLine = +b.dataset.line;
        updateHUD();
      }),
  );
  const throttle = $("throttle");
  let draggingThrottle = false;
  function dragThrottle(e) {
    const rect = throttle.getBoundingClientRect(),
      fraction = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1),
      min = G.approach ? -0.35 : 0;
    return pushThrottle(min + fraction * (1 - min));
  }
  throttle.onpointerdown = (e) => {
    if (throttle.getAttribute("aria-disabled") === "true") return;
    if (G.destination === null) {
      pushThrottle(1);
      return;
    }
    draggingThrottle = true;
    throttle.setPointerCapture(e.pointerId);
    throttle.focus();
    dragThrottle(e);
  };
  throttle.onpointermove = (e) => {
    if (draggingThrottle) dragThrottle(e);
  };
  throttle.onpointerup = throttle.onpointercancel = () => {
    draggingThrottle = false;
  };
  throttle.onkeydown = (e) => {
    if (
      [
        "ArrowUp",
        "ArrowRight",
        "ArrowDown",
        "ArrowLeft",
        "Home",
        "End",
      ].includes(e.key)
    ) {
      e.preventDefault();
      pushThrottle(
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? 1
            : G.throttle +
              (["ArrowUp", "ArrowRight"].includes(e.key) ? 0.05 : -0.05),
      );
    }
  };
  $("stop").onclick = () => setThrottle(0);
  $("throttleUp").onclick = () => pushThrottle(G.throttle + 0.05);
  $("throttleDown").onclick = () => setThrottle(G.throttle - 0.05);
  $("lineAction").onclick = () => {
    if (startLineWork(G)) {
      leavePreview();
      notice(
        G.work.kind === "setting"
          ? t("Paying out the line.")
          : t("Taking the strain."),
        t("Stay on station while the crew works. You can speed up time."),
      );
    }
    updateHUD();
  };
  $("waitHour").onclick = () => {
    if (G.waitUntil !== null) {
      G.waitUntil = null;
      G.timeScale = 1;
    } else if (startWait(G)) leavePreview();
    updateHUD();
  };
  $("sellCatch").onclick = () => {
    sellCatch(G);
    showFishingEvents();
    updateHUD();
  };
  const rateButtons = [...document.querySelectorAll("[data-rate]")];
  rateButtons.forEach(
    (b) =>
      (b.onclick = () => {
        if (
          !G.paused &&
          !G.recovery &&
          !G.reveal &&
          !G.approach &&
          HELM.swellPhase < 0
        ) {
          leavePreview();
          G.timeScale = +b.dataset.rate;
        }
        updateHUD();
      }),
  );
  function toggleChart() {
    const open = $("chartPanel").open;
    closePanels();
    if (!open) {
      $("chartPanel").showModal();
      $("chartToggle").setAttribute("aria-expanded", "true");
      updateCoursePreview();
    }
  }
  $("chartPanel").addEventListener("close", () => {
    $("chartToggle").setAttribute("aria-expanded", "false");
  });
  $("chartToggle").onclick = toggleChart;
  $("closeChart").onclick = () => closePanels();
  $("settings").onclick = () => {
    togglePanel("tools", "settings");
    updateGraphicsReadout();
  };
  const GRAPHICS_CONTROLS = [
    {
      group: "Pixels & dither",
      key: "px",
      label: "Pixel size",
      min: 1,
      max: 6,
      step: 0.25,
      value: 2,
      unit: "px",
      note: "Smaller pixels render more detail; lower values cost more graphics work.",
    },
    {
      group: "Pixels & dither",
      key: "grainSize",
      label: "Dither grain size",
      min: 1,
      max: 6,
      step: 1,
      value: 1,
      unit: "px",
      note: "Size of each dither cell in rendered pixels.",
    },
    {
      group: "Pixels & dither",
      key: "ditherStrength",
      label: "Dither strength",
      min: 0,
      max: 1,
      step: 0.05,
      value: 0.5,
      unit: "×",
      note: "0 gives hard colour bands; 1 gives the full dither pattern.",
    },
    {
      group: "Light & colour",
      key: "brightness",
      label: "Brightness",
      min: 0.4,
      max: 2,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Brightness of both the sea and the pixel scenery.",
    },
    {
      group: "Light & colour",
      key: "contrast",
      label: "Contrast",
      min: 0.5,
      max: 2,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Contrast of both graphics layers.",
    },
    {
      group: "Light & colour",
      key: "saturation",
      label: "Colour saturation",
      min: 0,
      max: 2,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "0 is monochrome; 1 is the original colour palette.",
    },
    {
      group: "Light & colour",
      key: "expo",
      label: "Sea exposure",
      min: 0.25,
      max: 2.5,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Changes the sea lighting before dithering, including the density of bright night pixels.",
    },
    {
      group: "Sky & rain",
      key: "haze",
      label: "Horizon haze width",
      min: 0.25,
      max: 3,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Width of the dithered blend between sea and sky.",
    },
    {
      group: "Sky & rain",
      key: "rainDensity",
      label: "Rain density",
      min: 0,
      max: 1.4,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Scales the current weather’s raindrop count. Clear skies still have no rain.",
    },
    {
      group: "Sky & rain",
      key: "rainLength",
      label: "Rain streak length",
      min: 0.25,
      max: 2.5,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Multiplies weather-based streak length: short in light rain, long in heavy weather.",
    },
    {
      group: "Sky & rain",
      key: "windScale",
      label: "Rain wind",
      min: 0,
      max: 2,
      step: 0.05,
      value: 1,
      unit: "×",
      note: "Scales the rain’s sideways drift, without changing passage conditions.",
    },
  ];
  const graphicsGroups = [...new Set(GRAPHICS_CONTROLS.map((c) => c.group))];
  function renderGraphicsControls() {
    const openGroups = [
      ...$("graphicsControls").querySelectorAll("details"),
    ].map((el) => el.open);
    $("graphicsControls").innerHTML = graphicsGroups
      .map(
        (group, i) =>
          `<details class="graphics-group" ${(openGroups[i] ?? i === 0) ? "open" : ""}><summary>${t(group)}</summary>${GRAPHICS_CONTROLS.filter(
            (c) => c.group === group,
          )
            .map(
              (c) =>
                `<div class="graphics-slider" title="${t(c.note)}"><label for="${c.key}">${t(c.label)} <small>${c.unit}</small></label><input id="${c.key}Value" type="number" min="${c.min}" max="${c.max}" step="${c.step}" value="${P[c.key]}" aria-label="${t(c.label)}${L(", exact value", ", nøyaktig verdi")}"><input id="${c.key}" type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${P[c.key]}" aria-label="${t(c.label)}"></div>`,
            )
            .join("")}</details>`,
      )
      .join("");
    for (const c of GRAPHICS_CONTROLS) {
      $(c.key).oninput = (e) => setGraphicsValue(c, e.target.value);
      $(c.key + "Value").onchange = (e) => setGraphicsValue(c, e.target.value);
    }
  }
  renderGraphicsControls();
  function syncGraphicsControls() {
    for (const c of GRAPHICS_CONTROLS) {
      $(c.key).value = P[c.key];
      $(c.key + "Value").value = P[c.key];
    }
    $("mode").value = P.mode;
    $("foam").checked = P.foam;
    $("fixedCamera").checked = P.fixedCamera;
    $("lights").checked = P.blight;
    const filter = `brightness(${P.brightness}) contrast(${P.contrast}) saturate(${P.saturation})`;
    renderer.setFilter(filter);
    updateGraphicsReadout();
  }
  function setGraphicsValue(c, raw) {
    if (raw === "" || !Number.isFinite(+raw)) {
      syncGraphicsControls();
      return;
    }
    const value = clamp(
      c.min + Math.round((+raw - c.min) / c.step) * c.step,
      c.min,
      c.max,
    );
    P[c.key] = +value.toFixed(2);
    syncGraphicsControls();
    if (c.key === "px") resize();
    else redraw();
  }
  function updateGraphicsReadout() {
    if ($("tools").hidden) return;
    for (const [id, key] of [
      ["testFuel", "fuel"],
      ["testHull", "hull"],
      ["testSupplies", "supplies"],
    ]) {
      $(id + "Value").textContent = G[key].toFixed(key === "supplies" ? 2 : 0);
      if (document.activeElement !== $(id)) $(id).value = G[key];
    }
    $("renderResolution").textContent = L(
      `Render: ${renderer.size.width} × ${renderer.size.height} · pixel size ${P.px} · ${Math.round((renderer.size.width * renderer.size.height) / 1000)}k pixels`,
      `Oppløsning: ${renderer.size.width} × ${renderer.size.height} · piksel ${P.px} · ${Math.round((renderer.size.width * renderer.size.height) / 1000)}k piksler`,
    );
    const modeNames = [
      t("Stable grain"),
      t("Static noise"),
      t("Bayer 8×8"),
      t("Animated grain"),
    ];
    const report = JSON.stringify(
      {
        game: "Nordavind",
        graphicsVersion: 2,
        language,
        graphics: {
          ...Object.fromEntries(
            GRAPHICS_CONTROLS.map((c) => [c.key, P[c.key]]),
          ),
          ditherMode: P.mode,
          ditherName: modeNames[P.mode],
          foam: P.foam,
          deckLights: P.blight,
          fixedCamera: P.fixedCamera,
        },
        preview: {
          sky: scene.skyWeather,
          sea: scene.weatherName,
          followPassage: HELM.autoSea,
          time: calendarDisplay(viewClock()),
          holdTime: DEV.holdTime,
          passageTravelledNm: +(G.passage?.travelled || 0).toFixed(2),
          viewport: [innerWidth, innerHeight],
          render: [renderer.size.width, renderer.size.height],
        },
      },
      null,
      2,
    );
    if (
      document.activeElement !== $("graphicsReport") &&
      $("graphicsReport").value !== report
    )
      $("graphicsReport").value = report;
  }
  $("copyGraphics").onclick = async () => {
    updateGraphicsReadout();
    const report = $("graphicsReport");
    try {
      await navigator.clipboard.writeText(report.value);
      $("graphicsFeedback").textContent = t(
        "Copied. Paste these settings into our chat.",
      );
    } catch {
      report.closest("details").open = true;
      report.focus();
      report.select();
      $("graphicsFeedback").textContent = t(
        "Select the report below and copy it to our chat.",
      );
    }
  };
  $("resetGraphics").onclick = () => {
    for (const c of GRAPHICS_CONTROLS) P[c.key] = c.value;
    P.mode = 0;
    P.foam = true;
    P.fixedCamera = true;
    P.blight = true;
    syncGraphicsControls();
    resize();
    $("graphicsFeedback").textContent = t(
      "Graphics reset. Weather and voyage state kept.",
    );
  };
  $("foam").onchange = (e) => {
    P.foam = e.target.checked;
    redraw();
    updateGraphicsReadout();
  };
  $("mode").onchange = (e) => {
    P.mode = +e.target.value;
    redraw();
    updateGraphicsReadout();
  };
  $("weather").onchange = (e) => {
    HELM.autoSea = false;
    $("autoSea").checked = false;
    scene.weatherName = e.target.value;
    HELM.liveWaves = WEATHER[scene.weatherName].waves;
    P.wind = WEATHER[scene.weatherName].wind;
    redraw();
    updateHUD();
  };
  $("skyWeather").onchange = (e) => {
    scene.skyWeather = e.target.value;
    redraw();
    updateHUD();
  };
  function previewTime(minutes) {
    DEV.previewClock =
      Math.floor(G.clock / 86400) * 86400 + clamp(minutes, 0, 1439) * 60;
    renderer.resetLightning();
    DEV.holdTime = true;
    $("holdTime").checked = true;
    redraw();
    updateHUD();
  }
  $("timeOfDay").oninput = (e) => previewTime(+e.target.value);
  document
    .querySelectorAll("[data-hour]")
    .forEach((b) => (b.onclick = () => previewTime(+b.dataset.hour * 60)));
  $("holdTime").onchange = (e) => {
    DEV.holdTime = e.target.checked;
    DEV.previewClock = DEV.holdTime ? G.clock : null;
    redraw();
    updateHUD();
  };
  $("previewBolt").onclick = () => {
    if (scene.skyWeather === "overcast") {
      renderer.strike();
      redraw();
    }
  };
  $("fixedCamera").onchange = (e) => {
    P.fixedCamera = e.target.checked;
    renderer.refreshCamera();
    redraw();
  };
  $("lights").onchange = (e) => {
    P.blight = e.target.checked;
    redraw();
    updateHUD();
  };
  addEventListener("keydown", (e) => {
    if (introOpen || G.recovery) return;
    if (G.reveal && e.key.toLowerCase() !== "p") return;
    const k = e.key.toLowerCase();
    if ($("chartPanel").open && k !== "m") return;
    if (e.target.matches('input,select,textarea,[role="slider"]')) return;
    if (k === "p" && !e.repeat) {
      e.preventDefault();
      togglePause();
    } else if (k === "m" && !e.repeat) {
      e.preventDefault();
      toggleChart();
    } else if (["arrowup", "arrowdown", "w", "s"].includes(k)) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      pushThrottle(G.throttle + (k === "arrowup" || k === "w" ? 0.05 : -0.05));
    } else if (k === " " && !e.target.matches('button,[role="button"]')) {
      e.preventDefault();
      setThrottle(0);
    }
  });
  document.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", (e) => {
      if (e.detail > 0) b.blur();
    }),
  );
  ovc.addEventListener("pointerdown", () => document.activeElement?.blur());
  // Pause while the tab is hidden, and carry on when the player comes back.
  let pausedByTab = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !G.paused) {
      togglePause();
      pausedByTab = G.paused;
    } else if (!document.hidden && pausedByTab) {
      pausedByTab = false;
      if (G.paused) togglePause();
    }
    updateAudio();
  });
  $("buoySound").onclick = async () => {
    try {
      await audio.setEnabled(!audio.enabled);
    } catch {
      notice(t("Sound unavailable."), t("Flashing buoy lights remain active."));
    }
    $("buoySound").textContent = t(audio.enabled ? "Sound on" : "Sound off");
    $("buoySound").setAttribute("aria-pressed", String(audio.enabled));
    updateAudio();
  };
  const dashboardTabs = [...document.querySelectorAll("[data-section]")];
  function selectDashboardSection(id) {
    for (const button of dashboardTabs) {
      const active = button.dataset.section === id;
      button.setAttribute("aria-pressed", String(active));
      $(button.dataset.section).classList.toggle("selected", active);
    }
  }
  dashboardTabs.forEach(
    (button) =>
      (button.onclick = () => selectDashboardSection(button.dataset.section)),
  );
  function updateDashboard() {
    const destination = WAYPOINTS.find((w) => w.position === G.destination),
      ground = groundAt(G),
      moored = atPort(G);
    $("courseLabel").textContent = destination
      ? t("COURSE SET TO")
      : moored
        ? t("MOORED AT")
        : t("ON STATION");
    $("courseDestination").textContent =
      destination?.name ||
      ground?.name ||
      portAt(G)?.name ||
      WAYPOINTS.find((w) => w.position === G.position)?.name ||
      PORT.name;
    const here = vesselMapPoint(G);
    $("miniMap").setAttribute(
      "viewBox",
      `${here[0] - 65} ${here[1] - 42} 130 84`,
    );
    $("miniBoat").setAttribute("cx", here[0]);
    $("miniBoat").setAttribute("cy", here[1]);
    let bearing = null,
      route = [];
    if (destination) {
      let left = G.passage?.travelled || 0,
        index = 1;
      const points = G.passage?.points || [here, destination.map];
      while (
        index < points.length - 1 &&
        left > chartMiles(points[index - 1], points[index])
      ) {
        left -= chartMiles(points[index - 1], points[index]);
        index++;
      }
      route = [here, ...points.slice(index)];
      const next = route[1];
      bearing =
        ((Math.atan2(next[0] - here[0], here[1] - next[1]) * 180) / Math.PI +
          360) %
        360;
    }
    for (const id of ["miniCourse", "activeCourse"])
      $(id).setAttribute("points", route.map((p) => p.join(",")).join(" "));
    $("compassNeedle").setAttribute(
      "transform",
      `rotate(${bearing ?? 0} 36 36)`,
    );
    $("compassNeedle").style.opacity = bearing === null ? 0.35 : 1;
    const heading =
      bearing === null
        ? "—"
        : String(Math.round(bearing) % 360).padStart(3, "0") + "°";
    $("courseBearing").textContent = heading;
    $("compass").setAttribute(
      "aria-label",
      bearing === null
        ? t("Compass, no course set")
        : L(
            "Course bearing " + Math.round(bearing) + " degrees",
            "Kurs " + Math.round(bearing) + " grader",
          ),
    );
    $("courseDistanceMini").hidden = !!G.approach;
    $("courseDistanceMini").textContent = G.approach
      ? t("Final approach · ease to idle")
      : destination
        ? remainingMiles(G).toFixed(1) + t(" nm remaining")
        : moored
          ? t("Open chart to choose a passage.")
          : t("Open chart to continue the circuit.");
    $("fuelTank").style.setProperty(
      "--level",
      clamp((G.fuel / 180) * 100, 0, 100) + "%",
    );
    $("fuelTank").setAttribute("aria-valuenow", Math.round(G.fuel));
    $("fuelTank").setAttribute(
      "aria-valuetext",
      L(
        Math.round(G.fuel) + " of 180 litres",
        Math.round(G.fuel) + " av 180 liter",
      ),
    );
    $("fuelTank").classList.toggle("low", G.fuel <= 45);
    $("fuelBurn").textContent = fuelRate(G).toFixed(1) + " L/h";
    const stress =
      G.destination !== null && !G.recovery
        ? Math.round(
            clamp(
              Math.pow(Math.abs(G.throttle), 1.5) * 80 +
                (WEATHER[scene.weatherName].level - 1) *
                  5 *
                  Math.min(Math.abs(G.speed) / 4, 1),
              0,
              100,
            ),
          )
        : 0;
    $("engineStress").textContent = stress + "%";
    $("engineStress").classList.toggle("high", stress >= 75);
    const cooled = moored || G.fuel > 0;
    $("holdTemperature").textContent = cooled
      ? "2°C"
      : scene.lightState.day > 0.5
        ? "12°C"
        : "6°C";
    $("holdTemperature").title = cooled
      ? t("Cooling available · estimated temperature")
      : t("Cooling unavailable · estimated ambient temperature");
    for (const [id, ratio, value] of [
      ["hullBar", G.hull / 100, Math.ceil(G.hull) + "%"],
      ["engineBar", 1, t("100%, wear not simulated")],
      ["crewBar", G.crewHealth / 100, Math.ceil(G.crewHealth) + "%"],
      ["supplyBar", G.supplies / 4, G.supplies.toFixed(1) + t(" days")],
    ]) {
      $(id).style.setProperty("--level", clamp(ratio * 100, 0, 100) + "%");
      $(id).setAttribute(
        "aria-valuenow",
        Math.round(clamp(ratio * 100, 0, 100)),
      );
      $(id).setAttribute("aria-valuetext", value);
      $(id).classList.toggle("low", ratio <= 0.25);
    }
  }
  function updateHUD() {
    const light = daylightAt(viewClock()),
      ground = groundAt(G),
      port = atPort(G),
      blocked = G.paused || !!G.recovery || !!G.work || !!G.reveal;
    $("calendar").textContent = calendarDisplay(viewClock());
    $("dayphase").textContent =
      t(light.phase) + (DEV.holdTime ? t(" · held") : "");
    $("previewTime").textContent = calendarDisplay(viewClock()).split(" · ")[1];
    $("timeOfDay").value = Math.floor(viewClock() / 60) % 1440;
    $("previewBolt").disabled = scene.skyWeather === "clear";
    $("pause").textContent = G.paused ? t("Resume [P]") : t("Pause [P]");
    $("pause").setAttribute("aria-pressed", String(G.paused));
    $("pause-banner").hidden = !G.paused;
    const percent = Math.round(G.throttle * 100);
    throttle.setAttribute("aria-valuenow", percent);
    throttle.setAttribute(
      "aria-valuetext",
      percent === 0 ? t("Engine idle") : percent + t(" percent ahead"),
    );
    throttle.setAttribute("aria-disabled", String(!!blocked));
    throttle.style.setProperty(
      "--throttle",
      G.approach ? (G.throttle + 0.35) / 1.35 : G.throttle,
    );
    $("throttleUp").disabled =
      blocked || (G.destination !== null && G.throttle >= 1);
    $("throttleDown").disabled =
      blocked ||
      G.destination === null ||
      G.throttle <= (G.approach ? -0.35 : 0);
    $("throttleValue").textContent = percent + "%";
    $("stop").disabled = blocked || G.destination === null;
    $("speed").textContent = G.speed.toFixed(1);
    updateCoursePreview();
    updateResourceHUD();
    $("status").textContent = G.recovery
      ? t("Recovery")
      : G.paused
        ? t("Paused")
        : G.reveal
          ? t("Catch aboard")
          : G.work
            ? L(
                G.work.kind + " line",
                G.work.kind === "setting" ? "Setter line" : "Haler line",
              )
            : G.waitUntil !== null
              ? t("Waiting")
              : port
                ? t("Moored")
                : ground
                  ? t("On the ground")
                  : G.throttle === 0
                    ? t("Engine idle")
                    : t("Underway");
    const destination = WAYPOINTS.find((w) => w.position === G.destination);
    $("location").textContent = port
      ? portAt(G).name
      : ground
        ? ground.name
        : destination
          ? L("To ", "Mot ") + destination.name
          : t("Offshore");
    const distance = destination ? remainingMiles(G) : 0,
      minutes = G.throttle
        ? Math.ceil((distance / (G.throttle * 8)) * 60)
        : null;
    $("routeDetail").textContent = destination
      ? L(
          `${distance.toFixed(1)} nm remaining · ${minutes === null ? "engine idle" : durationText(minutes * 60) + " at this throttle"}`,
          `${distance.toFixed(1)} nm igjen · ${minutes === null ? "motor i fri" : durationText(minutes * 60) + " med dette pådraget"}`,
        )
      : ground
        ? t(ground.description) +
          L(". Set, soak, return.", ". Sett lina, la lina stå, kom tilbake.")
        : t(
            "Select a location for distance, sea forecast and course confirmation.",
          );
    $("conditions").textContent =
      (scene.skyWeather === "clear" ? t("Clear") : t("Overcast")) +
      " · " +
      WEATHER[scene.weatherName].level +
      "/5 · " +
      t(WEATHER[scene.weatherName].name).toLowerCase() +
      t(" · deck lights ") +
      (P.blight ? (light.day < 0.65 ? t("on") : "auto") : t("off"));
    $("timeNote").textContent = DEV.holdTime
      ? t("Lighting preview held")
      : L(`1 sec = ${G.timeScale * 2} min`, `1 sek = ${G.timeScale * 2} min`);
    rateButtons.forEach((b) => {
      const active = +b.dataset.rate === G.timeScale;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
      b.disabled = G.paused || !!G.recovery || !!G.reveal;
    });
    updateFishingHUD();
    updateHandlingHUD();
    updateDashboard();
    updateGraphicsReadout();
    const [x, y] = vesselMapPoint(G);
    for (const id of ["mapBoat", "mapBoatHalo"]) {
      $(id).setAttribute("cx", x);
      $(id).setAttribute("cy", y);
    }
  }
  function showArrival() {
    if (!G.arrival) return;
    const place = WAYPOINTS.find((w) => w.id === G.arrival);
    notice(
      () =>
        place.name +
        L(
          place.kind === "port" ? ". Moored." : ". On station.",
          place.kind === "port" ? ". Fortøyd." : ". På feltet.",
        ),
      () =>
        place.kind === "port"
          ? L(
              "Land the catch, provision Nordavind, and check the lines left offshore.",
              "Lever fangsten, bunkre og ta om bord proviant. Se etter bruket som står igjen ute.",
            )
          : place.kind === "danger"
            ? L(
                "Exposed water. No fishing station here. Plan your next passage on the chart.",
                "Utsatt farvann. Ingen fiskeplass her. Velg neste kurs på kartet.",
              )
            : t(place.description) +
              L(
                ". Work a line here, or carry on to another ground.",
                ". Sett bruket her, eller gå videre til neste grunn.",
              ),
    );
    G.arrival = null;
  }
  let holdSignature = "",
    chartSignature = "";
  function visibleHold() {
    if (!G.reveal) return G.hold;
    const r = G.reveal,
      ids = r.rows.slice(0, r.shown).map((row) => row.id);
    return [...r.beforeHold, ...r.fish.filter((f) => ids.includes(f.id))];
  }
  function renderHold(fish) {
    const signature = JSON.stringify(fish.map((f) => [f.id, f.kg]));
    if (signature === holdSignature) return;
    holdSignature = signature;
    const crates = Array.from({ length: 24 }, () => ({
      units: 0,
      species: {},
    }));
    let index = 0;
    for (const f of fish) {
      let remaining = Math.round(f.kg * 10);
      while (remaining > 0 && index < 24) {
        const c = crates[index],
          add = Math.min(100 - c.units, remaining);
        c.units += add;
        c.species[f.id] = (c.species[f.id] || 0) + add;
        remaining -= add;
        if (c.units === 100) index++;
      }
    }
    $("holdGrid").innerHTML = crates
      .map((c, i) => {
        const ids = Object.keys(c.species).sort(
            (a, b) => speciesOf(b).price - speciesOf(a).price,
          ),
          s = ids.length ? speciesOf(ids[0]) : null,
          label =
            L(
              `Crate ${i + 1}: ${c.units / 10} / 10 kg`,
              `Kasse ${i + 1}: ${c.units / 10} / 10 kg`,
            ) +
            (s
              ? " · " +
                ids
                  .map((id) => `${speciesOf(id).name} ${c.species[id] / 10} kg`)
                  .join(", ")
              : t(" · empty"));
        return `<div class="crate" role="img" aria-label="${label}" title="${label}" style="--fish-color:${s ? s.color : "#52634b"}"><div class="crate-fill" style="height:${c.units}%"></div>${s ? fishIcon(s.id) : ""}</div>`;
      })
      .join("");
  }
  function updateFishingHUD() {
    const l = selectedLine(G),
      w = G.work,
      blocked = G.paused || !!G.recovery || !!G.reveal,
      reason = reasonText(lineWorkReason(G));
    lineButtons.forEach((b) => {
      const line = G.lines.find((l) => l.id === +b.dataset.line),
        selected = line.id === G.selectedLine;
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed", String(selected));
      b.disabled = !!w || !!G.reveal;
      $("lineName" + line.id).textContent =
        line.state === "aboard" ? t("Aboard · ready") : lineGround(line).name;
      $("lineDetail" + line.id).textContent =
        line.state === "soaking"
          ? durationText(line.soak) + t(" soaking")
          : line.state === "aboard"
            ? t("40 hooks · baited")
            : L(line.state, line.state === "setting" ? "setter" : "haler") +
              "…";
    });
    let info = reason || t("40 baited hooks. Try a 2–6 hour soak.");
    if (l.state === "soaking" && !reason)
      info =
        durationText(l.soak) +
        t(" in the water. ") +
        (l.soak < 7200
          ? t("Give it time.")
          : l.soak < 21600
            ? t("A useful soak. Haul when ready.")
            : l.soak < 28800
              ? t("Returns are slowing.")
              : t("Bait spent; you may lose fish."));
    if (w) {
      const progress = 1 - w.remaining / w.total;
      info =
        w.kind === "setting"
          ? t("Paying out hooks.")
          : progress < 0.35
            ? t("Taking the strain…")
            : progress < 0.72
              ? t("Floats coming aboard…")
              : w.catch.some((f) => f.id === "storskrei")
                ? t("Something heavy below…")
                : t("Silver moving under the surface…");
      info +=
        " " + Math.ceil(w.remaining / 60) + L("m remaining.", " min igjen.");
    }
    $("lineInfo").textContent = info;
    $("lineAction").textContent = w
      ? w.kind === "setting"
        ? t("Setting…")
        : t("Hauling…")
      : l.state === "soaking"
        ? t("Haul line · 30m")
        : t("Set line · 15m");
    $("lineAction").disabled = !!reason;
    $("waitHour").disabled =
      blocked ||
      !!w ||
      !groundAt(G) ||
      !G.lines.some((l) => l.state === "soaking");
    $("waitHour").textContent =
      G.waitUntil !== null ? t("End wait") : t("Wait 1h");
    $("fishingProgress").hidden = !w && G.waitUntil === null;
    $("fishingProgress").value = w
      ? 1 - w.remaining / w.total
      : G.waitUntil !== null
        ? 1 - (G.waitUntil - G.clock) / 3600
        : 0;
    const fish = visibleHold(),
      totals = catchTotals(fish);
    renderHold(fish);
    $("holdWeight").textContent = totals.kg.toFixed(1) + " / 240 kg";
    $("holdValue").textContent = totals.count
      ? `${totals.count} ${L("fish", "fisk")} · ${money(totals.value)}${fish.some((f) => catchQuality(f) < 1) ? t(" · freshness reduced") : ""}`
      : t("Empty · 10 kg per crate");
    $("cash").textContent = money(G.cash);
    $("sellCatch").disabled = blocked || !!w || !atPort(G) || !G.hold.length;
    $("sellCatch").textContent =
      atPort(G) && G.hold.length
        ? totals.value
          ? L("Sell · ", "Lever · ") + money(totals.value)
          : t("Discard spoiled catch")
        : L("Land catch in port", "Lever fangsten i havn");
    const signature = G.lines
      .map((l) => `${l.state}/${l.groundId}/${Math.floor(l.soak / 60)}`)
      .join("|");
    if (signature !== chartSignature) {
      chartSignature = signature;
      $("chartLines").innerHTML = G.lines
        .filter((l) => l.groundId)
        .map((l) => {
          const g = lineGround(l),
            x = g.map[0] + 13,
            y = g.map[1] + 9;
          return `<g><path d="M${x} ${y - 4}l4 4-4 4-4-4Z" fill="#edc58a"/><text x="${x + 3}" y="${y + 15}" style="fill:#80482b" text-anchor="start">${L("Longline", "Line")} ${l.id === 1 ? "A" : "B"} · ${durationText(l.soak)}</text></g>`;
        })
        .join("");
    }
  }
  function renderReveal(animate) {
    const r = G.reveal,
      rows = r.rows.slice(0, r.shown),
      complete = r.shown === r.rows.length,
      current = rows.at(-1),
      species = current ? speciesOf(current.id) : null;
    $("catchEyebrow").textContent =
      `${GROUNDS.find((g) => g.id === r.groundId).name} / ${L("longline", "line")} ${r.lineId === 1 ? "A" : "B"} / ${L("haul", "haling")} ${r.number}`;
    $("catchTitle").textContent = species
      ? species.rarity === "Rare"
        ? t("Storskrei on the line.")
        : species.name + t(" aboard.")
      : r.rows.length
        ? t("What came up?")
        : t("A quiet line.");
    $("catchSummary").textContent = L(
      `Soaked ${durationText(r.soak)} · ${Math.round(r.soak ? (r.darkSoak / r.soak) * 100 : 0)}% after dark`,
      `Stått ${durationText(r.soak)} · ${Math.round(r.soak ? (r.darkSoak / r.soak) * 100 : 0)} % i mørket`,
    );
    const stage = $("catchStage");
    stage.className = species?.rarity === "Rare" ? "rare" : "";
    stage.style.setProperty("--fish-color", species?.color || "#8a9f8b");
    stage.innerHTML =
      fishIcon(species?.id || "cod", species ? "" : "concealed") +
      `<span class="rarity-badge">${species ? t(species.rarity) + " / " + species.name : r.rows.length ? t("Below the surface") : t("No fish this time")}</span>`;
    if (animate) {
      void stage.offsetWidth;
      stage.classList.add("revealing");
    }
    $("catchRows").innerHTML = rows
      .map((row) => {
        const s = speciesOf(row.id);
        return `<div class="catch-row" style="--fish-color:${s.color}"><div><b>${s.name} / ${t(s.rarity)}</b><small>${row.count} ${L("fish", "fisk")} · ${row.kg.toFixed(1)} kg</small></div><span>${money(row.value)}</span></div>`;
      })
      .join("");
    const ids = rows.map((r) => r.id),
      totals = catchTotals(r.fish.filter((f) => ids.includes(f.id)));
    $("catchWeight").textContent = totals.kg.toFixed(1) + t(" kg revealed");
    $("catchValue").textContent = money(totals.value);
    const released = catchTotals(r.released);
    $("catchNote").textContent = !complete
      ? t("The catch is coming over the rail. Each reveal fills your hold.")
      : released.count
        ? L(
            `${released.kg.toFixed(1)} kg released: insufficient hold space. Higher-value species were kept first.`,
            `${released.kg.toFixed(1)} kg gikk ut igjen. Ikke plass i rommet. Fisken med høyest verdi ble beholdt.`,
          )
        : r.rows.length
          ? t("Catch secured. Land it in port, or continue the circuit.")
          : t("The gear is back aboard. Try another ground or a longer soak.");
  }
  function showFishingEvents() {
    if (G.event) {
      const e = G.event;
      if (e.kind === "lineSet")
        notice(
          () =>
            L(
              e.title,
              `Line ${e.lineId === 1 ? "A" : "B"} står på ${e.ground}.`,
            ),
          e.text,
        );
      else if (e.kind === "sale")
        notice(
          () =>
            L(
              e.title,
              e.sale.kg >= 60
                ? "Lange timer. Tunge kasser."
                : "Fangsten er levert.",
            ),
          () =>
            L(
              e.text,
              `${e.sale.kg.toFixed(1)} kg levert. ${money(e.sale.value)} i kassa. ${e.linesOut ? "Bruket fisker fortsatt der ute." : "Kassene er tomme."}`,
            ),
        );
      else notice(e.title, e.text);
      G.event = null;
    }
    if (G.reveal && !$("catchDialog").open) {
      renderReveal(false);
      HELM.revealAt = scene.now;
      $("catchDialog").show();
      crew(
        () =>
          L(
            G.reveal?.fish.length >= 20
              ? "The line is full."
              : "Over Nordavind’s rail.",
            G.reveal?.fish.length >= 20 ? "Lina står full." : "Over rekka.",
          ),
        "The crew is sorting the catch.",
        4,
      );
    }
  }
  $("harbourToggle").onclick = () =>
    togglePanel("harbourPanel", "harbourToggle");
  const serviceNames = {
    fuel: "Fuel tank filled",
    supplies: "Provisions aboard",
    repair: "Hull repaired",
    rest: "Crew rested",
    repay: "Debt payment recorded",
  };
  for (const kind of Object.keys(serviceNames))
    $("service-" + kind).onclick = () => {
      const result = serviceBoat(G, kind);
      if (!result) return;
      leavePreview();
      crew(
        () => t(serviceNames[kind]) + ".",
        () =>
          `${money(result.cost)} · ${result.borrowed ? money(result.borrowed) + t(" borrowed") : t("paid from cash")}${result.hours ? " · " + result.hours + t(" hours passed") : ""}.`,
        8,
      );
      updateHUD();
    };
  for (const [id, key] of [
    ["testFuel", "fuel"],
    ["testHull", "hull"],
    ["testSupplies", "supplies"],
  ])
    $(id).oninput = (e) => {
      if (G.recovery) return;
      G[key] = +e.target.value;
      updateHUD();
    };
  function updateResourceHUD() {
    const values = [
      ["fuelGauge", "FUEL", G.fuel.toFixed(0) + " / 180 L", G.fuel / 180],
      ["hullGauge", "HULL", Math.ceil(G.hull) + "%", G.hull / 100],
      [
        "supplyGauge",
        "PROVISIONS",
        G.supplies.toFixed(1) + t(" days"),
        G.supplies / 4,
      ],
      ["crewGauge", "CREW", Math.ceil(G.crewHealth) + "%", G.crewHealth / 100],
    ];
    for (const [id, label, value, ratio] of values) {
      $(id).textContent = value;
      $(id).style.setProperty("--level", Math.round(ratio * 100) + "%");
      $(id).classList.toggle("low", ratio <= 0.25);
    }
    $("resourceWarning").textContent = G.recovery
      ? t("Distress call active")
      : G.hull < 40
        ? t("Hull unsafe — return for repairs")
        : G.fuel < 45
          ? t("Low fuel — allow for the return")
          : G.supplies < 1
            ? t("Low provisions — return before they run out")
            : "";
    $("harbourToggle").disabled = !!G.recovery;
    $("pause").disabled = !!G.recovery;
    $("accountCash").textContent = money(G.cash);
    $("accountDebt").textContent = money(G.debt);
    const port = atPort(G);
    $("harbourLocation").textContent = port
      ? "Nordavind / " + portAt(G).name
      : L("Nordavind / return to port", "Nordavind / gå til havn");
    $("harbourAdvice").textContent =
      reasonText(departureReason(G)) ||
      t(
        "Land the catch at the fiskemottak before repairs or rest. Your lines keep soaking offshore.",
      );
    for (const kind of Object.keys(serviceNames)) {
      const cost = serviceQuote(G, kind),
        borrowed = Math.max(0, cost - G.cash),
        b = $("service-" + kind);
      b.disabled = !port || !!G.recovery || G.paused || !cost;
      b.textContent =
        {
          fuel: t("Fill tank"),
          supplies: t("Stock 4 days"),
          repair: t("Repair hull · 6h"),
          rest: t("Rest +50 health · 1 day"),
          repay: t("Pay down loan"),
        }[kind] + (cost ? " · " + money(cost) : t(" · ready"));
      $("credit-" + kind).textContent = cost
        ? borrowed
          ? t("Includes ") + money(borrowed) + t(" new borrowing")
          : t("Paid from cash")
        : t("No service needed");
    }
    for (const [id, key] of [
      ["testFuel", "fuel"],
      ["testHull", "hull"],
      ["testSupplies", "supplies"],
    ])
      if (document.activeElement !== $(id)) $(id).value = G[key];
  }
  const recoveryDialog = $("recoveryDialog");
  recoveryDialog.addEventListener("cancel", (e) => e.preventDefault());
  function presentRecoveryReport(r) {
    $("recoveryTitle").textContent =
      r.kind === "fuel"
        ? t("The engine fell silent.")
        : r.kind === "medical"
          ? t("The crew came home first.")
          : t("The crew is safe. The boat is coming home.");
    $("recoveryStory").textContent =
      r.kind === "fuel"
        ? `Out of fuel ${r.position < 0.1 ? "less than 0.1" : r.position.toFixed(1)} nm from ${r.port}, you waited ${r.waitDays < 1 ? r.waitDays * 24 + t(" hours") : r.waitDays + " " + (r.waitDays === 1 ? "day" : "days")} for help. A workboat then towed Nordavind to ${r.port}, the nearest harbour. The tow took ${r.towHours < 1 ? "less than an hour" : r.towHours.toFixed(1) + t(" hours")}.`
        : `The helicopter evacuated the crew ${r.kind === "hull" ? "before the boat could sink" : "for medical care"}. A salvage crew secured and recovered Nordavind. Nordavind reached ${r.port} ${r.waitDays} ${r.waitDays === 1 ? "day" : "days"} later, with ${r.towHours < 1 ? "a short tow into harbour" : r.towHours.toFixed(1) + " hours under tow"}.`;
    const lines = [
      `${r.totalHours.toFixed(1)} hours lost.` +
        (G.lines.some((l) => l.state === "soaking")
          ? " Your deployed fishing lines kept soaking."
          : ""),
      r.lostKg > 0
        ? `${r.lostKg.toFixed(1)} kg of catch ${r.kind === "fuel" ? "spoiled without cooling" : "was lost during recovery"}.`
        : r.aboardKg
          ? `${r.aboardKg.toFixed(1)} kg of catch retained; a longer wait would have spoiled it.`
          : t("No catch was aboard."),
      r.hullDamage > 0
        ? `${r.hullDamage.toFixed(0)}% additional hull damage ${r.kind === "fuel" ? "while adrift in " + r.seaLevel + "/5 seas" : "during salvage"}. Hull now ${Math.ceil(G.hull)}%.`
        : r.kind === "fuel"
          ? t("Sheltered conditions spared the hull.")
          : t("The boat was recovered afloat, but still needs repairs."),
      r.healthDamage > 0
        ? `Provisions ran out. Crew health fell ${r.healthDamage.toFixed(0)} points to ${Math.ceil(G.crewHealth)}%.`
        : t("The crew is safe. ") +
          (r.kind === "fuel"
            ? t("Provisions lasted until help arrived.")
            : t("They were ashore during recovery.")),
      `Recovery bill: ${money(r.cost)}. ${money(r.paid)} paid; ${money(r.borrowed)} added to debt.`,
      `Repairs to full condition: ${money(r.repairQuote)}. Arrange these at the harbour; any cash shortfall can be borrowed.`,
    ];
    if (language === "nb") {
      const wait = durationText(r.waitDays * 86400),
        tow = durationText(r.towHours * 3600);
      $("recoveryStory").textContent =
        r.kind === "fuel"
          ? `Tanken var tom ${r.position < 0.1 ? "under 0,1" : r.position.toFixed(1)} sjømil fra ${r.port}. Dere ventet ${wait} før hjelpen kom. En arbeidsbåt tok Nordavind på slep. Slepet inn tok ${tow}.`
          : `Helikopteret tok mannskapet i land ${r.kind === "hull" ? "før hun kunne synke" : "for legehjelp"}. Bergingsfolk sikret skøyta. Nordavind kom til ${r.port} etter ${r.waitDays} døgn og ${tow} på slep.`;
      lines.splice(
        0,
        lines.length,
        `${durationText(r.totalHours * 3600)} gikk tapt.${G.lines.some((l) => l.state === "soaking") ? " Bruket ble stående i sjøen." : ""}`,
        r.lostKg > 0
          ? `${r.lostKg.toFixed(1)} kg fangst ${r.kind === "fuel" ? "ble bedervet uten kjøling" : "gikk tapt under bergingen"}.`
          : r.aboardKg
            ? `${r.aboardKg.toFixed(1)} kg fangst ble berget. Mer venting ville ødelagt den.`
            : "Lasterommet var tomt.",
        r.hullDamage > 0
          ? `Skroget tok ${r.hullDamage.toFixed(0)} % mer skade ${r.kind === "fuel" ? "mens dere drev i sjøgang " + r.seaLevel + "/5" : "under bergingen"}. Tilstand nå: ${Math.ceil(G.hull)} %.`
          : r.kind === "fuel"
            ? "Dere lå i le. Skroget holdt."
            : "Hun ble berget flytende. Skroget må repareres.",
        r.healthDamage > 0
          ? `Provianten tok slutt. Mannskapets helse falt ${r.healthDamage.toFixed(0)} poeng til ${Math.ceil(G.crewHealth)} %.`
          : r.kind === "fuel"
            ? "Provianten holdt til hjelpen kom. Mannskapet er i sikkerhet."
            : "Mannskapet var i land mens skøyta ble berget.",
        `Bergingen kostet ${money(r.cost)}. ${money(r.paid)} fra kassa. ${money(r.borrowed)} lagt til gjelda.`,
        `Full reparasjon: ${money(r.repairQuote)}. Gå på slipp i havna. Mangler det penger, må resten lånes.`,
      );
    }
    $("recoveryDetails").replaceChildren(
      ...lines.map((text) => {
        const p = document.createElement("p");
        p.textContent = text;
        return p;
      }),
    );
    recoveryDialog.classList.add("reported");
    $("recoveryReturn").disabled = false;
    $("recoveryReturn").focus();
  }
  function updateRecovery(dt) {
    const r = G.recovery;
    if (!r) return;
    if (!scene.recoveryVisual) {
      scene.recoveryVisual = { elapsed: 0 };
      HELM.holding = false;
      HELM.hold = 0;
      closePanels();
      leavePreview();
      $("catchDialog").close();
      recoveryDialog.classList.remove("visible", "reported");
      $("recoveryReturn").disabled = true;
      if (r.kind !== "fuel")
        crew(
          "Mayday acknowledged. Helicopter inbound.",
          r.kind === "hull"
            ? t("Water is coming in. Prepare to leave the boat.")
            : t("Crew health is critical. Prepare for evacuation."),
          8,
        );
    }
    scene.recoveryVisual.elapsed += dt;
    const delay = r.kind === "fuel" ? 0 : 8;
    if (scene.recoveryVisual.elapsed >= delay && !recoveryDialog.open) {
      recoveryDialog.showModal();
      requestAnimationFrame(() => recoveryDialog.classList.add("visible"));
    }
    if (scene.recoveryVisual.elapsed >= delay + 1.7 && r.phase === "waiting") {
      resolveRecovery(G);
      renderer.resetBoat();
      HELM.crest = 0;
      HELM.impact = 0;
      HELM.swellClock = 30.9;
      presentRecoveryReport(r);
      updateHUD();
    }
  }
  $("recoveryReturn").onclick = () => {
    if (!acknowledgeRecovery(G)) return;
    recoveryDialog.close();
    scene.recoveryVisual = null;
    updateHUD();
    togglePanel("harbourPanel", "harbourToggle");
  };
  function closePanels() {
    if ($("chartPanel").open) $("chartPanel").close();
    for (const id of ["tools", "harbourPanel"]) $(id).hidden = true;
    for (const id of ["chartToggle", "settings", "harbourToggle"])
      $(id).setAttribute("aria-expanded", "false");
  }
  function togglePanel(id, button) {
    const open = $(id).hidden;
    closePanels();
    $(id).hidden = !open;
    $(button).setAttribute("aria-expanded", String(open));
  }
  $("autoSea").onchange = (e) => {
    HELM.autoSea = e.target.checked;
  };
  const NB_EN = Object.fromEntries(
    Object.entries(NB).map(([en, nb]) => [nb, en]),
  );
  let lastCrewMessage = null;
  function renderCrewMessage() {
    const { title, text } = lastCrewMessage;
    $("crewToast").replaceChildren();
    const strong = document.createElement("span");
    strong.textContent = t(typeof title === "function" ? title() : title);
    $("crewToast").append(strong);
    if (text) {
      const small = document.createElement("small");
      small.textContent = t(typeof text === "function" ? text() : text);
      $("crewToast").append(small);
    }
  }
  function crew(title, text = "", seconds = 6) {
    lastCrewMessage = {
      title: typeof title === "string" ? (NB_EN[title] ?? title) : title,
      text: typeof text === "string" ? (NB_EN[text] ?? text) : text,
    };
    renderCrewMessage();
    HELM.toastUntil = scene.now + seconds;
    $("crewToast").hidden = false;
  }
  function handlingAction() {
    if (G.paused || G.recovery || G.reveal || G.work) return false;
    closePanels();
    if (G.approach) return takeStation(G);
    if (!reasonText(lineWorkReason(G))) {
      const started = startLineWork(G);
      if (started) {
        leavePreview();
        notice(
          G.work.kind === "setting"
            ? t("Paying out the line.")
            : t("Taking the strain."),
          t("Stay on station. The crew has the deck."),
        );
      }
      return started;
    }
    return false;
  }
  const contextAction = $("contextAction");
  contextAction.title = t(
    "Hold E or hold this button. Keyboard alternative: focus the button and press Enter.",
  );
  contextAction.onpointerdown = (e) => {
    if (contextAction.disabled) return;
    e.preventDefault();
    contextAction.setPointerCapture(e.pointerId);
    HELM.holding = true;
  };
  contextAction.onpointerup = contextAction.onpointercancel = () => {
    HELM.holding = false;
    HELM.hold = 0;
  };
  contextAction.onclick = (e) => {
    if (e.detail === 0) handlingAction();
  };
  addEventListener("keydown", (e) => {
    if (introOpen || $("chartPanel").open || G.recovery) return;
    if (
      e.key.toLowerCase() === "e" &&
      !e.target.matches("input,select,textarea")
    ) {
      e.preventDefault();
      HELM.holding = true;
    }
  });
  addEventListener("keyup", (e) => {
    if (e.key.toLowerCase() === "e") {
      HELM.holding = false;
      HELM.hold = 0;
    }
  });
  addEventListener("blur", () => {
    HELM.holding = false;
    HELM.hold = 0;
  });
  function updateHandling(dt) {
    if (G.paused || G.recovery) {
      updateAudio();
      return;
    }
    if (!DEV.holdTime) advanceApproach(G, dt);
    if (HELM.autoSea && !DEV.holdTime) {
      scene.weatherName = weatherAt(G.position);
      $("weather").value = scene.weatherName;
      P.wind = WEATHER[scene.weatherName].wind;
    }
    HELM.liveWaves +=
      (WEATHER[scene.weatherName].waves - HELM.liveWaves) *
      (1 - Math.exp(-dt * 0.35));
    HELM.impact = Math.max(0, HELM.impact - dt * 1.4);
    const underway =
      G.destination !== null && !G.approach && !G.reveal && !DEV.holdTime;
    const swell = DEV.holdTime
      ? { started: false, hit: false }
      : advanceSwell(HELM, WEATHER[scene.weatherName], underway, dt);
    if (HELM.swellPhase >= 0) HELM.front = renderer.swellFront(HELM.swellPhase);
    if (swell.started) {
      G.timeScale = 1;
      crew(
        "Steep set coming. Ease her back.",
        () =>
          L(
            `Aim below ${WEATHER[scene.weatherName].safe} kn through the crest.`,
            `«Han aukar på. Ta ned farta.» — Lars, bas. Under ${WEATHER[scene.weatherName].safe} knop over sjøen.`,
          ),
        8,
      );
    }
    if (swell.hit) {
      audio.splash(G, 0.5 + HELM.liveWaves * 0.5 + Math.abs(G.speed) * 0.06);
      renderer.splash(40 + Math.abs(G.speed) * 10);
      const severity = applySwellImpact(
        G,
        WEATHER[scene.weatherName].safe,
        WEATHER[scene.weatherName].level,
      );
      if (severity) {
        HELM.impact = severity;
        crew(
          "Bow slammed. Hull damaged.",
          () =>
            L(
              `Hull ${Math.ceil(G.hull)}%. Ease back before the next steep set.`,
              `Skrog ${Math.ceil(G.hull)} %. Slakk av før neste brottsjø.`,
            ),
          5,
        );
        renderer.splash(0, severity);
      } else crew("Easy over the crest.", t("Keep her steady."), 3);
    }
    if (HELM.holding && !contextAction.disabled) {
      HELM.hold += dt;
      if (HELM.hold >= 0.85) {
        handlingAction();
        HELM.holding = false;
        HELM.hold = 0;
      }
    } else HELM.hold = 0;
    contextAction.style.setProperty(
      "--hold-progress",
      Math.round((HELM.hold / 0.85) * 100) + "%",
    );
    $("crewToast").hidden = scene.now > HELM.toastUntil;
    $("impactShade").style.opacity = HELM.impact * 0.7;
    if (G.reveal && $("catchDialog").open) {
      const r = G.reveal,
        elapsed = scene.now - HELM.revealAt,
        target = Math.min(
          r.rows.length,
          Math.max(0, Math.floor((elapsed - 1) / 2.7) + 1),
        );
      if (target > r.shown) {
        r.shown = target;
        HELM.fishAt = scene.now;
        HELM.fishId = r.rows[target - 1].id;
        renderReveal(true);
      }
      if (elapsed > 1 + r.rows.length * 2.7 + 2) {
        const kg = catchTotals(r.fish).kg,
          released = catchTotals(r.released).kg;
        G.reveal = null;
        $("catchDialog").close();
        notice(
          () =>
            L(kg.toFixed(1) + " kg stowed.", kg.toFixed(1) + " kg i rommet."),
          () =>
            released
              ? L(
                  released.toFixed(1) + " kg released: hold space ran out.",
                  released.toFixed(1) + " kg gikk ut igjen. Rommet er fullt.",
                )
              : t("Catch secured. Continue the circuit or land it in port."),
        );
      }
    }
    updateAudio();
  }
  function updateHandlingHUD() {
    if (G.recovery) {
      $("status").textContent = t("Distress");
      contextAction.disabled = true;
      contextAction.textContent = t("Rescue in progress");
      $("seamanship").textContent = t("Coastguard responding");
      $("handlingHint").textContent = t("Nordavind will be recovered.");
      return;
    }
    const a = G.approach,
      w = G.work,
      blocked = G.paused || !!G.recovery || !!G.reveal || !!w;
    contextAction.hidden = !a;
    $("approachGauge").hidden = !a;
    if (a) {
      const distance = Math.abs(Math.round(a.offset)),
        inZone = Math.abs(a.offset) <= 24;
      $("approachBoat").style.left =
        clamp(50 + (a.offset / 240) * 100, 0, 98) + "%";
      $("seamanship").textContent = inZone
        ? t("Alongside the marker")
        : a.offset > 0
          ? distance + L(" m past the marker", " m forbi merket")
          : distance + L(" m to the marker", " m til merket");
      $("handlingHint").textContent = canTakeStation(G)
        ? t("In position. Hold E to take station.")
        : inZone
          ? t("Ease to idle. Below 1.8 kn to take station.")
          : a.offset > 24
            ? t("↓ past idle for astern. Back down gently.")
            : t("Ahead gently. Ease to idle as the marker comes alongside.");
    } else if (w) {
      $("seamanship").textContent =
        w.kind === "setting" ? t("Crew setting line") : t("Crew hauling line");
      $("handlingHint").textContent = $("lineInfo").textContent;
    } else if (G.reveal) {
      $("seamanship").textContent = t("Catch over the rail");
      $("handlingHint").textContent = t(
        "The crew is sorting skrei for the landing.",
      );
    } else if (G.destination !== null) {
      $("seamanship").textContent =
        HELM.swellPhase >= 0
          ? t("Steep swell crossing")
          : Math.abs(G.speed) < 0.1
            ? t("Engine idle")
            : t("Making passage");
      $("handlingHint").textContent =
        HELM.swellPhase >= 0
          ? L(
              `Ease below ${WEATHER[scene.weatherName].safe} kn.`,
              `Slakk av til under ${WEATHER[scene.weatherName].safe} knop.`,
            )
          : $("routeDetail").textContent;
    } else {
      $("seamanship").textContent = atPort(G)
        ? L("Moored at ", "Fortøyd i ") + portAt(G).name
        : t("Holding station");
      $("handlingHint").textContent = atPort(G)
        ? t("Open the chart to choose your next ground.")
        : selectedLine(G).state === "soaking"
          ? durationText(selectedLine(G).soak) +
            L(
              " soaking · haul now or work another ground.",
              " i sjøen · hal nå, eller prøv en annen grunn.",
            )
          : t("Hold E to set your line. Then leave it to soak.");
    }
    contextAction.textContent = a
      ? t("Hold E · Take station")
      : w
        ? t("Crew working…")
        : atPort(G)
          ? t("Choose a course on the chart")
          : selectedLine(G).state === "soaking"
            ? t("Hold E · Haul line")
            : t("Hold E · Set line");
    contextAction.disabled =
      blocked || (a ? !canTakeStation(G) : !!reasonText(lineWorkReason(G)));
    rateButtons.forEach((b) => {
      if (a || HELM.swellPhase >= 0) b.disabled = true;
    });
    if (a && !G.paused) $("status").textContent = t("Approaching");
    $("throttleValue").textContent =
      G.throttle < 0
        ? Math.round(-G.throttle * 100) + t("% ASTERN")
        : G.throttle === 0
          ? t("IDLE")
          : Math.round(G.throttle * 100) + "%";
    throttle.setAttribute("aria-valuemin", a ? "-35" : "0");
    throttle.setAttribute(
      "aria-valuetext",
      G.throttle < 0
        ? Math.round(-G.throttle * 100) + t(" percent astern")
        : G.throttle === 0
          ? t("Idle")
          : Math.round(G.throttle * 100) + t(" percent ahead"),
    );
    $("speed").textContent =
      Math.abs(G.speed).toFixed(1) + (G.speed < -0.05 ? " R" : "");
    $("leverRange").textContent = a ? t("ASTERN / AHEAD") : t("STOP / AHEAD");
    if (groundAt(G) && !blocked && reasonText(lineWorkReason(G)))
      $("handlingHint").textContent = reasonText(lineWorkReason(G));
  }
  function tick(ms) {
    if (G.paused) return;
    const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000));
    last = ms;
    if (!introOpen && !DEV.holdTime)
      advanceFishing(
        G,
        dt * 120 * G.timeScale,
        HELM.autoSea ? null : WEATHER[scene.weatherName].level,
      );
    scene.now += dt;
    scene.frame++;
    if (!introOpen) updateHandling(dt);
    updateRecovery(dt);
    renderer.draw(dt);
    showArrival();
    showFishingEvents();
    updateHUD();
    rafId = requestAnimationFrame(tick);
  }
  addEventListener("resize", resize);
  const dashboardObserver = new ResizeObserver(() => resize());
  dashboardObserver.observe($("helm"));
  initLanguage();
  renderer.start();
  updateHUD();
  $("introDialog").showModal();
  last = performance.now();
  rafId = requestAnimationFrame(tick);
  // Development inspection only, not a persistence API.
  window.__voyage = {
    G,
    ROUTE,
    advanceVoyage,
    advanceFishing,
    startLineWork,
    startWait,
    sellCatch,
    rollCatch,
    catchTotals,
    setCourse,
    daylightAt,
    calendarText,
  };
}

try {
  main();
} catch (error) {
  const el = document.createElement("div");
  el.id = "err";
  el.textContent = error.message;
  document.body.appendChild(el);
  console.error(error);
}
