// Particle System Variables
let particles = [];
let settings = {
    flowTemplate: 'turbulence',
    symmetryType: 'kaleidoscope',
    symmetryCount: 8,
    particleCount: 2000,
    speed: 1.0,
    trail: 0.05,
    flowScale: 0.01,
    flowStrength: 1.0,
    noiseTime: 0.002,
    particleSize: 2,
    hueShift: 0.5,
    saturation: 80,
    brightness: 90,
    colorMode: 'velocity',
    colorIntensity: 1.5,
    colorVariance: 30,
    sizeVariation: true,
    rainbowTrails: true,
    renderMode: 'dots' // 'dots' or 'lines'
};

let timeOffset = 0;
let hueOffset = 0;
let savedFlows = {}; // Store saved flows
let isPaused = false; // Pause state

// Particle class
class Particle {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.x = random(width);
        this.y = random(height);
        this.prevX = this.x;
        this.prevY = this.y;
        this.vx = 0;
        this.vy = 0;
        this.alpha = random(100, 255);
        this.hueOffset = random(360);
    }
    
    update() {
        // Store previous position for line rendering
        this.prevX = this.x;
        this.prevY = this.y;
        
        // Get flow field force based on template
        let force = getFlowField(this.x, this.y, timeOffset);
        
        // Apply force
        this.vx += force.x * settings.flowStrength;
        this.vy += force.y * settings.flowStrength;
        
        // Limit velocity
        let speed = sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > settings.speed * 5) {
            this.vx = (this.vx / speed) * settings.speed * 5;
            this.vy = (this.vy / speed) * settings.speed * 5;
        }
        
        // Update position
        this.x += this.vx * settings.speed;
        this.y += this.vy * settings.speed;
        
        // Wrap around edges - reset prevX/prevY to avoid drawing lines across the canvas
        let wrapped = false;
        if (this.x < 0) {
            this.x = width;
            wrapped = true;
        }
        if (this.x > width) {
            this.x = 0;
            wrapped = true;
        }
        if (this.y < 0) {
            this.y = height;
            wrapped = true;
        }
        if (this.y > height) {
            this.y = 0;
            wrapped = true;
        }
        
        // If wrapped, reset previous position to current to avoid drawing long lines
        if (wrapped) {
            this.prevX = this.x;
            this.prevY = this.y;
        }
        
        // Damping
        this.vx *= 0.95;
        this.vy *= 0.95;
    }
    
    display() {
        // Calculate color based on selected color mode
        let hue = this.getHue();
        
        // Size variation based on speed if enabled
        let size = settings.particleSize;
        if (settings.sizeVariation) {
            let speed = sqrt(this.vx * this.vx + this.vy * this.vy);
            size = settings.particleSize + (speed * 0.3);
        }
        
        if (settings.renderMode === 'lines') {
            // Draw as lines
            stroke(hue, settings.saturation, settings.brightness, this.alpha);
            strokeWeight(size);
            line(this.prevX, this.prevY, this.x, this.y);
        } else {
            // Draw as dots (default)
            noStroke();
            fill(hue, settings.saturation, settings.brightness, this.alpha);
            circle(this.x, this.y, size);
        }
    }
    
    getHue() {
        let speed = sqrt(this.vx * this.vx + this.vy * this.vy);
        let centerX = width / 2;
        let centerY = height / 2;
        let dx = this.x - centerX;
        let dy = this.y - centerY;
        let dist = sqrt(dx * dx + dy * dy);
        let angle = atan2(dy, dx);
        let hue = 0;
        
        switch (settings.colorMode) {
            case 'velocity':
                // Color based on velocity (original)
                hue = (hueOffset + this.hueOffset + speed * 10 * settings.colorIntensity) % 360;
                break;
                
            case 'radial':
                // Color based on distance from center
                hue = (hueOffset + (dist * 0.5 * settings.colorIntensity) + this.hueOffset * 0.3) % 360;
                break;
                
            case 'spiral':
                // Spiral color pattern
                hue = (hueOffset + angle * 57.3 + dist * 0.3 * settings.colorIntensity) % 360;
                break;
                
            case 'angle':
                // Color based on angle from center
                hue = (hueOffset + (angle + PI) * 57.3 * settings.colorIntensity + this.hueOffset * 0.2) % 360;
                break;
                
            case 'layered':
                // Concentric color zones
                let zone = floor(dist / (50 / settings.colorIntensity)) % 6;
                hue = (hueOffset + zone * 60 + this.hueOffset * 0.5) % 360;
                break;
                
            case 'psychedelic':
                // Combination of multiple factors
                hue = (hueOffset + 
                       speed * 15 * settings.colorIntensity + 
                       angle * 57.3 * 0.5 + 
                       sin(dist * 0.02 + timeOffset * 10) * 60) % 360;
                break;
        }
        
        // Add color variance
        hue = (hue + random(-settings.colorVariance, settings.colorVariance)) % 360;
        if (hue < 0) hue += 360;
        
        return hue;
    }
}

