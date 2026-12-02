/**
 * Authoring tables & unified battle config for gates, weapons/crates, monsters, and pacing.
 * Levels & model reference entries here instead of scattering magic numbers across files.
 */

export type GateKind = 'add' | 'sub' | 'mul' | 'div';

export type GateDef = {
    id: string;
    kind: GateKind;
    value: number;
    /** Short brick label. */
    label: string;
    /** True = growth / False = penalty (drives color). */
    good: boolean;
};

/** Reusable gate catalog — add rows here when introducing new door types. */
export const GATE_DEFS: Record<string, GateDef> = Object.freeze({
    add1: { id: 'add1', kind: 'add', value: 1, label: '+1', good: true },
    add2: { id: 'add2', kind: 'add', value: 2, label: '+2', good: true },
    add3: { id: 'add3', kind: 'add', value: 3, label: '+3', good: true },
    add4: { id: 'add4', kind: 'add', value: 4, label: '+4', good: true },
    add5: { id: 'add5', kind: 'add', value: 5, label: '+5', good: true },
    sub1: { id: 'sub1', kind: 'sub', value: 1, label: '−1', good: false },
    sub2: { id: 'sub2', kind: 'sub', value: 2, label: '−2', good: false },
    sub3: { id: 'sub3', kind: 'sub', value: 3, label: '−3', good: false },
    sub5: { id: 'sub5', kind: 'sub', value: 5, label: '−5', good: false },
    mul2: { id: 'mul2', kind: 'mul', value: 2, label: '×2', good: true },
    div2: { id: 'div2', kind: 'div', value: 2, label: '÷2', good: false },
});

export type GateDefId = keyof typeof GATE_DEFS;

export function resolveGateDef(id: string): GateDef {
    const def = GATE_DEFS[id];
    if (!def) throw new Error(`Unknown gate def id: ${id}`);
    return def;
}

export type WeaponDef = {
    tier: number;
    name: string;
    damage: number;
    interval: number;
    pellets: number;
    color: string;
    beam: number;
};

/** Player weapon tiers (0..maxWeaponTier). */
export const WEAPON_DEFS: readonly WeaponDef[] = Object.freeze([
    Object.freeze({ tier: 0, name: '小水枪', damage: 1, interval: 0.36, pellets: 1, color: '#7fd0ff', beam: 2 }),
    Object.freeze({ tier: 1, name: '双喷', damage: 1, interval: 0.30, pellets: 2, color: '#ffe566', beam: 3 }),
    Object.freeze({ tier: 2, name: '强袭', damage: 1, interval: 0.24, pellets: 3, color: '#ff9a4d', beam: 5 }),
]);

export type WeaponCrateDef = {
    /** Weapon tier granted when the crate is destroyed (0..max). */
    tier: number;
    /** Hit points; player bullets chip this down. */
    hp: number;
};

/** Default weapon-crate template (width = 1 lane). */
export const WEAPON_CRATE_DEFAULT: WeaponCrateDef = Object.freeze({
    tier: 1,
    hp: 20,
});

export const WEAPON_CRATE_DEFS: Record<string, WeaponCrateDef> = Object.freeze({
    dual: { tier: 1, hp: 20 },
    assault: { tier: 2, hp: 32 },
});

export type WeaponCrateDefId = keyof typeof WEAPON_CRATE_DEFS;

export function resolveWeaponCrateDef(id: string): WeaponCrateDef {
    const def = WEAPON_CRATE_DEFS[id];
    if (!def) throw new Error(`Unknown weapon crate def id: ${id}`);
    return def;
}

export type EnemyKind = 'normal' | 'tank' | 'rusher' | 'spitter' | 'elite';
export type EnemyAttackMode = 'contact_chase' | 'contact_hold' | 'dash_charge' | 'ranged_spit';

