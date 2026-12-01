// --- UI: horizontal toolbar, dropdown panels, and the Sølvdalen Gazette -----

function setupUI(game, renderer) {
  const canvas = renderer.canvas;
  game.activeTool = 'pan';
  const $ = (id) => document.getElementById(id);

  // --- Tools ---
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      game.activeTool = btn.dataset.tool;
      document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b === btn));
      canvas.style.cursor = game.activeTool === 'pan' ? 'grab' : 'crosshair';
    });
  });
  document.addEventListener('keydown', e => {
    if (document.getElementById('paperOverlay').classList.contains('show')) return;
    const map = { '1': 'pan', '2': 'plan', '3': 'erase', '4': 'ladder', '5': 'lamp' };
    if (map[e.key]) document.querySelector(`.tool-btn[data-tool=${map[e.key]}]`).click();
  });
  $('ladderCost').textContent = COSTS.ladder + ' kr';
  $('lampCost').textContent = COSTS.lamp + ' kr';

  // --- Mouse: pan / zoom / paint ---
  let dragging = false, panning = false, lastX = 0, lastY = 0;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('mousedown', e => {
    lastX = e.offsetX; lastY = e.offsetY;
    if (e.button === 2 || e.button === 1 || game.activeTool === 'pan') {
      panning = true;
      canvas.style.cursor = 'grabbing';
    } else if (e.button === 0) {
      dragging = true;
      const t = renderer.screenToTile(e.offsetX, e.offsetY);
      game.applyTool(game.activeTool, t.x, t.y);
    }
  });
  canvas.addEventListener('mousemove', e => {
    renderer.hoverTile = renderer.screenToTile(e.offsetX, e.offsetY);
    if (panning) {
      renderer.camX -= (e.offsetX - lastX) / renderer.zoom;
      renderer.camY -= (e.offsetY - lastY) / renderer.zoom;
      lastX = e.offsetX; lastY = e.offsetY;
    } else if (dragging) {
      const t = renderer.screenToTile(e.offsetX, e.offsetY);
      game.applyTool(game.activeTool, t.x, t.y);
    }
  });
  const stopDrag = () => {
    dragging = false; panning = false;
    canvas.style.cursor = game.activeTool === 'pan' ? 'grab' : 'crosshair';
  };
  canvas.addEventListener('mouseup', stopDrag);
  canvas.addEventListener('mouseleave', () => { stopDrag(); renderer.hoverTile = null; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const before = renderer.screenToWorld(e.offsetX, e.offsetY);
    renderer.zoom = clamp(renderer.zoom * (e.deltaY > 0 ? 0.88 : 1.14), 0.8, 6);
    const after = renderer.screenToWorld(e.offsetX, e.offsetY);
    renderer.camX += before.x - after.x;
    renderer.camY += before.y - after.y;
  }, { passive: false });

  // --- Wage ---
  $('wageSlider').addEventListener('input', () => { game.wage = +$('wageSlider').value; });

  // --- Buttons ---
  $('startShiftBtn').addEventListener('click', () => {
    if (game.plannedBlockCount() === 0) {
      game.toast('Mark some blocks to dig first (⛏ Dig plan tool).');
      return;
    }
    closePanels();
    game.startShift();
  });
  $('endShiftBtn').addEventListener('click', () => game.endShiftEarly());
  $('sellAllBtn').addEventListener('click', () => { game.sellAll(); updateHUD(game, true); });
  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.addEventListener('click', () => { game.speed = +btn.dataset.speed; });
  });

  // --- Dropdown panels ---
  const panels = { warehouseBtn: 'warehousePanel', crewBtn: 'crewPanel', upgradesBtn: 'upgradesPanel' };
  function closePanels(except) {
    for (const pid of Object.values(panels)) {
      if (pid !== except) $(pid).classList.remove('show');
    }
  }
  for (const [bid, pid] of Object.entries(panels)) {
    $(bid).addEventListener('click', () => {
      closePanels(pid);
      $(pid).classList.toggle('show');
      updateHUD(game, true);
    });
  }
  // Buy upgrades via delegation (list is re-rendered)
  $('upgradesList').addEventListener('click', e => {
    const key = e.target.dataset && e.target.dataset.upgrade;
    if (key) { game.buyUpgrade(key); updateHUD(game, true); }
  });

  // --- The Gazette ---
  game.onReport = () => showPaper(morningPaperHTML(game), () => game.toTheMine());
  showPaper(introPaperHTML(game), () => game.toTheMine());
}

