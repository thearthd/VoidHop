import {
  authenticate, errorResponse, enforceIpLimit, enforceUserLimit, jsonResponse,
  preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const XP_PER_LEVEL = 10000;
const XP_MULT: Record<string, number> = { easy: 1, medium: 1.5, hard: 2 };
const TOTAL_BP_LEVELS = 50;

const SCORE_TARGETS = [2000, 3000, 4000, 5000];
const POWERUP_TARGETS = [10, 15, 20, 25, 30];
const COIN_TARGETS = [50, 75, 100, 125, 150];
const RESET_INTERVAL_MINUTES = 120;


function seededRand(seed: number) {
  let s = seed >>> 0;
  return function () {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

function getPeriodSeed() {
  const periodMs = RESET_INTERVAL_MINUTES * 60 * 1000;
  return Math.floor(Date.now() / periodMs);
}

function generateDailyQuests(seed: number) {
  const rand = seededRand(seed);
  const scoreTarget = SCORE_TARGETS[Math.floor(rand() * SCORE_TARGETS.length)];
  const powerupTarget = POWERUP_TARGETS[Math.floor(rand() * POWERUP_TARGETS.length)];
  const coinTarget = COIN_TARGETS[Math.floor(rand() * COIN_TARGETS.length)];
  return [
    { id: "quest_score", type: "score", target: scoreTarget, xpReward: 2000 },
    { id: "quest_powerups", type: "powerups", target: powerupTarget, xpReward: 2000 },
    { id: "quest_coins", type: "coins", target: coinTarget, xpReward: 2000 },
  ];
}

const STAT_BADGES: { id: string; statKey: string; threshold: number }[] = [
  { id: "pu_100",    statKey: "totalPowerups",  threshold: 100 },
  { id: "pu_1k",     statKey: "totalPowerups",  threshold: 1000 },
  { id: "pu_10k",    statKey: "totalPowerups",  threshold: 10000 },
  { id: "pu_100k",   statKey: "totalPowerups",  threshold: 100000 },
  { id: "coin_100",  statKey: "lifetimeCoins",  threshold: 100 },
  { id: "coin_1k",   statKey: "lifetimeCoins",  threshold: 1000 },
  { id: "coin_10k",  statKey: "lifetimeCoins",  threshold: 10000 },
  { id: "coin_100k", statKey: "lifetimeCoins",  threshold: 100000 },
  { id: "boost_100", statKey: "totalBoosts",    threshold: 100 },
  { id: "boost_1k",  statKey: "totalBoosts",    threshold: 1000 },
  { id: "boost_10k", statKey: "totalBoosts",    threshold: 10000 },
  { id: "boost_100k",statKey: "totalBoosts",    threshold: 100000 },
  { id: "jump_1k",   statKey: "totalJumps",     threshold: 1000 },
  { id: "jump_10k",  statKey: "totalJumps",     threshold: 10000 },
  { id: "jump_100k", statKey: "totalJumps",     threshold: 100000 },
  { id: "jump_1m",   statKey: "totalJumps",     threshold: 1000000 },
  { id: "tiles_1k",  statKey: "totalTiles",     threshold: 1000 },
  { id: "tiles_10k", statKey: "totalTiles",     threshold: 10000 },
  { id: "tiles_100k",statKey: "totalTiles",     threshold: 100000 },
  { id: "tiles_1m",  statKey: "totalTiles",     threshold: 1000000 },
];

const SCORE_BADGES: Record<string, { id: string; threshold: number }[]> = {
  easy: [
    { id: "easy_1k",   threshold: 1000 },
    { id: "easy_10k",  threshold: 10000 },
    { id: "easy_20k",  threshold: 20000 },
    { id: "easy_30k",  threshold: 30000 },
    { id: "easy_40k",  threshold: 40000 },
    { id: "easy_50k",  threshold: 50000 },
    { id: "easy_100k", threshold: 100000 },
  ],
  medium: [
    { id: "med_1k",   threshold: 1000 },
    { id: "med_10k",  threshold: 10000 },
    { id: "med_20k",  threshold: 20000 },
    { id: "med_30k",  threshold: 30000 },
    { id: "med_40k",  threshold: 40000 },
    { id: "med_50k",  threshold: 50000 },
    { id: "med_100k", threshold: 100000 },
  ],
  hard: [
    { id: "hard_1k",   threshold: 1000 },
    { id: "hard_10k",  threshold: 10000 },
    { id: "hard_20k",  threshold: 20000 },
    { id: "hard_30k",  threshold: 30000 },
    { id: "hard_40k",  threshold: 40000 },
    { id: "hard_50k",  threshold: 50000 },
    { id: "hard_100k", threshold: 100000 },
  ],
};

const COINLESS_BADGES = [
  { id: "easy_coinless_5k",   threshold: 5000 },
  { id: "easy_coinless_10k",  threshold: 10000 },
  { id: "easy_coinless_20k",  threshold: 20000 },
  { id: "easy_coinless_30k",  threshold: 30000 },
  { id: "easy_coinless_40k",  threshold: 40000 },
  { id: "easy_coinless_50k",  threshold: 50000 },
  { id: "easy_coinless_100k", threshold: 100000 },
];

// This reward table is deliberately server-owned. Do not fetch reward definitions
// from a public Storage bucket: changing that file would let a catalog editor
// change server-side payouts. Keep it in sync with js/battlepass.js.
const BATTLEPASS_LEVELS: Record<string, any[]> = Object.fromEntries(
  Array.from({ length: TOTAL_BP_LEVELS }, (_, i) => [
    String(i + 1), [{ type: "coins", amount: 100, label: "100 Coins", rarity: "common" }],
  ]),
);

const BP_SPECIAL_REWARDS: Record<string, any[]> = {
  "5": [{ type: "fragments", amount: 10, label: "10 Fragments", rarity: "rare" }],
  "10": [{ type: "ball_skin", itemId: "corn_ball", label: "Corn Ball", rarity: "rare" }],
  "15": [{ type: "fragments", amount: 10, label: "10 Fragments", rarity: "rare" }],
  "20": [{ type: "tile_bundle", itemId: "trampoline_bundle", label: "Trampoline Bundle", rarity: "uncommon" }],
  "25": [
    { type: "fragments", amount: 10, label: "10 Fragments", rarity: "rare" },
    { type: "badge", itemId: "battle_veteran_badge", label: "Battle Veteran Badge", rarity: "epic" },
  ],
  "30": [{ type: "menu_song", itemId: "voidhopffa", label: "VoidFFA is FUN", rarity: "epic" }],
  "35": [{ type: "fragments", amount: 10, label: "10 Fragments", rarity: "rare" }],
  "40": [{ type: "ball_skin", itemId: "void_collectors_ball", label: "Void Collectors Ball", rarity: "legendary" }],
  "45": [{ type: "fragments", amount: 10, label: "10 Fragments", rarity: "rare" }],
  "50": [{
    type: "ball_skin_badge", itemId: "saturn_ball", badgeId: "saturn_orbit_badge",
    label: "Saturn Ball", rarity: "legendary",
  }],
};
for (const [level, rewards] of Object.entries(BP_SPECIAL_REWARDS)) {
  BATTLEPASS_LEVELS[level] = rewards;
}

function getBattlepass() {
  return { levels: BATTLEPASS_LEVELS };
}

function intValue(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) return null;
  return value;
}
function numValue(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return null;
  return value;
}
function uniqueStrings(value: unknown, max = 2000): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v) => typeof v === "string" && /^[a-z0-9_:-]{1,80}$/i.test(v)))].slice(0, max);
}
function makeQuestState(existing: any, dayKey: string) {
  const templates = generateDailyQuests(Number(dayKey));
  if (!existing || existing.dayKey !== dayKey || !Array.isArray(existing.list)) {
    return { dayKey, list: templates.map((q) => ({ ...q, progress: 0, completed: false, xpClaimed: false })) };
  }
  // Rebuild every definition from the server templates. Only bounded progress
  // values are carried forward; labels, thresholds and XP rewards are not trusted.
  return {
    dayKey,
    list: templates.map((definition) => {
      const old = existing.list.find((q: any) => q && q.id === definition.id) || {};
      const oldProgress = numValue(old.progress, 0, definition.target) ?? 0;
      const completed = old.completed === true && oldProgress >= definition.target;
      return {
        ...definition,
        progress: completed ? definition.target : oldProgress,
        completed,
        xpClaimed: completed,
      };
    }),
  };
}

