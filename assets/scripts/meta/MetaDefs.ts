import { HERO_SKILL_LOADOUTS, stageHpMultiplier } from '../core/ZombieGateConfig';
import type {
    AchievementDef, AchievementMilestoneDef, ArmoryWeaponDef, BlessingDef, BlessingId, HeatAffixDef, HeroDef,
    StageDef, StageThemeDef, TalentDef,
} from './MetaTypes';

export const VISA_CHARGE_MAX = 3;
export const VISA_CHARGE_MIN_ELAPSED = 12;
export const VISA_CHARGE_MIN_KILLS = 5;
export const BLESSING_REROLL_RICE = 15;
export const TUTORIAL_REWARD_RICE = 60;
export const DEV_DEBUG_RICE_GRANT = 99999;
export const DEV_DEBUG_VISA_GRANT = 99;
export const DAILY_REPEAT_VISA_CAP = 3;
export const DAILY_FREE_ATTEMPTS = 2;
export const DAILY_CLEAR_REWARD_VISA = 2;
export const DAILY_CLEAR_REWARD_RICE = 180;
export const SIDEBAR_DAILY_RICE_BONUS = 120;
export const TUTORIAL_TIP_IDS: readonly string[] = Object.freeze([
    'blessing_intro',
    'guardian_choice',
    'rusher_dash',
    'spitter_proj',
    'elite_king',
    'weapon_unlock_ready',
    'control_hint',
]);

export const HERO_MAX_LEVEL = 5;
export const HERO_UPGRADE_RICE_COSTS: readonly number[] = Object.freeze([45, 95, 160, 240]);
export const HERO_LEVEL_DAMAGE_STEP = 0.10;
export const HERO_LEVEL_MAX_UNITS_STEP = 2;
export const HERO_LEVEL_RICE_PCT_STEP = 5;
export const HERO_LEVEL_SKILL_STEP = 0.12;
export const HERO_AWAKEN_SKILL_STEP = 0.22;

export const MAX_AWAKEN_LEVEL = 99;
export const TALENT_AWAKEN_BASE_VISA = 2;
export const TALENT_AWAKEN_STEP_VISA = 2;
export const WEAPON_AWAKEN_BASE_VISA = 3;
export const WEAPON_AWAKEN_STEP_VISA = 2;
export const HERO_AWAKEN_BASE_VISA = 3;
export const HERO_AWAKEN_STEP_VISA = 2;

export const WEAPON_AWAKEN_DAMAGE_STEP = 0.28;
export const WEAPON_AWAKEN_INTERVAL_FACTOR = 0.95;
export const WEAPON_AWAKEN_RANGE_STEP = 0.30;