// ============================ THE GAZETTE ====================================

function showPaper(html, onClose) {
  const overlay = document.getElementById('paperOverlay');
  const paper = document.getElementById('paper');
  paper.innerHTML = html;
  overlay.classList.add('show');
  overlay.scrollTop = 0;
  const btn = paper.querySelector('.paper-btn');
  if (btn) btn.addEventListener('click', () => {
    overlay.classList.remove('show');
    if (onClose) onClose();
  });
}

function mastheadHTML(game) {
  const issueNo = 4181 + game.day;
  return `
    <div class="masthead">
      <div class="over"><span>Printed in the valley every morning since 1871</span><span>Price: 15 øre</span></div>
      <h1>${PAPER_NAME}</h1>
      <div class="under">
        <span>${fmtDate(game.day)}</span>
        <span>No. ${issueNo.toLocaleString('en-US').replace(/,/g, ' ')}</span>
        <span>Fair weather, light westerly wind</span>
      </div>
    </div>`;
}

function marketTableHTML(game, withArrows) {
  const rows = Object.entries(MINERALS).map(([k, m]) => {
    let arrow = '';
    if (withArrows && game.prevPrices[k] != null) {
      const diff = game.prices[k] - game.prevPrices[k];
      arrow = diff > 0 ? ` <span class="up">▲${diff}</span>`
        : diff < 0 ? ` <span class="down">▼${-diff}</span>` : ' <span>—</span>';
    }
    return `<tr><td>${m.label}</td><td class="r">${game.prices[k]} kr${arrow}</td></tr>`;
  }).join('');
  return `
    <div class="sect">
    <h4 class="colhead">Ore Market — Kristiania</h4>
    <table class="ledger">
      <tr><th>Per load</th><th class="r">Today</th></tr>
      ${rows}
    </table>
    </div>`;
}

const NUM_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven',
  'eight', 'nine', 'ten', 'eleven', 'twelve'];
function numWord(n) { return n <= 12 ? NUM_WORDS[n] : String(n); }
function listWords(items) {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
}

// --- Day 1: the founding of the company -------------------------------------
function introPaperHTML(game) {
  return `
    ${mastheadHTML(game)}
    <div class="headline">Mining Company Founded in Sølvdalen</div>
    <div class="subhead">Kristiania investors wager that silver sleeps beneath the valley floor —
      labour sought at once, honest day-wages promised</div>
    <div class="cols">
      <p class="lead">The rumours that have kept the parish talking since the spring thaw were
        confirmed at the courthouse yesterday: <b>Sølvdalen Mining Co.</b> has been entered into
        the register of firms, with a working capital of ${fmtMoney(game.money)} and a concession
        to break ground on the south slope, hard by the old post road.</p>
      <p>It began, as these things do, with a prospector. The man — a quiet fellow out of Kongsberg,
        where his grandfather once hauled silver for the Crown — spent the better part of May
        wandering our hillsides with hammer and pan. What he carried down the mountain was enough
        to loosen the purse-strings of certain gentlemen in Kristiania within the week.</p>
      <p>Men still speak of the silver of Kongsberg and the copper of Røros. Our own valley, the
        surveyors now say, may hide both — and deeper still, where the rock runs black and hard,
        stones that glitter harder than any lamp.</p>
      <p>The company's young director, arrived Tuesday on the mail boat, was in no mood for
        modesty: <i>«We shall post a day-wage each evening. Those who find it fair may take the
        omnibus from the village at seven o'clock sharp. The mountain will pay for everything —
        the mountain, and honest work.»</i></p>
      <p>Not all in the valley share the enthusiasm. Old Halvor Bakken, who broke rock at
        Sulitjelma in his youth, offers this counsel to any man or woman going below:
        <i>«The mountain gives, but it is dark down there, and darkness makes for slow work and
        broken bones. See that the company buys lamps. And mind the ladders — a pit two fathoms
        deep is easy to fall into and hard to climb out of.»</i></p>
      <div class="sect">
      <h4 class="colhead">Situations Vacant</h4>
      <div class="notice">
        <div class="n-title">Miners Wanted</div>
        <div class="n-body">Sølvdalen Mining Co. engages able workers of the parish.
          Day-wages posted each evening at the administration shed.
          The omnibus departs the village square at 7 o'clock sharp.
          Enquire at the bus stop.</div>
      </div>
      </div>
      ${marketTableHTML(game, false)}
      <div class="advert"><b>Ladders!</b> — Sound Norway pine, iron-shod.
        ${COSTS.ladder} kr apiece. Sølvdalen Landhandel.</div>
      <div class="advert"><b>Mine lamps</b> — Turn night to day below ground.
        ${COSTS.lamp} kr. Enquire at the store.</div>
    </div>
    <div class="paper-actions">
      <button class="paper-btn">Commence Operations →</button>
    </div>`;
}

