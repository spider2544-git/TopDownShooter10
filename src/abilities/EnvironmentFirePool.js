// Environment Fire Pool - Permanent hazard (duplicated from MolotovPool)
// Never expires, used only as server-spawned environment hazard
class EnvironmentFirePool extends AbilityBase {
    constructor(x, y, radius = 200, dotDps = 20, dotDuration = 3.0) {
        super(x, y, null, {
            radius: radius,
            color: '#ff6600',
            maxLife: null, // Infinite duration
            serverSync: true
        });
        
        this.maxRadius = radius;
        this.elapsed = 0;
        
        // DOT application (baseline: 20 DPS like Molotov)
        this.dotDps = dotDps;
        this.dotDuration = dotDuration;
        this.dotTickInterval = 0.5; // Apply DOT every 0.5s for performance
        this.dotTickTimer = 0;
        
        console.log('[EnvironmentFirePool] Created at', x.toFixed(1), y.toFixed(1), 'radius:', radius.toFixed(1), 'dotDps:', dotDps.toFixed(1));
        
        // Flame animation - using particle system like fireball trail
        this._flameTime = 0;
        this._flameParticles = []; // Only flames/sparks stored locally
        this._particleSpawnTimer = 0;
        this._particleSpawnRate = 0.06; // Slower spawn rate for consistent emission (was 0.02)
        
        // Initialize global smoke particle array if needed
        if (!window._globalSmokeParticles) {
            window._globalSmokeParticles = [];
        }
        
        // Create burning wood chunks on ground (static glow positions)
        this._emberSpots = [];
        const emberCount = 60 + Math.floor(Math.random() * 40); // 60-100 embers
        for (let i = 0; i < emberCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * this.maxRadius * 0.95;
            this._emberSpots.push({
                offsetX: Math.cos(angle) * dist,
                offsetY: Math.sin(angle) * dist,
                width: 3 + Math.random() * 18, // Much more variation: 3-21 pixels
                height: 3 + Math.random() * 18, // Much more variation: 3-21 pixels
                rotation: Math.random() * Math.PI * 2, // Random rotation
                intensity: 0.6 + Math.random() * 0.4,
                phase: Math.random() * Math.PI * 2
            });
        }
        
        // Create irregular pool shape (like mud puddle)
        this._irregularShape = [];
        const shapePoints = 24; // Points around perimeter
        for (let i = 0; i < shapePoints; i++) {
            const angle = (i / shapePoints) * Math.PI * 2;
            const radiusVariation = 0.85 + Math.random() * 0.3; // 85-115% of radius
            const jitter = (Math.random() - 0.5) * 0.15; // Small random offset
            this._irregularShape.push({
                angle: angle + jitter,
                radiusMult: radiusVariation
            });
        }
        
        // Create static flame sprites scattered across pool
        this._flameSprites = [];
        const flameCount = 8 + Math.floor(Math.random() * 6); // 8-14 flames
        for (let i = 0; i < flameCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * this.maxRadius * 0.75;
            this._flameSprites.push({
                offsetX: Math.cos(angle) * dist,
                offsetY: Math.sin(angle) * dist,
                size: 12 + Math.random() * 8,
                intensity: 0.7 + Math.random() * 0.3,
                phase: Math.random() * Math.PI * 2,
                id: i
            });
        }
        
        // Performance: Update throttling
        this._physicsAccumulator = 0;
        this._physicsRate = 1/30; // Update physics at 30 FPS
        
        // Performance: Pre-rendered sprite cache for fire/smoke particles
        if (!EnvironmentFirePool._spriteCache) {
            console.log('[EnvironmentFirePool] Creating sprite cache...');
            EnvironmentFirePool._spriteCache = {};
            const sizes = [10, 15, 20, 30, 40]; // Pre-render 5 sizes
            
            // Fire particle sprites (orange/red)
            const fireColors = ['#ff6600', '#ffaa33', '#ff8800'];
            for (const size of sizes) {
                for (const color of fireColors) {
                    const canvas = document.createElement('canvas');
                    canvas.width = canvas.height = size * 2;
                    const ctx = canvas.getContext('2d');
                    
                    // Outer glow
                    const grad = ctx.createRadialGradient(size, size, 0, size, size, size);
                    grad.addColorStop(0, color);
                    grad.addColorStop(1, 'rgba(255, 100, 0, 0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(size, size, size, 0, Math.PI * 2);
                    ctx.fill();
                    
                    // Bright core
                    ctx.fillStyle = '#ffff99';
                    ctx.beginPath();
                    ctx.arc(size, size, size * 0.4, 0, Math.PI * 2);
                    ctx.fill();
                    
                    EnvironmentFirePool._spriteCache[`fire_${size}_${color}`] = canvas;
                }
            }
            
            console.log('[EnvironmentFirePool] Sprite cache created:', Object.keys(EnvironmentFirePool._spriteCache).length, 'sprites');
        }
    }
    
    update(dt, environment, enemies, players) {
        if (!this.alive) return;
        
        // Don't call super.update() to skip lifetime countdown
        this.age += dt;
        
        this.elapsed += dt;
        this._flameTime += dt;
        this.dotTickTimer += dt;
        this._particleSpawnTimer += dt;
        
        // Performance: Throttled physics updates (30 FPS instead of 60)
        this._physicsAccumulator += dt;
        
        // Spawn flame/smoke/spark particles constantly (not throttled for smooth emission)
        const currentR = this.maxRadius;
        const totalParticles = this._flameParticles.length + (window._globalSmokeParticles ? window._globalSmokeParticles.length : 0);
        
        // 50% reduction again: 105 -> 52 particles
        while (this._particleSpawnTimer >= this._particleSpawnRate && totalParticles < 52) {
            this._particleSpawnTimer -= this._particleSpawnRate;
            
            // Random position within pool
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * currentR * 0.85;
            const spawnX = this.x + Math.cos(angle) * dist;
            const spawnY = this.y + Math.sin(angle) * dist;
            
            // 25% flame, 75% smoke
            if (Math.random() < 0.25) {
                // Flame particle (local)
                this._flameParticles.push({
                    type: 'flame',
                    x: spawnX,
                    y: spawnY,
                    vx: (Math.random() - 0.5) * 30,
                    vy: -40 - Math.random() * 40, // Rise upward
                    life: 0.5 + Math.random() * 0.4, // Increased: 0.5-0.9s (was 0.4-0.7s)
                    maxLife: 0.9,
                    size: 8 + Math.random() * 6,
                    color: Math.random() > 0.5 ? '#ff6600' : '#ffaa33'
                });
            } else {
                // Smoke particle (global - renders on top!) - flat grey colors for performance
                if (window._globalSmokeParticles) {
                    // Simple flat grey colors (no gradients needed!)
                    const greyColors = ['#3a3a3a', '#454545', '#505050']; // 3 shades of grey
                    window._globalSmokeParticles.push({
                        type: 'smoke',
                        x: spawnX,
                        y: spawnY,
                        vx: (Math.random() - 0.5) * 25,
                        vy: -50 - Math.random() * 60, // Billow upwards faster!
                        life: 3.0 + Math.random() * 2.5, // Increased: 3.0-5.5s (was 2.5-4.5s)
                        maxLife: 5.5,
                        size: 14 + Math.random() * 16, // Start bigger
                        opacity: 0.075 + Math.random() * 0.075, // Half again: 0.075-0.15 (was 0.15-0.30)
                        color: greyColors[Math.floor(Math.random() * greyColors.length)] // Flat color
                    });
                }
            }
            
            // Occasional sparks (local)
            if (Math.random() < 0.2) {
                this._flameParticles.push({
                    type: 'spark',
                    x: spawnX,
                    y: spawnY,
                    vx: (Math.random() - 0.5) * 60,
                    vy: -(60 + Math.random() * 100),
                    life: 0.3 + Math.random() * 0.3,
                    maxLife: 0.6,
                    size: 2 + Math.random() * 2
                });
            }
        }
        
        // Performance: Update particle physics at 30 FPS only
        while (this._physicsAccumulator >= this._physicsRate) {
            this._physicsAccumulator -= this._physicsRate;
            
            // Update local flame/spark particles
            for (let i = this._flameParticles.length - 1; i >= 0; i--) {
                const p = this._flameParticles[i];
                p.life -= this._physicsRate;
                p.x += p.vx * this._physicsRate;
                p.y += p.vy * this._physicsRate;
                
                // Sparks affected by gravity
                if (p.type === 'spark') {
                    p.vy += 200 * this._physicsRate;
                }
                
                // Remove dead particles
                if (p.life <= 0) {
                    this._flameParticles.splice(i, 1);
                }
            }
            
            // Update global smoke particles (shared across all fire pools)
            if (window._globalSmokeParticles) {
                for (let i = window._globalSmokeParticles.length - 1; i >= 0; i--) {
                    const p = window._globalSmokeParticles[i];
                    if (!p) {
                        window._globalSmokeParticles.splice(i, 1);
                        continue;
                    }
                    
                    p.life -= this._physicsRate;
                    p.x += p.vx * this._physicsRate;
                    p.y += p.vy * this._physicsRate;
                    
                    // Smoke expands as it rises
                    p.size += 25 * this._physicsRate;
                    
                    // Remove dead particles
                    if (p.life <= 0) {
                        window._globalSmokeParticles.splice(i, 1);
                    }
                }
            }
        }
        
        // Apply DOT damage to players and enemies
        if (this.dotTickTimer >= this.dotTickInterval) {
            this.dotTickTimer = 0;
            this._applyDotToEntitiesInRadius(enemies, players);
        }
    }
    
    _applyDotToEntitiesInRadius(enemies, players) {
        const currentRadius = this.maxRadius;
        
        // Apply DOT to enemies (client-side for environment hazard)
        if (enemies && enemies.queryCircle) {
            const candidates = enemies.queryCircle(this.x, this.y, currentRadius);
            for (let i = 0; i < candidates.length; i++) {
                const e = candidates[i];
                if (!e || !e.alive) continue;
                
                const dx = e.x - this.x;
                const dy = e.y - this.y;
                const dist = Math.hypot(dx, dy);
                
                if (dist <= currentRadius + (e.radius || 26)) {
                    // Apply DOT locally for regular enemies
                    if (e.applyDot && typeof e.applyDot === 'function') {
                        try {
                            // For server-synchronized entities, send DOT to server
                            if (e.serverSync && window.networkManager) {
                                window.networkManager.sendTargetDummyDot(this.dotDps, this.dotDuration);
                            } else if (e.name === 'NPC_B' && e._serverId && window.networkManager) {
                                window.networkManager.sendNPCDot(e._serverId, this.dotDps, this.dotDuration);
                            } else {
                                // For regular enemies, apply DOT locally
                                e.applyDot(this.dotDps, this.dotDuration, { owner: null });
                            }
                        } catch(err) {
                            console.error('[EnvironmentFirePool] Failed to apply DOT to enemy:', err);
                        }
                    }
                }
            }
        }
        
    // DOT damage is server-authoritative (multiplayer-only game)
    // Client only renders VFX, server handles all damage
    // No need to apply DOT to players on client side
    }
    
    draw(ctx, camera) {
        if (!this.alive) return;
        
        const sx = this.x - camera.x;
        const sy = this.y - camera.y;
        const currentR = this.maxRadius;
        const t = this._flameTime;
        
        ctx.save();
        
        // Draw dark charred ground base with irregular shape (no fade)
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = '#0a0604';
        ctx.beginPath();
        for (let i = 0; i < this._irregularShape.length; i++) {
            const point = this._irregularShape[i];
            const px = sx + Math.cos(point.angle) * currentR * point.radiusMult;
            const py = sy + Math.sin(point.angle) * currentR * point.radiusMult;
            if (i === 0) {
                ctx.moveTo(px, py);
            } else {
                ctx.lineTo(px, py);
            }
        }
        ctx.closePath();
        ctx.fill();
        
        // Draw subtle glow fill with irregular falloff
        const glowGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, currentR);
        glowGrad.addColorStop(0, 'rgba(255, 120, 40, 0.2)');
        glowGrad.addColorStop(0.4, 'rgba(255, 100, 30, 0.12)');
        glowGrad.addColorStop(0.7, 'rgba(255, 80, 20, 0.05)');
        glowGrad.addColorStop(1, 'rgba(255, 60, 10, 0)');
        ctx.globalAlpha = 1.0;
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        for (let i = 0; i < this._irregularShape.length; i++) {
            const point = this._irregularShape[i];
            const px = sx + Math.cos(point.angle) * currentR * point.radiusMult;
            const py = sy + Math.sin(point.angle) * currentR * point.radiusMult;
            if (i === 0) {
                ctx.moveTo(px, py);
            } else {
                ctx.lineTo(px, py);
            }
        }
        ctx.closePath();
        ctx.fill();
        
        // Draw burning wood chunks scattered across ground (square shapes)
        for (let i = 0; i < this._emberSpots.length; i++) {
            const ember = this._emberSpots[i];
            const ex = sx + ember.offsetX;
            const ey = sy + ember.offsetY;
            
            // Pulsing glow effect
            const pulse = 0.5 + Math.sin(t * 3 + ember.phase) * 0.3;
            const glowSize = Math.max(ember.width, ember.height) * (1.2 + pulse * 0.6);
            
            // Draw outer glow (circular gradient behind the chunk)
            const emberGrad = ctx.createRadialGradient(ex, ey, 0, ex, ey, glowSize);
            emberGrad.addColorStop(0, `rgba(255, 220, 150, ${ember.intensity * pulse * 0.7})`);
            emberGrad.addColorStop(0.3, `rgba(255, 140, 40, ${ember.intensity * 0.6})`);
            emberGrad.addColorStop(0.6, `rgba(200, 60, 10, ${ember.intensity * 0.3})`);
            emberGrad.addColorStop(1, 'rgba(80, 20, 0, 0)');
            
            ctx.globalAlpha = 1.0;
            ctx.fillStyle = emberGrad;
            ctx.beginPath();
            ctx.arc(ex, ey, glowSize, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw the burning wood chunk as irregular rectangle
            ctx.save();
            ctx.translate(ex, ey);
            ctx.rotate(ember.rotation);
            
            // Charred wood base (dark)
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = '#1a0a00';
            ctx.fillRect(-ember.width / 2, -ember.height / 2, ember.width, ember.height);
            
            // Hot glowing edges (pulsing)
            ctx.globalAlpha = ember.intensity * pulse;
            const edgeGrad = ctx.createLinearGradient(-ember.width / 2, 0, ember.width / 2, 0);
            edgeGrad.addColorStop(0, 'rgba(255, 100, 20, 0.8)');
            edgeGrad.addColorStop(0.5, 'rgba(255, 180, 60, 1)');
            edgeGrad.addColorStop(1, 'rgba(255, 100, 20, 0.8)');
            ctx.fillStyle = edgeGrad;
            ctx.fillRect(-ember.width / 2, -ember.height / 2, ember.width, ember.height);
            
            // Extra bright core for hottest chunks
            if (pulse > 0.6) {
                ctx.globalAlpha = (pulse - 0.6) * 2.0 * ember.intensity;
                ctx.fillStyle = '#fffacd';
                ctx.fillRect(-ember.width / 4, -ember.height / 4, ember.width / 2, ember.height / 2);
            }
            
            ctx.restore();
        }
        
        // Draw static flame sprites
        for (let i = 0; i < this._flameSprites.length; i++) {
            const flame = this._flameSprites[i];
            const fx = sx + flame.offsetX;
            const fy = sy + flame.offsetY;
            
            // Flickering animation
            const flicker = 0.7 + Math.sin(t * 4 + flame.phase) * 0.3;
            const wobble = Math.sin(t * 5 + flame.id) * 0.15;
            
            const flameSize = flame.size * flicker;
            
            // Flame gradient (yellow-white core to orange-red)
            const flameGrad = ctx.createRadialGradient(fx, fy, 0, fx, fy, flameSize);
            flameGrad.addColorStop(0, `rgba(255, 255, 200, ${flame.intensity * flicker})`);
            flameGrad.addColorStop(0.3, `rgba(255, 180, 60, ${flame.intensity * 0.8})`);
            flameGrad.addColorStop(0.6, `rgba(255, 100, 20, ${flame.intensity * 0.5})`);
            flameGrad.addColorStop(1, 'rgba(200, 50, 0, 0)');
            
            ctx.globalAlpha = 1.0;
            ctx.fillStyle = flameGrad;
            ctx.beginPath();
            // Vertical ellipse for flame shape
            ctx.ellipse(
                fx + wobble * flameSize * 0.2, 
                fy,
                flameSize * 0.6,
                flameSize * 1.2,
                wobble * 0.3,
                0, Math.PI * 2
            );
            ctx.fill();
            
            // Bright core
            ctx.globalAlpha = flame.intensity * flicker;
            ctx.fillStyle = '#ffffcc';
            ctx.beginPath();
            ctx.arc(fx, fy, flameSize * 0.3, 0, Math.PI * 2);
            ctx.fill();
        }
        
        // Draw only local flame/spark particles (smoke is drawn globally in ClientRender.js)
        // Pre-rendered sprite sizes
        const cachedSizes = [10, 15, 20, 30, 40];
        
        for (let i = 0; i < this._flameParticles.length; i++) {
            const p = this._flameParticles[i];
            const px = p.x - camera.x;
            const py = p.y - camera.y;
            
            // Frustum culling - skip if offscreen
            if (px < -p.size || px > 1920 + p.size || py < -p.size || py > 1080 + p.size) continue;
            
            const pFade = p.life / p.maxLife;
            
            if (p.type === 'flame') {
                // Performance: Use pre-rendered sprite instead of gradient
                // Find closest cached sprite size
                const closestSize = cachedSizes.reduce((prev, curr) => 
                    Math.abs(curr - p.size) < Math.abs(prev - p.size) ? curr : prev
                );
                
                const spriteKey = `fire_${closestSize}_${p.color}`;
                const sprite = EnvironmentFirePool._spriteCache[spriteKey];
                
                if (sprite) {
                    // Draw cached sprite (much faster than gradient)
                    ctx.globalAlpha = pFade * 0.8;
                    ctx.drawImage(sprite, 
                        px - p.size, py - p.size,  // Position
                        p.size * 2, p.size * 2      // Size (scaled)
                    );
                } else {
                    // Fallback: draw with gradient if sprite missing (shouldn't happen)
                    ctx.globalAlpha = pFade * 0.8;
                    
                    // Outer glow
                    const flameGrad = ctx.createRadialGradient(px, py, 0, px, py, p.size);
                    flameGrad.addColorStop(0, p.color);
                    flameGrad.addColorStop(1, 'rgba(255, 100, 0, 0)');
                    ctx.fillStyle = flameGrad;
                    ctx.beginPath();
                    ctx.arc(px, py, p.size, 0, Math.PI * 2);
                    ctx.fill();
                    
                    // Bright core
                    ctx.globalAlpha = pFade;
                    ctx.fillStyle = '#ffff99';
                    ctx.beginPath();
                    ctx.arc(px, py, p.size * 0.4, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else if (p.type === 'spark') {
                // Spark particle
                ctx.globalAlpha = pFade;
                
                // Spark glow
                ctx.fillStyle = '#ffaa44';
                ctx.beginPath();
                ctx.arc(px, py, p.size, 0, Math.PI * 2);
                ctx.fill();
                
                // Spark core (brighter)
                ctx.globalAlpha = pFade * 0.8;
                ctx.fillStyle = '#ffffcc';
                ctx.beginPath();
                ctx.arc(px, py, p.size * 0.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        
        // No boundary ring - irregular shape speaks for itself
        
        ctx.restore();
    }
    
    onExpire() {
        // Environment fire pools don't expire
        console.log('[EnvironmentFirePool] Fire pool removed at', this.x, this.y);
    }
}

window.EnvironmentFirePool = EnvironmentFirePool;

