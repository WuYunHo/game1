/**
 * Engine-independent early-combat rules (向僵尸开炮 style).
 * Map-fixed gates/enemies/crates; player advances on a 3-lane track.
 */
import {
    BATTLE_CONFIG, ENEMY_DEFS, HERO_SKILL_DEFS, WEAPON_CRATE_DEFAULT, WEAPON_DEFS,
    computeCombatLength, computeFinishRow, enemyHpAt, forwardSpeedAt, getHeroSkillDefs,
    resolveEnemyDef, resolveGateDef, resolveWeaponCrateDef, stageHpMultiplier,
    type EnemyAttackMode, type EnemyKind, type GateKind, type HeroSkillDef,
    type HeroSkillId, type WeaponDef,
} from './ZombieGateConfig';
import {
    ENEMY_GEN, LEVEL_LEAD_IN, generateEnemyRows, generateGateRows, generateWeaponCrateRows,
} from './ZombieGateLevel';
import {
    TUTORIAL_BLESSINGS, TUTORIAL_LAYOUT, evaluateTutorialProgress,
    type DeathCause, type TutorialBlessingOption, type TutorialStepId,
} from './TutorialFlow';

export type { WeaponDef, EnemyAttackMode, EnemyKind, DeathCause, TutorialStepId, TutorialBlessingOption, HeroSkillId, HeroSkillDef };

export type Phase = 'ready' | 'intro' | 'playing' | 'won' | 'lost';
export type LegacySkillId = 'focus' | 'shield' | 'wave';
export type SkillId = HeroSkillId | LegacySkillId;

export type HeroSkillRuntimeState = {
    id: HeroSkillId;
    slot: number;
    cooldown: number;
    maxCooldown: number;
    charge: number;
    maxCharge: number;
    activeTimer: number;
    maxActiveTimer: number;
};

/** Pixel shards from the start dialog burst (UI-space, top-left origin). */
export type BurstPixel = {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    size: number;
    fill: string;
};

export type RunModifiers = {
    initialUnits?: number;
    maxUnits?: number;
    startingWeaponTier?: number;
    firstCrateHp?: number;
    damageMul?: number;
    intervalMul?: number;
    fireRangeBonus?: number;
    /** Effective combat difficulty (stage base + affixes + blessing) used for enemy HP scaling. */
    difficulty?: number;
    /** Fixed stage base difficulty used for deterministic full-server map layout generation. */
    stageDifficulty?: number;
    /** Static cross-stage / cross-chapter HP multiplier (independent of spawn density & squad size). */
    stageHpMul?: number;
    duration?: number;
    enemySeed?: number;
    gateSeed?: number;
    tankWeightMul?: number;
    rusherWeightMul?: number;
    spitterWeightMul?: number;
    eliteStamps?: readonly number[];
    weaponDamageMuls?: [number, number, number];
    weaponIntervalMuls?: [number, number, number];
    goodGateBonus?: number;
    badGatePenalty?: number;
    tankBonusHp?: number;
    stageName?: string;
    blessingName?: string;
    heroId?: string;
    heroName?: string;
    heroAsset?: string;
    skillPowerMul?: number;
    weaponId?: string;
    weaponName?: string;
    weaponAsset?: string;
    weaponColor?: string;
    weaponPelletsBonus?: number;
    /** Enables 1-time in-run near-death RV revive (mainline only; false in daily challenge / tutorial / default tests). */
    allowRevive?: boolean;
    /** Marks a fair-play daily同图 challenge run. */
    isDailyChallenge?: boolean;
};

export type GateEntity = {
    id: number;
    row: number;
    /** Lane 0..2. Each row places gates on exactly two lanes. */
    lane: number;
    side: 'left' | 'right';
    defId: string;
    kind: GateKind;
    value: number;
    label: string;
    good: boolean;
    resolved: boolean;
    resolveFlash: number;
    charge?: number;
    chargeStep?: number;
    upgrades?: number;
    hitFlash?: number;
    shootable?: boolean;
};

/** Width-1 shootable weapon pickup. Destroy to claim its tier. */
export type WeaponCrateEntity = {
    id: number;
    lane: number;
    y: number;
    hp: number;
    maxHp: number;
    tier: number;
    hitFlash: number;
    claimed: boolean;
};

export type EnemyProjectile = {
    id: number;
    lane: number;
    y: number;
    speed: number;
    damage: number;
    color: string;
};

export type EnemyEntity = {
    id: number;
    lane: number;
    displayLane: number;
    y: number;
    /** Visual sub-lane offset in lane widths for staggered stacks. */
    ox: number;
    /** Settled / animated idle offset X in lane widths (visual only). */
    bobX: number;
    /** Settled / animated idle offset Y in world rows (visual only). */
    bobY: number;
    /** >0 while hopping: elapsed time of current hop. */
    hopT: number;
    /** Wait before next hop (randomized per mouse). */
    pauseTimer: number;
    fromBobX: number;
    fromBobY: number;
    toBobX: number;
    toBobY: number;
    hp: number;
    maxHp: number;
    attackMode?: EnemyAttackMode;
    attackPower?: number;
    touchCost: number;
    speed: number;
    state: 'idle' | 'chase' | 'dead';
    kind: EnemyKind;
    laneStepTimer: number;
    hitFlash: number;
    dashState?: 'none' | 'windup' | 'dashing';
    windupTimer?: number;
    spitCooldown?: number;
    vulnTimer?: number;
    vulnMul?: number;
    burnTimer?: number;
    slowTimer?: number;
};

export type FeedbackKind = 'info' | 'damage' | 'gate';

export type Feedback = {
    id: number;
    text: string;
    good: boolean;
    life: number;
    maxLife: number;
    /** Floor column used for horizontal placement. */
    col: number;
    y: number;
    kind: FeedbackKind;
};

export type ShotEvent = {
    id: number;
    fromCol: number;
    toCol: number;
    fromY: number;
    toY: number;
    life: number;
    maxLife: number;
    /** Flight duration (seconds) before the 3D bolt reaches the target and bursts into a spark. */
    travelTime: number;
    tier: number;
    damage: number;
    fromOffsetX?: number;
    toOffsetX?: number;
    fever?: boolean;
    crit?: boolean;
};

export type ShotVisualPhase = {
    phase: 'travel' | 'impact';
    /** 0..1 progress along bolt flight path. */
    travelProgress: number;
    /** 0..1 progress of impact spark after bolt arrival (0 while flying). */
    sparkProgress: number;
};

/** Evaluate whether a shot is still flying or has arrived and should burst its impact spark. */
export function evalShotPhase(
    shot: Pick<ShotEvent, 'life' | 'maxLife' | 'travelTime'>,
): ShotVisualPhase {
    const maxLife = Math.max(1e-4, shot.maxLife);
    const travel = Math.max(0.01, Math.min(maxLife * 0.9, shot.travelTime ?? maxLife * 0.55));
    const elapsed = Math.max(0, Math.min(maxLife, maxLife - shot.life));
    if (elapsed < travel) {
        return {
            phase: 'travel',
            travelProgress: Math.max(0, Math.min(1, elapsed / travel)),
            sparkProgress: 0,
        };
    }
    const sparkDur = Math.max(1e-4, maxLife - travel);
    return {
        phase: 'impact',
        travelProgress: 1,
        sparkProgress: Math.max(0, Math.min(1, (elapsed - travel) / sparkDur)),
    };
}

export type EnemyDeathFx = {
    id: number;
    kind: EnemyKind;
    lane: number;
    ox: number;
    y: number;
    /** Lateral drift velocity (lane widths/sec) matching random backward fall angle. */
    vx: number;
    /** Backward knockback velocity (world rows/sec, positive = away from player). */
    vy: number;
    /** Random backward fall yaw angle in degrees ([-42, +42]). */
    fallAngleDeg: number;
    /** Random body twist/roll in degrees ([-24, +24]). */
    fallRollDeg: number;
    life: number;
    maxLife: number;
    /** Becomes true when the falling body slams the track and collapses into voxel debris. */
    collapsed: boolean;
};

export type VoxelDebris = {
    id: number;
    col: number;
    ox: number;
    y: number;
    h: number;
    vx: number;
    vy: number;
    vh: number;
    rx: number;
    ry: number;
    rz: number;
    vrx: number;
    vry: number;
    vrz: number;
    size: number;
    color: string;
    life: number;
    maxLife: number;
    gravity: number;
};

export type WorldParticle = {
    id: number;
    col: number;
    ox: number;
    y: number;
    h: number;
    vx: number;
    vy: number;
    vh: number;
    size: number;
    color: string;
    life: number;
    maxLife: number;
    gravity: number;
};

export type CombatSfxType =
    | 'shot'
    | 'hit'
    | 'kill'
    | 'crate_break'
    | 'weapon_upgrade'
    | 'unit_gain'
    | 'unit_loss'
    | 'lane_shift'
    | 'gate_hit'
    | 'gate_upgrade'
    | 'gate_good'
    | 'gate_bad'
    | 'hurt'
    | 'skill_focus'
    | 'skill_shield'
    | 'skill_wave'
    | 'fever'
    | 'win'
    | 'lose';

export type CombatSfxEvent = {
    type: CombatSfxType;
    tier?: number;
    intensity?: number;
    combo?: number;
    chargeRatio?: number;
    delta?: number;
};

export type SquadDeltaKind = 'add' | 'mul' | 'boss' | 'sub' | 'div' | 'hurt';

export type SquadDeltaFx = {
    delta: number;
    kind: SquadDeltaKind;
    timer: number;
    maxTimer: number;
    burstId: number;
};

export type WeaponUpgradeFx = {
    tier: number;
    name: string;
    color: string;
    timer: number;
    maxTimer: number;
    burstId: number;
};

export type CombatShockwave = {
    id: number;
    col: number;
    y: number;
    radius: number;
    maxRadius: number;
    color: string;
    life: number;
    maxLife: number;
    style: 'ring' | 'pillar';
};

export type MuzzleFlash = {
    id: number;
    col: number;
    y: number;
    life: number;
    maxLife: number;
    tier: number;
};

export type FireTarget =
    | { kind: 'enemy'; ref: EnemyEntity }
    | { kind: 'crate'; ref: WeaponCrateEntity }
    | { kind: 'gate'; ref: GateEntity };

export const ZG_RULES = Object.freeze({
    laneCount: 3,
    /** Player lane index. One input moves a whole lane. */
    playableFirstCol: 0,
    playableLastCol: 2,
    tilesPerLane: 1,
    /** Middle lane. */
    centerCol: 1,
    initialUnits: 1,
    maxUnits: 40,
    duration: BATTLE_CONFIG.pacing.defaultDuration,
    forwardSpeed: BATTLE_CONFIG.pacing.forwardSpeed,
    introDuration: BATTLE_CONFIG.pacing.introDuration,
    aggroRange: ENEMY_DEFS.normal.aggroRange,
    fireRange: BATTLE_CONFIG.combat.fireRange,
    frontEpsilon: 0.2,
    maxWeaponTier: WEAPON_DEFS.length - 1,
    chaseLaneInterval: 0.55,
    /** Ease speed in lanes/sec. */
    laneEase: 10,
    /** Fly-mouse idle: hop a little, bounce, then pause (not continuous buzz). */
    idleBobX: 0.1,
    idleBobY: 0.16,
    idleStepX: 0.07,
    idleStepY: 0.11,
    idleHopDuration: 0.28,
    idleHopBounce: 0.12,
    idlePauseMin: 0.65,
    idlePauseMax: 1.55,
    /** Unused by 3-lane doors; kept so older callers compile. */
    leftLaneMax: 0,
    leftColMax: 0,
    defaultCrateHp: WEAPON_CRATE_DEFAULT.hp,
    /** Fly-mouse pressure multiplier (forwards to ENEMY_GEN curve). */
    enemyDifficulty: ENEMY_GEN.difficulty,
});

export const WEAPONS: readonly WeaponDef[] = WEAPON_DEFS;

export const ENEMY_STATS = ENEMY_DEFS;

export function gateLabel(kind: GateKind, value: number): string {
    if (kind === 'add') return `+${value}`;
    if (kind === 'sub') return `−${value}`;
    if (kind === 'mul') return `×${value}`;
    return `÷${value}`;
}

export function sideForLane(lane: number): 'left' | 'right' {
    return lane <= ZG_RULES.leftLaneMax ? 'left' : 'right';
}

/** Player column → which door half is active. */
export function sideForCol(col: number): 'left' | 'right' {
    return col <= ZG_RULES.leftColMax ? 'left' : 'right';
}

export function laneFromCol(col: number): number {
    return Math.max(
        0,
        Math.min(
            ZG_RULES.laneCount - 1,
            Math.floor((col - ZG_RULES.playableFirstCol) / ZG_RULES.tilesPerLane),
        ),
    );
}

export function colInLane(col: number, lane: number): boolean {
    const first = ZG_RULES.playableFirstCol + lane * ZG_RULES.tilesPerLane;
    return col >= first && col < first + ZG_RULES.tilesPerLane;
}

export function laneCenterCol(lane: number): number {
    return ZG_RULES.playableFirstCol + lane * ZG_RULES.tilesPerLane + ZG_RULES.tilesPerLane * 0.5 - 0.5;
}

export class ZombieGateModel {
    phase: Phase = 'ready';
    stage = 1;
    unitCount: number = ZG_RULES.initialUnits;
    peakUnits: number = ZG_RULES.initialUnits;
    weaponTier = 0;
    score = 0;
    kills = 0;
    elapsed = 0;
    clock = 0;
    /** Player lane 0..2. One shift moves exactly one lane. */
    playerCol: number = ZG_RULES.centerCol;
    displayCol: number = ZG_RULES.centerCol;
    playerY = 0;
    fireCooldown = 0;
    impact = 0;
    cameraShake = 0;
    squadPopTimer = 0;
    squadHurtTimer = 0;
    squadDeltaFx: SquadDeltaFx | null = null;
    weaponFx: WeaponUpgradeFx | null = null;
    shockwaves: CombatShockwave[] = [];
    damageRemainder = 0;
    hitGraceTimer = 0;
    bonusDistance = 0;
    focusCooldown = 0;
    focusTimer = 0;
    shieldCooldown = 0;
    shieldTimer = 0;
    waveCharge: number = BATTLE_CONFIG.skills.wave.startCharge;
    waveFxTimer = 0;
    heroSkills: readonly HeroSkillDef[] = getHeroSkillDefs('fish');
    skillStates: HeroSkillRuntimeState[] = [];
    skillPowerMul = 1;
    prismTimer = 0;
    fullLaneAimTimer = 0;
    extraRangeBuff = 0;
    gateChargeMul = 1;
    reinforceVolleyTimer = 0;
    breathTimer = 0;
    breathTickTimer = 0;
    slowFieldTimer = 0;
    slowFieldFactor = 1;
    slowFieldColor = '#7fd8ff';
    domainSpeedBuffTimer = 0;
    berserkActive = false;
    berserkKills = 0;
    shieldSpeedMul: number = BATTLE_CONFIG.skills.shield.speedMul;
    shieldRamDamage: number = BATTLE_CONFIG.skills.shield.ramDamage;
    shieldDmgMul = 1;
    shieldColor = '#64f5ec';
    focusColor = '#ffe566';
    waveFxColor = '#64f5ec';
    waveFxRange: number = BATTLE_CONFIG.skills.wave.range;
    waveFxMaxDuration: number = BATTLE_CONFIG.skills.wave.fxDuration;
    cleaveFxTimer = 0;
    cleaveFxLane = 1;
    beamFxTimer = 0;
    novaFxTimer = 0;
    novaAftershockTimer = 0;
    novaAftershockDmg = 0;
    private bookBeamBonusScore = false;
    private suppressUltimateChargeGain = false;
    combo = 0;
    comboTimer = 0;
    feverTimer = 0;
    isDailyChallenge = false;
    reviveAllowed = false;
    reviveUsed = false;
    revivePromptActive = false;
    reviveMinElapsed = 20;
    reviveTargetUnits = 8;
    gates: GateEntity[] = [];
    weaponCrates: WeaponCrateEntity[] = [];
    enemies: EnemyEntity[] = [];
    enemyProjectiles: EnemyProjectile[] = [];
    feedback: Feedback[] = [];
    shots: ShotEvent[] = [];
    muzzles: MuzzleFlash[] = [];
    particles: WorldParticle[] = [];
    deadEnemies: EnemyDeathFx[] = [];
    voxelDebris: VoxelDebris[] = [];
    /** Start-dialog shatter shards (only during intro). */
    burstPixels: BurstPixel[] = [];
    introT = 0;
    runMods: RunModifiers = {};
    heroId = 'fish';
    heroName = '大肥鱼';
    heroAsset = 'fish';
    weaponId = 'bushaoxin';
    weaponName = '';
    weaponAsset = 'weapon-bushaoxin';
    weaponColor = '';
    tutorialMode = false;
    tutorialStep: TutorialStepId = 'move_gate';
    tutorialBlessingPicked = false;
    tutorialBlessingId: TutorialBlessingOption['id'] | null = null;
    tutorialTimeScale = 1;
    tutorialWaitingAction = false;
    tutorialWaveCast = false;
    laneShiftCount = 0;
    lastDeathCause: DeathCause = null;
    private tutorialHoldFire = false;
    private nextId = 1;
    private nextBurstId = 1;
    private volleyHitCounts = new Map<number, number>();
    private pendingSfx: CombatSfxEvent[] = [];