export type EnemyDef = {
    kind: EnemyKind;
    name: string;
    /** 血量 */
    hp: number;
    /** 攻击方式 */
    attackMode: EnemyAttackMode;
    /** 攻击力（扣除小队人数） */
    attackPower: number;
    /** 兼容别名，等同于 attackPower */
    touchCost: number;
    /** 追击速度（行/秒） */
    speed: number;
    /** 冲锋速度（dash_charge 使用） */
    dashSpeed?: number;
    /** 冲锋前摇提示时长（秒） */
    chargeWindup?: number;
    /** 远程吐弹间隔（秒） */
    fireInterval?: number;
    /** 远程弹幕速度（行/秒） */
    projectileSpeed?: number;
    /** 远程弹幕颜色 */
    projectileColor?: string;
    /** 击破额外奖励人数 */
    killRewardUnits?: number;
    /** 击破增加大招充能 */
    waveChargeReward: number;
    /** 警戒距离（行） */
    aggroRange: number;
    /** 追击变道间隔（秒） */
    chaseLaneInterval: number;
    /** 击破得分 */
    score: number;
    /** 待机时是否蹦跳 */
    idleHop: boolean;
    /** 渲染色调 */
    tint: string;
    /** 3D 缩放 */
    scale: number;
};

/** Monster stats catalog (type, HP, attack mode, attack power, speed, aggro, score, visual). */
export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = Object.freeze({
    normal: Object.freeze({
        kind: 'normal',
        name: '飞飞鼠',
        hp: 1,
        attackMode: 'contact_chase',
        attackPower: 1,
        touchCost: 1,
        speed: 1.65,
        waveChargeReward: 1,
        aggroRange: 7.2,
        chaseLaneInterval: 0.55,
        score: 20,
        idleHop: true,
        tint: '#ffffff',
        scale: 1.0,
    }),
    tank: Object.freeze({
        kind: 'tank',
        name: '厚皮鼠',
        hp: 6,
        attackMode: 'contact_chase',
        attackPower: 3,
        touchCost: 3,
        speed: 1.20,
        waveChargeReward: 2,
        aggroRange: 7.4,
        chaseLaneInterval: 0.62,
        score: 40,
        idleHop: false,
        tint: '#c5d3e3',
        scale: 1.35,
    }),
    rusher: Object.freeze({
        kind: 'rusher',
        name: '红眼冲锋鼠',
        hp: 3,
        attackMode: 'dash_charge',
        attackPower: 2,
        touchCost: 2,
        speed: 1.55,
        dashSpeed: 5.4,
        chargeWindup: 0.72,
        waveChargeReward: 1,
        aggroRange: 8.6,
        chaseLaneInterval: 0.55,
        score: 35,
        idleHop: true,
        tint: '#ff6666',
        scale: 1.06,
    }),
    spitter: Object.freeze({
        kind: 'spitter',
        name: '酸液远程鼠',
        hp: 3,
        attackMode: 'ranged_spit',
        attackPower: 1,
        touchCost: 1,
        speed: 0.65,
        fireInterval: 1.85,
        projectileSpeed: 3.4,
        projectileColor: '#8ef056',
        waveChargeReward: 1,
        aggroRange: 9.0,
        chaseLaneInterval: 0.95,
        score: 35,
        idleHop: false,
        tint: '#8cf062',
        scale: 1.08,
    }),
    elite: Object.freeze({
        kind: 'elite',
        name: '深海鼠王',
        hp: 26,
        attackMode: 'contact_chase',
        attackPower: 4,
        touchCost: 4,
        speed: 1.20,
        killRewardUnits: 2,
        waveChargeReward: 4,
        aggroRange: 10.0,
        chaseLaneInterval: 0.68,
        score: 120,
        idleHop: false,
        tint: '#ffd65a',
        scale: 1.65,
    }),
});

export function resolveEnemyDef(kind: EnemyKind): EnemyDef {
    const def = ENEMY_DEFS[kind];
    if (!def) throw new Error(`Unknown enemy kind: ${kind}`);
    return def;
}

export type GatePairRule = {
    firstRowOnly?: boolean;
    maxProgress?: number;
    maxUnits?: number;
    minUnits?: number;
    minDifficulty?: number;
    pair: readonly [GateDefId, GateDefId];
};

export type ShootableGateConfig = {
    enabled: boolean;
    hitsPerStep: number;
    maxUpgrades: number;
    promoteToMulAt: number;
    maxSquadDamageScale: number;
};

export type GateWaveConfig = {
    /** Normalized progress positions (0..1) along combatLength. */
    stamps: readonly number[];
    /** First matching rule supplies the pair. */
    pairRules: readonly GatePairRule[];
    fallbackPair: readonly [GateDefId, GateDefId];
    shootable: ShootableGateConfig;
};

export type WeaponCrateSpawnRule = {
    /** Normalized progress (0..1) along combatLength. */
    progress: number;
    lane: number;
    crate: WeaponCrateDefId;
    preferOppositeGoodGate?: boolean;
    guardKind?: EnemyKind;
    guardLeadRows?: number;
};

