// Effects - Particle systems and visual effects
const EFFECT_PARTICLE_CUBE_FACES = [
    { shade: 1.00, c: [[-1,-1, 1],[ 1,-1, 1],[ 1, 1, 1],[-1, 1, 1]] },
    { shade: 0.68, c: [[ 1,-1,-1],[-1,-1,-1],[-1, 1,-1],[ 1, 1,-1]] },
    { shade: 0.82, c: [[ 1,-1, 1],[ 1,-1,-1],[ 1, 1,-1],[ 1, 1, 1]] },
    { shade: 0.58, c: [[-1,-1,-1],[-1,-1, 1],[-1, 1, 1],[-1, 1,-1]] },
    { shade: 0.90, c: [[-1, 1, 1],[ 1, 1, 1],[ 1, 1,-1],[-1, 1,-1]] },
    { shade: 0.52, c: [[-1,-1,-1],[ 1,-1,-1],[ 1,-1, 1],[-1,-1, 1]] },
];
const EFFECT_PARTICLE_TRIANGLES = [0, 1, 2, 0, 2, 3];

class Effects {
    constructor(app) {
        this.app = app;
        this.lowDetail = false;
        this.graphics = null;
        this._particles = [];       // active one-shot particle groups
        this._scorePopups = [];     // score text popups
        this._pool = [];            // reusable particle state (no per-particle entities)
        this.POOL_SIZE = 120;
        this._buildPool();
        this._buildParticleBatch();
        this._paused = false;
        this._rushAccumulator = 0;

this._spaceshipAsset    = null;
this._asteroidAsset     = null;
this._spaceStationAsset = null;
this._planetAsset       = null;
this._activeShips       = [];
this._shipSpawnTimer    = 3;
this._shipSpawnInterval = 3;
this._lastSpawnType     = null;
this._lastSpawnCount    = 0; // how many times this type spawned consecutively
this._lastSpawnSide  = null;
this._lastSideCount  = 0;
    }

    setSpaceshipAsset(asset) {
        this._spaceshipAsset = asset;
    }

_spawnSpaceship() {
    // Pick a random type, but don't allow 3 in a row of the same
    const types = ['spaceship', 'asteroid', 'spacestation', 'planet'];
    let type;
    do {
        type = types[Math.floor(Math.random() * types.length)];
    } while (type === this._lastSpawnType && this._lastSpawnCount >= 2);

    if (type === this._lastSpawnType) {
        this._lastSpawnCount++;
    } else {
        this._lastSpawnType = type;
        this._lastSpawnCount = 1;
    }

let side;
do {
    side = Math.random() < 0.5 ? -1 : 1;
} while (side === this._lastSpawnSide && this._lastSideCount >= 2);

if (side === this._lastSpawnSide) {
    this._lastSideCount++;
} else {
    this._lastSpawnSide = side;
    this._lastSideCount = 1;
}
    const x = side * 10;
    const y = -2 + Math.random() * 6;
const rx = (Math.random() - 0.5) * 14;
let ry = (Math.random() - 0.5) * 14;
const rz = (Math.random() - 0.5) * 14;
if (type === 'spaceship') ry += 90;

const scale = 0.2 + Math.random() * 0.5;

// Placeholder box
const box = new pc.Entity('ship-placeholder');
box.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
box.setLocalScale(2 * scale, 0.4 * scale, 4 * scale);
box.setPosition(x, y, -100);
box.setEulerAngles(rx, ry, rz);
this.app.root.addChild(box);

// Real model
let model = null;
const assetMap = {
    spaceship:    this._spaceshipAsset,
    asteroid:     this._asteroidAsset,
    spacestation: this._spaceStationAsset,
    planet:       this._planetAsset,
};
const asset = assetMap[type];
if (asset && asset.resource) {
    model = asset.resource.instantiateRenderEntity();
    model.setLocalScale(scale, scale, scale);
    model.setPosition(x, y, -100);
    model.setEulerAngles(rx, ry, rz);
    this.app.root.addChild(model);
}

    const modelsOn = this.graphics && this.graphics.models;
    box.enabled = !modelsOn;
    if (model) model.enabled = !!modelsOn;

this._activeShips.push({ entity: box, model, type, rx, ry, rz, spinDir: Math.random() < 0.5 ? 1 : -1 });

}

setAsteroidAsset(asset)     { this._asteroidAsset = asset; }
setSpaceStationAsset(asset) { this._spaceStationAsset = asset; }
setPlanetAsset(asset)       { this._planetAsset = asset; }

_updateSpaceships(dt, tileSpeed) {
    this._shipSpawnTimer -= dt;
    if (this._shipSpawnTimer <= 0) {
        this._shipSpawnTimer = this._shipSpawnInterval;
        this._spawnSpaceship();
    }

    const speed = tileSpeed || VOIDHOP.SPEED.BASE;
    const move = speed * dt * 3;

    for (let i = this._activeShips.length - 1; i >= 0; i--) {
        const s = this._activeShips[i];
        const pos = s.entity.getPosition();
        const newZ = pos.z + move;

        s.entity.setPosition(pos.x, pos.y, newZ);
        if (s.model) s.model.setPosition(pos.x, pos.y, newZ);
if (s.type === 'spacestation' || s.type === 'planet') {
    s.ry = (s.ry || 0) + dt * 20;
    s.entity.setEulerAngles(s.rx, s.ry, s.rz);
    if (s.model) s.model.setEulerAngles(s.rx, s.ry, s.rz);
} else if (s.type === 'asteroid') {
    s.rx = (s.rx || 0) + dt * 25;
    s.ry = (s.ry || 0) + dt * 18;
    s.rz = (s.rz || 0) + dt * 12;
    s.entity.setEulerAngles(s.rx, s.ry, s.rz);
    if (s.model) s.model.setEulerAngles(s.rx, s.ry, s.rz);
} else if (s.type === 'spaceship') {
    s.rz = (s.rz || 0) + dt * 20 * s.spinDir;
    s.entity.setEulerAngles(s.rx, s.ry, s.rz);
    if (s.model) s.model.setEulerAngles(s.rx, s.ry, s.rz);
}

        if (newZ > VOIDHOP.TILE.DESPAWN_Z + 40) {
            s.entity.destroy();
            if (s.model) try { s.model.destroy(); } catch(e) {}
            this._activeShips.splice(i, 1);
        }
    }
}
    
setModelsEnabled(val) {
    this.graphics = this.graphics || {};
    this.graphics.models = val;
    // Swap all active ships between placeholder and real model
    for (const s of this._activeShips) {
        s.entity.enabled = !val;           // box
        if (s.model) s.model.enabled = !!val; // real model
    }
}

