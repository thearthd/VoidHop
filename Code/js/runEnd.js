// runEnd.js — LOCAL RUN REWARD COMMIT.
//
// This applies a temporary post-run preview immediately so the inventory,
// progress screens, and next run can update without waiting for the network.
// Only a run with a server-issued ticket may enter pendingRuns for the
// authenticated save-rewards endpoint. Profile writes are skipped while the
// browser reports offline; offline previews remain in memory and are discarded
// on reload. The server response is authoritative when cloud sync completes.

const RunEnd = {

    // Read-only high score check — used for the immediate "NEW HIGH SCORE!"
    // sound/banner right at death, before commitPreview() runs.
    checkHighscore(saveData, score, difficulty) {
        const priorHighScore = saveData.highScore || 0;
        const priorDiffHighScores = saveData.highScores || { easy: 0, medium: 0, hard: 0 };
        const priorDiffHighScore = priorDiffHighScores[difficulty] || 0;
        return {
            isNewHighscore: score > priorHighScore,
            isNewDiffHighscore: score > priorDiffHighScore,
        };
    },

    // Mirrors save-rewards/index.ts. Mutates saveData in memory ONLY.
    // Returns the same-shaped "grantedThisRun" array the server would, so
    // the existing reward-popup UI (BattlePass.showServerRewards /
    // AchievementSystem.showServerUnlocks) can be reused for the preview too.
    commitPreview(saveData, run, earnedDuringRun = []) {
        const {
            score, totalCoins, tilesLanded, difficulty, maxSpeed,
            powerupsCollected, coinsCollected, skipXp, specialTriggers,
        } = run;

        // ── High scores ────────────────────────────────────────────────────
        if (score > (saveData.highScore || 0)) saveData.highScore = score;
        if (!saveData.highScores) saveData.highScores = { easy: 0, medium: 0, hard: 0 };
        if (score > (saveData.highScores[difficulty] || 0)) saveData.highScores[difficulty] = score;
        if (difficulty === 'easy' && (totalCoins || 0) <= 0) {
            saveData.coinlessHighScoreEasy = Math.max(saveData.coinlessHighScoreEasy || 0, score);
        }

        // ── Lifetime stats ─────────────────────────────────────────────────
        saveData.totalRuns  = (saveData.totalRuns  || 0) + 1;
        saveData.totalTiles = (saveData.totalTiles || 0) + (tilesLanded || 0);

        if (!saveData.stats) saveData.stats = {};
        if (maxSpeed > (saveData.stats.maxSpeed || 0)) saveData.stats.maxSpeed = maxSpeed;
        saveData.stats.lifetimeCoins = (saveData.stats.lifetimeCoins || 0) + (totalCoins || 0);
        // Powerups, boosts, and jumps are counted at the instant they happen
        // by PowerupManager/Game callbacks. Do not add their run totals again
        // here or lifetime badge counters will be doubled after every death.

        // ── Coins / XP / Level (mirrors save-rewards) ─────────────────────
        saveData.coins = (saveData.coins || 0) + (totalCoins || 0);

        const xpMult = difficulty === 'hard' ? 2 : difficulty === 'medium' ? 1.5 : 1;
        const runXP = Math.floor((score / 10) * xpMult)
                    + Math.floor((powerupsCollected || 0) * 50 * xpMult)
                    + Math.floor((skipXp || 0) * xpMult);

        saveData.xp = (saveData.xp || 0) + runXP;

        // ── Quests (mirrors save-rewards' quest evaluation) ───────────────
        let questXpEarned = 0;
        const questsCompletedThisRun = [];
        if (window.QuestSystem) {
            const quests = QuestSystem.load(saveData); // regenerates if day rolled over
            saveData.quests.list = quests.map(q => {
                if (q.completed) return q;
                let newProgress = q.progress;
                if (q.type === 'score')    newProgress = Math.min(q.target, Math.max(q.progress, score || 0));
                if (q.type === 'powerups') newProgress = Math.min(q.target, q.progress + (powerupsCollected || 0));
                if (q.type === 'coins')    newProgress = Math.min(q.target, q.progress + (coinsCollected || 0));

                const justCompleted = newProgress >= q.target && !q.completed;
                if (justCompleted) {
                    questXpEarned += q.xpReward;
                    questsCompletedThisRun.push(q.id);
                    return { ...q, progress: q.target, completed: true, xpClaimed: true };
                }
                return { ...q, progress: newProgress };
            });
        }
        saveData.xp += questXpEarned;

        // ── Level-ups ───────────────────────────────────────────────────────
        while (saveData.xp >= 10000) {
            saveData.xp -= 10000;
            saveData.level = (saveData.level || 1) + 1;
        }

// ── Battlepass preview ─────────────────────────────────────────────────
// Run AFTER level-ups. checkLevelReward sets bpLevel, grants unclaimed
// rewards into saveData, and queues popups for showPendingRewards().
if (window.BattlePass) {
    saveData.bpLevel = Math.min(BattlePass.TOTAL_LEVELS || 50, saveData.level || 1);
    BattlePass.checkLevelReward(saveData);
}


        const grantedThisRun = [];

        // ── Achievement badges (all badge types) ──────────────────────────
        if (window.AchievementSystem) {
            // This run has already updated jump/boost/powerup lifetime counters
            // live. Coins and tiles are committed above, so no run deltas are
            // added a second time during this final evaluation.
            const finalCandidates = AchievementSystem.evaluateEarned(saveData, {
                score,
                difficulty,
                coinsDelta: 0,
                coinsThisRun: totalCoins || 0,
                tilesDelta: 0,
                speed: (maxSpeed - VOIDHOP.SPEED.BASE + 1) || 0,
                runCountersAlreadyInStats: true,
                totalsCommitted: true,
                specialTriggers: Array.isArray(specialTriggers) ? specialTriggers : [],
            });

            const allEarnedIds = [...new Set([
                ...(Array.isArray(earnedDuringRun) ? earnedDuringRun : []),
                ...finalCandidates,
            ])];

            const newlyUnlockedIds = AchievementSystem.unlockEarned(saveData, allEarnedIds, {
                showPopup: true,
                persist: false,
            });

            // Never report an already-owned badge as a new reward. The server
            // remains responsible for the permanent cloud grant; this list is
            // only the local run preview.
            newlyUnlockedIds.forEach(id => {
                if (!grantedThisRun.some(item => item.type === 'badge' && item.itemId === id)) {
                    grantedThisRun.push({ type: 'badge', itemId: id, source: 'achievement' });
                }
            });
        }

        // Apply the preview in memory immediately. SaveData.saveNow() persists a
        // local cache only while online; offline progress is session-only.
        SaveData.saveNow(saveData);

        return {
            isNewHighscore: score >= saveData.highScore,
            isNewDiffHighscore: score >= saveData.highScores[difficulty],
            questsCompletedThisRun,
            grantedThisRun,
        };
    },

};