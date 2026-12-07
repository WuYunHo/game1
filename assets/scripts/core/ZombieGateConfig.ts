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
    add6: { id: 'add6', kind: 'add', value: 6, label: '+6', good: true },
    add8: { id: 'add8', kind: 'add', value: 8, label: '+8', good: true },
    add10: { id: 'add10', kind: 'add', value: 10, label: '+10', good: true },
    add12: { id: 'add12', kind: 'add', value: 12, label: '+12', good: true },
    sub1: { id: 'sub1', kind: 'sub', value: 1, label: '−1', good: false },
    sub2: { id: 'sub2', kind: 'sub', value: 2, label: '−2', good: false },
    sub3: { id: 'sub3', kind: 'sub', value: 3, label: '−3', good: false },
    sub4: { id: 'sub4', kind: 'sub', value: 4, label: '−4', good: false },
    sub5: { id: 'sub5', kind: 'sub', value: 5, label: '−5', good: false },
    sub6: { id: 'sub6', kind: 'sub', value: 6, label: '−6', good: false },
    sub8: { id: 'sub8', kind: 'sub', value: 8, label: '−8', good: false },
    sub10: { id: 'sub10', kind: 'sub', value: 10, label: '−10', good: false },
    sub12: { id: 'sub12', kind: 'sub', value: 12, label: '−12', good: false },
    sub15: { id: 'sub15', kind: 'sub', value: 15, label: '−15', good: false },
    sub18: { id: 'sub18', kind: 'sub', value: 18, label: '−18', good: false },
    sub20: { id: 'sub20', kind: 'sub', value: 20, label: '−20', good: false },
    mul2: { id: 'mul2', kind: 'mul', value: 2, label: '×2', good: true },
    div2: { id: 'div2', kind: 'div', value: 2, label: '÷2', good: false },
    div3: { id: 'div3', kind: 'div', value: 3, label: '÷3', good: false },
    div4: { id: 'div4', kind: 'div', value: 4, label: '÷4', good: false },
    div5: { id: 'div5', kind: 'div', value: 5, label: '÷5', good: false },
    div6: { id: 'div6', kind: 'div', value: 6, label: '÷6', good: false },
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
    assault: { tier: 2, hp: 36 },
});

export type WeaponCrateDefId = keyof typeof WEAPON_CRATE_DEFS;

export function resolveWeaponCrateDef(id: string): WeaponCrateDef {
    const def = WEAPON_CRATE_DEFS[id];
    if (!def) throw new Error(`Unknown weapon crate def id: ${id}`);
    return def;
}

export type EnemyKind = 'normal' | 'tank' | 'rusher' | 'spitter' | 'elite' | 'guardian';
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
        attackPower: 0.5,
        touchCost: 0.5,
        speed: 1.65,
        waveChargeReward: 1,
        aggroRange: 9.4,
        chaseLaneInterval: 0.55,
        score: 20,
        idleHop: true,
        tint: '#ffffff',
        scale: 1.0,
    }),
    tank: Object.freeze({
        kind: 'tank',
        name: '厚皮鼠',
        hp: 8,
        attackMode: 'contact_chase',
        attackPower: 1.5,
        touchCost: 1.5,
        speed: 1.20,
        waveChargeReward: 2,
        aggroRange: 9.8,
        chaseLaneInterval: 0.62,
        score: 40,
        idleHop: false,
        tint: '#c5d3e3',
        scale: 1.35,
    }),
    rusher: Object.freeze({
        kind: 'rusher',
        name: '红眼冲锋鼠',
        hp: 5,
        attackMode: 'dash_charge',
        attackPower: 1,
        touchCost: 1,
        speed: 1.55,
        dashSpeed: 6.2,
        chargeWindup: 0.58,
        waveChargeReward: 1,
        aggroRange: 11.4,
        chaseLaneInterval: 0.55,
        score: 35,
        idleHop: true,
        tint: '#ff6666',
        scale: 1.06,
    }),
    spitter: Object.freeze({
        kind: 'spitter',
        name: '酸液远程鼠',
        hp: 4,
        attackMode: 'ranged_spit',
        attackPower: 0.5,
        touchCost: 0.5,
        speed: 0.65,
        fireInterval: 1.85,
        projectileSpeed: 4.5,
        projectileColor: '#8ef056',
        waveChargeReward: 1,
        aggroRange: 14.3,
        chaseLaneInterval: 0.95,
        score: 35,
        idleHop: false,
        tint: '#8cf062',
        scale: 1.08,
    }),
    elite: Object.freeze({
        kind: 'elite',
        name: '深海鼠王',
        hp: 44,
        attackMode: 'contact_chase',
        attackPower: 2,
        touchCost: 2,
        speed: 1.20,
        killRewardUnits: 2,
        waveChargeReward: 4,
        aggroRange: 12.2,
        chaseLaneInterval: 0.68,
        score: 120,
        idleHop: false,
        tint: '#ffd65a',
        scale: 1.65,
    }),
    guardian: Object.freeze({
        kind: 'guardian',
        name: '镇闸巨鼠',
        hp: 1800,
        attackMode: 'contact_hold',
        attackPower: 10,
        touchCost: 10,
        speed: 0,
        killRewardUnits: 0,
        waveChargeReward: 4,
        aggroRange: 11.5,
        chaseLaneInterval: 99,
        score: 150,
        idleHop: false,
        tint: '#ff4d6d',
        scale: 1.85,
    }),
});