    setLowDetail(val) {
        this.lowDetail = val;
    }
    
    setParticlesEnabled(val) {
        this.particlesEnabled = !!val;
        if (this.particlesEnabled) return;

        // Turning particles off must also remove particles already on screen,
        // not merely prevent the next effect from spawning.
        for (const p of this._pool) {
            if (!p) continue;
            p.free = true;
            p.active = false;
            p.life = 0;
            p.orbitCenter = null;
            p.streak = false;
        }
        this._particles.length = 0;
        this._clearParticleMesh();
    }
    
    _spawnOrbitParticles(center, count, color, radius, life) {
        if (!this.particlesEnabled) return;
        for (let i = 0; i < count; i++) {
            const p = this._getParticle();
            if (!p) continue;
            this._activateParticle(p);
            p.life = 0;
            p.maxLife = life + Math.random() * 0.3;
            p.gravity = 0;
            p.orbitCenter = center.clone();
            p.orbitRadius = radius * (0.6 + Math.random() * 0.5);
            p.orbitAngle = Math.random() * Math.PI * 2;
            p.orbitSpeed = (2.5 + Math.random() * 1.5) * (Math.random() < 0.5 ? 1 : -1);
            p.color.copy(color);
            const s = 0.05 + Math.random() * 0.04;
            p.size = s;
            p.sizeY = s * (0.65 + Math.random() * 0.45);
            p.sizeZ = s;
            p.streak = false;
            p.rotationX = Math.random() * Math.PI;
            p.rotationY = Math.random() * Math.PI;
            p.rotationZ = Math.random() * Math.PI;
            p.spinX = (Math.random() - 0.5) * 7;
            p.spinY = (Math.random() - 0.5) * 7;
            p.spinZ = (Math.random() - 0.5) * 7;
        }
    }

windRing(tileEntity) {
    if (!tileEntity) return;
    const pos = tileEntity.getPosition().clone();
    pos.y -= VOIDHOP.TILE.HEIGHT / 2 + 0.05; // just under the platform's underside
    const radius = Math.max(VOIDHOP.TILE.WIDTH, VOIDHOP.TILE.DEPTH) * 0.55;
    this._spawnOrbitParticles(pos, 3, VOIDHOP.COLORS.NEON_CYAN, radius, 1.1);
}


// Speed streaks — spawn across the camera's view instead of in a narrow tube
// around the player, so the whole screen reads as rushing through space.
_resolveRushCamera(camera) {
    if (camera?.camera) return camera;
    if (this._cameraEntity?.camera) return this._cameraEntity;
    const cam = this.app.root.findByName('camera');
    this._cameraEntity = cam;
    return cam;
}

_spawnSpeedStreaks(center, count, color, speed, camera) {
    if (!this.particlesEnabled) return;

    const cam = this._resolveRushCamera(camera);
    if (!this._rushScratch) {
        this._rushScratch = {
            pos: new pc.Vec3(), forward: new pc.Vec3(), right: new pc.Vec3(), up: new pc.Vec3(),
            spawn: new pc.Vec3(), vel: new pc.Vec3(),
        };
    }
    const s = this._rushScratch;

    if (cam) {
        s.pos.copy(cam.getPosition());
        s.forward.copy(cam.forward);
        s.right.copy(cam.right);
        s.up.copy(cam.up);
    } else {
        s.pos.copy(center || pc.Vec3.ZERO);
        s.forward.set(0, 0, -1);
        s.right.set(1, 0, 0);
        s.up.set(0, 1, 0);
    }
    if (s.forward.lengthSq() < 0.000001) s.forward.set(0, 0, -1);
    if (s.right.lengthSq() < 0.000001) s.right.set(1, 0, 0);
    if (s.up.lengthSq() < 0.000001) s.up.set(0, 1, 0);
    s.forward.normalize();
    s.right.normalize();
    s.up.normalize();

    const gd = this.app.graphicsDevice;
    const aspect = (gd?.width && gd?.height) ? (gd.width / gd.height) : (16 / 9);
    const halfFov = ((cam?.camera?.fov || 60) * Math.PI / 180) * 0.5;
    const tanHalfFov = Math.tan(halfFov);

    for (let i = 0; i < count; i++) {
        const p = this._getParticle();
        if (!p) continue;
        this._activateParticle(p);

        // A slice of the camera frustum ahead of the player. Edge-biased u
        // keeps most streaks sweeping in from the sides of the view.
        const distance = 10 + Math.random() * 36;
        const halfH = tanHalfFov * distance;
        const halfW = halfH * aspect;
        const edge = 0.2 + Math.random() * 0.8;
        const u = (Math.random() < 0.5 ? -1 : 1) * edge * Math.min(halfW * 0.92, 14);
        const v = (Math.random() * 2 - 1) * Math.min(halfH * 0.92, 9);

        s.spawn.set(
            s.pos.x + s.forward.x * distance + s.right.x * u + s.up.x * v,
            s.pos.y + s.forward.y * distance + s.right.y * u + s.up.y * v,
            s.pos.z + s.forward.z * distance + s.right.z * u + s.up.z * v
        );
        s.spawn.x = Math.max(-11, Math.min(11, s.spawn.x));
        s.spawn.y = Math.max(-6, Math.min(10, s.spawn.y));
        p.pos.copy(s.spawn);

        // Move along the view axis toward the camera, with a little drift so
        // the field does not look like perfectly parallel rails.
        const streakSpeed = speed * (0.9 + Math.random() * 0.25);
        const driftX = (Math.random() - 0.5) * 1.2;
        const driftY = (Math.random() - 0.5) * 0.8;
        s.vel.set(
            -s.forward.x * streakSpeed + s.right.x * driftX + s.up.x * driftY,
            -s.forward.y * streakSpeed + s.right.y * driftX + s.up.y * driftY,
            -s.forward.z * streakSpeed + s.right.z * driftX + s.up.z * driftY
        );
        p.vel.copy(s.vel);

        p.life = 0;
        p.maxLife = Math.min(0.65, Math.max(0.12, (distance + 4) / streakSpeed));
        p.gravity = 0;
        p.orbitCenter = null;
        p.streak = true;
        p.orbitCenter = null;
        p.color.copy(color);
        p.size = 0.035 + Math.random() * 0.025;
        p.sizeY = p.size * 0.65;
        p.sizeZ = 0.8 + Math.random() * 1.0;
        p.rotationX = Math.random() * 0.25;
        p.rotationY = Math.random() * Math.PI * 2;
        p.rotationZ = Math.random() * 0.25;
        p.spinX = 0;
        p.spinY = (Math.random() - 0.5) * 1.8;
        p.spinZ = 0;
    }
}

// Public: call once per frame with player position + current world speed.
// Time-based emission keeps the effect consistent across frame rates.
speedRush(playerPos, worldSpeed, color, camera, dt = 0.016) {
    if (!this.particlesEnabled) return;
    const c = color || VOIDHOP.COLORS.WHITE;
    const intensity = Math.min(1, worldSpeed / VOIDHOP.SPEED.MAX);
    this._rushAccumulator = Math.min(4, this._rushAccumulator + dt * (14 + intensity * 46));
    const count = Math.floor(this._rushAccumulator);
    if (count <= 0) return;
    this._rushAccumulator -= count;
    this._spawnSpeedStreaks(playerPos, count, c, 16 + worldSpeed * 1.4, camera);
}
    
screenFlash(color, duration) {
    duration = duration || 320;
    const div = document.createElement('div');
    div.className = 'screen-flash-overlay'; // give it a class for cleanup
    div.style.cssText = `
        position:fixed;inset:0;pointer-events:none;z-index:9999;
        background:${color || '#ffffff'};opacity:1;
    `;
    document.body.appendChild(div);
    const start = performance.now();
    let rafId;
const tick = () => {
    if (this._paused) { rafId = requestAnimationFrame(tick); return; }
    const t = (performance.now() - start) / duration;
    if (t >= 1) {
        if (div.parentNode) div.parentNode.removeChild(div);
        return;
    }
    div.style.opacity = String(Math.pow(1 - t, 2));
    rafId = requestAnimationFrame(tick);
};
    rafId = requestAnimationFrame(tick);
}

