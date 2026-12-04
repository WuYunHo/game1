/** Static early-combat level: crates + generated gate/enemy curves driven by BATTLE_CONFIG. */
import {
    BATTLE_CONFIG, resolveEnemyDef, resolveGateDef,
    type EnemyKind, type GateDef, type GateDefId, type GatePairRule, type WeaponCrateDefId,
} from './ZombieGateConfig';

export type { EnemyKind };

export type GateRowBlocker = {
    lane: number;
    kind: EnemyKind;
    touchCost?: number;
};

export type GateRowBlueprint = {
    row: number;
    /** The two door defs. Placement lanes are separate. */
    left: GateDefId;
    right: GateDefId;
    /** Exactly two distinct lanes in 0..2. The missing lane is empty unless `blocker` is set. */
    lanes: [number, number];
    /** Whether the row's gates can be upgraded by shooting (defaults to BATTLE_CONFIG.gates.shootable.enabled). */
    shootable?: boolean;
    /** Optional lane-locked strong monster guarding the 3rd lane on forced-choice rows. */
    blocker?: GateRowBlocker;
};

export type WeaponCrateBlueprint = {
    row: number;
    /** Width is always 1 lane. */
    lane: number;
    crate: WeaponCrateDefId;
    guardKind?: EnemyKind;
    guardLeadRows?: number;
};

export type EnemySpawn = {
    lane: number;
    kind: EnemyKind;
    /** Row offset for staggered stacks (fractions of a row). */
    dy?: number;
    /** Sub-lane visual offset in lane widths (−0.4…0.4). */
    dx?: number;
};

export type EnemyRowBlueprint = { row: number; spawns: EnemySpawn[] };

/**
 * Runway before the first door/pack (kept short so opening targets are immediately visible).
 */
export const LEVEL_LEAD_IN = BATTLE_CONFIG.pacing.leadIn;

/** Shared stage pressure (enemies + gates), sourced from BATTLE_CONFIG. */
export const ENEMY_GEN = Object.freeze({
    /** 0.7 easy · 1.0 normal · 1.3 hard */
    difficulty: BATTLE_CONFIG.enemies.difficulty,
    /** Combat stretch after lead-in (world rows). */
    combatLength: BATTLE_CONFIG.enemies.combatLength,
    /** Base gap between packs (early game stretches this). */
    rowStep: BATTLE_CONFIG.enemies.rowStep,
    seed: BATTLE_CONFIG.enemies.seed,
    gateSeed: BATTLE_CONFIG.enemies.gateSeed,
    /** Assumed opening squad size when validating gate survival. */
    startUnits: BATTLE_CONFIG.enemies.startUnits,
});

export type EnemyGenOpts = {
    difficulty?: number;
    seed?: number;
    combatLength?: number;
    tankWeightMul?: number;
    rusherWeightMul?: number;
    spitterWeightMul?: number;
    eliteStamps?: readonly number[];
};

export type GateGenOpts = {
    difficulty?: number;
    seed?: number;
    combatLength?: number;
    startUnits?: number;
};

function clamp01(t: number): number {
    return Math.max(0, Math.min(1, t));
}

function smoothstep(t: number): number {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
}

/** Deterministic 0..1 RNG (mulberry32). */
export function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Expected enemies in one pack at progress t.
 * Warm-up is sparse; wave peaks + breathers create ebb and flow; final climax surges upward.
 */
export function densityAt(t: number, difficulty: number = ENEMY_GEN.difficulty): number {
    const cfg = BATTLE_CONFIG.enemies;
    const tt = clamp01(t);
    const warm = smoothstep((tt - cfg.densityWarmStart) / cfg.densityWarmSpan);
    const rise = smoothstep(tt / cfg.densityRiseSpan);
    const base = cfg.densityMinPeak + rise * cfg.densityPeakSpan;
    const taper = tt > cfg.densityTaperStart && cfg.densityTaperDrop > 0
        ? 1 - ((tt - cfg.densityTaperStart) / Math.max(0.01, 1 - cfg.densityTaperStart)) * cfg.densityTaperDrop
        : 1;
    const earlyMul = cfg.densityEarlyFloor + (1 - cfg.densityEarlyFloor) * warm;

    let waveMul = 1;
    for (const peak of cfg.peaks) {
        const dist = (tt - peak.center) / Math.max(0.02, peak.width);
        waveMul += peak.boost * Math.exp(-(dist * dist));
    }
    for (const breather of cfg.breathers) {
        if (tt >= breather.start && tt <= breather.end) {
            waveMul *= breather.mul;
        }
    }

    return Math.max(0, base * earlyMul * taper * waveMul * difficulty);
}