export function resolveEnemyDef(kind: EnemyKind): EnemyDef {
    const def = ENEMY_DEFS[kind];
    if (!def) throw new Error(`Unknown enemy kind: ${kind}`);
    return def;
}

export type GatePairRule = {
    firstRowOnly?: boolean;
    minProgress?: number;
    maxProgress?: number;
    maxUnits?: number;
    minUnits?: number;
    minDifficulty?: number;
    forcedChoice?: boolean;
    blockerKind?: EnemyKind;
    blockerTouchCost?: number;
    shootable?: boolean;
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
    /** Base weapon fire range in world rows (single source of truth shared with MetaLogic). */
    fireRange: number;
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

export type HeroArchetypeId = 'fish' | 'axe' | 'dragon' | 'book' | 'cat';

export type HeroSkillId =
    | 'fish_tide'
    | 'axe_cleave'
    | 'axe_berserk'
    | 'dragon_reinforce'
    | 'dragon_breath'
    | 'dragon_domain'
    | 'book_rewrite'
    | 'book_frost'
    | 'book_beam'
    | 'cat_prism'
    | 'cat_phase'
    | 'cat_nova';

export type HeroSkillResource = 'cooldown' | 'charge';

export type HeroSkillDef = {
    id: HeroSkillId;
    heroId: HeroArchetypeId;
    name: string;
    shortDesc: string;
    resource: HeroSkillResource;
    /** Base cooldown in seconds for cooldown skills (0 for charge skills). */
    cooldown: number;
    /** Small cooldown trim per enemy kill when on cooldown (kept tight to prevent spamming). */
    killCooldownTrim: number;
    /** Charge needed for ultimate skills (0 for cooldown skills). */
    maxCharge: number;
    /** Starting charge at match start (0 so ultimates must be earned). */
    startCharge: number;
    /** Active buff / channel / visual duration in seconds. */
    duration: number;
    orbFill: string;
    orbDim: string;
    orbHi: string;
    edge: string;
};

/**
 * Hero-bound bespoke skill catalog (12 unique mechanics across 5 heroes):
 * - 大肥鱼 (fish): 1 skill (深海巨浪)
 * - 金斧姬 (axe): 2 skills (裂地旋斧, 战神霸体)
 * - 银鳞龙 (dragon): 3 skills (龙群空降, 龙息横扫, 穹顶龙威)
 * - 小书灵 (book): 3 skills (法典改写, 寒霜秘页, 真理圣光)
 * - 星瞳猫 (cat): 3 skills (双星超频, 星界相位, 超新星陨) — overall strongest kit
 */
export const HERO_SKILL_DEFS: Readonly<Record<HeroSkillId, HeroSkillDef>> = Object.freeze({
    fish_tide: Object.freeze({
        id: 'fish_tide',
        heroId: 'fish',
        name: '深海巨浪',
        shortDesc: '清弹幕·击退全图浪涌',
        resource: 'charge',
        cooldown: 0,
        killCooldownTrim: 0,
        maxCharge: 68,
        startCharge: 0,
        duration: 0.9,
        orbFill: '#1c4d5e',
        orbDim: '#303136',
        orbHi: '#d4fdff',
        edge: '#5ce6f0',
    }),
    axe_cleave: Object.freeze({
        id: 'axe_cleave',
        heroId: 'axe',
        name: '裂地旋斧',
        shortDesc: '重斧斩击·重甲处决易伤',
        resource: 'cooldown',
        cooldown: 24,
        killCooldownTrim: 0.04,
        maxCharge: 0,
        startCharge: 0,
        duration: 0.6,
        orbFill: '#6b4714',
        orbDim: '#303136',
        orbHi: '#fff3c4',
        edge: '#ffd966',
    }),
    axe_berserk: Object.freeze({
        id: 'axe_berserk',
        heroId: 'axe',
        name: '战神霸体',
        shortDesc: '无敌冲撞·撞杀回援增伤',
        resource: 'cooldown',
        cooldown: 28,
        killCooldownTrim: 0.04,
        maxCharge: 0,
        startCharge: 0,
        duration: 3.8,
        orbFill: '#6b2938',
        orbDim: '#323036',
        orbHi: '#ffc7d4',
        edge: '#ff668c',
    }),
    dragon_reinforce: Object.freeze({
        id: 'dragon_reinforce',
        heroId: 'dragon',
        name: '龙群空降',
        shortDesc: '即时增援伙伴·弹丸+1',
        resource: 'cooldown',
        cooldown: 26,
        killCooldownTrim: 0.04,
        maxCharge: 0,
        startCharge: 0,
        duration: 3.5,
        orbFill: '#244d42',
        orbDim: '#303136',
        orbHi: '#c8ffeb',
        edge: '#64e3ad',
    }),
    dragon_breath: Object.freeze({
        id: 'dragon_breath',
        heroId: 'dragon',
        name: '龙息横扫',
        shortDesc: '三道灼烧龙焰·融毁毒球',
        resource: 'cooldown',
        cooldown: 25,
        killCooldownTrim: 0.04,
        maxCharge: 0,
        startCharge: 0,
        duration: 4.2,
        orbFill: '#5c2d54',
        orbDim: '#323036',
        orbHi: '#ffd6f5',
        edge: '#e38cff',
    }),
    dragon_domain: Object.freeze({
        id: 'dragon_domain',
        heroId: 'dragon',
        name: '穹顶龙威',
        shortDesc: '全场减速·按人数爆发',
        resource: 'charge',
        cooldown: 0,
        killCooldownTrim: 0,
        maxCharge: 78,
        startCharge: 0,
        duration: 5.0,
        orbFill: '#453573',
        orbDim: '#303136',
        orbHi: '#e8e0ff',
        edge: '#c8b8ff',
    }),
    book_rewrite: Object.freeze({
        id: 'book_rewrite',
        heroId: 'book',
        name: '法典改写',
        shortDesc: '升红门破箱·全道满伤',
        resource: 'cooldown',
        cooldown: 24,
        killCooldownTrim: 0.04,
        maxCharge: 0,
        startCharge: 0,
        duration: 4.5,
        orbFill: '#663c18',
        orbDim: '#303136',
        orbHi: '#ffe2c2',
        edge: '#ff9a4d',
    }),
    book_frost: Object.freeze({
        id: 'book_frost',
        heroId: 'book',
        name: '寒霜秘页',
        shortDesc: '冻结减速·打断冲锋清弹',
        resource: 'cooldown',
        cooldown: 25,
        killCooldownTrim: 0.04,
        maxCharge: 0,
        startCharge: 0,
        duration: 4.8,
        orbFill: '#1d4963',
        orbDim: '#303136',
        orbHi: '#d8f6ff',
        edge: '#7fd8ff',
    }),
    book_beam: Object.freeze({
        id: 'book_beam',
        heroId: 'book',
        name: '真理圣光',
        shortDesc: '三道光柱裁决·连击飙升',
        resource: 'charge',
        cooldown: 0,
        killCooldownTrim: 0,
        maxCharge: 76,
        startCharge: 0,
        duration: 1.0,
        orbFill: '#6e5220',
        orbDim: '#303136',
        orbHi: '#fff6d6',
        edge: '#f5d882',
    }),
    cat_prism: Object.freeze({
        id: 'cat_prism',
        heroId: 'cat',
        name: '双星超频',
        shortDesc: '全道满伤·极速多弹轰击',
        resource: 'cooldown',
        cooldown: 22,
        killCooldownTrim: 0.05,
        maxCharge: 0,
        startCharge: 0,
        duration: 5.5,
        orbFill: '#4a2b78',
        orbDim: '#303136',
        orbHi: '#f0dbff',
        edge: '#c77dff',
    }),
    cat_phase: Object.freeze({
        id: 'cat_phase',
        heroId: 'cat',
        name: '星界相位',
        shortDesc: '无敌缓速·升门增援脉冲',
        resource: 'cooldown',
        cooldown: 24,
        killCooldownTrim: 0.05,
        maxCharge: 0,
        startCharge: 0,
        duration: 4.5,
        orbFill: '#244e66',
        orbDim: '#303136',
        orbHi: '#d4fdff',
        edge: '#64f5ec',
    }),
    cat_nova: Object.freeze({
        id: 'cat_nova',
        heroId: 'cat',
        name: '超新星陨',
        shortDesc: '两段清屏·狂热增援减CD',
        resource: 'charge',
        cooldown: 0,
        killCooldownTrim: 0,
        maxCharge: 70,
        startCharge: 0,
        duration: 1.1,
        orbFill: '#6e451e',
        orbDim: '#303136',
        orbHi: '#fff6d6',
        edge: '#ffe566',
    }),
});

export const HERO_SKILL_LOADOUTS: Readonly<Record<HeroArchetypeId, readonly HeroSkillId[]>> = Object.freeze({
    fish: Object.freeze(['fish_tide'] as const),
    axe: Object.freeze(['axe_cleave', 'axe_berserk'] as const),
    dragon: Object.freeze(['dragon_reinforce', 'dragon_breath', 'dragon_domain'] as const),
    book: Object.freeze(['book_rewrite', 'book_frost', 'book_beam'] as const),
    cat: Object.freeze(['cat_prism', 'cat_phase', 'cat_nova'] as const),
});

export function resolveHeroSkillDef(id: HeroSkillId): HeroSkillDef {
    const def = HERO_SKILL_DEFS[id];
    if (!def) throw new Error(`Unknown hero skill id: ${id}`);
    return def;
}

export function getHeroSkillIds(heroId: string | undefined): readonly HeroSkillId[] {
    if (heroId && heroId in HERO_SKILL_LOADOUTS) {
        return HERO_SKILL_LOADOUTS[heroId as HeroArchetypeId];
    }
    return HERO_SKILL_LOADOUTS.fish;
}

export function getHeroSkillDefs(heroId: string | undefined): readonly HeroSkillDef[] {
    return getHeroSkillIds(heroId).map(id => HERO_SKILL_DEFS[id]);
}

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
        forwardSpeed: 2.30,
        maxForwardSpeed: 3.70,
        defaultDuration: 72,
        defaultCombatLength: 202.0,
        introDuration: 0.7,
    }),
    combat: Object.freeze({
        fireRange: 9.5,
        offLaneDamageMul: 0.55,
        maxEnemyAimLaneOffset: 1,
        offLaneRangeMul: 0.72,
    }),
    gates: Object.freeze({
        stamps: Object.freeze([0.018, 0.14, 0.26, 0.38, 0.50, 0.62, 0.74, 0.88]),
        pairRules: Object.freeze([
            Object.freeze({ firstRowOnly: true, pair: Object.freeze(['add1', 'sub1'] as const) }),
            Object.freeze({ maxProgress: 0.20, minDifficulty: 1.70, pair: Object.freeze(['add10', 'sub4'] as const) }),
            Object.freeze({ maxProgress: 0.20, minDifficulty: 1.35, pair: Object.freeze(['add8', 'sub4'] as const) }),
            Object.freeze({ maxProgress: 0.20, pair: Object.freeze(['add6', 'sub3'] as const) }),
            Object.freeze({
                minProgress: 0.22, maxProgress: 0.34, minDifficulty: 1.35, minUnits: 8,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 7, shootable: false,
                pair: Object.freeze(['sub8', 'div3'] as const),
            }),
            Object.freeze({
                minProgress: 0.22, maxProgress: 0.34,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 6, shootable: false,
                pair: Object.freeze(['sub6', 'div3'] as const),
            }),
            Object.freeze({ maxProgress: 0.45, minDifficulty: 1.35, pair: Object.freeze(['add12', 'sub6'] as const) }),
            Object.freeze({ maxProgress: 0.45, pair: Object.freeze(['add10', 'sub5'] as const) }),
            Object.freeze({
                minProgress: 0.46, maxProgress: 0.58, minDifficulty: 1.35, minUnits: 12,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 11, shootable: false,
                pair: Object.freeze(['sub12', 'div4'] as const),
            }),
            Object.freeze({
                minProgress: 0.46, maxProgress: 0.58,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 10, shootable: false,
                pair: Object.freeze(['sub10', 'div4'] as const),
            }),
            Object.freeze({ maxProgress: 0.70, minDifficulty: 1.70, minUnits: 8, pair: Object.freeze(['mul2', 'sub8'] as const) }),
            Object.freeze({ maxProgress: 0.70, pair: Object.freeze(['add12', 'sub8'] as const) }),
            Object.freeze({ maxProgress: 0.82, minDifficulty: 1.70, minUnits: 14, pair: Object.freeze(['mul2', 'sub12'] as const) }),
            Object.freeze({ maxProgress: 0.82, pair: Object.freeze(['add12', 'sub10'] as const) }),
            Object.freeze({
                minProgress: 0.82, minUnits: 18,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 16, shootable: false,
                pair: Object.freeze(['sub20', 'div6'] as const),
            }),
            Object.freeze({
                minProgress: 0.82, minUnits: 12,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 14, shootable: false,
                pair: Object.freeze(['sub16', 'div5'] as const),
            }),
            Object.freeze({
                minProgress: 0.82,
                forcedChoice: true, blockerKind: 'guardian', blockerTouchCost: 12, shootable: false,
                pair: Object.freeze(['sub15', 'div5'] as const),
            }),
        ]),
        fallbackPair: Object.freeze(['add1', 'sub3'] as const),
        shootable: Object.freeze({
            enabled: true,
            hitsPerStep: 6,
            maxUpgrades: 3,
            promoteToMulAt: 5,
            maxSquadDamageScale: 2,
        }),
    }),
    weapons: WEAPON_DEFS,
    weaponCrates: Object.freeze([
        Object.freeze({ progress: 0.042, lane: 0, crate: 'dual' }),
        Object.freeze({
            progress: 0.27, lane: 2, crate: 'dual',
            preferOppositeGoodGate: true, guardKind: 'rusher', guardLeadRows: 1.8,
        }),
        Object.freeze({
            progress: 0.51, lane: 0, crate: 'assault',
            preferOppositeGoodGate: true, guardKind: 'tank', guardLeadRows: 1.9,
        }),
        Object.freeze({
            progress: 0.80, lane: 2, crate: 'assault',
            preferOppositeGoodGate: true, guardKind: 'tank', guardLeadRows: 1.9,
        }),
    ]),
    enemies: Object.freeze({
        difficulty: 1.0,
        combatLength: 202.0,
        firstEnemyOffset: 4.2,
        rowStep: 6.6,
        stepJitterMin: 0.84,
        stepJitterSpan: 0.36,
        earlyGapThreshold1: 0.24,
        earlyGapMul1: 1.45,
        earlyGapThreshold2: 0.42,
        earlyGapMul2: 1.15,
        maxPack: 20,
        earlyCapProgress1: 0.18,
        earlyCapBase1: 4.0,
        earlyCapProgress2: 0.35,
        earlyCapBase2: 8.0,
        densityWarmStart: 0.07,
        densityWarmSpan: 0.32,
        densityRiseSpan: 0.78,
        densityMinPeak: 2.6,
        densityPeakSpan: 10.4,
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
        hpScaleEnd: 7.4,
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
            cooldown: 24,
            duration: 5.0,
            intervalMul: 0.55,
            damageMul: 1.45,
            bonusPellets: 1,
            killCooldownTrim: 0.04,
        }),
        shield: Object.freeze({
            id: 'shield',
            name: '护盾冲刺',
            hotkey: '2',
            cooldown: 26,
            duration: 3.6,
            speedMul: 1.25,
            ramDamage: 8,
            killCooldownTrim: 0.04,
        }),
        wave: Object.freeze({
            id: 'wave',
            name: '深海巨浪',
            hotkey: '1',
            maxCharge: 68,
            startCharge: 0,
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

export function stageHpMultiplier(stageId: number): number {
    const s = Math.max(1, Math.floor(Number.isFinite(stageId) ? stageId : 1));
    const n = s - 1;
    const chapter = Math.floor(n / 5);
    const milestone = s % 5 === 0 ? 0.44 : 0;
    return Math.round((1 + n * 0.34 + n * n * 0.003 + chapter * 0.30 + milestone) * 100) / 100;
}

export function enemyHpAt(
    kind: EnemyKind,
    progress: number,
    difficulty: number = BATTLE_CONFIG.enemies.difficulty,
    stageHpMul: number = 1,
): number {
    const base = resolveEnemyDef(kind).hp;
    const cfg = BATTLE_CONFIG.enemies;
    const p = Math.max(0, Math.min(1, progress));
    // Keep very opening vanguard at base HP; scale progressively upward from progress 0.12 -> 1.0.
    const t = p <= 0.12 ? 0 : (p - 0.12) / 0.88;
    const ramp = 0.34 * t + 0.66 * Math.pow(t, 1.40);
    const progMul = cfg.hpScaleStart + (cfg.hpScaleEnd - cfg.hpScaleStart) * ramp;
    const diffMul = Math.max(0.75, 1 + (difficulty - 1) * cfg.hpDifficultyWeight);
    const stageMul = Math.max(0.5, Number.isFinite(stageHpMul) ? stageHpMul : 1);
    return Math.max(base, Math.round(base * progMul * diffMul * stageMul));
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
