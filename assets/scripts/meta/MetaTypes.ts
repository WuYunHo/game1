import type { HeroSkillId } from '../core/ZombieGateConfig';
import type { RunModifiers } from '../core/ZombieGateModel';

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

export type TutorialTipId =
    | 'blessing_intro'
    | 'guardian_choice'
    | 'rusher_dash'
    | 'spitter_proj'
    | 'elite_king'
    | 'weapon_unlock_ready'
    | 'control_hint';

export type TutorialProgress = {
    completed: boolean;
    skipped: boolean;
    rewardClaimed: boolean;
    metaGuided: boolean;
    seenTips: TutorialTipId[];
};

export type MetaStats = {
    runs: number;
    wins: number;
    totalKills: number;
    bestScore: number;
    bestPeakUnits: number;
    totalRiceEarned: number;
    totalVisaEarned: number;
};

export type DailyMetaState = {
    dateKey: string;
    repeatVisaEarned: number;
    dailyRunsUsed: number;
    dailyCleared: boolean;
    dailyBestScore: number;
    sidebarBonusClaimed: boolean;
};

export type DailyChallengeSpec = {
    dateKey: string;
    seedLabel: string;
    enemySeed: number;
    gateSeed: number;
    stageId: number;
    stageTitle: string;
    weekdayAffixId: AffixId;
    weekdayAffixName: string;
    freeAttemptsUsed: number;
    freeAttemptsLeft: number;
    maxFreeAttempts: number;
    clearedToday: boolean;
    bestScore: number;
    repeatVisaEarned: number;
    repeatVisaCap: number;
    sidebarBonusClaimed: boolean;
};

export type RunBuildOptions = {
    extraBlessingIds?: readonly BlessingId[];
    isDailyChallenge?: boolean;
    trialWeaponId?: WeaponId | null;
    allowRevive?: boolean;
};

export type MetaSave = {
    version: 1;
    rice: number;
    visaCores: number;
    visaCharge: number;
    selectedHero: HeroId;
    unlockedHeroes: HeroId[];
    heroLevels: Record<HeroId, number>;
    heroAwakenings: Record<HeroId, number>;
    selectedWeapon: WeaponId;
    talents: Record<TalentId, number>;
    talentAwakenings: Record<TalentId, number>;
    unlockedWeapons: WeaponId[];
    weaponLevels: Record<WeaponId, number>;
    weaponAwakenings: Record<WeaponId, number>;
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
    /** Achievement milestone tier thresholds already claimed (e.g. [2, 4, 6, 8]). */
    claimedAchievementMilestones: number[];
    dailyState: DailyMetaState;
    tutorial: TutorialProgress;
    stats: MetaStats;
};

export type AchievementMilestoneDef = {
    needCount: number;
    label: string;
    rewardRice: number;
    rewardVisa: number;
};

export type HeroAwakenBonusDef = {
    initialUnits?: number;
    maxUnits?: number;
    damageBonus?: number;
    intervalMul?: number;
    fireRange?: number;
    goodGateBonus?: number;
    riceBonusPct?: number;
    skillPowerBonus?: number;
};

export type HeroDef = {
    id: HeroId;
    tier: number;
    name: string;
    codename: string;
    role: string;
    asset: HeroAssetKey;
    accent: string;
    unlockVisa: number;
    skills: readonly HeroSkillId[];
    skillSummary: string;
    passiveTitle: string;
    passiveDesc: string;
    shortTrait: string;
    maxLevel: number;
    upgradeRiceCosts: readonly number[];
    awakenShortTrait: string;
    awaken: HeroAwakenBonusDef;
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
    awakenShortDesc: string;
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

export type SceneThemeId = 'blue' | 'red' | 'yellow';

export type StageThemeDef = {
    index: number;
    sceneTheme: SceneThemeId;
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
    sceneTheme: SceneThemeId;
    themeName: string;
    themeTag: string;
    isMilestone: boolean;
    name: string;
    fullTitle: string;
    duration: number;
    baseDifficulty: number;
    stageHpMul: number;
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
    heroSkills: readonly HeroSkillId[];
    heroSkillPowerMul: number;
    weaponId: WeaponId;
    weaponName: string;
    weaponAsset: WeaponAssetKey;
    weaponColor: string;
    blessingId: BlessingId | null;
    blessingIds?: BlessingId[];
    blessingName: string;
    seedLabel: string;
    isDailyChallenge?: boolean;
    trialWeaponId?: WeaponId | null;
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
    extraBlessingIds?: readonly BlessingId[];
    heroId?: HeroId;
    isDailyChallenge?: boolean;
    nowMs?: number;
};

export type RunSettlement = {
    won: boolean;
    stage: number;
    stageName: string;
    blessingName: string;
    isDailyChallenge?: boolean;
    riceBase: number;
    riceBonus: number;
    riceEarned: number;
    dailyClearBonusRice?: number;
    dailyClearBonusVisa?: number;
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
    repeatVisaCappedReason?: 'stage_too_low' | 'daily_cap' | null;
    repeatVisaRemaining?: number;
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
    equippedWeaponAwaken: number;
    selectedHeroLevel: number;
    selectedHeroAwaken: number;
    selectedHeroSkillPowerMul: number;
};

