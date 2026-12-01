// ============================================
// RENDERER - Drawing functions
// ============================================

const Renderer = {
    ctx: null,
    canvas: null,

    init(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
    },

    clear() {
        this.ctx.clearRect(0, 0, CONFIG.canvas.width, CONFIG.canvas.height);
    },

    drawBackground(camera) {
        const ctx = this.ctx;
        
        // Sky gradient (evening/dusk) - fixed, doesn't scroll
        const skyGradient = ctx.createLinearGradient(0, 0, 0, CONFIG.canvas.height);
        skyGradient.addColorStop(0, '#0f1524');
        skyGradient.addColorStop(0.3, '#1a2a4a');
        skyGradient.addColorStop(0.6, '#2d4a6f');
        skyGradient.addColorStop(1, '#4a7a9f');
        ctx.fillStyle = skyGradient;
        ctx.fillRect(0, 0, CONFIG.canvas.width, CONFIG.canvas.height);

        // Stars (fixed)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        for (let i = 0; i < 80; i++) {
            const x = (i * 37 + 13) % CONFIG.canvas.width;
            const y = (i * 23 + 7) % (CONFIG.canvas.height * 0.5);
            const size = ((i * 7) % 3) * 0.5 + 0.5;
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
        }

        // Moon (fixed)
        ctx.fillStyle = '#f5f5dc';
        ctx.beginPath();
        ctx.arc(CONFIG.canvas.width - 80, 60, 30, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#0f1524';
        ctx.beginPath();
        ctx.arc(CONFIG.canvas.width - 65, 55, 26, 0, Math.PI * 2);
        ctx.fill();

        // Parallax mountains (slow scroll)
        this.drawMountains(camera);
    },

    drawMountains(camera) {
        const ctx = this.ctx;
        const parallax = camera.x * 0.1 * camera.zoom;
        
        // Back mountains
        ctx.fillStyle = 'rgba(30, 45, 80, 0.7)';
        ctx.beginPath();
        ctx.moveTo(-parallax, CONFIG.canvas.height);
        
        for (let x = 0; x <= CONFIG.canvas.width + 200; x += 100) {
            const height = 150 + Math.sin(x * 0.01 + 1) * 80 + Math.sin(x * 0.02) * 40;
            ctx.lineTo(x - parallax % 200, CONFIG.canvas.height - height);
        }
        ctx.lineTo(CONFIG.canvas.width + 200, CONFIG.canvas.height);
        ctx.closePath();
        ctx.fill();

        // Front mountains
        const parallax2 = camera.x * 0.2 * camera.zoom;
        ctx.fillStyle = 'rgba(45, 65, 100, 0.6)';
        ctx.beginPath();
        ctx.moveTo(-parallax2, CONFIG.canvas.height);
        
        for (let x = 0; x <= CONFIG.canvas.width + 200; x += 80) {
            const height = 100 + Math.sin(x * 0.015 + 2) * 60 + Math.sin(x * 0.03) * 30;
            ctx.lineTo(x - parallax2 % 160, CONFIG.canvas.height - height);
        }
        ctx.lineTo(CONFIG.canvas.width + 200, CONFIG.canvas.height);
        ctx.closePath();
        ctx.fill();
    },

    drawSkier(skier, camera) {
        const ctx = this.ctx;
        
        ctx.save();
        
        // Apply camera transform (same as track)
        ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
        ctx.scale(camera.zoom, camera.zoom);
        
        // Skier transform
        ctx.translate(skier.x, skier.y);
        ctx.rotate(skier.rotation);

        // Body dimensions based on position
        const bodyHeight = 25 + skier.bodyPosition * 12;
        const bodyOffset = skier.bodyPosition * 6;
        const leanOffset = skier.lean * 4;

        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(0, 22, 28, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Skis
        ctx.fillStyle = '#1a1a2e';
        ctx.beginPath();
        ctx.roundRect(-30, 14, 60, 8, 4);
        ctx.fill();
        
        // Ski bindings
        ctx.fillStyle = '#444';
        ctx.fillRect(-6, 12, 12, 5);

        // Legs
        ctx.fillStyle = '#2d3a5f';
        
        // Left leg
        ctx.beginPath();
        ctx.moveTo(-7 + leanOffset, 12);
        ctx.lineTo(-9 + leanOffset, -bodyHeight + 18 + bodyOffset);
        ctx.lineTo(-2 + leanOffset, -bodyHeight + 18 + bodyOffset);
        ctx.lineTo(0 + leanOffset, 12);
        ctx.closePath();
        ctx.fill();
        
        // Right leg
        ctx.beginPath();
        ctx.moveTo(0 + leanOffset, 12);
        ctx.lineTo(2 + leanOffset, -bodyHeight + 18 + bodyOffset);
        ctx.lineTo(9 + leanOffset, -bodyHeight + 18 + bodyOffset);
        ctx.lineTo(7 + leanOffset, 12);
        ctx.closePath();
        ctx.fill();

        // Body/torso
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.ellipse(leanOffset * 1.2, -bodyHeight - 2 + bodyOffset, 12, 17, skier.lean * 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Head
        ctx.fillStyle = '#fad390';
        ctx.beginPath();
        ctx.arc(leanOffset * 0.8, -bodyHeight - 24 + bodyOffset, 10, 0, Math.PI * 2);
        ctx.fill();

        // Helmet
        ctx.fillStyle = '#3498db';
        ctx.beginPath();
        ctx.arc(leanOffset * 0.8, -bodyHeight - 27 + bodyOffset, 11, Math.PI * 1.15, Math.PI * -0.15);
        ctx.fill();
        
        // Goggles
        ctx.fillStyle = '#1a1a2e';
        ctx.beginPath();
        ctx.ellipse(leanOffset * 0.8 + 4, -bodyHeight - 24 + bodyOffset, 7, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Arms
        ctx.strokeStyle = '#c0392b';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        
        const armY = -bodyHeight + 2 + bodyOffset;
        const poleEndY = 18 - skier.bodyPosition * 10;
        
        ctx.beginPath();
        ctx.moveTo(-9 + leanOffset, armY);
        ctx.quadraticCurveTo(-16 - skier.lean * 8, armY + 12, -24 - skier.lean * 12, poleEndY);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(9 + leanOffset, armY);
        ctx.quadraticCurveTo(16 - skier.lean * 8, armY + 12, 24 - skier.lean * 12, poleEndY);
        ctx.stroke();

        // Poles
        ctx.strokeStyle = '#1a1a2e';
        ctx.lineWidth = 3;
        
        ctx.beginPath();
        ctx.moveTo(-24 - skier.lean * 12, poleEndY);
        ctx.lineTo(-28 - skier.lean * 14, poleEndY + 30);
        ctx.moveTo(24 - skier.lean * 12, poleEndY);
        ctx.lineTo(28 - skier.lean * 14, poleEndY + 30);
        ctx.stroke();

        ctx.restore();

        // Status indicator (screen space, not world space)
        if (!skier.onGround && skier.hasJumped) {
            this.drawAirborneIndicator(skier, camera);
        }
    },

    drawAirborneIndicator(skier, camera) {
        const ctx = this.ctx;
        
        // Convert skier position to screen space
        const screenX = (skier.x - camera.x) * camera.zoom;
        const screenY = (skier.y - camera.y) * camera.zoom - 60;
        
        // Safety check
        if (!isFinite(screenX) || !isFinite(screenY)) return;
        
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';

        let status = 'AIRBORNE';
        let color = 'rgba(255, 255, 255, 0.9)';
        
        if (Math.abs(skier.rotationVelocity) > 0.06) {
            status = 'SPINNING!';
            color = 'rgba(255, 215, 0, 1)';
        } else if (skier.bodyPosition > 0.5) {
            status = 'FLIGHT POSE';
            color = 'rgba(0, 230, 220, 1)';
        }

        // Background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(screenX - 45, screenY - 10, 90, 22);
        
        ctx.fillStyle = color;
        ctx.fillText(status, screenX, screenY + 5);
    },

    drawHUD(skier, score) {
        const ctx = this.ctx;

        // Control indicator
        this.drawControlIndicator(skier);
        
        // Jump charge indicator
        if (CONFIG.visual.showChargeIndicator) {
            this.drawChargeIndicator(skier);
        }
        
        // Speed indicator
        this.drawSpeedIndicator(skier);
    },

    drawControlIndicator(skier) {
        const ctx = this.ctx;
        const x = 70;
        const y = CONFIG.canvas.height - 70;
        const size = 35;

        // Background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.roundRect(x - size - 12, y - size - 12, size * 2 + 24, size * 2 + 24, 12);
        ctx.fill();

        // Crosshair
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - size, y);
        ctx.lineTo(x + size, y);
        ctx.moveTo(x, y - size);
        ctx.lineTo(x, y + size);
        ctx.stroke();

        // Position dot
        const dotX = x + skier.lean * size * 0.85;
        const dotY = y - skier.bodyPosition * size * 0.85;

        ctx.fillStyle = 'rgba(0, 206, 201, 0.4)';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#00cec9';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 7, 0, Math.PI * 2);
        ctx.fill();

        // Label
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = '11px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('STANCE', x, y + size + 22);
    },

    drawChargeIndicator(skier) {
        const ctx = this.ctx;
        const x = 150;
        const y = CONFIG.canvas.height - 70;
        const width = 80;
        const height = 16;

        // Only show when on ground
        if (skier.hasJumped && !skier.onGround) return;

        // Background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.roundRect(x - 10, y - height - 20, width + 20, height + 40, 8);
        ctx.fill();

        // Charge bar background
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(x, y - height/2, width, height);

        // Charge fill
        const charge = skier.jumpCharge || 0;
        const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
        gradient.addColorStop(0, '#fdcb6e');
        gradient.addColorStop(0.5, '#f39c12');
        gradient.addColorStop(1, '#e74c3c');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y - height/2, width * charge, height);

        // Border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y - height/2, width, height);

        // Label
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = '11px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('JUMP CHARGE', x + width/2, y + height + 8);
    },

    drawSpeedIndicator(skier) {
        const ctx = this.ctx;
        const speed = Math.sqrt(skier.vx * skier.vx + skier.vy * skier.vy);
        const maxSpeed = 20;
        const percentage = Math.min(speed / maxSpeed, 1);

        const x = CONFIG.canvas.width - 50;
        const y = CONFIG.canvas.height - 120;
        const width = 18;
        const height = 90;

        // Background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.roundRect(x - 12, y - 12, width + 24, height + 45, 10);
        ctx.fill();

        // Bar background
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(x, y, width, height);

        // Speed fill
        const gradient = ctx.createLinearGradient(x, y + height, x, y);
        gradient.addColorStop(0, '#00b894');
        gradient.addColorStop(0.5, '#fdcb6e');
        gradient.addColorStop(1, '#e74c3c');
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y + height * (1 - percentage), width, height * percentage);

        // Border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, width, height);

        // Label
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = '11px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('SPEED', x + width/2, y + height + 20);
        
        // Speed value
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Arial';
        ctx.fillText(Math.floor(speed * 3) + '', x + width/2, y + height + 35);
    }
};