// Flow field templates
function getFlowField(x, y, t) {
    let force = { x: 0, y: 0 };
    let centerX = width / 2;
    let centerY = height / 2;
    let dx = x - centerX;
    let dy = y - centerY;
    let dist = sqrt(dx * dx + dy * dy);
    let angle = atan2(dy, dx);
    
    switch (settings.flowTemplate) {
        case 'vortex':
            // Rotating vortex
            let vortexAngle = angle + noise(x * settings.flowScale, y * settings.flowScale, t) * TWO_PI;
            let vortexStrength = map(dist, 0, width / 2, 2, 0.5);
            force.x = cos(vortexAngle) * vortexStrength;
            force.y = sin(vortexAngle) * vortexStrength;
            break;
            
        case 'spiral':
            // Spiral inward/outward
            let spiralAngle = angle + dist * 0.01 + t * 2;
            let spiralPulse = sin(t * 3) * 0.5 + 0.5;
            force.x = cos(spiralAngle) * (1 + spiralPulse);
            force.y = sin(spiralAngle) * (1 + spiralPulse);
            break;
            
        case 'radial':
            // Radial pulse
            let pulse = sin(dist * 0.02 - t * 5) * 2;
            let radialAngle = angle + noise(x * settings.flowScale, y * settings.flowScale) * PI;
            force.x = cos(radialAngle) * pulse;
            force.y = sin(radialAngle) * pulse;
            break;
            
        case 'waves':
            // Wave patterns
            let waveX = sin(y * 0.01 + t * 3) * 2;
            let waveY = cos(x * 0.01 + t * 3) * 2;
            force.x = waveX;
            force.y = waveY;
            break;
            
        case 'turbulence':
            // Perlin noise turbulence
            let turbAngle = noise(x * settings.flowScale, y * settings.flowScale, t) * TWO_PI * 4;
            let turbStrength = noise(x * settings.flowScale * 2, y * settings.flowScale * 2, t * 0.5) * 2;
            force.x = cos(turbAngle) * turbStrength;
            force.y = sin(turbAngle) * turbStrength;
            break;
            
        case 'rose':
            // Rose curve pattern
            let k = 5;
            let roseAngle = angle + sin(k * angle + t * 2) * PI;
            let roseStrength = map(sin(dist * 0.01 - t * 2), -1, 1, 0.5, 2);
            force.x = cos(roseAngle) * roseStrength;
            force.y = sin(roseAngle) * roseStrength;
            break;
            
        case 'flower':
            // Flower petal pattern
            let petalCount = 8;
            let petalAngle = angle + sin(petalCount * angle) * 0.5;
            let petalPulse = abs(sin(dist * 0.02 + t * 3));
            force.x = cos(petalAngle) * (1 + petalPulse);
            force.y = sin(petalAngle) * (1 + petalPulse);
            break;
    }
    
    return force;
}

// p5.js setup
function setup() {
    let canvas = createCanvas(windowWidth - 300, windowHeight);
    canvas.parent('canvas-container');
    colorMode(HSB, 360, 100, 100, 255);
    
    // Initialize particles
    for (let i = 0; i < settings.particleCount; i++) {
        particles.push(new Particle());
    }
    
    // Load saved flows from localStorage
    loadSavedFlows();
    
    // Setup controls
    setupControls();
}