export type WavePeak = {
    center: number;
    width: number;
    boost: number;
};

export type WaveBreather = {
    start: number;
    end: number;
    mul: number;
};

export type EnemyWaveConfig = {
    /** 0.7 easy · 1.0 normal · 1.3 hard */
    difficulty: number;
    /** Default combat stretch after lead-in (world rows). */
    combatLength: number;
    /** First enemy offset after lead-in (world rows). */
    firstEnemyOffset: number;
    /** Base gap between packs (world rows). */
    rowStep: number;
    stepJitterMin: number;
    stepJitterSpan: number;
    earlyGapThreshold1: number;
    earlyGapMul1: number;
    earlyGapThreshold2: number;
    earlyGapMul2: number;
    maxPack: number;
    earlyCapProgress1: number;
    earlyCapBase1: number;
    earlyCapProgress2: number;
    earlyCapBase2: number;
    densityWarmStart: number;
    densityWarmSpan: number;
    densityRiseSpan: number;
    densityMinPeak: number;
    densityPeakSpan: number;
    densityEarlyFloor: number;
    densityTaperStart: number;
    densityTaperDrop: number;
    peaks: readonly WavePeak[];
    breathers: readonly WaveBreather[];
    climaxStart: number;
    climaxGapMul: number;
    tankUnlockProgress: number;
    tankChanceBase: number;
    tankChanceSlope: number;
    tankChanceCap: number;
    maxTanksEarlyProgress: number;
    maxTanksEarly: number;
    maxTanksLate: number;
    rusherUnlockProgress: number;
    rusherChanceBase: number;
    rusherChanceSlope: number;
    rusherChanceCap: number;
    spitterUnlockProgress: number;
    spitterChanceBase: number;
    spitterChanceSlope: number;
    spitterChanceCap: number;
    eliteStamps: readonly number[];
    hpScaleStart: number;
    hpScaleEnd: number;
    hpDifficultyWeight: number;
    seed: number;
    gateSeed: number;
    /** Assumed opening squad size when validating gate survival. */
    startUnits: number;
};

export type CombatTuningConfig = {
    /** Damage multiplier when shooting enemies in an adjacent lane (|lane - playerCol| === 1). */
    offLaneDamageMul: number;
    /** Max lane distance from playerCol to target enemies (1 = own + adjacent; 0 = own lane only). */
    maxEnemyAimLaneOffset: number;
    /** Range multiplier for off-lane enemy targeting (closer range needed off-lane). */
    offLaneRangeMul: number;
};

export type BattlePacingConfig = {
    /** Short runway before first encounter so opening objects are visible immediately. */
    leadIn: number;
    /** Short runway before exit portal after the final wave. */
    tailOut: number;
    /** Starting forward speed (rows/sec). */
    forwardSpeed: number;
    /** End-of-stage forward speed (rows/sec). */
    maxForwardSpeed: number;
    defaultDuration: number;
    defaultCombatLength: number;
    introDuration: number;
};

export type SkillsConfig = {
    focus: {
        id: 'focus';
        name: string;
        hotkey: string;
        cooldown: number;
        duration: number;
        intervalMul: number;
        damageMul: number;
        bonusPellets: number;
        killCooldownTrim: number;
    };
    shield: {
        id: 'shield';
        name: string;
        hotkey: string;
        cooldown: number;
        duration: number;
        speedMul: number;
        ramDamage: number;
        killCooldownTrim: number;
    };
    wave: {
        id: 'wave';
        name: string;
        hotkey: string;
        maxCharge: number;
        startCharge: number;
        range: number;
        damage: number;
        crateDamage: number;
        fxDuration: number;
    };
};

export type FeverConfig = {
    comboWindow: number;
    triggerCombo: number;
    duration: number;
    intervalMul: number;
    scoreMul: number;
};

export type BattleConfig = {
    pacing: BattlePacingConfig;
    combat: CombatTuningConfig;
    gates: GateWaveConfig;
    weapons: readonly WeaponDef[];
    weaponCrates: readonly WeaponCrateSpawnRule[];
    enemies: EnemyWaveConfig;
    skills: SkillsConfig;
    fever: FeverConfig;
};