function countNonProgressionLandings(run: any, tilesLanded: number) {
  // The two warm-up tiles use sequence positions -2 and -1; Stardust Ascent's
  // temporary platform also uses -1. All are scored landings but do not advance
  // the normal tile sequence. v32 identifies them from the score ledger.
  if (run?.scoreEventCaptureVersion === 1 && run?.scoreEventCaptureTruncated !== true && Array.isArray(run.scoreEvents)) {
    const count = run.scoreEvents.filter((event: any) =>
      event?.type === "landing" && Number.isSafeInteger(event?.tile) && event.tile < 0
    ).length;
    return Math.min(tilesLanded, count);
  }
  // Legacy runs have no tile-level score ledger. Subtract up to the two startup
  // surfaces plus the Coin Heaven activations recorded in their power-up log.
  const coinHeavenCount = Array.isArray(run?.powerups)
    ? run.powerups.filter((powerup: any) => powerup?.id === "coin_heaven").length : 0;
  return Math.min(tilesLanded, 2 + coinHeavenCount);
}

function resolveTilesPassed(tilesLanded: number, totalSkipped: number, reportedValue: unknown, run: any = {}) {
  const nonProgressionLandings = countNonProgressionLandings(run, tilesLanded);
  const normalLandings = Math.max(0, tilesLanded - nonProgressionLandings);
  const reported = intValue(reportedValue, 0, 2_500_000);

  // In v32 the monotonically increasing tile sequence is recorded on every
  // normal landing (including the tile where a skip is scored). That lets the
  // server derive exact progression without trusting the separate client field.
  if (run?.scoreEventCaptureVersion === 1 && run?.scoreEventCaptureTruncated !== true && Array.isArray(run.scoreEvents)) {
    const sequenceTiles = run.scoreEvents
      .filter((event: any) => event && (event.type === "landing" || event.type === "skip") && Number.isSafeInteger(event.tile) && event.tile >= 0)
      .map((event: any) => event.tile);
    const lastNormalTile = sequenceTiles.length ? Math.max(...sequenceTiles) : -1;
    const eventDerivedTilesPassed = lastNormalTile + 1;
    return {
      reported,
      nonProgressionLandings,
      normalLandings,
      lastNormalTile,
      derivedMinimum: eventDerivedTilesPassed,
      reportedCeiling: eventDerivedTilesPassed,
      used: eventDerivedTilesPassed,
      source: "score_event_tile_sequence",
      reportedMatches: reported === null ? null : reported === eventDerivedTilesPassed,
    };
  }

  // Legacy queued runs lack the tile-by-tile score ledger. Remove the possible
  // two warm-up landings and Coin Heaven landings before estimating the minimum,
  // then retain the bounded allowance for suppressed skips and old summaries.
  const derivedMinimum = Math.max(0, normalLandings + totalSkipped);
  const reportedCeiling = derivedMinimum + 5000;
  const cappedReported = reported === null ? derivedMinimum : Math.min(reported, reportedCeiling);
  return {
    reported,
    nonProgressionLandings,
    normalLandings,
    derivedMinimum,
    reportedCeiling,
    used: Math.max(derivedMinimum, cappedReported),
    source: "legacy_bounded_reconstruction",
  };
}

function calculateScoreCeiling(tiles: number, skipScore: number, tilesPassed: number, scoreSurges: number) {
  const landingScoreCeiling = tiles * 10;
  const milestoneCountCeiling = Math.floor(tilesPassed / 10);
  const milestoneScoreCeiling = milestoneCountCeiling * 250;
  const maxScoreMultiplier = 1 + scoreSurges;
  const preMultiplierScoreCeiling = landingScoreCeiling + skipScore + milestoneScoreCeiling;
  const reconstructedMaxScore = preMultiplierScoreCeiling * maxScoreMultiplier;
  const scoreSlack = 500;
  return {
    landingScoreCeiling,
    skipScoreCeiling: skipScore,
    milestoneIntervalTiles: 10,
    milestoneCountCeiling,
    milestoneScoreCeiling,
    preMultiplierScoreCeiling,
    scoreSurgesCollected: scoreSurges,
    maxScoreMultiplier,
    reconstructedMaxScore,
    scoreSlack,
    maximumAcceptedScore: reconstructedMaxScore + scoreSlack,
  };
}

