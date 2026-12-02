/**
 * Engine-independent roguelite meta-progression rules.
 * Dual-currency loop:
 * - 米饭 (rice): base currency earned on every run (even defeat), spent on talents, weapon upgrades, and blessing rerolls.
 * - VISA核心 (visaCores): unlock currency earned from clears, milestones, high-heat runs, and defeat pity charge.
 */
import type { RunModifiers } from './ZombieGateModel';

export type HeroId =
    | 'fish'
    | 'dragon'
    | 'book'
    | 'cat'
    | 'axe';

export type HeroAssetKey =
    | 'fish'
    | 'chatgpt-dragon'
    | 'claude-book'
    | 'gemini-cat'
    | 'grok-axe';

export type WeaponId =
    | 'bushaoxin'
    | 'shaoxin'
    | 'hangbao'
    | 'hongwen'
    | 'dajieguo';

export type WeaponAssetKey =
    | 'weapon-bushaoxin'
    | 'weapon-shaoxin'
    | 'weapon-hangbao'
    | 'weapon-hongwen'
    | 'weapon-dajieguo';

export type TalentId =
    | 'squad_start'
    | 'squad_cap'
    | 'firepower'
    | 'fire_rate'
    | 'fire_range'
    | 'rice_yield';

export type AffixId =
    | 'dense_swarm'
    | 'armored_tank'
    | 'harsh_gates'
    | 'visa_bounty';

export type BlessingId =
    | 'extra_squad_risk'
    | 'overclock_gun'
    | 'heavy_caliber'
    | 'rice_greed'
    | 'safe_navigator'
    | 'visa_overdrive'
    | 'giant_school'
    | 'core_hunter';

export type AchievementId =
    | 'first_run'
    | 'first_win'
    | 'kills_50'
    | 'kills_250'
    | 'peak_20'
    | 'heat_win'
    | 'clear_stage2'
    | 'clear_stage3';

export type SeedMode = 'fixed' | 'random' | 'daily';

export type MetaStats = {
    runs: number;
    wins: number;
    totalKills: number;
    bestScore: number;
    bestPeakUnits: number;
    totalRiceEarned: number;
    totalVisaEarned: number;
};

export type MetaSave = {
    version: 1;
    rice: number;
    visaCores: number;
    visaCharge: number;
    selectedHero: HeroId;
    selectedWeapon: WeaponId;
    talents: Record<TalentId, number>;
    unlockedWeapons: WeaponId[];
    weaponLevels: Record<WeaponId, number>;
    /** Synchronized alias of `selectedWeapon` kept for UI & save compatibility. */
    equippedWeapon: WeaponId;
    /** Highest stage cleared (0 = none yet). Clearing N automatically unlocks N + 1. */
    highestClearedStage: number;
    unlockedStages: number[];
    clearedStages: number[];
    selectedStage: number;
    activeAffixes: AffixId[];
    seedMode: SeedMode;
    unlockedBlessings: BlessingId[];
    achievements: AchievementId[];
    stats: MetaStats;
};

export type HeroDef = {
    id: HeroId;
    name: string;
    codename: string;
    role: string;
    asset: HeroAssetKey;
    accent: string;
    passiveTitle: string;
    passiveDesc: string;
    shortTrait: string;
    initialUnitsDelta?: number;
    maxUnitsDelta?: number;
    damageMul?: number;
    intervalMul?: number;
    fireRangeDelta?: number;
    goodGateBonus?: number;
    riceBonusPct?: number;
};

export type TalentDef = {
    id: TalentId;
    name: string;
    shortDesc: string;
    maxLevel: number;
    costs: readonly number[];
    accent: string;
};

export type ArmoryWeaponDef = {
    id: WeaponId;
    tier: number;
    name: string;
    codename: string;
    role: string;
    asset: WeaponAssetKey;
    subtitle: string;
    passiveTitle: string;
    passiveDesc: string;
    shortTrait: string;
    color: string;
    unlockVisa: number;
    maxLevel: number;
    upgradeRiceCosts: readonly number[];
    damageMul?: number;
    intervalMul?: number;
    fireRangeDelta?: number;
    pelletsBonus?: number;
};

export type StageThemeDef = {
    index: number;
    name: string;
    tag: string;
    atmosphereHex: string;
    accent: string;
    tankWeightMul: number;
    rusherWeightMul: number;
    spitterWeightMul: number;
};

export type StageDef = {
    id: number;
    chapter: number;
    stageInChapter: number;
    themeIndex: number;
    themeName: string;
    themeTag: string;
    isMilestone: boolean;
    name: string;
    fullTitle: string;
    duration: number;
    baseDifficulty: number;
    unlockVisa: number;
    requiresStage?: number;
    riceMul: number;
    firstClearVisa: number;
    repeatClearVisa: number;
    tankWeightMul: number;
    rusherWeightMul: number;
    spitterWeightMul: number;
    eliteStamps: readonly number[];
    desc: string;
};

export type HeatAffixDef = {
    id: AffixId;
    name: string;
    desc: string;
    difficultyDelta: number;
    riceBonusPct: number;
    tankBonusHp?: number;
    badGatePenalty?: number;
    winBonusVisa?: number;
};

export type BlessingDef = {
    id: BlessingId;
    name: string;
    benefitText: string;
    costText: string;
    unlockVisa: number;
    initialUnitsDelta?: number;
    maxUnitsDelta?: number;
    damageMul?: number;
    intervalMul?: number;
    goodGateBonus?: number;
    badGatePenalty?: number;
    difficultyDelta?: number;
    riceBonusPct?: number;
    winBonusVisa?: number;
};

export type AchievementDef = {
    id: AchievementId;
    name: string;
    desc: string;
    rewardRice: number;
    rewardVisa: number;
};

export type MetaActionResult = {
    ok: boolean;
    reason?: string;
    save: MetaSave;
};

export type RunConfig = {
    stage: number;
    stageName: string;
    heroId: HeroId;
    heroName: string;
    heroAsset: HeroAssetKey;
    weaponId: WeaponId;
    weaponName: string;
    weaponAsset: WeaponAssetKey;
    weaponColor: string;
    blessingId: BlessingId | null;
    blessingName: string;
    seedLabel: string;
    riceMultiplier: number;
    runMods: RunModifiers;
};

export type RunSummaryInput = {
    won: boolean;
    stage: number;
    score: number;
    kills: number;
    peakUnits: number;
    elapsed: number;
    affixes: readonly AffixId[];
    blessingId: BlessingId | null;
    heroId?: HeroId;
};

export type RunSettlement = {
    won: boolean;
    stage: number;
    stageName: string;
    blessingName: string;
    riceBase: number;
    riceBonus: number;
    riceEarned: number;
    visaFromClear: number;
    visaFromAffixAndBlessing: number;
    visaFromCharge: number;
    visaFromAchievements: number;
    visaEarned: number;
    riceFromAchievements: number;
    chargeBefore: number;
    chargeAfter: number;
    chargeTriggered: boolean;
    newAchievements: AchievementId[];
    /** Newly auto-unlocked next stage id when clearing frontier stage, otherwise null. */
    unlockedNextStage: number | null;
};

export type MetaOverview = {
    initialUnits: number;
    maxUnits: number;
    damageMul: number;
    intervalMul: number;
    fireRange: number;
    difficulty: number;
    riceMultiplier: number;
    equippedWeaponId: WeaponId;
    equippedWeaponTier: number;
    equippedWeaponLevel: number;
};

