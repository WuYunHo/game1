import { BATTLE_CONFIG } from '../core/ZombieGateConfig';
import type { RunModifiers } from '../core/ZombieGateModel';
import {
    ACHIEVEMENT_DEFS, ACHIEVEMENT_MILESTONES, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE, HEAT_AFFIX_DEFS,
    HERO_DEFS, TALENT_DEFS, TUTORIAL_REWARD_RICE, VISA_CHARGE_MAX, VISA_CHARGE_MIN_ELAPSED, VISA_CHARGE_MIN_KILLS,
} from './MetaDefs';
import {
    cloneMetaSave, getArmoryDef, getBlessingDef, getHeroAwakenCost, getHeroAwakenLevel,
    getHeroDef, getHeroLevel, getHeroTotalBonuses, getHeroUpgradeCost, getMaxUnlockedStage,
    getStageDef, getTalentAwakenCost, getTalentDef, getTalentTotalBonuses, getTalentUpgradeCost,
    getWeaponAwakenBonuses, getWeaponAwakenCost, getWeaponAwakenLevel, getWeaponLevel,
    getWeaponLevelMuls, getWeaponUpgradeCost, isHeroUnlocked, isStageCleared, isStageUnlocked,
    isWeaponUnlocked, resolveWeaponDef, sanitizeMetaSave,
} from './MetaSave';
import type {
    AchievementId, AffixId, BlessingDef, BlessingId, HeroId, MetaActionResult, MetaOverview,
    MetaSave, RunConfig, RunSettlement, RunSummaryInput, SeedMode, TalentId, TutorialTipId, WeaponId,
} from './MetaTypes';

export function upgradeMetaTalent(save: MetaSave, id: TalentId): MetaActionResult {
    const cost = getTalentUpgradeCost(save, id);
    if (cost === null) return { ok: false, reason: '该天赋已满级，可消耗 VISA核心觉醒', save };
    if (save.rice < cost) return { ok: false, reason: `米饭不足（需要 ${cost}）`, save };
    const next = cloneMetaSave(save);
    next.rice -= cost;
    next.talents[id] += 1;
    return { ok: true, save: next };
}

export function awakenMetaTalent(save: MetaSave, id: TalentId): MetaActionResult {
    const def = TALENT_DEFS.find(t => t.id === id);
    if (!def) return { ok: false, reason: '未知天赋', save };
    const lv = save.talents[id] ?? 0;
    if (lv < def.maxLevel) {
        return { ok: false, reason: `需先将「${def.name}」升至满级（${def.maxLevel}级）才可觉醒`, save };
    }
    const cost = getTalentAwakenCost(save, id);
    if (cost === null) return { ok: false, reason: '该天赋已达最高觉醒阶数', save };
    if (save.visaCores < cost) {
        return { ok: false, reason: `VISA核心不足（需要 ${cost}）`, save };
    }
    const next = cloneMetaSave(save);
    next.visaCores -= cost;
    next.talentAwakenings[id] = (next.talentAwakenings[id] ?? 0) + 1;
    next.talents[id] = 0;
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
    if (cost === null) return { ok: false, reason: '武器已满级，可消耗 VISA核心觉醒', save };
    if (save.rice < cost) return { ok: false, reason: `米饭不足（需要 ${cost}）`, save };
    const next = cloneMetaSave(save);
    next.rice -= cost;
    next.weaponLevels[def.id] = (next.weaponLevels[def.id] ?? 1) + 1;
    return { ok: true, save: next };
}

export function awakenMetaWeapon(save: MetaSave, idOrTier: WeaponId | string | number): MetaActionResult {
    const def = resolveWeaponDef(idOrTier);
    if (!def) return { ok: false, reason: '未知武器', save };
    if (save.unlockedWeapons.indexOf(def.id) < 0) return { ok: false, reason: '请先解锁武器再觉醒', save };
    const lv = getWeaponLevel(save, def.id);
    if (lv < def.maxLevel) {
        return { ok: false, reason: `需先将「${def.name}」强化至满级（LV.${def.maxLevel}）才可觉醒`, save };
    }
    const cost = getWeaponAwakenCost(save, def.id);
    if (cost === null) return { ok: false, reason: '该武器已达最高觉醒阶数', save };
    if (save.visaCores < cost) {
        return { ok: false, reason: `VISA核心不足（需要 ${cost}）`, save };
    }
    const next = cloneMetaSave(save);
    next.visaCores -= cost;
    next.weaponAwakenings[def.id] = (next.weaponAwakenings[def.id] ?? 0) + 1;
    next.weaponLevels[def.id] = 1;
    return { ok: true, save: next };
}

