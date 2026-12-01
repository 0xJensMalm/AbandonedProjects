// --- Game: day/shift state machine, economy, workforce, shift report --------

const Phase = { PLANNING: 'planning', SHIFT: 'shift', RETURNING: 'returning', REPORT: 'report' };

// Morning events reported in the Gazette; each tweaks the day's conditions
const DAILY_EVENTS = [
  { id: 'flu', title: 'Influenza in the village',
    text: 'Several households report fever and chills. The district physician urges rest — fewer hands may report for duty today.',
    attendanceMul: 0.55 },
  { id: 'festival', title: 'Bonfire night lifts spirits',
    text: 'Last evening\'s bonfire by the lake has left the whole valley in fine humour. The crew whistles on the way to work.',
    moraleDelta: 6 },
  { id: 'union', title: 'Workers\' association convenes',
    text: 'The men met in the schoolhouse to compare wages with the Kongsberg works. Asking rates in the valley have risen by 1 kr.',
    askDelta: 1 },
  { id: 'boom', title: 'Metal prices surge in Kristiania',
    text: 'Speculation on the continent has driven ore prices sharply upward. A good day to empty the warehouse.',
    priceMul: 1.3 },
  { id: 'slump', title: 'Ore market slumps',
    text: 'Demand from the smelters has cooled and buyers in Kristiania are offering poor terms.',
    priceMul: 0.75 },
  { id: 'rockfall', title: 'Old-timers warn of loose rock',
    text: 'After the week\'s rains the rock sits uneasy, say the greybeards. Extra caution is urged below ground today.',
    accidentMul: 2.0 },
  { id: 'gloves', title: 'Peddler sells sturdy gloves',
    text: 'A travelling peddler sold out his stock of good leather gloves by noon. The crew swings a touch faster.',
    effMul: 1.12 },
];

const UPGRADES = {
  bus: { name: 'Charter a larger omnibus', cost: 400,
    desc: 'Room for 2 more workers on the morning run (capacity 8).' },
  safety: { name: 'Safety equipment', cost: 300,
    desc: 'Helmets and shoring timber. Accidents 35% less likely.' },
  headlamps: { name: 'Carbide headlamps', cost: 250,
    desc: 'Brighter flames. Workers mine faster in the dark.' },
};

class Game {
  constructor(seed = (Math.random() * 1e9) | 0) {
    this.world = new World(seed);
    const rng = mulberry32(seed ^ 0x9e3779b9);
    this.day = 1;
    this.money = START_MONEY;
    this.phase = Phase.PLANNING;
    this.speed = 1;
    this.wage = 12;
    this.clockHours = 0;           // hours into the shift
    this.storage = {};             // mineral key -> count
    this.prices = {};
    this.claims = new Map();       // blockIdx -> minerId
    this.miners = [];              // active shift miners
    this.plansDirty = 0;           // bump to wake idle miners
    this.busAnim = null;           // { t, dir }
    this.toastMsg = null;
    this.lastReport = null;
    this.upgrades = { bus: false, safety: false, headlamps: false };
    this.todayEvent = null;
    this.prevPrices = {};

    // Feet tile is the air tile above the grass row
    const surf = this.world.heightMap[this.world.busX];
    this.busStopTile = { x: this.world.busX, y: surf - 1 };

    // Town workforce
    this.roster = MINER_NAMES.map((name, i) => {
      const skill = 0.7 + rng() * 0.9;
      return {
        id: i, name,
        skill,
        ask: Math.round(6 + skill * 6 + rng() * 4),  // asking hourly wage
        morale: 55 + Math.round(rng() * 25),
        health: 100,
        injuredDays: 0,
        daysWorked: 0,
        totalMined: 0,
        hue: Math.floor(rng() * 360),
      };
    });
    this.rollPrices(rng);
    this.priceRng = rng;
  }

  rollPrices(rng) {
    const mul = (this.todayEvent && this.todayEvent.priceMul) || 1;
    for (const key of Object.keys(MINERALS)) {
      this.prevPrices[key] = this.prices[key];
      this.prices[key] = Math.round(MINERALS[key].baseValue * (0.8 + rng() * 0.4) * mul);
    }
  }

  busCapacity() { return BUS_CAPACITY + (this.upgrades.bus ? 2 : 0); }
  headlampBonus() { return this.upgrades.headlamps ? 0.55 : 0.35; }

  attendChance(p) {
    if (p.injuredDays > 0) return 0;
    const eventMul = (this.todayEvent && this.todayEvent.attendanceMul) || 1;
    const ratio = this.wage / p.ask;
    return clamp((ratio - 0.55) * 1.6, 0, 0.95) * (0.6 + p.morale / 200) * eventMul;
  }