export const VISA_CHARGE_MAX = 3;
export const VISA_CHARGE_MIN_ELAPSED = 12;
export const VISA_CHARGE_MIN_KILLS = 5;
export const BLESSING_REROLL_RICE = 15;

export const HERO_DEFS: readonly HeroDef[] = Object.freeze([
    {
        id: 'fish',
        name: '大肥鱼',
        codename: '深海旅者',
        role: '均衡领航',
        asset: 'fish',
        accent: '#4aa3ff',
        passiveTitle: '深海全能',
        passiveDesc: '增益门额外 +1 人 · 稳健滚雪球',
        shortTrait: '增益门 +1 人',
        goodGateBonus: 1,
    },
    {
        id: 'dragon',
        name: '银鳞龙',
        codename: '云端龙裔',
        role: '群龙统帅',
        asset: 'chatgpt-dragon',
        accent: '#c8b8ff',
        passiveTitle: '龙群编队',
        passiveDesc: '开局人数 +1 · 小队上限 +12',
        shortTrait: '开局+1 · 上限+12',
        initialUnitsDelta: 1,
        maxUnitsDelta: 12,
    },
    {
        id: 'book',
        name: '小书灵',
        codename: '典籍学者',
        role: '精密战术',
        asset: 'claude-book',
        accent: '#ff9a4d',
        passiveTitle: '长程推演',
        passiveDesc: '索敌射程 +0.9 格 · 米饭收益 +20%',
        shortTrait: '射程+0.9 · 米饭+20%',
        fireRangeDelta: 0.9,
        riceBonusPct: 20,
    },
    {
        id: 'cat',
        name: '星瞳猫',
        codename: '双星灵猫',
        role: '极速连射',
        asset: 'gemini-cat',
        accent: '#a58bff',
        passiveTitle: '星闪超频',
        passiveDesc: '射击间隔 -14% · 索敌射程 +0.45 格',
        shortTrait: '射速+14% · 射程+0.45',
        intervalMul: 0.86,
        fireRangeDelta: 0.45,
    },
    {
        id: 'axe',
        name: '金斧姬',
        codename: '黑金战将',
        role: '重装狂暴',
        asset: 'grok-axe',
        accent: '#ffd966',
        passiveTitle: '战斧重击',
        passiveDesc: '全武器伤害 +28% · 开局人数 +1',
        shortTrait: '伤害+28% · 开局+1',
        damageMul: 1.28,
        initialUnitsDelta: 1,
    },
]);

export const TALENT_DEFS: readonly TalentDef[] = Object.freeze([
    {
        id: 'squad_start',
        name: '开局增援',
        shortDesc: '初始人数 +1 / 级',
        maxLevel: 4,
        costs: [35, 75, 130, 210],
        accent: '#7fd0ff',
    },
    {
        id: 'squad_cap',
        name: '鱼群扩编',
        shortDesc: '人数上限 +8 / 级',
        maxLevel: 5,
        costs: [30, 60, 100, 155, 225],
        accent: '#9dffb0',
    },
    {
        id: 'firepower',
        name: '火力增幅',
        shortDesc: '全武器伤害 +18% / 级',
        maxLevel: 5,
        costs: [40, 80, 135, 205, 290],
        accent: '#ff9a4d',
    },
    {
        id: 'fire_rate',
        name: '快速装填',
        shortDesc: '射击间隔 -7% / 级',
        maxLevel: 5,
        costs: [40, 80, 135, 205, 290],
        accent: '#ffe566',
    },
    {
        id: 'fire_range',
        name: '声呐索敌',
        shortDesc: '射程 +0.45 格 / 级',
        maxLevel: 4,
        costs: [30, 65, 110, 170],
        accent: '#3ec6c0',
    },
    {
        id: 'rice_yield',
        name: '米饭丰收',
        shortDesc: '结算米饭 +15% / 级',
        maxLevel: 5,
        costs: [35, 70, 120, 185, 265],
        accent: '#e2b657',
    },
]);

export const ARMORY_DEFS: readonly ArmoryWeaponDef[] = Object.freeze([
    {
        id: 'bushaoxin',
        tier: 0,
        name: '不烧心',
        codename: '冰冷水枪',
        role: '冷静点射',
        asset: 'weapon-bushaoxin',
        subtitle: '水冷控温 · 默认解锁',
        passiveTitle: '冷静控温',
        passiveDesc: '射击间隔 -6% · 索敌射程 +0.6 格 · 稳如老狗',
        shortTrait: '射速+6% · 射程+0.6',
        color: '#5ce1ff',
        unlockVisa: 0,
        maxLevel: 5,
        upgradeRiceCosts: [40, 85, 145, 220],
        damageMul: 1.0,
        intervalMul: 0.94,
        fireRangeDelta: 0.6,
        pelletsBonus: 0,
    },
    {
        id: 'shaoxin',
        tier: 1,
        name: '烧心',
        codename: '熔火双喷',
        role: '灼热散射',
        asset: 'weapon-shaoxin',
        subtitle: '双管喷火 · 贴脸破防',
        passiveTitle: '灼心齐射',
        passiveDesc: '每次射击额外 +1 弹丸 · 双喷弹幕倾泻',
        shortTrait: '弹丸+1 · 双喷倾泻',
        color: '#ff6b3d',
        unlockVisa: 2,
        maxLevel: 5,
        upgradeRiceCosts: [50, 105, 175, 260],
        damageMul: 0.94,
        intervalMul: 0.96,
        fireRangeDelta: -0.2,
        pelletsBonus: 1,
    },
    {
        id: 'hangbao',
        tier: 2,
        name: '夯爆',
        codename: '重锤攻城',
        role: '重装猛轰',
        asset: 'weapon-hangbao',
        subtitle: '黑金重炮 · 大力出奇迹',
        passiveTitle: '势大力沉',
        passiveDesc: '单发伤害 +42% · 射击间隔 +10% · 破箱攻坚',
        shortTrait: '伤害+42% · 重炮攻坚',
        color: '#ffd24c',
        unlockVisa: 3,
        maxLevel: 5,
        upgradeRiceCosts: [60, 120, 195, 290],
        damageMul: 1.42,
        intervalMul: 1.10,
        fireRangeDelta: 0.2,
        pelletsBonus: 0,
    },
    {
        id: 'hongwen',
        tier: 3,
        name: '红温',
        codename: '超频转管',
        role: '极限速射',
        asset: 'weapon-hongwen',
        subtitle: '蒸汽冒烟 · 急眼狂飙',
        passiveTitle: '过载红温',
        passiveDesc: '射击间隔缩短 28% · 单发伤害 -8% · 极速倾泻',
        shortTrait: '射速+28% · 极速连发',
        color: '#ff3b6b',
        unlockVisa: 4,
        maxLevel: 5,
        upgradeRiceCosts: [65, 130, 210, 310],
        damageMul: 0.92,
        intervalMul: 0.72,
        fireRangeDelta: 0,
        pelletsBonus: 0,
    },
    {
        id: 'dajieguo',
        tier: 4,
        name: '大结果',
        codename: '星核磁轨',
        role: '终局裁决',
        asset: 'weapon-dajieguo',
        subtitle: '紫金电浆 · 一锤定音',
        passiveTitle: '一锤定音',
        passiveDesc: '全伤害 +28% · 射击间隔 -12% · 射程 +1.0 格',
        shortTrait: '伤害+28% · 射程+1.0',
        color: '#c77dff',
        unlockVisa: 6,
        maxLevel: 5,
        upgradeRiceCosts: [80, 155, 245, 360],
        damageMul: 1.28,
        intervalMul: 0.88,
        fireRangeDelta: 1.0,
        pelletsBonus: 0,
    },
]);