    _buildPool() {
        // Particle state only. Geometry is drawn by one batched mesh below.
        for (let i = 0; i < this.POOL_SIZE; i++) {
            this._pool.push({
                free: true, active: false,
                life: 0, maxLife: 0,
                pos: new pc.Vec3(), vel: new pc.Vec3(), color: new pc.Color(),
                size: 0.1, sizeY: 0.1, sizeZ: 0.1,
                rotationX: 0, rotationY: 0, rotationZ: 0,
                spinX: 0, spinY: 0, spinZ: 0,
                gravity: 0,
                orbitCenter: null, orbitRadius: 0, orbitAngle: 0, orbitSpeed: 0,
                streak: false,
            });
        }
    }

    _buildParticleBatch() {
        // Each particle is a real six-sided 3D solid (36 face vertices), not a
        // camera-facing quad. One dynamic mesh keeps the cost low while face
        // shading and rotation make jump/landing/coin effects read in depth.
        const verticesPerParticle = 36;
        const vertexCount = this.POOL_SIZE * verticesPerParticle;
        this._particlePositions = new Float32Array(vertexCount * 3);
        this._particleColors = new Float32Array(vertexCount * 4);
        const indices = new Uint16Array(vertexCount);
        for (let i = 0; i < vertexCount; i++) indices[i] = i;

        const mesh = new pc.Mesh(this.app.graphicsDevice);
        mesh.setPositions(this._particlePositions);
        mesh.setColors(this._particleColors, 4);
        mesh.setIndices(indices);
        mesh.update(pc.PRIMITIVE_TRIANGLES, false);

        const material = new pc.StandardMaterial();
        material.useLighting = false;
        material.diffuse = new pc.Color(0, 0, 0);
        material.emissive = new pc.Color(1, 1, 1);
        material.emissiveIntensity = 1.7;
        material.emissiveVertexColor = true;
        material.opacityVertexColor = true;
        material.blendType = pc.BLEND_ADDITIVE;
        material.depthWrite = false;
        material.cull = pc.CULLFACE_NONE;
        material.update();

        const entity = new pc.Entity('particle_batch');
        entity.addComponent('render', { type: 'asset', castShadows: false, receiveShadows: false });
        const meshInstance = new pc.MeshInstance(mesh, material, entity);
        meshInstance.cull = false;
        meshInstance.castShadow = false;
        entity.render.meshInstances = [meshInstance];
        this.app.root.addChild(entity);

        this._particleBatch = {
            entity, mesh, material, meshInstance,
            positions: this._particlePositions,
            colors: this._particleColors,
            verticesPerParticle,
        };
    }

