class EnvironmentLobby {
        constructor(serverObstacles) {
                this.gridSize = 48;
                this.thickEvery = 4;
                this.bg = '#0e0e12';
                this.lineThin = '#151826';
                this.lineThick = '#202431';
                // 2000x2000 playable area → half-extent 1000
                this.boundary = 1000;
                this.wallThickness = 120;
                this.maxRange = 900; // not used for random obstacles here
                this.obstacles = [];
                this.spawnSafeX = 0;
                this.spawnSafeY = 0;
                this.spawnSafeRadius = 180;
                // Trench Crusade themed Merchant stall decorations near upper center
                
                // Use server obstacles if provided (multiplayer), otherwise generate locally (single player)
                if (serverObstacles && Array.isArray(serverObstacles)) {
                        console.log('[EnvironmentLobby] Using server-authoritative obstacles:', serverObstacles.length);
                        this.obstacles = serverObstacles.slice(); // Copy the array
                } else {
                        console.log('[EnvironmentLobby] Generating local obstacles (single player mode)');
                        this._addMerchantStall();
                }
        }

        _clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }

        _circleIntersectsRect(cx, cy, cr, ob) {
                const left = ob.x - ob.w / 2;
                const top = ob.y - ob.h / 2;
                const right = left + ob.w;
                const bottom = top + ob.h;
                const closestX = this._clamp(cx, left, right);
                const closestY = this._clamp(cy, top, bottom);
                const dx = cx - closestX;
                const dy = cy - closestY;
                return (dx * dx + dy * dy) < (cr * cr);
        }

        _addMerchantStall() {
                try {
                        const b = this.boundary;
                        // Base anchor near upper center
                        const ax = 0;
                        const ay = -b + 120; // slightly below top wall
                        // Counter (horizontal)
                        this.obstacles.push({ x: ax, y: ay + 26, w: 240, h: 22, fill: '#4a3a24', stroke: '#000000' });
                        // Sandbag rows (left and right)
                        this.obstacles.push({ x: ax - 180, y: ay, w: 150, h: 20, fill: '#b29f6b', stroke: '#2b2b2b' });
                        this.obstacles.push({ x: ax + 180, y: ay, w: 150, h: 20, fill: '#b29f6b', stroke: '#2b2b2b' });
                        // Crates stacks (left/right, two-high)
                        this.obstacles.push({ x: ax - 240, y: ay - 10, w: 40, h: 40, fill: '#6b4f2e', stroke: '#1f140b' });
                        this.obstacles.push({ x: ax - 240, y: ay - 54, w: 40, h: 40, fill: '#6b4f2e', stroke: '#1f140b' });
                        this.obstacles.push({ x: ax + 240, y: ay - 10, w: 40, h: 40, fill: '#6b4f2e', stroke: '#1f140b' });
                        this.obstacles.push({ x: ax + 240, y: ay - 54, w: 40, h: 40, fill: '#6b4f2e', stroke: '#1f140b' });
                        // Banner posts (thin verticals)
                        this.obstacles.push({ x: ax - 140, y: ay - 50, w: 10, h: 120, fill: '#553c2a', stroke: '#000000' });
                        this.obstacles.push({ x: ax + 140, y: ay - 50, w: 10, h: 120, fill: '#553c2a', stroke: '#000000' });
                        // Ammo crates in front corners (do not block central approach)
                        this.obstacles.push({ x: ax - 160, y: ay + 60, w: 36, h: 24, fill: '#5a7a3a', stroke: '#0f1a09' });
                        this.obstacles.push({ x: ax + 160, y: ay + 60, w: 36, h: 24, fill: '#5a7a3a', stroke: '#0f1a09' });
                        // Metal supply box behind counter (decoration behind merchant)
                        this.obstacles.push({ x: ax, y: ay - 40, w: 120, h: 18, fill: '#444c56', stroke: '#0c0f13' });
                } catch(_) {}
        }

        // Returns true if circle hits any obstacle
        circleHitsAny(cx, cy, cr) {
                for (let i = 0; i < this.obstacles.length; i++) {
                        if (this._circleIntersectsRect(cx, cy, cr, this.obstacles[i])) return true;
                }
                return false;
        }

        // Returns true if the segment from (x1,y1) to (x2,y2) intersects any obstacle AABB
        lineHitsAny(x1, y1, x2, y2) {
                const segIntersectsAabb = (x1, y1, x2, y2, ob) => {
                        const left = ob.x - ob.w / 2;
                        const top = ob.y - ob.h / 2;
                        const right = left + ob.w;
                        const bottom = top + ob.h;
                        let t0 = 0, t1 = 1;
                        const dx = x2 - x1;
                        const dy = y2 - y1;
                        const clip = (p, q) => {
                                if (p === 0) return q >= 0; // parallel and inside
                                const r = q / p;
                                if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
                                else { if (r < t0) return false; if (r < t1) t1 = r; }
                                return true;
                        };
                        if (!clip(-dx, x1 - left)) return false;
                        if (!clip(dx, right - x1)) return false;
                        if (!clip(-dy, y1 - top)) return false;
                        if (!clip(dy, bottom - y1)) return false;
                        return t0 <= t1;
                };
                for (let i = 0; i < this.obstacles.length; i++) {
                        if (segIntersectsAabb(x1, y1, x2, y2, this.obstacles[i])) return true;
                }
                return false;
        }

        resolveCircleMove(x, y, radius, dx, dy) {
                let newX = x;
                let newY = y;
                if (dx !== 0) {
                        newX += dx;
                        for (let i = 0; i < this.obstacles.length; i++) {
                                const ob = this.obstacles[i];
                                if (!this._circleIntersectsRect(newX, newY, radius, ob)) continue;
                                const left = ob.x - ob.w / 2;
                                const right = left + ob.w;
                                if (dx > 0) newX = left - radius; else newX = right + radius;
                        }
                }
                if (dy !== 0) {
                        newY += dy;
                        for (let i = 0; i < this.obstacles.length; i++) {
                                const ob = this.obstacles[i];
                                if (!this._circleIntersectsRect(newX, newY, radius, ob)) continue;
                                const top = ob.y - ob.h / 2;
                                const bottom = top + ob.h;
                                if (dy > 0) newY = top - radius; else newY = bottom + radius;
                        }
                }
                const b = this.boundary;
                if (newX > b - radius) newX = b - radius;
                if (newX < -b + radius) newX = -b + radius;
                if (newY > b - radius) newY = b - radius;
                if (newY < -b + radius) newY = -b + radius;
                return { x: newX, y: newY };
        }

        isInsideBounds(x, y, radius = 0) {
                const b = this.boundary - radius;
                return x >= -b && x <= b && y >= -b && y <= b;
        }

        draw(ctx, camera, viewport) {
                const w = viewport.width;
                const h = viewport.height;
                const gridSize = this.gridSize;
                const thickEvery = this.thickEvery;

                // Background is already filled in screen space by ClientRender before transforms
                // No need to fill again here

                const mod = (a, n) => ((a % n) + n) % n;
                
                // Vertical lines - extend to cover negative space and beyond viewport for zoom
                let startX = -mod(camera.x, gridSize);
                let baseIndexX = Math.floor(camera.x / gridSize);
                for (let i = -2, x = startX - gridSize * 2; x <= w + gridSize * 2; i++, x += gridSize) {
                        const worldIndex = baseIndexX + i;
                        const isThick = worldIndex % thickEvery === 0;
                        const lineX = Math.round(x) + 0.5;
                        ctx.beginPath();
                        ctx.moveTo(lineX, -h);
                        ctx.lineTo(lineX, h * 2);
                        ctx.strokeStyle = isThick ? this.lineThick : this.lineThin;
                        ctx.lineWidth = isThick ? 2 : 1;
                        ctx.stroke();
                }
                
                // Horizontal lines - extend to cover negative space and beyond viewport for zoom
                let startY = -mod(camera.y, gridSize);
                let baseIndexY = Math.floor(camera.y / gridSize);
                for (let i = -2, y = startY - gridSize * 2; y <= h + gridSize * 2; i++, y += gridSize) {
                        const worldIndex = baseIndexY + i;
                        const isThick = worldIndex % thickEvery === 0;
                        const lineY = Math.round(y) + 0.5;
                        ctx.beginPath();
                        ctx.moveTo(-w, lineY);
                        ctx.lineTo(w * 2, lineY);
                        ctx.strokeStyle = isThick ? this.lineThick : this.lineThin;
                        ctx.lineWidth = isThick ? 2 : 1;
                        ctx.stroke();
                }

                try { if (typeof window.drawGroundDecals === 'function') window.drawGroundDecals(ctx, camera, { width: w, height: h }); } catch(e) {}

                // Use centralized cullBounds if provided, otherwise calculate (fallback for compatibility)
                const bounds = viewport.cullBounds || {
                        left: camera.x - w / 2 - 200,
                        right: camera.x + w / 2 + 200,
                        top: camera.y - h / 2 - 200,
                        bottom: camera.y + h / 2 + 200
                };
                const viewLeft = bounds.left;
                const viewTop = bounds.top;
                const viewRight = bounds.right;
                const viewBottom = bounds.bottom;
                for (let i = 0; i < this.obstacles.length; i++) {
                        const ob = this.obstacles[i];
                        const left = ob.x - ob.w / 2;
                        const top = ob.y - ob.h / 2;
                        const right = left + ob.w;
                        const bottom = top + ob.h;
                        if (right < viewLeft || left > viewRight || bottom < viewTop || top > viewBottom) continue;
                        const sx = left - camera.x;
                        const sy = top - camera.y;
                        ctx.beginPath();
                        ctx.rect(Math.round(sx) + 0.5, Math.round(sy) + 0.5, Math.round(ob.w), Math.round(ob.h));
                        ctx.fillStyle = ob.fill;
                        ctx.fill();
                        ctx.lineWidth = 2;
                        ctx.strokeStyle = ob.stroke;
                        ctx.stroke();
                }

                // Enclosing walls
                const b = this.boundary;
                const t = this.wallThickness;
                ctx.fillStyle = '#1b1f2e';
                let sx = -b - t - camera.x;
                let sy = -b - t - camera.y;
                ctx.fillRect(sx, sy, (b + t) * 2 + t, t);
                sy = b - camera.y;
                ctx.fillRect(-b - t - camera.x, sy, (b + t) * 2 + t, t);
                sx = -b - t - camera.x;
                sy = -b - camera.y;
                ctx.fillRect(sx, sy, t, (b + t) * 2);
                sx = b - camera.x;
                ctx.fillRect(sx, -b - camera.y, t, (b + t) * 2);
        }
}
window.EnvironmentLobby = EnvironmentLobby;