export const WEAPON_META_DEFS = ARMORY_DEFS;

export const STAGES_PER_CHAPTER = 5;

const STANDARD_ELITE_STAMPS: readonly number[] = Object.freeze([0.34, 0.62, 0.88]);
const MILESTONE_ELITE_STAMPS: readonly number[] = Object.freeze([0.26, 0.50, 0.72, 0.90]);

export const STAGE_THEMES: readonly StageThemeDef[] = Object.freeze([
    Object.freeze({
        index: 0,
        name: '珊瑚隧道',
        tag: '均衡航线',
        atmosphereHex: '#071420',
        accent: '#4aa3ff',
        tankWeightMul: 1.0,
        rusherWeightMul: 1.0,
        spitterWeightMul: 1.0,
    }),
    Object.freeze({
        index: 1,
        name: '旧水站',
        tag: '冲锋鼠潮',
        atmosphereHex: '#061822',
        accent: '#ff7a7a',
        tankWeightMul: 1.0,
        rusherWeightMul: 1.45,
        spitterWeightMul: 1.0,
    }),
    Object.freeze({
        index: 2,
        name: '酸液沟壑',
        tag: '远程弹幕',
        atmosphereHex: '#061c1d',
        accent: '#8ef056',
        tankWeightMul: 1.0,
        rusherWeightMul: 1.0,
        spitterWeightMul: 1.5,
    }),
    Object.freeze({
        index: 3,
        name: '沉船装甲库',
        tag: '厚皮攻坚',
        atmosphereHex: '#0a1424',
        accent: '#c5d3e3',
        tankWeightMul: 1.5,
        rusherWeightMul: 1.0,
        spitterWeightMul: 1.0,
    }),
    Object.freeze({
        index: 4,
        name: '深海闸口',
        tag: '高压混编',
        atmosphereHex: '#05111c',
        accent: '#ffd65a',
        tankWeightMul: 1.25,
        rusherWeightMul: 1.25,
        spitterWeightMul: 1.25,
    }),
]);

export function getStageTheme(stageId: number): StageThemeDef {
    const id = Math.max(1, Math.floor(Number.isFinite(stageId) ? stageId : 1));
    const chapterIdx = Math.floor((id - 1) / STAGES_PER_CHAPTER);
    return STAGE_THEMES[chapterIdx % STAGE_THEMES.length];
}

export function buildStageDef(id: number): StageDef {
    const stageId = Math.max(1, Math.floor(Number.isFinite(id) ? id : 1));
    const chapter = Math.floor((stageId - 1) / STAGES_PER_CHAPTER) + 1;
    const stageInChapter = ((stageId - 1) % STAGES_PER_CHAPTER) + 1;
    const theme = getStageTheme(stageId);
    const isMilestone = stageId % STAGES_PER_CHAPTER === 0;
    const cycle = Math.floor((chapter - 1) / STAGE_THEMES.length);
    const zoneLabel = cycle > 0 ? `${theme.name}·环${cycle + 1}` : theme.name;
    const name = isMilestone ? `${zoneLabel}·守关` : zoneLabel;
    const fullTitle = `第 ${stageId} 关 · ${name}`;

    // Strictly bounded within 60-120s (1-2 minutes) across all infinite stages.
    const rawDuration = 64 + Math.min(chapter - 1, 6) * 6 + (stageInChapter - 1) * 4 + (isMilestone ? 6 : 0);
    const duration = Math.max(60, Math.min(120, rawDuration));

    const n = stageId - 1;
    const baseDifficulty = Math.round(
        (1.0 + Math.min(n, 10) * 0.12 + Math.max(0, n - 10) * 0.08 + (isMilestone ? 0.08 : 0)) * 100,
    ) / 100;
    const riceMul = Math.round((1.0 + n * 0.18 + (isMilestone ? 0.15 : 0)) * 100) / 100;
    const firstClearVisa = isMilestone ? 3 : 2;
    const repeatClearVisa = isMilestone ? 2 : 1;

    return Object.freeze({
        id: stageId,
        chapter,
        stageInChapter,
        themeIndex: theme.index,
        themeName: zoneLabel,
        themeTag: theme.tag,
        isMilestone,
        name,
        fullTitle,
        duration,
        baseDifficulty,
        unlockVisa: 0,
        requiresStage: stageId > 1 ? stageId - 1 : undefined,
        riceMul,
        firstClearVisa,
        repeatClearVisa,
        tankWeightMul: theme.tankWeightMul,
        rusherWeightMul: theme.rusherWeightMul,
        spitterWeightMul: theme.spitterWeightMul,
        eliteStamps: isMilestone ? MILESTONE_ELITE_STAMPS : STANDARD_ELITE_STAMPS,
        desc: `${duration}s · 难度 ×${baseDifficulty.toFixed(2)} · ${theme.tag}${isMilestone ? ' · 节点守关' : ''}`,
    });
}

export const STAGE_DEFS: readonly StageDef[] = Object.freeze(
    Array.from({ length: STAGES_PER_CHAPTER }, (_, i) => buildStageDef(i + 1)),
);

export const HEAT_AFFIX_DEFS: readonly HeatAffixDef[] = Object.freeze([
    {
        id: 'dense_swarm',
        name: '狂暴鼠潮',
        desc: '敌群强韧 +22%，难度 +22%',
        difficultyDelta: 0.22,
        riceBonusPct: 25,
    },
    {
        id: 'armored_tank',
        name: '厚皮装甲',
        desc: '厚皮鼠生命 +1，难度 +20%',
        difficultyDelta: 0.20,
        riceBonusPct: 30,
        tankBonusHp: 1,
    },
    {
        id: 'harsh_gates',
        name: '苛刻闸门',
        desc: '减益门额外 -1，难度 +12%',
        difficultyDelta: 0.12,
        riceBonusPct: 25,
        badGatePenalty: 1,
    },
    {
        id: 'visa_bounty',
        name: '高压通缉',
        desc: '难度 +30%，胜利额外 +1 VISA核心',
        difficultyDelta: 0.30,
        riceBonusPct: 40,
        winBonusVisa: 1,
    },
]);

export const BLESSING_DEFS: readonly BlessingDef[] = Object.freeze([
    {
        id: 'extra_squad_risk',
        name: '鱼群冲锋',
        benefitText: '开局人数 +2',
        costText: '减益门惩罚额外 -1',
        unlockVisa: 0,
        initialUnitsDelta: 2,
        badGatePenalty: 1,
    },
    {
        id: 'overclock_gun',
        name: '过载水压',
        benefitText: '射速提升 22%',
        costText: '小队人数上限 -8',
        unlockVisa: 0,
        intervalMul: 0.78,
        maxUnitsDelta: -8,
    },
    {
        id: 'heavy_caliber',
        name: '重型弹头',
        benefitText: '武器伤害 +35%',
        costText: '射击间隔 +10%',
        unlockVisa: 0,
        damageMul: 1.35,
        intervalMul: 1.1,
    },
    {
        id: 'rice_greed',
        name: '干饭协议',
        benefitText: '结算米饭 +45%',
        costText: '关卡难度 +0.18',
        unlockVisa: 0,
        riceBonusPct: 45,
        difficultyDelta: 0.18,
    },
    {
        id: 'safe_navigator',
        name: '稳健领航',
        benefitText: '增益门额外 +1 人',
        costText: '结算米饭 -10%',
        unlockVisa: 0,
        goodGateBonus: 1,
        riceBonusPct: -10,
    },
    {
        id: 'visa_overdrive',
        name: 'VISA超频',
        benefitText: '伤害 +25% 且射速 +15%',
        costText: '关卡难度 +0.22',
        unlockVisa: 2,
        damageMul: 1.25,
        intervalMul: 0.85,
        difficultyDelta: 0.22,
    },
    {
        id: 'giant_school',
        name: '深海巨群',
        benefitText: '人数上限 +16 且开局 +1',
        costText: '关卡难度 +0.15',
        unlockVisa: 2,
        initialUnitsDelta: 1,
        maxUnitsDelta: 16,
        difficultyDelta: 0.15,
    },
    {
        id: 'core_hunter',
        name: '核心猎手',
        benefitText: '胜利额外 +1 VISA核心',
        costText: '减益门 -1 且难度 +0.20',
        unlockVisa: 3,
        badGatePenalty: 1,
        difficultyDelta: 0.20,
        winBonusVisa: 1,
    },
]);