// --- Every later morning: shift report + market + workforce news -------------
function pickHeadline(r) {
  const majorAcc = r.accidents.find(a => a.major);
  if (majorAcc) return {
    h: 'Serious Accident at the Mine',
    s: `${majorAcc.name} struck by falling rock at ${majorAcc.depth} fathoms — company promises an inquiry`,
  };
  if (r.accidents.length) return {
    h: 'Injury Below Ground',
    s: 'A worker carried home from the diggings — the crew presses on',
  };
  if (r.minerals.diamond) return {
    h: 'Diamonds in the Deep!',
    s: 'Stones that glitter harder than lamplight brought up from the black rock',
  };
  if (r.minerals.gold) return {
    h: 'Gold in the Valley!',
    s: 'The yellow metal found at last — Kristiania will take notice',
  };
  if (r.minerals.silver) return {
    h: 'Silver Struck at Last',
    s: 'The prospector\'s promise made good — silver ore raised from the south slope',
  };
  if (r.haulValue > r.wagesPaid * 1.3) return {
    h: 'Profits at the Diggings',
    s: 'A handsome day\'s haul — the company\'s wager begins to pay',
  };
  if (r.blocksCleared === 0) return {
    h: 'A Quiet Day at the Mine',
    s: 'No rock broken — the crew found nothing within reach of pick or ladder',
  };
  return {
    h: 'Steady Progress Below Ground',
    s: 'The shafts grow deeper — the valley waits on what the rock will yield',
  };
}

function shiftArticleHTML(game, r) {
  const crewN = r.workers.length;
  const paras = [];
  const mineralPhrases = Object.entries(r.minerals)
    .map(([k, n]) => `${numWord(n)} load${n === 1 ? '' : 's'} of ${MINERALS[k].label.toLowerCase()}`);
  const best = [...r.workers].sort((a, b) => b.blocks - a.blocks)[0];

  paras.push(`A crew of ${numWord(crewN)} took the seven o'clock omnibus to the diggings
    yesterday and broke ${numWord(r.blocksCleared)} block${r.blocksCleared === 1 ? '' : 's'}
    of rock over the eight-hour shift.` +
    (mineralPhrases.length
      ? ` Brought up to the warehouse: ${listWords(mineralPhrases)}.`
      : ` No ore worth the name was found — dirt and barren stone, the foreman reports.`));

  if (best && best.blocks > 0) {
    paras.push(`${best.name} led the crew with ${numWord(best.blocks)} block${best.blocks === 1 ? '' : 's'}
      broken, and is spoken well of at the administration shed.`);
  }
  for (const a of r.accidents) {
    paras.push(`Misfortune below ground: <b>${a.name}</b> suffered a ${a.major ? 'grave' : 'minor'}
      injury (${a.desc}) at ${a.depth} fathoms and will rest ${a.major ? 'three days' : 'a day'}.
      The crew's spirits are shaken.`);
  }
  const stuckN = r.workers.filter(w => w.stuck).length;
  if (stuckN > 0) {
    paras.push(`${numWord(stuckN).charAt(0).toUpperCase() + numWord(stuckN).slice(1)}
      worker${stuckN === 1 ? '' : 's'} could not climb out at day's end and had to be hauled up
      by rope after dark — grumbling all the while. Old Halvor Bakken repeats his counsel:
      <i>«Ladders, director. Ladders.»</i>`);
  }
  paras.push(`Wages of ${fmtMoney(r.wagesPaid)} were paid out at the shed
    (${r.wage} kr the hour). The haul, valued at ${fmtMoney(r.haulValue)} at yesterday's prices,
    rests in the warehouse${r.haulValue > r.wagesPaid
      ? ' — a day in the black' : ' — the ledger, for now, runs red'}.`);

  return paras.map((p, i) => `<p${i === 0 ? ' class="lead"' : ''}>${p}</p>`).join('');
}