/**
 * Unified in-battle configuration:
 * pacing (accelerating speed), lane-focused combat tuning, gates (values + schedule + shootable upgrades),
 * weapons/crates (risk-reward), enemies (5 variants + HP scaling + wave peaks/climax), skills & fever.
 */
export const BATTLE_CONFIG: BattleConfig = Object.freeze({
    pacing: Object.freeze({
        leadIn: 6,
        tailOut: 8,
        forwardSpeed: 1.70,
        maxForwardSpeed: 2.85,
        defaultDuration: 72,
        defaultCombatLength: 149.8,
        introDuration: 0.7,
    }),
    combat: Object.freeze({
        offLaneDamageMul: 0.55,
        maxEnemyAimLaneOffset: 1,
        offLaneRangeMul: 0.72,
    }),
    gates: Object.freeze({
        stamps: Object.freeze([0.018, 0.14, 0.26, 0.38, 0.50, 0.62, 0.74, 0.86]),
        pairRules: Object.freeze([
            Object.freeze({ firstRowOnly: true, pair: Object.freeze(['add1', 'sub1'] as const) }),
            Object.freeze({ maxUnits: 1, pair: Object.freeze(['add2', 'sub1'] as const) }),
            Object.freeze({ maxUnits: 2, pair: Object.freeze(['add2', 'sub1'] as const) }),
            Object.freeze({ maxProgress: 0.28, pair: Object.freeze(['add1', 'sub1'] as const) }),
            Object.freeze({ maxProgress: 0.45, minDifficulty: 1.15, pair: Object.freeze(['add1', 'sub1'] as const) }),
            Object.freeze({ maxProgress: 0.45, pair: Object.freeze(['add2', 'sub1'] as const) }),
            Object.freeze({ maxProgress: 0.62, minDifficulty: 1.15, minUnits: 4, pair: Object.freeze(['add1', 'sub2'] as const) }),
            Object.freeze({ maxProgress: 0.62, pair: Object.freeze(['add2', 'sub2'] as const) }),
            Object.freeze({ maxProgress: 0.78, minUnits: 5, pair: Object.freeze(['add1', 'div2'] as const) }),
            Object.freeze({ maxProgress: 0.78, pair: Object.freeze(['add2', 'sub2'] as const) }),
            Object.freeze({ minDifficulty: 1.25, minUnits: 8, pair: Object.freeze(['sub2', 'div2'] as const) }),
            Object.freeze({ minUnits: 5, pair: Object.freeze(['add1', 'div2'] as const) }),
        ]),
        fallbackPair: Object.freeze(['add1', 'sub2'] as const),
        shootable: Object.freeze({
            enabled: true,
            hitsPerStep: 10,
            maxUpgrades: 3,
            promoteToMulAt: 5,
            maxSquadDamageScale: 3,
        }),
    }),
    weapons: WEAPON_DEFS,
    weaponCrates: Object.freeze([
        Object.freeze({ progress: 0.055, lane: 0, crate: 'dual' }),
        Object.freeze({
            progress: 0.27, lane: 2, crate: 'dual',
            preferOppositeGoodGate: true, guardKind: 'rusher', guardLeadRows: 1.8,
        }),
        Object.freeze({
            progress: 0.51, lane: 0, crate: 'assault',
            preferOppositeGoodGate: true, guardKind: 'tank', guardLeadRows: 1.9,
        }),
        Object.freeze({
            progress: 0.78, lane: 2, crate: 'assault',
            preferOppositeGoodGate: true, guardKind: 'tank', guardLeadRows: 1.9,
        }),
    ]),
    enemies: Object.freeze({
        difficulty: 1.0,
        combatLength: 149.8,
        firstEnemyOffset: 4.2,
        rowStep: 5.4,
        stepJitterMin: 0.84,
        stepJitterSpan: 0.36,
        earlyGapThreshold1: 0.24,
        earlyGapMul1: 1.45,
        earlyGapThreshold2: 0.42,
        earlyGapMul2: 1.15,
        maxPack: 10,
        earlyCapProgress1: 0.18,
        earlyCapBase1: 2.0,
        earlyCapProgress2: 0.35,
        earlyCapBase2: 4.0,
        densityWarmStart: 0.07,
        densityWarmSpan: 0.32,
        densityRiseSpan: 0.78,
        densityMinPeak: 1.3,
        densityPeakSpan: 5.2,
        densityEarlyFloor: 0.25,
        densityTaperStart: 0.95,
        densityTaperDrop: 0,
        peaks: Object.freeze([
            Object.freeze({ center: 0.32, width: 0.07, boost: 0.34 }),
            Object.freeze({ center: 0.60, width: 0.08, boost: 0.42 }),
            Object.freeze({ center: 0.89, width: 0.12, boost: 0.56 }),
        ]),
        breathers: Object.freeze([
            Object.freeze({ start: 0.40, end: 0.48, mul: 0.74 }),
            Object.freeze({ start: 0.69, end: 0.76, mul: 0.76 }),
        ]),
        climaxStart: 0.80,
        climaxGapMul: 0.72,
        tankUnlockProgress: 0.24,
        tankChanceBase: 0.05,
        tankChanceSlope: 0.18,
        tankChanceCap: 0.28,
        maxTanksEarlyProgress: 0.45,
        maxTanksEarly: 1,
        maxTanksLate: 2,
        rusherUnlockProgress: 0.18,
        rusherChanceBase: 0.06,
        rusherChanceSlope: 0.18,
        rusherChanceCap: 0.26,
        spitterUnlockProgress: 0.26,
        spitterChanceBase: 0.05,
        spitterChanceSlope: 0.16,
        spitterChanceCap: 0.22,
        eliteStamps: Object.freeze([0.46, 0.86]),
        hpScaleStart: 1.0,
        hpScaleEnd: 2.25,
        hpDifficultyWeight: 0.55,
        seed: 20260326,
        gateSeed: 20260327,
        startUnits: 1,
    }),
    skills: Object.freeze({
        focus: Object.freeze({
            id: 'focus',
            name: '集火攻击',
            hotkey: '1',
            cooldown: 12,
            duration: 5.0,
            intervalMul: 0.55,
            damageMul: 1.45,
            bonusPellets: 1,
            killCooldownTrim: 0.25,
        }),
        shield: Object.freeze({
            id: 'shield',
            name: '护盾冲刺',
            hotkey: '2',
            cooldown: 13,
            duration: 3.2,
            speedMul: 1.25,
            ramDamage: 6,
            killCooldownTrim: 0.25,
        }),
        wave: Object.freeze({
            id: 'wave',
            name: '水浪大招',
            hotkey: '3',
            maxCharge: 12,
            startCharge: 4,
            range: 16,
            damage: 14,
            crateDamage: 12,
            fxDuration: 0.9,
        }),
    }),
    fever: Object.freeze({
        comboWindow: 4.0,
        triggerCombo: 8,
        duration: 5.5,
        intervalMul: 0.78,
        scoreMul: 1.5,
    }),
});

