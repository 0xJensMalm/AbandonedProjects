// ============================================
// SKI JUMP 2D - Main Game Logic (Stable Version)
// ============================================

// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.canvas.width;
canvas.height = CONFIG.canvas.height;

// Initialize renderer
Renderer.init(canvas, ctx);

// Initialize track
Track.calculate();

// Game state
let gameState = 'start';
let animationId = null;

// Camera - simplified and stable
const camera = {
    x: 0,
    y: 0,
    zoom: CONFIG.camera.zoom,
    
    update(skier) {
        const cfg = CONFIG.camera;
        
        // Calculate visible world dimensions
        const viewW = CONFIG.canvas.width / this.zoom;
        const viewH = CONFIG.canvas.height / this.zoom;
        
        // Target: skier slightly left of center, with lead
        let targetX = skier.x - viewW * 0.3 + cfg.leadDistance;
        let targetY = skier.y - viewH * 0.4;
        
        // Clamp to reasonable bounds
        targetX = Math.max(cfg.minX, targetX);
        targetY = Math.max(-200, Math.min(Track.totalHeight - viewH, targetY));
        
        // Smooth follow
        this.x += (targetX - this.x) * cfg.followSpeed;
        this.y += (targetY - this.y) * cfg.followSpeed;
        
        // Safety clamp
        if (!isFinite(this.x)) this.x = 0;
        if (!isFinite(this.y)) this.y = 0;
    },
    
    reset(skier) {
        this.zoom = CONFIG.camera.zoom;
        
        const viewW = CONFIG.canvas.width / this.zoom;
        const viewH = CONFIG.canvas.height / this.zoom;
        
        if (skier && isFinite(skier.x) && isFinite(skier.y)) {
            this.x = Math.max(CONFIG.camera.minX, skier.x - viewW * 0.3);
            this.y = Math.max(-200, skier.y - viewH * 0.4);
        } else {
            this.x = 0;
            this.y = 0;
        }
    }
};

// Skier object
const skier = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rotation: 0,
    rotationVelocity: 0,
    bodyPosition: 0,
    bodyPositionTarget: 0,
    lean: 0,
    leanTarget: 0,
    onGround: true,
    hasJumped: false,
    hasLanded: false,
    jumpCharge: 0,
    timeSinceJump: 0,

    reset() {
        const t = CONFIG.track;
        const s = t.scale;
        
        // Start position: at the beginning of the slope (just after platform)
        this.x = (t.startPlatformLength * s) + 30;
        
        // Get ground at start position
        const ground = Track.getGroundInfo(this.x);
        if (ground && isFinite(ground.y)) {
            this.y = ground.y - CONFIG.skier.groundOffset;
            this.rotation = ground.angle || 0;
        } else {
            this.y = t.startY;
            this.rotation = 0;
        }
        
        // Initial push to start sliding (gives a good start)
        this.vx = 3;
        this.vy = 0;
        
        this.rotationVelocity = 0;
        this.bodyPosition = 0;
        this.bodyPositionTarget = 0;
        this.lean = 0;
        this.leanTarget = 0;
        this.onGround = true;
        this.hasJumped = false;
        this.hasLanded = false;
        this.jumpCharge = 0;
        this.timeSinceJump = 0;
    }
};

// Input state
const keys = {
    up: false,
    down: false,
    left: false,
    right: false
};

// Score tracking
let score = {
    distance: 0,
    style: 0,
    airTime: 0,
    landingBonus: 0
};

// ============================================
// INPUT HANDLING
// ============================================

document.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
    }
    if (e.code === 'ArrowUp') keys.up = true;
    if (e.code === 'ArrowDown') keys.down = true;
    if (e.code === 'ArrowLeft') keys.left = true;
    if (e.code === 'ArrowRight') keys.right = true;
    if (e.code === 'Space') {
        if (gameState === 'playing') pauseGame();
        else if (gameState === 'paused') resumeGame();
    }
});

