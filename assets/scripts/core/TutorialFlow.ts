/**
 * Engine-independent beginner tutorial flow, scripted Stage-0 layout,
 * contextual just-in-time combat micro-tips, and death-cause guidance.
 */
import type { TutorialTipId } from '../meta/MetaTypes';
import type { ControlMode } from '../ui/combat/CombatHudUi';
import type { EnemyKind } from './ZombieGateConfig';

export type TutorialStepId =
    | 'pick_blessing'
    | 'move_gate'
    | 'break_crate'
    | 'shoot_gate'
    | 'cast_wave'
    | 'finish';

export type TutorialBlessingOption = {
    id: 'extra_squad_risk' | 'overclock_gun' | 'heavy_caliber';
    name: string;
    benefitText: string;
    costText: string;
    accent: string;
    recommended?: boolean;
    initialUnitsDelta?: number;
    maxUnitsDelta?: number;
    damageMul?: number;
    intervalMul?: number;
    goodGateBonus?: number;
    badGatePenalty?: number;
};

/**
 * Curated opening 3-choose-1 blessings for Stage-0 tutorial.
 * Exact parity with default unlocked BLESSING_DEFS so players learn real pre-run choices in 1 tap.
 */
export const TUTORIAL_BLESSINGS: readonly TutorialBlessingOption[] = Object.freeze([
    Object.freeze({
        id: 'extra_squad_risk',
        name: '鱼群冲锋',
        benefitText: '开局人数 +2',
        costText: '减益门惩罚额外 -1',
        accent: '#64e3ad',
        recommended: true,
        initialUnitsDelta: 2,
        badGatePenalty: 1,
    }),
    Object.freeze({
        id: 'overclock_gun',
        name: '过载水压',
        benefitText: '射速提升 22%',
        costText: '小队人数上限 -8',
        accent: '#5ce6f0',
        intervalMul: 0.78,
        maxUnitsDelta: -8,
    }),
    Object.freeze({
        id: 'heavy_caliber',
        name: '重型弹头',
        benefitText: '武器伤害 +35%',
        costText: '射击间隔 +10%',
        accent: '#f5d882',
        damageMul: 1.35,
        intervalMul: 1.1,
    }),
]);

export type DeathCause = 'guardian' | 'gate' | 'enemy' | 'projectile' | null;

export type TutorialCombatCue = {
    step: TutorialStepId;
    stepIndex: number;
    totalSteps: number;
    /** Target lane 0..2 to guide the player into, or -1 if no lane target. */
    targetLane: number;
    /** Highlighted skill button index (0=focus, 1=shield, 2=wave), or null. */
    highlightSkill: 0 | 1 | 2 | null;
    /** True while soft-slow-mo / pause is actively waiting for player action. */
    waitingAction: boolean;
    /** Short bold title shown in the upper tutorial banner. */
    title: string;
    /** Secondary instruction line. */
    sub: string;
    /** Gesture animation direction (-1 left, 1 right, 0 none). */
    gestureDir: -1 | 0 | 1;
    /** Optional tag rendered above the target lane or skill orb. */
    badge?: string;
};

export type ActiveMicroTip = {
    id: TutorialTipId;
    text: string;
    accent: string;
    timer: number;
    maxTimer: number;
};

export const TUTORIAL_LAYOUT = Object.freeze({
    duration: 32,
    forwardSpeed: 2.15,
    finishRow: 56.5,
    startUnits: 2,
    startCol: 1,
    step1GateRow: 8.5,
    step1TargetLane: 0,
    step2CrateRow: 22.5,
    step2CrateLane: 2,
    step2CrateHp: 10,
    step3GateRow: 41.5,
    step3TargetLane: 1,
    step3GateChargeStep: 6,
    step4WaveRow: 55.5,
    step4ChargeTriggerY: 45.5,
    step4PromptY: 48.0,
    step4HoldY: 50.2,
});