export const ACHIEVEMENT_DEFS: readonly AchievementDef[] = Object.freeze([
    {
        id: 'first_run',
        name: '初入深海',
        desc: '完成任意 1 局战斗',
        rewardRice: 40,
        rewardVisa: 1,
    },
    {
        id: 'first_win',
        name: '隧道破局',
        desc: '任意站点击败飞飞鼠潮通关',
        rewardRice: 80,
        rewardVisa: 1,
    },
    {
        id: 'kills_50',
        name: '空鼠克星',
        desc: '累计击破 50 只飞飞鼠',
        rewardRice: 60,
        rewardVisa: 1,
    },
    {
        id: 'kills_250',
        name: '深海清道夫',
        desc: '累计击破 250 只飞飞鼠',
        rewardRice: 150,
        rewardVisa: 2,
    },
    {
        id: 'peak_20',
        name: '千鱼之势',
        desc: '单局小队人数峰值达到 20',
        rewardRice: 80,
        rewardVisa: 1,
    },
    {
        id: 'heat_win',
        name: '逆境行者',
        desc: '携带至少 2 个危险词条通关',
        rewardRice: 120,
        rewardVisa: 2,
    },
    {
        id: 'clear_stage2',
        name: '渐入佳境',
        desc: '通关第 2 关',
        rewardRice: 140,
        rewardVisa: 2,
    },
    {
        id: 'clear_stage3',
        name: '首区主宰',
        desc: '通关第 5 关 · 首个节点守关',
        rewardRice: 240,
        rewardVisa: 3,
    },
]);

const DEFAULT_UNLOCKED_BLESSINGS: BlessingId[] = BLESSING_DEFS
    .filter(b => b.unlockVisa <= 0)
    .map(b => b.id);

export function createDefaultMetaSave(): MetaSave {
    return {
        version: 1,
        rice: 0,
        visaCores: 0,
        visaCharge: 0,
        selectedHero: 'fish',
        selectedWeapon: 'bushaoxin',
        talents: {
            squad_start: 0,
            squad_cap: 0,
            firepower: 0,
            fire_rate: 0,
            fire_range: 0,
            rice_yield: 0,
        },
        unlockedWeapons: ['bushaoxin'],
        weaponLevels: {
            bushaoxin: 1,
            shaoxin: 1,
            hangbao: 1,
            hongwen: 1,
            dajieguo: 1,
        },
        equippedWeapon: 'bushaoxin',
        highestClearedStage: 0,
        unlockedStages: [1],
        clearedStages: [],
        selectedStage: 1,
        activeAffixes: [],
        seedMode: 'fixed',
        unlockedBlessings: DEFAULT_UNLOCKED_BLESSINGS.slice(),
        achievements: [],
        stats: {
            runs: 0,
            wins: 0,
            totalKills: 0,
            bestScore: 0,
            bestPeakUnits: 0,
            totalRiceEarned: 0,
            totalVisaEarned: 0,
        },
    };
}

function cloneMetaSave(save: MetaSave): MetaSave {
    const selectedWeapon = save.selectedWeapon ?? save.equippedWeapon ?? 'bushaoxin';
    return {
        version: 1,
        rice: save.rice,
        visaCores: save.visaCores,
        visaCharge: save.visaCharge,
        selectedHero: save.selectedHero,
        selectedWeapon,
        talents: { ...save.talents },
        unlockedWeapons: save.unlockedWeapons.slice(),
        weaponLevels: { ...save.weaponLevels },
        equippedWeapon: selectedWeapon,
        highestClearedStage: save.highestClearedStage,
        unlockedStages: save.unlockedStages.slice(),
        clearedStages: save.clearedStages.slice(),
        selectedStage: save.selectedStage,
        activeAffixes: save.activeAffixes.slice(),
        seedMode: save.seedMode,
        unlockedBlessings: save.unlockedBlessings.slice(),
        achievements: save.achievements.slice(),
        stats: { ...save.stats },
    };
}

function nonNegInt(v: unknown, fallback = 0): number {
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : fallback;
}

function uniqueNumbers(arr: unknown, min: number, max: number, mustInclude: number[]): number[] {
    const out = new Set<number>(mustInclude);
    if (Array.isArray(arr)) {
        for (const v of arr) {
            if (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max) out.add(v);
        }
    }
    return Array.from(out).sort((a, b) => a - b);
}