document.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowUp') keys.up = false;
    if (e.code === 'ArrowDown') keys.down = false;
    if (e.code === 'ArrowLeft') keys.left = false;
    if (e.code === 'ArrowRight') keys.right = false;
});

// ============================================
// UI ELEMENTS
// ============================================

const startScreen = document.getElementById('start-screen');
const resultScreen = document.getElementById('result-screen');
const pauseScreen = document.getElementById('pause-screen');
const playBtn = document.getElementById('playBtn');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const retryBtn = document.getElementById('retryBtn');
const resumeBtn = document.getElementById('resumeBtn');

playBtn.addEventListener('click', startGame);
startBtn.addEventListener('click', startGame);
pauseBtn.addEventListener('click', pauseGame);
resetBtn.addEventListener('click', resetGame);
retryBtn.addEventListener('click', resetGame);
resumeBtn.addEventListener('click', resumeGame);

// ============================================
// GAME STATE MANAGEMENT
// ============================================

function startGame() {
    startScreen.classList.add('hidden');
    resultScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameState = 'playing';
    pauseBtn.disabled = false;
    skier.reset();
    camera.reset(skier);
    score = { distance: 0, style: 0, airTime: 0, landingBonus: 0 };
    gameLoop();
}

function pauseGame() {
    if (gameState === 'playing') {
        gameState = 'paused';
        pauseScreen.classList.remove('hidden');
        pauseBtn.textContent = 'Resume';
        cancelAnimationFrame(animationId);
    }
}

function resumeGame() {
    if (gameState === 'paused') {
        gameState = 'playing';
        pauseScreen.classList.add('hidden');
        pauseBtn.textContent = 'Pause';
        gameLoop();
    }
}

function resetGame() {
    cancelAnimationFrame(animationId);
    skier.reset();
    camera.reset(skier);
    score = { distance: 0, style: 0, airTime: 0, landingBonus: 0 };
    resultScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameState = 'playing';
    pauseBtn.disabled = false;
    pauseBtn.textContent = 'Pause';
    gameLoop();
}

function finishGame() {
    gameState = 'finished';
    pauseBtn.disabled = true;

    const s = CONFIG.scoring;
    score.distance = Math.max(0, Math.floor((skier.x - Track.jumpPointX) / s.distanceDivisor));
    score.landingBonus = calculateLandingBonus();
    const totalScore = score.distance * s.distanceMultiplier + score.style + score.landingBonus;

    document.getElementById('final-distance').textContent = score.distance;
    document.getElementById('final-style').textContent = score.style + score.landingBonus;
    document.getElementById('final-score').textContent = totalScore;

    setTimeout(() => {
        resultScreen.classList.remove('hidden');
    }, 500);
}

function calculateLandingBonus() {
    const ground = Track.getGroundInfo(skier.x);
    if (!ground || ground.y === Infinity) return 0;
    
    const optimalAngle = ground.angle || 0;
    const angleDiff = Math.abs(normalizeAngle(skier.rotation) - optimalAngle);
    const bonus = Math.max(0, Math.floor((1 - angleDiff / Math.PI) * CONFIG.scoring.maxLandingBonus));
    return bonus;
}

function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
}

// ============================================
// PHYSICS UPDATE
// ============================================