export const HERO_DEFS: readonly HeroDef[] = Object.freeze([
    {
        id: 'fish',
        tier: 0,
        name: '大肥鱼',
        codename: '深海旅者',
        role: '均衡领航',
        asset: 'fish',
        accent: '#4aa3ff',
        unlockVisa: 0,
        skills: HERO_SKILL_LOADOUTS.fish,
        skillSummary: '1技 · 深海巨浪',
        passiveTitle: '深海全能',
        passiveDesc: '增益门额外 +1 人 · 稳健滚雪球',
        shortTrait: '增益门 +1 人',
        maxLevel: HERO_MAX_LEVEL,
        upgradeRiceCosts: HERO_UPGRADE_RICE_COSTS,
        awakenShortTrait: '技+22% 伤+18% 上限+6 门+1',
        awaken: Object.freeze({ damageBonus: 0.18, maxUnits: 6, goodGateBonus: 1, skillPowerBonus: 0.22 }),
        goodGateBonus: 1,
    },
    {
        id: 'axe',
        tier: 1,
        name: '金斧姬',
        codename: '黑金战将',
        role: '重装狂暴',
        asset: 'grok-axe',
        accent: '#ffd966',
        unlockVisa: 3,
        skills: HERO_SKILL_LOADOUTS.axe,
        skillSummary: '2技 · 裂地旋斧 / 战神霸体',
        passiveTitle: '战斧重击',
        passiveDesc: '全武器伤害 +28% · 开局人数 +1',
        shortTrait: '伤害+28% · 开局+1',
        maxLevel: HERO_MAX_LEVEL,
        upgradeRiceCosts: HERO_UPGRADE_RICE_COSTS,
        awakenShortTrait: '技+22% 伤+28% 开局+1 上限+4',
        awaken: Object.freeze({ damageBonus: 0.28, initialUnits: 1, maxUnits: 4, skillPowerBonus: 0.22 }),
        damageMul: 1.28,
        initialUnitsDelta: 1,
    },
    {
        id: 'dragon',
        tier: 2,
        name: '银鳞龙',
        codename: '云端龙裔',
        role: '群龙统帅',
        asset: 'chatgpt-dragon',
        accent: '#c8b8ff',
        unlockVisa: 6,
        skills: HERO_SKILL_LOADOUTS.dragon,
        skillSummary: '3技 · 空降 / 龙息 / 龙威',
        passiveTitle: '龙群编队',
        passiveDesc: '开局人数 +1 · 小队上限 +12',
        shortTrait: '开局+1 · 上限+12',
        maxLevel: HERO_MAX_LEVEL,
        upgradeRiceCosts: HERO_UPGRADE_RICE_COSTS,
        awakenShortTrait: '技+22% 开局+1 上限+10 伤+12%',
        awaken: Object.freeze({ initialUnits: 1, maxUnits: 10, damageBonus: 0.12, skillPowerBonus: 0.22 }),
        initialUnitsDelta: 1,
        maxUnitsDelta: 12,
    },
    {
        id: 'book',
        tier: 3,
        name: '小书灵',
        codename: '典籍学者',
        role: '精密战术',
        asset: 'claude-book',
        accent: '#ff9a4d',
        unlockVisa: 8,
        skills: HERO_SKILL_LOADOUTS.book,
        skillSummary: '3技 · 改写 / 寒霜 / 圣光',
        passiveTitle: '长程推演',
        passiveDesc: '索敌射程 +0.9 格 · 米饭收益 +20%',
        shortTrait: '射程+0.9 · 米饭+20%',
        maxLevel: HERO_MAX_LEVEL,
        upgradeRiceCosts: HERO_UPGRADE_RICE_COSTS,
        awakenShortTrait: '技+22% 射程+0.5 米饭+20% 伤+14%',
        awaken: Object.freeze({ fireRange: 0.5, riceBonusPct: 20, damageBonus: 0.14, skillPowerBonus: 0.22 }),
        fireRangeDelta: 0.9,
        riceBonusPct: 20,
    },
    {
        id: 'cat',
        tier: 4,
        name: '星瞳猫',
        codename: '双星主宰',
        role: '全能巅峰',
        asset: 'gemini-cat',
        accent: '#a58bff',
        unlockVisa: 12,
        skills: HERO_SKILL_LOADOUTS.cat,
        skillSummary: '3技 · 超频 / 相位 / 超新星',
        passiveTitle: '星闪超频',
        passiveDesc: '射速 +14% · 伤害 +12% · 射程 +0.45 格',
        shortTrait: '射速+14% · 伤+12% · 程+0.45',
        maxLevel: HERO_MAX_LEVEL,
        upgradeRiceCosts: HERO_UPGRADE_RICE_COSTS,
        awakenShortTrait: '技+28% 伤+18% 速+6% 程+0.35',
        awaken: Object.freeze({ intervalMul: 0.94, fireRange: 0.35, damageBonus: 0.18, skillPowerBonus: 0.28 }),
        damageMul: 1.12,
        intervalMul: 0.86,
        fireRangeDelta: 0.45,
    },
]);