    _activateParticle(p) {
        if (!p) return;
        p.free = false;
        p.active = true;
        if (!this._particles.includes(p)) this._particles.push(p);
    }

    _getParticle() {
        for (let p of this._pool) {
            if (p.free) return p;
        }
        return null;
    }

_spawnParticles(pos, count, color, speed, size, life, gravity) {
    if (!this.particlesEnabled) return;
    for (let i = 0; i < count; i++) {
        const p = this._getParticle();
        if (!p) continue;
        this._activateParticle(p);
        p.life = 0;
        p.maxLife = life + Math.random() * 0.2;
        p.gravity = (gravity === undefined) ? 12 : gravity;
        p.vel.set(
            (Math.random() - 0.5) * speed,
            Math.random() * speed * 0.8 + speed * 0.3,
            (Math.random() - 0.5) * speed
        );
        p.color.copy(color);
        p.pos.set(
            pos.x + (Math.random() - 0.5) * 0.3,
            pos.y + (Math.random() - 0.5) * 0.3,
            pos.z + (Math.random() - 0.5) * 0.3
        );
        const s = size * (0.5 + Math.random() * 0.5);
        p.size = s;
        p.sizeY = s * (0.65 + Math.random() * 0.7);
        p.sizeZ = s;
        p.streak = false;
        p.orbitCenter = null;
        p.rotationX = Math.random() * Math.PI * 2;
        p.rotationY = Math.random() * Math.PI * 2;
        p.rotationZ = Math.random() * Math.PI * 2;
        p.spinX = (Math.random() - 0.5) * 10;
        p.spinY = (Math.random() - 0.5) * 10;
        p.spinZ = (Math.random() - 0.5) * 10;
    }
}

windHover(pos, color) {
    const c = color || VOIDHOP.COLORS.NEON_CYAN;
    // Low gravity + horizontal bias = drifting dust instead of falling debris,
    // reads as wind being pushed out from underneath a hovering platform.
    this._spawnParticles(pos, 2, c, 1.6, 0.06, 0.9, 1.5);
}

_clearParticleMesh() {
    if (!this._particleColors) return;
    this._particleColors.fill(0);
    this._uploadParticleMesh();
}

_uploadParticleMesh() {
    const batch = this._particleBatch;
    if (!batch) return;
    batch.mesh.setPositions(batch.positions);
    batch.mesh.setColors(batch.colors, 4);
    batch.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
}

_writeParticleCube(index, p, alpha) {
    const positions = this._particleBatch.positions;
    const colors = this._particleBatch.colors;
    const baseVertex = index * 36;
    const sx = Math.max(0.001, p.size * 0.5);
    const sy = Math.max(0.001, (p.sizeY || p.size) * 0.5);
    const sz = Math.max(0.001, (p.sizeZ || p.size) * 0.5);
    const cx = Math.cos(p.rotationX || 0), sxr = Math.sin(p.rotationX || 0);
    const cy = Math.cos(p.rotationY || 0), syr = Math.sin(p.rotationY || 0);
    const cz = Math.cos(p.rotationZ || 0), szr = Math.sin(p.rotationZ || 0);
    let localVertex = 0;
    for (const face of EFFECT_PARTICLE_CUBE_FACES) {
        for (const cornerIndex of EFFECT_PARTICLE_TRIANGLES) {
            const corner = face.c[cornerIndex];
            let x = corner[0] * sx;
            let y = corner[1] * sy;
            let z = corner[2] * sz;
            let ry = y * cx - z * sxr;
            let rz = y * sxr + z * cx;
            y = ry; z = rz;
            let rx = x * cy + z * syr;
            rz = -x * syr + z * cy;
            x = rx; z = rz;
            rx = x * cz - y * szr;
            ry = x * szr + y * cz;
            x = rx; y = ry;
            const o = (baseVertex + localVertex) * 3;
            positions[o] = p.pos.x + x;
            positions[o + 1] = p.pos.y + y;
            positions[o + 2] = p.pos.z + z;
            const co = (baseVertex + localVertex) * 4;
            colors[co] = Math.min(1, p.color.r * face.shade);
            colors[co + 1] = Math.min(1, p.color.g * face.shade);
            colors[co + 2] = Math.min(1, p.color.b * face.shade);
            colors[co + 3] = alpha;
            localVertex++;
        }
    }
}

// Speed-rush streaks deliberately keep their original flat, camera-facing
// appearance. The 3D cube renderer is reserved for the other particle effects.
_writeParticleStreak(index, p, alpha, scratch) {
    const positions = this._particleBatch.positions;
    const colors = this._particleBatch.colors;
    const baseVertex = index * this._particleBatch.verticesPerParticle;

    scratch.axis.copy(p.vel);
    if (scratch.axis.lengthSq() < 0.000001) scratch.axis.set(0, 0, 1);
    scratch.axis.normalize();
    scratch.perp.cross(scratch.up, scratch.axis);
    if (scratch.perp.lengthSq() < 0.000001) scratch.perp.copy(scratch.right);
    scratch.perp.normalize();

    const halfA = p.size * 0.5;
    const halfB = p.sizeZ * 0.5;
    const corners = [
        [-1, -1], [1, -1], [-1, 1], [1, 1],
    ];
    // Match the previous indexed quad's triangle order: 0,1,2 and 2,1,3.
    const triangleCorners = [0, 1, 2, 2, 1, 3];

    for (let v = 0; v < triangleCorners.length; v++) {
        const corner = corners[triangleCorners[v]];
        const side = corner[0];
        const along = corner[1];
        const vertex = baseVertex + v;
        const o = vertex * 3;
        positions[o] = p.pos.x + scratch.perp.x * side * halfA + scratch.axis.x * along * halfB;
        positions[o + 1] = p.pos.y + scratch.perp.y * side * halfA + scratch.axis.y * along * halfB;
        positions[o + 2] = p.pos.z + scratch.perp.z * side * halfA + scratch.axis.z * along * halfB;

        const co = vertex * 4;
        colors[co] = p.color.r;
        colors[co + 1] = p.color.g;
        colors[co + 2] = p.color.b;
        colors[co + 3] = alpha;
    }
    // The remaining 30 vertices in this particle's 3D slot stay transparent
    // (the color buffer is cleared before each mesh write).
}

_writeParticleMesh() {
    if (!this._particleBatch) return;
    this._particleColors.fill(0);

    let hasActiveStreak = false;
    for (const p of this._pool) {
        if (p.active && p.streak) {
            hasActiveStreak = true;
            break;
        }
    }

    let scratch = null;
    if (hasActiveStreak) {
        if (!this._particleScratch) {
            this._particleScratch = {
                right: new pc.Vec3(), up: new pc.Vec3(),
                axis: new pc.Vec3(), perp: new pc.Vec3(),
            };
        }
        scratch = this._particleScratch;
        let cam = this._cameraEntity;
        if (!cam || !cam.camera) {
            cam = this.app.root.findByName('camera');
            this._cameraEntity = cam;
        }
        if (cam) {
            scratch.right.copy(cam.right);
            scratch.up.copy(cam.up);
        } else {
            scratch.right.set(1, 0, 0);
            scratch.up.set(0, 1, 0);
        }
    }

    for (let i = 0; i < this._pool.length; i++) {
        const p = this._pool[i];
        if (!p.active) continue;
        const t = p.life / p.maxLife;
        const alpha = p.orbitCenter
            ? Math.sin(Math.PI * (1 - t)) * 0.8
            : p.streak ? Math.sin(Math.PI * (1 - t)) * 0.9 : 1 - t;
        if (alpha <= 0) continue;

        if (p.streak) this._writeParticleStreak(i, p, alpha, scratch);
        else this._writeParticleCube(i, p, alpha);
    }
    this._uploadParticleMesh();
}

update(dt) {
    if (!this._paused) this._updateSpaceships(dt);

    for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life += dt;

        const t = p.life / p.maxLife;
        p.rotationX = (p.rotationX || 0) + (p.spinX || 0) * dt;
        p.rotationY = (p.rotationY || 0) + (p.spinY || 0) * dt;
        p.rotationZ = (p.rotationZ || 0) + (p.spinZ || 0) * dt;

        if (t >= 1) {
            p.orbitCenter = null;
            p.streak = false;
            p.free = true;
            p.active = false;
            this._particles.splice(i, 1);
            continue;
        }

        if (p.orbitCenter) {
            p.orbitAngle += p.orbitSpeed * dt;
            const r = p.orbitRadius;
            p.pos.set(
                p.orbitCenter.x + Math.cos(p.orbitAngle) * r,
                p.orbitCenter.y,
                p.orbitCenter.z + Math.sin(p.orbitAngle) * r
            );
            continue;
        }

        if (p.streak) {
            p.pos.x += p.vel.x * dt;
            p.pos.y += p.vel.y * dt;
            p.pos.z += p.vel.z * dt;
            continue;
        }

        p.pos.x += p.vel.x * dt;
        p.pos.y += (p.vel.y - p.gravity * p.life) * dt;
        p.pos.z += p.vel.z * dt;
    }

