// Data-driven upgrade tree definitions
// Each section defines nodes with id, title, desc, cost, requires, effect

const Tech = {
  sections: {
    storage: {
      title: 'Storage Shed',
      nodes: [
        { id:'storage-cap-1', title:'Shelving', tier:'capacity', badges:['+100 capacity'], desc:'Add structured shelving to keep ore sorted and accessible. Increases overall inventory capacity to reduce overflow issues and improves inventory visibility.', cost: () => Math.round(State.getUpgradeCost('storageCapacity')*0.9), requires: [], effect: ()=> State.buyUpgrade('storageCapacity') },
        { id:'storage-cap-2', title:'Warehouse extension', tier:'capacity', badges:['+100 capacity'], desc:'Expand the storage shed with an annex and reinforced floor. Provides additional room for bulk ore and supplies, reducing the risk of bottlenecks during peak production.', cost: () => State.getUpgradeCost('storageCapacity'), requires: ['storage-cap-1'], effect: ()=> State.buyUpgrade('storageCapacity') },
        { id:'storage-sec-1', title:'Locks & chains', tier:'unlock', badges:['↓ Theft'], desc:'Install better locks and reinforced chains on doors and crates. Reduces chance of petty theft and tampering, particularly during off-hours.', cost: () => Math.round(State.getUpgradeCost('security')*0.9), requires: [], effect: ()=> State.buyUpgrade('security') },
        { id:'storage-sec-2', title:'Night watch', tier:'unlock', badges:['↓↓ Theft'], desc:'Hire a night watch to patrol the yard after hours. Deters organized theft and protects high-value stock, improving overall inventory security.', cost: () => Math.round(State.getUpgradeCost('security')*1.2), requires: ['storage-sec-1'], effect: ()=> State.buyUpgrade('security') }
      ]
    },
    tools: {
      title:'Tool Store',
      nodes: [
        { id:'tool-pickaxe', title:'Pickaxe stock', tier:'tool', badges:['+1 pickaxe'], desc:'Expand the pool of available pickaxes for new hires. Reliable hand tools ensure consistent output in early operations and are cheap to maintain.', cost: ()=>800, requires: [], effect: ()=> State.buyTool('pickaxe', 800) },
        { id:'tool-electricity', title:'Electricity', tier:'unlock', badges:['Unlocks powered tools'], desc:'Install a basic electrical line and panel in the tool shed. Enables connection of powered equipment and supports further electrical improvements.', cost: ()=> Math.round(State.getUpgradeCost('electricity')*0.9), requires: [], effect: ()=> State.buyUpgrade('electricity') },
        { id:'tool-worklights', title:'Work lights', tier:'safety', badges:['↓ Accidents'], desc:'Fit the mine with portable work lights. Improves visibility, reduces missteps, and lowers accident rates in poorly lit tunnels.', cost: ()=> 1500, requires: ['tool-electricity'], effect: (cost)=> State.purchaseTech('tool-worklights', cost) },
        { id:'tool-outlets', title:'Power outlets', tier:'unlock', badges:['Enable drills'], desc:'Add power outlets at staging areas and key junctions. Enables operation and charging of powered tools at depth with minimal downtime.', cost: ()=> 2000, requires: ['tool-electricity'], effect: (cost)=> State.purchaseTech('tool-outlets', cost) },
        { id:'tool-drill', title:'Power drill', tier:'prod', badges:['+25% eff'], desc:'Purchase a pneumatic or electric drill. Greatly increases material removal rates compared to hand tools, especially in harder rock.', cost: ()=>5200, requires: ['tool-outlets'], effect: ()=> State.buyTool('drill', 5200) }
      ]
    },
    infrastructure: {
      title:'Mine Infrastructure',
      nodes: [
        { id:'infra-electricity', title:'Electricity', tier:'unlock', badges:['Power on'], desc:'Run electrical lines and panels through the main shafts. Powers essential systems and unlocks more advanced infrastructure.', cost: ()=> Math.round(State.getUpgradeCost('electricity')), requires: [], effect: ()=> State.buyUpgrade('electricity'), data:['Enables pumps, ventilation, and lighting', '+3 mine safety baseline'] },
        { id:'infra-vent-1', title:'Ventilation I', tier:'safety', badges:['↓ Respiratory risk'], desc:'Install ducting and a small fan system. Improves air turnover and reduces the buildup of dust and gases in shafts and work faces.', cost: ()=> Math.round(State.getUpgradeCost('ventilation')*0.95), requires: ['infra-electricity'], effect: ()=> State.buyUpgrade('ventilation'), data:['Reduces pneumonia/dust risks','Improves working conditions in heat'] },
        { id:'infra-pumps-1', title:'Pumps I', tier:'safety', badges:['↓ Flooding risk'], desc:'Deploy basic water pumps and drainage channels. Helps prevent standing water and reduces the chance of sudden flooding after heavy rain.', cost: ()=> State.getUpgradeCost('pumps'), requires: ['infra-electricity'], effect: ()=> State.buyUpgrade('pumps'), data:['Reduces flooding risk during heavy rain','Keeps tunnels traversable'] },
        { id:'infra-lighting', title:'Lighting', tier:'safety', badges:['↓ Injuries','↑ Efficiency'], desc:'With more light, crews can see hazards sooner and work precisely. Better visibility prevents injuries and nudges efficiency upward.', cost: ()=> 1300, requires:['infra-electricity'], effect: (cost)=> State.purchaseTech('infra-lighting', cost), data:['Reduces minor accident chance','Slight efficiency boost in production'] },
        { id:'infra-depth-1', title:'Depth +20m', tier:'depth', badges:['Unlock deeper veins'], desc:'Hire a demolition team to dig and shore up the shaft by an additional 20 meters. Deeper levels may reveal new mineral seams.', cost: ()=> Math.round(State.getUpgradeCost('depth')*1.05), requires: [], effect: ()=> State.buyUpgrade('depth'), data:['+20 m shaft depth','Unlocks deeper veins with survey'] },
        { id:'infra-geologist', title:'Hire geologist surveyor', tier:'unlock', badges:['Reveal veins'], desc:'Contract a field geologist to map and assess new veins at your current depth. Reveals deeper iron and copper/gold prospects for assignment.', cost: ()=> 1400, requires:['infra-depth-1'], effect: (cost)=> State.purchaseTech('infra-geologist', cost), data:['Reveals new veins at current depth','Enables assignment to newly found seams'] }
      ]
    },
    safety: {
      title:'Health & Safety',
      nodes: [
        { id:'safety-routines', title:'Safety routines', tier:'safety', badges:['+5 safety'], desc:'Formalize daily checks and shift briefings. A structured routine helps spot hazards early and improves overall discipline across crews.', cost: ()=> State.getUpgradeCost('safetyRoutines'), requires: [], effect: ()=> State.buyUpgrade('safetyRoutines') },
        { id:'safety-gear', title:'Protective gear', tier:'safety', badges:['↓ Injury severity'], desc:'Provide helmets, eye protection, gloves, and sturdy boots. Better gear reduces the frequency and severity of injuries on the line.', cost: ()=> Math.round(State.getUpgradeCost('protectiveGear')*0.95), requires: [], effect: ()=> State.buyUpgrade('protectiveGear') },
        { id:'safety-training', title:'Training', tier:'safety', badges:['↓ Incidents'], desc:'Run periodic workshops on safe handling, signaling, and tool use. A well-trained crew avoids mistakes and near-misses.', cost: ()=> Math.round(State.getUpgradeCost('training')*1.05), requires: [], effect: ()=> State.buyUpgrade('training') },
        { id:'safety-firstaid', title:'First aid stations', tier:'safety', badges:['↑ Recovery'], desc:'Set up stations with supplies and basic equipment. Faster first response helps stabilize injuries and reduce downtime.', cost: ()=> State.getUpgradeCost('firstAid'), requires: ['safety-gear'], effect: ()=> State.buyUpgrade('firstAid') },
        { id:'safety-drills', title:'Emergency drills', tier:'safety', badges:['↓ Response time'], desc:'Conduct regular evacuation and incident drills. Practiced teams respond faster under pressure and limit cascading risks.', cost: ()=> Math.round(State.getUpgradeCost('emergencyDrills')*1.05), requires: ['safety-training'], effect: ()=> State.buyUpgrade('emergencyDrills') }
      ]
    },
    intelligence: {
      title: 'Business Intelligence',
      nodes: [
        { id:'bi-analyst', title:'Local data analyst', tier:'unlock', badges:['Detailed charts'], desc:'Hire a local data analyst to clean and chart your production and price histories. Unlocks more granular mineral dashboards and trend indicators.', cost: ()=> 900, requires: [], effect: (cost)=> State.purchaseTech('bi-analyst', cost) },
        { id:'bi-fixer', title:'Hire fixer (contracts)', tier:'unlock', badges:['Contracts'], desc:'Bring on a fixer with local connections to scout contract opportunities. Lays groundwork for forward sales and price guarantees (content coming).', cost: ()=> 1800, requires: ['bi-analyst'], effect: (cost)=> State.purchaseTech('bi-fixer', cost) },
        { id:'bi-ticker', title:'Telegraph ticker subscription', tier:'unlock', badges:['Price signals'], desc:'Subscribe to a regional commodity ticker via telegraph. Gain early price signals and outlook summaries to time your sales more effectively.', cost: ()=> 1400, requires: ['bi-analyst'], effect: (cost)=> State.purchaseTech('bi-ticker', cost) }
      ]
    }
  }
};