export const TALENT_DEFS: readonly TalentDef[] = Object.freeze([
    {
        id: 'squad_start',
        name: '开局增援',
        shortDesc: '初始人数 +1 / 级',
        awakenShortDesc: '永久开局 +1 人',
        maxLevel: 4,
        costs: [35, 75, 130, 210],
        accent: '#7fd0ff',
    },
    {
        id: 'squad_cap',
        name: '鱼群扩编',
        shortDesc: '人数上限 +8 / 级',
        awakenShortDesc: '永久上限 +10 人',
        maxLevel: 5,
        costs: [30, 60, 100, 155, 225],
        accent: '#9dffb0',
    },
    {
        id: 'firepower',
        name: '火力增幅',
        shortDesc: '全武器伤害 +18% / 级',
        awakenShortDesc: '永久伤害 +25%',
        maxLevel: 5,
        costs: [40, 80, 135, 205, 290],
        accent: '#ff9a4d',
    },
    {
        id: 'fire_rate',
        name: '快速装填',
        shortDesc: '射击间隔 -7% / 级',
        awakenShortDesc: '永久射速 +7%',
        maxLevel: 5,
        costs: [40, 80, 135, 205, 290],
        accent: '#ffe566',
    },
    {
        id: 'fire_range',
        name: '声呐索敌',
        shortDesc: '射程 +0.45 格 / 级',
        awakenShortDesc: '永久射程 +0.5 格',
        maxLevel: 4,
        costs: [30, 65, 110, 170],
        accent: '#3ec6c0',
    },
    {
        id: 'rice_yield',
        name: '米饭丰收',
        shortDesc: '结算米饭 +15% / 级',
        awakenShortDesc: '永久米饭 +20%',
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

const EARLY_ELITE_STAMPS: readonly number[] = Object.freeze([0.48, 0.86]);
const STANDARD_ELITE_STAMPS: readonly number[] = Object.freeze([0.34, 0.62, 0.88]);
const MILESTONE_ELITE_STAMPS: readonly number[] = Object.freeze([0.26, 0.50, 0.72, 0.90]);

export const STAGE_THEMES: readonly StageThemeDef[] = Object.freeze([
    Object.freeze({
        index: 0,
        sceneTheme: 'blue',
        name: '海底珊瑚隧道',
        tag: '均衡航线',
        atmosphereHex: '#0a1c2b',
        accent: '#4aa3ff',
        tankWeightMul: 1.0,
        rusherWeightMul: 1.0,
        spitterWeightMul: 1.0,
    }),
    Object.freeze({
        index: 1,
        sceneTheme: 'red',
        name: '地心熔岩矿道',
        tag: '熔潮冲锋',
        atmosphereHex: '#220b0e',
        accent: '#ff6347',
        tankWeightMul: 1.15,
        rusherWeightMul: 1.45,
        spitterWeightMul: 1.0,
    }),
    Object.freeze({
        index: 2,
        sceneTheme: 'yellow',
        name: '太阳神殿廊道',
        tag: '日蚀弹幕',
        atmosphereHex: '#24190a',
        accent: '#ffd24c',
        tankWeightMul: 1.25,
        rusherWeightMul: 1.05,
        spitterWeightMul: 1.45,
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
    // Gentle Stage 1 onboarding (0.80), ramping smoothly into Stage 3+ and scaling upward infinitely.
    const baseDifficulty = Math.round(
        (0.80 + Math.min(n, 10) * 0.15 + Math.max(0, n - 10) * 0.09 + (isMilestone ? 0.08 : 0)) * 100,
    ) / 100;
    const stageHpMul = stageHpMultiplier(stageId);
    const riceMul = Math.round((1.0 + n * 0.18 + (isMilestone ? 0.15 : 0)) * 100) / 100;
    const firstClearVisa = isMilestone ? 3 : 2;
    const repeatClearVisa = isMilestone ? 2 : 1;

    return Object.freeze({
        id: stageId,
        chapter,
        stageInChapter,
        themeIndex: theme.index,
        sceneTheme: theme.sceneTheme,
        themeName: zoneLabel,
        themeTag: theme.tag,
        isMilestone,
        name,
        fullTitle,
        duration,
        baseDifficulty,
        stageHpMul,
        unlockVisa: 0,
        requiresStage: stageId > 1 ? stageId - 1 : undefined,
        riceMul,
        firstClearVisa,
        repeatClearVisa,
        tankWeightMul: theme.tankWeightMul,
        rusherWeightMul: theme.rusherWeightMul,
        spitterWeightMul: theme.spitterWeightMul,
        eliteStamps: isMilestone
            ? MILESTONE_ELITE_STAMPS
            : stageId <= 2 ? EARLY_ELITE_STAMPS : STANDARD_ELITE_STAMPS,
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

export const ACHIEVEMENT_MILESTONES: readonly AchievementMilestoneDef[] = Object.freeze([
    Object.freeze({ needCount: 2, label: '初露锋芒', rewardRice: 120, rewardVisa: 1 }),
    Object.freeze({ needCount: 4, label: '深海猎手', rewardRice: 260, rewardVisa: 2 }),
    Object.freeze({ needCount: 6, label: '王牌舰长', rewardRice: 480, rewardVisa: 3 }),
    Object.freeze({ needCount: 8, label: '深渊传说', rewardRice: 900, rewardVisa: 5 }),
]);

export const DEFAULT_UNLOCKED_BLESSINGS: BlessingId[] = BLESSING_DEFS
    .filter(b => b.unlockVisa <= 0)
    .map(b => b.id);