  expectedWorkers() {
    let sum = 0;
    for (const p of this.roster) sum += this.attendChance(p);
    return Math.min(this.busCapacity(), sum);
  }

  buyUpgrade(key) {
    const u = UPGRADES[key];
    if (!u || this.upgrades[key] || this.money < u.cost) return false;
    this.money -= u.cost;
    this.upgrades[key] = true;
    this.toast(`${u.name} — purchased.`);
    return true;
  }

  plannedBlockCount() {
    let n = 0;
    for (let i = 0; i < this.world.plan.length; i++) if (this.world.plan[i]) n++;
    return n;
  }

  startShift() {
    if (this.phase !== Phase.PLANNING) return;
    // Roll attendance
    const attendees = this.roster
      .filter(p => Math.random() < this.attendChance(p))
      .sort(() => Math.random() - 0.5)
      .slice(0, this.busCapacity());
    this.phase = Phase.SHIFT;
    this.clockHours = 0;
    this.speed = 1;
    this.claims.clear();
    this.miners = attendees.map((p, i) => {
      const m = new Miner(p, this.busStopTile.x, this.busStopTile.y, i);
      m.arriveDelay = 1.6 + i * 0.5; // hop off the bus one by one
      m.state = MinerState.ARRIVING;
      return m;
    });
    this.busAnim = { t: 0 };
    this.shiftStats = {
      minerals: {}, blocksCleared: 0, accidents: [],
      wagesPaid: this.miners.length * this.wage * SHIFT_HOURS,
    };
    if (this.miners.length === 0) {
      this.toast('Nobody showed up at the bus stop. Try a higher wage.');
      this.phase = Phase.PLANNING;
      this.busAnim = null;
    }
  }

  blockMined(miner, x, y) {
    const world = this.world;
    const depth = world.depthOf(x, y);
    const light = world.lightAt(x, y);
    const mineral = world.mine(x, y);
    miner.blocksMined++;
    miner.person.totalMined++;
    this.shiftStats.blocksCleared++;
    if (mineral) {
      miner.minerals[mineral] = (miner.minerals[mineral] || 0) + 1;
      this.shiftStats.minerals[mineral] = (this.shiftStats.minerals[mineral] || 0) + 1;
    }
    this.plansDirty++;
    // Accident roll: deeper + darker = more dangerous
    let chance = (0.0012 + depth * 0.00003) * (1.7 - clamp(light + this.headlampBonus(), 0, 1));
    if (this.upgrades.safety) chance *= 0.65;
    if (this.todayEvent && this.todayEvent.accidentMul) chance *= this.todayEvent.accidentMul;
    if (Math.random() < chance) this.triggerAccident(miner, depth);
  }

  triggerAccident(miner, depth) {
    const major = Math.random() < 0.35;
    const p = miner.person;
    const dmg = major ? 30 + Math.floor(Math.random() * 15) : 12 + Math.floor(Math.random() * 8);
    p.health = Math.max(10, p.health - dmg);
    p.injuredDays = major ? 3 : 1;
    p.morale = Math.max(0, p.morale - 25);
    miner.accident = { major, dmg };
    miner.dropClaim(this);
    miner.state = MinerState.INJURED;
    this.shiftStats.accidents.push({
      name: p.name, major, depth: Math.round(depth),
      desc: major ? 'rockfall — badly hurt' : 'minor injury',
    });
    // Witnesses lose morale
    for (const m of this.miners) {
      if (m !== miner) m.person.morale = Math.max(0, m.person.morale - 10);
    }
    this.toast(`⚠ ${p.name} was injured at depth ${Math.round(depth)}m!`);
  }

  endShiftEarly() {
    if (this.phase === Phase.SHIFT) this.beginReturn();
  }

  beginReturn() {
    this.phase = Phase.RETURNING;
    this.speed = 8;
    this.claims.clear();
    for (const m of this.miners) m.goHome(this);
    this.returnTimeout = 60; // game-seconds cap
  }

  finishShift() {
    const s = this.shiftStats;
    // Store minerals
    for (const [k, n] of Object.entries(s.minerals)) {
      this.storage[k] = (this.storage[k] || 0) + n;
    }
    // Pay wages
    this.money -= s.wagesPaid;
    // Per-worker morale from the day
    for (const m of this.miners) {
      const p = m.person;
      p.daysWorked++;
      if (m.state === MinerState.STUCK || m.wasStuck) {
        p.morale = Math.max(0, p.morale - 10);
      }
      p.morale = clamp(p.morale + (this.wage >= p.ask ? 5 : -6), 0, 100);
    }
    s.workers = this.miners.map(m => ({
      name: m.person.name,
      blocks: m.blocksMined,
      minerals: m.minerals,
      accident: m.accident,
      stuck: !!m.wasStuck,
      morale: m.person.morale,
      health: m.person.health,
      wage: this.wage * SHIFT_HOURS,
    }));
    s.day = this.day;
    s.haulValue = Object.entries(s.minerals)
      .reduce((sum, [k, n]) => sum + n * this.prices[k], 0);
    s.wage = this.wage;
    this.lastReport = s;
    this.miners = [];
    // Straight into the next morning: the Gazette covers yesterday's shift
    this.day++;
    this.advanceMorning();
    this.phase = Phase.REPORT;
  }