function shiftLedgerHTML(game, r) {
  const rows = Object.entries(r.minerals).map(([k, n]) =>
    `<tr><td>${MINERALS[k].label}</td><td class="r">${n}</td>
     <td class="r">${fmtMoney(n * (game.prevPrices[k] != null ? game.prevPrices[k] : game.prices[k]))}</td></tr>`
  ).join('') || '<tr><td colspan="3"><i>No ore raised.</i></td></tr>';
  const net = r.haulValue - r.wagesPaid;
  return `
    <div class="sect">
    <h4 class="colhead">Yesterday's Ledger</h4>
    <table class="ledger">
      <tr><th>Item</th><th class="r">Qty</th><th class="r">Value</th></tr>
      ${rows}
      <tr><td>Wages paid</td><td class="r">${r.workers.length}</td><td class="r">−${fmtMoney(r.wagesPaid)}</td></tr>
      <tr class="total"><td>Day's balance</td><td></td>
        <td class="r">${net >= 0 ? '' : '−'}${fmtMoney(Math.abs(net))}</td></tr>
    </table>
    </div>`;
}

function workforceNotesHTML(game) {
  const notes = [];
  const injured = game.roster.filter(p => p.injuredDays > 0);
  if (injured.length) {
    notes.push(`Resting from injury: ${listWords(injured.map(p => `${p.name} (${p.injuredDays} day${p.injuredDays === 1 ? '' : 's'})`))}.`);
  }
  const avgMorale = game.roster.reduce((s, p) => s + p.morale, 0) / game.roster.length;
  notes.push(avgMorale > 70 ? 'The mood in the village is good; the crew sings on the omnibus.'
    : avgMorale > 45 ? 'The mood in the village is steady, if watchful.'
    : 'The mood in the village is sour — talk of poor wages and dark shafts.');
  const avgAsk = game.roster.reduce((s, p) => s + p.ask, 0) / game.roster.length;
  notes.push(`The going rate for able miners is around ${Math.round(avgAsk)} kr the hour.`);
  return `
    <div class="sect">
    <h4 class="colhead">The Workforce</h4>
    <div style="font-size:12.5px; line-height:1.45;">
      ${notes.map(n => `<p style="text-indent:0; margin-bottom:6px;">${n}</p>`).join('')}
    </div>
    </div>`;
}

function morningPaperHTML(game) {
  const r = game.lastReport;
  const { h, s } = pickHeadline(r);
  const eventHTML = game.todayEvent ? `
    <div class="notice">
      <div class="n-title">${game.todayEvent.title}</div>
      <div class="n-body">${game.todayEvent.text}</div>
    </div>` : '';
  return `
    ${mastheadHTML(game)}
    <div class="headline">${h}</div>
    <div class="subhead">${s}</div>
    <div class="cols">
      ${shiftArticleHTML(game, r)}
      ${shiftLedgerHTML(game, r)}
      ${eventHTML}
      ${marketTableHTML(game, true)}
      ${workforceNotesHTML(game)}
    </div>
    <div class="paper-actions">
      <button class="paper-btn">To the Mine →</button>
    </div>`;
}

// ============================ HUD ============================================