    this._writeParticleMesh();
    this._updatePopups(dt);
}

    // --- Public effect spawners ---

    bounce(pos, color) {
        const c = color || VOIDHOP.COLORS.NEON_CYAN;
        this._spawnParticles(pos, VOIDHOP.PARTICLES.BOUNCE_COUNT, c, 5, 0.12, 0.5);
    }

    doubleJump(pos) {
        this._spawnParticles(pos, 15, VOIDHOP.COLORS.VOID_PURPLE, 6, 0.15, 0.6);
        this._spawnParticles(pos, 8, VOIDHOP.COLORS.WHITE, 8, 0.1, 0.4);
    }

    boost(pos) {
        this._spawnParticles(pos, VOIDHOP.PARTICLES.BOOST_COUNT, VOIDHOP.COLORS.NEON_CYAN, 9, 0.18, 0.7);
        this._spawnParticles(pos, 10, VOIDHOP.COLORS.VOID_PURPLE, 7, 0.14, 0.5);
    }

    slamImpact(pos) {
        this._spawnParticles(pos, VOIDHOP.PARTICLES.SLAM_COUNT, VOIDHOP.COLORS.NEON_MAGENTA, 10, 0.2, 0.8);
        this._spawnParticles(pos, 10, VOIDHOP.COLORS.WHITE, 12, 0.1, 0.4);

    }

    coinCollect(pos) {
        const gold = new pc.Color(1.0, 0.85, 0.0);
        this._spawnParticles(pos, VOIDHOP.PARTICLES.COIN_COLLECT_COUNT, gold, 7, 0.14, 0.6);
        this._spawnParticles(pos, 5, VOIDHOP.COLORS.WHITE, 9, 0.1, 0.3);
    }

