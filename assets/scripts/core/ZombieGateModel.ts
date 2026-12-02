/**
 * Engine-independent early-combat rules (向僵尸开炮 style).
 * Map-fixed gates/enemies/crates; player advances on a 3-lane track.
 */
import {
    BATTLE_CONFIG, ENEMY_DEFS, WEAPON_CRATE_DEFAULT, WEAPON_DEFS,
    computeCombatLength, computeFinishRow, enemyHpAt, forwardSpeedAt, resolveEnemyDef, resolveGateDef,
    resolveWeaponCrateDef, type EnemyAttackMode, type EnemyKind, type GateKind, type WeaponDef,
} from './ZombieGateConfig';
import {
    ENEMY_GEN, LEVEL_LEAD_IN, generateEnemyRows, generateGateRows, generateWeaponCrateRows,
} from './ZombieGateLevel';

export type { WeaponDef, EnemyAttackMode, EnemyKind };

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
    damageMul?: number;
    intervalMul?: number;
    fireRangeBonus?: number;
    /** Effective combat difficulty (stage base + affixes + blessing) used for enemy HP scaling. */
    difficulty?: number;
    /** Fixed stage base difficulty used for deterministic full-server map layout generation. */
    stageDifficulty?: number;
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
    tier: number;
    damage: number;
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
    aggroRange: 6.5,
    fireRange: 6.0,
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
    private nextId = 1;
    private nextBurstId = 1;
    private volleyHitCounts = new Map<number, number>();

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

    start(stage = this.stage, opts: { skipIntro?: boolean; runMods?: RunModifiers } = {}) {
        this.stage = stage;
        this.runMods = opts.runMods ? { ...opts.runMods } : {};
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
        this.playerCol = ZG_RULES.centerCol;
        this.displayCol = ZG_RULES.centerCol;
        this.playerY = 0;
        this.fireCooldown = 0.25;
        this.impact = 0;
        this.hitGraceTimer = 0;
        this.bonusDistance = 0;
        this.focusCooldown = 0;
        this.focusTimer = 0;
        this.shieldCooldown = 0;
        this.shieldTimer = 0;
        this.waveCharge = BATTLE_CONFIG.skills.wave.startCharge;
        this.waveFxTimer = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.feverTimer = 0;
        this.feedback = [];
        this.shots = [];
        this.muzzles = [];
        this.burstPixels = [];
        this.introT = 0;
        this.nextId = 1;
        this.nextBurstId = 1;
        this.gates = [];
        this.weaponCrates = [];
        this.enemies = [];
        this.enemyProjectiles = [];
        this.buildLevel();
        if (opts.skipIntro) {
            this.phase = 'playing';
            return;
        }
        this.phase = 'intro';
        this.introT = ZG_RULES.introDuration;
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
            this.notify('集火过载！', true, this.playerCol, this.playerY + 0.5, 'gate');
            return true;
        }
        if (skill === 'shield') {
            const cfg = BATTLE_CONFIG.skills.shield;
            this.shieldTimer = cfg.duration;
            this.shieldCooldown = cfg.cooldown;
            this.notify('护盾冲刺！', true, this.playerCol, this.playerY + 0.5, 'gate');
            return true;
        }
        const cfg = BATTLE_CONFIG.skills.wave;
        this.waveFxTimer = cfg.fxDuration;
        this.impact = 0.6;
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
        const next = this.playerCol + Math.sign(delta);
        this.playerCol = Math.max(ZG_RULES.playableFirstCol, Math.min(ZG_RULES.playableLastCol, next));
    }

    /** Snap to a lane (0..2) from a pointer. */
    setLane(col: number) {
        if (this.phase !== 'playing') return;
        this.playerCol = Math.max(
            ZG_RULES.playableFirstCol,
            Math.min(ZG_RULES.playableLastCol, Math.round(col)),
        );
    }

    tick(dt: number) {
        dt = Math.max(0, Math.min(dt, 0.05));
        this.clock += dt;
        this.impact = Math.max(0, this.impact - dt * 3);
        this.easeDisplayLanes(dt);
        this.decayFx(dt);
        if (this.phase === 'intro') {
            this.tickIntro(dt);
            return;
        }
        if (this.phase !== 'playing') return;

        this.elapsed += dt;
        const baseSpd = this.baseForwardSpeed;
        const effSpd = this.currentForwardSpeed;
        this.playerY += effSpd * dt;
        if (effSpd > baseSpd) {
            this.bonusDistance += (effSpd - baseSpd) * dt;
        }

        if (this.focusTimer > 0) this.focusTimer = Math.max(0, this.focusTimer - dt);
        if (this.focusCooldown > 0) this.focusCooldown = Math.max(0, this.focusCooldown - dt);
        if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
        if (this.shieldCooldown > 0) this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
        if (this.hitGraceTimer > 0) this.hitGraceTimer = Math.max(0, this.hitGraceTimer - dt);
        if (this.waveFxTimer > 0) this.waveFxTimer = Math.max(0, this.waveFxTimer - dt);
        if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
        if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - dt);
            if (this.comboTimer === 0) this.combo = 0;
        }

        this.resolveGates();
        this.updateAggroAndChase(dt);
        this.updateEnemyProjectiles(dt);
        this.fireCooldown -= dt;
        if (this.fireCooldown <= 0) this.fireVolley();
        this.resolveContact();

        if (this.unitCount <= 0) {
            this.unitCount = 0;
            this.phase = 'lost';
            this.notify('鱼群覆灭…', false, this.playerCol, this.playerY, 'info');
            return;
        }
        if (this.elapsed >= this.duration) {
            this.phase = 'won';
            this.score += this.unitCount * 20 + this.weaponTier * 50;
            this.notify('前线守住！', true, this.playerCol, this.playerY, 'info');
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
                    shootable: shootCfg.enabled,
                });
            }
        }
        const crateRows = generateWeaponCrateRows({ combatLength, gateRows });
        for (const crate of crateRows) {
            const def = resolveWeaponCrateDef(crate.crate);
            const lane = ((crate.lane % ZG_RULES.laneCount) + ZG_RULES.laneCount) % ZG_RULES.laneCount;
            const crateY = crate.row + lead;
            this.weaponCrates.push({
                id: this.nextId++,
                lane,
                y: crateY,
                hp: def.hp,
                maxHp: def.hp,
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
    ) {
        const stats = resolveEnemyDef(kind);
        const hp = enemyHpAt(kind, progress, difficulty)
            + (kind === 'tank' ? Math.max(0, Math.round(this.runMods.tankBonusHp ?? 0)) : 0);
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
            attackPower: stats.attackPower,
            touchCost: stats.attackPower,
            speed: stats.speed,
            state: 'idle',
            kind,
            laneStepTimer: 0,
            hitFlash: 0,
            dashState: 'none',
            windupTimer: 0,
            spitCooldown: 0.95,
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
            this.applyGate(chosen);
            if (this.unitCount <= 0) {
                this.unitCount = 0;
                this.phase = 'lost';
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
            this.notify(gate.kind === 'mul' ? `人数×${gate.value}！` : `+${delta} 伙伴！`, true, this.playerCol, gate.row, 'gate');
        } else if (delta < 0) {
            this.notify(gate.kind === 'div' ? `人数÷${gate.value}！` : `−${-delta} 伙伴`, false, this.playerCol, gate.row, 'gate');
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
                    this.notify('护盾格挡！', true, this.playerCol, this.playerY, 'gate');
                } else if (this.hitGraceTimer <= 0) {
                    const lost = Math.min(this.unitCount, p.damage);
                    this.unitCount -= lost;
                    this.impact = 0.85;
                    this.hitGraceTimer = 0.30;
                    this.resetCombo();
                    this.notify(`−${lost} 伙伴`, false, this.playerCol, this.playerY, 'info');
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

        this.muzzles.push({
            id: this.nextId++,
            col: this.displayCol,
            y: this.playerY + 0.35,
            life: 0.08,
            maxLife: 0.08,
            tier: this.weaponTier,
        });

        const guns = Math.max(1, Math.min(this.unitCount, 16));
        const baseHitsPerTarget = Math.max(1, weapon.pellets);
        // More squad units scale single-target focus fire smoothly (1x -> 2x -> 3x) after spreading hits across packs.
        const squadFocusFactor = Math.min(3, Math.ceil(Math.sqrt(guns)));
        const maxEnemyHitsPerTarget = baseHitsPerTarget * squadFocusFactor;
        const hitCounts = this.volleyHitCounts;
        hitCounts.clear();
        let bulletsLeft = guns * weapon.pellets;
        let guard = 0;
        let anyEnemyDead = false;
        let anyCrateClaimed = false;
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        const isTargetAlive = (t: FireTarget) => {
            if (t.kind === 'gate') {
                const g = t.ref;
                return !(g.resolved || g.kind === 'mul' || (g.upgrades ?? 0) >= shootCfg.maxUpgrades);
            }
            return t.kind === 'enemy'
                ? t.ref.state !== 'dead' && t.ref.hp > 0
                : !t.ref.claimed && t.ref.hp > 0;
        };
        while (bulletsLeft > 0 && guard++ < 96) {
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
            hitCounts.set(target.ref.id, (hitCounts.get(target.ref.id) ?? 0) + 1);
            bulletsLeft -= 1;

            const toCol = target.kind === 'enemy'
                ? target.ref.displayLane
                : target.ref.lane;
            const toY = target.kind === 'gate' ? target.ref.row : target.ref.y;
            // Enemies in adjacent lanes take reduced cross-lane damage; crates take squad volley; gates scale to cap.
            const hitDamage = target.kind === 'crate'
                ? Math.max(1, this.unitCount) * weapon.damage
                : target.kind === 'gate'
                    ? Math.max(1, Math.min(this.unitCount, shootCfg.maxSquadDamageScale)) * weapon.damage
                    : target.ref.lane === this.playerCol
                        ? weapon.damage
                        : Math.max(0.5, Math.round(weapon.damage * BATTLE_CONFIG.combat.offLaneDamageMul * 10) / 10);
            this.shots.push({
                id: this.nextId++,
                fromCol: this.displayCol,
                toCol,
                fromY: this.playerY + 0.35,
                toY,
                life: 0.14,
                maxLife: 0.14,
                tier: this.weaponTier,
                damage: hitDamage,
            });

            if (target.kind === 'enemy') {
                this.damageEnemy(target.ref, hitDamage);
                if (target.ref.state === 'dead') anyEnemyDead = true;
            } else if (target.kind === 'crate') {
                this.damageCrate(target.ref, hitDamage);
                if (target.ref.claimed) anyCrateClaimed = true;
            } else {
                this.damageGate(target.ref, hitDamage);
            }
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
        if (target.hp <= 1e-6) {
            target.hp = 0;
            target.state = 'dead';
            const def = resolveEnemyDef(target.kind);
            this.kills += 1;
            const feverCfg = BATTLE_CONFIG.fever;
            const scoreGain = Math.round(def.score * (this.feverTimer > 0 ? feverCfg.scoreMul : 1));
            this.score += scoreGain;

            this.combo += 1;
            this.comboTimer = feverCfg.comboWindow;
            if (this.combo >= feverCfg.triggerCombo && this.feverTimer <= 0) {
                this.feverTimer = feverCfg.duration;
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
                this.unitCount = Math.min(this.maxUnits, this.unitCount + def.killRewardUnits);
                this.peakUnits = Math.max(this.peakUnits, this.unitCount);
                this.notify(`击破鼠王！+${def.killRewardUnits}伙伴`, true, col, target.y, 'gate');
            } else {
                this.notify(target.kind === 'tank' ? '击破厚皮！' : '击破！', true, col, target.y, 'info');
            }
        }
    }

    private damageGate(gate: GateEntity, damage: number) {
        const shootCfg = BATTLE_CONFIG.gates.shootable;
        if (gate.resolved || gate.kind === 'mul' || (gate.upgrades ?? 0) >= shootCfg.maxUpgrades) return;
        gate.hitFlash = 0.14;
        gate.charge = (gate.charge ?? 0) + damage;
        const step = gate.chargeStep ?? shootCfg.hitsPerStep;
        let upgraded = false;
        while (gate.charge >= step && (gate.upgrades ?? 0) < shootCfg.maxUpgrades && gate.kind !== 'mul') {
            gate.charge -= step;
            gate.upgrades = (gate.upgrades ?? 0) + 1;
            upgraded = true;
            if (gate.kind === 'div') {
                gate.kind = 'sub';
                gate.value = 2;
                gate.good = false;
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
                if (gate.value < shootCfg.promoteToMulAt) {
                    gate.value += 1;
                } else {
                    gate.kind = 'mul';
                    gate.value = 2;
                }
                gate.good = true;
            }
            gate.label = gateLabel(gate.kind, gate.value);
            gate.resolveFlash = 0.25;
        }
        if (upgraded) {
            this.addWaveCharge(1);
            this.notify(`门升级 ${gate.label}！`, true, gate.lane, gate.row, 'gate');
        }
    }

    private damageCrate(crate: WeaponCrateEntity, damage: number) {
        crate.hp -= damage;
        crate.hitFlash = 0.12;
        const col = crate.lane;
        const dmgText = Number.isInteger(damage) ? String(damage) : damage.toFixed(1);
        this.notify(`-${dmgText}`, false, col, crate.y + 0.15, 'damage');
        if (crate.hp > 1e-6) return;
        crate.hp = 0;
        crate.claimed = true;
        const before = this.weaponTier;
        this.weaponTier = Math.max(this.weaponTier, Math.min(ZG_RULES.maxWeaponTier, crate.tier));
        this.score += 60;
        if (this.weaponTier > before) {
            this.notify(`获得武器！${this.weapon.name}`, true, col, crate.y, 'gate');
        } else if (this.weaponTier >= crate.tier) {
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
            if (this.shieldTimer > 0) {
                this.damageEnemy(e, BATTLE_CONFIG.skills.shield.ramDamage);
                this.impact = Math.max(this.impact, 0.35);
                if (e.hp > 0) {
                    // Shield knocks surviving elites behind the squad without hurting units.
                    this.notify('护盾撞飞！', true, this.playerCol, this.playerY, 'gate');
                }
                continue;
            }
            if (this.hitGraceTimer > 0) {
                // Brief post-hit grace prevents stacked packs from deleting the whole squad in one frame.
                continue;
            }
            const cost = e.touchCost ?? e.attackPower ?? resolveEnemyDef(e.kind).attackPower;
            const lost = Math.min(this.unitCount, cost);
            this.unitCount -= lost;
            this.impact = 1;
            this.hitGraceTimer = 0.30;
            this.resetCombo();
            this.notify(`−${lost} 伙伴`, false, this.playerCol, this.playerY, 'info');
        }
        this.enemies.length = write;
    }

    private decayFx(dt: number) {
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