// p5.js draw loop
function draw() {
    // If paused, don't update anything
    if (isPaused) {
        return;
    }
    
    // Apply trail effect with rainbow trails option
    if (settings.rainbowTrails) {
        fill(hueOffset % 360, settings.saturation * 0.2, 5, settings.trail * 255);
    } else {
        fill(0, 0, 0, settings.trail * 255);
    }
    rect(0, 0, width, height);
    
    // Update time offset for animations
    timeOffset += settings.noiseTime;
    hueOffset += settings.hueShift;
    if (hueOffset > 360) hueOffset = 0;
    
    // Adjust particle count
    while (particles.length < settings.particleCount) {
        particles.push(new Particle());
    }
    while (particles.length > settings.particleCount) {
        particles.pop();
    }
    
    // Update and draw particles with symmetry
    if (settings.symmetryType === 'none') {
        // No symmetry - just draw once
        for (let p of particles) {
            p.update();
            p.display();
        }
    } else {
        // Draw with symmetry
        push();
        translate(width / 2, height / 2);
        
        for (let p of particles) {
            p.update();
            
            // Draw symmetric copies
            for (let i = 0; i < settings.symmetryCount; i++) {
                push();
                
                if (settings.symmetryType === 'radial') {
                    rotate((TWO_PI / settings.symmetryCount) * i);
                    translate(p.x - width / 2, p.y - height / 2);
                } else if (settings.symmetryType === 'kaleidoscope') {
                    rotate((TWO_PI / settings.symmetryCount) * i);
                    if (i % 2 === 1) {
                        scale(1, -1); // Mirror every other segment
                    }
                    translate(p.x - width / 2, p.y - height / 2);
                } else if (settings.symmetryType === 'mirror') {
                    if (i === 0) {
                        translate(p.x - width / 2, p.y - height / 2);
                    } else if (i === 1) {
                        scale(-1, 1);
                        translate(p.x - width / 2, p.y - height / 2);
                    } else if (i === 2) {
                        scale(1, -1);
                        translate(p.x - width / 2, p.y - height / 2);
                    } else if (i === 3) {
                        scale(-1, -1);
                        translate(p.x - width / 2, p.y - height / 2);
                    }
                }
                
                p.display();
                pop();
                
                if (settings.symmetryType === 'mirror' && i >= 3) break;
            }
        }
        
        pop();
    }
}

// Window resize handler
function windowResized() {
    resizeCanvas(windowWidth - 300, windowHeight);
}

// Setup UI controls
function setupControls() {
    // Flow template
    document.getElementById('flowTemplate').addEventListener('change', (e) => {
        settings.flowTemplate = e.target.value;
    });
    
    // Symmetry type
    document.getElementById('symmetryType').addEventListener('change', (e) => {
        settings.symmetryType = e.target.value;
    });
    
    // Symmetry count
    setupSlider('symmetryCount', (val) => {
        settings.symmetryCount = parseInt(val);
    });
    
    // Particle count
    setupSlider('particleCount', (val) => {
        settings.particleCount = parseInt(val);
    });
    
    // Speed
    setupSlider('speed', (val) => {
        settings.speed = parseFloat(val);
    });
    
    // Trail
    setupSlider('trail', (val) => {
        settings.trail = parseFloat(val);
    });
    
    // Flow scale
    setupSlider('flowScale', (val) => {
        settings.flowScale = parseFloat(val);
    });
    
    // Flow strength
    setupSlider('flowStrength', (val) => {
        settings.flowStrength = parseFloat(val);
    });
    
    // Noise time
    setupSlider('noiseTime', (val) => {
        settings.noiseTime = parseFloat(val);
    });
    
    // Render mode
    document.getElementById('renderMode').addEventListener('change', (e) => {
        settings.renderMode = e.target.value;
    });
    
    // Particle size
    setupSlider('particleSize', (val) => {
        settings.particleSize = parseFloat(val);
    });
    
    // Hue shift
    setupSlider('hueShift', (val) => {
        settings.hueShift = parseFloat(val);
    });
    
    // Saturation
    setupSlider('saturation', (val) => {
        settings.saturation = parseInt(val);
    });
    
    // Brightness
    setupSlider('brightness', (val) => {
        settings.brightness = parseInt(val);
    });
    
    // Color mode
    document.getElementById('colorMode').addEventListener('change', (e) => {
        settings.colorMode = e.target.value;
    });
    
    // Color intensity
    setupSlider('colorIntensity', (val) => {
        settings.colorIntensity = parseFloat(val);
    });
    
    // Color variance
    setupSlider('colorVariance', (val) => {
        settings.colorVariance = parseInt(val);
    });
    
    // Size variation
    document.getElementById('sizeVariation').addEventListener('change', (e) => {
        settings.sizeVariation = e.target.checked;
    });
    
    // Rainbow trails
    document.getElementById('rainbowTrails').addEventListener('change', (e) => {
        settings.rainbowTrails = e.target.checked;
    });
    
    // Saved Flows
    setupSavedFlowsControls();
    
    // Pause button
    const pauseBtn = document.getElementById('pauseBtn');
    pauseBtn.addEventListener('click', () => {
        isPaused = !isPaused;
        if (isPaused) {
            pauseBtn.textContent = '▶ Resume';
            pauseBtn.style.background = 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)';
        } else {
            pauseBtn.textContent = '⏸ Pause';
            pauseBtn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        }
    });
    
    // Clear button
    document.getElementById('clearBtn').addEventListener('click', () => {
        background(0);
    });
    
    // Reset button
    document.getElementById('resetBtn').addEventListener('click', () => {
        resetSettings();
    });
}