    constructor() {
        this.initHeroSkills();
    }

    get skillCount(): 1 | 2 | 3 {
        return Math.max(1, Math.min(3, this.heroSkills.length)) as 1 | 2 | 3;
    }

    get maxUnits(): number {
        return Math.max(10, Math.round(this.runMods.maxUnits ?? ZG_RULES.maxUnits));
    }

    get duration(): number {
        return this.runMods.duration ?? ZG_RULES.duration;
    }

    get progress(): number {
        return Math.max(0, Math.min(1, this.elapsed / Math.max(1, this.duration)));
    }

    get baseForwardSpeed(): number {
        if (this.tutorialMode) return TUTORIAL_LAYOUT.forwardSpeed;
        return forwardSpeedAt(this.progress);
    }

    get currentForwardSpeed(): number {
        const mul = this.shieldTimer > 0 ? this.shieldSpeedMul : 1;
        return this.baseForwardSpeed * mul;
    }

    get speedMultiplier(): number {
        return Math.round((this.currentForwardSpeed / BATTLE_CONFIG.pacing.forwardSpeed) * 100) / 100;
    }

    get finishRow(): number {
        if (this.tutorialMode) return TUTORIAL_LAYOUT.finishRow;
        return computeFinishRow(this.duration) + this.bonusDistance;
    }

    get isClimaxWave(): boolean {
        return this.progress >= BATTLE_CONFIG.enemies.climaxStart;
    }

    get feverActive(): boolean {
        return this.feverTimer > 0;
    }

    get fireRange(): number {
        return ZG_RULES.fireRange
            + (this.runMods.fireRangeBonus ?? 0)
            + (this.fullLaneAimTimer > 0 ? this.extraRangeBuff : 0);
    }

    get weapon(): WeaponDef {
        const tier = Math.max(0, Math.min(ZG_RULES.maxWeaponTier, this.weaponTier));
        const base = WEAPONS[tier];
        let dmgMul = (this.runMods.damageMul ?? 1) * (this.runMods.weaponDamageMuls?.[tier] ?? 1);
        let intMul = (this.runMods.intervalMul ?? 1) * (this.runMods.weaponIntervalMuls?.[tier] ?? 1);
        let bonusPellets = Math.max(0, Math.round(this.runMods.weaponPelletsBonus ?? 0));
        if (this.prismTimer > 0) {
            dmgMul *= 1.55 * (1 + Math.max(0, this.skillPowerMul - 1) * 0.45);
            intMul *= 0.55;
            bonusPellets += 2;
        }
        if (this.reinforceVolleyTimer > 0) {
            bonusPellets += 1;
        }
        if (this.domainSpeedBuffTimer > 0) {
            intMul *= 0.78;
        }
        if (this.shieldTimer > 0 && this.shieldDmgMul > 1) {
            dmgMul *= this.shieldDmgMul;
        }
        if (this.feverTimer > 0) {
            intMul *= BATTLE_CONFIG.fever.intervalMul;
        }
        const customName = this.weaponName
            ? (tier > 0 ? `${this.weaponName}·${tier + 1}阶` : this.weaponName)
            : base.name;
        const customColor = this.weaponColor || base.color;
        if (dmgMul === 1 && intMul === 1 && bonusPellets === 0 && !this.weaponName && !this.weaponColor) {
            return base;
        }
        return {
            ...base,
            name: customName,
            color: customColor,
            pellets: base.pellets + bonusPellets,
            damage: Math.max(0.5, Math.round(base.damage * dmgMul * 10) / 10),
            interval: Math.max(0.08, Math.round(base.interval * intMul * 1000) / 1000),
        };
    }

    get timeLeft(): number {
        return Math.max(0, this.duration - this.elapsed);
    }

    start(stage = this.stage, opts: { skipIntro?: boolean; runMods?: RunModifiers; tutorialMode?: boolean } = {}) {
        const isTut = Boolean(opts.tutorialMode);
        this.tutorialMode = isTut;
        this.tutorialStep = isTut ? 'pick_blessing' : 'move_gate';
        this.tutorialBlessingPicked = !isTut;
        this.tutorialBlessingId = null;
        this.tutorialTimeScale = isTut ? 0 : 1;
        this.tutorialWaitingAction = isTut;
        this.tutorialWaveCast = false;
        this.tutorialHoldFire = isTut;
        this.laneShiftCount = 0;
        this.lastDeathCause = null;
        this.stage = isTut ? 0 : stage;
        this.runMods = opts.runMods ? { ...opts.runMods } : {};
        if (isTut) {
            this.runMods.duration = TUTORIAL_LAYOUT.duration;
            this.runMods.stageName = '启航演练 · 新兵教程';
            this.runMods.goodGateBonus = Math.max(1, this.runMods.goodGateBonus ?? 1);
            this.runMods.initialUnits = TUTORIAL_LAYOUT.startUnits;
        }
        this.heroId = this.runMods.heroId ?? 'fish';
        this.heroName = this.runMods.heroName ?? '大肥鱼';
        this.heroAsset = this.runMods.heroAsset ?? 'fish';
        this.skillPowerMul = Math.max(0.5, Number.isFinite(this.runMods.skillPowerMul) ? (this.runMods.skillPowerMul as number) : 1);
        this.weaponId = this.runMods.weaponId ?? 'bushaoxin';
        this.weaponName = this.runMods.weaponName ?? '';
        this.weaponAsset = this.runMods.weaponAsset ?? 'weapon-bushaoxin';
        this.weaponColor = this.runMods.weaponColor ?? '';
        this.unitCount = Math.max(1, Math.min(this.maxUnits, Math.round(this.runMods.initialUnits ?? ZG_RULES.initialUnits)));
        this.peakUnits = this.unitCount;
        this.weaponTier = Math.max(0, Math.min(ZG_RULES.maxWeaponTier, Math.round(this.runMods.startingWeaponTier ?? 0)));
        this.score = 0;
        this.kills = 0;
        this.elapsed = 0;
        this.playerCol = isTut ? TUTORIAL_LAYOUT.startCol : ZG_RULES.centerCol;
        this.displayCol = this.playerCol;
        this.playerY = 0;
        this.fireCooldown = 0.25;
        this.impact = 0;
        this.cameraShake = 0;
        this.squadPopTimer = 0;
        this.squadHurtTimer = 0;
        this.squadDeltaFx = null;
        this.weaponFx = null;
        this.shockwaves = [];
        this.damageRemainder = 0;
        this.hitGraceTimer = 0;
        this.bonusDistance = 0;
        this.focusCooldown = 0;
        this.focusTimer = 0;
        this.shieldCooldown = 0;
        this.shieldTimer = 0;
        this.waveCharge = 0;
        this.waveFxTimer = 0;
        this.prismTimer = 0;
        this.fullLaneAimTimer = 0;
        this.extraRangeBuff = 0;
        this.gateChargeMul = 1;
        this.reinforceVolleyTimer = 0;
        this.breathTimer = 0;
        this.breathTickTimer = 0;
        this.slowFieldTimer = 0;
        this.slowFieldFactor = 1;
        this.slowFieldColor = '#7fd8ff';
        this.domainSpeedBuffTimer = 0;
        this.berserkActive = false;
        this.berserkKills = 0;
        this.shieldSpeedMul = BATTLE_CONFIG.skills.shield.speedMul;
        this.shieldRamDamage = BATTLE_CONFIG.skills.shield.ramDamage;
        this.shieldDmgMul = 1;
        this.shieldColor = '#64f5ec';
        this.focusColor = '#ffe566';
        this.waveFxColor = '#64f5ec';
        this.waveFxRange = BATTLE_CONFIG.skills.wave.range;
        this.waveFxMaxDuration = BATTLE_CONFIG.skills.wave.fxDuration;
        this.cleaveFxTimer = 0;
        this.cleaveFxLane = this.playerCol;
        this.beamFxTimer = 0;
        this.novaFxTimer = 0;
        this.novaAftershockTimer = 0;
        this.novaAftershockDmg = 0;
        this.bookBeamBonusScore = false;
        this.suppressUltimateChargeGain = false;
        this.initHeroSkills();
        if (isTut) {
            const ult = this.skillStates.find(s => s.maxCharge > 0);
            if (ult) {
                ult.charge = Math.min(ult.maxCharge, 18);
                this.waveCharge = ult.charge;
            }
        }
        this.combo = 0;
        this.comboTimer = 0;
        this.feverTimer = 0;
        this.isDailyChallenge = !isTut && Boolean(this.runMods.isDailyChallenge);
        this.reviveAllowed = !isTut && !this.isDailyChallenge && this.runMods.allowRevive === true;
        this.reviveUsed = false;
        this.revivePromptActive = false;
        this.reviveTargetUnits = Math.max(8, Math.min(this.maxUnits, 8 + Math.floor(this.stage * 0.8)));
        this.feedback = [];
        this.shots = [];
        this.muzzles = [];
        this.particles = [];
        this.deadEnemies = [];
        this.voxelDebris = [];
        this.pendingSfx = [];
        this.burstPixels = [];
        this.introT = 0;
        this.nextId = 1;
        this.nextBurstId = 1;
        this.gates = [];
        this.weaponCrates = [];
        this.enemies = [];
        this.enemyProjectiles = [];
        if (isTut) {
            this.buildTutorialLevel();
        } else {
            this.buildLevel();
        }
        if (opts.skipIntro) {
            this.phase = 'playing';
            return;
        }
        this.phase = 'intro';
        this.introT = isTut ? 0.35 : ZG_RULES.introDuration;
    }

    startTutorial(opts: { skipIntro?: boolean; runMods?: RunModifiers } = {}) {
        this.start(0, { ...opts, tutorialMode: true });
    }

    /** Pick one of the opening 3-choose-1 blessings during Stage-0 tutorial and launch immediately. */
    pickTutorialBlessing(index: number): boolean {
        if (!this.tutorialMode || this.phase !== 'playing' || this.tutorialStep !== 'pick_blessing' || this.tutorialBlessingPicked) {
            return false;
        }
        const opt = TUTORIAL_BLESSINGS[index];
        if (!opt) return false;

        this.tutorialBlessingPicked = true;
        this.tutorialBlessingId = opt.id;
        this.runMods.blessingName = opt.name;

        if (opt.maxUnitsDelta) {
            this.runMods.maxUnits = Math.max(12, this.maxUnits + opt.maxUnitsDelta);
        }
        if (opt.damageMul) {
            this.runMods.damageMul = (this.runMods.damageMul ?? 1) * opt.damageMul;
        }
        if (opt.intervalMul) {
            this.runMods.intervalMul = (this.runMods.intervalMul ?? 1) * opt.intervalMul;
        }
        if (opt.goodGateBonus) {
            this.runMods.goodGateBonus = (this.runMods.goodGateBonus ?? 0) + opt.goodGateBonus;
        }
        if (opt.badGatePenalty) {
            this.runMods.badGatePenalty = (this.runMods.badGatePenalty ?? 0) + opt.badGatePenalty;
        }

        let gainedUnits = 0;
        if (opt.initialUnitsDelta && opt.initialUnitsDelta > 0) {
            const before = this.unitCount;
            this.unitCount = Math.min(this.maxUnits, this.unitCount + opt.initialUnitsDelta);
            this.peakUnits = Math.max(this.peakUnits, this.unitCount);
            gainedUnits = this.unitCount - before;
        }
        if (gainedUnits > 0) {
            this.triggerSquadGainFx(gainedUnits, this.playerCol, this.playerY + 0.3, 'add');
        } else {
            this.spawnBurst(this.playerCol, this.playerY + 0.4, 10, [opt.accent, '#ffffff', '#ffe566'], 1.8, 0.9, 0.55);
            this.pushSfx({ type: 'gate_good' });
        }
        this.notify(`出发祝福：${opt.name}`, true, this.playerCol, this.playerY + 1.5, 'gate');
        this.tutorialStep = 'move_gate';
        this.tutorialTimeScale = 1;
        this.tutorialWaitingAction = false;
        this.tutorialHoldFire = false;
        return true;
    }

    drainSfxEvents(): CombatSfxEvent[] {
        if (this.pendingSfx.length === 0) return [];
        const out = this.pendingSfx.slice();
        this.pendingSfx.length = 0;
        return out;
    }

    private pushSfx(ev: CombatSfxEvent) {
        if (ev.type === 'hit') {
            for (let i = 0; i < this.pendingSfx.length; i++) {
                if (this.pendingSfx[i].type === 'hit') return;
            }
        }
        if (this.pendingSfx.length >= 32) return;
        this.pendingSfx.push(ev);
    }

    private addShake(amount: number) {
        this.cameraShake = Math.min(1, Math.max(this.cameraShake, amount));
    }

    private enemyVoxelPalette(kind: EnemyKind): readonly string[] {
        // Base squirrel voxel tones (fur grey/brown + cream belly) blended with enemy-kind accents
        if (kind === 'guardian') return ['#ff4d6d', '#ffd65a', '#4a2535', '#f5e6d8', '#85807d'];
        if (kind === 'elite') return ['#ffd65a', '#f5e6d8', '#85807d', '#ff9a4d', '#666260'];
        if (kind === 'tank') return ['#c5d3e3', '#85807d', '#666260', '#a89e97', '#f5e6d8'];
        if (kind === 'rusher') return ['#ff6666', '#85807d', '#f5e6d8', '#666260', '#ff9a4d'];
        if (kind === 'spitter') return ['#8ef056', '#85807d', '#f5e6d8', '#666260', '#d8ffb0'];
        return ['#85807d', '#666260', '#f5e6d8', '#a89e97', '#5e5857'];
    }

    private spawnEnemyDeathFx(target: EnemyEntity) {
        const cap = 28;
        if (this.deadEnemies.length >= cap) {
            this.deadEnemies.shift();
        }
        const fallAngleDeg = (Math.random() * 2 - 1) * 42;
        const fallRollDeg = (Math.random() * 2 - 1) * 24;
        const rad = (fallAngleDeg * Math.PI) / 180;
        const isBoss = target.kind === 'elite' || target.kind === 'guardian';
        const baseKnock = isBoss ? 1.8 : target.kind === 'tank' ? 2.1 : 2.75;
        const knock = baseKnock * (0.85 + Math.random() * 0.35);
        const maxLife = isBoss ? 0.80 : target.kind === 'tank' ? 0.68 : 0.58;
        const fx: EnemyDeathFx = {
            id: this.nextBurstId++,
            kind: target.kind,
            lane: target.displayLane ?? target.lane,
            ox: target.ox ?? 0,
            y: target.y,
            vx: Math.sin(rad) * knock * 0.24,
            vy: Math.cos(rad) * knock,
            fallAngleDeg,
            fallRollDeg,
            life: maxLife,
            maxLife,
            collapsed: false,
        };
        this.deadEnemies.push(fx);
        // Immediate small spray of voxel chips knocked off on the killing blow
        const chipCount = isBoss ? 6 : target.kind === 'tank' ? 4 : 3;
        this.spawnVoxelDebris(
            fx.lane,
            fx.ox,
            fx.y,
            chipCount,
            this.enemyVoxelPalette(target.kind),
            fallAngleDeg,
            isBoss ? 1.35 : target.kind === 'tank' ? 1.15 : 0.95,
            true,
        );
    }