export function tankChanceAt(t: number, difficulty: number = ENEMY_GEN.difficulty): number {
    const cfg = BATTLE_CONFIG.enemies;
    if (t < cfg.tankUnlockProgress) return 0;
    return Math.min(cfg.tankChanceCap, (cfg.tankChanceBase + t * cfg.tankChanceSlope) * difficulty);
}

export function rusherChanceAt(t: number, difficulty: number = ENEMY_GEN.difficulty): number {
    const cfg = BATTLE_CONFIG.enemies;
    if (t < cfg.rusherUnlockProgress) return 0;
    return Math.min(cfg.rusherChanceCap, (cfg.rusherChanceBase + t * cfg.rusherChanceSlope) * difficulty);
}

export function spitterChanceAt(t: number, difficulty: number = ENEMY_GEN.difficulty): number {
    const cfg = BATTLE_CONFIG.enemies;
    if (t < cfg.spitterUnlockProgress) return 0;
    return Math.min(cfg.spitterChanceCap, (cfg.spitterChanceBase + t * cfg.spitterChanceSlope) * difficulty);
}

function shuffleInPlace<T>(arr: T[], rand: () => number): void {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
}

function buildPack(
    count: number,
    t: number,
    difficulty: number,
    rand: () => number,
    weights?: { tankWeightMul?: number; rusherWeightMul?: number; spitterWeightMul?: number },
): EnemySpawn[] {
    const cfg = BATTLE_CONFIG.enemies;
    const n = Math.max(0, Math.min(cfg.maxPack, count));
    if (n <= 0) return [];

    const laneOrder = [0, 1, 2];
    shuffleInPlace(laneOrder, rand);
    const laneCounts: number[] = [0, 0, 0];
    const spawns: EnemySpawn[] = [];
    let tanks = 0;
    let rushers = 0;
    let spitters = 0;
    const maxTanks = t < cfg.maxTanksEarlyProgress ? cfg.maxTanksEarly : cfg.maxTanksLate;
    const tankChance = Math.min(0.55, tankChanceAt(t, difficulty) * (weights?.tankWeightMul ?? 1));
    const spitterChance = Math.min(0.50, spitterChanceAt(t, difficulty) * (weights?.spitterWeightMul ?? 1));
    const rusherChance = Math.min(0.52, rusherChanceAt(t, difficulty) * (weights?.rusherWeightMul ?? 1));

    for (let i = 0; i < n; i++) {
        // Prefer emptiest lane so early packs spread; late packs may stack.
        let lane = 0;
        if (i < 3 && rand() < 0.7) {
            lane = laneOrder[i];
        } else {
            lane = 0;
            for (let L = 1; L < 3; L++) {
                if (laneCounts[L] < laneCounts[lane]) lane = L;
            }
            if (rand() < 0.35) lane = laneOrder[i % 3];
        }
        const stack = laneCounts[lane];
        laneCounts[lane] += 1;

        let kind: EnemyKind = 'normal';
        if (stack === 0 && tanks < maxTanks && rand() < tankChance) {
            kind = 'tank';
            tanks += 1;
        } else if (spitters < 2 && rand() < spitterChance) {
            kind = 'spitter';
            spitters += 1;
        } else if (rushers < 3 && rand() < rusherChance) {
            kind = 'rusher';
            rushers += 1;
        }

        const spawn: EnemySpawn = { lane, kind };
        if (stack > 0) {
            const tier = Math.ceil(stack / 2);
            spawn.dy = (stack % 2 === 0 ? 1 : -1) * (0.22 + (tier - 1) * 0.34 + rand() * 0.14);
            spawn.dx = (rand() - 0.5) * 0.42;
        } else if (rand() < 0.25) {
            spawn.dx = (rand() - 0.5) * 0.16;
        }
        spawns.push(spawn);
    }
    return spawns;
}