export type TutorialModelSnapshot = {
    tutorialMode: boolean;
    tutorialStep: TutorialStepId;
    tutorialBlessingPicked?: boolean;
    tutorialWaveCast: boolean;
    phase: string;
    stage: number;
    elapsed: number;
    playerCol: number;
    playerY: number;
    weaponTier: number;
    laneShiftCount: number;
    heroSkills?: ReadonlyArray<{ id?: string; name?: string; resource: string }>;
    gates: ReadonlyArray<{ row: number; lane: number; good: boolean; resolved: boolean; shootable?: boolean }>;
    weaponCrates: ReadonlyArray<{ lane: number; y: number; claimed: boolean }>;
    enemies: ReadonlyArray<{ kind: EnemyKind; y: number; state: string; dashState?: string }>;
    enemyProjectiles: ReadonlyArray<{ y: number }>;
};

export type TutorialStepEval = {
    step: TutorialStepId;
    timeScale: number;
    waitingAction: boolean;
    holdFireForSkill: boolean;
    autoFillWave: boolean;
};

/** Evaluate tutorial progression and soft-slow-mo timeScale from current model state. */
export function evaluateTutorialProgress(m: TutorialModelSnapshot): TutorialStepEval {
    const L = TUTORIAL_LAYOUT;
    let step = m.tutorialStep;

    const row1Resolved = m.gates.some(g => Math.abs(g.row - L.step1GateRow) < 0.25 && g.resolved);
    const crateClaimed = m.weaponTier >= 1 || m.weaponCrates.length === 0 || m.weaponCrates.every(c => c.claimed);
    const row3Gate = m.gates.find(g => Math.abs(g.row - L.step3GateRow) < 0.25 && g.lane === L.step3TargetLane);
    const row3Resolved = Boolean(row3Gate?.resolved) || m.playerY >= L.step3GateRow + 0.6;

    if (step === 'pick_blessing' && m.tutorialBlessingPicked) {
        step = 'move_gate';
    }
    if (step === 'move_gate' && (row1Resolved || m.playerY >= L.step1GateRow + 0.6)) {
        step = 'break_crate';
    }
    if (step === 'break_crate' && (crateClaimed || m.playerY >= L.step2CrateRow + 1.2)) {
        step = 'shoot_gate';
    }
    if (step === 'shoot_gate' && row3Resolved) {
        step = 'cast_wave';
    }
    if (step === 'cast_wave' && m.tutorialWaveCast) {
        step = 'finish';
    }

    let timeScale = 1;
    let waitingAction = false;
    let holdFireForSkill = false;
    let autoFillWave = false;

    if (step === 'pick_blessing') {
        timeScale = 0;
        waitingAction = true;
        holdFireForSkill = true;
    } else if (step === 'move_gate') {
        if (m.playerCol !== L.step1TargetLane) {
            if (m.playerY >= 6.4) {
                timeScale = 0;
                waitingAction = true;
            } else if (m.playerY >= 2.8) {
                timeScale = 0.08;
                waitingAction = true;
            }
        }
    } else if (step === 'break_crate') {
        if (!crateClaimed && m.playerCol !== L.step2CrateLane) {
            if (m.playerY >= 18.8) {
                timeScale = 0;
                waitingAction = true;
            } else if (m.playerY >= 15.2) {
                timeScale = 0.08;
                waitingAction = true;
            }
        }
    } else if (step === 'shoot_gate') {
        const stillBad = Boolean(row3Gate && !row3Gate.good && !row3Gate.resolved);
        if (stillBad && m.playerCol !== L.step3TargetLane) {
            if (m.playerY >= 36.4) {
                timeScale = 0;
                waitingAction = true;
            } else if (m.playerY >= 32.8) {
                timeScale = 0.08;
                waitingAction = true;
            }
        }
    } else if (step === 'cast_wave') {
        if (m.playerY >= L.step4ChargeTriggerY && !m.tutorialWaveCast) {
            autoFillWave = true;
        }
        if (m.playerY >= L.step4PromptY - 0.8 && !m.tutorialWaveCast) {
            holdFireForSkill = true;
        }
        if (m.playerY >= L.step4HoldY && !m.tutorialWaveCast) {
            timeScale = 0;
            waitingAction = true;
        } else if (m.playerY >= L.step4PromptY && !m.tutorialWaveCast) {
            timeScale = 0.04;
            waitingAction = true;
        }
    }

    return { step, timeScale, waitingAction, holdFireForSkill, autoFillWave };
}