    private spawnVoxelDebris(
        col: number,
        baseOx: number,
        baseY: number,
        count: number,
        colors: readonly string[],
        fallAngleDeg: number,
        scaleMul = 1,
        initialChip = false,
    ) {
        const cap = 200;
        const room = cap - this.voxelDebris.length;
        if (room < count) {
            this.voxelDebris.splice(0, Math.min(this.voxelDebris.length, count - room));
        }
        const rad = (fallAngleDeg * Math.PI) / 180;
        const sinA = Math.sin(rad);
        const cosA = Math.cos(rad);
        for (let i = 0; i < count && this.voxelDebris.length < cap; i++) {
            // Distribute cubes along the fallen body footprint when collapsing, or around chest on initial chip
            const bodyAlong = initialChip ? Math.random() * 0.15 : Math.random() * 0.52 * scaleMul;
            const bodySide = (Math.random() - 0.5) * 0.24 * scaleMul;
            const ang = Math.random() * Math.PI * 2;
            const spread = (initialChip ? 1.8 : 1.35) * (0.45 + Math.random() * 0.85);
            const life = (initialChip ? 0.52 : 0.65) + Math.random() * 0.35;
            const size = (0.11 + Math.random() * 0.09) * Math.min(1.4, 0.75 + scaleMul * 0.28);
            this.voxelDebris.push({
                id: this.nextBurstId++,
                col,
                ox: baseOx + sinA * bodyAlong * 0.45 + bodySide,
                y: baseY + cosA * bodyAlong,
                h: initialChip ? 0.45 + Math.random() * 0.45 : 0.16 + Math.random() * 0.32,
                vx: Math.cos(ang) * spread * 0.32 + sinA * (initialChip ? 0.45 : 0.22),
                vy: Math.sin(ang) * spread * 0.45 + cosA * (initialChip ? 1.25 : 0.55),
                vh: initialChip ? 2.2 + Math.random() * 2.2 : 1.2 + Math.random() * 2.0,
                rx: Math.random() * 360,
                ry: Math.random() * 360,
                rz: Math.random() * 360,
                vrx: (Math.random() * 2 - 1) * 540,
                vry: (Math.random() * 2 - 1) * 540,
                vrz: (Math.random() * 2 - 1) * 540,
                size,
                color: colors[i % colors.length],
                life,
                maxLife: life,
                gravity: 9.2,
            });
        }
    }

    private spawnBurst(
        col: number,
        y: number,
        count: number,
        colors: readonly string[],
        speed = 2.4,
        size = 1,
        startH = 0.65,
    ) {
        const cap = 120;
        const room = cap - this.particles.length;
        const n = Math.max(0, Math.min(count, room > 0 ? room : count));
        if (room <= 0 && n > 0) {
            this.particles.splice(0, Math.min(this.particles.length, count));
        }
        for (let i = 0; i < count && this.particles.length < cap; i++) {
            const ang = (Math.PI * 2 * (i + Math.random() * 0.65)) / Math.max(1, count);
            const spd = speed * (0.5 + Math.random() * 0.75);
            const life = 0.28 + Math.random() * 0.28;
            this.particles.push({
                id: this.nextBurstId++,
                col,
                ox: (Math.random() - 0.5) * 0.22,
                y: y + (Math.random() - 0.5) * 0.16,
                h: startH + Math.random() * 0.25,
                vx: Math.cos(ang) * spd * 0.48,
                vy: Math.sin(ang) * spd * 0.55,
                vh: 1.6 + Math.random() * 2.2,
                size: size * (0.75 + Math.random() * 0.55),
                color: colors[i % colors.length],
                life,
                maxLife: life,
                gravity: 6.5,
            });
        }
    }

    private spawnShockwave(
        col: number,
        y: number,
        maxRadius: number,
        color: string,
        maxLife = 0.42,
        style: 'ring' | 'pillar' = 'ring',
    ) {
        const cap = 24;
        if (this.shockwaves.length >= cap) {
            this.shockwaves.shift();
        }
        this.shockwaves.push({
            id: this.nextBurstId++,
            col,
            y,
            radius: 0.25,
            maxRadius,
            color,
            life: maxLife,
            maxLife,
            style,
        });
    }

    private triggerSquadGainFx(delta: number, col: number, y: number, kind: 'add' | 'mul' | 'boss') {
        if (delta <= 0) return;
        const isBig = kind === 'mul' || kind === 'boss' || delta >= 4;
        const maxTimer = isBig ? 1.15 : 0.85;
        this.squadPopTimer = Math.max(this.squadPopTimer, isBig ? 0.52 : 0.40);
        this.squadDeltaFx = {
            delta,
            kind,
            timer: maxTimer,
            maxTimer,
            burstId: this.nextBurstId++,
        };
        const primary = kind === 'mul' ? '#45b8ff' : kind === 'boss' ? '#ffe566' : '#3cf0ae';
        const palette = kind === 'mul'
            ? ['#45b8ff', '#ffe566', '#64f5ec', '#ffffff']
            : kind === 'boss'
                ? ['#ffe566', '#9dffb0', '#64f5ec', '#ffffff']
                : ['#3cf0ae', '#9dffb0', '#64f5ec', '#ffffff'];
        this.spawnBurst(
            this.playerCol,
            this.playerY + 0.15,
            isBig ? 20 : 12,
            palette,
            isBig ? 3.1 : 2.3,
            isBig ? 1.2 : 0.95,
            0.45,
        );
        this.spawnVoxelDebris(
            this.playerCol,
            0,
            this.playerY + 0.15,
            isBig ? 10 : 6,
            palette,
            0,
            isBig ? 1.05 : 0.85,
            true,
        );
        this.spawnShockwave(this.playerCol, this.playerY + 0.15, isBig ? 2.6 : 1.8, primary, isBig ? 0.52 : 0.38, 'ring');
        this.spawnShockwave(this.playerCol, this.playerY + 0.15, isBig ? 1.9 : 1.35, primary, isBig ? 0.56 : 0.40, 'pillar');
        if (Math.abs(y - this.playerY) > 0.4 || col !== this.playerCol) {
            this.spawnShockwave(col, y, isBig ? 2.1 : 1.5, primary, 0.40, 'ring');
        }
        if (isBig) this.addShake(kind === 'mul' ? 0.34 : 0.24);
        const intensity = kind === 'mul' ? 3 : isBig ? 2 : 1;
        this.pushSfx({ type: 'unit_gain', intensity, delta });
    }

    private triggerSquadLossFx(lost: number, col: number, y: number, kind: 'sub' | 'div' | 'hurt') {
        if (lost <= 0) return;
        const isHeavy = kind === 'div' || lost >= 3;
        const maxTimer = isHeavy ? 1.05 : 0.80;
        this.squadHurtTimer = Math.max(this.squadHurtTimer, isHeavy ? 0.46 : 0.34);
        this.squadDeltaFx = {
            delta: -lost,
            kind,
            timer: maxTimer,
            maxTimer,
            burstId: this.nextBurstId++,
        };
        const primary = kind === 'div' ? '#d966ff' : '#ff3b6b';
        const palette = kind === 'div'
            ? ['#d966ff', '#ff3b6b', '#ff9a4d', '#ffffff']
            : ['#ff3b6b', '#ff6b4a', '#ffd65a', '#ffffff'];
        this.spawnBurst(
            this.playerCol,
            this.playerY + 0.1,
            isHeavy ? 18 : 11,
            palette,
            isHeavy ? 3.0 : 2.2,
            isHeavy ? 1.15 : 0.92,
            0.55,
        );
        this.spawnVoxelDebris(
            this.playerCol,
            0,
            this.playerY + 0.1,
            isHeavy ? 12 : 7,
            palette,
            180,
            isHeavy ? 1.1 : 0.85,
            true,
        );
        this.spawnShockwave(this.playerCol, this.playerY + 0.1, isHeavy ? 2.4 : 1.7, primary, isHeavy ? 0.48 : 0.36, 'ring');
        if (Math.abs(y - this.playerY) > 0.4 || col !== this.playerCol) {
            this.spawnShockwave(col, y, 1.6, primary, 0.36, 'ring');
        }
        this.impact = Math.max(this.impact, isHeavy ? 0.92 : 0.58);
        this.addShake(isHeavy ? 0.48 : 0.28);
        const intensity = kind === 'div' ? 3 : isHeavy ? 2 : 1;
        this.pushSfx({ type: 'unit_loss', intensity, delta: -lost });
    }