/** Build the fly-mouse timeline from a difficulty curve + wave peaks + elite vanguards. */
export function generateEnemyRows(opts: EnemyGenOpts = {}): EnemyRowBlueprint[] {
    const cfg = BATTLE_CONFIG.enemies;
    const difficulty = opts.difficulty ?? cfg.difficulty;
    const length = opts.combatLength ?? cfg.combatLength;
    const rand = makeRng(opts.seed ?? cfg.seed);
    const rows: EnemyRowBlueprint[] = [];

    let row = cfg.firstEnemyOffset; // local offset; LEVEL_LEAD_IN applied in buildLevel
    while (row <= length) {
        const t = row / length;
        const budget = densityAt(t, difficulty);
        let count = Math.floor(budget);
        if (rand() < budget - count) count += 1;
        // Guarantee an opening vanguard pack so random/daily seeds never skip the first encounter.
        if (rows.length === 0 && count === 0 && difficulty > 0) count = 1;
        // Opening packs: hard cap so the first screen stays readable.
        if (t < cfg.earlyCapProgress1) count = Math.min(count, Math.max(1, Math.round(cfg.earlyCapBase1 * difficulty)));
        else if (t < cfg.earlyCapProgress2) count = Math.min(count, Math.max(2, Math.round(cfg.earlyCapBase2 * difficulty)));

        if (count > 0) {
            rows.push({
                row: Math.round(row * 10) / 10,
                spawns: buildPack(count, t, difficulty, rand, opts),
            });
        }

        const earlyGap = t < cfg.earlyGapThreshold1
            ? cfg.earlyGapMul1
            : t < cfg.earlyGapThreshold2 ? cfg.earlyGapMul2 : 1;
        const climaxMul = t >= cfg.climaxStart ? cfg.climaxGapMul : 1;
        const step = cfg.rowStep * (cfg.stepJitterMin + rand() * cfg.stepJitterSpan) * earlyGap * climaxMul;
        row += step;
    }

    // Centerpiece elite vanguards with full escort formations.
    const eliteStamps = opts.eliteStamps && opts.eliteStamps.length > 0 ? opts.eliteStamps : cfg.eliteStamps;
    for (let i = 0; i < eliteStamps.length; i++) {
        const stamp = eliteStamps[i];
        const eliteRow = Math.round(stamp * length * 10) / 10;
        const lane = Math.floor(rand() * 3);
        const spawns: EnemySpawn[] = [{ lane, kind: 'elite' }];
        const flankLane = (lane + (rand() < 0.5 ? 1 : 2)) % 3;
        const thirdLane = [0, 1, 2].find(L => L !== lane && L !== flankLane) ?? 0;
        spawns.push({ lane: flankLane, kind: 'rusher', dy: 0.25 });
        spawns.push({ lane: thirdLane, kind: 'spitter', dy: -0.25 });
        if (stamp >= cfg.climaxStart || difficulty >= 1.2) {
            spawns.push({ lane, kind: 'tank', dy: -0.45 });
        }
        rows.push({ row: eliteRow, spawns });
    }

    rows.sort((a, b) => a.row - b.row);
    return rows;
}

/** Lightweight plan metrics for tuning / tests. */
export function evaluateEnemyPlan(rows: EnemyRowBlueprint[], combatLength = ENEMY_GEN.combatLength) {
    const total = rows.reduce((n, r) => n + r.spawns.length, 0);
    const tanks = rows.reduce((n, r) => n + r.spawns.filter(s => s.kind === 'tank').length, 0);
    const early = rows
        .filter(r => r.row / combatLength < 0.25)
        .reduce((n, r) => n + r.spawns.length, 0);
    const late = rows
        .filter(r => r.row / combatLength >= 0.55)
        .reduce((n, r) => n + r.spawns.length, 0);
    const maxPack = rows.reduce((m, r) => Math.max(m, r.spawns.length), 0);
    return { total, tanks, early, late, maxPack, packs: rows.length };
}