/** Build the user-facing combat cue for the current tutorial step & control mode. */
export function buildTutorialCombatCue(
    m: TutorialModelSnapshot,
    controlMode: ControlMode = 'gesture',
): TutorialCombatCue | null {
    if (!m.tutorialMode || m.phase !== 'playing') return null;
    const L = TUTORIAL_LAYOUT;
    const evalState = evaluateTutorialProgress(m);
    const step = evalState.step;
    const isButtons = controlMode === 'buttons';

    if (step === 'pick_blessing') {
        return {
            step,
            stepIndex: 1,
            totalSteps: 5,
            targetLane: -1,
            highlightSkill: null,
            waitingAction: true,
            title: '开局三选一 · 挑一条出发祝福！',
            sub: '绿字加战力 · 红字是代价，点任意卡片立即启航',
            gestureDir: 0,
            badge: '★ 推荐',
        };
    }

    if (step === 'move_gate') {
        const onTarget = m.playerCol === L.step1TargetLane;
        return {
            step,
            stepIndex: 2,
            totalSteps: 5,
            targetLane: L.step1TargetLane,
            highlightSkill: null,
            waitingAction: !onTarget && (evalState.waitingAction || m.playerY >= 1.0),
            title: onTarget ? '漂亮！保持左道穿过 +3 绿门' : '换到左道 · 穿过绿门增员！',
            sub: onTarget
                ? '人数越多，自动开火的枪口越多'
                : (isButtons ? '点右侧「◀」键切到左道' : '向左拖动或点击左侧车道（键盘 ← / A）'),
            gestureDir: onTarget ? 0 : -1,
            badge: '进绿门 +3',
        };
    }

    if (step === 'break_crate') {
        const onTarget = m.playerCol === L.step2CrateLane;
        return {
            step,
            stepIndex: 3,
            totalSteps: 5,
            targetLane: L.step2CrateLane,
            highlightSkill: null,
            waitingAction: !onTarget && evalState.waitingAction,
            title: onTarget ? '全员集火！打爆紫色武器箱' : '滑到右道 · 打碎紫色武器箱！',
            sub: onTarget
                ? '同车道自动满伤射击，马上进化武器'
                : (isButtons ? '点右侧「▶」键切到右道' : '向右拖动或点击右侧车道进化「双喷」'),
            gestureDir: onTarget ? 0 : 1,
            badge: '打爆换强枪',
        };
    }

    if (step === 'shoot_gate') {
        const onTarget = m.playerCol === L.step3TargetLane;
        const row3Gate = m.gates.find(g => Math.abs(g.row - L.step3GateRow) < 0.25 && g.lane === L.step3TargetLane);
        const upgraded = Boolean(row3Gate?.good);
        const dir: -1 | 0 | 1 = onTarget ? 0 : (m.playerCol > L.step3TargetLane ? -1 : 1);
        return {
            step,
            stepIndex: 4,
            totalSteps: 5,
            targetLane: L.step3TargetLane,
            highlightSkill: null,
            waitingAction: !onTarget && !upgraded && evalState.waitingAction,
            title: upgraded
                ? '红门洗白成功！穿过升级绿门！'
                : onTarget
                    ? '持续对着红门开火！马上变绿！'
                    : '隐藏神技：射爆红门变绿门！',
            sub: upgraded
                ? '正关里也能站在门前射击给门升级'
                : onTarget
                    ? '打满门下方黄色充能条即可升级'
                    : (isButtons ? '切回中道，对准 −1 红门开火' : '切回中道，自动射击会把 −1 门打成绿门'),
            gestureDir: upgraded ? 0 : dir,
            badge: upgraded ? '已升级!' : '射击升绿门',
        };
    }

    if (step === 'cast_wave') {
        const readyPrompt = evalState.waitingAction || m.playerY >= L.step4PromptY - 1.0;
        const ultIdx = m.heroSkills ? m.heroSkills.findIndex(s => s.resource === 'charge') : 0;
        const ultSlot = (ultIdx >= 0 && ultIdx <= 2 ? ultIdx : 0) as 0 | 1 | 2;
        const ultName = m.heroSkills?.[ultSlot]?.name || '深海巨浪';
        const hotkey = String(ultSlot + 1);
        return {
            step,
            stepIndex: 5,
            totalSteps: 5,
            targetLane: -1,
            highlightSkill: readyPrompt ? ultSlot : null,
            waitingAction: evalState.waitingAction,
            title: readyPrompt ? `大招满能！点「${ultName}」清屏！` : '大波飞飞鼠来袭！准备放招',
            sub: readyPrompt
                ? `点右下角金色大招（或按 ${hotkey}）· 解锁新英雄可拥多技`
                : '击杀怪物与过门都会为右下角大招充能',
            gestureDir: 0,
            badge: '点我清屏!',
        };
    }

    return {
        step: 'finish',
        stepIndex: 5,
        totalSteps: 5,
        targetLane: -1,
        highlightSkill: null,
        waitingAction: false,
        title: '狂热清场！全速冲过终点！',
        sub: '演练即将完成 · 准备领取 60 米饭启航补给',
        gestureDir: 0,
    };
}