export function unlockMetaHero(save: MetaSave, id: HeroId): MetaActionResult {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return { ok: false, reason: '未知英雄角色', save };
    if (isHeroUnlocked(save, def.id)) return { ok: false, reason: '该英雄已解锁', save };
    if (save.visaCores < def.unlockVisa) {
        return { ok: false, reason: `VISA核心不足（需要 ${def.unlockVisa}）`, save };
    }
    const next = cloneMetaSave(save);
    next.visaCores -= def.unlockVisa;
    if (next.unlockedHeroes.indexOf(def.id) < 0) {
        next.unlockedHeroes.push(def.id);
    }
    next.unlockedHeroes = HERO_DEFS.map(h => h.id).filter(hid => next.unlockedHeroes.indexOf(hid) >= 0);
    next.selectedHero = def.id;
    return { ok: true, save: next };
}

export function upgradeMetaHero(save: MetaSave, id: HeroId): MetaActionResult {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return { ok: false, reason: '未知英雄角色', save };
    if (!isHeroUnlocked(save, def.id)) return { ok: false, reason: '请先解锁英雄再升级', save };
    const cost = getHeroUpgradeCost(save, id);
    if (cost === null) return { ok: false, reason: '英雄已满级，可消耗 VISA核心觉醒', save };
    if (save.rice < cost) return { ok: false, reason: `米饭不足（需要 ${cost}）`, save };
    const next = cloneMetaSave(save);
    next.rice -= cost;
    next.heroLevels[id] = getHeroLevel(save, id) + 1;
    return { ok: true, save: next };
}

