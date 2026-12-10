// entityManager.js — Lightweight entity pool used by Game and Menu
// Replaces the repeated _entities.forEach(e => { try { e.destroy() } catch(err){} }) pattern.

class EntityPool {
    constructor() {
        this._pool = [];
    }

    /**
     * Track an entity for later bulk-destruction.
     * @param {pc.Entity} entity
     * @returns {pc.Entity} the same entity (for chaining)
     */
    push(entity) {
        this._pool.push(entity);
        return entity;
    }

    /**
     * Destroy all tracked entities and clear the pool.
     * Swallows individual errors so one bad entity does not abort the rest.
     */
    destroyAll() {
        for (const e of this._pool) {
            try { e.destroy(); } catch (err) { /* already destroyed or never added to scene */ }
        }
        this._pool = [];
    }

    /**
     * Remove a specific entity from tracking without destroying it.
     * @param {pc.Entity} entity
     */
    remove(entity) {
        const idx = this._pool.indexOf(entity);
        if (idx !== -1) this._pool.splice(idx, 1);
    }

    /**
     * Number of tracked entities.
     * @type {number}
     */
    get size() {
        return this._pool.length;
    }

    /**
     * Reset tracking list without destroying anything.
     * Use when ownership has already been transferred elsewhere.
     */
    reset() {
        this._pool = [];
    }
}
