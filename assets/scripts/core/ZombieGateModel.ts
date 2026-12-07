/**
 * Engine-independent early-combat rules (向僵尸开炮 style).
 * Map-fixed gates/enemies/crates; player advances on a 3-lane track.
 */
import {
    BATTLE_CONFIG, ENEMY_DEFS, WEAPON_CRATE_DEFAULT, WEAPON_DEFS,
    computeCombatLength, computeFinishRow, enemyHpAt, forwardSpeedAt, resolveEnemyDef, resolveGateDef,
    resolveWeaponCrateDef, stageHpMultiplier, type EnemyAttackMode, type EnemyKind, type GateKind, type WeaponDef,
} from './ZombieGateConfig';
import {
    ENEMY_GEN, LEVEL_LEAD_IN, generateEnemyRows, generateGateRows, generateWeaponCrateRows,
} from './ZombieGateLevel';
import {
    TUTORIAL_LAYOUT, evaluateTutorialProgress,
    type DeathCause, type TutorialStepId,
} from './TutorialFlow';

export type { WeaponDef, EnemyAttackMode, EnemyKind, DeathCause, TutorialStepId };

export type Phase = 'ready' | 'intro' | 'playing' | 'won' | 'lost';
export type SkillId = 'focus' | 'shield' | 'wave';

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
    weaponId?: string;
    weaponName?: string;
    weaponAsset?: string;
    weaponColor?: string;
    weaponPelletsBonus?: number;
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
    combo = 0;
    comboTimer = 0;
    feverTimer = 0;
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
        const mul = this.shieldTimer > 0 ? BATTLE_CONFIG.skills.shield.speedMul : 1;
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
        return ZG_RULES.fireRange + (this.runMods.fireRangeBonus ?? 0);
    }

    get weapon(): WeaponDef {
        const tier = Math.max(0, Math.min(ZG_RULES.maxWeaponTier, this.weaponTier));
        const base = WEAPONS[tier];
        let dmgMul = (this.runMods.damageMul ?? 1) * (this.runMods.weaponDamageMuls?.[tier] ?? 1);
        let intMul = (this.runMods.intervalMul ?? 1) * (this.runMods.weaponIntervalMuls?.[tier] ?? 1);
        let bonusPellets = Math.max(0, Math.round(this.runMods.weaponPelletsBonus ?? 0));
        if (this.focusTimer > 0) {
            dmgMul *= BATTLE_CONFIG.skills.focus.damageMul;
            intMul *= BATTLE_CONFIG.skills.focus.intervalMul;
            bonusPellets += BATTLE_CONFIG.skills.focus.bonusPellets;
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
        this.tutorialStep = 'move_gate';
        this.tutorialTimeScale = 1;
        this.tutorialWaitingAction = false;
        this.tutorialWaveCast = false;
        this.tutorialHoldFire = false;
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
        this.waveCharge = isTut ? 4 : BATTLE_CONFIG.skills.wave.startCharge;
        this.waveFxTimer = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.feverTimer = 0;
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

    canUseSkill(skill: SkillId): boolean {
        if (this.phase !== 'playing') return false;
        if (skill === 'focus') return this.focusCooldown <= 0 && this.focusTimer <= 0;
        if (skill === 'shield') return this.shieldCooldown <= 0 && this.shieldTimer <= 0;
        return this.waveCharge >= BATTLE_CONFIG.skills.wave.maxCharge;
    }

    triggerSkill(skill: SkillId): boolean {
        if (!this.canUseSkill(skill)) return false;
        if (skill === 'focus') {
            const cfg = BATTLE_CONFIG.skills.focus;
            this.focusTimer = cfg.duration;
            this.focusCooldown = cfg.cooldown;
            this.fireCooldown = Math.min(this.fireCooldown, 0.02);
            this.addShake(0.28);
            this.spawnBurst(this.playerCol, this.playerY + 0.3, 14, ['#ffe566', '#ff9a4d', '#ffffff'], 2.5, 1.1, 0.5);
            this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.3, '#ffe566', 0.46, 'ring');
            this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.6, '#ff9a4d', 0.50, 'pillar');
            this.pushSfx({ type: 'skill_focus' });
            this.notify('集火过载！', true, this.playerCol, this.playerY + 0.5, 'gate');
            return true;
        }
        if (skill === 'shield') {
            const cfg = BATTLE_CONFIG.skills.shield;
            this.shieldTimer = cfg.duration;
            this.shieldCooldown = cfg.cooldown;
            this.addShake(0.22);
            this.spawnBurst(this.playerCol, this.playerY + 0.3, 14, ['#64f5ec', '#9dfffa', '#ffffff'], 2.3, 1.05, 0.5);
            this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.3, '#64f5ec', 0.48, 'ring');
            this.spawnShockwave(this.playerCol, this.playerY + 0.2, 1.5, '#9dfffa', 0.48, 'pillar');
            this.pushSfx({ type: 'skill_shield' });
            this.notify('护盾冲刺！', true, this.playerCol, this.playerY + 0.5, 'gate');
            return true;
        }
        const cfg = BATTLE_CONFIG.skills.wave;
        this.waveFxTimer = cfg.fxDuration;
        this.impact = 0.6;
        this.addShake(0.55);
        this.spawnBurst(this.playerCol, this.playerY + 0.4, 20, ['#64f5ec', '#00f0ff', '#ffffff'], 3.2, 1.25, 0.6);
        this.spawnShockwave(this.playerCol, this.playerY + 0.3, 3.2, '#00f0ff', 0.55, 'ring');
        this.pushSfx({ type: 'skill_wave' });
        this.enemyProjectiles = this.enemyProjectiles.filter(
            p => p.y < this.playerY - 1 || p.y > this.playerY + cfg.range,
        );
        for (const e of this.enemies) {
            if (e.state === 'dead') continue;
            if (e.y >= this.playerY - 0.5 && e.y <= this.playerY + cfg.range) {
                this.damageEnemy(e, cfg.damage);
            }
        }
        for (const c of this.weaponCrates) {
            if (c.claimed || c.hp <= 0) continue;
            if (c.y >= this.playerY - 0.5 && c.y <= this.playerY + cfg.range) {
                this.damageCrate(c, cfg.crateDamage);
            }
        }
        this.waveCharge = 0;
        if (this.tutorialMode) {
            this.tutorialWaveCast = true;
            this.tutorialTimeScale = 1;
            this.tutorialWaitingAction = false;
            this.tutorialHoldFire = false;
        }
        this.enemies = this.enemies.filter(e => e.state !== 'dead');
        this.weaponCrates = this.weaponCrates.filter(c => !c.claimed);
        this.notify('水浪清场！', true, this.playerCol, this.playerY + 1.2, 'gate');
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

        let worldDt = dt;
        if (this.tutorialMode) {
            const tut = evaluateTutorialProgress(this);
            this.tutorialStep = tut.step;
            this.tutorialTimeScale = tut.timeScale;
            this.tutorialWaitingAction = tut.waitingAction;
            this.tutorialHoldFire = tut.holdFireForSkill;
            if (tut.autoFillWave && this.waveCharge < BATTLE_CONFIG.skills.wave.maxCharge) {
                this.waveCharge = BATTLE_CONFIG.skills.wave.maxCharge;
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

        if (this.focusTimer > 0) this.focusTimer = Math.max(0, this.focusTimer - worldDt);
        if (this.focusCooldown > 0) this.focusCooldown = Math.max(0, this.focusCooldown - worldDt);
        if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - worldDt);
        if (this.shieldCooldown > 0) this.shieldCooldown = Math.max(0, this.shieldCooldown - worldDt);
        if (this.hitGraceTimer > 0) this.hitGraceTimer = Math.max(0, this.hitGraceTimer - worldDt);
        if (this.waveFxTimer > 0) this.waveFxTimer = Math.max(0, this.waveFxTimer - dt);
        if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - worldDt);
        if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - worldDt);
            if (this.comboTimer === 0) this.combo = 0;
        }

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
            this.unitCount = 0;
            this.phase = 'lost';
            this.pushSfx({ type: 'lose' });
            this.notify('鱼群覆灭…', false, this.playerCol, this.playerY, 'info');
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
                this.unitCount = 0;
                this.lastDeathCause = 'gate';
                this.phase = 'lost';
                this.pushSfx({ type: 'lose' });
                this.notify('门后无人…', false, this.playerCol, row, 'info');
                return;
            }
        }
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
        const maxCharge = BATTLE_CONFIG.skills.wave.maxCharge;
        this.waveCharge = Math.min(maxCharge, this.waveCharge + Math.max(0, amount));
    }

    private resetCombo() {
        this.combo = 0;
        this.comboTimer = 0;
        this.feverTimer = 0;
    }

    private updateAggroAndChase(dt: number) {
        const playerY = this.playerY;
        const playerLane = this.playerCol;
        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (e.state === 'dead') continue;
            const ahead = e.y - playerY;
            // Skip idle animation & AI checks for enemies far beyond camera fog & aggro range
            if (e.state === 'idle' && ahead > 26) continue;

            const def = resolveEnemyDef(e.kind);
            const mode = e.attackMode ?? def.attackMode;
            this.updateEnemyBob(e, dt);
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
                    e.windupTimer = Math.max(0, (e.windupTimer ?? 0) - dt);
                    if (e.y > playerY) e.y = Math.max(playerY, e.y - 0.25 * dt);
                    if (e.windupTimer <= 0) {
                        e.dashState = 'dashing';
                    }
                } else {
                    const dashSpd = def.dashSpeed ?? Math.max(e.speed * 3, 5.0);
                    e.y -= dashSpd * dt;
                }
                continue;
            }

            if (mode === 'ranged_spit') {
                if (e.y > playerY) {
                    e.y = Math.max(playerY, e.y - e.speed * dt);
                }
                e.laneStepTimer -= dt;
                if (e.laneStepTimer <= 0 && e.lane !== playerLane) {
                    e.lane += Math.sign(playerLane - e.lane);
                    e.laneStepTimer = def.chaseLaneInterval ?? ZG_RULES.chaseLaneInterval;
                }
                e.spitCooldown = (e.spitCooldown ?? 0.55) - dt;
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
                e.y = Math.max(playerY, e.y - e.speed * dt);
            }
            if (mode === 'contact_hold') continue;
            e.laneStepTimer -= dt;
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
        const targets: FireTarget[] = [];
        for (const e of this.enemies) {
            if (e.state === 'dead') continue;
            const laneDist = Math.abs(e.lane - this.playerCol);
            if (laneDist > combatCfg.maxEnemyAimLaneOffset) continue;
            const effRange = laneDist === 0 ? range : range * combatCfg.offLaneRangeMul;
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
            // Pass 2: concentrate surplus squad firepower onto same-lane enemies only,
            // so lane alignment matters and AFK middle-lane cannot snipe side-lane bosses.
            if (!target && squadFocusFactor > 1) {
                for (let i = 0; i < inRange.length; i++) {
                    const t = inRange[i];
                    if (
                        t.kind === 'enemy'
                        && t.ref.lane === this.playerCol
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
            // Enemies in adjacent lanes take reduced cross-lane damage; crates take squad volley; gates scale to cap.
            const rawEnemyDmg = target.kind === 'enemy'
                ? (target.ref.lane === this.playerCol
                    ? weapon.damage * squadSynergyMul
                    : Math.max(0.5, Math.round(weapon.damage * squadSynergyMul * BATTLE_CONFIG.combat.offLaneDamageMul * 10) / 10))
                : 0;
            const hitDamage = target.kind === 'crate'
                ? Math.max(1, this.unitCount) * weapon.damage
                : target.kind === 'gate'
                    ? Math.max(1, Math.min(this.unitCount, shootCfg.maxSquadDamageScale)) * weapon.damage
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
            const scoreGain = Math.round(def.score * (this.feverTimer > 0 ? feverCfg.scoreMul : 1));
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

            this.combo += 1;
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

            if (this.focusCooldown > 0) {
                this.focusCooldown = Math.max(0, this.focusCooldown - BATTLE_CONFIG.skills.focus.killCooldownTrim);
            }
            if (this.shieldCooldown > 0) {
                this.shieldCooldown = Math.max(0, this.shieldCooldown - BATTLE_CONFIG.skills.shield.killCooldownTrim);
            }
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
                this.damageEnemy(e, BATTLE_CONFIG.skills.shield.ramDamage);
                this.impact = Math.max(this.impact, 0.35);
                this.addShake(0.22);
                if (e.kind === 'guardian' && e.hp > 0) {
                    // Shield mitigates half of a forced-choice guardian's toll and shatters, never deleting it for 0 cost.
                    const guardCost = e.touchCost ?? e.attackPower ?? resolveEnemyDef(e.kind).attackPower;
                    const mitigated = Math.max(2, Math.ceil(guardCost * 0.5));
                    this.shieldTimer = 0;
                    const lost = this.applyIncomingDamage(mitigated);
                    if (this.tutorialMode && this.unitCount < 1) this.unitCount = 1;
                    if (this.unitCount <= 0) this.lastDeathCause = 'guardian';
                    this.hitGraceTimer = 0.30;
                    this.resetCombo();
                    this.spawnShockwave(this.playerCol, this.playerY + 0.2, 2.2, '#64f5ec', 0.42, 'ring');
                    this.triggerSquadLossFx(lost, this.playerCol, this.playerY, 'hurt');
                    this.pushSfx({ type: 'hurt', delta: -lost });
                    this.notify(`破盾重创 −${lost}`, false, this.playerCol, this.playerY, 'info');
                } else if (e.hp > 0) {
                    // Shield knocks surviving normal/elite enemies behind the squad without hurting units.
                    this.spawnBurst(this.playerCol, this.playerY + 0.25, 8, ['#64f5ec', '#ffffff'], 2.2, 0.9, 0.5);
                    this.spawnShockwave(this.playerCol, this.playerY + 0.25, 1.5, '#64f5ec', 0.32, 'ring');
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