export type MicroTipCandidate = {
    id: TutorialTipId;
    text: string;
    accent: string;
    duration: number;
};

/**
 * Evaluate one-time contextual micro-tips during normal (non-tutorial) combat.
 * Returns at most one unseen tip whose trigger condition currently holds.
 */
export function evaluateCombatMicroTip(
    m: TutorialModelSnapshot,
    seenTips: readonly string[],
    controlMode: ControlMode,
): MicroTipCandidate | null {
    if (m.tutorialMode || m.phase !== 'playing') return null;
    const hasSeen = (id: TutorialTipId) => seenTips.indexOf(id) >= 0;

    if (!hasSeen('guardian_choice')) {
        const guard = m.enemies.some(
            e => e.state !== 'dead' && e.kind === 'guardian' && e.y > m.playerY && e.y - m.playerY <= 12.5,
        );
        if (guard) {
            return {
                id: 'guardian_choice',
                text: '巨鼠封路撞不起！请选扣人更少的门通过',
                accent: '#ff668c',
                duration: 3.4,
            };
        }
    }

    if (!hasSeen('rusher_dash')) {
        const rushing = m.enemies.some(
            e => e.state !== 'dead' && e.dashState === 'windup' && e.y > m.playerY && e.y - m.playerY <= 12.5,
        );
        if (rushing) {
            return {
                id: 'rusher_dash',
                text: '红框蓄力冲锋！快换到旁边车道躲开',
                accent: '#ff668c',
                duration: 2.6,
            };
        }
    }

    if (!hasSeen('spitter_proj') && m.enemyProjectiles.length > 0) {
        return {
            id: 'spitter_proj',
            text: '换道躲开绿色毒球，或用英雄清弹/护盾技格挡！',
            accent: '#5ce6f0',
            duration: 2.8,
        };
    }

    if (!hasSeen('elite_king')) {
        const elite = m.enemies.some(
            e => e.state !== 'dead' && e.kind === 'elite' && e.y > m.playerY && e.y - m.playerY <= 12.5,
        );
        if (elite) {
            return {
                id: 'elite_king',
                text: '精英鼠王！对齐同车道集火，击破可 +2 伙伴',
                accent: '#f5d882',
                duration: 2.8,
            };
        }
    }

    if (
        !hasSeen('control_hint')
        && controlMode === 'gesture'
        && m.stage === 1
        && m.elapsed >= 11
        && m.laneShiftCount === 0
    ) {
        return {
            id: 'control_hint',
            text: '习惯按键？点右上角手柄可切换「左右按键」',
            accent: '#5ce6f0',
            duration: 3.2,
        };
    }

    return null;
}

/** Cause-specific defeat hint so players get accurate advice (never telling them to crash into a guardian). */
export function formatDefeatTip(cause: DeathCause): string {
    if (cause === 'guardian') {
        return '镇闸巨鼠不可硬闯！遇双减益门请算清损耗，选扣人更少的门';
    }
    if (cause === 'gate') {
        return '同道射击可把红门打成绿门！人数偏低时避开减法/除法门';
    }
    if (cause === 'projectile') {
        return '绿色毒球可换道躲开，也可用英雄护盾或清弹技化解';
    }
    if (cause === 'enemy') {
        return '对齐怪物车道可打满 100% 伤害，危急时释放英雄技能扭转局势';
    }
    return '同道集火打满伤害、射门也能升级；用米饭点天赋后再战！';
}