export function awakenMetaHero(save: MetaSave, id: HeroId): MetaActionResult {
    const def = HERO_DEFS.find(h => h.id === id);
    if (!def) return { ok: false, reason: '未知英雄角色', save };
    if (!isHeroUnlocked(save, def.id)) return { ok: false, reason: '请先解锁英雄再觉醒', save };
    const lv = getHeroLevel(save, id);
    if (lv < def.maxLevel) {
        return { ok: false, reason: `需先将「${def.name}」升至满级（LV.${def.maxLevel}）才可觉醒`, save };
    }
    const cost = getHeroAwakenCost(save, id);
    if (cost === null) return { ok: false, reason: '该英雄已达最高觉醒阶数', save };
    if (save.visaCores < cost) {
        return { ok: false, reason: `VISA核心不足（需要 ${cost}）`, save };
    }
    const next = cloneMetaSave(save);
    next.visaCores -= cost;
    next.heroAwakenings[id] = getHeroAwakenLevel(save, id) + 1;
    next.heroLevels[id] = 1;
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
    const heroId = heroOverride ?? save.selectedHero;
    const heroBonuses = getHeroTotalBonuses(save, heroId);
    const talentBonuses = getTalentTotalBonuses(save);
    const weaponDef = getArmoryDef(weaponOverride ?? save.selectedWeapon ?? save.equippedWeapon);
    let difficulty = stageDef.baseDifficulty;
    let ricePct = talentBonuses.riceBonusPct + heroBonuses.riceBonusPct;
    for (const affixId of save.activeAffixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (!affix) continue;
        difficulty += affix.difficultyDelta;
        ricePct += affix.riceBonusPct;
    }
    const wLv = getWeaponLevel(save, weaponDef.id);
    const wAw = getWeaponAwakenLevel(save, weaponDef.id);
    const wLvMuls = getWeaponLevelMuls(wLv);
    const wAwBonuses = getWeaponAwakenBonuses(wAw);
    const baseDmg = talentBonuses.damageMul
        * heroBonuses.damageMul
        * (weaponDef.damageMul ?? 1)
        * wLvMuls.dmgMul
        * wAwBonuses.dmgMul;
    const baseInt = talentBonuses.intervalMul
        * heroBonuses.intervalMul
        * (weaponDef.intervalMul ?? 1)
        * wLvMuls.intMul
        * wAwBonuses.intMul;
    const rawRange = BATTLE_CONFIG.combat.fireRange
        + talentBonuses.fireRangeDelta
        + heroBonuses.fireRangeDelta
        + (weaponDef.fireRangeDelta ?? 0)
        + wAwBonuses.fireRangeDelta;
    return {
        initialUnits: Math.max(1, 1 + talentBonuses.initialUnitsDelta + heroBonuses.initialUnitsDelta),
        maxUnits: Math.max(12, 40 + talentBonuses.maxUnitsDelta + heroBonuses.maxUnitsDelta),
        damageMul: Math.round(baseDmg * 100) / 100,
        intervalMul: Math.max(0.45, Math.round(baseInt * 100) / 100),
        fireRange: Math.max(3.5, Math.round(rawRange * 100) / 100),
        difficulty: Math.round(difficulty * 100) / 100,
        riceMultiplier: Math.round(stageDef.riceMul * Math.max(0.5, 1 + ricePct / 100) * 100) / 100,
        equippedWeaponId: weaponDef.id,
        equippedWeaponTier: weaponDef.tier,
        equippedWeaponLevel: wLv,
        equippedWeaponAwaken: wAw,
        selectedHeroLevel: heroBonuses.level,
        selectedHeroAwaken: heroBonuses.awaken,
        selectedHeroSkillPowerMul: heroBonuses.skillPowerMul,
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
    const heroBonuses = getHeroTotalBonuses(save, heroDef.id);
    const talentBonuses = getTalentTotalBonuses(save);
    const weaponDef = getArmoryDef(save.selectedWeapon ?? save.equippedWeapon);
    const wLv = getWeaponLevel(save, weaponDef.id);
    const wLvMuls = getWeaponLevelMuls(wLv);
    const wAwBonuses = getWeaponAwakenBonuses(getWeaponAwakenLevel(save, weaponDef.id));
    const blessing = blessingId ? getBlessingDef(blessingId) : null;
    const overview = computeMetaOverview(save);

    let initialUnits = overview.initialUnits;
    let maxUnits = overview.maxUnits;
    let damageMul = overview.damageMul;
    let intervalMul = talentBonuses.intervalMul
        * heroBonuses.intervalMul
        * (weaponDef.intervalMul ?? 1)
        * wLvMuls.intMul
        * wAwBonuses.intMul;
    let difficulty = overview.difficulty;
    let goodGateBonus = heroBonuses.goodGateBonus;
    let badGatePenalty = 0;
    let tankBonusHp = 0;

    for (const affixId of save.activeAffixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (!affix) continue;
        tankBonusHp += affix.tankBonusHp ?? 0;
        badGatePenalty += affix.badGatePenalty ?? 0;
    }

    let ricePct = talentBonuses.riceBonusPct + heroBonuses.riceBonusPct;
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

    // Convert excess fire-rate speedup below the 0.40 floor into bonus damage so awakenings never waste stats.
    const rawIntervalMul = intervalMul;
    if (rawIntervalMul < 0.40) {
        damageMul *= 0.40 / Math.max(0.08, rawIntervalMul);
    }

    let firstCrateHp: number | undefined;
    if (stageDef.id === 1) {
        initialUnits = Math.max(2, initialUnits);
        firstCrateHp = 10;
    }

    const stageSeed = getStageSeed(stageDef.id);
    const enemySeed = stageSeed.enemySeed;
    const gateSeed = stageSeed.gateSeed;
    const seedLabel = stageSeed.label;

    const riceMultiplier = Math.round(stageDef.riceMul * Math.max(0.5, 1 + ricePct / 100) * 100) / 100;
    const blessingName = blessing ? blessing.name : '无祝福';
    const fireRangeBonus = Math.round((
        talentBonuses.fireRangeDelta
        + heroBonuses.fireRangeDelta
        + (weaponDef.fireRangeDelta ?? 0)
        + wAwBonuses.fireRangeDelta
    ) * 100) / 100;

    return {
        stage: stageDef.id,
        stageName: stageDef.fullTitle,
        heroId: heroDef.id,
        heroName: heroDef.name,
        heroAsset: heroDef.asset,
        heroSkills: heroDef.skills,
        heroSkillPowerMul: heroBonuses.skillPowerMul,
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
            firstCrateHp,
            damageMul: Math.round(damageMul * 1000) / 1000,
            intervalMul: Math.max(0.40, Math.round(intervalMul * 1000) / 1000),
            fireRangeBonus,
            difficulty: Math.round(difficulty * 1000) / 1000,
            stageDifficulty: stageDef.baseDifficulty,
            stageHpMul: stageDef.stageHpMul,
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
            skillPowerMul: heroBonuses.skillPowerMul,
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

    const talentBonuses = getTalentTotalBonuses(next);
    const heroBonuses = getHeroTotalBonuses(next, heroDef.id);
    let ricePct = talentBonuses.riceBonusPct + heroBonuses.riceBonusPct;
    for (const affixId of summary.affixes) {
        const affix = HEAT_AFFIX_DEFS.find(a => a.id === affixId);
        if (affix) ricePct += affix.riceBonusPct;
    }
    if (blessing?.riceBonusPct) ricePct += blessing.riceBonusPct;

    const riceMul = stageDef.riceMul * Math.max(0.5, 1 + ricePct / 100);
    const elapsedPart = Math.max(0, summary.elapsed) * 0.8;
    const killPart = Math.max(0, summary.kills) * 1.6;
    const clearPart = summary.won ? (32 + stageDef.id * 12) : 14;
    const riceBase = Math.max(12, Math.round(elapsedPart + killPart + clearPart));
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

export function computeNextGoalHint(save: MetaSave): { text: string; targetPage: 'talents' | 'weapons' | 'heroes' | 'stages' | 'archive' } {
    // Prefer affordable weapon, hero, or rare blessing unlock with VISA cores first.
    for (const w of ARMORY_DEFS) {
        if (save.unlockedWeapons.indexOf(w.id) < 0 && save.visaCores >= w.unlockVisa) {
            return { text: `可花费 ${w.unlockVisa} VISA核心解锁「${w.name}」！`, targetPage: 'weapons' };
        }
    }
    for (const h of HERO_DEFS) {
        if (!isHeroUnlocked(save, h.id) && save.visaCores >= h.unlockVisa) {
            return { text: `可花费 ${h.unlockVisa} VISA核心解锁英雄「${h.name}」（${h.skills.length}技）！`, targetPage: 'heroes' };
        }
    }
    for (const b of BLESSING_DEFS) {
        if (b.unlockVisa > 0 && save.unlockedBlessings.indexOf(b.id) < 0 && save.visaCores >= b.unlockVisa) {
            return { text: `可花费 ${b.unlockVisa} VISA核心解锁祝福「${b.name}」！`, targetPage: 'archive' };
        }
    }

    // Next prefer affordable VISA awakening across maxed talents, equipped weapon, or deployed hero.
    for (const t of TALENT_DEFS) {
        if ((save.talents[t.id] ?? 0) >= t.maxLevel) {
            const cost = getTalentAwakenCost(save, t.id);
            if (cost !== null && save.visaCores >= cost) {
                return { text: `可花费 ${cost} VISA核心觉醒天赋「${t.name}」！`, targetPage: 'talents' };
            }
        }
    }
    const eqWeapon = getArmoryDef(save.selectedWeapon);
    if (getWeaponLevel(save, eqWeapon.id) >= eqWeapon.maxLevel) {
        const wAwCost = getWeaponAwakenCost(save, eqWeapon.id);
        if (wAwCost !== null && save.visaCores >= wAwCost) {
            return { text: `可花费 ${wAwCost} VISA核心觉醒武器「${eqWeapon.name}」！`, targetPage: 'weapons' };
        }
    }
    const depHero = getHeroDef(save.selectedHero);
    if (getHeroLevel(save, depHero.id) >= depHero.maxLevel) {
        const hAwCost = getHeroAwakenCost(save, depHero.id);
        if (hAwCost !== null && save.visaCores >= hAwCost) {
            return { text: `可花费 ${hAwCost} VISA核心觉醒英雄「${depHero.name}」！`, targetPage: 'heroes' };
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
        const wName = eqWeapon.name;
        return {
            text: save.rice >= eqCost
                ? `可强化「${wName}」(${eqCost} 米饭)`
                : `距离强化「${wName}」还差 ${eqCost - save.rice} 米饭`,
            targetPage: 'weapons',
        };
    }

    const heroCost = getHeroUpgradeCost(save, save.selectedHero);
    if (heroCost !== null) {
        return {
            text: save.rice >= heroCost
                ? `可升级英雄「${depHero.name}」(${heroCost} 米饭)`
                : `距离升级「${depHero.name}」还差 ${heroCost - save.rice} 米饭`,
            targetPage: 'heroes',
        };
    }

    const nextStage = getMaxUnlockedStage(save);
    return { text: `前往挑战第 ${nextStage} 关，冲刺更高通关榜！`, targetPage: 'stages' };
}

export function claimAchievementMilestone(save: MetaSave, needCount: number): MetaActionResult {
    const def = ACHIEVEMENT_MILESTONES.find(m => m.needCount === needCount);
    if (!def) return { ok: false, reason: '未知阶段奖励', save };
    const claimed = save.claimedAchievementMilestones ?? [];
    if (claimed.indexOf(needCount) >= 0) {
        return { ok: false, reason: '该阶段奖励已领取', save };
    }
    if (save.achievements.length < def.needCount) {
        return { ok: false, reason: `还需达成 ${def.needCount - save.achievements.length} 项成就`, save };
    }
    const next = cloneMetaSave(save);
    next.claimedAchievementMilestones.push(def.needCount);
    next.claimedAchievementMilestones.sort((a, b) => a - b);
    next.rice += def.rewardRice;
    next.visaCores += def.rewardVisa;
    next.stats.totalRiceEarned += def.rewardRice;
    next.stats.totalVisaEarned += def.rewardVisa;
    return { ok: true, save: next };
}

export function shouldAutoLaunchTutorial(save: MetaSave): boolean {
    return !save.tutorial?.completed && save.stats.runs === 0 && save.highestClearedStage === 0;
}

export function shouldGuidePostTutorialMeta(save: MetaSave): boolean {
    return Boolean(save.tutorial?.completed && !save.tutorial?.skipped && !save.tutorial?.metaGuided);
}

export function completeMetaTutorial(
    save: MetaSave,
    opts: { skipped?: boolean; grantReward?: boolean } = {},
): { save: MetaSave; rewardRice: number } {
    const next = cloneMetaSave(save);
    next.tutorial.completed = true;
    if (opts.skipped) {
        next.tutorial.skipped = true;
        next.tutorial.metaGuided = true;
    }
    let rewardRice = 0;
    if (opts.grantReward && !next.tutorial.rewardClaimed) {
        rewardRice = TUTORIAL_REWARD_RICE;
        next.tutorial.rewardClaimed = true;
        next.rice += rewardRice;
        next.stats.totalRiceEarned += rewardRice;
    }
    return { save: next, rewardRice };
}

export function completeMetaTutorialGuide(save: MetaSave): MetaSave {
    if (save.tutorial?.metaGuided) return save;
    const next = cloneMetaSave(save);
    next.tutorial.completed = true;
    next.tutorial.metaGuided = true;
    return next;
}

export function markMetaTutorialTipSeen(save: MetaSave, tipId: TutorialTipId): MetaSave {
    if (save.tutorial?.seenTips?.indexOf(tipId) >= 0) return save;
    const next = cloneMetaSave(save);
    next.tutorial.seenTips.push(tipId);
    return next;
}

export function grantMetaDebugResources(
    save: MetaSave,
    grant: { rice?: number; visaCores?: number },
): MetaActionResult {
    const addRice = typeof grant.rice === 'number' && Number.isFinite(grant.rice)
        ? Math.max(0, Math.floor(grant.rice))
        : 0;
    const addVisa = typeof grant.visaCores === 'number' && Number.isFinite(grant.visaCores)
        ? Math.max(0, Math.floor(grant.visaCores))
        : 0;
    if (addRice <= 0 && addVisa <= 0) {
        return { ok: false, reason: '无效的资源发放数量', save };
    }
    const next = cloneMetaSave(save);
    next.rice += addRice;
    next.visaCores += addVisa;
    next.stats.totalRiceEarned += addRice;
    next.stats.totalVisaEarned += addVisa;
    return { ok: true, save: next };
}

