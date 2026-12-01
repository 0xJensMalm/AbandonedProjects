// Simulation only: no DOM, audio, graphics, timers or session singleton.
import {
  PORT,
  PORTS,
  GROUNDS,
  DANGERS,
  WAYPOINTS,
  ROUTE,
  WEATHER,
  SPECIES,
  FISHING,
  VESSEL,
} from "./content/world.js";
import { SEA_NODES, SEA_EDGES } from "./content/geography.js";
import { voices, reports } from "./content/story.js";

const chartMiles = (a, b) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]) / ROUTE.unitsPerMile;

const portAt = (state) =>
  state.destination === null
    ? PORTS.find((p) => p.position === state.position)
    : null;

function positionPoint(position) {
  const exact = WAYPOINTS.find((w) => Math.abs(w.position - position) < 1e-8);
  if (exact) return [...exact.map];
  const sequence = [PORT, ...GROUNDS, ...DANGERS].sort(
    (a, b) => a.position - b.position,
  );
  for (let i = 1; i < sequence.length; i++)
    if (position <= sequence[i].position) {
      const a = sequence[i - 1],
        b = sequence[i],
        f = Math.max(0, (position - a.position) / (b.position - a.position));
      return [
        a.map[0] + (b.map[0] - a.map[0]) * f,
        a.map[1] + (b.map[1] - a.map[1]) * f,
      ];
    }
  return [...sequence.at(-1).map];
}

function pointAlong(points, distance) {
  for (let i = 1; i < points.length; i++) {
    const length = chartMiles(points[i - 1], points[i]);
    if (distance <= length) {
      const f = length ? Math.max(0, distance / length) : 0;
      return points[i - 1].map((v, j) => v + (points[i][j] - v) * f);
    }
    distance -= length;
  }
  return [...points.at(-1)];
}

function vesselMapPoint(state) {
  return state.passage && state.destination !== null
    ? pointAlong(state.passage.points, state.passage.travelled)
    : positionPoint(state.position);
}

function planPassage(state, destination) {
  const end = WAYPOINTS.find((w) => w.position === destination);
  if (!end) return null;
  const nodes = SEA_NODES.map((n) => ({ ...n })),
    edges = SEA_EDGES.map((e) => [...e]);
  const start = vesselMapPoint(state);
  nodes.push({ id: "start", map: start });
  const passage = state.passage;
  if (passage && state.destination !== null) {
    let left = passage.travelled,
      i = 1;
    for (
      ;
      i < passage.points.length - 1 &&
      left > chartMiles(passage.points[i - 1], passage.points[i]);
      i++
    )
      left -= chartMiles(passage.points[i - 1], passage.points[i]);
    // The current sea segment remains traversable in either direction after changing course.
    const joins = passage.joins || [];
    for (const point of [passage.points[i - 1], passage.points[i]]) {
      const real = SEA_NODES.find((n) => chartMiles(n.map, point) < 0.001);
      const targets = real ? [real.id] : joins;
      for (const target of targets)
        if (SEA_NODES.some((n) => n.id === target))
          edges.push(["start", target]);
    }
  } else {
    const at = WAYPOINTS.find((w) => w.position === state.position),
      nearest =
        at ||
        SEA_NODES.slice().sort(
          (a, b) => chartMiles(a.map, start) - chartMiles(b.map, start),
        )[0];
    edges.push(["start", nearest.id]);
  }
  const byId = new Map(nodes.map((n) => [n.id, n])),
    dist = new Map(nodes.map((n) => [n.id, Infinity])),
    prev = new Map(),
    open = new Set(nodes.map((n) => n.id));
  dist.set("start", 0);
  while (open.size) {
    const id = [...open].reduce((a, b) => (dist.get(a) < dist.get(b) ? a : b));
    if (!Number.isFinite(dist.get(id))) break;
    open.delete(id);
    if (id === end.id) break;
    for (const e of edges) {
      if (!e.includes(id)) continue;
      const other = e[0] === id ? e[1] : e[0],
        d = dist.get(id) + chartMiles(byId.get(id).map, byId.get(other).map);
      if (d < dist.get(other)) {
        dist.set(other, d);
        prev.set(other, id);
      }
    }
  }
  if (!Number.isFinite(dist.get(end.id))) return null;
  const ids = [end.id];
  while (ids[0] !== "start") ids.unshift(prev.get(ids[0]));
  const points = ids
    .map((id) => byId.get(id).map)
    .filter((p, i, a) => i === 0 || chartMiles(p, a[i - 1]) > 0.0001);
  if (points.length === 1) points.push([...points[0]]);
  const joins = edges.filter((e) => e[0] === "start").map((e) => e[1]);
  return {
    joins,
    points,
    length: dist.get(end.id),
    travelled: 0,
    startPosition: state.position,
    endPosition: destination,
  };
}

