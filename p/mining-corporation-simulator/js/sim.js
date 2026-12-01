// Simple shift simulation
function simulateShift(gs){
    const durationTicks = 30; // short sim
    let iron=0, copper=0, gold=0;
    let wages = 0;
    let accidents = [];
  
    const logs = [];
    const veinById = new Map(gs.veins.map(v => [v.id, v]));
    const staffById = new Map(gs.staff.map(s => [s.id, s]));
  
    // wages
    gs.assignments.forEach(a => { const s = staffById.get(a.staffId); wages += (s?.wage||0); });
  
    for (let t=0; t<durationTicks; t++){
      gs.assignments.forEach(a => {
        const s = staffById.get(a.staffId); if (!s || s.injured) return;
        const v = veinById.get(a.veinId); if (!v) return;
  
        const skill = s.skill/100;
        const assigned = gs.toolAssignments && gs.toolAssignments[s.id];
        const toolBonus = assigned ? assigned.efficiency : 0;
        // Efficiency derived from health and morale
        const eff = ( (s.efficiency||80)/100 ) * ((s.health||100)/100) * ((gs.morale||70)/100);
        const fatiguePenalty = 0; // replaced by efficiency
        // Weather efficiency penalty based on temperature (22°C baseline → 0, 50°C → 50%)
        const temp = gs.temperatureC || 22;
        const tempPenalty = Math.max(0, Math.min(1, (temp - 22) / (50 - 22))) * 0.5; // up to 50%
        const typePenalty = gs.weatherType === "Heat wave" ? 0.10 : 0; // small additional pressure
        const weatherPenalty = tempPenalty + typePenalty;
        // Lighting tech small boost
        const lightingBoost = (gameState.tech && gameState.tech['infra-lighting']) ? 0.02 : 0;
        const base = 0.5*skill + 0.4*v.richness + toolBonus + 0.2*eff + lightingBoost - weatherPenalty - v.depth*0.03;
        const prod = Math.max(0, base + (Math.random()-0.5)*0.05); // small noise
  
        if (v.mineral === "iron") iron += prod*6;
        if (v.mineral === "copper") copper += prod*4;
        if (v.mineral === "gold") gold += prod*0.8;
  
        // hazard
        const vent = (gs.upgrades.ventilation||0)*0.08;
        const pumps = (gs.upgrades.pumps||0)*0.05;
        const hazard = Math.max(0, v.hazard + v.depth*0.04 - vent - pumps);
        // Adjust mine safety by weather type
        let safety = (gs.mineSafety||60)/100;
        if (gs.weatherType === "Rain") safety *= 0.9; // -10%
        if (gs.weatherType === "Heavy rain") safety *= 0.7; // -30%
        // Disaggregate multiple risk types with individual probabilities, scaled down overall
        const baseRisk = 0.006 + hazard*0.010 * (1 - safety);
        let roll = Math.random();
        if (roll < baseRisk){
          const roll = Math.random();
          let desc = "Minor accident"; let drop = 8;
          const gear = (gs.upgrades.protectiveGear||0) * 0.02;
          const train = (gs.upgrades.training||0) * 0.02;
          const firstAid = (gs.upgrades.firstAid||0) * 0.01;
          const drills = (gs.upgrades.emergencyDrills||0) * 0.02;
          const elec = (gs.upgrades.electricity||0) * 0.01;
          // Event weights
          const w = {
            pneumonia: Math.max(0, 0.25 - vent*0.5 - train*0.4),
            fallingRock: Math.max(0, 0.22 - train*0.3 - elec*0.2 - gear*0.2),
            sprain: Math.max(0, 0.20 - gear*0.5 - train*0.2),
            flooding: Math.max(0, 0.12 - pumps*0.6 - drills*0.4),
            equipment: Math.max(0, 0.10 - elec*0.3 - train*0.2),
            electrical: Math.max(0, 0.07 - elec*0.6 - train*0.3),
            entrapment: Math.max(0, 0.04 - drills*0.5 - train*0.2),
            toxicGas: Math.max(0, 0.08 - vent*0.6 - train*0.2)
          };
          const sum = Object.values(w).reduce((a,b)=>a+b,0) || 1;
          let pick = Math.random() * sum;
          let type = 'minor';
          for (const [k,val] of Object.entries(w)) { if ((pick -= val) <= 0){ type = k; break; } }
          if (type==='pneumonia'){ desc = "Developed pneumonia due to poor ventilation"; drop = 30; }
          else if (type==='fallingRock'){ desc = "Caught a falling rock"; drop = 22; }
          else if (type==='sprain'){ desc = "Slip and sprain"; drop = 12; }
          else if (type==='flooding'){ desc = "Flash flooding event"; drop = 35; }
          else if (type==='equipment'){ desc = "Equipment failure"; drop = 16; }
          else if (type==='electrical'){ desc = "Electrical hazard"; drop = 28; }
          else if (type==='entrapment'){ desc = "Entrapment"; drop = 26; }
          else if (type==='toxicGas'){ desc = "Toxic gas exposure"; drop = 24; }
          // Mitigate final severity by gear/first aid
          drop = Math.max(5, Math.round(drop * (1 - Math.min(0.35, gear + firstAid))));
          accidents.push({ staff:s.name, type: desc });
          s.injured = true;
          s.health = Math.max(0, (s.health||100) - drop);
          logs.push(`Accident: ${s.name} — ${desc} (-${drop}% health)`);
        }
      });
  
      if (t % 6 === 0){
        const total = Math.round(iron+copper+gold);
        logs.push(`Progress… total units ${total}`);
      }
      // Heavy rain flooding fatality check (simple): 20% chance to kill a random worker once per sim
      if (gs.weatherType === 'Heavy rain' && Math.random() < 0.20){
        const alive = gs.staff.filter(s=>!s.injured && (s.health||100) > 0);
        if (alive.length){
          const victim = alive[Math.floor(Math.random()*alive.length)];
          victim.health = 0; victim.injured = true;
          accidents.push({ staff:victim.name, type:'Flooding fatality' });
          logs.push(`Accident: ${victim.name} — Flooding fatality`);
        }
      }
    }
  
    // apply fatigue and pay wages
    gs.staff.forEach(s => { if (!s.injured) s.fatigue = Math.min(100, s.fatigue + 12); });
    const price = k => gs.prices[k][gs.prices[k].length-1];
    const revenue = Math.round(iron*price("iron") + copper*price("copper") + gold*price("gold"));
    gs.storehouse.iron += Math.round(iron);
    gs.storehouse.copper += Math.round(copper);
    gs.storehouse.gold += Math.round(gold);
    gs.cash += -wages; // selling happens in warehouse phase
  
    const report = {
      produced: { iron: Math.round(iron), copper: Math.round(copper), gold: Math.round(gold) },
      wages: Math.round(wages),
      accidents,
      logs
    };
    gs.lastShift = report;
    return report;
  }