function applyGateToUnits(units: number, def: GateDef): number {
    if (def.kind === 'add') return units + def.value;
    if (def.kind === 'sub') return Math.max(0, units - def.value);
    if (def.kind === 'mul') return Math.floor(units * def.value);
    return Math.max(0, Math.floor(units / Math.max(1, def.value)));
}

function bestUnitsAfter(
    units: number,
    left: GateDefId,
    right: GateDefId,
    blocker?: Pick<GateRowBlocker, 'kind' | 'touchCost'>,
): number {
    const a = applyGateToUnits(units, resolveGateDef(left));
    const b = applyGateToUnits(units, resolveGateDef(right));
    if (!blocker) return Math.max(a, b);
    const cost = blocker.touchCost ?? resolveEnemyDef(blocker.kind).attackPower;
    const c = Math.max(0, units - cost);
    return Math.max(a, b, c);
}

function assignGateLanes(rand: () => number): [number, number] {
    const empty = Math.floor(rand() * 3);
    const open = [0, 1, 2].filter(lane => lane !== empty);
    return rand() < 0.5 ? [open[0], open[1]] : [open[1], open[0]];
}

function swapSides(left: GateDefId, right: GateDefId, rand: () => number): { left: GateDefId; right: GateDefId } {
    return rand() < 0.5 ? { left, right } : { left: right, right: left };
}

function matchesGateRule(
    rule: GatePairRule,
    index: number,
    t: number,
    difficulty: number,
    units: number,
): boolean {
    if (rule.firstRowOnly && index !== 0) return false;
    if (rule.minProgress !== undefined && t < rule.minProgress) return false;
    if (rule.maxProgress !== undefined && t >= rule.maxProgress) return false;
    if (rule.maxUnits !== undefined && units > rule.maxUnits) return false;
    if (rule.minUnits !== undefined && units < rule.minUnits) return false;
    if (rule.minDifficulty !== undefined && difficulty < rule.minDifficulty) return false;
    return true;
}

/**
 * Pick a left/right pair (plus optional 3rd-lane blocker on forced-choice rows)
 * that never soft-locks a careful player, driven by BATTLE_CONFIG.gates.pairRules.
 */
function pickGatePair(
    index: number,
    t: number,
    difficulty: number,
    units: number,
    rand: () => number,
): {
    left: GateDefId;
    right: GateDefId;
    forcedChoice: boolean;
    blockerKind?: EnemyKind;
    blockerTouchCost?: number;
    shootable?: boolean;
} {
    const gateCfg = BATTLE_CONFIG.gates;
    const matched = gateCfg.pairRules.find(rule => matchesGateRule(rule, index, t, difficulty, units));
    const chosenPair = matched ? matched.pair : gateCfg.fallbackPair;
    let { left, right } = swapSides(chosenPair[0], chosenPair[1], rand);
    const forcedChoice = Boolean(matched?.forcedChoice);
    const blockerMeta = forcedChoice
        ? { kind: matched?.blockerKind ?? ('guardian' as EnemyKind), touchCost: matched?.blockerTouchCost }
        : undefined;

    // Safety net: if all available lanes (including any 3rd-lane blocker) would wipe the squad, force a growth door.
    if (bestUnitsAfter(units, left, right, blockerMeta) < 1) {
        ({ left, right } = swapSides('add1', units <= 2 ? 'sub1' : 'sub2', rand));
        return { left, right, forcedChoice: false };
    }
    return {
        left,
        right,
        forcedChoice,
        blockerKind: blockerMeta?.kind,
        blockerTouchCost: blockerMeta?.touchCost,
        shootable: matched?.shootable,
    };
}