function updateSkier() {
    const p = CONFIG.physics;
    const c = CONFIG.control;
    const j = CONFIG.jump;
    const l = CONFIG.landing;
    const a = CONFIG.air;

    // Handle input
    skier.bodyPositionTarget = 0;
    skier.leanTarget = 0;

    if (keys.up) skier.bodyPositionTarget = 1;
    if (keys.down) skier.bodyPositionTarget = -1;
    if (keys.left) skier.leanTarget = -1;
    if (keys.right) skier.leanTarget = 1;

    // Smooth damping
    skier.bodyPosition += (skier.bodyPositionTarget - skier.bodyPosition) * c.positionDamping;
    skier.lean += (skier.leanTarget - skier.lean) * c.positionDamping;

    // Get ground info
    const ground = Track.getGroundInfo(skier.x);
    const groundY = (ground && isFinite(ground.y)) ? ground.y : Infinity;
    const groundAngle = (ground && isFinite(ground.angle)) ? ground.angle : 0;

    if (skier.onGround) {
        updateGroundPhysics(groundY, groundAngle, p, c, j);
    } else {
        updateAirPhysics(groundY, groundAngle, p, c, l, a, j);
    }

    // Update position
    skier.x += skier.vx;
    skier.y += skier.vy;

    // Safety bounds
    if (!isFinite(skier.x)) skier.x = 0;
    if (!isFinite(skier.y)) skier.y = CONFIG.track.startY;
    if (!isFinite(skier.vx)) skier.vx = 0;
    if (!isFinite(skier.vy)) skier.vy = 0;

    // Update camera
    camera.update(skier);

    // Update UI
    const s = CONFIG.scoring;
    const dist = Math.max(0, Math.floor((skier.x - Track.jumpPointX) / s.distanceDivisor));
    document.getElementById('distance').textContent = dist;
    document.getElementById('style').textContent = score.style;

    // Check if finished
    if (skier.hasLanded && skier.onGround && Math.abs(skier.vx) < l.stoppingThreshold) {
        finishGame();
    }

    // Check if fell off screen
    if (skier.y > Track.totalHeight + 200 || skier.x > Track.totalWidth + 500) {
        finishGame();
    }
}

function updateGroundPhysics(groundY, groundAngle, p, c, j) {
    // Jump charge mechanic - charge while crouching
    if (keys.down && !skier.hasJumped) {
        skier.jumpCharge = Math.min(j.maxCharge, skier.jumpCharge + j.chargeRate);
    } else if (!keys.down) {
        skier.jumpCharge = Math.max(0, skier.jumpCharge - j.chargeDecay);
    }

    // Check if we've left the ramp (entered air)
    if (groundY === Infinity) {
        // TAKEOFF!
        skier.onGround = false;
        skier.hasJumped = true;
        skier.timeSinceJump = 0;

        // Base jump boost (always get some lift)
        let jumpBoost = j.baseBoost;
        
        // Add charge bonus if popping (pressing up OR releasing crouch with charge)
        if (skier.jumpCharge > 0.3) {
            // Bigger boost if pressing up at the right moment
            const popMultiplier = keys.up ? 1.0 : 0.6;
            jumpBoost += skier.jumpCharge * j.chargeBoostMultiplier * popMultiplier;
        }
        
        // Body position affects jump (standing tall = more lift)
        if (skier.bodyPosition > 0) {
            jumpBoost *= (1 + skier.bodyPosition * 0.4);
        }
        
        // Apply the boost - UPWARD velocity (negative Y)
        skier.vy = -jumpBoost;
        
        // Maintain forward momentum with slight boost
        skier.vx *= j.horizontalBoost;

        // Initial rotation from lean (leaning forward at takeoff = forward spin)
        skier.rotationVelocity = skier.lean * 0.025;
        
        // Clear charge after use
        skier.jumpCharge = 0;
        
    } else {
        // ON GROUND - apply slope physics
        
        // Calculate current speed
        let speed = Math.sqrt(skier.vx * skier.vx + skier.vy * skier.vy);
        
        // Acceleration from gravity pulling down the slope
        // Steeper slope = more acceleration
        const slopeAccel = Math.sin(groundAngle) * p.gravity * p.slopeAccelMultiplier;
        speed += slopeAccel;
        
        // Apply friction (very low for ice)
        speed *= p.slopeFriction;
        
        // Speed cap
        if (p.maxSpeed && speed > p.maxSpeed) {
            speed = p.maxSpeed;
        }
        
        // Crouch for speed boost (tuck position reduces drag)
        if (skier.bodyPosition < -0.3) {
            speed *= c.crouchSpeedBoost;
        }
        
        // Convert speed back to velocity components along slope
        skier.vx = Math.cos(groundAngle) * speed;
        skier.vy = Math.sin(groundAngle) * speed;
        
        // Snap to ground surface
        skier.y = groundY - CONFIG.skier.groundOffset;
        
        // Match rotation to slope
        skier.rotation = groundAngle;
    }
}

