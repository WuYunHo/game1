import {
    ACHIEVEMENT_DEFS, ACHIEVEMENT_MILESTONES, ARMORY_DEFS, BLESSING_DEFS, DEFAULT_UNLOCKED_BLESSINGS, HEAT_AFFIX_DEFS,
    HERO_AWAKEN_BASE_VISA, HERO_AWAKEN_SKILL_STEP, HERO_AWAKEN_STEP_VISA, HERO_DEFS, HERO_LEVEL_DAMAGE_STEP,
    HERO_LEVEL_MAX_UNITS_STEP, HERO_LEVEL_RICE_PCT_STEP, HERO_LEVEL_SKILL_STEP, HERO_MAX_LEVEL, MAX_AWAKEN_LEVEL,
    STAGE_DEFS, STAGES_PER_CHAPTER, TALENT_AWAKEN_BASE_VISA, TALENT_AWAKEN_STEP_VISA,
    TALENT_DEFS, TUTORIAL_TIP_IDS, VISA_CHARGE_MAX, WEAPON_AWAKEN_BASE_VISA, WEAPON_AWAKEN_DAMAGE_STEP,
    WEAPON_AWAKEN_INTERVAL_FACTOR, WEAPON_AWAKEN_RANGE_STEP, WEAPON_AWAKEN_STEP_VISA,
    buildStageDef,
} from './MetaDefs';
import type {
    AchievementId, AffixId, ArmoryWeaponDef, BlessingDef, BlessingId, DailyMetaState, HeroDef, HeroId,
    MetaActionResult, MetaSave, SeedMode, StageDef, TalentDef, TalentId, TutorialProgress,
    TutorialTipId, WeaponId,
} from './MetaTypes';

export function createEmptyDailyMetaState(dateKey = ''): DailyMetaState {
    return {
        dateKey,
        repeatVisaEarned: 0,
        dailyRunsUsed: 0,
        dailyCleared: false,
        dailyBestScore: 0,
        sidebarBonusClaimed: false,
    };
}

