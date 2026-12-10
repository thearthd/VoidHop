// gameLoop.js — Per-frame update, scoring, camera, death
// Mixed into Game via Object.assign(Game.prototype, GameLoopMixin)

const GameLoopMixin = {

    _update(dt) {
        if (!this.alive || !this.started || this._paused || this.player?._orientationBlocked) return;

        // Keep the real frame delta for the 500 ms QTE clock. During the rescue
        // prompt, world simulation runs at 8% speed while the prompt remains a
        // true half-second window measured in wall-clock frame time.
        const realDt = Math.min(Math.max(0, Number(dt) || 0), 0.05);
        if (this._justResumed) { dt = Math.min(realDt, 0.016); this._justResumed = false; }
        else dt = realDt;
        if (this.player?._rescueQTEActive) dt *= 0.08;

            const tW = this._tileWidth ?? VOIDHOP.TILE.WIDTH;
const tD = this._tileDepth ?? VOIDHOP.TILE.DEPTH;

        // Tutorial loop — skip normal gameplay
        if (this.tutorial && this.tutorial._active) {
            this.tutorial.update(dt);
            if (!this.tutorial._completed) {
                this.player.processInput(dt);
                this.player.update(dt, this.tileManager, realDt);
            }
            this.effects.update(dt);
            this._updateCamera(dt);
            return;
        }

        this.elapsed = (Date.now() - this.startTime) / 1000;
        this._recordReviewSample?.();

        // Player
        const wasSlamming = this.player.isSlamming;
        this.player.processInput(dt);
        const reviewTargetLane = Number.isInteger(this.player?.targetLane) ? this.player.targetLane : null;
        if (reviewTargetLane !== null && reviewTargetLane !== this._reviewLastTargetLane) {
            this._recordReviewAction?.('lane_change', { lane: reviewTargetLane, playerLane: Number.isInteger(this.player?.lane) ? this.player.lane : -1 });
            this._reviewLastTargetLane = reviewTargetLane;
        }
        const landedTile = this.player.update(dt, this.tileManager, realDt);

        const landedIndex  = landedTile ? landedTile.seqPos : null;
        const isNewLanding = landedTile && landedIndex !== this._lastTileLandedIndex;
        if (isNewLanding) {
            this._lastTileLandedIndex = landedIndex;
            this._onTileLanded(landedTile);
        }

        if (wasSlamming && this.player.isGrounded && !this.player.isSlamming) {
            this._shake(VOIDHOP.SHAKE.SLAM_AMOUNT, VOIDHOP.SHAKE.SLAM_DURATION);
        }

        if (!this.player.alive) {
            this._shake(VOIDHOP.SHAKE.DEATH_AMOUNT, VOIDHOP.SHAKE.DEATH_DURATION);
            this._onDeath();
            return;
        }

        // Tile size lerp (Big Tiles powerup)
        const TILE_LERP = 1 - Math.pow(0.001, dt);
        this._tileSizeScale += (this._tileSizeTarget - this._tileSizeScale) * TILE_LERP;
        this.tileManager._tileSizeScale = this._tileSizeScale;
        for (const t of this.tileManager.pool) {
            if (!t.active) continue;
            const body = t.entity.findByName('tile_body');
            if (body) body.setLocalScale(tW  * this._tileSizeScale, VOIDHOP.TILE.HEIGHT, tD  * this._tileSizeScale);

            const glb = t.entity.findByName('tile_glb');
            if (glb) glb.setLocalScale( (tW / 5) * this._tileSizeScale, VOIDHOP.TILE.HEIGHT / 0.5, (tD / 5) * this._tileSizeScale);

            const edge = t.entity.findByName('tile_edge');
            if (edge) edge.setLocalScale((tW + 0.05) * this._tileSizeScale, 0.03, (tD + 0.05) * this._tileSizeScale);
        }

        // Hyperdrive speed ramp
        if (this._hyperdriveMult !== this._hyperdriveTarget) {
            this._hyperdriveRampTime = Math.min(this._hyperdriveRampTime + dt, this._hyperdriveRampDuration);
            const t = this._hyperdriveRampTime / this._hyperdriveRampDuration;
            const ease = t < 0.5 ? 2*t*t : -1+(4-2*t)*t;
            this._hyperdriveMult += (this._hyperdriveTarget - this._hyperdriveMult) * ease;
            if (this._hyperdriveRampTime >= this._hyperdriveRampDuration)
                this._hyperdriveMult = this._hyperdriveTarget;
        }
        this._speedMult = this._hyperdriveMult;
        this.tileManager.speed = this.speed * this._speedMult * (this._coinHeavenSpeedMult ?? 1.0);

        // Subsystem updates
        this.tileManager.update(dt, this.player.z, this.coinManager);
        this.coinManager.update(dt, this.player.getPosition(), this.player.lane, (isFrenzy, coin) => {
            const earned = this._coinMultiplier || 1;
            const source = coin?._coinSource || (isFrenzy ? 'frenzy' : 'tile');
            this.coins += earned;
            if (source === 'coin_heaven') this._runLog.coinsFromCoinHeaven += earned;
            else if (source === 'frenzy') this._runLog.coinsFromFrenzy += earned;
            else this._runLog.coinsFromTiles += earned;
            this._recordReviewAction?.('coin_pickup', {
                amount: earned, source,
                tile: Number.isInteger(coin?.tile?.seqPos) ? coin.tile.seqPos : -1,
                lane: Number.isInteger(coin?.tile?.lane) ? coin.tile.lane : -1,
                offsetX: Number.isFinite(coin?.offsetX) ? Math.round(coin.offsetX * 100) / 100 : 0,
                playerLane: Number.isInteger(this.player?.lane) ? this.player.lane : -1,
                x: Number.isFinite(coin?.entity?.getPosition?.().x) ? Math.round(coin.entity.getPosition().x * 100) / 100 : undefined,
                y: Number.isFinite(coin?.entity?.getPosition?.().y) ? Math.round(coin.entity.getPosition().y * 100) / 100 : undefined,
                z: Number.isFinite(coin?.entity?.getPosition?.().z) ? Math.round(coin.entity.getPosition().z * 100) / 100 : undefined,
            });
        });
        this.powerupManager.update(dt, this.tileManager.speed);

        const pPos = this.player.getPosition();
        this.tileManager.checkPowerupCollection(pPos.x, pPos.y, pPos.z, this.powerupManager);
        this.effects.update(dt);
        if (!this.lowDetail) this.effects.speedRush(pPos, this.tileManager.speed, undefined, this._camera, dt);

        if (!this.lowDetail) this._updateStars(dt);
        this._updateCamera(dt);
        this.ui.updateHUD(this.score, this.coins, this.tilesLanded, this.player.boostCooldown, this.speed);

        // Track run-high speed
        if (this.speed > (this._maxSpeedThisRun || 0)) this._maxSpeedThisRun = this.speed;

        // Evaluate every badge against the live run. Newly reached badges are
        // granted immediately, persisted locally, and shown in the bottom-right
        // toast stack; RunEnd receives the IDs so it can include them in the
        // final run summary without showing duplicate notifications.
        if (window.AchievementSystem) {
            const earnedNow = AchievementSystem.processLiveRun(this.saveData, {
                score: this.score,
                difficulty: this.saveData.difficulty || 'medium',
                coins: this.coins,
                coinsDelta: this.coins,
                coinsThisRun: this.coins,
                tiles: this.tilesLanded,
                tilesDelta: this.tilesLanded,
                powerups: this._runPowerups || 0,
                boosts: this._runBoosts || 0,
                jumps: this._runJumps || 0,
                speed: Math.round((this._maxSpeedThisRun || this.speed) - VOIDHOP.SPEED.BASE + 1),
                runCountersAlreadyInStats: true,
                specialTriggers: this.saveData._pendingSpecialTriggers || [],
            });
            if (earnedNow.length) {
                if (!Array.isArray(this._earnedBadgeIdsThisRun)) this._earnedBadgeIdsThisRun = [];
                earnedNow.forEach(id => {
                    if (!this._earnedBadgeIdsThisRun.includes(id)) this._earnedBadgeIdsThisRun.push(id);
                });
            }
        }
        if (window.QuestSystem) {
            QuestSystem.previewLiveProgress(this.saveData, this.score, this._runPowerups || 0, this.coins);
        }
    },

    _updateCamera(dt) {
        if (!this._camera) return;
        const pp  = this.player.getPosition();
        const xFollow = this.saveData?.camXFollow ?? 0.3;
        const tx  = pp.x * xFollow + VOIDHOP.CAMERA.OFFSET_X;
        const camHeightBase = this.saveData?.cameraHeight ?? VOIDHOP.CAMERA.OFFSET_Y;
        const ty  = this._coinHeavenCameraY != null
            ? this._coinHeavenCameraY
            : camHeightBase + (pp.y - 2) * (this.saveData?.camYFollow ?? VOIDHOP.CAMERA.CAM_Y_FOLLOW);
        const tz  = VOIDHOP.CAMERA.OFFSET_Z;
        const cp  = this._camera.getPosition();

        let shakeX = 0, shakeY = 0;
        if (this._shakeTime > 0) {
            this._shakeTime -= dt;
            const falloff = Math.max(0, this._shakeTime / this._shakeMaxTime);
            const mag = this._shakeAmount * falloff;
            shakeX = (Math.random() - 0.5) * 2 * mag;
            shakeY = (Math.random() - 0.5) * 2 * mag;
        }

        const camYSpeed = this._coinHeavenCameraY != null ? 4 : 12;
        this._camera.setPosition(
            cp.x + (tx - cp.x) * dt * 5 + shakeX,
            cp.y + (ty - cp.y) * dt * camYSpeed + shakeY,
            tz
        );
        this._camera.camera.fov = this.saveData?.cameraFov ?? VOIDHOP.CAMERA.FOV;
        this._camera.setEulerAngles(this.saveData?.camAngle ?? VOIDHOP.CAMERA.CAM_ANGLE, 0, 0);
    },

    _recordRunScoreEvent(type, basePoints, multiplier, details = {}) {
        if (!this._runLog) return;
        if (!Array.isArray(this._runLog.scoreEvents)) this._runLog.scoreEvents = [];
        // Keep reward payloads comfortably below the Edge Function body limit.
        // A capped ledger is retained for review, but is never presented as exact.
        if (this._runLog.scoreEvents.length >= 2000) {
            this._runLog.scoreEventsTruncated = true;
            return;
        }
        const base = Math.max(0, Math.floor(Number(basePoints) || 0));
        const mult = Math.max(1, Math.floor(Number(multiplier) || 1));
        this._runLog.scoreEvents.push({
            type,
            tile: Number.isInteger(details.tile) ? details.tile : -1,
            ...(type === 'skip' ? { count: Math.max(1, Math.floor(Number(details.count) || 1)) } : {}),
            ...(type === 'landing' ? { coinHeaven: details.coinHeaven === true } : {}),
            basePoints: base,
            multiplier: mult,
            points: base * mult,
            t: Math.max(0, Math.round((this.elapsed || 0) * 1000)),
        });
    },

    _shake(amount, duration) {
        this._shakeTime    = duration;
        this._shakeMaxTime = duration;
        this._shakeAmount  = amount;
    },

    // Fire the "new high score" celebration the first time this run passes the
    // best score that existed before the run started. Called whenever score is
    // awarded, so the sound/banner appears mid-run rather than at death.
    _checkNewHighScore() {
        if (this._newHighScoreCelebrated) return;
        if (!this.alive || !this.started) return;
        const score = Math.max(0, Math.floor(this.score || 0));
        const baseline = Math.max(0, Number(this._runHighScoreBaseline) || 0);
        if (score <= baseline) return;

        this._newHighScoreCelebrated = true;
        this.audio?.playNewHighscore?.();
        if (window.VoidUI?.toast) {
            VoidUI.toast('NEW HIGH SCORE!', {
                detail: `${score.toLocaleString()} — you just beat ${baseline.toLocaleString()}`,
                tone: 'gold',
                icon: '★',
                duration: 3400,
            });
        }
    },

    _checkFreeCoin(scoreBefore) {
        const diff = VOIDHOP.DIFFICULTIES[this.saveData?.difficulty] || VOIDHOP.DIFFICULTIES.medium;
        const prev = Math.floor(scoreBefore / diff.freeCoinEvery);
        const curr = Math.floor(this.score   / diff.freeCoinEvery);
if (curr > prev) {
    const earned = curr - prev;
    this.coins += earned;
    this._runLog.coinsFromMilestones += earned;
    this._recordReviewAction?.('free_coin', { amount: earned });
            // saveData.coins written once at RunEnd.commit()
            this.effects.scorePopup(this.player.getPosition(), `+${earned} FREE COIN`, '#a259ff', true);
        }
    },

    _onTileLanded(tile) {
        this.tilesLanded++;
        const scoreBefore = this.score;
        const landingMultiplier = this._scoreMultiplier || 1;
        this.score += VOIDHOP.SCORE.PER_TILE * landingMultiplier;
        this._recordRunScoreEvent('landing', VOIDHOP.SCORE.PER_TILE, landingMultiplier, {
            tile: Number.isInteger(tile?.seqPos) ? tile.seqPos : -1,
            coinHeaven: tile?._isCoinHeaven === true,
        });
        this._recordReviewAction?.('tile_land', { tile: Number.isInteger(tile?.seqPos) ? tile.seqPos : -1, lane: Number.isInteger(tile?.lane) ? tile.lane : -1, playerLane: Number.isInteger(this.player?.lane) ? this.player.lane : -1, score: Math.max(0, Math.floor(this.score || 0)) });
        this._checkFreeCoin(scoreBefore);
        this._checkNewHighScore();
        this.tileManager.onTileLanded(tile);
        this._shake(VOIDHOP.SHAKE.LAND_AMOUNT, VOIDHOP.SHAKE.LAND_DURATION);

        if (tile._isCoinHeaven) return;

        const tilePos = tile.seqPos ?? null;
        if (tilePos === null || tilePos <= this._lastLandedTileIndex) return;

        const skipped = tilePos - this._lastLandedTileIndex - 1;
        this._lastLandedTileIndex = tilePos;
        this._tilesPassed += skipped + 1;

        const suppressSkip = this._suppressNextSkip;
        this._suppressNextSkip = false;

        if (skipped > 0 && this.elapsed >= 3 && !suppressSkip) {
            const tier        = Math.min(skipped, VOIDHOP.SKIP.MAX_TRACKED);
            const coinReward  = VOIDHOP.SKIP.BASE_COIN  + (tier - 1) * VOIDHOP.SKIP.COIN_STEP;
            const scoreReward = VOIDHOP.SKIP.BASE_SCORE + (tier - 1) * VOIDHOP.SKIP.SCORE_STEP;
            const label       = VOIDHOP.SKIP.LABELS[tier - 1] || VOIDHOP.SKIP.LABELS.at(-1);

            this._runLog.skips.push({ tile: tilePos, count: skipped, t: Math.round(this.elapsed * 1000), at: Date.now() });
            this._recordReviewAction?.('skip', { tile: tilePos, count: skipped });
            this._runLog.coinsFromSkips += coinReward;
            // Despawn coins on skipped tiles
            if (this.coinManager) {
                for (const t of this.tileManager.activeTiles) {
                    if (t.seqPos > tilePos - skipped - 1 && t.seqPos < tilePos)
                        this.coinManager.despawnCoinsOnTile(t);
                }
            }

            const scoreBefore2 = this.score;
            const skipMultiplier = this._scoreMultiplier || 1;
            this.score += scoreReward * skipMultiplier;
            this._recordRunScoreEvent('skip', scoreReward, skipMultiplier, { tile: tilePos, count: skipped });
            this._checkFreeCoin(scoreBefore2);
            this.coins += coinReward;

            this.audio.playSkip(tier);
            this.effects.scorePopup(
                this.player.getPosition(),
                `${label} <img src="${ASSET_URLS.tex_coin}" style="width:13px;height:13px;vertical-align:middle;"> +${coinReward} +${scoreReward}`,
                '#ffdd00', true
            );

            if (window.QuestSystem) this._runSkipXp = (this._runSkipXp || 0) + QuestSystem.getSkipXP(tier);
            this._shake(
                tier >= 3 ? VOIDHOP.SHAKE.BIG_SKIP_AMOUNT : VOIDHOP.SHAKE.SKIP_AMOUNT,
                tier >= 3 ? VOIDHOP.SHAKE.BIG_SKIP_DURATION : VOIDHOP.SHAKE.SKIP_DURATION
            );
        }

        // Score milestones and speed milestones are separate systems.
        // Score bonus: every SCORE.MILESTONE_TILES (10) tiles passed.
        // Speed increase: every SPEED.MILESTONE (20) tiles passed.
        const previousTilesPassed = this._tilesPassed - skipped - 1;

        const previousScoreMilestone = Math.floor(previousTilesPassed / VOIDHOP.SCORE.MILESTONE_TILES);
        const currentScoreMilestone = Math.floor(this._tilesPassed / VOIDHOP.SCORE.MILESTONE_TILES);
        if (currentScoreMilestone > previousScoreMilestone) {
            const scoreBeforeMilestone = this.score;
            const milestoneMultiplier = this._scoreMultiplier || 1;
            this.score += VOIDHOP.SCORE.MILESTONE_BONUS * milestoneMultiplier;
            this._recordRunScoreEvent('milestone', VOIDHOP.SCORE.MILESTONE_BONUS, milestoneMultiplier, { tile: tilePos });
            this._checkFreeCoin(scoreBeforeMilestone);
        }

        const previousSpeedMilestone = Math.floor(previousTilesPassed / VOIDHOP.SPEED.MILESTONE);
        const currentSpeedMilestone = Math.floor(this._tilesPassed / VOIDHOP.SPEED.MILESTONE);
        if (currentSpeedMilestone > previousSpeedMilestone) {
            const diff = VOIDHOP.DIFFICULTIES[this.saveData?.difficulty] || VOIDHOP.DIFFICULTIES.easy;
            this.speed = Math.min(VOIDHOP.SPEED.MAX, this.speed + diff.speedIncrement);
            this.tileManager.speed = this.speed;
            this.ui.showSpeedIncrease();
            this.audio.playVoidVelocityUp();
        }

        this._checkNewHighScore();
    },

_onDeath() {
    this.alive = false;
    this.audio.stopMusic();
    this.audio.cleanupAll();
    this.audio.playGameLose();
    this.audio.playLoseTheme();

    const diff = this.saveData.difficulty || 'medium';

    // Build the run payload for the server reward ledger. The preview is
    // session-only while offline; only runs with a server ticket (or a ticket
    // request that began online and is still in flight) enter pendingRuns.
const localRunKey = (window.crypto?.randomUUID)
    ? window.crypto.randomUUID()
    : `local-${this._runSeed}-${Date.now()}`;
const runResult = {
    runId:               this._runTicketId || `pending-${localRunKey}`,
    runTicketId:         this._runTicketId || null,
    localRunKey,
    ticketPending:       !!Auth.isLoggedIn() && !this._runTicketResolved,
    serverStartedAt:     this._runServerStartedAt || null,
    startedAtClient:     new Date(this.startTime).toISOString(),
    endedAtClient:       new Date().toISOString(),
    questDayKey:         this.saveData.quests?.dayKey || null,
        seed:                this._runSeed,
        difficulty:          diff,
        tilesLanded:         this.tilesLanded,
        score:               this.score,
        elapsed:             Math.round(this.elapsed),
        skips:               this._runLog.skips,
        tilesPassed:         this._tilesPassed || 0,
        powerups:            this._runLog.powerups,
        coinsFromTiles:      this._runLog.coinsFromTiles,
        coinsFromSkips:      this._runLog.coinsFromSkips,
        coinsFromMilestones: this._runLog.coinsFromMilestones,
        coinsFromHyperdrive: this._runLog.coinsFromHyperdrive,
        coinsFromFrenzy:     this._runLog.coinsFromFrenzy,
        coinsFromCoinHeaven: this._runLog.coinsFromCoinHeaven,
        scoreEvents:         this._runLog.scoreEvents.slice(0, 2000),
        scoreEventCaptureVersion: this._runLog.scoreEventsTruncated ? 0 : 1,
        scoreEventCaptureTruncated: this._runLog.scoreEventsTruncated === true,
        totalCoins:          this.coins,
        skipXp:              this._runSkipXp || 0,
        maxSpeed:            this._maxSpeedThisRun || 0,
        powerupsCollected:   this._runLog.powerups.length,
        // Cross-check the callback counter against the detailed per-run event log.
        // v31 capture fixes the missing PowerupManager -> Game reference.
        powerupsCollectedCounter: this._runPowerups || 0,
        powerupCaptureVersion: 1,
        coinsCollected:      this.coins,
        boostsUsed:          this._runBoosts || 0,
        jumpsUsed:           this._runJumps || 0,
        specialTriggers:     this.saveData._pendingSpecialTriggers || [],
    };

    // Only ticketed runs can ever earn cloud progression. A run that began
    // offline (or whose ticket request definitively failed) stays a local
    // preview and is never queued for later reward submission. A request that
    // is still in flight is queued temporarily so a valid ticket response can
    // attach to it after the player has already died.
    const loggedPowerups = Array.isArray(this._runLog?.powerups) ? this._runLog.powerups.length : 0;
    const countedPowerups = Math.max(0, Math.floor(Number(this._runPowerups) || 0));
    if (loggedPowerups !== countedPowerups) {
        console.warn('[VoidHop] Power-up capture mismatch at run end:', {
            callbackCount: countedPowerups,
            eventLogCount: loggedPowerups,
            runSeed: this._runSeed,
            captureVersion: 1
        });
    }

    const hasServerTicket = typeof this._runTicketId === 'string' && this._runTicketId.length > 0;
    const awaitingServerTicket = Auth.isLoggedIn() && !this._runTicketResolved;
    const cloudEligible = hasServerTicket || awaitingServerTicket;
    if (!Array.isArray(this.saveData.pendingRuns)) this.saveData.pendingRuns = [];
    this._pendingRunResultRef = cloudEligible ? runResult : null;
    if (cloudEligible) this.saveData.pendingRuns.push(runResult);
    delete this.saveData._pendingSpecialTriggers;

    // The "NEW HIGH SCORE!" sound and banner already fired live the instant the
    // run first passed the previous best (see _checkNewHighScore). Do not play
    // it again here at death.

const xpBefore = this.saveData.xp || 0;
const levelBefore = this.saveData.level || 1;
const previewResult = RunEnd.commitPreview(this.saveData, runResult, this._earnedBadgeIdsThisRun || []);


    console.log('[VoidHop] Run complete. Local preview applied (not yet saved):', {
        coins: this.saveData.coins, xp: this.saveData.xp, level: this.saveData.level,
    });

    const reviewEvidence = this._getReviewEvidence?.() || null;
    window.dispatchEvent(new CustomEvent('runEnded', {
        detail: {
            saveDataSnapshot: this.saveData, // full local-preview state; main.js copies it back onto the module-level saveData
            runResult,
            reviewEvidence,
        }
    }));

    this.ui.removeHUD();
    this.ui.showLoseScreen({
        score:              this.score,
        highScore:          this.saveData.highScore || this.score,
        diffHighScore:      this.saveData.highScores?.[diff] || this.score,
        difficulty:         diff,
        tiles:              this.tilesLanded,
        coins:              this.coins,
        time:               this.elapsed,
        powerupsCollected:  this._runLog.powerups.length,
        skipXp:             this._runSkipXp || 0,
        level:              levelBefore,
        xpNow:              xpBefore,
        cloudSaveStatus:    hasServerTicket ? 'ticketed' : awaitingServerTicket ? 'ticket-pending' : 'local-only',
        seed:               this._runSeed,
        runResult,
        reviewEvidence,
    });

    document.getElementById('retry-btn')?.addEventListener('click', () => {
        this.cleanup();
        window._voidhopApp?.startGame();
    });
    document.getElementById('lose-lb-btn')?.addEventListener('click', () => {
        window.LeaderboardUI?.showRunEnd(runResult, reviewEvidence);
    });
    document.getElementById('lose-menu-btn')?.addEventListener('click', () => {
        this.audio.playGameLeave();
        this.cleanup();
        window._voidhopApp?.showMenu();
    });
},

};