export function enemyHpAt(
    kind: EnemyKind,
    progress: number,
    difficulty: number = BATTLE_CONFIG.enemies.difficulty,
): number {
    const base = resolveEnemyDef(kind).hp;
    const cfg = BATTLE_CONFIG.enemies;
    const p = Math.max(0, Math.min(1, progress));
    // Keep very opening vanguard at base HP; scale smoothly upward from progress 0.12 -> 1.0.
    const ramp = p <= 0.12 ? 0 : (p - 0.12) / 0.88;
    const progMul = cfg.hpScaleStart + (cfg.hpScaleEnd - cfg.hpScaleStart) * ramp;
    const diffMul = Math.max(0.75, 1 + (difficulty - 1) * cfg.hpDifficultyWeight);
    return Math.max(base, Math.round(base * progMul * diffMul));
}

export function forwardSpeedAt(progress: number): number {
    const p = Math.max(0, Math.min(1, progress));
    const { forwardSpeed, maxForwardSpeed } = BATTLE_CONFIG.pacing;
    return forwardSpeed + (maxForwardSpeed - forwardSpeed) * p;
}

export function computeFinishRow(duration: number = BATTLE_CONFIG.pacing.defaultDuration): number {
    const { forwardSpeed, maxForwardSpeed } = BATTLE_CONFIG.pacing;
    const avgSpeed = (forwardSpeed + maxForwardSpeed) * 0.5;
    return Math.round(duration * avgSpeed * 10) / 10;
}

export function computeCombatLength(duration: number = BATTLE_CONFIG.pacing.defaultDuration): number {
    const finishRow = computeFinishRow(duration);
    const raw = finishRow - BATTLE_CONFIG.pacing.leadIn - BATTLE_CONFIG.pacing.tailOut;
    return Math.max(40, Math.round(raw * 10) / 10);
}
