// ============================================
// TRACK - Ski Jump with Proper Geometry
// ============================================

const Track = {
    // Core track data
    inrunPoints: [],      // Points for the in-run (start to jump)
    landingPoints: [],    // Points for landing hill
    jumpPointX: 0,
    jumpPointY: 0,
    landingStartX: 0,
    landingStartY: 0,
    totalWidth: 0,
    totalHeight: 0,

    calculate() {
        const t = CONFIG.track;
        const s = t.scale;
        
        this.inrunPoints = [];
        this.landingPoints = [];
        
        // ========== IN-RUN ==========
        // Start with flat platform at top
        const platformStartX = 0;
        const platformEndX = t.startPlatformLength * s;
        
        this.inrunPoints.push({ x: platformStartX, y: t.startY });
        this.inrunPoints.push({ x: platformEndX, y: t.startY });
        
        // Slope down - use smooth curve
        const slopeStartX = platformEndX;
        const slopeEndX = slopeStartX + t.inrunLength * s;
        const slopeEndY = t.startY + t.inrunDropHeight * s;
        
        // Generate smooth slope points (ease into the steep part)
        const slopeSteps = 12;
        for (let i = 1; i <= slopeSteps; i++) {
            const progress = i / slopeSteps;
            // Smooth S-curve: starts gentle, gets steep, then levels for takeoff
            const eased = this.smoothstep(progress);
            const x = slopeStartX + (slopeEndX - slopeStartX) * progress;
            const y = t.startY + (slopeEndY - t.startY) * eased;
            this.inrunPoints.push({ x, y });
        }
        
        // Takeoff table - smooth curve from down to up (like a half-pipe transition)
        const takeoffStartX = slopeEndX;
        const takeoffStartY = slopeEndY;
        const takeoffEndX = takeoffStartX + t.takeoffLength * s;
        const takeoffEndY = takeoffStartY - t.takeoffRise * s; // Goes UP (subtract Y)
        
        // Use more points for smoother curve
        const takeoffSteps = 12;
        for (let i = 1; i <= takeoffSteps; i++) {
            const progress = i / takeoffSteps;
            // Sine curve for natural ski jump shape (smooth transition from down to up)
            // This creates the classic "J" shape of a ski jump takeoff
            const curveProgress = Math.sin(progress * Math.PI / 2); // 0 to 1 smoothly
            const x = takeoffStartX + (takeoffEndX - takeoffStartX) * progress;
            const y = takeoffStartY + (takeoffEndY - takeoffStartY) * curveProgress;
            this.inrunPoints.push({ x, y });
        }
        
        // Store jump point
        this.jumpPointX = takeoffEndX;
        this.jumpPointY = takeoffEndY;
        
        // ========== LANDING HILL ==========
        // Landing starts BELOW and AHEAD of the jump point
        this.landingStartX = this.jumpPointX + t.landingGapX * s;
        this.landingStartY = this.jumpPointY + t.landingGapY * s; // Below jump (add Y)
        
        this.landingPoints.push({ x: this.landingStartX, y: this.landingStartY });
        
        // Landing slope - gentle curve down
        const landingEndX = this.landingStartX + t.landingLength * s;
        const landingEndY = this.landingStartY + t.landingDropHeight * s;
        
        const landingSteps = 15;
        for (let i = 1; i <= landingSteps; i++) {
            const progress = i / landingSteps;
            // Gentle curve that flattens out at the end
            const eased = this.easeOutCubic(progress);
            const x = this.landingStartX + (landingEndX - this.landingStartX) * progress;
            const y = this.landingStartY + (landingEndY - this.landingStartY) * eased;
            this.landingPoints.push({ x, y });
        }
        
        // Flat outrun
        const outrunEndX = landingEndX + t.outrunLength * s;
        this.landingPoints.push({ x: outrunEndX, y: landingEndY });
        
        // Track bounds
        this.totalWidth = outrunEndX + 200;
        this.totalHeight = landingEndY + 400;
        
        return this;
    },

    // Easing functions for smooth curves
    smoothstep(t) {
        return t * t * (3 - 2 * t);
    },
    
    easeOutQuad(t) {
        return t * (2 - t);
    },
    
    easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
    },

    // Get ground info at position X
    getGroundInfo(x) {
        // Check in-run
        if (x <= this.jumpPointX) {
            return this.interpolatePoints(this.inrunPoints, x, 'inrun');
        }
        
        // Check air gap
        if (x < this.landingStartX) {
            return { y: Infinity, angle: 0, section: 'air' };
        }
        
        // Check landing
        return this.interpolatePoints(this.landingPoints, x, 'landing');
    },

    // Interpolate Y and angle at X position
    interpolatePoints(points, x, section) {
        if (points.length < 2) {
            return { y: Infinity, angle: 0, section: 'none' };
        }
        
        // Before first point
        if (x < points[0].x) {
            return { y: points[0].y, angle: 0, section };
        }
        
        // After last point
        const lastIdx = points.length - 1;
        if (x > points[lastIdx].x) {
            return { y: points[lastIdx].y, angle: 0, section };
        }
        
        // Find segment
        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            
            if (x >= p1.x && x <= p2.x) {
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                
                if (dx === 0) {
                    return { y: p1.y, angle: 0, section };
                }
                
                const t = (x - p1.x) / dx;
                const y = p1.y + t * dy;
                const angle = Math.atan2(dy, dx);
                
                return { y, angle, section };
            }
        }
        
        return { y: Infinity, angle: 0, section: 'none' };
    },

    // Draw the track
    draw(ctx, camera) {
        ctx.save();
        ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
        ctx.scale(camera.zoom, camera.zoom);

        this.drawSnowFill(ctx);
        this.drawTrackSurface(ctx);
        this.drawTower(ctx);
        this.drawJumpIndicator(ctx);
        this.drawDistanceMarkers(ctx);

        ctx.restore();
    },

    drawSnowFill(ctx) {
        const gradient = ctx.createLinearGradient(0, 0, 0, this.totalHeight);
        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(0.4, '#f0f8ff');
        gradient.addColorStop(1, '#d4e8f5');
        
        ctx.fillStyle = gradient;
        
        // Fill in-run area
        ctx.beginPath();
        ctx.moveTo(this.inrunPoints[0].x, this.inrunPoints[0].y);
        for (const p of this.inrunPoints) {
            ctx.lineTo(p.x, p.y);
        }
        ctx.lineTo(this.jumpPointX, this.totalHeight);
        ctx.lineTo(0, this.totalHeight);
        ctx.closePath();
        ctx.fill();
        
        // Fill landing area
        ctx.beginPath();
        ctx.moveTo(this.landingPoints[0].x, this.landingPoints[0].y);
        for (const p of this.landingPoints) {
            ctx.lineTo(p.x, p.y);
        }
        const lastP = this.landingPoints[this.landingPoints.length - 1];
        ctx.lineTo(lastP.x, this.totalHeight);
        ctx.lineTo(this.landingStartX, this.totalHeight);
        ctx.closePath();
        ctx.fill();
    },

    drawTrackSurface(ctx) {
        // In-run surface (ice blue)
        ctx.strokeStyle = '#88c8e8';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        ctx.beginPath();
        ctx.moveTo(this.inrunPoints[0].x, this.inrunPoints[0].y);
        for (const p of this.inrunPoints) {
            ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        
        // Landing surface
        ctx.beginPath();
        ctx.moveTo(this.landingPoints[0].x, this.landingPoints[0].y);
        for (const p of this.landingPoints) {
            ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();

        // Highlight on top edge
        ctx.strokeStyle = '#c8e8ff';
        ctx.lineWidth = 4;
        
        ctx.beginPath();
        ctx.moveTo(this.inrunPoints[0].x, this.inrunPoints[0].y - 5);
        for (const p of this.inrunPoints) {
            ctx.lineTo(p.x, p.y - 5);
        }
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(this.landingPoints[0].x, this.landingPoints[0].y - 5);
        for (const p of this.landingPoints) {
            ctx.lineTo(p.x, p.y - 5);
        }
        ctx.stroke();
    },

    drawTower(ctx) {
        const t = CONFIG.track;
        const s = t.scale;
        const baseX = t.startPlatformLength * s * 0.4;
        const baseY = t.startY;
        
        // Main tower structure
        ctx.strokeStyle = '#4a5568';
        ctx.lineWidth = 10;
        
        ctx.beginPath();
        // Left support
        ctx.moveTo(baseX - 20, baseY);
        ctx.lineTo(baseX - 80, baseY + 600);
        // Right support
        ctx.moveTo(baseX + 200, baseY + 300);
        ctx.lineTo(baseX + 350, baseY + 800);
        ctx.stroke();

        // Cross beams
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let i = 1; i <= 6; i++) {
            const y1 = baseY + i * 90;
            const x1 = baseX - 20 - i * 10;
            const x2 = baseX + 200 + i * 25;
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y1 + 50);
        }
        ctx.stroke();

        // Platform railing
        ctx.strokeStyle = '#718096';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, baseY - 30);
        ctx.lineTo(t.startPlatformLength * s, baseY - 30);
        ctx.stroke();
        
        // Railing posts
        for (let x = 20; x < t.startPlatformLength * s; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, baseY);
            ctx.lineTo(x, baseY - 30);
            ctx.stroke();
        }
    },

    drawJumpIndicator(ctx) {
        // Mark the takeoff point
        ctx.fillStyle = 'rgba(255, 100, 100, 0.6)';
        ctx.beginPath();
        ctx.arc(this.jumpPointX, this.jumpPointY, 15, 0, Math.PI * 2);
        ctx.fill();
        
        // Arrow showing jump direction
        ctx.strokeStyle = 'rgba(255, 100, 100, 0.8)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(this.jumpPointX, this.jumpPointY);
        ctx.lineTo(this.jumpPointX + 60, this.jumpPointY - 40);
        ctx.stroke();
    },

    drawDistanceMarkers(ctx) {
        const v = CONFIG.visual;
        const sc = CONFIG.scoring;
        
        ctx.font = 'bold 28px Arial';
        ctx.textAlign = 'center';

        for (let d = 20; d <= v.maxDistanceMarker; d += v.distanceMarkerInterval) {
            const markerX = this.jumpPointX + d * sc.distanceDivisor;
            const ground = this.getGroundInfo(markerX);
            
            if (ground.y !== Infinity && ground.section !== 'air') {
                // Marker pole
                ctx.fillStyle = '#2d4a6f';
                ctx.fillRect(markerX - 4, ground.y - 25, 8, 50);
                
                // Flag
                ctx.fillStyle = d % 50 === 0 ? '#e74c3c' : '#3498db';
                ctx.beginPath();
                ctx.moveTo(markerX + 4, ground.y - 25);
                ctx.lineTo(markerX + 40, ground.y - 15);
                ctx.lineTo(markerX + 4, ground.y - 5);
                ctx.closePath();
                ctx.fill();
                
                // Label
                ctx.fillStyle = '#1a202c';
                ctx.fillText(`${d}m`, markerX, ground.y - 35);
            }
        }
    }
};