function remainingMiles(state) {
  return state.passage && state.destination !== null
    ? Math.max(0, state.passage.length - state.passage.travelled)
    : state.destination !== null
      ? Math.abs(state.destination - state.position)
      : 0;
}

function nearestHarbour(state) {
  return PORTS.map((port) => ({
    port,
    distance: planPassage(state, port.position).length,
  })).sort((a, b) => a.distance - b.distance)[0];
}

function coastDistance(state) {
  const p = vesselMapPoint(state);
  return Math.min(...PORTS.map((port) => chartMiles(p, port.map)));
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createGameState(seed = 0x51ea50) {
  return {
    clock: 16 * 3600,
    position: 0,
    destination: null,
    approach: null,
    throttle: 0,
    speed: 0,
    timeScale: 1,
    paused: false,
    arrival: null,
    lines: [1, 2].map((id) => ({
      id,
      state: "aboard",
      groundId: null,
      soak: 0,
      darkSoak: 0,
      seed: 0,
    })),
    selectedLine: 1,
    work: null,
    waitUntil: null,
    hold: [],
    cash: 0,
    debt: 9000,
    fuel: 180,
    hull: 100,
    supplies: 4,
    crewHealth: 100,
    recovery: null,
    warnedFuel: false,
    warnedSupplies: false,
    rng: seed >>> 0,
    haulCount: 0,
    reveal: null,
    event: null,
  };
}

function weatherAt(position) {
  return position < 5
    ? "calm"
    : position < 8
      ? "slight"
      : position < 11
        ? "rain"
        : position < 15
          ? "rough"
          : "heavy";
}

function routeForecast(
  state,
  destination,
  automatic = true,
  override = "calm",
) {
  const distance = planPassage(state, destination).length,
    start = Math.min(destination, state.position),
    end = Math.max(destination, state.position);
  const path = [start, end, 5, 8, 11, 15].filter((p) => p >= start && p <= end);
  const peak = automatic
    ? path
        .map((p) => WEATHER[weatherAt(p)])
        .reduce((a, b) => (a.level > b.level ? a : b))
    : WEATHER[override];
  const arrival = WEATHER[automatic ? weatherAt(destination) : override];
  const requested = Math.max(0.15, Math.abs(state.throttle) || 0.6) * 8,
    cruise = Math.min(requested, peak.safe);
  return {
    distance,
    minutes: Math.ceil((distance / cruise) * 60),
    peak,
    arrival,
    cruise,
    requested,
  };
}

const groundAt = (state) =>
  state.destination === null
    ? GROUNDS.find((g) => g.position === state.position)
    : null;

const atPort = (state) => !!portAt(state);

const selectedLine = (state) =>
  state.lines.find((l) => l.id === state.selectedLine);

const lineGround = (line) => GROUNDS.find((g) => g.id === line.groundId);

function setCourse(state, destination) {
  if (
    state.paused ||
    state.work ||
    state.reveal ||
    departureReason(state) ||
    !WAYPOINTS.some((w) => w.position === destination)
  )
    return false;
  if (
    destination === state.destination ||
    (state.destination === null &&
      Math.abs(destination - state.position) < 1e-8)
  )
    return false;
  state.passage = planPassage(state, destination);
  state.waitUntil = null;
  state.approach = null;
  state.destination = destination;
  state.arrival = null;
  state.speed = Math.max(0, state.speed);
  if (!state.throttle) state.throttle = 0.6;
  return true;
}

function advanceVoyage(state, seconds) {
  if (state.paused || state.recovery || seconds <= 0) return;
  state.clock += seconds;
  if (state.approach) return;
  if (state.destination === null) {
    state.speed = 0;
    return;
  }
  const targetSpeed = Math.max(0, state.throttle) * 8,
    tau = 600,
    decay = Math.exp(-seconds / tau);
  const distance =
    (targetSpeed * seconds + (state.speed - targetSpeed) * tau * (1 - decay)) /
    3600;
  state.speed = targetSpeed + (state.speed - targetSpeed) * decay;
  const remaining = remainingMiles(state),
    dir = Math.sign(state.destination - state.position) || 1;
  if (state.passage)
    state.passage.travelled = Math.max(
      0,
      Math.min(state.passage.length - 0.2, state.passage.travelled + distance),
    );
  // The last stretch uses real-time handling. Never skip it at 12×.
  if (remaining - distance <= 0.2) {
    state.position = state.destination - dir * 0.2;
    state.approach = { direction: dir, offset: -80 };
    state.timeScale = 1;
    state.event = {
      title: "Marker ahead. Take her in slowly.",
      text: "Ease to idle near the marker. Below 1.8 kn, hold E to take station. ↓ past idle gives astern.",
    };
  } else
    state.position = state.passage
      ? state.passage.startPosition +
        (state.destination - state.passage.startPosition) *
          (state.passage.travelled / state.passage.length)
      : state.position + dir * distance;
}

function advanceApproach(state, dt) {
  if (
    !state.approach ||
    state.paused ||
    state.reveal ||
    state.recovery ||
    dt <= 0
  )
    return;
  const target = state.throttle * 8,
    tau = state.throttle < 0 ? 2.6 : state.throttle === 0 ? 4.2 : 5.5;
  const decay = Math.exp(-dt / tau),
    distance = target * dt + (state.speed - target) * tau * (1 - decay);
  state.speed = target + (state.speed - target) * decay;
  state.approach.offset += distance * 0.5144 * 3;
  // This is a forgiving approach area, with room to back down after an overshoot.
  state.approach.offset = clamp(state.approach.offset, -200, 200);
}

function applySwellImpact(
  state,
  safeSpeed,
  seaLevel = WEATHER[weatherAt(state.position)].level,
) {
  if (state.recovery || atPort(state) || state.speed <= safeSpeed + 0.3)
    return 0;
  const severity = clamp((state.speed - safeSpeed) / 4, 0.25, 1);
  state.speed *= 0.55;
  state.hull = Math.max(1, state.hull - (5 + 13 * severity));
  checkDistress(state, seaLevel);
  return severity;
}

function canTakeStation(state) {
  return (
    !!state.approach &&
    Math.abs(state.approach.offset) <= 24 &&
    Math.abs(state.speed) <= 1.8
  );
}

function takeStation(state) {
  if (state.paused || state.recovery || !canTakeStation(state)) return false;
  state.position = state.destination;
  state.arrival = WAYPOINTS.find((w) => w.position === state.destination).id;
  state.destination = null;
  state.passage = null;
  state.approach = null;
  state.speed = 0;
  state.throttle = 0;
  state.timeScale = 1;
  const local = state.lines.find(
    (l) => l.state === "soaking" && lineGround(l)?.position === state.position,
  );
  const aboard = state.lines.find((l) => l.state === "aboard");
  if (local || aboard) state.selectedLine = (local || aboard).id;
  return true;
}

function daylightAt(clock) {
  const hour = (clock / 3600) % 24,
    altitude = Math.sin(((hour - 6) / 24) * Math.PI * 2);
  const x = clamp((altitude + 0.16) / 0.4, 0, 1),
    day = x * x * (3 - 2 * x);
  return {
    hour,
    day,
    dusk: Math.exp(-Math.pow((altitude - 0.035) / 0.23, 2)),
    altitude,
    phase:
      hour < 5 || hour >= 20
        ? "Night"
        : hour < 7
          ? "Dawn"
          : hour < 12
            ? "Morning"
            : hour < 17
              ? "Afternoon"
              : "Dusk",
  };
}

function calendarText(clock) {
  const m = Math.floor(clock / 60);
  return `DAY ${Math.floor(clock / 86400) + 1} · ${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function mapPosition(fraction) {
  return positionPoint(fraction * ROUTE.length);
}

const speciesOf = (id) => SPECIES.find((f) => f.id === id);

function seededRandom(seed) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

function darkIntegral(seconds) {
  const days = Math.floor(seconds / 86400),
    t = seconds - days * 86400;
  return days * 36000 + Math.min(t, 21600) + Math.max(0, t - 72000);
}

function rollCatch(line) {
  const roll = seededRandom(line.seed),
    ground = lineGround(line),
    hours = line.soak / 3600,
    dark = line.soak ? line.darkSoak / line.soak : 0;
  const effective = hours * (1 + ground.nightBoost * dark);
  const chance =
      (1 - Math.exp(-ground.rate * Math.min(effective, 9))) *
      Math.exp(-Math.max(0, hours - 8) * 0.07),
    fish = [];
  for (let i = 0; i < FISHING.hooks; i++) {
    if (roll() >= chance) continue;
    const pick = roll(),
      index =
        pick < ground.rare
          ? 2
          : pick < ground.rare + ground.cod + 0.22 * dark
            ? 1
            : 0,
      species = SPECIES[index];
    fish.push({
      id: species.id,
      kg:
        Math.round((species.min + roll() * (species.max - species.min)) * 10) /
        10,
    });
  }
  return fish;
}

function catchTotals(fish) {
  return fish.reduce(
    (a, f) => ({
      kg: Math.round((a.kg + f.kg) * 10) / 10,
      count: a.count + 1,
      value:
        a.value + Math.round(f.kg * speciesOf(f.id).price * catchQuality(f)),
    }),
    { kg: 0, count: 0, value: 0 },
  );
}

function groupCatch(fish) {
  return SPECIES.map((s) => {
    const matching = fish.filter((f) => f.id === s.id);
    return { id: s.id, ...catchTotals(matching) };
  }).filter((r) => r.count);
}

function packCatch(fish, freeKg) {
  let room = Math.max(0, Math.round(freeKg * 10));
  const kept = [],
    released = [];
  // Whole fish; reserve scarce space for higher-value species first.
  for (const f of [...fish].sort(
    (a, b) => speciesOf(b.id).price - speciesOf(a.id).price,
  )) {
    const units = Math.round(f.kg * 10);
    if (units <= room) {
      kept.push({ ...f });
      room -= units;
    } else released.push({ ...f });
  }
  return { kept, released };
}

function lineWorkReason(state) {
  const l = selectedLine(state),
    ground = groundAt(state);
  if (state.recovery) return "Recovery in progress.";
  if (state.paused) return "Resume to work the line.";
  if (state.work || state.reveal) return "The crew is already working.";
  if (!ground)
    return l.state === "soaking"
      ? `Return to ${lineGround(l).name} to haul.`
      : "Reach a fishing ground to set this line.";
  if (l.state === "soaking" && l.groundId !== ground.id)
    return `Line ${l.id} is at ${lineGround(l).name}.`;
  if (
    l.state === "aboard" &&
    state.lines.some(
      (other) =>
        other.id !== l.id &&
        other.groundId === ground.id &&
        other.state !== "aboard",
    )
  )
    return "One line per ground. Try the next ground.";
  if (FISHING.capacity - catchTotals(state.hold).kg < 1)
    return "Hold full. Land the catch before working another line.";
  return "";
}

function startLineWork(state) {
  if (lineWorkReason(state)) return false;
  const l = selectedLine(state);
  state.waitUntil = null;
  state.speed = 0;
  state.throttle = 0;
  if (l.state === "aboard") {
    l.state = "setting";
    l.groundId = groundAt(state).id;
    state.work = {
      kind: "setting",
      lineId: l.id,
      remaining: FISHING.setSeconds,
      total: FISHING.setSeconds,
    };
  } else if (l.state === "soaking") {
    state.work = {
      kind: "hauling",
      lineId: l.id,
      remaining: FISHING.haulSeconds,
      total: FISHING.haulSeconds,
      catch: rollCatch(l),
      soak: l.soak,
      darkSoak: l.darkSoak,
      groundId: l.groundId,
    };
    l.state = "hauling";
  } else return false;
  return true;
}

function startWait(state) {
  if (
    state.paused ||
    state.recovery ||
    state.reveal ||
    state.work ||
    state.waitUntil ||
    !groundAt(state) ||
    !state.lines.some((l) => l.state === "soaking")
  )
    return false;
  state.waitUntil = state.clock + 3600;
  state.timeScale = 12;
  return true;
}

function finishWork(state) {
  const work = state.work,
    l = state.lines.find((l) => l.id === work.lineId);
  state.work = null;
  state.timeScale = 1;
  if (work.kind === "setting") {
    state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
    Object.assign(l, {
      state: "soaking",
      seed: state.rng,
      soak: 0,
      darkSoak: 0,
    });
    state.event = {
      kind: "lineSet",
      lineId: l.id,
      ground: lineGround(l).name,
      title: `Line ${l.id} set at ${lineGround(l).name}.`,
      text: "The line is fishing. Two flashing buoys mark your gear in Vestfjorden. Give it time, and watch the weather.",
    };
  } else {
    const beforeHold = state.hold.map((f) => ({ ...f })),
      packed = packCatch(
        work.catch,
        FISHING.capacity - catchTotals(state.hold).kg,
      );
    const landed = SPECIES.flatMap((species) =>
      packed.kept.filter((f) => f.id === species.id),
    );
    state.hold.push(...landed);
    state.haulCount++;
    state.reveal = {
      fish: landed,
      rows: groupCatch(landed),
      released: packed.released,
      beforeHold,
      shown: 0,
      soak: work.soak,
      darkSoak: work.darkSoak,
      number: state.haulCount,
      lineId: l.id,
      groundId: work.groundId,
    };
    Object.assign(l, { state: "aboard", groundId: null, soak: 0, darkSoak: 0 });
  }
}

function advanceFishing(state, seconds, seaOverride = null) {
  if (state.paused || state.recovery || state.reveal || seconds <= 0) return;
  checkDistress(state, seaOverride ?? WEATHER[weatherAt(state.position)].level);
  if (state.recovery) return;
  let left = seconds;
  while (left > 1e-8 && !state.reveal && !state.recovery) {
    const sea = seaOverride ?? WEATHER[weatherAt(state.position)].level;
    let step = Math.min(left, 60);
    const burn = fuelRate(state);
    if (burn > 0) step = Math.min(step, (state.fuel / burn) * 3600);
    if (state.work) step = Math.min(step, state.work.remaining);
    if (state.waitUntil !== null)
      step = Math.min(step, Math.max(0, state.waitUntil - state.clock));
    const start = state.clock;
    for (const l of state.lines)
      if (l.state === "soaking") {
        l.soak += step;
        l.darkSoak += darkIntegral(start + step) - darkIntegral(start);
      }
    if (state.work) {
      state.clock += step;
      state.work.remaining -= step;
    } else advanceVoyage(state, step);
    advanceResources(state, step, sea);
    left -= step;
    if (state.recovery) break;
    if (state.work && state.work.remaining < 1e-7) finishWork(state);
    if (state.waitUntil !== null && state.clock >= state.waitUntil - 1e-7) {
      state.waitUntil = null;
      state.timeScale = 1;
      state.event = {
        title: "An hour on the ground.",
        text: "Your lines are still fishing. Check the circuit before hauling.",
      };
    }
  }
}

function sellCatch(state) {
  if (
    state.paused ||
    state.recovery ||
    state.reveal ||
    state.work ||
    !atPort(state) ||
    !state.hold.length
  )
    return null;
  const sale = catchTotals(state.hold);
  state.cash += sale.value;
  state.hold = [];
  state.event = {
    kind: "sale",
    sale,
    linesOut: state.lines.some((l) => l.state === "soaking"),
    title: `Catch sold. ${sale.value.toLocaleString("en-US")} kr earned.`,
    text: `${sale.kg.toFixed(1)} kg landed. ${state.lines.some((l) => l.state === "soaking") ? "Your gear is still fishing offshore." : "The crates are empty. Ready for the next circuit."}`,
  };
  return sale;
}

function fuelRate(state) {
  return atPort(state)
    ? 0
    : state.destination !== null
      ? 3 + 34 * Math.pow(Math.abs(state.throttle), 2)
      : 1.8;
}

function catchQuality(f) {
  return clamp(1 - Math.max(0, (f.ageHours || 0) - 24) / 48, 0, 1);
}

function departureReason(state) {
  if (state.recovery) return "Recovery in progress.";
  if (atPort(state) && state.hull < VESSEL.departureHull)
    return "Hull unsafe. Repair at the harbour before departure.";
  if (atPort(state) && state.crewHealth < 35)
    return "Crew unfit to sail. Rest at the harbour first.";
  if (state.fuel <= 0) return "Tank empty. Refuel at the harbour.";
  return "";
}

function chargeAccount(state, cost) {
  cost = Math.max(0, Math.ceil(cost));
  const paid = Math.min(state.cash, cost),
    borrowed = cost - paid;
  state.cash -= paid;
  state.debt += borrowed;
  return { cost, paid, borrowed };
}

function ageCatch(state, hours) {
  for (const f of state.hold) f.ageHours = (f.ageHours || 0) + hours;
}

function elapseUnattended(state, seconds) {
  const start = state.clock;
  state.clock += seconds;
  for (const l of state.lines)
    if (l.state === "soaking") {
      l.soak += seconds;
      l.darkSoak += darkIntegral(state.clock) - darkIntegral(start);
    }
}

function consumeProvisions(state, days, seaLevel) {
  const unprovided = Math.max(0, days - state.supplies);
  state.supplies = Math.max(0, state.supplies - days);
  state.crewHealth = Math.max(
    1,
    state.crewHealth - unprovided * (12 + 2 * Math.max(0, seaLevel - 2)),
  );
}

function beginRecovery(state, kind, seaLevel) {
  if (state.recovery || atPort(state)) return false;
  const work = state.work;
  if (work) {
    const l = state.lines.find((l) => l.id === work.lineId);
    if (work.kind === "setting")
      Object.assign(l, {
        state: "aboard",
        groundId: null,
        soak: 0,
        darkSoak: 0,
      });
    else l.state = "soaking";
  }
  state.work = null;
  state.waitUntil = null;
  state.reveal = null;
  state.event = null;
  state.arrival = null;
  const refuge = nearestHarbour(state);
  state.recovery = {
    kind,
    phase: "waiting",
    position: refuge.distance,
    seaLevel,
    port: refuge.port.name,
    portPosition: refuge.port.position,
  };
  state.speed = 0;
  state.throttle = 0;
  state.timeScale = 1;
  return true;
}

function checkDistress(state, seaLevel) {
  if (atPort(state) || state.recovery) return;
  if (state.hull <= VESSEL.rescueHull) beginRecovery(state, "hull", seaLevel);
  else if (state.crewHealth <= 20) beginRecovery(state, "medical", seaLevel);
  else if (state.fuel <= 1e-8) {
    state.fuel = 0;
    beginRecovery(state, "fuel", seaLevel);
  }
}

function advanceResources(state, seconds, seaLevel) {
  if (atPort(state)) return;
  state.fuel = Math.max(0, state.fuel - (fuelRate(state) * seconds) / 3600);
  consumeProvisions(state, seconds / 86400, seaLevel);
  ageCatch(state, seconds / 3600);
  if (state.fuel <= VESSEL.tank * 0.25 && !state.warnedFuel) {
    state.warnedFuel = true;
    state.event = {
      title: "Quarter tank remaining.",
      text: "Check the fuel estimate on the chart. Leave a reserve for the return and time on the ground.",
    };
  }
  if (state.supplies <= 1 && !state.warnedSupplies) {
    state.warnedSupplies = true;
    state.event = {
      title: "One day of provisions left.",
      text: "The crew will lose health if food and drinking water run out.",
    };
  }
  checkDistress(state, seaLevel);
}

function resolveRecovery(state) {
  const r = state.recovery;
  if (!r || r.phase !== "waiting") return null;
  const tow = r.kind === "fuel",
    waitDays = tow
      ? r.position < 1
        ? 0.125
        : r.position < 4
          ? 0.5
          : Math.ceil(r.position / 6)
      : Math.max(1, Math.ceil(r.position / 12));
  const towHours = r.position / 3,
    totalHours = waitDays * 24 + towHours,
    beforeHull = state.hull,
    beforeHealth = state.crewHealth;
  const lost = catchTotals(state.hold);
  elapseUnattended(state, totalHours * 3600);
  if (tow) {
    consumeProvisions(state, totalHours / 24, r.seaLevel);
    state.hull = Math.max(
      8,
      state.hull - (Math.max(0, r.seaLevel - 2) * 5 * totalHours) / 24,
    );
    // Without fuel the hold loses cooling. After a day adrift the catch is unsaleable.
    ageCatch(state, totalHours * 3);
    state.hold = state.hold.filter((f) => catchQuality(f) > 0);
  } else {
    state.hull = Math.max(1, state.hull - 8);
    state.hold = [];
  }
  const cost = (tow ? 600 : 2500) + r.position * (tow ? 110 : 180),
    bill = chargeAccount(state, cost);
  Object.assign(r, {
    phase: "returned",
    waitDays,
    towHours,
    totalHours,
    aboardKg: lost.kg,
    lostKg: lost.kg - catchTotals(state.hold).kg,
    hullDamage: beforeHull - state.hull,
    healthDamage: beforeHealth - state.crewHealth,
    ...bill,
    repairQuote: Math.ceil((100 - state.hull) * VESSEL.repairPrice),
  });
  state.position = r.portPosition;
  state.destination = null;
  state.passage = null;
  state.approach = null;
  state.speed = 0;
  state.throttle = 0;
  state.timeScale = 1;
  return r;
}

function acknowledgeRecovery(state) {
  if (state.recovery?.phase !== "returned") return false;
  state.recovery = null;
  return true;
}

function serviceQuote(state, kind) {
  if (kind === "repay") return Math.min(state.cash, state.debt);
  if (kind === "fuel")
    return Math.ceil(Math.max(0, VESSEL.tank - state.fuel) * VESSEL.fuelPrice);
  if (kind === "supplies")
    return Math.ceil(
      Math.max(0, VESSEL.supplies - state.supplies) * VESSEL.supplyPrice,
    );
  if (kind === "repair")
    return Math.ceil(Math.max(0, 100 - state.hull) * VESSEL.repairPrice);
  if (kind === "rest") return state.crewHealth < 100 ? 300 : 0;
  return 0;
}

function serviceBoat(state, kind) {
  if (
    !atPort(state) ||
    state.paused ||
    state.recovery ||
    state.work ||
    state.reveal
  )
    return null;
  const cost = serviceQuote(state, kind);
  if (!cost) return null;
  if (kind === "repay") {
    state.cash -= cost;
    state.debt -= cost;
    return { cost, paid: cost, borrowed: 0, hours: 0 };
  }
  const bill = chargeAccount(state, cost);
  let hours = 0;
  if (kind === "fuel") {
    state.fuel = VESSEL.tank;
    state.warnedFuel = false;
  }
  if (kind === "supplies") {
    state.supplies = VESSEL.supplies;
    state.warnedSupplies = false;
  }
  if (kind === "repair") {
    hours = 6;
    state.hull = 100;
  }
  if (kind === "rest") {
    hours = 24;
    state.crewHealth = Math.min(100, state.crewHealth + 50);
  }
  if (hours) {
    elapseUnattended(state, hours * 3600);
    ageCatch(state, hours);
  }
  return { ...bill, hours };
}

function passagePlan(state, destination, automatic = true, override = "calm") {
  const outward = routeForecast(state, destination, automatic, override);
  const refuge = nearestHarbour({ position: destination, destination: null });
  const inward = routeForecast(
    { ...state, position: destination, destination: null, passage: null },
    refuge.port.position,
    automatic,
    override,
  );
  const burn = (speed) => 3 + 34 * Math.pow(speed / 8, 2);
  const hours = outward.distance / outward.cruise,
    returnHours = inward.distance / inward.cruise;
  const fuel = hours * burn(outward.cruise),
    returnFuel = returnHours * burn(inward.cruise),
    reserve = state.fuel - fuel - returnFuel;
  return {
    outward,
    refuge: refuge.port,
    hours,
    returnHours,
    fuel,
    returnFuel,
    reserve,
    arrivalClock: state.clock + hours * 3600,
    foodAfter: state.supplies - (hours + returnHours) / 24,
    nightArrival: daylightAt(state.clock + hours * 3600).day < 0.3,
  };
}

function passageAdvice(state, w, plan) {
  const local = !!portAt(state),
    f = plan.outward;
  let concern = "ground";
  if (f.distance < 0.01) concern = "here";
  else if (state.fuel < plan.fuel + plan.returnFuel) concern = "fuelShort";
  else if (f.peak.level >= 5) concern = "heavy";
  else if (plan.foodAfter < 0.5) concern = "food";
  else if (plan.reserve < 36) concern = "fuelLow";
  else if (plan.hours + plan.returnHours >= 8 || plan.hours >= 5)
    concern = "long";
  else if (f.peak.level >= 4) concern = "rough";
  else if (w.kind === "danger") concern = "hazard";
  else if (plan.nightArrival && f.distance > 1) concern = "night";
  else if (w.kind === "port") concern = "port";
  const day = Math.floor(state.clock / 86400),
    pick = (values) => values[day % values.length];
  let quote;
  if (concern === "ground")
    quote = local
      ? pick(reports[w.id] || reports.sound)
      : pick([
          [
            "Sett bruket her. Så ser vi ka som står på når vi kjem tilbake.",
            "Set the gear here. We will see what is on it when we return.",
          ],
          [
            "Vi har sjø til å arbeide i. Hold ho rolig mens guttan sett.",
            "We have working weather. Keep her steady while the lads set the gear.",
          ],
        ]);
  else quote = voices[concern][local ? 0 : 1];
  return {
    concern,
    local,
    nb: quote[0],
    en: quote[1],
    port: portAt(state)?.name,
  };
}

export {
  chartMiles,
  portAt,
  positionPoint,
  vesselMapPoint,
  planPassage,
  remainingMiles,
  nearestHarbour,
  coastDistance,
  clamp,
  weatherAt,
  routeForecast,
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
  mapPosition,
  speciesOf,
  rollCatch,
  catchTotals,
  groupCatch,
  packCatch,
  lineWorkReason,
  startLineWork,
  startWait,
  advanceFishing,
  sellCatch,
  fuelRate,
  catchQuality,
  departureReason,
  beginRecovery,
  advanceResources,
  resolveRecovery,
  acknowledgeRecovery,
  serviceQuote,
  serviceBoat,
  passagePlan,
  passageAdvice,
};