tileGlow(tileEntity) {
    if (!tileEntity || !tileEntity.render) return;
    const mat = tileEntity.render.meshInstances[0].material;
    const origEmissive = mat.emissiveIntensity;
    let t = 0;
    let rafId;
const pulse = () => {
    if (!this._paused) {
        t += 0.016;
        if (!tileEntity.render) return;
        mat.emissiveIntensity = 3.0 * (1 - t / 0.5);
        mat.update();
    }
    if (t < 0.5) {
        rafId = requestAnimationFrame(pulse);
    } else {
        mat.emissiveIntensity = origEmissive;
        mat.update();
    }
};
    rafId = requestAnimationFrame(pulse);
}

    // Score popup using div overlay
    // Pass centered=true to anchor the popup to screen center instead of world-projected position
scorePopup(worldPos, text, color, centered) {
    if (!this.app.graphicsDevice) return;

    // Count existing centered popups to stagger vertically
    const centeredCount = this._scorePopups.filter(p => p.centered).length;

    const popup = {
        el: null, life: 0, maxLife: 1.0,
        worldPos: centered ? null : worldPos.clone(),
        centered: !!centered,
        stackOffset: centered ? centeredCount * 34 : 0, // px gap per stacked popup
    };
    const div = document.createElement('div');
    div.className = 'score-popup';

    // Score labels are text, not markup. The only rich element used by the
    // shipped game is its fixed coin icon, so recreate that icon explicitly.
    const popupText = String(text ?? '');
    const coinUrl = typeof ASSET_URLS !== 'undefined' ? ASSET_URLS?.tex_coin : null;
    const coinMarkup = coinUrl
        ? `<img src="${coinUrl}" style="width:13px;height:13px;vertical-align:middle;">`
        : null;
    if (coinMarkup && popupText.includes(coinMarkup)) {
        const parts = popupText.split(coinMarkup);
        parts.forEach((part, index) => {
            if (part) div.appendChild(document.createTextNode(part));
            if (index < parts.length - 1) {
                const icon = document.createElement('img');
                icon.src = coinUrl;
                icon.alt = '';
                icon.width = 13;
                icon.height = 13;
                icon.style.verticalAlign = 'middle';
                div.appendChild(icon);
            }
        });
    } else {
        div.textContent = popupText;
    }

    // Use saved popup anchor if available
    const defLayout = typeof SaveData !== 'undefined' ? SaveData.defaults().hudLayout : {};
    const savedLayout = this.saveData ? SaveData.getActiveHudLayout(this.saveData) : {};
    const popupPos = Object.assign({}, defLayout.popup || { x: 0.5, y: 0.5 }, savedLayout.popup);
    let popupLeft = (popupPos.x * 100).toFixed(2) + '%';
    let popupTop  = (popupPos.y * 100).toFixed(2) + '%';
    const safeColor = typeof color === 'string' && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color)
        ? color : '#00ffff';
    div.style.cssText = `
        position:fixed;pointer-events:none;font-family:'Orbitron',monospace;
        font-size:${centered ? '22px' : '16px'};font-weight:700;color:${safeColor};
        text-shadow:0 0 12px currentColor;z-index:240;transition:none;
        white-space:nowrap;letter-spacing:0.12em;
        ${centered ? `left:${popupLeft};top:${popupTop};transform:translate(-50%,-50%);` : ''}
    `;
    document.body.appendChild(div);
    popup.el = div;
    this._scorePopups.push(popup);
}

    _updatePopups(dt) {
        const cam = this.app.root.findByName('camera');
        for (let i = this._scorePopups.length - 1; i >= 0; i--) {
            const p = this._scorePopups[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
                this._scorePopups.splice(i, 1);
                continue;
            }
            const alpha = 1 - (p.life / p.maxLife);
if (p.centered) {
    const rise = p.life * 60;
    const defLayout = typeof SaveData !== 'undefined' ? SaveData.defaults().hudLayout : {};
    const savedLayout = this.saveData ? SaveData.getActiveHudLayout(this.saveData) : {};
    const pos = Object.assign({}, defLayout.popup || { x: 0.5, y: 0.5 }, savedLayout.popup);
    p.el.style.left = (pos.x * 100).toFixed(2) + '%';
    p.el.style.top = (pos.y * 100).toFixed(2) + '%';
    p.el.style.opacity = alpha;
    p.el.style.transform = `translate(-50%, calc(-50% - ${rise + p.stackOffset}px)) scale(${0.85 + 0.15 * alpha})`;
} else {
                p.worldPos.y += dt * 1.5;
                // Project to screen
                if (cam && cam.camera) {
                    const screen = new pc.Vec4();
                    const wp = p.worldPos;
                    cam.camera.worldToScreen(wp, screen);
                    if (p.el && screen.w > 0) {
                        p.el.style.left = screen.x + 'px';
                        p.el.style.top = (window.innerHeight - screen.y) + 'px';
                        p.el.style.opacity = alpha;
                        p.el.style.transform = `translate(-50%,-50%) scale(${0.8 + 0.2*alpha})`;
                    }
                }
            }
        }
    }

cleanupAll() {
    this._particles.forEach(p => {
        p.free = true;
        p.active = false;
        p.orbitCenter = null;
        p.streak = false;
    });
    this._clearParticleMesh();
    this._rushAccumulator = 0;
    if (this._particleBatch) {
        try { this._particleBatch.entity.destroy(); } catch (e) {}
        try { this._particleBatch.mesh.destroy(); } catch (e) {}
        try { this._particleBatch.material.destroy(); } catch (e) {}
        this._particleBatch = null;
    }

this._activeShips.forEach(s => {
    try { s.entity.destroy(); } catch(e) {}
    if (s.model) try { s.model.destroy(); } catch(e) {}
});
    this._activeShips = [];
    this._shipSpawnTimer = this._shipSpawnInterval;
    this._particles = [];
    document.querySelectorAll('.screen-flash-overlay').forEach(el => el.remove());

    // Remove ALL score popup divs from DOM — catches in-flight ones too
    this._scorePopups.forEach(p => {
        if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
    });
    this._scorePopups = [];

    // Safety net: remove any orphaned score popup divs from the DOM
    document.querySelectorAll('.score-popup').forEach(el => el.remove());
}
}