// Helper function to setup sliders
function setupSlider(id, callback) {
    let slider = document.getElementById(id);
    let valueDisplay = document.getElementById(id + 'Value');
    
    slider.addEventListener('input', (e) => {
        let val = e.target.value;
        valueDisplay.textContent = val;
        callback(val);
    });
}

// Reset all settings to defaults
function resetSettings() {
    settings = {
        flowTemplate: 'turbulence',
        symmetryType: 'kaleidoscope',
        symmetryCount: 8,
        particleCount: 2000,
        speed: 1.0,
        trail: 0.05,
        flowScale: 0.01,
        flowStrength: 1.0,
        noiseTime: 0.002,
        particleSize: 2,
        hueShift: 0.5,
        saturation: 80,
        brightness: 90,
        colorMode: 'velocity',
        colorIntensity: 1.5,
        colorVariance: 30,
        sizeVariation: true,
        rainbowTrails: true,
        renderMode: 'dots'
    };
    
    // Update UI
    document.getElementById('flowTemplate').value = 'turbulence';
    document.getElementById('symmetryType').value = 'kaleidoscope';
    updateSlider('symmetryCount', 8);
    updateSlider('particleCount', 2000);
    updateSlider('speed', 1.0);
    updateSlider('trail', 0.05);
    updateSlider('flowScale', 0.01);
    updateSlider('flowStrength', 1.0);
    updateSlider('noiseTime', 0.002);
    document.getElementById('renderMode').value = 'dots';
    updateSlider('particleSize', 2);
    updateSlider('hueShift', 0.5);
    updateSlider('saturation', 80);
    updateSlider('brightness', 90);
    document.getElementById('colorMode').value = 'velocity';
    updateSlider('colorIntensity', 1.5);
    updateSlider('colorVariance', 30);
    document.getElementById('sizeVariation').checked = true;
    document.getElementById('rainbowTrails').checked = true;
    
    background(0);
}

// Helper to update slider UI
function updateSlider(id, value) {
    document.getElementById(id).value = value;
    document.getElementById(id + 'Value').textContent = value;
}

// ===== SAVED FLOWS FUNCTIONALITY =====

function loadSavedFlows() {
    const stored = localStorage.getItem('particleSandboxFlows');
    if (stored) {
        try {
            savedFlows = JSON.parse(stored);
            updateSavedFlowsDropdown();
        } catch (e) {
            console.error('Error loading saved flows:', e);
            savedFlows = {};
        }
    }
}

function saveSavedFlows() {
    localStorage.setItem('particleSandboxFlows', JSON.stringify(savedFlows));
}

function updateSavedFlowsDropdown() {
    const dropdown = document.getElementById('savedFlowsDropdown');
    // Clear existing options except the first one
    dropdown.innerHTML = '<option value="">-- Load Saved Flow --</option>';
    
    // Add saved flows
    for (let name in savedFlows) {
        let option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        dropdown.appendChild(option);
    }
}