function inspectScoreEventLedger(
  run: any, score: number, tiles: number, skips: any[], tilesPassed: number,
  scoreSurges: number, elapsed: number,
) {
  if (run.scoreEventCaptureVersion !== 1 || run.scoreEventCaptureTruncated === true) {
    return { captured: false, valid: null, mode: run.scoreEventCaptureTruncated === true ? "legacy_truncated_score_ledger" as const : "legacy_bounded_reconstruction" as const, truncated: run.scoreEventCaptureTruncated === true, eventCount: Array.isArray(run.scoreEvents) ? run.scoreEvents.length : 0 };
  }
  const events = run.scoreEvents;
  if (!Array.isArray(events) || events.length > 2000) {
    return { captured: true, valid: false, error: "Score event ledger is missing or exceeds its allowed size." };
  }

  let landingEvents = 0;
  let skipEvents = 0;
  let milestoneEvents = 0;
  let awardedPoints = 0;
  let previousT = -1;
  let skipIndex = 0;
  let lastNormalTile = -1;
  let lastStartupTile = -3;
  let startupLandings = 0;
  let bonusPlatformLandings = 0;
  const coinHeavenPowerups = run.powerups.filter((powerup: any) => powerup.id === "coin_heaven").length;
  const maximumMultiplier = 1 + scoreSurges;
  let reason: string | null = null;

  for (const event of events) {
    if (!event || typeof event !== "object" || Array.isArray(event)) { reason = "malformed_event"; break; }
    const type = event.type;
    const tile = intValue(event.tile, -2, 2_000_000);
    const basePoints = intValue(event.basePoints, 1, 10000);
    const multiplier = intValue(event.multiplier, 1, Math.max(1, maximumMultiplier));
    const points = intValue(event.points, 0, 500000);
    const t = intValue(event.t, 0, Math.floor(elapsed * 1000) + 10000);
    if (tile === null || basePoints === null || multiplier === null || points === null || t === null || t < previousT) {
      reason = "invalid_value_or_time_order"; break;
    }
    previousT = t;
    if (points !== basePoints * multiplier) { reason = "points_do_not_match_base_and_multiplier"; break; }

    if (type === "landing") {
      if (basePoints !== 10 || typeof event.coinHeaven !== "boolean" || (event.coinHeaven && tile !== -1)) { reason = "invalid_landing_award"; break; }
      if (event.coinHeaven) {
        bonusPlatformLandings++;
        if (bonusPlatformLandings > coinHeavenPowerups) { reason = "coin_heaven_landings_exceed_collected_powerups"; break; }
      } else if (tile < 0) {
        if (lastNormalTile >= 0 || (tile !== -2 && tile !== -1) || tile <= lastStartupTile) {
          reason = "invalid_startup_tile_landing"; break;
        }
        lastStartupTile = tile;
        startupLandings++;
      } else {
        if (tile <= lastNormalTile) { reason = "normal_landing_tile_sequence_not_increasing"; break; }
        lastNormalTile = tile;
      }
      landingEvents++;
    } else if (type === "skip") {
      const expected = skips[skipIndex++];
      const count = intValue(event.count, 1, 1000);
      if (!expected || tile !== expected.tile || tile !== lastNormalTile || count !== expected.count ||
          basePoints !== 50 + (Math.min(count || 1, 6) - 1) * 40) {
        reason = "skip_score_event_does_not_match_skip_log"; break;
      }
      skipEvents++;
    } else if (type === "milestone") {
      if (basePoints !== 250 || tile < 0 || tile !== lastNormalTile) { reason = "invalid_milestone_award"; break; }
      milestoneEvents++;
    } else {
      reason = "unknown_score_event_type"; break;
    }
    awardedPoints += points;
    if (awardedPoints > 500000) { reason = "score_event_total_exceeds_run_limit"; break; }
  }

  if (!reason && landingEvents !== tiles) reason = "landing_event_count_mismatch";
  if (!reason && skipEvents !== skips.length) reason = "skip_event_count_mismatch";
  if (!reason && milestoneEvents > Math.min(tiles, Math.floor(tilesPassed / 10))) reason = "milestone_event_count_exceeds_progression";
  if (!reason && lastNormalTile + 1 !== tilesPassed) reason = "tiles_passed_does_not_match_landing_sequence";
  if (!reason && intValue(run.tilesPassed, 0, 2_500_000) !== tilesPassed) reason = "reported_tiles_passed_does_not_match_landing_sequence";
  if (!reason && awardedPoints !== score) reason = "score_event_sum_does_not_match_submitted_score";

  return {
    captured: true, valid: !reason, mode: "exact_score_event_ledger" as const,
    eventCount: events.length, landingEvents, skipEvents, milestoneEvents, bonusPlatformLandings, startupLandings,
    nonProgressionLandings: events.filter((event: any) => event?.type === "landing" && Number.isSafeInteger(event?.tile) && event.tile < 0).length,
    lastNormalTile, tilesPassedFromEvents: lastNormalTile + 1,
    awardedPoints, submittedScore: score, difference: score - awardedPoints,
    scoreSurgesCollected: scoreSurges, maximumMultiplier,
    maximumMilestonesAllowed: Math.min(tiles, Math.floor(tilesPassed / 10)),
    reason,
  };
}