export function sanitizeMetaSave(raw: unknown): MetaSave {
    const def = createDefaultMetaSave();
    if (!raw || typeof raw !== 'object') return def;
    const obj = raw as Record<string, unknown>;
    const rawTalents = (obj.talents && typeof obj.talents === 'object') ? obj.talents as Record<string, unknown> : {};
    const talents = { ...def.talents };
    for (const t of TALENT_DEFS) {
        talents[t.id] = Math.min(t.maxLevel, nonNegInt(rawTalents[t.id], 0));
    }

    const validWeaponIds = new Set<WeaponId>(ARMORY_DEFS.map(w => w.id));
    const mapWeaponToken = (v: unknown): WeaponId | null => {
        if (typeof v === 'string' && validWeaponIds.has(v as WeaponId)) return v as WeaponId;
        if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < ARMORY_DEFS.length) {
            return ARMORY_DEFS[v].id;
        }
        return null;
    };
    const unlockedSet = new Set<WeaponId>(['bushaoxin']);
    if (Array.isArray(obj.unlockedWeapons)) {
        for (const item of obj.unlockedWeapons) {
            const wid = mapWeaponToken(item);
            if (wid) unlockedSet.add(wid);
        }
    }
    const unlockedWeapons: WeaponId[] = ARMORY_DEFS
        .map(w => w.id)
        .filter(id => unlockedSet.has(id));

    const weaponLevels: Record<WeaponId, number> = { ...def.weaponLevels };
    if (Array.isArray(obj.weaponLevels)) {
        for (let i = 0; i < Math.min(obj.weaponLevels.length, ARMORY_DEFS.length); i++) {
            const w = ARMORY_DEFS[i];
            weaponLevels[w.id] = Math.max(1, Math.min(w.maxLevel, nonNegInt(obj.weaponLevels[i], 1)));
        }
    } else if (obj.weaponLevels && typeof obj.weaponLevels === 'object') {
        const rawLvObj = obj.weaponLevels as Record<string, unknown>;
        for (const w of ARMORY_DEFS) {
            weaponLevels[w.id] = Math.max(1, Math.min(w.maxLevel, nonNegInt(rawLvObj[w.id], 1)));
        }
    }

    const candWeapon = mapWeaponToken(obj.selectedWeapon ?? obj.equippedWeapon);
    const selectedWeapon: WeaponId = candWeapon && unlockedSet.has(candWeapon) ? candWeapon : 'bushaoxin';
    const equippedWeapon: WeaponId = selectedWeapon;

    const MAX_TRACKED_STAGE = 9999;
    const rawCleared = uniqueNumbers(obj.clearedStages, 1, MAX_TRACKED_STAGE, []);
    const maxFromCleared = rawCleared.length > 0 ? rawCleared[rawCleared.length - 1] : 0;
    const highestClearedStage = Math.min(
        MAX_TRACKED_STAGE,
        Math.max(nonNegInt(obj.highestClearedStage, 0), maxFromCleared),
    );
    const maxUnlockedStage = highestClearedStage + 1;
    const clearedStages = Array.from(
        new Set<number>([
            ...rawCleared,
            ...Array.from({ length: highestClearedStage }, (_, i) => i + 1),
        ]),
    ).sort((a, b) => a - b);
    const unlockedStages = Array.from({ length: maxUnlockedStage }, (_, i) => i + 1);
    const selRaw = nonNegInt(obj.selectedStage, maxUnlockedStage);
    const selectedStage = selRaw >= 1 && selRaw <= maxUnlockedStage ? selRaw : maxUnlockedStage;

    const validAffixIds = new Set<AffixId>(HEAT_AFFIX_DEFS.map(a => a.id));
    const activeAffixes: AffixId[] = [];
    if (Array.isArray(obj.activeAffixes)) {
        for (const a of obj.activeAffixes) {
            if (typeof a === 'string' && validAffixIds.has(a as AffixId) && activeAffixes.indexOf(a as AffixId) < 0) {
                activeAffixes.push(a as AffixId);
            }
        }
    }

    const validBlessingIds = new Set<BlessingId>(BLESSING_DEFS.map(b => b.id));
    const unlockedBlessings: BlessingId[] = DEFAULT_UNLOCKED_BLESSINGS.slice();
    if (Array.isArray(obj.unlockedBlessings)) {
        for (const b of obj.unlockedBlessings) {
            if (typeof b === 'string' && validBlessingIds.has(b as BlessingId) && unlockedBlessings.indexOf(b as BlessingId) < 0) {
                unlockedBlessings.push(b as BlessingId);
            }
        }
    }

    const validAchIds = new Set<AchievementId>(ACHIEVEMENT_DEFS.map(a => a.id));
    const achievements: AchievementId[] = [];
    if (Array.isArray(obj.achievements)) {
        for (const a of obj.achievements) {
            if (typeof a === 'string' && validAchIds.has(a as AchievementId) && achievements.indexOf(a as AchievementId) < 0) {
                achievements.push(a as AchievementId);
            }
        }
    }

    const legacyHeroMap: Record<string, HeroId> = {
        deepseek: 'fish',
        chatgpt: 'dragon',
        claude: 'book',
        gemini: 'cat',
        grok: 'axe',
    };
    const validHeroIds = new Set<HeroId>(HERO_DEFS.map(h => h.id));
    const rawHero = typeof obj.selectedHero === 'string'
        ? (legacyHeroMap[obj.selectedHero] ?? obj.selectedHero)
        : 'fish';
    const selectedHero: HeroId = validHeroIds.has(rawHero as HeroId)
        ? (rawHero as HeroId)
        : 'fish';

    const rawStats = (obj.stats && typeof obj.stats === 'object') ? obj.stats as Record<string, unknown> : {};
    return {
        version: 1,
        rice: nonNegInt(obj.rice, 0),
        visaCores: nonNegInt(obj.visaCores, 0),
        visaCharge: Math.min(VISA_CHARGE_MAX - 1, nonNegInt(obj.visaCharge, 0)),
        selectedHero,
        selectedWeapon,
        talents,
        unlockedWeapons,
        weaponLevels,
        equippedWeapon,
        highestClearedStage,
        unlockedStages,
        clearedStages,
        selectedStage,
        activeAffixes,
        seedMode: 'fixed',
        unlockedBlessings,
        achievements,
        stats: {
            runs: nonNegInt(rawStats.runs, 0),
            wins: nonNegInt(rawStats.wins, 0),
            totalKills: nonNegInt(rawStats.totalKills, 0),
            bestScore: nonNegInt(rawStats.bestScore, 0),
            bestPeakUnits: nonNegInt(rawStats.bestPeakUnits, 0),
            totalRiceEarned: nonNegInt(rawStats.totalRiceEarned, 0),
            totalVisaEarned: nonNegInt(rawStats.totalVisaEarned, 0),
        },
    };
}

export function getHeroDef(id: HeroId | string | undefined): HeroDef {
    return HERO_DEFS.find(h => h.id === id) ?? HERO_DEFS[0];
}

export function selectMetaHero(save: MetaSave, id: HeroId): MetaActionResult {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return { ok: false, reason: '未知英雄角色', save };
    if (save.selectedHero === id) return { ok: true, save };
    const next = cloneMetaSave(save);
    next.selectedHero = id;
    return { ok: true, save: next };
}

export function getTalentDef(id: TalentId): TalentDef {
    const def = TALENT_DEFS.find(t => t.id === id);
    if (!def) throw new Error(`Unknown talent id: ${id}`);
    return def;
}

export function getStageDef(id: number): StageDef {
    return buildStageDef(id);
}

export function getStageChapterList(chapterIndex: number): StageDef[] {
    const ch = Math.max(0, Math.floor(Number.isFinite(chapterIndex) ? chapterIndex : 0));
    const startId = ch * STAGES_PER_CHAPTER + 1;
    return Array.from({ length: STAGES_PER_CHAPTER }, (_, i) => buildStageDef(startId + i));
}

export function getMaxUnlockedStage(save: MetaSave): number {
    const maxCleared = Math.max(
        save.highestClearedStage ?? 0,
        save.clearedStages.length > 0 ? Math.max(...save.clearedStages) : 0,
    );
    return Math.max(1, maxCleared + 1);
}

export function isStageUnlocked(save: MetaSave, stageId: number): boolean {
    return Number.isInteger(stageId) && stageId >= 1 && stageId <= getMaxUnlockedStage(save);
}

export function isStageCleared(save: MetaSave, stageId: number): boolean {
    if (!Number.isInteger(stageId) || stageId < 1) return false;
    return stageId <= (save.highestClearedStage ?? 0) || save.clearedStages.indexOf(stageId) >= 0;
}

export function resolveWeaponDef(idOrTier: WeaponId | string | number | undefined): ArmoryWeaponDef | null {
    if (typeof idOrTier === 'number' && Number.isInteger(idOrTier)) {
        return ARMORY_DEFS.find(w => w.tier === idOrTier) ?? null;
    }
    if (typeof idOrTier === 'string') {
        return ARMORY_DEFS.find(w => w.id === idOrTier || w.asset === idOrTier) ?? null;
    }
    return null;
}

export function getArmoryDef(idOrTier?: WeaponId | string | number): ArmoryWeaponDef {
    return resolveWeaponDef(idOrTier) ?? ARMORY_DEFS[0];
}

export const getWeaponMetaDef = getArmoryDef;

export function isWeaponUnlocked(save: MetaSave, idOrTier: WeaponId | string | number): boolean {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return false;
    return save.unlockedWeapons.indexOf(def.id) >= 0;
}

export function getWeaponLevel(save: MetaSave, idOrTier: WeaponId | string | number): number {
    const def = getArmoryDef(idOrTier);
    return save.weaponLevels[def.id] ?? 1;
}

export function getBlessingDef(id: BlessingId): BlessingDef | null {
    return BLESSING_DEFS.find(b => b.id === id) ?? null;
}

