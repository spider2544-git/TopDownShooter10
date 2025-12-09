// Scene management and world initialization
class SceneManager {
    constructor() {
        this.scene = { current: 'lobby' };
        this.worldInitialized = false;
        this.chests = [];
        this.extractionZone = null;
        this.hereticExtractionZone = null;
        this.groundDecals = [];
        
        // Expose scene globally
        window.scene = this.scene;
        window.chests = this.chests;
    }
    
    initializeWorld(seed, environment, enemies, director, player, npcs) {
        if (this.worldInitialized) {
            console.log('[Scene] World already initialized, skipping');
            return;
        }
        
        console.log('[Scene] Initializing world with seed:', seed);
        console.log('[Scene] WorldRNG available?', typeof WorldRNG !== 'undefined');
        console.log('[Scene] EnvironmentLobby available?', typeof window.EnvironmentLobby !== 'undefined');
        console.log('[Scene] Environment available?', typeof Environment !== 'undefined');
        
        // Ensure WorldRNG is properly initialized
        if (typeof WorldRNG !== 'undefined' && WorldRNG.setSeed) {
            WorldRNG.setSeed(seed);
            console.log('[Scene] WorldRNG initialized with seed:', seed);
        } else {
            console.error('[Scene] WorldRNG not available! World generation will not be synchronized!');
        }
        
        // Now create the environment with seeded RNG
        try {
            const newEnvironment = new (window.EnvironmentLobby || Environment)();
            console.log('[Scene] Environment created successfully');
            
            // Update window.environment so other systems can access it
            window.environment = newEnvironment;
            console.log('[Scene] Environment assigned to window.environment');
            
            // Initialize director after environment is created
            if (director) {
                director.environment = newEnvironment;
                window.director = director;
                console.log('[Scene] Director initialized with environment');
            }
            
            this.worldInitialized = true;
            
            // Now that environment is ready, place the player and spawn NPCs
            this.placePlayerRandomly(newEnvironment, player);
            this.spawnLobbyMerchant(newEnvironment, npcs);
            this.spawnLobbyCommander(newEnvironment, npcs);
            this.spawnTargetDummy(newEnvironment, enemies);
            
            console.log('[Scene] World initialization completed successfully');
            return newEnvironment;
        } catch (error) {
            console.error('[Scene] Error creating environment:', error);
            return null;
        }
    }
    
    placePlayerRandomly(environment, player) {
        if (!environment || !this.worldInitialized) {
            console.log('[Scene] Environment not ready, deferring player placement');
            return;
        }
        
        const tries = 400;
        const clearance = Math.max(30, player.radius + 24);
        const b = environment.boundary - clearance - 10;
        for (let i = 0; i < tries; i++) {
            const nx = (Math.random() * 2 - 1) * b;
            const ny = (Math.random() * 2 - 1) * b;
            if (!environment.circleHitsAny(nx, ny, clearance) && environment.isInsideBounds(nx, ny, clearance)) {
                player.x = nx; player.y = ny;
                environment.spawnSafeX = nx; environment.spawnSafeY = ny; 
                environment.spawnSafeRadius = Math.max(environment.spawnSafeRadius, clearance * 2);
                console.log('[Scene] Player placed at:', {x: nx, y: ny});
                break;
            }
        }
    }
    
    spawnLobbyMerchant(environment, npcs) {
        try {
            if (this.scene.current !== 'lobby') return;
            if (!window.Merchant) return;
            if (!environment || !this.worldInitialized) {
                console.log('[Scene] Environment not ready, deferring merchant spawn');
                return;
            }
            const r = 24;
            const b = environment.boundary;
            const x = 0;
            const y = -b + r + 80;
            let mx = x, my = y;
            if (!environment.isInsideBounds(mx, my, r) || environment.circleHitsAny(mx, my, r)) {
                for (let dy = 100; dy <= 600; dy += 60) {
                    const ty = -b + r + 80 + dy;
                    if (environment.isInsideBounds(x, ty, r) && !environment.circleHitsAny(x, ty, r)) { my = ty; break; }
                }
            }
            npcs.add(new window.Merchant(mx, my));
        } catch(_) {}
    }
    
    spawnLobbyCommander(environment, npcs) {
        try {
            if (this.scene.current !== 'lobby') return;
            if (!window.Commander) return;
            if (!environment || !this.worldInitialized) {
                console.log('[Scene] Environment not ready, deferring commander spawn');
                return;
            }
            const r = 24;
            const b = environment.boundary;
            const x = -b + r + 140;
            const y = 0;
            let cx = x, cy = y;
            if (!environment.isInsideBounds(cx, cy, r) || environment.circleHitsAny(cx, cy, r)) {
                for (let step = 1; step <= 20; step++) {
                    const nx = x + step * 20;
                    if (environment.isInsideBounds(nx, y, r) && !environment.circleHitsAny(nx, y, r)) { cx = nx; cy = y; break; }
                }
            }
            npcs.add(new window.Commander(cx, cy));
        } catch(_) {}
    }
    
    spawnTargetDummy(environment, enemies) {
        try {
            if (this.scene.current !== 'lobby') return;
            if (!window.TargetDummy) return;
            if (!environment || !this.worldInitialized) {
                console.log('[Scene] Environment not ready, deferring target dummy spawn');
                return;
            }
            
            // Request server to create target dummy instead of creating locally
            if (window.networkManager && window.networkManager.connected) {
                console.log('[Scene] Requesting server to create target dummy');
                window.networkManager.requestTargetDummyCreation();
                return;
            }
            
            // Fallback to local creation if not connected to server (single player mode)
            this.createLocalTargetDummy(environment, enemies);
        } catch(_) {}
    }
    
    createLocalTargetDummy(environment, enemies) {
        try {
            console.log('[Scene] Creating local target dummy (single player mode)');
            
            // Remove existing target dummy if present
            for (let i = enemies.items.length - 1; i >= 0; i--) {
                if (enemies.items[i].isTargetDummy) {
                    enemies.items.splice(i, 1);
                }
            }
            
            const r = 32;
            const b = environment.boundary;
            const x = -b + r + 100;
            const y = -b + r + 100;
            let tx = x, ty = y;
            
            if (environment.isObstacle(tx, ty)) {
                console.log('[Scene] Original target dummy position blocked, finding alternative');
                let found = false;
                const searchRadius = 200;
                for (let attempt = 0; attempt < 20 && !found; attempt++) {
                    const angle = Math.random() * 2 * Math.PI;
                    const dist = 50 + Math.random() * searchRadius;
                    tx = x + Math.cos(angle) * dist;
                    ty = y + Math.sin(angle) * dist;
                    if (!environment.isObstacle(tx, ty)) {
                        found = true;
                    }
                }
                if (!found) {
                    console.log('[Scene] Could not find clear spot for target dummy, using original position');
                    tx = x; ty = y;
                }
            }
            
            console.log('[Scene] Target dummy spawned at:', {x: tx, y: ty});
            const targetDummy = new window.TargetDummy(tx, ty);
            enemies.items.push(targetDummy);
            if (typeof enemies._insert === 'function') {
                enemies._insert(targetDummy);
            }
        } catch(e) {
            console.error('[Scene] Error spawning target dummy:', e);
        }
    }
}

// Export
if (typeof window !== 'undefined') {
    window.SceneManager = SceneManager;
}
