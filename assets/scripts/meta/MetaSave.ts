import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, DEFAULT_UNLOCKED_BLESSINGS, HEAT_AFFIX_DEFS, HERO_DEFS,
    STAGE_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX, buildStageDef,
} from './MetaDefs';
import type {
    AchievementId, AffixId, ArmoryWeaponDef, BlessingDef, BlessingId, HeroDef, HeroId,
    MetaActionResult, MetaSave, SeedMode, StageDef, TalentDef, TalentId, WeaponId,
} from './MetaTypes';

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

export function cloneMetaSave(save: MetaSave): MetaSave {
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