export function getTalentUpgradeCost(save: MetaSave, id: TalentId): number | null {
    const def = getTalentDef(id);
    const lv = save.talents[id] ?? 0;
    if (lv >= def.maxLevel) return null;
    return def.costs[lv] ?? null;
}

export function getWeaponUpgradeCost(save: MetaSave, idOrTier: WeaponId | string | number): number | null {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return null;
    const lv = save.weaponLevels[def.id] ?? 1;
    if (lv >= def.maxLevel) return null;
    return def.upgradeRiceCosts[lv - 1] ?? null;
}

export function getWeaponLevelMuls(level: number): { dmgMul: number; intMul: number } {
    const lv = Math.max(1, Math.min(5, Math.round(level)));
    return {
        dmgMul: Math.round((1 + (lv - 1) * 0.12) * 100) / 100,
        intMul: Math.max(0.75, Math.round((1 - (lv - 1) * 0.03) * 100) / 100),
    };
}

export function upgradeMetaTalent(save: MetaSave, id: TalentId): MetaActionResult {
    const cost = getTalentUpgradeCost(save, id);
    if (cost === null) return { ok: false, reason: '该天赋已满级', save };
    if (save.rice < cost) return { ok: false, reason: `米饭不足（需要 ${cost}）`, save };
    const next = cloneMetaSave(save);
    next.rice -= cost;
    next.talents[id] += 1;
    return { ok: true, save: next };
}

export function respecMetaTalents(save: MetaSave): MetaActionResult & { refunded: number } {
    let refunded = 0;
    for (const def of TALENT_DEFS) {
        const lv = save.talents[def.id] ?? 0;
        for (let i = 0; i < lv; i++) {
            refunded += def.costs[i] ?? 0;
        }
    }
    if (refunded <= 0) return { ok: false, reason: '当前没有可返还的天赋', save, refunded: 0 };
    const next = cloneMetaSave(save);
    next.rice += refunded;
    for (const def of TALENT_DEFS) next.talents[def.id] = 0;
    return { ok: true, save: next, refunded };
}

export function unlockMetaWeapon(save: MetaSave, idOrTier: WeaponId | string | number): MetaActionResult {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return { ok: false, reason: '未知武器', save };
    if (save.unlockedWeapons.indexOf(def.id) >= 0) return { ok: false, reason: '武器已解锁', save };
    if (save.visaCores < def.unlockVisa) {
        return { ok: false, reason: `VISA核心不足（需要 ${def.unlockVisa}）`, save };
    }
    const next = cloneMetaSave(save);
    next.visaCores -= def.unlockVisa;
    next.unlockedWeapons.push(def.id);
    next.unlockedWeapons = ARMORY_DEFS.map(w => w.id).filter(id => next.unlockedWeapons.indexOf(id) >= 0);
    next.selectedWeapon = def.id;
    next.equippedWeapon = def.id;
    return { ok: true, save: next };
}

export function equipMetaWeapon(save: MetaSave, idOrTier: WeaponId | string | number): MetaActionResult {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return { ok: false, reason: '未知武器', save };
    if (save.unlockedWeapons.indexOf(def.id) < 0) return { ok: false, reason: '请先用 VISA核心解锁该武器', save };
    if (save.selectedWeapon === def.id) return { ok: true, save };
    const next = cloneMetaSave(save);
    next.selectedWeapon = def.id;
    next.equippedWeapon = def.id;
    return { ok: true, save: next };
}

export const selectMetaWeapon = equipMetaWeapon;

export function upgradeMetaWeapon(save: MetaSave, idOrTier: WeaponId | string | number): MetaActionResult {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return { ok: false, reason: '未知武器', save };
    if (save.unlockedWeapons.indexOf(def.id) < 0) return { ok: false, reason: '请先解锁武器再强化', save };
    const cost = getWeaponUpgradeCost(save, def.id);
    if (cost === null) return { ok: false, reason: '武器已满级', save };
    if (save.rice < cost) return { ok: false, reason: `米饭不足（需要 ${cost}）`, save };
    const next = cloneMetaSave(save);
    next.rice -= cost;
    next.weaponLevels[def.id] = (next.weaponLevels[def.id] ?? 1) + 1;
    return { ok: true, save: next };
}

export function unlockMetaStage(save: MetaSave, stageId: number): MetaActionResult {
    if (!Number.isInteger(stageId) || stageId < 1) return { ok: false, reason: '未知关卡', save };
    const maxUnlocked = getMaxUnlockedStage(save);
    if (stageId > maxUnlocked) {
        return { ok: false, reason: `需先通关第 ${stageId - 1} 关`, save };
    }
    const next = cloneMetaSave(save);
    if (next.unlockedStages.indexOf(stageId) < 0) {
        next.unlockedStages.push(stageId);
        next.unlockedStages.sort((a, b) => a - b);
    }
    next.selectedStage = stageId;
    return { ok: true, save: next };
}

export function selectMetaStage(save: MetaSave, stageId: number): MetaActionResult {
    if (!Number.isInteger(stageId) || stageId < 1) return { ok: false, reason: '未知关卡', save };
    if (!isStageUnlocked(save, stageId)) {
        return { ok: false, reason: `需先通关第 ${stageId - 1} 关才可解锁`, save };
    }
    const next = cloneMetaSave(save);
    next.selectedStage = stageId;
    return { ok: true, save: next };
}

export function toggleMetaAffix(save: MetaSave, id: AffixId): MetaActionResult {
    const next = cloneMetaSave(save);
    const idx = next.activeAffixes.indexOf(id);
    if (idx >= 0) next.activeAffixes.splice(idx, 1);
    else next.activeAffixes.push(id);
    return { ok: true, save: next };
}

export function setMetaSeedMode(save: MetaSave, mode: SeedMode): MetaActionResult {
    const next = cloneMetaSave(save);
    next.seedMode = mode;
    return { ok: true, save: next };
}

export function unlockMetaBlessing(save: MetaSave, id: BlessingId): MetaActionResult {
    const def = getBlessingDef(id);
    if (!def) return { ok: false, reason: '未知祝福', save };
    if (save.unlockedBlessings.indexOf(id) >= 0) return { ok: false, reason: '祝福已解锁', save };
    if (save.visaCores < def.unlockVisa) {
        return { ok: false, reason: `VISA核心不足（需要 ${def.unlockVisa}）`, save };
    }
    const next = cloneMetaSave(save);
    next.visaCores -= def.unlockVisa;
    next.unlockedBlessings.push(id);
    return { ok: true, save: next };
}

export function spendRerollBlessing(save: MetaSave): MetaActionResult {
    if (save.rice < BLESSING_REROLL_RICE) {
        return { ok: false, reason: `米饭不足（刷新需 ${BLESSING_REROLL_RICE}）`, save };
    }
    const next = cloneMetaSave(save);
    next.rice -= BLESSING_REROLL_RICE;
    return { ok: true, save: next };
}

/** Deterministic full-server seed bound strictly to stageId so Stage N is identical for all players. */
export function getStageSeed(stageId: number): { label: string; enemySeed: number; gateSeed: number } {
    const n = Math.max(1, Math.floor(Number.isFinite(stageId) ? stageId : 1));
    const enemySeed = (Math.imul(n ^ 0x51f15e1d, 2654435761) ^ 0x13579bdf) >>> 0;
    const gateSeed = (Math.imul(n ^ 0x9e3779b9, 2246822519) ^ 0x2468ace1) >>> 0;
    return {
        label: `第${n}关 · 全服同图`,
        enemySeed,
        gateSeed,
    };
}