  // A new morning: healing, the day's event, fresh market prices
  advanceMorning() {
    this.busAnim = null;
    for (const p of this.roster) {
      if (p.injuredDays > 0) p.injuredDays--;
      p.health = Math.min(100, p.health + (p.injuredDays > 0 ? 4 : 8));
      p.morale = clamp(p.morale + 1, 0, 100);
    }
    // Roll the day's event (45% of mornings)
    this.todayEvent = Math.random() < 0.45
      ? DAILY_EVENTS[Math.floor(Math.random() * DAILY_EVENTS.length)]
      : null;
    if (this.todayEvent) {
      if (this.todayEvent.moraleDelta) {
        for (const p of this.roster) p.morale = clamp(p.morale + this.todayEvent.moraleDelta, 0, 100);
      }
      if (this.todayEvent.askDelta) {
        for (const p of this.roster) p.ask += this.todayEvent.askDelta;
      }
    }
    this.rollPrices(this.priceRng);
  }

  // Player closes the morning paper and heads to the mine
  toTheMine() {
    this.phase = Phase.PLANNING;
  }

  sellAll() {
    let total = 0;
    for (const [k, n] of Object.entries(this.storage)) total += n * this.prices[k];
    if (total === 0) return;
    this.money += total;
    this.storage = {};
    this.toast(`Sold warehouse contents for ${fmtMoney(total)}`);
  }

  toast(msg) { this.toastMsg = { msg, t: 3.5 }; }

  // --- Tools ---------------------------------------------------------------
  applyTool(tool, x, y) {
    const world = this.world;
    if (!world.inBounds(x, y)) return;
    const i = world.idx(x, y);
    switch (tool) {
      case 'plan':
        if (world.mineable(x, y) && !world.plan[i]) {
          world.plan[i] = 1;
          this.plansDirty++;
        }
        break;
      case 'erase':
        if (world.plan[i]) { world.plan[i] = 0; this.claims.delete(i); }
        else if (world.ladder[i]) {
          world.ladder[i] = 0;
          this.money += COSTS.ladder * REFUND;
        } else if (world.lamp[i]) {
          world.lamp[i] = 0;
          this.money += COSTS.lamp * REFUND;
          world.computeLight();
        }
        break;
      case 'ladder':
        if (world.canPlaceLadder(x, y) && this.money >= COSTS.ladder) {
          world.ladder[i] = 1;
          this.money -= COSTS.ladder;
        }
        break;
      case 'lamp':
        if (world.canPlaceLamp(x, y) && this.money >= COSTS.lamp) {
          world.lamp[i] = 1;
          this.money -= COSTS.lamp;
          world.computeLight();
        }
        break;
    }
  }

  // --- Per-frame update ------------------------------------------------------
  update(rdt) {
    if (this.toastMsg) {
      this.toastMsg.t -= rdt;
      if (this.toastMsg.t <= 0) this.toastMsg = null;
    }
    if (this.phase !== Phase.SHIFT && this.phase !== Phase.RETURNING) return;
    const dt = rdt * this.speed;
    if (this.busAnim && this.busAnim.t < 3) this.busAnim.t += dt;

    for (const m of this.miners) m.update(this, dt);

    if (this.phase === Phase.SHIFT) {
      this.clockHours += dt / SECONDS_PER_HOUR;
      if (this.clockHours >= SHIFT_HOURS) this.beginReturn();
    } else { // RETURNING
      this.returnTimeout -= dt;
      const allDone = this.miners.every(m =>
        m.state === MinerState.GONE || m.state === MinerState.INJURED);
      if (allDone || this.returnTimeout <= 0) {
        for (const m of this.miners) {
          if (m.state !== MinerState.GONE && m.state !== MinerState.INJURED) m.wasStuck = true;
        }
        this.finishShift();
      }
    }
  }

  clockLabel() {
    if (this.phase === Phase.PLANNING || this.phase === Phase.REPORT) return '06:00';
    const h = Math.min(SHIFT_HOURS, this.clockHours) + SHIFT_START_HOUR;
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
}