    private triggerWeaponUpgradeFx(newTier: number, crateCol: number, crateY: number) {
        const w = this.weapon;
        const color = this.weaponColor || w.color || '#ffe566';
        const maxTimer = 1.35;
        this.weaponFx = {
            tier: newTier,
            name: w.name,
            color,
            timer: maxTimer,
            maxTimer,
            burstId: this.nextBurstId++,
        };
        this.squadPopTimer = Math.max(this.squadPopTimer, 0.52);
        this.addShake(0.56);
        const palette = [color, '#ffe566', '#00f0ff', '#ffffff'];
        // Dramatic explosion at crate + ascension forge pillar & shockwaves on squad
        this.spawnShockwave(crateCol, crateY, 2.5, color, 0.50, 'ring');
        this.spawnVoxelDebris(crateCol, 0, crateY, 12, palette, 0, 1.15, true);
        this.spawnBurst(this.playerCol, this.playerY + 0.2, 22, palette, 3.2, 1.25, 0.55);
        this.spawnVoxelDebris(this.playerCol, 0, this.playerY + 0.2, 12, palette, 0, 1.1, true);
        this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.9, color, 0.58, 'ring');
        this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.2, '#ffe566', 0.66, 'pillar');
        this.pushSfx({ type: 'weapon_upgrade', tier: newTier, intensity: newTier + 1 });
    }

    private initHeroSkills() {
        this.heroSkills = getHeroSkillDefs(this.heroId);
        this.skillStates = this.heroSkills.map((def, slot) => ({
            id: def.id,
            slot,
            cooldown: 0,
            maxCooldown: def.cooldown,
            charge: def.startCharge,
            maxCharge: def.maxCharge,
            activeTimer: 0,
            maxActiveTimer: def.duration,
        }));
        this.syncLegacySkillMirrors();
    }

    private syncLegacySkillMirrors() {
        this.focusTimer = Math.max(
            this.prismTimer,
            this.fullLaneAimTimer,
            this.reinforceVolleyTimer,
            this.domainSpeedBuffTimer,
        );
        const s0 = this.skillStates[0];
        const s0Def = this.heroSkills[0];
        this.focusCooldown = (s0 && s0Def && s0Def.resource === 'cooldown') ? s0.cooldown : 0;
        const shieldIdx = this.skillStates.findIndex(
            (st, idx) => st.id === 'axe_berserk' || st.id === 'cat_phase' || (idx === 1 && this.heroSkills[idx]?.resource === 'cooldown'),
        );
        this.shieldCooldown = shieldIdx >= 0 ? this.skillStates[shieldIdx].cooldown : 0;
        const chargeIdx = this.heroSkills.findIndex(d => d.resource === 'charge');
        this.waveCharge = chargeIdx >= 0 ? (this.skillStates[chargeIdx]?.charge ?? 0) : 0;
    }

    getSkillSlot(slot: number): HeroSkillRuntimeState | null {
        return this.skillStates[slot] ?? null;
    }

    getSkillDef(slot: number): HeroSkillDef | null {
        return this.heroSkills[slot] ?? null;
    }

    findSkillSlot(skill: SkillId): number {
        const direct = this.heroSkills.findIndex(d => d.id === skill);
        if (direct >= 0) return direct;
        if (skill === 'focus') {
            return this.heroSkills[0]?.resource === 'cooldown' ? 0 : -1;
        }
        if (skill === 'shield') {
            const shieldSkill = this.heroSkills.findIndex(d => d.id === 'axe_berserk' || d.id === 'cat_phase');
            if (shieldSkill >= 0) return shieldSkill;
            return this.heroSkills[1]?.resource === 'cooldown' ? 1 : -1;
        }
        if (skill === 'wave') {
            return this.heroSkills.findIndex(d => d.resource === 'charge');
        }
        return -1;
    }

    canUseSkillSlot(slot: number): boolean {
        if (this.phase !== 'playing') return false;
        if (this.tutorialMode && this.tutorialStep === 'pick_blessing') return false;
        const def = this.heroSkills[slot];
        const st = this.skillStates[slot];
        if (!def || !st) return false;
        if (def.resource === 'charge') {
            return st.maxCharge > 0 && st.charge >= st.maxCharge;
        }
        return st.cooldown <= 0 && st.activeTimer <= 0;
    }

    canUseSkill(skill: SkillId): boolean {
        const slot = this.findSkillSlot(skill);
        return slot >= 0 && this.canUseSkillSlot(slot);
    }

    triggerSkill(skill: SkillId): boolean {
        const slot = this.findSkillSlot(skill);
        return slot >= 0 && this.triggerSkillSlot(slot);
    }

    private grantSkillReinforcements(amount: number): number {
        const before = this.unitCount;
        this.unitCount = Math.min(this.maxUnits, this.unitCount + Math.max(0, Math.round(amount)));
        this.peakUnits = Math.max(this.peakUnits, this.unitCount);
        const gained = this.unitCount - before;
        if (gained > 0) {
            this.triggerSquadGainFx(gained, this.playerCol, this.playerY + 0.3, 'add');
        }
        return gained;
    }

    private upgradeShootableGatesInRange(range: number, steps: number): number {
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        let upgradedCount = 0;
        for (const g of this.gates) {
            if (g.resolved || g.shootable === false || g.kind === 'mul') continue;
            if (g.row < this.playerY || g.row > this.playerY + range) continue;
            let didUpgrade = false;
            for (let s = 0; s < steps; s++) {
                if ((g.upgrades ?? 0) >= shootCfg.maxUpgrades) break;
                const stepHits = g.chargeStep ?? shootCfg.hitsPerStep;
                if (this.damageGate(g, stepHits)) {
                    didUpgrade = true;
                } else {
                    break;
                }
            }
            if (didUpgrade) upgradedCount += 1;
        }
        return upgradedCount;
    }

    private pulseDragonBreath() {
        const P = this.skillPowerMul;
        const range = 13;
        this.enemyProjectiles = this.enemyProjectiles.filter(
            p => p.y < this.playerY - 0.5 || p.y > this.playerY + range,
        );
        const baseDmg = Math.max(0.5, Math.round(3.5 * P * 10) / 10);
        const laneDmg = Math.max(0.5, Math.round(7.0 * P * 10) / 10);
        let anyDead = false;
        for (const e of this.enemies) {
            if (e.state === 'dead') continue;
            if (e.y >= this.playerY - 0.3 && e.y <= this.playerY + range) {
                const dmg = e.lane === this.playerCol ? laneDmg : baseDmg;
                this.damageEnemy(e, dmg);
                if (e.hp <= 0) {
                    anyDead = true;
                } else {
                    e.burnTimer = Math.max(e.burnTimer ?? 0, 0.8);
                }
            }
        }
        if (anyDead) {
            this.enemies = this.enemies.filter(e => e.state !== 'dead');
        }
        this.spawnBurst(this.playerCol, this.playerY + 1.2, 6, ['#e38cff', '#ff9a4d', '#ffe566'], 2.1, 0.85, 0.45);
    }

    private triggerNovaAftershock() {
        const dmg = this.novaAftershockDmg;
        this.novaAftershockDmg = 0;
        if (dmg <= 0) return;
        const range = 24;
        this.enemyProjectiles = this.enemyProjectiles.filter(
            p => p.y < this.playerY - 1 || p.y > this.playerY + range,
        );
        this.addShake(0.45);
        this.spawnBurst(this.playerCol, this.playerY + 0.5, 18, ['#c77dff', '#ffe566', '#ffffff'], 3.2, 1.2, 0.55);
        this.spawnShockwave(this.playerCol, this.playerY + 0.3, 3.4, '#c77dff', 0.52, 'ring');
        this.suppressUltimateChargeGain = true;
        try {
            for (const e of this.enemies) {
                if (e.state === 'dead') continue;
                if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                    this.damageEnemy(e, dmg);
                }
            }
        } finally {
            this.suppressUltimateChargeGain = false;
        }
        this.enemies = this.enemies.filter(e => e.state !== 'dead');
        this.notify('星陨余震！', true, this.playerCol, this.playerY + 1.1, 'gate');
    }

    private finishBerserkBuff() {
        if (!this.berserkActive) return;
        this.berserkActive = false;
        const kills = this.berserkKills;
        this.berserkKills = 0;
        if (kills >= 2 && this.unitCount > 0) {
            const gained = this.grantSkillReinforcements(1);
            if (gained > 0) {
                this.notify('战神回援！+1伙伴', true, this.playerCol, this.playerY + 0.6, 'gate');
            }
        }
    }

    triggerSkillSlot(slot: number): boolean {
        if (!this.canUseSkillSlot(slot)) return false;
        const def = this.heroSkills[slot];
        const st = this.skillStates[slot];
        if (!def || !st) return false;
        const P = this.skillPowerMul;

        if (def.resource === 'charge') {
            st.charge = 0;
            st.activeTimer = def.duration;
            st.maxActiveTimer = def.duration;
        } else {
            st.activeTimer = def.duration;
            st.maxActiveTimer = def.duration;
            st.cooldown = def.cooldown;
            st.maxCooldown = def.cooldown;
        }

        switch (def.id) {
            case 'fish_tide': {
                const range = 16;
                this.waveFxColor = '#5ce6f0';
                this.waveFxRange = range;
                this.waveFxMaxDuration = def.duration;
                this.waveFxTimer = def.duration;
                this.impact = 0.6;
                this.addShake(0.52);
                this.spawnBurst(this.playerCol, this.playerY + 0.4, 20, ['#5ce6f0', '#00f0ff', '#ffffff'], 3.2, 1.25, 0.6);
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 3.2, '#5ce6f0', 0.55, 'ring');
                this.pushSfx({ type: 'skill_wave' });
                this.enemyProjectiles = this.enemyProjectiles.filter(
                    p => p.y < this.playerY - 1 || p.y > this.playerY + range,
                );
                const dmg = Math.max(0.5, Math.round(14 * P * 10) / 10);
                const crateDmg = Math.max(0.5, Math.round(12 * P * 10) / 10);
                this.suppressUltimateChargeGain = true;
                try {
                    for (const e of this.enemies) {
                        if (e.state === 'dead') continue;
                        if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                            this.damageEnemy(e, dmg);
                            if (e.hp > 0 && e.kind !== 'guardian') {
                                e.y += 2.5;
                                if (e.attackMode === 'dash_charge') {
                                    e.dashState = 'none';
                                    e.windupTimer = 0.7;
                                }
                            }
                        }
                    }
                    for (const c of this.weaponCrates) {
                        if (c.claimed || c.hp <= 0) continue;
                        if (c.y >= this.playerY - 0.5 && c.y <= this.playerY + range) {
                            this.damageCrate(c, crateDmg);
                        }
                    }
                } finally {
                    this.suppressUltimateChargeGain = false;
                }
                this.enemies = this.enemies.filter(e => e.state !== 'dead');
                this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
                this.notify('深海巨浪！', true, this.playerCol, this.playerY + 1.2, 'gate');
                break;
            }
            case 'axe_cleave': {
                const range = 10.5;
                this.cleaveFxTimer = def.duration;
                this.cleaveFxLane = this.playerCol;
                this.impact = 0.48;
                this.addShake(0.42);
                this.spawnBurst(this.playerCol, this.playerY + 0.5, 18, ['#ffd966', '#ff9a4d', '#ffffff'], 2.9, 1.15, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 2.8, '#ffd966', 0.46, 'ring');
                this.pushSfx({ type: 'skill_focus' });
                const baseDmg = Math.max(0.5, Math.round(18 * P * 10) / 10);
                const crateDmg = Math.max(0.5, Math.round(18 * P * 10) / 10);
                for (const e of this.enemies) {
                    if (e.state === 'dead') continue;
                    if (Math.abs(e.lane - this.playerCol) > 1) continue;
                    if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                        const dmg = (e.kind === 'tank' || e.kind === 'elite')
                            ? Math.round(baseDmg * 1.75 * 10) / 10
                            : baseDmg;
                        this.damageEnemy(e, dmg);
                        if (e.hp > 0) {
                            e.vulnTimer = Math.max(e.vulnTimer ?? 0, 4.0);
                            e.vulnMul = Math.max(e.vulnMul ?? 1, 1.35);
                        }
                    }
                }
                for (const c of this.weaponCrates) {
                    if (c.claimed || c.hp <= 0) continue;
                    if (Math.abs(c.lane - this.playerCol) > 1) continue;
                    if (c.y >= this.playerY - 0.5 && c.y <= this.playerY + range) {
                        this.damageCrate(c, crateDmg);
                    }
                }
                this.enemies = this.enemies.filter(e => e.state !== 'dead');
                this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
                this.notify('裂地旋斧！破甲易伤', true, this.playerCol, this.playerY + 0.8, 'gate');
                break;
            }
            case 'axe_berserk': {
                this.shieldTimer = Math.max(this.shieldTimer, def.duration);
                this.shieldSpeedMul = 1.28;
                this.shieldRamDamage = Math.max(1, Math.round(10 * P * 10) / 10);
                this.shieldDmgMul = 1.30;
                this.shieldColor = '#ffd966';
                this.berserkActive = true;
                this.berserkKills = 0;
                this.addShake(0.28);
                this.spawnBurst(this.playerCol, this.playerY + 0.3, 16, ['#ffd966', '#ff668c', '#ffffff'], 2.5, 1.1, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.4, '#ffd966', 0.48, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.6, '#ff668c', 0.48, 'pillar');
                this.pushSfx({ type: 'skill_shield' });
                this.notify('战神霸体！冲撞增伤', true, this.playerCol, this.playerY + 0.6, 'gate');
                break;
            }
            case 'dragon_reinforce': {
                const count = Math.max(3, Math.round(3 * P));
                const gained = this.grantSkillReinforcements(count);
                this.reinforceVolleyTimer = Math.max(this.reinforceVolleyTimer, def.duration);
                this.focusColor = '#64e3ad';
                this.fireCooldown = Math.min(this.fireCooldown, 0.02);
                this.addShake(0.26);
                this.spawnBurst(this.playerCol, this.playerY + 0.3, 16, ['#64e3ad', '#c8ffeb', '#ffffff'], 2.5, 1.1, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.4, '#64e3ad', 0.46, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.7, '#c8ffeb', 0.50, 'pillar');
                this.pushSfx({ type: 'skill_focus' });
                this.notify(
                    gained > 0 ? `龙群空降！+${gained}伙伴` : '龙群空降！弹丸+1',
                    true,
                    this.playerCol,
                    this.playerY + 0.6,
                    'gate',
                );
                break;
            }
            case 'dragon_breath': {
                this.breathTimer = Math.max(this.breathTimer, def.duration);
                this.breathTickTimer = 0.35;
                this.addShake(0.30);
                this.spawnBurst(this.playerCol, this.playerY + 0.4, 16, ['#e38cff', '#ff9a4d', '#ffffff'], 2.7, 1.1, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 2.5, '#e38cff', 0.48, 'ring');
                this.pushSfx({ type: 'skill_focus' });
                this.pulseDragonBreath();
                this.notify('龙息横扫！三道龙焰', true, this.playerCol, this.playerY + 0.7, 'gate');
                break;
            }
            case 'dragon_domain': {
                const range = 18;
                this.slowFieldTimer = Math.max(this.slowFieldTimer, def.duration);
                this.slowFieldFactor = Math.min(this.slowFieldFactor, 0.40);
                this.slowFieldColor = '#c8b8ff';
                this.domainSpeedBuffTimer = Math.max(this.domainSpeedBuffTimer, def.duration);
                this.focusColor = '#c8b8ff';
                this.waveFxColor = '#c8b8ff';
                this.waveFxRange = range;
                this.waveFxMaxDuration = 1.0;
                this.waveFxTimer = 1.0;
                this.impact = 0.62;
                this.addShake(0.55);
                this.spawnBurst(this.playerCol, this.playerY + 0.4, 22, ['#c8b8ff', '#e8e0ff', '#ffffff'], 3.2, 1.25, 0.6);
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 3.3, '#c8b8ff', 0.55, 'ring');
                this.pushSfx({ type: 'skill_wave' });
                this.enemyProjectiles = this.enemyProjectiles.filter(
                    p => p.y < this.playerY - 1 || p.y > this.playerY + range,
                );
                const waveDmg = Math.max(1, Math.round((12 + this.unitCount * 0.7) * P * 10) / 10);
                const crateDmg = Math.max(1, Math.round(14 * P * 10) / 10);
                this.suppressUltimateChargeGain = true;
                try {
                    for (const e of this.enemies) {
                        if (e.state === 'dead') continue;
                        if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                            this.damageEnemy(e, waveDmg);
                            if (e.hp > 0 && e.kind !== 'guardian') {
                                e.slowTimer = Math.max(e.slowTimer ?? 0, def.duration);
                            }
                        }
                    }
                    for (const c of this.weaponCrates) {
                        if (c.claimed || c.hp <= 0) continue;
                        if (c.y >= this.playerY - 0.5 && c.y <= this.playerY + range) {
                            this.damageCrate(c, crateDmg);
                        }
                    }
                } finally {
                    this.suppressUltimateChargeGain = false;
                }
                this.enemies = this.enemies.filter(e => e.state !== 'dead');
                this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
                this.notify('穹顶龙威！全图龙压', true, this.playerCol, this.playerY + 1.2, 'gate');
                break;
            }
            case 'book_rewrite': {
                const steps = P >= 1.55 ? 2 : 1;
                const upgradedGates = this.upgradeShootableGatesInRange(20, steps);
                const hackRatio = Math.min(0.85, 0.55 * P);
                for (const c of this.weaponCrates) {
                    if (c.claimed || c.hp <= 0) continue;
                    if (c.y >= this.playerY && c.y <= this.playerY + 20) {
                        const hackDmg = Math.max(8, Math.round(c.maxHp * hackRatio));
                        this.damageCrate(c, hackDmg);
                    }
                }
                this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
                for (const e of this.enemies) {
                    if (e.state === 'dead' || e.lane !== this.playerCol) continue;
                    if (e.y >= this.playerY && e.y <= this.playerY + 16) {
                        e.vulnTimer = Math.max(e.vulnTimer ?? 0, 5.0);
                        e.vulnMul = Math.max(e.vulnMul ?? 1, 1.40);
                    }
                }
                this.fullLaneAimTimer = Math.max(this.fullLaneAimTimer, def.duration);
                this.extraRangeBuff = Math.max(this.extraRangeBuff, 2.5);
                this.focusColor = '#ff9a4d';
                this.fireCooldown = Math.min(this.fireCooldown, 0.02);
                this.addShake(0.30);
                this.spawnBurst(this.playerCol, this.playerY + 0.3, 16, ['#ff9a4d', '#ffe2c2', '#ffffff'], 2.5, 1.1, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.5, '#ff9a4d', 0.48, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.7, '#ffe2c2', 0.50, 'pillar');
                this.pushSfx({ type: 'skill_focus' });
                this.notify(
                    upgradedGates > 0 ? `法典改写！升级${upgradedGates}道门` : '法典改写！全道满伤',
                    true,
                    this.playerCol,
                    this.playerY + 0.7,
                    'gate',
                );
                break;
            }
            case 'book_frost': {
                const range = 15;
                this.enemyProjectiles = this.enemyProjectiles.filter(
                    p => p.y < this.playerY - 1 || p.y > this.playerY + 18,
                );
                this.slowFieldTimer = Math.max(this.slowFieldTimer, def.duration);
                this.slowFieldFactor = Math.min(this.slowFieldFactor, 0.25);
                this.slowFieldColor = '#7fd8ff';
                this.waveFxColor = '#7fd8ff';
                this.waveFxRange = range;
                this.waveFxMaxDuration = 0.75;
                this.waveFxTimer = 0.75;
                this.addShake(0.30);
                this.spawnBurst(this.playerCol, this.playerY + 0.35, 16, ['#7fd8ff', '#d8f6ff', '#ffffff'], 2.6, 1.1, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.25, 2.7, '#7fd8ff', 0.48, 'ring');
                this.pushSfx({ type: 'skill_shield' });
                const dmg = Math.max(0.5, Math.round(8 * P * 10) / 10);
                for (const e of this.enemies) {
                    if (e.state === 'dead') continue;
                    if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                        this.damageEnemy(e, dmg);
                        if (e.hp > 0 && e.kind !== 'guardian') {
                            e.slowTimer = Math.max(e.slowTimer ?? 0, def.duration);
                            if (e.attackMode === 'dash_charge') {
                                e.dashState = 'none';
                                e.windupTimer = 0.9;
                            }
                        }
                    }
                }
                this.enemies = this.enemies.filter(e => e.state !== 'dead');
                this.notify('寒霜秘页！冰封减速', true, this.playerCol, this.playerY + 0.7, 'gate');
                break;
            }
            case 'book_beam': {
                const range = 22;
                this.beamFxTimer = def.duration;
                this.impact = 0.65;
                this.addShake(0.56);
                this.spawnBurst(this.playerCol, this.playerY + 0.4, 22, ['#f5d882', '#fff6d6', '#ffffff'], 3.2, 1.25, 0.6);
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 3.2, '#f5d882', 0.55, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 2.2, '#fff6d6', 0.58, 'pillar');
                this.pushSfx({ type: 'skill_wave' });
                this.enemyProjectiles = this.enemyProjectiles.filter(
                    p => p.y < this.playerY - 1 || p.y > this.playerY + range,
                );
                const baseDmg = Math.max(1, Math.round(22 * P * 10) / 10);
                const crateDmg = Math.max(1, Math.round(18 * P * 10) / 10);
                this.suppressUltimateChargeGain = true;
                this.bookBeamBonusScore = true;
                try {
                    for (const e of this.enemies) {
                        if (e.state === 'dead') continue;
                        if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                            const dmg = (e.kind === 'tank' || e.kind === 'elite')
                                ? Math.round(baseDmg * 1.35 * 10) / 10
                                : baseDmg;
                            this.damageEnemy(e, dmg);
                        }
                    }
                    for (const c of this.weaponCrates) {
                        if (c.claimed || c.hp <= 0) continue;
                        if (c.y >= this.playerY - 0.5 && c.y <= this.playerY + range) {
                            this.damageCrate(c, crateDmg);
                        }
                    }
                } finally {
                    this.bookBeamBonusScore = false;
                    this.suppressUltimateChargeGain = false;
                }
                this.enemies = this.enemies.filter(e => e.state !== 'dead');
                this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
                this.notify('真理圣光！三道裁决', true, this.playerCol, this.playerY + 1.2, 'gate');
                break;
            }
            case 'cat_prism': {
                this.prismTimer = Math.max(this.prismTimer, def.duration);
                this.fullLaneAimTimer = Math.max(this.fullLaneAimTimer, def.duration);
                this.extraRangeBuff = Math.max(this.extraRangeBuff, 2.0);
                this.gateChargeMul = 2.0;
                this.focusColor = '#c77dff';
                this.fireCooldown = Math.min(this.fireCooldown, 0.02);
                this.addShake(0.32);
                this.spawnBurst(this.playerCol, this.playerY + 0.3, 18, ['#c77dff', '#f0dbff', '#ffe566', '#ffffff'], 2.7, 1.15, 0.55);
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.6, '#c77dff', 0.48, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.8, '#ffe566', 0.52, 'pillar');
                this.pushSfx({ type: 'skill_focus' });
                this.notify('双星超频！全道极速', true, this.playerCol, this.playerY + 0.7, 'gate');
                break;
            }
            case 'cat_phase': {
                this.enemyProjectiles = this.enemyProjectiles.filter(
                    p => p.y < this.playerY - 1 || p.y > this.playerY + 22,
                );
                this.shieldTimer = Math.max(this.shieldTimer, def.duration);
                this.shieldSpeedMul = 1.25;
                this.shieldRamDamage = Math.max(1, Math.round(14 * P * 10) / 10);
                this.shieldDmgMul = 1.20;
                this.shieldColor = '#64f5ec';
                this.slowFieldTimer = Math.max(this.slowFieldTimer, def.duration);
                this.slowFieldFactor = Math.min(this.slowFieldFactor, 0.35);
                this.slowFieldColor = '#64f5ec';
                for (const e of this.enemies) {
                    if (e.state === 'dead' || e.kind === 'guardian') continue;
                    if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + 18) {
                        e.slowTimer = Math.max(e.slowTimer ?? 0, def.duration);
                        if (e.attackMode === 'dash_charge') {
                            e.dashState = 'none';
                            e.windupTimer = 0.85;
                        }
                    }
                }
                this.upgradeShootableGatesInRange(18, 1);
                const reinforce = Math.max(2, Math.round(2 * Math.min(1.6, P)));
                const gained = this.grantSkillReinforcements(reinforce);
                this.addShake(0.30);
                this.spawnBurst(this.playerCol, this.playerY + 0.3, 18, ['#64f5ec', '#c77dff', '#ffffff'], 2.6, 1.1, 0.55);
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.7, '#64f5ec', 0.48, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.8, '#c77dff', 0.50, 'pillar');
                this.pushSfx({ type: 'skill_shield' });
                this.notify(
                    gained > 0 ? `星界相位！护盾+${gained}伙伴` : '星界相位！时空护盾',
                    true,
                    this.playerCol,
                    this.playerY + 0.7,
                    'gate',
                );
                break;
            }
            case 'cat_nova': {
                const range = 24;
                this.novaFxTimer = def.duration;
                this.waveFxColor = '#ffe566';
                this.waveFxRange = range;
                this.waveFxMaxDuration = def.duration;
                this.waveFxTimer = def.duration;
                this.impact = 0.78;
                this.addShake(0.68);
                this.spawnBurst(this.playerCol, this.playerY + 0.4, 26, ['#ffe566', '#c77dff', '#64f5ec', '#ffffff'], 3.5, 1.35, 0.65);
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 3.6, '#ffe566', 0.58, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.3, 2.5, '#c77dff', 0.60, 'pillar');
                this.pushSfx({ type: 'skill_wave' });
                this.enemyProjectiles = this.enemyProjectiles.filter(
                    p => p.y < this.playerY - 1 || p.y > this.playerY + range,
                );
                const stage1Dmg = Math.max(1, Math.round(34 * P * 10) / 10);
                const crateDmg = Math.max(1, Math.round(36 * P * 10) / 10);
                this.suppressUltimateChargeGain = true;
                try {
                    for (const e of this.enemies) {
                        if (e.state === 'dead') continue;
                        if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + range) {
                            const dmg = (e.kind === 'tank' || e.kind === 'elite')
                                ? Math.round(stage1Dmg * 1.4 * 10) / 10
                                : stage1Dmg;
                            this.damageEnemy(e, dmg);
                        }
                    }
                    for (const c of this.weaponCrates) {
                        if (c.claimed || c.hp <= 0) continue;
                        if (c.y >= this.playerY - 0.5 && c.y <= this.playerY + range) {
                            this.damageCrate(c, crateDmg);
                        }
                    }
                } finally {
                    this.suppressUltimateChargeGain = false;
                }
                this.novaAftershockTimer = 0.55;
                this.novaAftershockDmg = Math.max(1, Math.round(16 * P * 10) / 10);
                this.feverTimer = Math.max(this.feverTimer, 6.5);
                this.comboTimer = Math.max(this.comboTimer, BATTLE_CONFIG.fever.comboWindow);
                const novaReinforce = Math.max(3, Math.round(3 * Math.min(1.8, P)));
                this.grantSkillReinforcements(novaReinforce);
                for (const other of this.skillStates) {
                    if ((other.id === 'cat_prism' || other.id === 'cat_phase') && other.cooldown > 0) {
                        other.cooldown = Math.round(other.cooldown * 0.65 * 100) / 100;
                    }
                }
                this.enemies = this.enemies.filter(e => e.state !== 'dead');
                this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
                this.notify('超新星陨！星辰爆发', true, this.playerCol, this.playerY + 1.2, 'gate');
                break;
            }
        }

        if (this.tutorialMode && def.resource === 'charge') {
            this.tutorialWaveCast = true;
            this.tutorialTimeScale = 1;
            this.tutorialWaitingAction = false;
            this.tutorialHoldFire = false;
        }
        this.syncLegacySkillMirrors();
        return true;
    }

    /** Presentation seeds shards once after start (needs live play height). */
    seedIntroBurst(pixels: Omit<BurstPixel, 'id'>[]) {
        if (this.phase !== 'intro' || this.burstPixels.length > 0) return;
        this.burstPixels = pixels.map((p) => ({ ...p, id: this.nextBurstId++ }));
    }

    /** Move one whole lane left/right. */
    shiftLane(delta: number) {
        if (this.phase !== 'playing') return;
        if (this.revivePromptActive) return;
        if (this.tutorialMode && this.tutorialStep === 'pick_blessing') return;
        const prev = this.playerCol;
        const next = Math.max(ZG_RULES.playableFirstCol, Math.min(ZG_RULES.playableLastCol, prev + Math.sign(delta)));
        if (next === prev) return;
        this.playerCol = next;
        this.laneShiftCount += 1;
        this.spawnBurst(prev, this.playerY, 4, ['#64f5ec', '#ffffff'], 1.4, 0.65, 0.35);
        this.pushSfx({ type: 'lane_shift' });
    }

    /** Snap to a lane (0..2) from a pointer. */
    setLane(col: number) {
        if (this.phase !== 'playing') return;
        if (this.revivePromptActive) return;
        if (this.tutorialMode && this.tutorialStep === 'pick_blessing') return;
        const prev = this.playerCol;
        const next = Math.max(
            ZG_RULES.playableFirstCol,
            Math.min(ZG_RULES.playableLastCol, Math.round(col)),
        );
        if (next === prev) return;
        this.playerCol = next;
        this.laneShiftCount += 1;
        this.spawnBurst(prev, this.playerY, 4, ['#64f5ec', '#ffffff'], 1.4, 0.65, 0.35);
        this.pushSfx({ type: 'lane_shift' });
    }

    tick(dt: number) {
        dt = Math.max(0, Math.min(dt, 0.05));
        this.clock += dt;
        this.impact = Math.max(0, this.impact - dt * 3);
        this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
        this.squadPopTimer = Math.max(0, this.squadPopTimer - dt);
        this.squadHurtTimer = Math.max(0, this.squadHurtTimer - dt);
        if (this.squadDeltaFx) {
            this.squadDeltaFx.timer = Math.max(0, this.squadDeltaFx.timer - dt);
            if (this.squadDeltaFx.timer <= 0) this.squadDeltaFx = null;
        }
        if (this.weaponFx) {
            this.weaponFx.timer = Math.max(0, this.weaponFx.timer - dt);
            if (this.weaponFx.timer <= 0) this.weaponFx = null;
        }
        this.easeDisplayLanes(dt);
        this.decayFx(dt);
        if (this.phase === 'intro') {
            this.tickIntro(dt);
            return;
        }
        if (this.phase !== 'playing') return;
        if (this.revivePromptActive) return;

        let worldDt = dt;
        if (this.tutorialMode) {
            const tut = evaluateTutorialProgress(this);
            this.tutorialStep = tut.step;
            this.tutorialTimeScale = tut.timeScale;
            this.tutorialWaitingAction = tut.waitingAction;
            this.tutorialHoldFire = tut.holdFireForSkill;
            if (tut.autoFillWave) {
                const ult = this.skillStates.find(s => s.maxCharge > 0);
                if (ult && ult.charge < ult.maxCharge) {
                    ult.charge = ult.maxCharge;
                    this.waveCharge = ult.charge;
                }
            }
            worldDt = dt * this.tutorialTimeScale;
        } else {
            this.tutorialTimeScale = 1;
            this.tutorialWaitingAction = false;
            this.tutorialHoldFire = false;
        }

        this.elapsed += worldDt;
        const baseSpd = this.baseForwardSpeed;
        const effSpd = this.currentForwardSpeed;
        this.playerY += effSpd * worldDt;
        if (effSpd > baseSpd) {
            this.bonusDistance += (effSpd - baseSpd) * worldDt;
        }

        for (let i = 0; i < this.skillStates.length; i++) {
            const st = this.skillStates[i];
            if (st.activeTimer > 0) st.activeTimer = Math.max(0, st.activeTimer - worldDt);
            if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - worldDt);
        }
        if (this.prismTimer > 0) {
            this.prismTimer = Math.max(0, this.prismTimer - worldDt);
            if (this.prismTimer === 0) this.gateChargeMul = 1;
        }
        if (this.fullLaneAimTimer > 0) {
            this.fullLaneAimTimer = Math.max(0, this.fullLaneAimTimer - worldDt);
            if (this.fullLaneAimTimer === 0) this.extraRangeBuff = 0;
        }
        if (this.reinforceVolleyTimer > 0) {
            this.reinforceVolleyTimer = Math.max(0, this.reinforceVolleyTimer - worldDt);
        }
        if (this.domainSpeedBuffTimer > 0) {
            this.domainSpeedBuffTimer = Math.max(0, this.domainSpeedBuffTimer - worldDt);
        }
        if (this.slowFieldTimer > 0) {
            this.slowFieldTimer = Math.max(0, this.slowFieldTimer - worldDt);
            if (this.slowFieldTimer === 0) this.slowFieldFactor = 1;
        }
        if (this.shieldTimer > 0) {
            this.shieldTimer = Math.max(0, this.shieldTimer - worldDt);
            if (this.shieldTimer === 0) {
                this.shieldDmgMul = 1;
                if (this.berserkActive) this.finishBerserkBuff();
            }
        }
        if (this.breathTimer > 0 && worldDt > 0) {
            this.breathTimer = Math.max(0, this.breathTimer - worldDt);
            this.breathTickTimer -= worldDt;
            while (this.breathTickTimer <= 0 && this.breathTimer > 0) {
                this.breathTickTimer += 0.35;
                this.pulseDragonBreath();
            }
        }
        if (this.novaAftershockTimer > 0 && worldDt > 0) {
            this.novaAftershockTimer = Math.max(0, this.novaAftershockTimer - worldDt);
            if (this.novaAftershockTimer === 0) {
                this.triggerNovaAftershock();
            }
        }
        if (this.hitGraceTimer > 0) this.hitGraceTimer = Math.max(0, this.hitGraceTimer - worldDt);
        if (this.waveFxTimer > 0) this.waveFxTimer = Math.max(0, this.waveFxTimer - dt);
        if (this.cleaveFxTimer > 0) this.cleaveFxTimer = Math.max(0, this.cleaveFxTimer - dt);
        if (this.beamFxTimer > 0) this.beamFxTimer = Math.max(0, this.beamFxTimer - dt);
        if (this.novaFxTimer > 0) this.novaFxTimer = Math.max(0, this.novaFxTimer - dt);
        if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - worldDt);
        if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - worldDt);
            if (this.comboTimer === 0) this.combo = 0;
        }
        this.syncLegacySkillMirrors();

        if (worldDt > 0) {
            this.resolveGates();
            if (this.unitCount <= 0) return;
            this.updateAggroAndChase(worldDt);
            this.updateEnemyProjectiles(worldDt);
            this.fireCooldown -= worldDt;
            if (this.fireCooldown <= 0) this.fireVolley();
            this.resolveContact();
        }

        if (this.tutorialMode && this.unitCount < 1) {
            this.unitCount = 1;
        }
        if (this.unitCount <= 0) {
            this.handleSquadDefeated('鱼群覆灭…', this.playerY);
            return;
        }
        const wonTutorial = this.tutorialMode && this.playerY >= TUTORIAL_LAYOUT.finishRow;
        if (wonTutorial || this.elapsed >= this.duration) {
            this.phase = 'won';
            this.score += this.unitCount * 20 + this.weaponTier * 50;
            this.spawnBurst(this.playerCol, this.playerY + 0.5, 18, ['#ffe566', '#9dffb0', '#64f5ec', '#ffffff'], 2.8, 1.2, 0.8);
            this.pushSfx({ type: 'win' });
            this.notify(this.tutorialMode ? '演练通关！' : '前线守住！', true, this.playerCol, this.playerY, 'info');
        }
    }

    private easeDisplayLanes(dt: number) {
        const step = ZG_RULES.laneEase * dt;
        const dPlayer = this.playerCol - this.displayCol;
        if (dPlayer !== 0) {
            this.displayCol = Math.abs(dPlayer) <= step ? this.playerCol : this.displayCol + Math.sign(dPlayer) * step;
        }
        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (e.displayLane === undefined) {
                e.displayLane = e.lane;
                continue;
            }
            const d = e.lane - e.displayLane;
            if (d === 0) continue;
            e.displayLane = Math.abs(d) <= step ? e.lane : e.displayLane + Math.sign(d) * step;
        }
    }

    private tickIntro(dt: number) {
        this.introT = Math.max(0, this.introT - dt);
        let write = 0;
        for (let i = 0; i < this.burstPixels.length; i++) {
            const p = this.burstPixels[i];
            p.life -= dt;
            if (p.life <= 0) continue;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 980 * dt;
            p.vx *= Math.max(0, 1 - dt * 1.2);
            this.burstPixels[write++] = p;
        }
        this.burstPixels.length = write;
        if (this.introT <= 0) {
            this.burstPixels.length = 0;
            this.phase = 'playing';
        }
    }

    private buildTutorialLevel() {
        const L = TUTORIAL_LAYOUT;
        const addGate = (row: number, lane: number, side: 'left' | 'right', defId: string, shootable: boolean, chargeStep = 6) => {
            const def = resolveGateDef(defId);
            this.gates.push({
                id: this.nextId++,
                row,
                lane,
                side,
                defId: def.id,
                kind: def.kind,
                value: def.value,
                label: def.label,
                good: def.good,
                resolved: false,
                resolveFlash: 0,
                charge: 0,
                chargeStep,
                upgrades: 0,
                hitFlash: 0,
                shootable,
            });
        };
        const addTutorialEnemy = (lane: number, y: number, kind: EnemyKind, hp: number, ox = 0) => {
            const stats = resolveEnemyDef(kind);
            const id = this.nextId++;
            this.enemies.push({
                id,
                lane,
                displayLane: lane,
                y,
                ox,
                bobX: 0,
                bobY: 0,
                hopT: 0,
                pauseTimer: this.rollIdlePause(id),
                fromBobX: 0,
                fromBobY: 0,
                toBobX: 0,
                toBobY: 0,
                hp,
                maxHp: hp,
                attackMode: stats.attackMode,
                attackPower: stats.attackPower,
                touchCost: stats.attackPower,
                speed: stats.speed * 0.72,
                state: 'idle',
                kind,
                laneStepTimer: 0.9,
                hitFlash: 0,
                dashState: 'none',
                windupTimer: 0,
                spitCooldown: 1.5,
            });
        };

        // Step 1: Lane shift + growth gate (+3 on left lane, -1 on middle lane)
        addGate(L.step1GateRow, 0, 'left', 'add3', false);
        addGate(L.step1GateRow, 1, 'right', 'sub1', false);

        // Quick target practice right after Step 1 so the 6-fish squad melts enemies automatically
        addTutorialEnemy(0, 14.5, 'normal', 1, 0);
        addTutorialEnemy(1, 15.2, 'normal', 1, 0);

        // Step 2: Weapon crate on right lane (tier 1 双喷, 10 HP) + immediate wave to enjoy double-shot
        this.weaponCrates.push({
            id: this.nextId++,
            lane: L.step2CrateLane,
            y: L.step2CrateRow,
            hp: L.step2CrateHp,
            maxHp: L.step2CrateHp,
            tier: 1,
            hitFlash: 0,
            claimed: false,
        });
        addTutorialEnemy(2, 28.0, 'normal', 1, -0.15);
        addTutorialEnemy(2, 28.6, 'normal', 1, 0.18);
        addTutorialEnemy(1, 28.4, 'normal', 1, 0);
        addTutorialEnemy(0, 29.0, 'normal', 1, 0);
        addTutorialEnemy(1, 29.6, 'normal', 1, 0.12);

        // Step 3: Shootable red gate on middle lane (-1 -> +1 -> +2 -> +3)
        addGate(L.step3GateRow, 0, 'left', 'sub3', false);
        addGate(L.step3GateRow, L.step3TargetLane, 'right', 'sub1', true, L.step3GateChargeStep);

        // Step 4: Climax horde swept cleanly by Wave ultimate (1 tank HP 10 + 8 normals -> triggers 8-kill Fever!)
        const wy = L.step4WaveRow;
        addTutorialEnemy(1, wy, 'tank', 10, 0);
        addTutorialEnemy(0, wy - 0.5, 'normal', 1, -0.18);
        addTutorialEnemy(0, wy + 0.4, 'normal', 1, 0.16);
        addTutorialEnemy(0, wy + 1.1, 'normal', 1, 0);
        addTutorialEnemy(1, wy - 0.8, 'normal', 1, -0.2);
        addTutorialEnemy(1, wy + 0.9, 'normal', 1, 0.2);
        addTutorialEnemy(2, wy - 0.5, 'normal', 1, -0.16);
        addTutorialEnemy(2, wy + 0.4, 'normal', 1, 0.18);
        addTutorialEnemy(2, wy + 1.1, 'normal', 1, 0);
    }

    private buildLevel() {
        const lead = LEVEL_LEAD_IN;
        const layoutDifficulty = this.runMods.stageDifficulty ?? this.runMods.difficulty ?? ZG_RULES.enemyDifficulty;
        const combatDifficulty = this.runMods.difficulty ?? layoutDifficulty;
        const combatLength = computeCombatLength(this.duration);
        const gateRows = generateGateRows({
            difficulty: layoutDifficulty,
            combatLength,
            seed: this.runMods.gateSeed,
            startUnits: BATTLE_CONFIG.enemies.startUnits,
        });
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        for (const g of gateRows) {
            const left = resolveGateDef(g.left);
            const right = resolveGateDef(g.right);
            const row = g.row + lead;
            const lanes = g.lanes;
            const rowShootable = g.shootable ?? shootCfg.enabled;
            const placed = [
                { def: left, lane: lanes[0], side: 'left' as const },
                { def: right, lane: lanes[1], side: 'right' as const },
            ];
            for (const item of placed) {
                this.gates.push({
                    id: this.nextId++, row, lane: item.lane, side: item.side,
                    defId: item.def.id, kind: item.def.kind, value: item.def.value,
                    label: item.def.label, good: item.def.good, resolved: false, resolveFlash: 0,
                    charge: 0, chargeStep: shootCfg.hitsPerStep, upgrades: 0, hitFlash: 0,
                    shootable: rowShootable,
                });
            }
            if (g.blocker) {
                const prog = Math.max(0, Math.min(1, g.row / Math.max(1, combatLength)));
                this.spawnEnemy(
                    g.blocker.lane,
                    row,
                    g.blocker.kind,
                    0,
                    prog,
                    combatDifficulty,
                    g.blocker.touchCost,
                );
            }
        }
        const crateRows = generateWeaponCrateRows({ combatLength, gateRows });
        for (let idx = 0; idx < crateRows.length; idx++) {
            const crate = crateRows[idx];
            const def = resolveWeaponCrateDef(crate.crate);
            const lane = ((crate.lane % ZG_RULES.laneCount) + ZG_RULES.laneCount) % ZG_RULES.laneCount;
            const crateY = crate.row + lead;
            const crateHp = idx === 0 && (this.runMods.firstCrateHp ?? 0) > 0
                ? Math.max(1, Math.round(this.runMods.firstCrateHp!))
                : def.hp;
            this.weaponCrates.push({
                id: this.nextId++,
                lane,
                y: crateY,
                hp: crateHp,
                maxHp: crateHp,
                tier: def.tier,
                hitFlash: 0,
                claimed: false,
            });
            if (crate.guardKind) {
                const guardY = crateY - (crate.guardLeadRows ?? 1.8);
                const prog = Math.max(0, Math.min(1, (guardY - lead) / Math.max(1, combatLength)));
                this.spawnEnemy(lane, guardY, crate.guardKind, 0, prog, combatDifficulty);
            }
        }
        const enemyRows = generateEnemyRows({
            difficulty: layoutDifficulty,
            combatLength,
            seed: this.runMods.enemySeed,
            tankWeightMul: this.runMods.tankWeightMul,
            rusherWeightMul: this.runMods.rusherWeightMul,
            spitterWeightMul: this.runMods.spitterWeightMul,
            eliteStamps: this.runMods.eliteStamps,
        });
        for (const row of enemyRows) {
            const prog = Math.max(0, Math.min(1, row.row / Math.max(1, combatLength)));
            for (const spawn of row.spawns) {
                this.spawnEnemy(spawn.lane, row.row + lead + (spawn.dy ?? 0), spawn.kind, spawn.dx ?? 0, prog, combatDifficulty);
            }
        }
    }

    private spawnEnemy(
        lane: number,
        y: number,
        kind: EnemyKind,
        ox: number,
        progress = 0,
        difficulty: number = ZG_RULES.enemyDifficulty,
        touchCostOverride?: number,
    ) {
        const stats = resolveEnemyDef(kind);
        const stageHpMul = this.runMods.stageHpMul ?? stageHpMultiplier(this.stage);
        const hp = enemyHpAt(kind, progress, difficulty, stageHpMul)
            + (kind === 'tank' ? Math.max(0, Math.round(this.runMods.tankBonusHp ?? 0)) : 0);
        const power = touchCostOverride ?? stats.attackPower;
        const clampedLane = Math.max(0, Math.min(ZG_RULES.laneCount - 1, lane));
        const id = this.nextId++;
        this.enemies.push({
            id,
            lane: clampedLane,
            displayLane: clampedLane,
            y,
            ox,
            bobX: 0,
            bobY: 0,
            hopT: 0,
            pauseTimer: this.rollIdlePause(id),
            fromBobX: 0,
            fromBobY: 0,
            toBobX: 0,
            toBobY: 0,
            hp,
            maxHp: hp,
            attackMode: stats.attackMode,
            attackPower: power,
            touchCost: power,
            speed: stats.speed,
            state: 'idle',
            kind,
            laneStepTimer: 0,
            hitFlash: 0,
            dashState: 'none',
            windupTimer: 0,
            spitCooldown: 0.62,
        });
    }

    private resolveGates() {
        const reachY = this.playerY + 0.001;
        for (let i = 0; i < this.gates.length; i++) {
            const gate = this.gates[i];
            if (gate.resolved || reachY < gate.row) continue;
            const row = gate.row;
            let chosen: GateEntity | undefined;
            for (let j = 0; j < this.gates.length; j++) {
                const g = this.gates[j];
                if (g.row !== row) continue;
                if (!g.resolved && g.lane === this.playerCol) chosen = g;
                g.resolved = true;
                g.resolveFlash = 0.35;
            }
            if (!chosen) continue;
            // Player committed to one of the row's gates; clear any lane-3 guardian anchored to this row
            // so shifting lanes right after the gate (e.g. toward an upcoming weapon crate) never double-punishes.
            this.enemies = this.enemies.filter(
                e => !(e.kind === 'guardian' && Math.abs(e.y - row) < 0.25),
            );
            this.applyGate(chosen);
            if (this.tutorialMode && this.unitCount < 1) {
                this.unitCount = 1;
            }
            if (this.unitCount <= 0) {
                this.lastDeathCause = 'gate';
                this.handleSquadDefeated('门后无人…', row);
                return;
            }
        }
    }

    private handleSquadDefeated(defeatLabel: string, notifyRow: number) {
        this.unitCount = 0;
        if (this.reviveAllowed && !this.reviveUsed && this.elapsed >= this.reviveMinElapsed) {
            this.revivePromptActive = true;
            this.impact = Math.max(this.impact, 0.75);
            this.notify('险些覆灭！可空投复活', false, this.playerCol, notifyRow, 'info');
            return;
        }
        this.revivePromptActive = false;
        this.phase = 'lost';
        this.pushSfx({ type: 'lose' });
        this.notify(defeatLabel, false, this.playerCol, notifyRow, 'info');
    }

    /** Complete RV near-death revive: restore squad, grant 3.2s shield, clear nearby threats & projectiles. */
    acceptRevive(): boolean {
        if (!this.revivePromptActive || this.phase !== 'playing') return false;
        this.revivePromptActive = false;
        this.reviveUsed = true;
        this.unitCount = Math.min(this.maxUnits, Math.max(8, this.reviveTargetUnits));
        this.peakUnits = Math.max(this.peakUnits, this.unitCount);
        this.shieldTimer = Math.max(this.shieldTimer, 3.2);
        this.shieldColor = '#ffd966';
        this.hitGraceTimer = Math.max(this.hitGraceTimer, 1.0);
        this.damageRemainder = 0;
        this.enemyProjectiles = [];
        const clearMaxY = this.playerY + 6.5;
        let cleared = 0;
        this.enemies = this.enemies.filter((e) => {
            if (e.y <= clearMaxY) {
                cleared += 1;
                return false;
            }
            return true;
        });
        this.waveFxTimer = 0.65;
        this.waveFxMaxDuration = 0.65;
        this.waveFxRange = 9;
        this.waveFxColor = '#ffd966';
        this.cameraShake = Math.max(this.cameraShake, 0.75);
        this.spawnBurst(this.playerCol, this.playerY + 0.6, 20, ['#ffd966', '#64f5ec', '#ffffff'], 3.2, 1.4, 0.75);
        this.pushSfx({ type: 'skill_wave' });
        this.pushSfx({ type: 'skill_shield' });
        this.notify(cleared > 0 ? `空投复活！+${this.unitCount}鱼 · 清怪${cleared}` : `空投复活！+${this.unitCount}鱼 · 3.2s护盾`, true, this.playerCol, this.playerY + 0.5, 'info');
        return true;
    }

    /** Player declined RV revive -> transition cleanly into defeat settlement. */
    declineRevive(): boolean {
        if (!this.revivePromptActive || this.phase !== 'playing') return false;
        this.revivePromptActive = false;
        this.unitCount = 0;
        this.phase = 'lost';
        this.pushSfx({ type: 'lose' });
        this.notify('撤离返航…', false, this.playerCol, this.playerY, 'info');
        return true;
    }

    private applyGate(gate: GateEntity) {
        const before = this.unitCount;
        const addBonus = Math.max(0, Math.round(this.runMods.goodGateBonus ?? 0));
        const subPenalty = Math.max(0, Math.round(this.runMods.badGatePenalty ?? 0));
        if (gate.kind === 'add') {
            this.unitCount = Math.min(this.maxUnits, this.unitCount + gate.value + addBonus);
        } else if (gate.kind === 'sub') {
            this.unitCount = Math.max(0, this.unitCount - (gate.value + subPenalty));
        } else if (gate.kind === 'mul') {
            this.unitCount = Math.min(this.maxUnits, Math.floor(this.unitCount * gate.value));
        } else {
            this.unitCount = Math.max(0, Math.floor(this.unitCount / Math.max(1, gate.value)));
        }
        const delta = this.unitCount - before;
        if (delta > 0) {
            this.score += delta * 10;
            this.addWaveCharge(1);
            const isMul = gate.kind === 'mul';
            this.triggerSquadGainFx(delta, this.playerCol, gate.row, isMul ? 'mul' : 'add');
            this.pushSfx({ type: 'gate_good', intensity: isMul ? 2 : 1, delta });
            this.notify(isMul ? `人数×${gate.value}！+${delta}` : `+${delta} 伙伴！`, true, this.playerCol, gate.row, 'gate');
        } else if (delta < 0) {
            const lost = -delta;
            const isDiv = gate.kind === 'div';
            this.triggerSquadLossFx(lost, this.playerCol, gate.row, isDiv ? 'div' : 'sub');
            this.pushSfx({ type: 'gate_bad', intensity: isDiv ? 2 : 1, delta });
            this.notify(isDiv ? `人数÷${gate.value}！−${lost}` : `−${lost} 伙伴`, false, this.playerCol, gate.row, 'gate');
        } else {
            this.notify(gate.good ? '人数已满！' : '无人可减', gate.good, this.playerCol, gate.row, 'gate');
        }
        this.peakUnits = Math.max(this.peakUnits, this.unitCount);
    }

    private addWaveCharge(amount: number) {
        if (this.suppressUltimateChargeGain || amount <= 0) return;
        const ult = this.skillStates.find(s => s.maxCharge > 0);
        if (!ult) return;
        ult.charge = Math.min(ult.maxCharge, ult.charge + amount);
        this.waveCharge = ult.charge;
    }

    private resetCombo() {
        this.combo = 0;
        this.comboTimer = 0;
        this.feverTimer = 0;
    }

    private updateAggroAndChase(dt: number) {
        const playerY = this.playerY;
        const playerLane = this.playerCol;
        const globalSlow = this.slowFieldTimer > 0 ? this.slowFieldFactor : 1;
        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (e.state === 'dead') continue;
            if ((e.vulnTimer ?? 0) > 0) {
                e.vulnTimer = Math.max(0, (e.vulnTimer ?? 0) - dt);
                if (e.vulnTimer === 0) e.vulnMul = 1;
            }
            if ((e.burnTimer ?? 0) > 0) {
                e.burnTimer = Math.max(0, (e.burnTimer ?? 0) - dt);
            }
            if ((e.slowTimer ?? 0) > 0) {
                e.slowTimer = Math.max(0, (e.slowTimer ?? 0) - dt);
            }
            const ahead = e.y - playerY;
            // Skip idle animation & AI checks for enemies far beyond camera fog & aggro range
            if (e.state === 'idle' && ahead > 26) continue;

            const def = resolveEnemyDef(e.kind);
            const mode = e.attackMode ?? def.attackMode;
            const slowMul = e.kind === 'guardian'
                ? 1
                : Math.min(globalSlow, (e.slowTimer ?? 0) > 0 ? 0.40 : 1);
            const moveDt = dt * slowMul;
            this.updateEnemyBob(e, moveDt);
            if (e.state === 'idle') {
                const aggroRange = def.aggroRange ?? ZG_RULES.aggroRange;
                if (ahead > 0 && ahead <= aggroRange && Math.abs(e.lane - playerLane) <= 2) {
                    e.state = 'chase';
                    if (mode === 'dash_charge' && (!e.dashState || e.dashState === 'none')) {
                        e.dashState = 'windup';
                        e.windupTimer = def.chargeWindup ?? 0.65;
                    } else if (mode === 'ranged_spit' && e.spitCooldown === undefined) {
                        e.spitCooldown = 0.95;
                    }
                } else {
                    continue;
                }
            }

            if (mode === 'dash_charge') {
                if (!e.dashState || e.dashState === 'none') {
                    e.dashState = 'windup';
                    e.windupTimer = def.chargeWindup ?? 0.65;
                }
                if (e.dashState === 'windup') {
                    e.windupTimer = Math.max(0, (e.windupTimer ?? 0) - moveDt);
                    if (e.y > playerY) e.y = Math.max(playerY, e.y - 0.25 * moveDt);
                    if (e.windupTimer <= 0) {
                        e.dashState = 'dashing';
                    }
                } else {
                    const dashSpd = def.dashSpeed ?? Math.max(e.speed * 3, 5.0);
                    e.y -= dashSpd * moveDt;
                }
                continue;
            }

            if (mode === 'ranged_spit') {
                if (e.y > playerY) {
                    e.y = Math.max(playerY, e.y - e.speed * moveDt);
                }
                e.laneStepTimer -= moveDt;
                if (e.laneStepTimer <= 0 && e.lane !== playerLane) {
                    e.lane += Math.sign(playerLane - e.lane);
                    e.laneStepTimer = def.chaseLaneInterval ?? ZG_RULES.chaseLaneInterval;
                }
                e.spitCooldown = (e.spitCooldown ?? 0.55) - moveDt;
                if (e.spitCooldown <= 0 && e.y > playerY + 1.2) {
                    e.spitCooldown = def.fireInterval ?? 1.85;
                    e.hitFlash = 0.1;
                    this.enemyProjectiles.push({
                        id: this.nextId++,
                        lane: e.lane,
                        y: e.y - 0.35,
                        speed: def.projectileSpeed ?? 3.4,
                        damage: e.attackPower ?? def.attackPower,
                        color: def.projectileColor ?? '#8ef056',
                    });
                }
                continue;
            }

            if (e.y > playerY) {
                e.y = Math.max(playerY, e.y - e.speed * moveDt);
            }
            if (mode === 'contact_hold') continue;
            e.laneStepTimer -= moveDt;
            if (e.laneStepTimer <= 0 && e.lane !== playerLane) {
                e.lane += Math.sign(playerLane - e.lane);
                e.laneStepTimer = def.chaseLaneInterval ?? ZG_RULES.chaseLaneInterval;
            }
        }
    }

    private applyIncomingDamage(rawDamage: number): number {
        const total = this.damageRemainder + Math.max(0, rawDamage);
        const whole = Math.floor(total + 1e-6);
        this.damageRemainder = Math.max(0, Math.round((total - whole) * 100) / 100);
        const lost = Math.min(this.unitCount, whole);
        this.unitCount -= lost;
        return lost;
    }

    private updateEnemyProjectiles(dt: number) {
        if (this.enemyProjectiles.length === 0) return;
        let write = 0;
        for (let i = 0; i < this.enemyProjectiles.length; i++) {
            const p = this.enemyProjectiles[i];
            p.y -= p.speed * dt;
            if (p.y < this.playerY - 1.5) continue;
            const hitPlayer = p.y <= this.playerY + ZG_RULES.frontEpsilon;
            if (!hitPlayer) {
                this.enemyProjectiles[write++] = p;
                continue;
            }
            if (p.lane === this.playerCol) {
                if (this.shieldTimer > 0) {
                    this.spawnBurst(this.playerCol, this.playerY + 0.25, 8, ['#64f5ec', '#ffffff'], 2.0, 0.85, 0.55);
                    this.spawnShockwave(this.playerCol, this.playerY + 0.25, 1.4, '#64f5ec', 0.30, 'ring');
                    this.notify('护盾格挡！', true, this.playerCol, this.playerY, 'gate');
                } else if (this.hitGraceTimer <= 0) {
                    const lost = this.applyIncomingDamage(p.damage);
                    if (this.tutorialMode && this.unitCount < 1) this.unitCount = 1;
                    if (this.unitCount <= 0) this.lastDeathCause = 'projectile';
                    if (lost > 0) {
                        this.impact = 0.85;
                        this.hitGraceTimer = 0.30;
                        this.resetCombo();
                        this.triggerSquadLossFx(lost, this.playerCol, this.playerY, 'hurt');
                        this.pushSfx({ type: 'hurt', delta: -lost });
                        this.notify(`−${lost} 伙伴`, false, this.playerCol, this.playerY, 'info');
                    } else {
                        this.impact = Math.max(this.impact, 0.35);
                        this.addShake(0.16);
                        this.hitGraceTimer = 0.25;
                        this.spawnBurst(this.playerCol, this.playerY + 0.2, 5, ['#ff8f8f', '#ffe566'], 1.7, 0.75, 0.45);
                        this.notify('擦伤！', false, this.playerCol, this.playerY, 'info');
                    }
                }
            }
        }
        this.enemyProjectiles.length = write;
    }

    /** Fly-mice: hop → tiny bounce → random pause. Tanks stay planted. */
    private updateEnemyBob(e: EnemyEntity, dt: number) {
        if (!resolveEnemyDef(e.kind).idleHop) {
            e.bobX = 0;
            e.bobY = 0;
            e.hopT = 0;
            return;
        }
        if (e.state === 'chase') {
            e.hopT = 0;
            e.pauseTimer = 0;
            e.bobX = Math.abs(e.bobX) < 0.002 ? 0 : e.bobX * Math.max(0, 1 - dt * 8);
            e.bobY = Math.abs(e.bobY) < 0.002 ? 0 : e.bobY * Math.max(0, 1 - dt * 8);
            return;
        }

        if (e.hopT > 0) {
            e.hopT += dt;
            const u = Math.min(1, e.hopT / ZG_RULES.idleHopDuration);
            const s = u * u * (3 - 2 * u);
            e.bobX = e.fromBobX + (e.toBobX - e.fromBobX) * s;
            e.bobY = e.fromBobY + (e.toBobY - e.fromBobY) * s
                + Math.sin(Math.PI * u) * ZG_RULES.idleHopBounce;
            if (u >= 1) {
                e.bobX = e.toBobX;
                e.bobY = e.toBobY;
                e.hopT = 0;
                e.pauseTimer = this.rollIdlePause(e.id);
            }
            return;
        }

        e.pauseTimer -= dt;
        if (e.pauseTimer > 0) return;
        this.startIdleHop(e);
    }

    private rollIdlePause(seed = 0): number {
        const span = ZG_RULES.idlePauseMax - ZG_RULES.idlePauseMin;
        return ZG_RULES.idlePauseMin + Math.random() * span + (seed % 5) * 0.04;
    }

    private startIdleHop(e: EnemyEntity) {
        e.fromBobX = e.bobX;
        e.fromBobY = e.bobY;
        let dx = (Math.random() * 2 - 1) * ZG_RULES.idleStepX;
        let dy = (Math.random() * 2 - 1) * ZG_RULES.idleStepY;
        if (Math.random() < 0.5) dy *= 0.3;
        else dx *= 0.3;
        e.toBobX = Math.max(-ZG_RULES.idleBobX, Math.min(ZG_RULES.idleBobX, e.bobX + dx));
        e.toBobY = Math.max(-ZG_RULES.idleBobY, Math.min(ZG_RULES.idleBobY, e.bobY + dy));
        if (Math.abs(e.toBobX - e.fromBobX) + Math.abs(e.toBobY - e.fromBobY) < 0.02) {
            const sign = Math.random() < 0.5 ? -1 : 1;
            if (Math.random() < 0.5) {
                e.toBobX = Math.max(-ZG_RULES.idleBobX, Math.min(ZG_RULES.idleBobX, e.fromBobX + sign * ZG_RULES.idleStepX));
            } else {
                e.toBobY = Math.max(-ZG_RULES.idleBobY, Math.min(ZG_RULES.idleBobY, e.fromBobY + sign * ZG_RULES.idleStepY));
            }
        }
        e.hopT = 1e-4;
    }

    private collectFireTargets(): FireTarget[] {
        if (this.tutorialMode && this.tutorialHoldFire) return [];
        const range = this.fireRange;
        const combatCfg = BATTLE_CONFIG.combat;
        const fullLane = this.fullLaneAimTimer > 0;
        const maxAimOffset = fullLane ? 2 : combatCfg.maxEnemyAimLaneOffset;
        const targets: FireTarget[] = [];
        for (const e of this.enemies) {
            if (e.state === 'dead') continue;
            const laneDist = Math.abs(e.lane - this.playerCol);
            if (laneDist > maxAimOffset) continue;
            const effRange = (laneDist === 0 || fullLane) ? range : range * combatCfg.offLaneRangeMul;
            if (e.y <= this.playerY || e.y - this.playerY > effRange) continue;
            targets.push({ kind: 'enemy', ref: e });
        }
        for (const c of this.weaponCrates) {
            if (c.claimed || c.hp <= 0) continue;
            if (this.tutorialMode && this.tutorialStep === 'break_crate' && c.lane !== this.playerCol) continue;
            if (c.y <= this.playerY || c.y - this.playerY > range) continue;
            targets.push({ kind: 'crate', ref: c });
        }
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        if (shootCfg.enabled) {
            for (const g of this.gates) {
                if (g.resolved || g.shootable === false) continue;
                if (g.lane !== this.playerCol) continue;
                if (g.row <= this.playerY || g.row - this.playerY > range) continue;
                if (g.kind === 'mul' || (g.upgrades ?? 0) >= shootCfg.maxUpgrades) continue;
                targets.push({ kind: 'gate', ref: g });
            }
        }
        const kindPriority = (t: FireTarget) => (t.kind === 'enemy' ? 0 : t.kind === 'crate' ? 1 : 2);
        const targetY = (t: FireTarget) => (t.kind === 'gate' ? t.ref.row : t.ref.y);
        targets.sort((a, b) => {
            const la = Math.abs(a.ref.lane - this.playerCol);
            const lb = Math.abs(b.ref.lane - this.playerCol);
            if (la !== lb) return la - lb;
            const pa = kindPriority(a);
            const pb = kindPriority(b);
            if (pa !== pb) return pa - pb;
            return targetY(a) - targetY(b);
        });
        return targets;
    }

    private fireVolley() {
        const weapon = this.weapon;
        this.fireCooldown = weapon.interval;
        const inRange = this.collectFireTargets();
        if (inRange.length === 0) return;

        const isHyper = this.feverTimer > 0 || this.focusTimer > 0;
        this.muzzles.push({
            id: this.nextId++,
            col: this.displayCol,
            y: this.playerY + 0.35,
            life: 0.09,
            maxLife: 0.09,
            tier: this.weaponTier,
        });
        this.pushSfx({ type: 'shot', tier: this.weaponTier, intensity: isHyper ? 1.3 : 1 });

        const guns = Math.max(1, Math.min(this.unitCount, 16));
        // Surplus squad members beyond 16 visual guns convert into squad synergy bonus damage.
        const squadSynergyMul = this.unitCount > 16 ? 1 + (this.unitCount - 16) * 0.04 : 1;
        const baseHitsPerTarget = Math.max(1, weapon.pellets);
        // More squad units scale single-target focus fire smoothly (1x -> 2x -> 3x) after spreading hits across packs.
        const squadFocusFactor = Math.min(3, Math.ceil(Math.sqrt(guns)));
        const maxEnemyHitsPerTarget = baseHitsPerTarget * squadFocusFactor;
        const hitCounts = this.volleyHitCounts;
        hitCounts.clear();
        let bulletsLeft = guns * weapon.pellets;
        let guard = 0;
        let shotSeq = 0;
        let anyEnemyDead = false;
        let anyCrateClaimed = false;
        let maxGateChargeRatio = -1;
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        const visualSlots = Math.max(1, Math.min(this.unitCount, 9));
        const originOffsetX = [0, -0.34, 0.34, -0.52, 0.02, 0.52, -0.26, 0.28, -0.60];
        const originOffsetY = [0.35, -0.05, -0.05, -0.38, -0.35, -0.38, -0.68, -0.68, -0.62];
        const isTargetAlive = (t: FireTarget) => {
            if (t.kind === 'gate') {
                const g = t.ref;
                return !(g.resolved || g.kind === 'mul' || (g.upgrades ?? 0) >= shootCfg.maxUpgrades);
            }
            return t.kind === 'enemy'
                ? t.ref.state !== 'dead' && t.ref.hp > 0
                : !t.ref.claimed && t.ref.hp > 0;
        };
        while (bulletsLeft > 0 && guard++ < 128) {
            // Pass 1: spread up to weapon.pellets per target across all targets in range.
            let target: FireTarget | undefined;
            for (let i = 0; i < inRange.length; i++) {
                const t = inRange[i];
                if (isTargetAlive(t) && (hitCounts.get(t.ref.id) ?? 0) < baseHitsPerTarget) {
                    target = t;
                    break;
                }
            }
            // Pass 2: concentrate surplus squad firepower onto same-lane enemies only
            // (or all lanes while full-lane aim skill is active).
            if (!target && squadFocusFactor > 1) {
                const fullLaneFocus = this.fullLaneAimTimer > 0;
                for (let i = 0; i < inRange.length; i++) {
                    const t = inRange[i];
                    if (
                        t.kind === 'enemy'
                        && (fullLaneFocus || t.ref.lane === this.playerCol)
                        && isTargetAlive(t)
                        && (hitCounts.get(t.ref.id) ?? 0) < maxEnemyHitsPerTarget
                    ) {
                        target = t;
                        break;
                    }
                }
            }
            if (!target) break;
            const prevHits = hitCounts.get(target.ref.id) ?? 0;
            hitCounts.set(target.ref.id, prevHits + 1);
            bulletsLeft -= 1;

            const slotIdx = shotSeq % visualSlots;
            const fromOffsetX = originOffsetX[slotIdx] ?? 0;
            const fromY = this.playerY + (originOffsetY[slotIdx] ?? 0.35);
            const fanDenom = Math.max(1, weapon.pellets - 1);
            const fanOffset = weapon.pellets > 1
                ? ((prevHits % weapon.pellets) / fanDenom - 0.5) * 0.36
                : ((shotSeq % 3) - 1) * 0.06;
            shotSeq++;

            const toCol = target.kind === 'enemy'
                ? target.ref.displayLane
                : target.ref.lane;
            const toOffsetX = target.kind === 'enemy'
                ? (target.ref.ox ?? 0) * 0.45 + fanOffset
                : fanOffset;
            const toY = target.kind === 'gate' ? target.ref.row : target.ref.y;
            // Enemies in adjacent lanes take reduced cross-lane damage unless full-lane aim is active;
            // crates take squad volley; gates scale to cap (boosted during prism overdrive).
            const fullLaneDmg = this.fullLaneAimTimer > 0;
            const enemyVulnMul = target.kind === 'enemy' && (target.ref.vulnTimer ?? 0) > 0
                ? Math.max(1, target.ref.vulnMul ?? 1.35)
                : 1;
            const rawEnemyDmg = target.kind === 'enemy'
                ? ((target.ref.lane === this.playerCol || fullLaneDmg)
                    ? weapon.damage * squadSynergyMul * enemyVulnMul
                    : Math.max(0.5, Math.round(weapon.damage * squadSynergyMul * BATTLE_CONFIG.combat.offLaneDamageMul * enemyVulnMul * 10) / 10))
                : 0;
            const gateBonusMul = this.prismTimer > 0 ? this.gateChargeMul : 1;
            const hitDamage = target.kind === 'crate'
                ? Math.max(1, this.unitCount) * weapon.damage
                : target.kind === 'gate'
                    ? Math.max(1, Math.min(this.unitCount, shootCfg.maxSquadDamageScale)) * weapon.damage * gateBonusMul
                    : Math.round(rawEnemyDmg * 10) / 10;
            const travelTime = Math.round(Math.max(0.055, Math.min(0.12, Math.abs(toY - fromY) * 0.022)) * 1000) / 1000;
            const sparkTime = 0.09;
            const maxLife = Math.round((travelTime + sparkTime) * 1000) / 1000;
            this.shots.push({
                id: this.nextId++,
                fromCol: this.displayCol,
                toCol,
                fromY,
                toY,
                life: maxLife,
                maxLife,
                travelTime,
                tier: this.weaponTier,
                damage: hitDamage,
                fromOffsetX,
                toOffsetX,
                fever: isHyper,
                crit: hitDamage >= 2 || isHyper,
            });

            if (target.kind === 'enemy') {
                this.damageEnemy(target.ref, hitDamage);
                if (target.ref.state === 'dead') anyEnemyDead = true;
            } else if (target.kind === 'crate') {
                this.damageCrate(target.ref, hitDamage);
                if (target.ref.claimed) anyCrateClaimed = true;
            } else {
                const upgraded = this.damageGate(target.ref, hitDamage);
                if (!upgraded && !target.ref.resolved) {
                    const step = target.ref.chargeStep ?? shootCfg.hitsPerStep;
                    const ratio = Math.min(1, (target.ref.charge ?? 0) / Math.max(1, step));
                    if (ratio > maxGateChargeRatio) maxGateChargeRatio = ratio;
                }
            }
        }
        if (maxGateChargeRatio >= 0) {
            this.pushSfx({ type: 'gate_hit', chargeRatio: maxGateChargeRatio });
        }
        if (anyEnemyDead) {
            let write = 0;
            for (let i = 0; i < this.enemies.length; i++) {
                if (this.enemies[i].state !== 'dead') this.enemies[write++] = this.enemies[i];
            }
            this.enemies.length = write;
        }
        if (anyCrateClaimed) {
            let write = 0;
            for (let i = 0; i < this.weaponCrates.length; i++) {
                if (!this.weaponCrates[i].claimed) this.weaponCrates[write++] = this.weaponCrates[i];
            }
            this.weaponCrates.length = write;
        }
    }

    private damageEnemy(target: EnemyEntity, damage: number) {
        target.hp -= damage;
        target.hitFlash = 0.12;
        if (target.state === 'idle') target.state = 'chase';
        const col = target.lane;
        const dmgText = Number.isInteger(damage) ? String(damage) : damage.toFixed(1);
        this.notify(`-${dmgText}`, false, col, target.y + 0.15, 'damage');
        if (target.hp > 1e-6) {
            this.pushSfx({ type: 'hit' });
            if (target.kind === 'tank' || target.kind === 'elite' || target.kind === 'guardian') {
                this.spawnBurst(col, target.y, 2, ['#ffe566', '#ffffff'], 1.5, 0.7, 0.7);
            }
            return;
        }
        if (target.hp <= 1e-6) {
            target.hp = 0;
            target.state = 'dead';
            this.spawnEnemyDeathFx(target);
            const def = resolveEnemyDef(target.kind);
            this.kills += 1;
            const feverCfg = BATTLE_CONFIG.fever;
            const scoreGain = Math.round(def.score * (this.feverTimer > 0 ? feverCfg.scoreMul : 1))
                + (this.bookBeamBonusScore ? 15 : 0);
            this.score += scoreGain;

            const isBoss = target.kind === 'elite' || target.kind === 'guardian';
            const burstColors = target.kind === 'guardian'
                ? ['#ff4d6d', '#ffd65a', '#ffffff', '#ff9a4d']
                : target.kind === 'elite'
                    ? ['#ffd65a', '#ffe566', '#ffffff', '#ff9a4d']
                    : target.kind === 'tank'
                        ? ['#c5d3e3', '#ff9a4d', '#ffffff']
                        : target.kind === 'rusher'
                            ? ['#ff6666', '#ffe566', '#ffffff']
                            : target.kind === 'spitter'
                                ? ['#8ef056', '#d8ffb0', '#ffffff']
                                : ['#ffe566', '#ff9a4d', '#ffffff'];
            const burstCount = isBoss ? 22 : target.kind === 'tank' ? 14 : target.kind === 'normal' ? 6 : 9;
            this.spawnBurst(col, target.y, burstCount, burstColors, isBoss ? 3.4 : 2.3, isBoss ? 1.35 : 0.95);
            if (isBoss) {
                this.addShake(0.55);
                this.spawnShockwave(col, target.y, 2.6, target.kind === 'guardian' ? '#ff4d6d' : '#ffd65a', 0.52, 'ring');
                this.spawnShockwave(col, target.y, 1.8, '#ffe566', 0.56, 'pillar');
            } else if (target.kind === 'tank') {
                this.addShake(0.28);
                this.spawnShockwave(col, target.y, 1.65, '#ff9a4d', 0.38, 'ring');
            }

            this.combo += this.bookBeamBonusScore ? 2 : 1;
            this.comboTimer = feverCfg.comboWindow;
            this.pushSfx({
                type: 'kill',
                intensity: isBoss ? 3 : target.kind === 'tank' ? 2 : 1,
                combo: this.combo,
            });
            if (this.combo >= feverCfg.triggerCombo && this.feverTimer <= 0) {
                this.feverTimer = feverCfg.duration;
                this.addShake(0.34);
                this.spawnBurst(this.playerCol, this.playerY + 0.4, 18, ['#ffe566', '#ff9a4d', '#ffffff'], 2.9, 1.2, 0.5);
                this.spawnShockwave(this.playerCol, this.playerY + 0.25, 2.6, '#ffe566', 0.52, 'ring');
                this.spawnShockwave(this.playerCol, this.playerY + 0.25, 1.8, '#ff9a4d', 0.54, 'pillar');
                this.pushSfx({ type: 'fever' });
                this.notify('连杀狂热！射速UP', true, this.playerCol, this.playerY + 0.8, 'gate');
            } else if (this.feverTimer > 0) {
                this.feverTimer = Math.max(this.feverTimer, feverCfg.duration * 0.65);
            }

            let trimmedCd = false;
            for (let i = 0; i < this.skillStates.length; i++) {
                const st = this.skillStates[i];
                const sdef = this.heroSkills[i];
                if (!sdef || sdef.resource !== 'cooldown' || sdef.killCooldownTrim <= 0) continue;
                if (st.activeTimer <= 0 && st.cooldown > 0) {
                    st.cooldown = Math.max(0, st.cooldown - sdef.killCooldownTrim);
                    trimmedCd = true;
                }
            }
            if (trimmedCd) this.syncLegacySkillMirrors();
            this.addWaveCharge(def.waveChargeReward);

            if (def.killRewardUnits && def.killRewardUnits > 0) {
                const beforeUnits = this.unitCount;
                this.unitCount = Math.min(this.maxUnits, this.unitCount + def.killRewardUnits);
                this.peakUnits = Math.max(this.peakUnits, this.unitCount);
                const gained = this.unitCount - beforeUnits;
                if (gained > 0) {
                    this.triggerSquadGainFx(gained, col, target.y, 'boss');
                }
                this.notify(
                    target.kind === 'guardian' ? `击破巨鼠！+${def.killRewardUnits}伙伴` : `击破鼠王！+${def.killRewardUnits}伙伴`,
                    true, col, target.y, 'gate',
                );
            } else {
                this.notify(target.kind === 'tank' ? '击破厚皮！' : '击破！', true, col, target.y, 'info');
            }
        }
    }

    private damageGate(gate: GateEntity, damage: number): boolean {
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        if (gate.shootable === false || gate.resolved || gate.kind === 'mul' || (gate.upgrades ?? 0) >= shootCfg.maxUpgrades) return false;
        gate.hitFlash = 0.14;
        gate.charge = (gate.charge ?? 0) + damage;
        const step = gate.chargeStep ?? shootCfg.hitsPerStep;
        let upgraded = false;
        while (gate.charge >= step && (gate.upgrades ?? 0) < shootCfg.maxUpgrades && gate.kind !== 'mul') {
            gate.charge -= step;
            gate.upgrades = (gate.upgrades ?? 0) + 1;
            upgraded = true;
            if (gate.kind === 'div') {
                if (gate.value > 2) {
                    gate.value = Math.max(2, gate.value - 2);
                    gate.good = false;
                } else {
                    gate.kind = 'sub';
                    gate.value = 3;
                    gate.good = false;
                }
            } else if (gate.kind === 'sub') {
                if (gate.value > 1) {
                    gate.value -= 1;
                    gate.good = false;
                } else {
                    gate.kind = 'add';
                    gate.value = 1;
                    gate.good = true;
                }
            } else if (gate.kind === 'add') {
                if (gate.value === shootCfg.promoteToMulAt) {
                    gate.kind = 'mul';
                    gate.value = 2;
                } else {
                    gate.value += 1;
                }
                gate.good = true;
            }
            gate.label = gateLabel(gate.kind, gate.value);
            gate.resolveFlash = 0.25;
        }
        if (upgraded) {
            this.addWaveCharge(1);
            this.addShake(0.20);
            const isMul = gate.kind === 'mul';
            this.spawnBurst(
                gate.lane,
                gate.row,
                isMul ? 14 : 9,
                isMul ? ['#45b8ff', '#ffe566', '#ffffff'] : ['#9dffb0', '#ffe566', '#ffffff'],
                2.4,
                1.05,
                0.9,
            );
            this.spawnShockwave(gate.lane, gate.row, isMul ? 2.1 : 1.5, isMul ? '#45b8ff' : '#9dffb0', 0.40, 'ring');
            this.pushSfx({ type: 'gate_upgrade', intensity: isMul ? 2 : 1 });
            this.notify(`门升级 ${gate.label}！`, true, gate.lane, gate.row, 'gate');
        }
        return upgraded;
    }

    private damageCrate(crate: WeaponCrateEntity, damage: number) {
        crate.hp -= damage;
        crate.hitFlash = 0.12;
        const col = crate.lane;
        const dmgText = Number.isInteger(damage) ? String(damage) : damage.toFixed(1);
        this.notify(`-${dmgText}`, false, col, crate.y + 0.15, 'damage');
        const weaponColor = (WEAPONS[crate.tier] ?? WEAPONS[1]).color;
        if (crate.hp > 1e-6) {
            this.pushSfx({ type: 'hit' });
            this.spawnBurst(col, crate.y, 2, [weaponColor, '#ffe566'], 1.5, 0.7, 0.6);
            return;
        }
        crate.hp = 0;
        crate.claimed = true;
        const before = this.weaponTier;
        this.weaponTier = Math.max(this.weaponTier, Math.min(ZG_RULES.maxWeaponTier, crate.tier));
        this.score += 60;
        this.addShake(0.48);
        this.spawnBurst(col, crate.y, 16, [weaponColor, '#ffe566', '#ffffff'], 2.9, 1.2, 0.75);
        this.pushSfx({ type: 'crate_break', tier: crate.tier });
        if (this.weaponTier > before) {
            this.triggerWeaponUpgradeFx(this.weaponTier, col, crate.y);
            this.notify(`武器进化！${this.weapon.name}`, true, col, crate.y, 'gate');
        } else if (this.weaponTier >= crate.tier) {
            this.spawnShockwave(col, crate.y, 1.8, '#ffe566', 0.38, 'ring');
            this.notify('火力已拥有 +60', true, col, crate.y, 'gate');
        }
    }

    private resolveContact() {
        let write = 0;
        const minY = this.playerY - 1.5;
        const touchY = this.playerY + ZG_RULES.frontEpsilon;
        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (e.state === 'dead' || e.y < minY) continue;
            const touching = e.y <= touchY && e.lane === this.playerCol;
            if (!touching) {
                this.enemies[write++] = e;
                continue;
            }
            if (e.kind === 'guardian') {
                // Symmetrical with resolveGates(): contacting a row-anchored guardian commits to the guardian lane
                // and resolves that row's gates so switching lanes inside [row - frontEpsilon, row - 0.001] never double-punishes.
                for (let j = 0; j < this.gates.length; j++) {
                    const g = this.gates[j];
                    if (!g.resolved && Math.abs(g.row - e.y) < 0.25) {
                        g.resolved = true;
                        g.resolveFlash = 0.35;
                    }
                }
            }
            if (this.shieldTimer > 0) {
                this.damageEnemy(e, this.shieldRamDamage);
                if (e.hp <= 0 && this.berserkActive) {
                    this.berserkKills += 1;
                }
                this.impact = Math.max(this.impact, 0.35);
                this.addShake(0.22);
                if (e.kind === 'guardian' && e.hp > 0) {
                    // Shield mitigates half of a forced-choice guardian's toll and shatters, never deleting it for 0 cost.
                    const guardCost = e.touchCost ?? e.attackPower ?? resolveEnemyDef(e.kind).attackPower;
                    const mitigated = Math.max(2, Math.ceil(guardCost * 0.5));
                    this.shieldTimer = 0;
                    this.shieldDmgMul = 1;
                    this.berserkActive = false;
                    this.berserkKills = 0;
                    for (const st of this.skillStates) {
                        if (st.id === 'axe_berserk' || st.id === 'cat_phase') st.activeTimer = 0;
                    }
                    const lost = this.applyIncomingDamage(mitigated);
                    if (this.tutorialMode && this.unitCount < 1) this.unitCount = 1;
                    if (this.unitCount <= 0) this.lastDeathCause = 'guardian';
                    this.hitGraceTimer = 0.30;
                    this.resetCombo();
                    this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.2, this.shieldColor, 0.42, 'ring');
                    this.triggerSquadLossFx(lost, this.playerCol, this.playerY, 'hurt');
                    this.pushSfx({ type: 'hurt', delta: -lost });
                    this.notify(`破盾重创 −${lost}`, false, this.playerCol, this.playerY, 'info');
                } else if (e.hp > 0) {
                    // Shield knocks surviving normal/elite enemies behind the squad without hurting units.
                    this.spawnBurst(this.playerCol, this.playerY + 0.25, 8, [this.shieldColor, '#ffffff'], 2.2, 0.9, 0.5);
                    this.spawnShockwave(this.playerCol, this.playerY + 0.25, 1.5, this.shieldColor, 0.32, 'ring');
                    this.notify('护盾撞飞！', true, this.playerCol, this.playerY, 'gate');
                }
                continue;
            }
            if (this.hitGraceTimer > 0 && e.kind !== 'guardian') {
                // Brief post-hit grace prevents stacked packs from deleting the whole squad in one frame.
                continue;
            }
            const cost = e.touchCost ?? e.attackPower ?? resolveEnemyDef(e.kind).attackPower;
            const lost = this.applyIncomingDamage(cost);
            if (this.tutorialMode && this.unitCount < 1) this.unitCount = 1;
            if (this.unitCount <= 0) this.lastDeathCause = e.kind === 'guardian' ? 'guardian' : 'enemy';
            if (lost > 0) {
                this.impact = 1;
                this.hitGraceTimer = 0.30;
                this.resetCombo();
                this.triggerSquadLossFx(lost, this.playerCol, this.playerY, 'hurt');
                this.pushSfx({ type: 'hurt', delta: -lost });
                this.notify(`−${lost} 伙伴`, false, this.playerCol, this.playerY, 'info');
            } else {
                this.impact = Math.max(this.impact, 0.35);
                this.addShake(0.16);
                this.hitGraceTimer = 0.25;
                this.spawnBurst(this.playerCol, this.playerY + 0.2, 5, ['#ff8f8f', '#ffe566'], 1.7, 0.75, 0.45);
                this.notify('擦伤！', false, this.playerCol, this.playerY, 'info');
            }
        }
        this.enemies.length = write;
    }

    private decayFx(dt: number) {
        if (this.deadEnemies.length > 0) {
            let w = 0;
            for (let i = 0; i < this.deadEnemies.length; i++) {
                const d = this.deadEnemies[i];
                d.life -= dt;
                if (d.life <= 0) continue;
                const drag = Math.max(0, 1 - dt * 5.8);
                d.ox += d.vx * dt;
                d.y += d.vy * dt;
                d.vx *= drag;
                d.vy *= drag;
                const progress = 1 - d.life / Math.max(1e-4, d.maxLife);
                if (!d.collapsed && progress >= 0.48) {
                    d.collapsed = true;
                    const isBoss = d.kind === 'elite' || d.kind === 'guardian';
                    const collapseCount = isBoss ? 22 : d.kind === 'tank' ? 16 : d.kind === 'normal' ? 10 : 12;
                    const scaleMul = isBoss ? 1.45 : d.kind === 'tank' ? 1.25 : 1.0;
                    this.spawnVoxelDebris(
                        d.lane,
                        d.ox,
                        d.y,
                        collapseCount,
                        this.enemyVoxelPalette(d.kind),
                        d.fallAngleDeg,
                        scaleMul,
                        false,
                    );
                }
                this.deadEnemies[w++] = d;
            }
            this.deadEnemies.length = w;
        }
        if (this.voxelDebris.length > 0) {
            let w = 0;
            for (let i = 0; i < this.voxelDebris.length; i++) {
                const v = this.voxelDebris[i];
                v.life -= dt;
                if (v.life <= 0) continue;
                v.ox += v.vx * dt;
                v.y += v.vy * dt;
                v.vh -= v.gravity * dt;
                v.h += v.vh * dt;
                v.rx += v.vrx * dt;
                v.ry += v.vry * dt;
                v.rz += v.vrz * dt;
                const floorH = v.size * 0.5;
                if (v.h < floorH) {
                    v.h = floorH;
                    if (Math.abs(v.vh) > 0.45) {
                        v.vh = Math.abs(v.vh) * 0.36;
                    } else {
                        v.vh = 0;
                    }
                    v.vx *= 0.62;
                    v.vy *= 0.62;
                    v.vrx *= 0.55;
                    v.vry *= 0.55;
                    v.vrz *= 0.55;
                }
                this.voxelDebris[w++] = v;
            }
            this.voxelDebris.length = w;
        }
        if (this.shockwaves.length > 0) {
            let w = 0;
            for (let i = 0; i < this.shockwaves.length; i++) {
                const sw = this.shockwaves[i];
                sw.life -= dt;
                if (sw.life <= 0) continue;
                const u = 1 - sw.life / Math.max(1e-4, sw.maxLife);
                const ease = 1 - Math.pow(1 - u, 2.3);
                sw.radius = 0.25 + (sw.maxRadius - 0.25) * ease;
                this.shockwaves[w++] = sw;
            }
            this.shockwaves.length = w;
        }
        if (this.particles.length > 0) {
            let w = 0;
            for (let i = 0; i < this.particles.length; i++) {
                const p = this.particles[i];
                p.life -= dt;
                if (p.life <= 0) continue;
                p.ox += p.vx * dt;
                p.y += p.vy * dt;
                p.vh -= p.gravity * dt;
                p.h += p.vh * dt;
                if (p.h < 0.08) {
                    p.h = 0.08;
                    p.vh = Math.abs(p.vh) * 0.35;
                    p.vx *= 0.72;
                    p.vy *= 0.72;
                }
                this.particles[w++] = p;
            }
            this.particles.length = w;
        }
        if (this.feedback.length > 0) {
            let w = 0;
            for (let i = 0; i < this.feedback.length; i++) {
                const f = this.feedback[i];
                f.life -= dt;
                if (f.life > 0) this.feedback[w++] = f;
            }
            this.feedback.length = w;
        }
        if (this.shots.length > 0) {
            let w = 0;
            for (let i = 0; i < this.shots.length; i++) {
                const s = this.shots[i];
                s.life -= dt;
                if (s.life > 0) this.shots[w++] = s;
            }
            this.shots.length = w;
        }
        if (this.muzzles.length > 0) {
            let w = 0;
            for (let i = 0; i < this.muzzles.length; i++) {
                const m = this.muzzles[i];
                m.life -= dt;
                if (m.life > 0) this.muzzles[w++] = m;
            }
            this.muzzles.length = w;
        }
        for (let i = 0; i < this.gates.length; i++) {
            const g = this.gates[i];
            if (g.resolveFlash > 0) g.resolveFlash = Math.max(0, g.resolveFlash - dt);
            if ((g.hitFlash ?? 0) > 0) g.hitFlash = Math.max(0, (g.hitFlash ?? 0) - dt);
        }
        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        }
        for (let i = 0; i < this.weaponCrates.length; i++) {
            const c = this.weaponCrates[i];
            if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
        }
    }

    private notify(text: string, good: boolean, col: number, y: number, kind: FeedbackKind) {
        if (kind === 'damage' || kind === 'info') {
            const cap = kind === 'damage' ? 12 : 8;
            let count = 0;
            let oldestIdx = -1;
            for (let i = 0; i < this.feedback.length; i++) {
                if (this.feedback[i].kind === kind) {
                    if (oldestIdx < 0) oldestIdx = i;
                    count++;
                }
            }
            if (count >= cap && oldestIdx >= 0) {
                this.feedback.splice(oldestIdx, 1);
            }
        }
        const maxLife = kind === 'damage' ? 0.55 : kind === 'gate' ? 1.45 : 1.2;
        this.feedback.push({
            id: this.nextId++, text, good, life: maxLife, maxLife, col, y, kind,
        });
    }
}