export function getDailySeed(date = new Date()): { label: string; enemySeed: number; gateSeed: number } {
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const d = date.getUTCDate();
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const label = `${y}${pad(m)}${pad(d)}`;
    const base = y * 10000 + m * 100 + d;
    return {
        label,
        enemySeed: (base * 2654435761) >>> 0,
        gateSeed: ((base ^ 0x9e3779b9) * 2246822519) >>> 0,
    };
}

export function rollBlessingOffer(save: MetaSave, rng: () => number = Math.random): BlessingDef[] {
    const pool = BLESSING_DEFS.filter(b => save.unlockedBlessings.indexOf(b.id) >= 0);
    const list = pool.length > 0 ? pool.slice() : BLESSING_DEFS.filter(b => b.unlockVisa <= 0);
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
    }
    return list.slice(0, Math.min(3, list.length));
}

export function computeMetaOverview(
    save: MetaSave,
    heroOverride?: HeroId,
    weaponOverride?: WeaponId | string | number,
): MetaOverview {
    const stageDef = getStageDef(save.selectedStage);
    const heroDef = getHeroDef(heroOverride ?? save.selectedHero);
    const weaponDef = getArmoryDef(weaponOverride ?? save.selectedWeapon ?? save.equippedWeapon);
    let difficulty = stageDef.baseDifficulty;
    let ricePct = (save.talents.rice_yield ?? 0) * 15 + (heroDef.riceBonusPct ?? 0);
    for (const affixId of save.activeAffixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (!affix) continue;
        difficulty += affix.difficultyDelta;
        ricePct += affix.riceBonusPct;
    }
    const wLv = getWeaponLevel(save, weaponDef.id);
    const wLvMuls = getWeaponLevelMuls(wLv);
    const baseDmg = (1 + (save.talents.firepower ?? 0) * 0.18)
        * (heroDef.damageMul ?? 1)
        * (weaponDef.damageMul ?? 1)
        * wLvMuls.dmgMul;
    const baseInt = (1 - (save.talents.fire_rate ?? 0) * 0.07)
        * (heroDef.intervalMul ?? 1)
        * (weaponDef.intervalMul ?? 1)
        * wLvMuls.intMul;
    const rawRange = 5.5
        + (save.talents.fire_range ?? 0) * 0.45
        + (heroDef.fireRangeDelta ?? 0)
        + (weaponDef.fireRangeDelta ?? 0);
    return {
        initialUnits: Math.max(1, 1 + (save.talents.squad_start ?? 0) + (heroDef.initialUnitsDelta ?? 0)),
        maxUnits: Math.max(12, 40 + (save.talents.squad_cap ?? 0) * 8 + (heroDef.maxUnitsDelta ?? 0)),
        damageMul: Math.round(baseDmg * 100) / 100,
        intervalMul: Math.max(0.45, Math.round(baseInt * 100) / 100),
        fireRange: Math.max(3.5, Math.round(rawRange * 100) / 100),
        difficulty: Math.round(difficulty * 100) / 100,
        riceMultiplier: Math.round(stageDef.riceMul * Math.max(0.5, 1 + ricePct / 100) * 100) / 100,
        equippedWeaponId: weaponDef.id,
        equippedWeaponTier: weaponDef.tier,
        equippedWeaponLevel: wLv,
    };
}

export function buildRunConfigFromMeta(
    save: MetaSave,
    blessingId: BlessingId | null,
    nowMs = Date.now(),
): RunConfig {
    void nowMs;
    const stageDef = getStageDef(save.selectedStage);
    const heroDef = getHeroDef(save.selectedHero);
    const weaponDef = getArmoryDef(save.selectedWeapon ?? save.equippedWeapon);
    const blessing = blessingId ? getBlessingDef(blessingId) : null;
    const overview = computeMetaOverview(save);

    let initialUnits = overview.initialUnits;
    let maxUnits = overview.maxUnits;
    let damageMul = overview.damageMul;
    let intervalMul = overview.intervalMul;
    let difficulty = overview.difficulty;
    let goodGateBonus = heroDef.goodGateBonus ?? 0;
    let badGatePenalty = 0;
    let tankBonusHp = 0;

    for (const affixId of save.activeAffixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (!affix) continue;
        tankBonusHp += affix.tankBonusHp ?? 0;
        badGatePenalty += affix.badGatePenalty ?? 0;
    }

    let ricePct = (save.talents.rice_yield ?? 0) * 15 + (heroDef.riceBonusPct ?? 0);
    for (const affixId of save.activeAffixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (affix) ricePct += affix.riceBonusPct;
    }

    if (blessing) {
        initialUnits = Math.max(1, initialUnits + (blessing.initialUnitsDelta ?? 0));
        maxUnits = Math.max(12, maxUnits + (blessing.maxUnitsDelta ?? 0));
        if (blessing.damageMul) damageMul *= blessing.damageMul;
        if (blessing.intervalMul) intervalMul *= blessing.intervalMul;
        goodGateBonus += blessing.goodGateBonus ?? 0;
        badGatePenalty += blessing.badGatePenalty ?? 0;
        difficulty += blessing.difficultyDelta ?? 0;
        ricePct += blessing.riceBonusPct ?? 0;
    }

    const stageSeed = getStageSeed(stageDef.id);
    const enemySeed = stageSeed.enemySeed;
    const gateSeed = stageSeed.gateSeed;
    const seedLabel = stageSeed.label;

    const riceMultiplier = Math.round(stageDef.riceMul * Math.max(0.5, 1 + ricePct / 100) * 100) / 100;
    const blessingName = blessing ? blessing.name : '无祝福';
    const fireRangeBonus = Math.round((
        (save.talents.fire_range ?? 0) * 0.45
        + (heroDef.fireRangeDelta ?? 0)
        + (weaponDef.fireRangeDelta ?? 0)
    ) * 100) / 100;

    return {
        stage: stageDef.id,
        stageName: stageDef.fullTitle,
        heroId: heroDef.id,
        heroName: heroDef.name,
        heroAsset: heroDef.asset,
        weaponId: weaponDef.id,
        weaponName: weaponDef.name,
        weaponAsset: weaponDef.asset,
        weaponColor: weaponDef.color,
        blessingId: blessing ? blessing.id : null,
        blessingName,
        seedLabel,
        riceMultiplier,
        runMods: {
            initialUnits,
            maxUnits,
            startingWeaponTier: 0,
            damageMul: Math.round(damageMul * 1000) / 1000,
            intervalMul: Math.max(0.40, Math.round(intervalMul * 1000) / 1000),
            fireRangeBonus,
            difficulty: Math.round(difficulty * 1000) / 1000,
            stageDifficulty: stageDef.baseDifficulty,
            duration: stageDef.duration,
            enemySeed,
            gateSeed,
            tankWeightMul: stageDef.tankWeightMul,
            rusherWeightMul: stageDef.rusherWeightMul,
            spitterWeightMul: stageDef.spitterWeightMul,
            eliteStamps: stageDef.eliteStamps,
            goodGateBonus,
            badGatePenalty,
            tankBonusHp,
            stageName: stageDef.fullTitle,
            blessingName,
            heroId: heroDef.id,
            heroName: heroDef.name,
            heroAsset: heroDef.asset,
            weaponId: weaponDef.id,
            weaponName: weaponDef.name,
            weaponAsset: weaponDef.asset,
            weaponColor: weaponDef.color,
            weaponPelletsBonus: weaponDef.pelletsBonus ?? 0,
        },
    };
}