function setupSavedFlowsControls() {
    // Save flow button
    document.getElementById('saveFlowBtn').addEventListener('click', () => {
        const nameInput = document.getElementById('flowNameInput');
        const name = nameInput.value.trim();
        
        if (name === '') {
            alert('Please enter a name for your flow');
            return;
        }
        
        // Save current settings
        savedFlows[name] = { ...settings };
        saveSavedFlows();
        updateSavedFlowsDropdown();
        
        // Clear input and show success
        nameInput.value = '';
        
        // Select the newly saved flow
        document.getElementById('savedFlowsDropdown').value = name;
    });
    
    // Load flow from dropdown
    document.getElementById('savedFlowsDropdown').addEventListener('change', (e) => {
        const name = e.target.value;
        if (name && savedFlows[name]) {
            loadFlow(savedFlows[name]);
        }
    });
    
    // Delete flow button
    document.getElementById('deleteFlowBtn').addEventListener('click', () => {
        const dropdown = document.getElementById('savedFlowsDropdown');
        const name = dropdown.value;
        
        if (name && savedFlows[name]) {
            if (confirm(`Delete flow "${name}"?`)) {
                delete savedFlows[name];
                saveSavedFlows();
                updateSavedFlowsDropdown();
                dropdown.value = '';
            }
        } else {
            alert('Please select a flow to delete');
        }
    });
    
    // Export flow button
    document.getElementById('exportFlowBtn').addEventListener('click', () => {
        const dropdown = document.getElementById('savedFlowsDropdown');
        const name = dropdown.value;
        
        let dataToExport;
        let filename;
        
        if (name && savedFlows[name]) {
            // Export specific flow
            dataToExport = { [name]: savedFlows[name] };
            filename = `flow_${name}.json`;
        } else {
            // Export all flows
            if (Object.keys(savedFlows).length === 0) {
                alert('No flows to export. Save a flow first!');
                return;
            }
            dataToExport = savedFlows;
            filename = 'particle_flows.json';
        }
        
        const dataStr = JSON.stringify(dataToExport, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
    });
    
    // Import flow button
    document.getElementById('importFlowInput').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const imported = JSON.parse(event.target.result);
                
                // Merge imported flows
                let count = 0;
                for (let name in imported) {
                    if (typeof imported[name] === 'object') {
                        savedFlows[name] = imported[name];
                        count++;
                    }
                }
                
                saveSavedFlows();
                updateSavedFlowsDropdown();
                alert(`Successfully imported ${count} flow(s)`);
            } catch (err) {
                alert('Error importing file: ' + err.message);
            }
        };
        reader.readAsText(file);
        
        // Reset file input
        e.target.value = '';
    });
}

function loadFlow(flowSettings) {
    // Load settings
    settings = { ...flowSettings };
    
    // Update UI
    document.getElementById('flowTemplate').value = settings.flowTemplate;
    document.getElementById('symmetryType').value = settings.symmetryType;
    updateSlider('symmetryCount', settings.symmetryCount);
    updateSlider('particleCount', settings.particleCount);
    updateSlider('speed', settings.speed);
    updateSlider('trail', settings.trail);
    updateSlider('flowScale', settings.flowScale);
    updateSlider('flowStrength', settings.flowStrength);
    updateSlider('noiseTime', settings.noiseTime);
    
    // Render mode (with fallback for older saved flows)
    if (settings.renderMode !== undefined) {
        document.getElementById('renderMode').value = settings.renderMode;
    } else {
        settings.renderMode = 'dots';
        document.getElementById('renderMode').value = 'dots';
    }
    
    updateSlider('particleSize', settings.particleSize);
    updateSlider('hueShift', settings.hueShift);
    updateSlider('saturation', settings.saturation);
    updateSlider('brightness', settings.brightness);
    
    // Color effects (new system)
    if (settings.colorMode !== undefined) {
        document.getElementById('colorMode').value = settings.colorMode;
        updateSlider('colorIntensity', settings.colorIntensity);
        updateSlider('colorVariance', settings.colorVariance);
        document.getElementById('sizeVariation').checked = settings.sizeVariation;
        document.getElementById('rainbowTrails').checked = settings.rainbowTrails;
    }
}