/** Build gate rows from the same difficulty timeline as enemies. */
export function generateGateRows(opts: GateGenOpts = {}): GateRowBlueprint[] {
    const difficulty = opts.difficulty ?? ENEMY_GEN.difficulty;
    const length = opts.combatLength ?? ENEMY_GEN.combatLength;
    const rand = makeRng(opts.seed ?? ENEMY_GEN.gateSeed);
    let units = Math.max(1, opts.startUnits ?? ENEMY_GEN.startUnits);

    const stamps = BATTLE_CONFIG.gates.stamps;
    const rows: GateRowBlueprint[] = [];
    for (let i = 0; i < stamps.length; i++) {
        const t = stamps[i];
        const row = Math.round(t * length * 10) / 10;
        const picked = pickGatePair(i, t, difficulty, units, rand);
        const lanes = assignGateLanes(rand);
        const missingLane = [0, 1, 2].find(l => l !== lanes[0] && l !== lanes[1]) ?? 2;
        const blocker: GateRowBlocker | undefined = picked.forcedChoice && picked.blockerKind
            ? { lane: missingLane, kind: picked.blockerKind, touchCost: picked.blockerTouchCost }
            : undefined;
        const bp: GateRowBlueprint = {
            row,
            left: picked.left,
            right: picked.right,
            lanes,
            ...(picked.shootable !== undefined ? { shootable: picked.shootable } : {}),
            ...(blocker ? { blocker } : {}),
        };
        rows.push(bp);
        units = bestUnitsAfter(units, picked.left, picked.right, blocker);
    }
    return rows;
}

export function evaluateGatePlan(
    rows: GateRowBlueprint[],
    startUnits = ENEMY_GEN.startUnits,
) {
    let units: number = startUnits;
    let minUnits = units;
    let doubleBad = 0;
    let forcedChoiceRows = 0;
    let growthDoors: number = 0;
    for (const row of rows) {
        const L = resolveGateDef(row.left);
        const R = resolveGateDef(row.right);
        if (!L.good && !R.good) doubleBad += 1;
        if (row.blocker && !L.good && !R.good) forcedChoiceRows += 1;
        if (L.good) growthDoors += 1;
        if (R.good) growthDoors += 1;
        units = bestUnitsAfter(units, row.left, row.right, row.blocker);
        minUnits = Math.min(minUnits, units);
    }
    return { finalUnits: units, minUnits, doubleBad, forcedChoiceRows, growthDoors, gates: rows.length };
}

/**
 * Build weapon crate rows along the active combat length from BATTLE_CONFIG.weaponCrates.
 * Mid/late crates prefer lanes opposing the nearest good gate to create risk/reward trade-offs.
 */
export function generateWeaponCrateRows(opts: { combatLength?: number; gateRows?: GateRowBlueprint[] } = {}): WeaponCrateBlueprint[] {
    const length = opts.combatLength ?? ENEMY_GEN.combatLength;
    const gateRows = opts.gateRows ?? [];
    return BATTLE_CONFIG.weaponCrates.map(spec => {
        const row = Math.round(spec.progress * length * 10) / 10;
        let lane = ((spec.lane % 3) + 3) % 3;
        if (spec.preferOppositeGoodGate && gateRows.length > 0) {
            let nearest: GateRowBlueprint | null = null;
            let bestDist = Infinity;
            const maxGateDist = Math.max(1, length) * 0.10;
            for (const g of gateRows) {
                const d = Math.abs(g.row - row);
                if (d < bestDist && d <= maxGateDist) {
                    bestDist = d;
                    nearest = g;
                }
            }
            if (nearest) {
                const leftGood = resolveGateDef(nearest.left).good;
                const rightGood = resolveGateDef(nearest.right).good;
                const goodLane = leftGood ? nearest.lanes[0] : (rightGood ? nearest.lanes[1] : -1);
                if (goodLane === lane) {
                    const alt = [0, 1, 2].find(L => L !== goodLane);
                    if (alt !== undefined) lane = alt;
                }
            }
        }
        return {
            row,
            lane,
            crate: spec.crate,
            guardKind: spec.guardKind,
            guardLeadRows: spec.guardLeadRows,
        };
    });
}

/**
 * Default crate layout (generated from BATTLE_CONFIG for backward compatibility).
 */
export const LEVEL_1: {
    weaponCrates: WeaponCrateBlueprint[];
} = {
    weaponCrates: generateWeaponCrateRows(),
};