let _lastHUD = 0;
let _panelSig = '';
function updateHUD(game, force) {
  const now = performance.now();
  if (!force && now - _lastHUD < 250) return;
  _lastHUD = now;
  const $ = (id) => document.getElementById(id);

  $('dayLabel').textContent = game.day;
  $('dateLabel').textContent = fmtDate(game.day);
  $('moneyLabel').textContent = fmtMoney(game.money);
  $('moneyLabel').style.color = game.money < 0 ? 'var(--red)' : 'var(--accent)';
  $('clockLabel').textContent = game.clockLabel();

  const phaseNames = {
    [Phase.PLANNING]: '📋 Planning', [Phase.SHIFT]: '⛏ Shift running',
    [Phase.RETURNING]: '🚌 Heading home', [Phase.REPORT]: '📄 Morning paper',
  };
  $('phaseLabel').textContent = phaseNames[game.phase];

  const inShift = game.phase === Phase.SHIFT || game.phase === Phase.RETURNING;
  $('startShiftBtn').style.display = inShift ? 'none' : '';
  $('startShiftBtn').disabled = game.phase !== Phase.PLANNING;
  $('speedControls').style.display = inShift ? 'flex' : 'none';
  document.querySelectorAll('.speed-btn').forEach(b =>
    b.classList.toggle('active', +b.dataset.speed === game.speed));

  $('wageValue').textContent = `${game.wage} kr/h`;
  const exp = game.expectedWorkers();
  $('wageHint').textContent = `~${exp.toFixed(1)} of ${game.busCapacity()} seats · ${game.plannedBlockCount()} blocks planned`;

  const storeTotal = Object.entries(game.storage)
    .reduce((sum, [k, n]) => sum + n * game.prices[k], 0);
  $('warehouseValue').textContent = storeTotal > 0 ? fmtMoney(storeTotal) : '';

  // Panels: rebuild only when open and content changed (keeps buttons clickable)
  const sig = JSON.stringify([game.storage, game.prices, game.upgrades,
    Math.floor(game.money), game.roster.map(p => [p.morale, p.health, p.injuredDays, p.ask]),
    game.miners.filter(m => m.state !== MinerState.GONE).map(m => m.person.id)]);
  if (sig === _panelSig && !force) return;
  _panelSig = sig;

  const entries = Object.entries(game.storage).filter(([, n]) => n > 0);
  $('storageList').innerHTML = entries.length === 0
    ? '<span style="color:var(--dim)">Empty</span>'
    : entries.map(([k, n]) => {
        const m = MINERALS[k];
        return `<div class="row"><span>${m.icon} ${m.label} × ${n}</span>
          <span class="price">@${game.prices[k]} kr = ${fmtMoney(n * game.prices[k])}</span></div>`;
      }).join('');

  const working = new Set(game.miners.filter(m => m.state !== MinerState.GONE).map(m => m.person.id));
  $('roster').innerHTML = game.roster.map(p => {
    let status;
    if (p.injuredDays > 0) status = `<span class="status-injured">Injured (${p.injuredDays}d)</span>`;
    else if (working.has(p.id)) status = '<span class="status-working">On shift</span>';
    else status = `asks ${p.ask} kr/h`;
    const skillStars = '★'.repeat(Math.round(p.skill * 3)).padEnd(5, '☆');
    return `<div class="miner-row">
      <div class="nm"><b>${p.name}</b><span>${status}</span></div>
      <div class="st">
        <span title="skill">${skillStars}</span>
        <span title="morale">😊<span class="bar"><i style="width:${p.morale}%;background:#6fce6f"></i></span></span>
        <span title="health">❤<span class="bar"><i style="width:${p.health}%;background:#e06060"></i></span></span>
      </div>
    </div>`;
  }).join('');

  $('upgradesList').innerHTML = Object.entries(UPGRADES).map(([key, u]) => {
    const owned = game.upgrades[key];
    return `<div class="upgrade-row">
      <b>${u.name}</b>
      <div class="desc">${u.desc}</div>
      ${owned ? '<span class="owned">✓ Purchased</span>'
        : `<button class="btn" data-upgrade="${key}" ${game.money < u.cost ? 'disabled' : ''}>
             Buy — ${fmtMoney(u.cost)}</button>`}
    </div>`;
  }).join('');

  const toast = $('toast');
  if (game.toastMsg) {
    toast.textContent = game.toastMsg.msg;
    toast.style.opacity = 1;
  } else {
    toast.style.opacity = 0;
  }
}

// Back-compat name used by main.js
const updateSidebar = updateHUD;