function makeValidationFacts(run: any, ticket: any) {
  const skips = Array.isArray(run.skips) ? run.skips : [];
  const powerups = Array.isArray(run.powerups) ? run.powerups : [];
  const reportedPowerupsCounter = Number.isSafeInteger(run.powerupsCollectedCounter)
    ? Math.max(0, Math.min(10000, run.powerupsCollectedCounter)) : null;
  const powerupCaptureVersion = run.powerupCaptureVersion === 1 ? 1 : 0;
  const powerupCounterMatchesLog = reportedPowerupsCounter === null
    ? null : reportedPowerupsCounter === powerups.length;
  const totalSkipped = skips.reduce((sum: number, item: any) => sum + (Number(item?.count) || 0), 0);
  const tilesPassedResolution = resolveTilesPassed(Number(run.tilesLanded) || 0, totalSkipped, run.tilesPassed, run);
  const nonProgressionLandings = tilesPassedResolution.nonProgressionLandings;
  const tilesPassed = tilesPassedResolution.used;
  const progressionTilesForValidation = Math.max((Number(run.tilesLanded) || 0) + totalSkipped, tilesPassed);
  const skipScore = skips.reduce((sum: number, item: any) => {
    const tier = Math.min(Number(item.count) || 1, 6);
    return sum + 50 + (tier - 1) * 40;
  }, 0);
  const scoreSurges = powerups.filter((item: any) => item.id === "score_surge").length;
  const speedMilestoneTiles = ticket?.speed_milestone_tiles === 10 ? 10 : 20;
  const speedIncrement = ({ easy: 1, medium: 2, hard: 3 } as Record<string, number>)[run.difficulty] || 0;
  const speedMilestonesReached = Math.floor(tilesPassed / speedMilestoneTiles);
  const maxAllowedSpeed = Math.min(100, 15 + speedMilestonesReached * speedIncrement);
  const milestoneEvery = run.difficulty === "medium" ? 500 : run.difficulty === "hard" ? 100 : 0;
  const derivedSkipXP = skips.reduce((sum: number, item: any) => {
    const tier = Math.min(Number(item?.count) || 1, 6);
    return sum + [5, 10, 20, 35, 65, 100][tier - 1];
  }, 0);
  const xpMultiplier = XP_MULT[run.difficulty] || 1;
  const xpFromScoreRaw = (Number(run.score) / 10) * xpMultiplier;
  const xpFromSkipsRaw = derivedSkipXP * xpMultiplier;
  const xpFromPowerupsRaw = powerups.length * 50 * xpMultiplier;
  const runXpGranted = Math.floor(xpFromScoreRaw + xpFromSkipsRaw + xpFromPowerupsRaw);
  const coinBreakdown = {
    coinsFromTiles: Number(run.coinsFromTiles) || 0,
    coinsFromSkips: Number(run.coinsFromSkips) || 0,
    coinsFromMilestones: Number(run.coinsFromMilestones) || 0,
    coinsFromHyperdrive: Number(run.coinsFromHyperdrive) || 0,
    coinsFromFrenzy: Number(run.coinsFromFrenzy) || 0,
    coinsFromCoinHeaven: Number(run.coinsFromCoinHeaven) || 0,
  };
  return {
    schemaVersion: 4,
    validatedAt: new Date().toISOString(),
    ticket: {
      issuedAt: ticket?.started_at || null,
      expiresAt: ticket?.expires_at || null,
      speedMilestoneTiles,
    },
    submitted: {
      seed: Number.isSafeInteger(run.seed) && run.seed >= 1 && run.seed <= 2147483647 ? run.seed : null,
      startedAtClient: typeof run.startedAtClient === "string" ? run.startedAtClient.slice(0, 64) : null,
      endedAtClient: typeof run.endedAtClient === "string" ? run.endedAtClient.slice(0, 64) : null,
      difficulty: run.difficulty,
      score: run.score,
      elapsed: run.elapsed,
      tilesLanded: run.tilesLanded,
      tilesPassed: run.tilesPassed,
      totalCoins: run.totalCoins,
      maxSpeed: run.maxSpeed,
      boostsUsed: run.boostsUsed,
      jumpsUsed: run.jumpsUsed,
      powerupsCollected: run.powerupsCollected,
      powerupsCollectedCounter: reportedPowerupsCounter,
      powerupCaptureVersion,
      scoreEventCaptureVersion: run.scoreEventCaptureVersion === 1 && run.scoreEventCaptureTruncated !== true ? 1 : 0,
      scoreEventCaptureTruncated: run.scoreEventCaptureTruncated === true,
      scoreEventCount: Array.isArray(run.scoreEvents) ? run.scoreEvents.length : 0,
    },
    serverDerived: {
      powerupCapture: {
        captureVersion: powerupCaptureVersion,
        callbackCounter: reportedPowerupsCounter,
        eventLogCount: powerups.length,
        counterMatchesLog: powerupCounterMatchesLog,
      },
      scoreEventValidation: run.serverScoreEventValidation || { captured: false, mode: "legacy" },
      estimatedElapsedAtRewardValidation: Math.max(0, (Date.now() - Date.parse(ticket.started_at)) / 1000),
      maxTilesForTime: Math.floor(run.elapsed * 3 + 12),
      tilesPassed,
      totalSkipped,
      nonProgressionLandings,
      skipScore,
      scoreSurges,
      maxScoreMultiplier: 1 + scoreSurges,
      maxScoreBeforeSlack: (run.serverScoreValidation?.reconstructedMaxScore ?? calculateScoreCeiling(Number(run.tilesLanded) || 0, skipScore, tilesPassed, scoreSurges).reconstructedMaxScore),
      scoreSlack: run.serverScoreValidation?.scoreSlack ?? 500,
      tilesPassedResolution,
      scoreValidation: run.serverScoreValidation || calculateScoreCeiling(Number(run.tilesLanded) || 0, skipScore, tilesPassed, scoreSurges),
      derivedSkipCoins: skips.reduce((sum: number, item: any) => sum + 0.5 + (Math.min(Number(item.count) || 1, 6) - 1), 0),
      derivedMilestoneCoins: milestoneEvery ? Math.floor(run.score / milestoneEvery) : 0,
      totalCoinsFromBuckets: Object.values(coinBreakdown).reduce((sum: number, value: any) => sum + (Number(value) || 0), 0),
      maximumCoinHeavenCoins: (powerups.filter((item: any) => item.id === "coin_heaven").length) * 30,
      maxPowerupsForProgress: Math.min(2000, Math.floor(progressionTilesForValidation / 20) + 2),
      maxBoostsForTime: Math.floor(run.elapsed / 7 + 2),
      maxJumpsForLandings: run.tilesLanded * 4 + 10,
      maxSkipsForLandings: run.tilesLanded * 20 + 30,
      derivedSkipXP,
      xpMultiplier,
      xpFromScoreRaw,
      xpFromSkipsRaw,
      xpFromPowerupsRaw,
      runXpGranted,
      speedMilestoneTiles,
      speedIncrement,
      speedMilestonesReached,
      maxAllowedSpeed,
      speedTolerance: 1,
      maximumAcceptedSpeed: maxAllowedSpeed + 1,
    },
    coinBreakdown,
    skips: skips.slice(0, 10000),
    powerups: powerups.slice(0, 2000),
    scoreEvents: Array.isArray(run.scoreEvents) ? run.scoreEvents.slice(0, 2000) : [],
    serverChecks: [
      "server_run_ticket_present_and_valid",
      "server_ticket_time_window_checked",
      "landing_rate_checked",
      "skip_sequence_and_reward_checked",
      "powerup_sequence_and_rate_checked",
      "score_event_ledger_or_legacy_reconstruction_checked",
      "coin_breakdown_and_rate_checked",
      "coin_heaven_coins_separated_and_reconciled",
      "jump_and_boost_rate_checked",
      "speed_progression_checked",
      "coin_buckets_sum_to_total_checked",
      "run_xp_derived_from_score_skips_and_powerups",
    ],
    telemetryTrust: "client_reported; syntax and bounds checked server-side; not independently attested",
  };
}

