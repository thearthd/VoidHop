// ── TileSequencer ─────────────────────────────────────────────────────────────
// Owns all lane-pattern generation and the tile-type sequence (regular /
// triplecoin / powerup). Stateless from TileManager's perspective — just call
// getNextSpawnInfo() to consume the next entry.

class TileSequencer {
    constructor(random = Math.random) {
        this._random = typeof random === 'function' ? random : Math.random;
        this._pattern    = [];
        this._patternIdx = 0;

        this._tileSequence     = [];
        this._tileSequenceIdx  = 0;   // logical position — never reset by trimming
        this._tileSequenceBase = 0;   // how many entries have been spliced off the front

        this._tripleCountdown  = this._rollTripleTarget()  + 1;
        this._powerupCountdown = this._rollPowerupTarget() + 1;

        this._generatePattern(60);
        this._generateSequence(50);
    }

    // ── Roll targets ──────────────────────────────────────────────────────────

    _rollTripleTarget()  { return 10 + Math.floor(this._random() * 11); } // 10–20
    _rollPowerupTarget() { return 20 + Math.floor(this._random() * 11); } // 20–30

    // ── Lane pattern ──────────────────────────────────────────────────────────

    _generatePattern(count) {
        const lanes = [VOIDHOP.REGULAR_LANE_MIN, 2, VOIDHOP.REGULAR_LANE_MAX];
        let last = 2, sameCount = 0;
        for (let i = 0; i < count; i++) {
            const roll = this._random();
            let next;
            if (sameCount < 2 && roll < 0.3) {
                next = last;
            } else if (roll < 0.6) {
                if      (last === VOIDHOP.REGULAR_LANE_MIN) next = 2;
                else if (last === VOIDHOP.REGULAR_LANE_MAX) next = 2;
                else next = this._random() < 0.5 ? VOIDHOP.REGULAR_LANE_MIN : VOIDHOP.REGULAR_LANE_MAX;
            } else {
                const choices = lanes.filter(l => l !== last);
                next = choices[Math.floor(this._random() * choices.length)];
            }
            sameCount = (next === last) ? sameCount + 1 : 0;
            this._pattern.push(next);
            last = next;
        }
    }

    _nextLane() {
        if (this._patternIdx >= this._pattern.length - 10) this._generatePattern(40);
        if (this._patternIdx > 200) {
            this._pattern.splice(0, this._patternIdx);
            this._patternIdx = 0;
        }
        return this._pattern[this._patternIdx++];
    }

    _nextBonusLane(type) {
        if (type === 'triplecoin') return this._random() < 0.5 ? 0 : 4;
        if (type === 'powerup')    return Math.floor(this._random() * VOIDHOP.LANE_COUNT);
        return null;
    }

    // ── Sequence ──────────────────────────────────────────────────────────────

    _generateSequence(count) {
        for (let i = 0; i < count; i++) {
            let lane = this._nextLane();
            let type = 'regular';

            this._tripleCountdown--;
            this._powerupCountdown--;

            if (this._powerupCountdown <= 0) {
                type = 'powerup';
                this._powerupCountdown = this._rollPowerupTarget() + 1;
                this._tripleCountdown  = Math.max(this._tripleCountdown, 5);
                lane = this._nextBonusLane(type);
            } else if (this._tripleCountdown <= 0) {
                type = 'triplecoin';
                this._tripleCountdown = this._rollTripleTarget() + 1;
                lane = this._nextBonusLane(type);
            }

            if (type === 'powerup' || type === 'triplecoin') {
                // Insert a spacer regular tile before the bonus tile
                const spacerLane = this._nextLane();
                this._tileSequence.push({ lane: spacerLane, type: 'regular' });
            }

            this._tileSequence.push({ lane, type });
        }
    }

    // ── Public API ────────────────────────────────────────────────────────────

    // Returns { seqPos, lane, type, hasCoin, coinCount }
    getNextSpawnInfo(coinManager, queueIndex) {
        // Refill when running low
        if (this._tileSequenceIdx >= this._tileSequenceBase + this._tileSequence.length - 10) {
            this._generateSequence(50);
        }

        // Trim fully-consumed entries
        if (this._tileSequenceIdx - this._tileSequenceBase > 200) {
            const dropCount = this._tileSequenceIdx - this._tileSequenceBase;
            this._tileSequence.splice(0, dropCount);
            this._tileSequenceBase += dropCount;
        }

        const localIdx = this._tileSequenceIdx - this._tileSequenceBase;
        if (localIdx < 0 || localIdx >= this._tileSequence.length) {
            console.error(`[TileSequencer] getNextSpawnInfo: localIdx ${localIdx} out of range`);
            this._generateSequence(50);
        }

        const entry = this._tileSequence[localIdx];
        this._tileSequenceIdx++;

        const coinInfo = coinManager
            ? coinManager.checkSpawn(queueIndex)
            : { hasCoin: false, coinCount: 0 };

        return {
            seqPos:    this._tileSequenceIdx - 1,
            lane:      entry.lane,
            type:      entry.type,
            hasCoin:   coinInfo.hasCoin,
            coinCount: coinInfo.coinCount,
        };
    }

    reset() {
        this._tileSequence     = [];
        this._tileSequenceIdx  = 0;
        this._tileSequenceBase = 0;
        this._tripleCountdown  = this._rollTripleTarget()  + 1;
        this._powerupCountdown = this._rollPowerupTarget() + 1;

        this._pattern    = [];
        this._patternIdx = 0;
        this._generatePattern(60);
        this._generateSequence(50);
    }
}