export function settleMetaRun(
    save: MetaSave,
    summary: RunSummaryInput,
): { nextSave: MetaSave; settlement: RunSettlement } {
    const next = cloneMetaSave(save);
    const stageDef = getStageDef(summary.stage);
    const heroDef = getHeroDef(summary.heroId ?? next.selectedHero);
    const blessing = summary.blessingId ? getBlessingDef(summary.blessingId) : null;

    next.stats.runs += 1;
    if (summary.won) next.stats.wins += 1;
    next.stats.totalKills += Math.max(0, Math.floor(summary.kills));
    next.stats.bestScore = Math.max(next.stats.bestScore, Math.floor(summary.score));
    next.stats.bestPeakUnits = Math.max(next.stats.bestPeakUnits, Math.floor(summary.peakUnits));

    let ricePct = (next.talents.rice_yield ?? 0) * 15 + (heroDef.riceBonusPct ?? 0);
    for (const affixId of summary.affixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (affix) ricePct += affix.riceBonusPct;
    }
    if (blessing?.riceBonusPct) ricePct += blessing.riceBonusPct;

    const riceMul = stageDef.riceMul * Math.max(0.5, 1 + ricePct / 100);
    const elapsedPart = Math.max(0, summary.elapsed) * 0.6;
    const killPart = Math.max(0, summary.kills) * 1.4;
    const clearPart = summary.won ? (28 + stageDef.id * 12) : 6;
    const riceBase = Math.max(8, Math.round(elapsedPart + killPart + clearPart));
    const riceEarned = Math.max(8, Math.round(riceBase * riceMul));
    const riceBonus = Math.max(0, riceEarned - riceBase);

    let visaFromClear = 0;
    let visaFromAffixAndBlessing = 0;
    let unlockedNextStage: number | null = null;
    if (summary.won) {
        const firstClear = !isStageCleared(next, stageDef.id);
        if (firstClear) {
            if (next.clearedStages.indexOf(stageDef.id) < 0) {
                next.clearedStages.push(stageDef.id);
                next.clearedStages.sort((a, b) => a - b);
            }
            visaFromClear = stageDef.firstClearVisa;
        } else {
            visaFromClear = stageDef.repeatClearVisa;
        }
        if (stageDef.id > next.highestClearedStage) {
            next.highestClearedStage = stageDef.id;
            const nextStageId = stageDef.id + 1;
            unlockedNextStage = nextStageId;
            if (next.unlockedStages.indexOf(nextStageId) < 0) {
                next.unlockedStages.push(nextStageId);
                next.unlockedStages.sort((a, b) => a - b);
            }
            if (next.selectedStage === stageDef.id) {
                next.selectedStage = nextStageId;
            }
        }
        for (const affixId of summary.affixes) {
            const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
            if (affix?.winBonusVisa) visaFromAffixAndBlessing += affix.winBonusVisa;
        }
        if (blessing?.winBonusVisa) visaFromAffixAndBlessing += blessing.winBonusVisa;
    }

    const chargeBefore = next.visaCharge;
    let visaFromCharge = 0;
    let chargeTriggered = false;
    if (!summary.won && (summary.elapsed >= VISA_CHARGE_MIN_ELAPSED || summary.kills >= VISA_CHARGE_MIN_KILLS)) {
        next.visaCharge += 1;
        if (next.visaCharge >= VISA_CHARGE_MAX) {
            next.visaCharge -= VISA_CHARGE_MAX;
            visaFromCharge = 1;
            chargeTriggered = true;
        }
    }
    const chargeAfter = next.visaCharge;

    // Check achievement unlocks against updated stats & current run summary.
    const newAchievements: AchievementId[] = [];
    let riceFromAchievements = 0;
    let visaFromAchievements = 0;
    const checkAch = (id: AchievementId, condition: boolean) => {
        if (!condition || next.achievements.indexOf(id) >= 0) return;
        const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
        if (!def) return;
        next.achievements.push(id);
        newAchievements.push(id);
        riceFromAchievements += def.rewardRice;
        visaFromAchievements += def.rewardVisa;
    };

    checkAch('first_run', next.stats.runs >= 1);
    checkAch('first_win', summary.won);
    checkAch('kills_50', next.stats.totalKills >= 50);
    checkAch('kills_250', next.stats.totalKills >= 250);
    checkAch('peak_20', summary.peakUnits >= 20);
    checkAch('heat_win', summary.won && summary.affixes.length >= 2);
    checkAch('clear_stage2', next.highestClearedStage >= 2);
    checkAch('clear_stage3', next.highestClearedStage >= 5);

    const totalRiceAdded = riceEarned + riceFromAchievements;
    const visaEarned = visaFromClear + visaFromAffixAndBlessing + visaFromCharge + visaFromAchievements;
    next.rice += totalRiceAdded;
    next.visaCores += visaEarned;
    next.stats.totalRiceEarned += totalRiceAdded;
    next.stats.totalVisaEarned += visaEarned;

    return {
        nextSave: next,
        settlement: {
            won: summary.won,
            stage: stageDef.id,
            stageName: stageDef.name,
            blessingName: blessing ? blessing.name : '无祝福',
            riceBase,
            riceBonus,
            riceEarned,
            visaFromClear,
            visaFromAffixAndBlessing,
            visaFromCharge,
            visaFromAchievements,
            visaEarned,
            riceFromAchievements,
            chargeBefore,
            chargeAfter,
            chargeTriggered,
            newAchievements,
            unlockedNextStage,
        },
    };
}

export function computeNextGoalHint(save: MetaSave): { text: string; targetPage: 'talents' | 'weapons' | 'stages' | 'archive' } {
    // Prefer affordable weapon or rare blessing unlock with VISA cores first, then cheapest talent/weapon upgrade.
    for (const w of ARMORY_DEFS) {
        if (save.unlockedWeapons.indexOf(w.id) < 0 && save.visaCores >= w.unlockVisa) {
            return { text: `可花费 ${w.unlockVisa} VISA核心解锁「${w.name}」！`, targetPage: 'weapons' };
        }
    }
    for (const b of BLESSING_DEFS) {
        if (b.unlockVisa > 0 && save.unlockedBlessings.indexOf(b.id) < 0 && save.visaCores >= b.unlockVisa) {
            return { text: `可花费 ${b.unlockVisa} VISA核心解锁祝福「${b.name}」！`, targetPage: 'archive' };
        }
    }

    let bestTalent: { name: string; cost: number } | null = null;
    for (const t of TALENT_DEFS) {
        const cost = getTalentUpgradeCost(save, t.id);
        if (cost !== null && (!bestTalent || cost < bestTalent.cost)) {
            bestTalent = { name: t.name, cost };
        }
    }
    if (bestTalent) {
        if (save.rice >= bestTalent.cost) {
            return { text: `米饭充足：可升级天赋「${bestTalent.name}」(${bestTalent.cost})`, targetPage: 'talents' };
        }
        return {
            text: `距离升级「${bestTalent.name}」还差 ${bestTalent.cost - save.rice} 米饭`,
            targetPage: 'talents',
        };
    }

    const eqCost = getWeaponUpgradeCost(save, save.selectedWeapon);
    if (eqCost !== null) {
        const wName = getArmoryDef(save.selectedWeapon).name;
        return {
            text: save.rice >= eqCost
                ? `可强化「${wName}」(${eqCost} 米饭)`
                : `距离强化「${wName}」还差 ${eqCost - save.rice} 米饭`,
            targetPage: 'weapons',
        };
    }

    const nextStage = getMaxUnlockedStage(save);
    return { text: `前往挑战第 ${nextStage} 关，冲刺更高通关榜！`, targetPage: 'stages' };
}