function validateRun(run: any, ticket: any): any {
  if (!run || typeof run !== "object" || Array.isArray(run)) return { error: "Invalid run." };
  if (typeof run.runId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(run.runId) ||
      run.runTicketId !== run.runId) return { error: "Run is missing a valid server ticket." };
  if (!ticket || ticket.run_id !== run.runId || ticket.difficulty !== run.difficulty) return { error: "Run ticket is invalid." };

  const elapsed = numValue(run.elapsed, 0, 21600);
  const score = intValue(run.score, 0, 500000);
  const tiles = intValue(run.tilesLanded, 0, 2_000_000);
  const totalCoins = numValue(run.totalCoins, 0, 10000);
  const boosts = intValue(run.boostsUsed ?? 0, 0, 100000);
  const jumps = intValue(run.jumpsUsed ?? 0, 0, 1000000);
  const maxSpeed = numValue(run.maxSpeed || 15, 15, 100);
  if (elapsed === null || score === null || tiles === null || totalCoins === null ||
      boosts === null || jumps === null || maxSpeed === null) return { error: "Run values are invalid." };
  if (!["easy", "medium", "hard"].includes(run.difficulty)) return { error: "Invalid difficulty." };

  const started = Date.parse(ticket.started_at);
  if (!Number.isFinite(started)) return { error: "Run ticket has an invalid timestamp." };
  const serverElapsed = Math.max(0, (Date.now() - started) / 1000);
  if (elapsed > serverElapsed + 20) return { error: "Run duration does not match its server ticket." };

  // Based on the shipped movement code: the fastest normal tile stream is
  // approximately two tiles/second. The allowance covers the pre-spawned start tiles.
  const maxTilesForTime = Math.floor(elapsed * 3 + 12);
  if (tiles > maxTilesForTime) return { error: "Run contains more landings than its server duration permits." };

  const skips = run.skips ?? [];
  if (!Array.isArray(skips) || skips.length > Math.min(10000, tiles + 10)) {
    return { error: "Skip log is invalid." };
  }
  let totalSkipped = 0;
  let skipScore = 0;
  let derivedSkipCoins = 0;
  const derivedSkipXp = [5, 10, 20, 35, 65, 100];
  let derivedSkipXP = 0;
  let previousSkipTile = -1;
  for (const entry of skips) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return { error: "Skip log entry is invalid." };
    const tile = intValue(entry.tile, 0, 2_000_000);
    const count = intValue(entry.count, 1, 1000);
    if (tile === null || count === null || tile <= previousSkipTile) return { error: "Skip log entry is invalid." };
    previousSkipTile = tile;
    totalSkipped += count;
    const tier = Math.min(count, 6);
    skipScore += 50 + (tier - 1) * 40;
    derivedSkipCoins += 0.5 + (tier - 1);
    derivedSkipXP += derivedSkipXp[tier - 1];
  }
  if (totalSkipped > tiles * 20 + 30) return { error: "Skip count exceeds the allowed range." };

  // Prefer the tile progression independently reconstructed from the v32 score
  // ledger. tilesLanded + logged skip counts is not the full sequence length:
  // early/suppressed gaps advance the sequence without creating a scored skip
  // entry, so using that sum can reject legitimate late-run power-ups.
  const tilesPassedResolution = resolveTilesPassed(tiles, totalSkipped, run.tilesPassed, run);
  const progressionTilesForValidation = Math.max(tiles + totalSkipped, tilesPassedResolution.used);
  const maximumPowerupTile = progressionTilesForValidation + 40;

  const validPowerups = new Set([
    "coin_heaven", "void_wings", "lunar_drift", "rift_step",
    "hyperdrive", "big_tiles", "coin_frenzy", "score_surge",
  ]);
  const maxPowerupsForProgress = Math.min(2000, Math.floor(progressionTilesForValidation / 20) + 2);
  if (!Array.isArray(run.powerups) || run.powerups.length > maxPowerupsForProgress) {
    return { error: "Power-up count exceeds the allowed rate." };
  }
  let previousPowerupTile = -1;
  for (let powerupIndex = 0; powerupIndex < run.powerups.length; powerupIndex++) {
    const powerup = run.powerups[powerupIndex];
    const powerupTile = intValue(powerup?.tile, 0, 2_000_000);
    let invalidReason: string | null = null;
    if (!powerup || typeof powerup !== "object" || Array.isArray(powerup)) invalidReason = "malformed_entry";
    else if (!validPowerups.has(powerup.id)) invalidReason = "unknown_powerup_id";
    else if (powerupTile === null) invalidReason = "invalid_tile";
    else if (powerupTile <= previousPowerupTile) invalidReason = "tile_not_increasing";
    else if (previousPowerupTile >= 0 && powerupTile - previousPowerupTile < 20) invalidReason = "powerups_too_close";
    else if (powerupTile > maximumPowerupTile) invalidReason = "tile_ahead_of_verified_progress";

    if (invalidReason) {
      return {
        error: "Power-up log is invalid.",
        diagnosticVersion: "save-rewards-powerup-log-v33",
        debug: {
          function: "save-rewards",
          diagnosticVersion: "save-rewards-powerup-log-v33",
          validationStage: "powerup-log",
          timestampUtc: new Date().toISOString(),
          runId: run.runId,
          invalidReason,
          powerupIndex,
          rejectedPowerup: powerup && typeof powerup === "object"
            ? { tile: powerup.tile ?? null, id: powerup.id ?? null }
            : powerup ?? null,
          previousPowerupTile,
          submitted: {
            tilesLanded: tiles,
            totalLoggedSkipped: totalSkipped,
            reportedTilesPassed: run.tilesPassed ?? null,
            powerupCount: run.powerups.length,
          },
          serverDerived: {
            progressionSource: tilesPassedResolution.source,
            progressionTiles: tilesPassedResolution.used,
            progressionTilesForValidation,
            maximumPowerupTile,
            maxPowerupsForProgress,
          },
          powerupSamples: run.powerups.slice(0, 30).map((item: any) => ({
            tile: item?.tile ?? null,
            id: item?.id ?? null,
          })),
        },
      };
    }
    previousPowerupTile = powerupTile as number;
  }
  // Derive from the validated power-up log. Clients may send a stale redundant
  // count; the log is the authoritative record.
  const powerupsCollected = run.powerups.length;
  const reportedPowerupsCounter = Number.isSafeInteger(run.powerupsCollectedCounter)
    ? Math.max(0, Math.min(10000, run.powerupsCollectedCounter)) : null;
  const powerupCounterMatchesLog = reportedPowerupsCounter === null
    ? null : reportedPowerupsCounter === run.powerups.length;

  // v32 records every score increment. When that ledger is present, validate
  // the exact points awarded rather than estimating from aggregate counters.
  const scoreSurges = run.powerups.filter((powerup: any) => powerup.id === "score_surge").length;
  const nonProgressionLandings = tilesPassedResolution.nonProgressionLandings;
  const tilesPassed = tilesPassedResolution.used;
  const scoreEventValidation = inspectScoreEventLedger(run, score, tiles, skips, tilesPassed, scoreSurges, elapsed);
  let scoreValidation: any;
  if (scoreEventValidation.captured) {
    if (!scoreEventValidation.valid) {
      return {
        error: "Recorded score events do not match the submitted score.",
        diagnosticVersion: "save-rewards-score-events-v32",
        debug: {
          function: "save-rewards", diagnosticVersion: "save-rewards-score-events-v32",
          validationStage: "exact-score-event-ledger", timestampUtc: new Date().toISOString(),
          runId: run.runId, submitted: { score, elapsed, tilesLanded: tiles, tilesPassed: run.tilesPassed ?? null },
          serverDerived: { totalSkipped, tilesPassedResolution, scoreSurges, scoreEventValidation },
          eventSamples: Array.isArray(run.scoreEvents) ? run.scoreEvents.slice(0, 100) : [],
          note: "The score ledger is client-reported, structurally checked, and reconciled against the run summary; it is not independently attested.",
        },
      };
    }
    scoreValidation = {
      mode: "exact_score_event_ledger", maximumAcceptedScore: score, reconstructedMaxScore: score,
      scoreSlack: 0, scoreEventValidation,
    };
  } else {
    // Compatibility for queued runs created before v32. If their old power-up
    // capture marker/counter shows that the event log may be incomplete, allow
    // a small bounded number of unlogged Score Surges rather than falsely
    // rejecting a run whose multiplier can no longer be reconstructed.
    const powerupCaptureIncomplete = run.powerupCaptureVersion !== 1 || powerupCounterMatchesLog !== true;
    const legacyUnloggedScoreSurges = powerupCaptureIncomplete ? Math.min(3, maxPowerupsForProgress) : 0;
    scoreValidation = calculateScoreCeiling(tiles, skipScore, tilesPassed, scoreSurges + legacyUnloggedScoreSurges);
    scoreValidation.mode = powerupCaptureIncomplete ? "legacy_bounded_with_missing_powerup_allowance" : "legacy_powerup_log_reconstruction";
    scoreValidation.legacyUnloggedScoreSurges = legacyUnloggedScoreSurges;
    scoreValidation.scoreEventValidation = scoreEventValidation;
    if (score > scoreValidation.maximumAcceptedScore) {
      const scoreSurgeEvents = run.powerups
        .filter((powerup: any) => powerup.id === "score_surge")
        .map((powerup: any) => ({ tile: powerup.tile, t: powerup.t ?? null }));
      return {
        error: "Score is inconsistent with the run's recorded landings and events.",
        diagnosticVersion: "save-rewards-score-reconstruction-v32",
        debug: {
          function: "save-rewards", diagnosticVersion: "save-rewards-score-reconstruction-v32",
          validationStage: "legacy-score-reconstruction", timestampUtc: new Date().toISOString(),
          runId: run.runId, ticket: { difficulty: ticket?.difficulty ?? null, startedAt: ticket?.started_at ?? null, expiresAt: ticket?.expires_at ?? null },
          submitted: { difficulty: run.difficulty, score, elapsed, tilesLanded: tiles, tilesPassed: run.tilesPassed ?? null,
            totalCoins: run.totalCoins ?? null, coinsFromCoinHeaven: run.coinsFromCoinHeaven ?? null, skipEventCount: skips.length, powerupEventCount: run.powerups.length,
            powerupsCollectedCounter: reportedPowerupsCounter, powerupCaptureVersion: run.powerupCaptureVersion ?? 0 },
          serverDerived: { totalSkipped, nonProgressionLandings, skipScore, scoreSurgeCount: scoreSurges, scoreSurgeEvents,
            tilesPassedResolution, powerupCaptureIncomplete, legacyUnloggedScoreSurges, scoreValidation },
          eventSamples: { skips: skips.slice(0, 100), powerups: run.powerups.slice(0, 100) },
          note: "Legacy aggregate score reconstruction is a bounded compatibility path. Submitted telemetry is player-reported and not independently attested.",
        },
      };
    }
  }

  const milestoneEvery = run.difficulty === "medium" ? 500 : run.difficulty === "hard" ? 100 : 0;
  const derivedMilestoneCoins = milestoneEvery ? Math.floor(score / milestoneEvery) : 0;
  const skipCoins = numValue(run.coinsFromSkips ?? 0, 0, 10000);
  const milestoneCoins = numValue(run.coinsFromMilestones ?? 0, 0, 10000);
  const tileCoins = numValue(run.coinsFromTiles ?? 0, 0, 10000);
  const hyperdriveCoins = numValue(run.coinsFromHyperdrive ?? 0, 0, 10000);
  const frenzyCoins = numValue(run.coinsFromFrenzy ?? 0, 0, 10000);
  const coinHeavenCoins = numValue(run.coinsFromCoinHeaven ?? 0, 0, 10000);
  const coinHeavenPowerups = run.powerups.filter((powerup: any) => powerup.id === "coin_heaven").length;
  const maximumCoinHeavenCoins = coinHeavenPowerups * 30;
  if ([skipCoins, milestoneCoins, tileCoins, hyperdriveCoins, frenzyCoins, coinHeavenCoins].some((v) => v === null)) {
    return { error: "Coin breakdown is invalid." };
  }
  if (Math.abs((skipCoins as number) - derivedSkipCoins) > 0.11 ||
      Math.abs((milestoneCoins as number) - derivedMilestoneCoins) > 0.11) {
    return { error: "Skip or milestone coin totals do not match the recorded events." };
  }
  if ((tileCoins as number) > tiles * 8 + 10 ||
      (frenzyCoins as number) > tiles * 12 + 10 ||
      (hyperdriveCoins as number) > elapsed * 8 + 10 ||
      (coinHeavenCoins as number) > maximumCoinHeavenCoins) {
    return { error: "Collected coin totals exceed the allowed rate." };
  }
  const bucketSum = (skipCoins as number) + (milestoneCoins as number) +
    (tileCoins as number) + (hyperdriveCoins as number) + (frenzyCoins as number) + (coinHeavenCoins as number);
  if (Math.abs(bucketSum - totalCoins) > 0.11) return { error: "Coin breakdown does not match the run total." };
  if (totalCoins > tiles * 20 + elapsed * 8 + 30) return { error: "Run coin total exceeds the allowed rate." };

  if (boosts > Math.floor(elapsed / 7 + 2) || jumps > tiles * 4 + 10) {
    return { error: "Run activity exceeds the allowed rate." };
  }
  // Speed progression is server-versioned on the run ticket. Existing, still-
  // pending tickets retain the old 10-tile cadence so their already-earned runs
  // can sync; tickets issued after the migration use the intended 20-tile cadence.
  const speedMilestoneTiles = ticket?.speed_milestone_tiles === 10 ? 10 : 20;
  const speedIncrement = ({ easy: 1, medium: 2, hard: 3 } as Record<string, number>)[run.difficulty];
  const speedMilestonesReached = Math.floor(tilesPassed / speedMilestoneTiles);
  const speedBeforeCap = 15 + speedMilestonesReached * speedIncrement;
  const maxAllowedSpeed = Math.min(100, speedBeforeCap);
  const speedTolerance = 1;
  const acceptedMaxSpeed = maxAllowedSpeed + speedTolerance;

  if (maxSpeed > acceptedMaxSpeed) {
    return { error: "Run speed is inconsistent with its progression." };
  }

  return {
    run: {
      ...run,
      elapsed,
      score,
      tilesLanded: tiles,
      totalCoins,
      skipXp: derivedSkipXP,
      boostsUsed: boosts,
      jumpsUsed: jumps,
      maxSpeed,
      powerupsCollected,
      coinsCollected: totalCoins,
      coinsFromCoinHeaven: coinHeavenCoins,
      serverScoreEventValidation: scoreEventValidation,
      serverScoreValidation: scoreValidation,
    },
  };
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
  const versionBlock = await enforceClientBuild(req);
  if (versionBlock) return versionBlock;
  if (!(await enforceIpLimit(req, "save-rewards-edge-ip", 120, 60))) {
    return errorResponse(req, "Too many requests from this network. Please slow down.", 429);
  }

  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "save-rewards", 45, 120, 3600)) ||
      !(await enforceUserLimit(req, auth.username, "save-rewards-burst", 8, 25, 60))) {
    return errorResponse(req, "Too many reward submissions. Please try again later.", 429);
  }

  const parsed = await readJson(req, 1024 * 1024);
  if (parsed.error) return errorResponse(req, parsed.error, 400);
  const runs = parsed.data.runs;
  if (!Array.isArray(runs) || runs.length < 1 || runs.length > 20) {
    return errorResponse(req, "Submit between 1 and 20 completed runs at a time.", 400);
  }

  try {
    const runIds = runs.map((run: any) => run?.runId);
    if (runIds.some((id: any) => typeof id !== "string") || new Set(runIds).size !== runIds.length) {
      return errorResponse(req, "Run IDs are invalid or duplicated.", 400);
    }

    const { data: userRow, error: userErr } = await supabase
      .from("player_data")
      .select("save_data, last_run_id, updated_at")
      .eq("username", auth.username)
      .single();
    if (userErr || !userRow) {
      return jsonResponse(req, { ok: false, error: "Account not found." }, 404);
    }

    const { data: processedRows, error: processedErr } = await supabase
      .from("player_processed_runs")
      .select("run_id")
      .eq("username", auth.username)
      .in("run_id", runIds);
    if (processedErr) return jsonResponse(req, { ok: false, error: "Could not verify run history." }, 500);
    const alreadyProcessed = new Set((processedRows || []).map((row: any) => row.run_id));
    const unprocessedRaw = runs.filter((run: any) => !alreadyProcessed.has(run.runId));
    if (!unprocessedRaw.length) return jsonResponse(req, { ok: false, error: "All runs already processed." });

    const unprocessedIds = unprocessedRaw.map((run: any) => run.runId);
    const { data: tickets, error: ticketErr } = await supabase
      .from("player_run_tickets")
      .select("run_id, difficulty, started_at, expires_at, consumed_at, speed_milestone_tiles")
      .eq("username", auth.username)
      .in("run_id", unprocessedIds)
      .is("consumed_at", null)
      .gt("expires_at", new Date().toISOString());
    if (ticketErr) {
      return jsonResponse(req, { ok: false, error: "Could not verify run tickets." }, 500);
    }
    const ticketMap = new Map((tickets || []).map((ticket: any) => [ticket.run_id, ticket]));

    const unprocessedRuns: any[] = [];
    for (const rawRun of unprocessedRaw) {
      const checked = validateRun(rawRun, ticketMap.get(rawRun.runId));
      if (checked.error) {
        return jsonResponse(req, {
          ok: false,
          error: checked.error,
          ...(checked.diagnosticVersion ? { diagnosticVersion: checked.diagnosticVersion } : {}),
          ...(checked.debug ? { serverDebug: checked.debug } : {}),
        }, 400);
      }
      unprocessedRuns.push(checked.run);
    }

    // Persist the server-validated facts for each ticket before committing rewards.
    // Leaderboard submission later reads these server-side values, never a new score
    // supplied by the browser. If the reward transaction conflicts, no processed-run
    // ledger row exists, so leaderboard-submit will reject the provisional record.
    const validatedRows = unprocessedRuns.map((run: any) => ({
      run_id: run.runId, username: auth.username, difficulty: run.difficulty,
      score: run.score, elapsed: run.elapsed, coins_collected: run.totalCoins,
      tiles_landed: run.tilesLanded, boosts_used: run.boostsUsed,
      jumps_used: run.jumpsUsed, powerups_collected: run.powerupsCollected,
      validation_facts: makeValidationFacts(run, ticketMap.get(run.runId)),
    }));
    const { error: validatedRunError } = await supabase.from("player_validated_runs")
      .upsert(validatedRows, { onConflict: "run_id" });
    if (validatedRunError) {
      return jsonResponse(req, { ok: false, error: "Could not prepare leaderboard validation. Retry the run sync." }, 500);
    }

    const saveData = userRow.save_data && typeof userRow.save_data === "object" && !Array.isArray(userRow.save_data)
      ? userRow.save_data : {};

    const storedNumber = (value: unknown, min: number, max: number, fallback = 0) => {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };
    const storedInteger = (value: unknown, min: number, max: number, fallback = 0) =>
      Math.floor(storedNumber(value, min, max, fallback));

    // Clamp all legacy database values before using them. Earlier versions let
    // browser clients write these fields directly, so existing rows must not be
    // treated as inherently trustworthy just because they are already stored.
    let newCoins = storedNumber(saveData.coins, 0, 9_999_999);
    let newFragments = storedNumber(saveData.fragments, 0, 9_999_999);
    let newXP = storedNumber(saveData.xp, 0, XP_PER_LEVEL - 1);
    let newLevel = storedInteger(saveData.level, 1, 9_999, 1);
    let newTotalRuns = storedInteger(saveData.totalRuns, 0, 1_000_000_000);
    let newTotalTiles = storedInteger(saveData.totalTiles, 0, 1_000_000_000_000);
    let newHighScore = storedInteger(saveData.highScore, 0, 500_000);
    const oldHighScores = saveData.highScores && typeof saveData.highScores === "object" && !Array.isArray(saveData.highScores)
      ? saveData.highScores : {};
    let newHighScores = {
      easy: storedInteger(oldHighScores.easy, 0, 500_000),
      medium: storedInteger(oldHighScores.medium, 0, 500_000),
      hard: storedInteger(oldHighScores.hard, 0, 500_000),
    };
    const oldStats = saveData.stats && typeof saveData.stats === "object" && !Array.isArray(saveData.stats)
      ? saveData.stats : {};
    let newStats = {
      totalPowerups: storedInteger(oldStats.totalPowerups, 0, 1_000_000_000),
      lifetimeCoins: storedNumber(oldStats.lifetimeCoins, 0, 1_000_000_000_000),
      totalBoosts: storedInteger(oldStats.totalBoosts, 0, 1_000_000_000),
      totalJumps: storedInteger(oldStats.totalJumps, 0, 1_000_000_000),
      maxSpeed: storedNumber(oldStats.maxSpeed, 0, 100),
    };
    let quests = saveData.quests;
    let bpClaimed: number[] = Array.isArray(saveData.bpClaimed)
      ? [...new Set((saveData.bpClaimed as unknown[])
          .map((value) => Number(value))
          .filter((value): value is number => Number.isInteger(value) && value >= 1 && value <= TOTAL_BP_LEVELS))]
      : [];
    let ownedBalls = uniqueStrings(saveData.ownedBalls);
    let ownedTileBundles = uniqueStrings(saveData.ownedTileBundles);
    let ownedSongs = uniqueStrings(saveData.ownedSongs);
    let ownedBadges = uniqueStrings(saveData.ownedBadges);
    let unlockedBadges = uniqueStrings(saveData.unlockedBadges);
    let coinlessHighScoreEasy = storedInteger(saveData.coinlessHighScoreEasy, 0, 500_000);
    let lastRunId: string | null = userRow.last_run_id;

    const grantedThisRun: any[] = [];
    const questsCompletedThisRun: string[] = [];
    function grantBadge(id: string) {
      if (!unlockedBadges.includes(id)) unlockedBadges.push(id);
      if (!ownedBadges.includes(id)) ownedBadges.push(id);
    }

    const battlepass = await getBattlepass();
    const serverQuestDayKey = String(getPeriodSeed());

    for (const run of unprocessedRuns) {
      const { difficulty, tilesLanded, score, powerups, totalCoins, skipXp, boostsUsed, jumpsUsed } = run;
      if (!["easy", "medium", "hard"].includes(difficulty)) return errorResponse(req, "Invalid difficulty.", 400);

      // All numeric rewards are bounded against the duration of a server-issued
      // ticket. Client-provided special badge IDs and quest dates are ignored.
      newCoins = Math.min(9_999_999, newCoins + totalCoins);
      newXP += Math.floor((score / 10) * XP_MULT[difficulty] + skipXp * XP_MULT[difficulty] + powerups.length * 50 * XP_MULT[difficulty]);
      newTotalRuns = Math.min(1_000_000_000, newTotalRuns + 1);
      newTotalTiles = Math.min(1_000_000_000_000, newTotalTiles + tilesLanded);
      newHighScore = Math.max(newHighScore, score);
      newHighScores = { ...newHighScores, [difficulty]: Math.max(Number(newHighScores[difficulty]) || 0, score) };
      newStats = {
        ...newStats,
        lifetimeCoins: Math.min(1_000_000_000_000, (Number(newStats.lifetimeCoins) || 0) + totalCoins),
        totalPowerups: Math.min(1_000_000_000, (Number(newStats.totalPowerups) || 0) + powerups.length),
        totalBoosts: Math.min(1_000_000_000, (Number(newStats.totalBoosts) || 0) + boostsUsed),
        totalJumps: Math.min(1_000_000_000, (Number(newStats.totalJumps) || 0) + jumpsUsed),
        maxSpeed: Math.max(Number(newStats.maxSpeed) || 15, Number(run.maxSpeed) || 15),
      };

      if (!quests || quests.dayKey !== serverQuestDayKey) {
        quests = makeQuestState(null, serverQuestDayKey);
      } else {
        quests = makeQuestState(quests, serverQuestDayKey);
      }

      let questXpEarned = 0;
      quests.list = quests.list.map((q: any) => {
        if (q.completed) return q;
        let progress = q.progress;
        if (q.type === "score") progress = Math.min(q.target, Math.max(q.progress, score));
        if (q.type === "powerups") progress = Math.min(q.target, q.progress + powerups.length);
        if (q.type === "coins") progress = Math.min(q.target, q.progress + totalCoins);
        if (progress >= q.target) {
          questXpEarned += q.xpReward;
          questsCompletedThisRun.push(q.id);
          return { ...q, progress: q.target, completed: true, xpClaimed: true };
        }
        return { ...q, progress };
      });
      newXP += questXpEarned;

      while (newXP >= XP_PER_LEVEL) {
        newXP -= XP_PER_LEVEL;
        newLevel = Math.min(9_999, newLevel + 1);
      }

      const bpLevelNow = Math.min(TOTAL_BP_LEVELS, newLevel);
      for (let lvl = 1; lvl <= bpLevelNow; lvl++) {
        if (bpClaimed.includes(lvl)) continue;
        const rewards = battlepass.levels[String(lvl)] || [];
        for (const reward of rewards) {
          if (reward.type === "coins") newCoins = Math.min(9_999_999, newCoins + reward.amount);
          else if (reward.type === "fragments") newFragments = Math.min(9_999_999, newFragments + reward.amount);
          else if (reward.type === "ball_skin" && !ownedBalls.includes(reward.itemId)) ownedBalls.push(reward.itemId);
          else if (reward.type === "tile_bundle" && !ownedTileBundles.includes(reward.itemId)) ownedTileBundles.push(reward.itemId);
          else if (reward.type === "menu_song" && !ownedSongs.includes(reward.itemId)) ownedSongs.push(reward.itemId);
          else if (reward.type === "badge") grantBadge(reward.itemId);
          else if (reward.type === "ball_skin_badge") {
            if (!ownedBalls.includes(reward.itemId)) ownedBalls.push(reward.itemId);
            grantBadge(reward.badgeId);
          }
          grantedThisRun.push({ ...reward, source: "battlepass", level: lvl });
        }
        bpClaimed.push(lvl);
      }

      for (const badge of STAT_BADGES) {
        const statValue = Number((newStats as any)[badge.statKey]) || 0;
        if (statValue >= badge.threshold && !unlockedBadges.includes(badge.id)) {
          grantBadge(badge.id);
          grantedThisRun.push({ type: "badge", itemId: badge.id, source: "achievement" });
        }
      }
      for (const badge of SCORE_BADGES[difficulty] || []) {
        if (newHighScores[difficulty] >= badge.threshold && !unlockedBadges.includes(badge.id)) {
          grantBadge(badge.id);
          grantedThisRun.push({ type: "badge", itemId: badge.id, source: "achievement" });
        }
      }
      if (difficulty === "easy" && totalCoins === 0) {
        coinlessHighScoreEasy = Math.max(coinlessHighScoreEasy, score);
        for (const badge of COINLESS_BADGES) {
          if (score >= badge.threshold && !unlockedBadges.includes(badge.id)) {
            grantBadge(badge.id);
            grantedThisRun.push({ type: "badge", itemId: badge.id, source: "achievement" });
          }
        }
      }

      lastRunId = run.runId;
    }

    const newBpLevel = Math.min(TOTAL_BP_LEVELS, newLevel);
    const newSaveData = {
      ...saveData,
      coins: newCoins,
      fragments: newFragments,
      xp: newXP,
      level: newLevel,
      totalRuns: newTotalRuns,
      totalTiles: newTotalTiles,
      highScore: newHighScore,
      highScores: newHighScores,
      coinlessHighScoreEasy,
      stats: newStats,
      quests,
      bpLevel: newBpLevel,
      bpClaimed,
      ownedBalls,
      ownedTileBundles,
      ownedSongs,
      ownedBadges,
      unlockedBadges,
    };

    const { data: commit, error: commitError } = await supabase.rpc("voidhop_commit_rewards", {
      p_username: auth.username,
      p_expected_updated_at: userRow.updated_at,
      p_new_save_data: newSaveData,
      p_run_ids: unprocessedRuns.map((run: any) => run.runId),
    });
    if (commitError) {
      return jsonResponse(req, { ok: false, error: "Could not commit rewards. Your runs remain queued." }, 500);
    }
    if (!commit?.ok) {
      if (commit.reason === "already_processed") return jsonResponse(req, { ok: false, error: "All runs already processed." });
      if (commit.reason === "conflict") return jsonResponse(req, { ok: false, error: "Your save changed during this request. Retry the save." }, 409);
      if (commit.reason === "invalid_ticket") return jsonResponse(req, { ok: false, error: "One or more run tickets are expired or already used." }, 409);
      return jsonResponse(req, { ok: false, error: "Reward transaction was rejected." }, 400);
    }

    return jsonResponse(req, {
      ok: true,
      coins: newCoins,
      fragments: newFragments,
      xp: newXP,
      level: newLevel,
      totalRuns: newTotalRuns,
      totalTiles: newTotalTiles,
      highScore: newHighScore,
      highScores: newHighScores,
      coinlessHighScoreEasy,
      stats: newStats,
      quests,
      questsCompletedThisRun,
      bpLevel: newBpLevel,
      bpClaimed,
      ownedBalls,
      ownedTileBundles,
      ownedSongs,
      ownedBadges,
      unlockedBadges,
      grantedThisRun,
    });
  } catch (error) {
    console.error("save-rewards unexpected error:", error instanceof Error ? error.message : "Unknown error");
    return jsonResponse(req, { ok: false, error: "Server error. Please try again." }, 500);
  }
});