export function createDefaultMetaSave(): MetaSave {
    return {
        version: 1,
        rice: 0,
        visaCores: 0,
        visaCharge: 0,
        selectedHero: 'fish',
        unlockedHeroes: ['fish'],
        heroLevels: {
            fish: 1,
            dragon: 1,
            book: 1,
            cat: 1,
            axe: 1,
        },
        heroAwakenings: {
            fish: 0,
            dragon: 0,
            book: 0,
            cat: 0,
            axe: 0,
        },
        selectedWeapon: 'bushaoxin',
        talents: {
            squad_start: 0,
            squad_cap: 0,
            firepower: 0,
            fire_rate: 0,
            fire_range: 0,
            rice_yield: 0,
        },
        talentAwakenings: {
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
        weaponAwakenings: {
            bushaoxin: 0,
            shaoxin: 0,
            hangbao: 0,
            hongwen: 0,
            dajieguo: 0,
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
        claimedAchievementMilestones: [],
        dailyState: createEmptyDailyMetaState(),
        tutorial: {
            completed: false,
            skipped: false,
            rewardClaimed: false,
            metaGuided: false,
            seenTips: [],
        },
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

export function cloneMetaSave(save: MetaSave): MetaSave {
    const selectedWeapon = save.selectedWeapon ?? save.equippedWeapon ?? 'bushaoxin';
    return {
        version: 1,
        rice: save.rice,
        visaCores: save.visaCores,
        visaCharge: save.visaCharge,
        selectedHero: save.selectedHero,
        unlockedHeroes: Array.isArray(save.unlockedHeroes) && save.unlockedHeroes.length > 0
            ? save.unlockedHeroes.slice()
            : ['fish'],
        heroLevels: Object.assign({ fish: 1, dragon: 1, book: 1, cat: 1, axe: 1 }, save.heroLevels),
        heroAwakenings: Object.assign({ fish: 0, dragon: 0, book: 0, cat: 0, axe: 0 }, save.heroAwakenings),
        selectedWeapon,
        talents: { ...save.talents },
        talentAwakenings: Object.assign(
            { squad_start: 0, squad_cap: 0, firepower: 0, fire_rate: 0, fire_range: 0, rice_yield: 0 },
            save.talentAwakenings,
        ),
        unlockedWeapons: save.unlockedWeapons.slice(),
        weaponLevels: { ...save.weaponLevels },
        weaponAwakenings: Object.assign(
            { bushaoxin: 0, shaoxin: 0, hangbao: 0, hongwen: 0, dajieguo: 0 },
            save.weaponAwakenings,
        ),
        equippedWeapon: selectedWeapon,
        highestClearedStage: save.highestClearedStage,
        unlockedStages: save.unlockedStages.slice(),
        clearedStages: save.clearedStages.slice(),
        selectedStage: save.selectedStage,
        activeAffixes: save.activeAffixes.slice(),
        seedMode: save.seedMode,
        unlockedBlessings: save.unlockedBlessings.slice(),
        achievements: save.achievements.slice(),
        claimedAchievementMilestones: (save.claimedAchievementMilestones ?? []).slice(),
        dailyState: save.dailyState
            ? {
                dateKey: String(save.dailyState.dateKey ?? ''),
                repeatVisaEarned: Math.max(0, Math.floor(save.dailyState.repeatVisaEarned ?? 0)),
                dailyRunsUsed: Math.max(0, Math.floor(save.dailyState.dailyRunsUsed ?? 0)),
                dailyCleared: Boolean(save.dailyState.dailyCleared),
                dailyBestScore: Math.max(0, Math.floor(save.dailyState.dailyBestScore ?? 0)),
                sidebarBonusClaimed: Boolean(save.dailyState.sidebarBonusClaimed),
            }
            : createEmptyDailyMetaState(),
        tutorial: {
            completed: Boolean(save.tutorial?.completed),
            skipped: Boolean(save.tutorial?.skipped),
            rewardClaimed: Boolean(save.tutorial?.rewardClaimed),
            metaGuided: Boolean(save.tutorial?.metaGuided),
            seenTips: (save.tutorial?.seenTips ?? []).slice(),
        },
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

    const rawTalentAwakens = (obj.talentAwakenings && typeof obj.talentAwakenings === 'object')
        ? obj.talentAwakenings as Record<string, unknown>
        : {};
    const talentAwakenings = { ...def.talentAwakenings };
    for (const t of TALENT_DEFS) {
        talentAwakenings[t.id] = Math.min(MAX_AWAKEN_LEVEL, nonNegInt(rawTalentAwakens[t.id], 0));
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

    const weaponAwakenings: Record<WeaponId, number> = { ...def.weaponAwakenings };
    if (Array.isArray(obj.weaponAwakenings)) {
        for (let i = 0; i < Math.min(obj.weaponAwakenings.length, ARMORY_DEFS.length); i++) {
            const w = ARMORY_DEFS[i];
            weaponAwakenings[w.id] = Math.min(MAX_AWAKEN_LEVEL, nonNegInt(obj.weaponAwakenings[i], 0));
        }
    } else if (obj.weaponAwakenings && typeof obj.weaponAwakenings === 'object') {
        const rawAwObj = obj.weaponAwakenings as Record<string, unknown>;
        for (const w of ARMORY_DEFS) {
            weaponAwakenings[w.id] = Math.min(MAX_AWAKEN_LEVEL, nonNegInt(rawAwObj[w.id], 0));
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

    const validMilestoneNeeds = new Set<number>(ACHIEVEMENT_MILESTONES.map(m => m.needCount));
    const claimedAchievementMilestones: number[] = [];
    if (Array.isArray(obj.claimedAchievementMilestones)) {
        for (const n of obj.claimedAchievementMilestones) {
            const num = Math.floor(Number(n));
            if (validMilestoneNeeds.has(num) && claimedAchievementMilestones.indexOf(num) < 0) {
                claimedAchievementMilestones.push(num);
            }
        }
        claimedAchievementMilestones.sort((a, b) => a - b);
    }

    const legacyHeroMap: Record<string, HeroId> = {
        deepseek: 'fish',
        chatgpt: 'dragon',
        claude: 'book',
        gemini: 'cat',
        grok: 'axe',
    };
    const validHeroIds = new Set<HeroId>(HERO_DEFS.map(h => h.id));
    const mapHeroToken = (v: unknown): HeroId | null => {
        if (typeof v !== 'string') return null;
        const mapped = legacyHeroMap[v] ?? v;
        return validHeroIds.has(mapped as HeroId) ? (mapped as HeroId) : null;
    };

    const heroLevels: Record<HeroId, number> = { ...def.heroLevels };
    if (obj.heroLevels && typeof obj.heroLevels === 'object') {
        const rawHLv = obj.heroLevels as Record<string, unknown>;
        for (const h of HERO_DEFS) {
            heroLevels[h.id] = Math.max(1, Math.min(h.maxLevel, nonNegInt(rawHLv[h.id], 1)));
        }
    }

    const heroAwakenings: Record<HeroId, number> = { ...def.heroAwakenings };
    if (obj.heroAwakenings && typeof obj.heroAwakenings === 'object') {
        const rawHAw = obj.heroAwakenings as Record<string, unknown>;
        for (const h of HERO_DEFS) {
            heroAwakenings[h.id] = Math.min(MAX_AWAKEN_LEVEL, nonNegInt(rawHAw[h.id], 0));
        }
    }

    const unlockedHeroSet = new Set<HeroId>(['fish']);
    if (Array.isArray(obj.unlockedHeroes)) {
        for (const item of obj.unlockedHeroes) {
            const hid = mapHeroToken(item);
            if (hid) unlockedHeroSet.add(hid);
        }
    } else {
        // Legacy save migration: preserve any non-default hero the player already upgraded or awakened.
        for (const h of HERO_DEFS) {
            if (heroLevels[h.id] > 1 || heroAwakenings[h.id] > 0) {
                unlockedHeroSet.add(h.id);
            }
        }
    }
    const unlockedHeroes: HeroId[] = HERO_DEFS
        .map(h => h.id)
        .filter(id => unlockedHeroSet.has(id));

    const candHero = mapHeroToken(obj.selectedHero);
    const selectedHero: HeroId = candHero && unlockedHeroSet.has(candHero) ? candHero : 'fish';

    const rawStats = (obj.stats && typeof obj.stats === 'object') ? obj.stats as Record<string, unknown> : {};
    const statsRuns = nonNegInt(rawStats.runs, 0);
    const validTipIds = new Set<string>(TUTORIAL_TIP_IDS);
    const rawTut = (obj.tutorial && typeof obj.tutorial === 'object') ? obj.tutorial as Record<string, unknown> : null;
    const isReturningLegacySave = !rawTut && (statsRuns > 0 || highestClearedStage > 0);
    const seenTips: TutorialTipId[] = [];
    if (rawTut && Array.isArray(rawTut.seenTips)) {
        for (const item of rawTut.seenTips) {
            if (typeof item === 'string' && validTipIds.has(item) && seenTips.indexOf(item as TutorialTipId) < 0) {
                seenTips.push(item as TutorialTipId);
            }
        }
    }
    const tutorial: TutorialProgress = rawTut
        ? {
            completed: Boolean(rawTut.completed),
            skipped: Boolean(rawTut.skipped),
            rewardClaimed: Boolean(rawTut.rewardClaimed),
            metaGuided: Boolean(rawTut.metaGuided),
            seenTips,
        }
        : {
            completed: isReturningLegacySave,
            skipped: false,
            rewardClaimed: isReturningLegacySave,
            metaGuided: isReturningLegacySave,
            seenTips: [],
        };
    const rawDaily = (obj.dailyState && typeof obj.dailyState === 'object')
        ? obj.dailyState as Record<string, unknown>
        : null;
    const dailyState: DailyMetaState = rawDaily
        ? {
            dateKey: typeof rawDaily.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDaily.dateKey)
                ? rawDaily.dateKey
                : '',
            repeatVisaEarned: nonNegInt(rawDaily.repeatVisaEarned, 0),
            dailyRunsUsed: nonNegInt(rawDaily.dailyRunsUsed, 0),
            dailyCleared: Boolean(rawDaily.dailyCleared),
            dailyBestScore: nonNegInt(rawDaily.dailyBestScore, 0),
            sidebarBonusClaimed: Boolean(rawDaily.sidebarBonusClaimed),
        }
        : createEmptyDailyMetaState();
    const seedMode: SeedMode = obj.seedMode === 'daily' || obj.seedMode === 'random' || obj.seedMode === 'fixed'
        ? obj.seedMode
        : 'fixed';
    return {
        version: 1,
        rice: nonNegInt(obj.rice, 0),
        visaCores: nonNegInt(obj.visaCores, 0),
        visaCharge: Math.min(VISA_CHARGE_MAX - 1, nonNegInt(obj.visaCharge, 0)),
        selectedHero,
        unlockedHeroes,
        heroLevels,
        heroAwakenings,
        selectedWeapon,
        talents,
        talentAwakenings,
        unlockedWeapons,
        weaponLevels,
        weaponAwakenings,
        equippedWeapon,
        highestClearedStage,
        unlockedStages,
        clearedStages,
        selectedStage,
        activeAffixes,
        seedMode,
        unlockedBlessings,
        achievements,
        claimedAchievementMilestones,
        dailyState,
        tutorial,
        stats: {
            runs: statsRuns,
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

export function isHeroUnlocked(save: MetaSave, id: HeroId | string | undefined): boolean {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return false;
    if (def.unlockVisa <= 0) return true;
    return Array.isArray(save.unlockedHeroes) && save.unlockedHeroes.indexOf(def.id) >= 0;
}

export function selectMetaHero(save: MetaSave, id: HeroId): MetaActionResult {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return { ok: false, reason: '未知英雄角色', save };
    if (!isHeroUnlocked(save, def.id)) {
        return { ok: false, reason: `请先消耗 ${def.unlockVisa} VISA核心解锁「${def.name}」`, save };
    }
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
        dmgMul: Math.round((1 + (lv - 1) * 0.18) * 100) / 100,
        intMul: Math.max(0.70, Math.round((1 - (lv - 1) * 0.05) * 100) / 100),
    };
}

export function getTalentAwakenLevel(save: MetaSave, id: TalentId): number {
    return save.talentAwakenings?.[id] ?? 0;
}

export function getTalentAwakenCost(save: MetaSave, id: TalentId): number | null {
    const aw = getTalentAwakenLevel(save, id);
    if (aw >= MAX_AWAKEN_LEVEL) return null;
    return TALENT_AWAKEN_BASE_VISA + aw * TALENT_AWAKEN_STEP_VISA;
}

export function getWeaponAwakenLevel(save: MetaSave, idOrTier: WeaponId | string | number): number {
    const def = getArmoryDef(idOrTier);
    return save.weaponAwakenings?.[def.id] ?? 0;
}

export function getWeaponAwakenCost(save: MetaSave, idOrTier: WeaponId | string | number): number | null {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return null;
    const aw = getWeaponAwakenLevel(save, def.id);
    if (aw >= MAX_AWAKEN_LEVEL) return null;
    return WEAPON_AWAKEN_BASE_VISA + aw * WEAPON_AWAKEN_STEP_VISA;
}

export function getWeaponAwakenBonuses(awaken: number): { dmgMul: number; intMul: number; fireRangeDelta: number } {
    const aw = Math.max(0, Math.min(MAX_AWAKEN_LEVEL, Math.floor(awaken)));
    return {
        dmgMul: Math.round((1 + aw * WEAPON_AWAKEN_DAMAGE_STEP) * 100) / 100,
        intMul: Math.round(Math.pow(WEAPON_AWAKEN_INTERVAL_FACTOR, aw) * 1000) / 1000,
        fireRangeDelta: Math.round(aw * WEAPON_AWAKEN_RANGE_STEP * 100) / 100,
    };
}

export function getHeroLevel(save: MetaSave, id: HeroId | string | undefined): number {
    const def = getHeroDef(id);
    return Math.max(1, Math.min(def.maxLevel, save.heroLevels?.[def.id] ?? 1));
}

export function getHeroAwakenLevel(save: MetaSave, id: HeroId | string | undefined): number {
    const def = getHeroDef(id);
    return save.heroAwakenings?.[def.id] ?? 0;
}

export function getHeroUpgradeCost(save: MetaSave, id: HeroId | string): number | null {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return null;
    const lv = getHeroLevel(save, def.id);
    if (lv >= def.maxLevel) return null;
    return def.upgradeRiceCosts[lv - 1] ?? null;
}

export function getHeroAwakenCost(save: MetaSave, id: HeroId | string): number | null {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return null;
    const aw = getHeroAwakenLevel(save, def.id);
    if (aw >= MAX_AWAKEN_LEVEL) return null;
    return HERO_AWAKEN_BASE_VISA + aw * HERO_AWAKEN_STEP_VISA;
}

export function getHeroTotalBonuses(save: MetaSave, id: HeroId | string | undefined): {
    level: number;
    awaken: number;
    initialUnitsDelta: number;
    maxUnitsDelta: number;
    damageMul: number;
    intervalMul: number;
    fireRangeDelta: number;
    goodGateBonus: number;
    riceBonusPct: number;
    skillPowerMul: number;
} {
    const def = getHeroDef(id);
    const lv = getHeroLevel(save, def.id);
    const aw = getHeroAwakenLevel(save, def.id);
    const lvSteps = Math.max(0, lv - 1);
    const ab = def.awaken;
    const skillAwStep = ab.skillPowerBonus ?? HERO_AWAKEN_SKILL_STEP;
    const rawSkillPower = (1 + lvSteps * HERO_LEVEL_SKILL_STEP) * (1 + aw * skillAwStep);
    return {
        level: lv,
        awaken: aw,
        initialUnitsDelta: (def.initialUnitsDelta ?? 0) + aw * (ab.initialUnits ?? 0),
        maxUnitsDelta: (def.maxUnitsDelta ?? 0) + lvSteps * HERO_LEVEL_MAX_UNITS_STEP + aw * (ab.maxUnits ?? 0),
        damageMul: (def.damageMul ?? 1) * (1 + lvSteps * HERO_LEVEL_DAMAGE_STEP) * (1 + aw * (ab.damageBonus ?? 0)),
        intervalMul: (def.intervalMul ?? 1) * Math.pow(ab.intervalMul ?? 1, aw),
        fireRangeDelta: (def.fireRangeDelta ?? 0) + aw * (ab.fireRange ?? 0),
        goodGateBonus: (def.goodGateBonus ?? 0) + aw * (ab.goodGateBonus ?? 0),
        riceBonusPct: (def.riceBonusPct ?? 0) + lvSteps * HERO_LEVEL_RICE_PCT_STEP + aw * (ab.riceBonusPct ?? 0),
        skillPowerMul: Math.round(rawSkillPower * 100) / 100,
    };
}

export function getTalentTotalBonuses(save: MetaSave): {
    initialUnitsDelta: number;
    maxUnitsDelta: number;
    damageMul: number;
    intervalMul: number;
    fireRangeDelta: number;
    riceBonusPct: number;
} {
    const lvStart = save.talents.squad_start ?? 0;
    const lvCap = save.talents.squad_cap ?? 0;
    const lvPow = save.talents.firepower ?? 0;
    const lvRate = save.talents.fire_rate ?? 0;
    const lvRange = save.talents.fire_range ?? 0;
    const lvRice = save.talents.rice_yield ?? 0;

    const awStart = getTalentAwakenLevel(save, 'squad_start');
    const awCap = getTalentAwakenLevel(save, 'squad_cap');
    const awPow = getTalentAwakenLevel(save, 'firepower');
    const awRate = getTalentAwakenLevel(save, 'fire_rate');
    const awRange = getTalentAwakenLevel(save, 'fire_range');
    const awRice = getTalentAwakenLevel(save, 'rice_yield');

    return {
        initialUnitsDelta: lvStart + awStart,
        maxUnitsDelta: lvCap * 8 + awCap * 10,
        damageMul: (1 + lvPow * 0.18) * (1 + awPow * 0.25),
        intervalMul: (1 - lvRate * 0.07) * Math.pow(0.93, awRate),
        fireRangeDelta: lvRange * 0.45 + awRange * 0.50,
        riceBonusPct: lvRice * 15 + awRice * 20,
    };
}

