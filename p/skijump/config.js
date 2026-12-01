// ============================================
// CONFIGURATION - Tweak these values!
// ============================================

const CONFIG = {
    // Canvas
    canvas: {
        width: 1200,
        height: 700
    },

    // Camera
    camera: {
        followSpeed: 0.08,          // How fast camera follows player (0-1)
        leadDistance: 100,          // Look ahead of player
        minX: -100,                 // Minimum camera X
        zoom: 0.35,                 // Zoom level (lower = more zoomed out)
    },

    // Physics - Core
    physics: {
        gravity: 0.22,              // Gravity strength (affects speed on slopes too)
        airResistance: 0.998,       // Air drag (closer to 1 = less drag)
        slopeFriction: 0.9998,      // Friction on slopes (closer to 1 = faster/more slippery)
        slopeAccelMultiplier: 2.2,  // How fast you accelerate on slopes (higher = faster)
        maxSpeed: 25,               // Maximum speed cap
    },

    // Physics - Player Control
    control: {
        rotationDamping: 0.93,      // How quickly rotation slows (closer to 1 = slower stop)
        positionDamping: 0.12,      // How fast body position changes (higher = snappier)
        leanRotationPower: 0.02,    // How much lean affects rotation in air
        bodyRotationPower: 0.01,    // How much body position affects rotation in air
        crouchSpeedBoost: 1.004,    // Speed multiplier when crouching on slope (tuck position)
    },

    // Physics - Jump (crouch-pop mechanic)
    jump: {
        chargeRate: 0.03,           // How fast jump charges while crouching
        maxCharge: 1.0,             // Maximum charge level
        chargeDecay: 0.02,          // How fast charge decays when not crouching
        baseBoost: 3.0,             // Base upward boost (minimum)
        chargeBoostMultiplier: 6.0, // Extra boost from full charge
        horizontalBoost: 1.08,      // Horizontal speed multiplier at takeoff
        popWindow: 0.4,             // Seconds after leaving ramp where pop still works
    },

    // Physics - Landing
    landing: {
        crashAngleThreshold: Math.PI / 2.5, // Angle difference for crash (~72 degrees)
        smoothLandingRetention: 0.94,       // Speed retained on smooth landing
        crashSpeedRetention: 0.2,           // Speed retained on crash
        stoppingThreshold: 0.3,             // Speed below this = stopped
    },

    // Physics - Air dynamics
    air: {
        liftEnabled: true,          // Enable lift based on body position
        liftPower: 0.12,            // How much standing up creates lift (increased!)
        dragVariation: 0.003,       // How much crouch reduces drag
    },

    // Track geometry (curved ski jump)
    track: {
        // Scale everything
        scale: 1.6,                 // Overall track scale multiplier
        
        // Starting platform (flat top)
        startPlatformLength: 80,
        startY: 80,                 // Starting height (top of hill)
        
        // In-run (the steep part going down)
        inrunLength: 400,
        inrunDropHeight: 450,       // How far down the slope goes
        
        // Takeoff table (smooth curve up at the end)
        takeoffLength: 180,         // Longer for smoother curve
        takeoffRise: 80,            // How much it rises before jump
        
        // Landing hill - positioned relative to jump
        landingGapX: 120,           // Horizontal distance after takeoff
        landingGapY: 100,           // How far BELOW the jump point landing starts
        landingLength: 700,
        landingDropHeight: 350,     // Landing hill drops this much
        
        // Outrun (flat end)
        outrunLength: 250,
    },

    // Skier
    skier: {
        groundOffset: 25,           // Distance from ground to skier center
        width: 40,
        height: 60,
        startOffset: 50,            // How far from start the skier begins
    },

    // Scoring
    scoring: {
        distanceDivisor: 6,         // Divide x-distance by this for meters
        distanceMultiplier: 2,      // Score multiplier for distance
        styleThreshold: 0.02,       // Minimum rotation speed to earn style points
        styleMultiplier: 15,        // Style points per rotation speed unit
        maxLandingBonus: 50,        // Maximum landing bonus points
    },

    // Visual
    visual: {
        distanceMarkerInterval: 20, // Meters between distance markers
        maxDistanceMarker: 200,     // Maximum distance marker to show
        showChargeIndicator: true,  // Show jump charge bar
    }
};