function updateAirPhysics(groundY, groundAngle, p, c, l, a, j) {
    skier.timeSinceJump += 1/60;
    
    // Late pop window - can still boost shortly after takeoff
    if (keys.up && skier.timeSinceJump < j.popWindow && skier.jumpCharge > 0.2) {
        skier.vy -= skier.jumpCharge * j.chargeBoostMultiplier * 0.5;
        skier.jumpCharge = 0;
    }

    // Gravity (pulls down)
    skier.vy += p.gravity;

    // Air resistance
    skier.vx *= p.airResistance;
    skier.vy *= p.airResistance;

    // LIFT MECHANICS - body position affects flight
    if (a.liftEnabled) {
        // Standing tall (flight pose) = more lift, floatier
        if (skier.bodyPosition > 0) {
            // Reduce downward velocity when in flight pose
            skier.vy -= skier.bodyPosition * a.liftPower;
            // Slight forward boost from good form
            skier.vx += skier.bodyPosition * 0.02;
        }
        
        // Crouching = less drag, falls faster but maintains speed
        if (skier.bodyPosition < 0) {
            skier.vx *= (1 + Math.abs(skier.bodyPosition) * a.dragVariation);
        }
    }

    // ROTATION CONTROL
    // Lean left/right to rotate
    const leanControl = skier.lean * c.leanRotationPower;
    // Body position also affects rotation (subtle)
    const bodyControl = skier.bodyPosition * c.bodyRotationPower;
    
    skier.rotationVelocity += leanControl + bodyControl;
    skier.rotationVelocity *= c.rotationDamping;
    skier.rotation += skier.rotationVelocity;

    // Style points for tricks
    score.airTime++;
    if (Math.abs(skier.rotationVelocity) > CONFIG.scoring.styleThreshold) {
        score.style += Math.floor(Math.abs(skier.rotationVelocity) * CONFIG.scoring.styleMultiplier);
    }
    // Bonus for holding flight pose
    if (skier.bodyPosition > 0.7) {
        score.style += 1;
    }

    // Check landing - are we touching the ground?
    if (groundY !== Infinity && skier.y >= groundY - CONFIG.skier.groundOffset) {
        handleLanding(groundY, groundAngle, l);
    }
}

function handleLanding(groundY, groundAngle, l) {
    skier.onGround = true;
    skier.hasLanded = true;
    skier.y = groundY - CONFIG.skier.groundOffset;

    const impactAngle = Math.abs(normalizeAngle(skier.rotation) - groundAngle);

    if (impactAngle > l.crashAngleThreshold) {
        // Crash
        skier.vx *= l.crashSpeedRetention;
        skier.vy = 0;
    } else {
        // Smooth landing
        const landingSpeed = Math.sqrt(skier.vx * skier.vx + skier.vy * skier.vy);
        const retention = l.smoothLandingRetention * (1 - impactAngle / l.crashAngleThreshold * 0.3);
        skier.vx = Math.cos(groundAngle) * landingSpeed * retention;
        skier.vy = Math.sin(groundAngle) * landingSpeed * retention;
    }

    skier.rotation = groundAngle;
    skier.rotationVelocity = 0;
}

// ============================================
// GAME LOOP
// ============================================

function gameLoop() {
    if (gameState !== 'playing') return;

    updateSkier();

    Renderer.clear();
    Renderer.drawBackground(camera);
    Track.draw(ctx, camera);
    Renderer.drawSkier(skier, camera);
    Renderer.drawHUD(skier, score);

    animationId = requestAnimationFrame(gameLoop);
}

// ============================================
// INITIALIZATION
// ============================================

function initialRender() {
    Renderer.clear();
    skier.reset();
    camera.reset(skier);
    Renderer.drawBackground(camera);
    Track.draw(ctx, camera);
    Renderer.drawSkier(skier, camera);
}

initialRender();
