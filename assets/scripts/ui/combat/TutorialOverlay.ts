/**
 * In-combat beginner tutorial overlay & contextual micro-tips (pure DrawCommand layer).
 * Driven by sleek animated pixel arrows & flowing chevron streams — zero clunky boxes.
 */
import type { ZombieGateModel } from '../../core/ZombieGateModel';
import {
    TUTORIAL_BLESSINGS,
    buildTutorialCombatCue,
    type ActiveMicroTip,
    type TutorialCombatCue,
} from '../../core/TutorialFlow';
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';
import {
    pushAnimatedCornerReticles,
    pushCyberPixelPlate,
    pushDynamicPixelArrow,
    pushFlowingArrowStream,
    type PixelArrowDir,
} from '../CyberPixelPrimitives';
import type { ControlMode } from './CombatHudUi';
import { movePadHit } from './MovePadUi';
import type { DrawCommand } from './ZombieGatePresentation';

const W = 720;

export const TUTORIAL_SKIP_UI = Object.freeze({
    x: 72,
    y: 112,
    w: 100,
    h: 38,
});

export function tutorialSkipHit(safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const cx = TUTORIAL_SKIP_UI.x + safe.left;
    const cy = TUTORIAL_SKIP_UI.y + safe.top;
    const hw = TUTORIAL_SKIP_UI.w * 0.5 + 8;
    const hh = TUTORIAL_SKIP_UI.h * 0.5 + 8;
    return {
        x0: cx - hw,
        x1: cx + hw,
        y0: cy - hh,
        y1: cy + hh,
        cx,
        cy,
        w: TUTORIAL_SKIP_UI.w,
        h: TUTORIAL_SKIP_UI.h,
    };
}

export const TUTORIAL_BLESSING_COUNT = TUTORIAL_BLESSINGS.length;

/** Hit box & visual rect for each opening 3-choose-1 blessing card during Stage-0 tutorial. */
export function tutorialBlessingCardHit(
    index: 0 | 1 | 2,
    playH: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const idx = Math.max(0, Math.min(2, Math.round(index)));
    const topY = 236 + safe.top;
    const botY = Math.max(topY + 340, playH - safe.bottom - 200);
    const availH = Math.max(340, botY - topY);
    const gap = 16;
    const cardH = Math.min(136, Math.max(104, Math.floor((availH - gap * 2 - 16) / 3)));
    const cardW = Math.min(540, Math.max(400, W - safe.left - safe.right - 96));
    const totalH = cardH * 3 + gap * 2;
    const centerY = Math.round(topY + Math.min(availH, 540) * 0.5);
    const firstY = Math.round(centerY - totalH * 0.5 + cardH * 0.5);
    const cx = Math.round((safe.left + (W - safe.right)) * 0.5);
    const cy = firstY + idx * (cardH + gap);
    const hw = cardW * 0.5;
    const hh = cardH * 0.5;
    return {
        x0: cx - hw,
        x1: cx + hw,
        y0: cy - hh,
        y1: cy + hh,
        cx,
        cy,
        w: cardW,
        h: cardH,
    };
}

function laneCenterX(lane: number): number {
    const clamped = Math.max(0, Math.min(2, lane));
    return ((clamped + 0.5) / 3) * W;
}

function pushShadowText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
    alpha = 1,
) {
    cmds.push({ id: `${id}-sh`, kind: 'text', x: x + 2, y: y + 2, text, size, bold: true, fill: '#05070c', alpha });
    cmds.push({ id, kind: 'text', x, y, text, size, bold: true, fill, alpha });
}

function stepPalette(step: TutorialCombatCue['step']): {
    main: string;
    lit: string;
    dim: string;
    accent: string;
} {
    if (step === 'pick_blessing') {
        return { main: '#64f5b8', lit: '#ffffff', dim: '#2a8f6a', accent: '#ffd84d' };
    }
    if (step === 'break_crate') {
        return { main: '#d58cff', lit: '#ffffff', dim: '#7e48b8', accent: '#ffe566' };
    }
    if (step === 'shoot_gate') {
        return { main: '#ffd84d', lit: '#ffffff', dim: '#9e751c', accent: '#64f5b8' };
    }
    if (step === 'cast_wave') {
        return { main: '#ffd84d', lit: '#ffffff', dim: '#9e751c', accent: '#5ce6f0' };
    }
    return { main: '#64f5b8', lit: '#ffffff', dim: '#2a8f6a', accent: '#5ce6f0' };
}

/**
 * Draw the Stage-0 interactive combat tutorial HUD with animated pixel arrows:
 * - Flowing horizontal chevron stream + gliding pixel arrow for lane shifts
 * - Bouncing downward target-lane arrow + clean borderless tag
 * - Upward flowing confirmation stream once aligned on target lane
 * - Bouncing downward arrow + corner reticles on Wave skill orb
 * - Slim translucent instruction ribbon + top-left Skip button
 */
export function drawTutorialCombatOverlay(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    playH: number,
    controlMode: ControlMode,
    hover: { x: number; y: number } | null,
    skillHitFn: (index: 0 | 1 | 2, playH: number, safe: Readonly<SafeAreaInsets>, totalSlots?: 1 | 2 | 3) => {
        x0: number; x1: number; y0: number; y1: number; cx: number; cy: number;
    },
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    if (!model.tutorialMode || model.phase !== 'playing') return;
    const cue: TutorialCombatCue | null = buildTutorialCombatCue(model, controlMode);
    if (!cue) return;

    const pal = stepPalette(cue.step);
    const clock = model.clock;

    // 0. Opening 3-choose-1 blessing picker (Step 1) over the live 3D coral tunnel
    if (cue.step === 'pick_blessing') {
        cmds.push({
            id: 'tut-bless-scrim',
            kind: 'rect',
            x: W * 0.5,
            y: playH * 0.5,
            w: W,
            h: playH,
            fill: '#080c14',
            alpha: 0.36,
            radius: 0,
        });

        let lastCardY1 = 0;
        for (let i = 0; i < TUTORIAL_BLESSINGS.length; i++) {
            const b = TUTORIAL_BLESSINGS[i];
            const card = tutorialBlessingCardHit(i as 0 | 1 | 2, playH, safe);
            lastCardY1 = card.y1;
            const hot = Boolean(hover && hover.x >= card.x0 && hover.x <= card.x1 && hover.y >= card.y0 && hover.y <= card.y1);
            const drawY = hot ? card.cy - 2 : card.cy;
            const rec = Boolean(b.recommended);
            const rimTL = hot ? '#ffd84d' : b.accent;
            const rimBR = hot ? '#5ce6f0' : rec ? '#ffd84d' : '#8a8d96';

            pushCyberPixelPlate(cmds, `tut-bless-card-${i}`, {
                x: card.cx,
                y: drawY,
                w: hot ? card.w + 4 : card.w,
                h: card.h,
                fill: hot ? '#4b4e58' : '#353740',
                rimTL,
                rimBR,
                bezelColor: rec ? '#29473d' : '#434650',
                lipColor: '#1b1d24',
                lipHeight: 5,
                pixel: 3,
                steps: 2,
                shadow: true,
                rivets: true,
                rivetColor: rimTL,
                ledColor: rec ? '#64e3ad' : b.accent,
            });

            if (rec) {
                pushAnimatedCornerReticles(
                    cmds,
                    'tut-bless-reticles',
                    card.cx,
                    drawY,
                    card.w + 10,
                    card.h + 10,
                    '#64f5b8',
                    '#ffd84d',
                    clock,
                    4,
                );
                const bounce = Math.round(Math.abs(Math.sin(clock * 6.2)) * 10);
                pushDynamicPixelArrow(cmds, 'tut-bless-arrow', {
                    tipX: Math.max(44, card.x0 - 12 + bounce),
                    tipY: drawY,
                    dir: 'right',
                    pixel: 4,
                    fill: '#ffd84d',
                    hiColor: '#ffffff',
                    accentColor: '#64f5b8',
                    headRadius: 4,
                    shaftLen: 4,
                    shaftWidth: 1,
                });
            }

            const titleY = drawY - Math.round(card.h * 0.28);
            const stripH = Math.max(24, Math.round(card.h * 0.22));
            const goodY = drawY + Math.round(card.h * 0.02);
            const badY = drawY + Math.round(card.h * 0.29);
            const stripW = Math.max(220, card.w - 150);
            const stripCX = Math.round(card.x0 + 22 + stripW * 0.5);

            cmds.push(
                { id: `tut-bless-name-${i}-sh`, kind: 'text', x: card.x0 + 28, y: titleY + 2, text: b.name, size: 22, bold: true, fill: '#05070c', align: 'left' },
                { id: `tut-bless-name-${i}`, kind: 'text', x: card.x0 + 26, y: titleY, text: b.name, size: 22, bold: true, fill: rec ? '#fff6d6' : '#ffffff', align: 'left' },
            );

            const tagText = rec ? '★ 新手推荐' : `选项 ${i + 1}`;
            const tagCol = rec ? '#7af0bc' : '#91f2f7';
            cmds.push({
                id: `tut-bless-tag-${i}`,
                kind: 'text',
                x: card.x1 - 24,
                y: titleY,
                text: tagText,
                size: 14,
                bold: true,
                fill: tagCol,
                align: 'right',
            });

            cmds.push(
                { id: `tut-bless-gbg-${i}`, kind: 'rect', x: stripCX, y: goodY, w: stripW, h: stripH, fill: '#184237', alpha: 0.90, radius: 0 },
                { id: `tut-bless-gbar-${i}`, kind: 'rect', x: stripCX - stripW * 0.5 + 2, y: goodY, w: 4, h: stripH, fill: '#64e3ad', radius: 0 },
                { id: `tut-bless-good-${i}`, kind: 'text', x: stripCX - stripW * 0.5 + 14, y: goodY, text: `▲ ${b.benefitText}`, size: 16, bold: true, fill: '#7af0bc', align: 'left' },
            );

            cmds.push(
                { id: `tut-bless-bbg-${i}`, kind: 'rect', x: stripCX, y: badY, w: stripW, h: stripH - 2, fill: '#472133', alpha: 0.90, radius: 0 },
                { id: `tut-bless-bbar-${i}`, kind: 'rect', x: stripCX - stripW * 0.5 + 2, y: badY, w: 4, h: stripH - 2, fill: '#ff7094', radius: 0 },
                { id: `tut-bless-bad-${i}`, kind: 'text', x: stripCX - stripW * 0.5 + 14, y: badY, text: `▼ ${b.costText}`, size: 14, bold: true, fill: '#ff8fab', align: 'left' },
            );

            const goX = Math.round(card.x1 - 60);
            const goY = drawY + Math.round(card.h * 0.14);
            pushCyberPixelPlate(cmds, `tut-bless-go-${i}`, {
                x: goX,
                y: goY,
                w: 84,
                h: 40,
                fill: rec || hot ? '#a1701e' : '#344c54',
                rimTL: rec || hot ? '#ffd84d' : b.accent,
                rimBR: '#5ce6f0',
                bezelColor: rec || hot ? '#5c4114' : '#25363d',
                lipColor: '#1b1d24',
                lipHeight: 3,
                pixel: 3,
                steps: 2,
                shadow: false,
            });
            pushShadowText(cmds, `tut-bless-go-txt-${i}`, goX, goY, '选定 ▸', 15, '#ffffff');
        }

        pushShadowText(
            cmds,
            'tut-bless-foot',
            W * 0.5,
            Math.min(playH - safe.bottom - 144, lastCardY1 + 26),
            '正式开局前也会三选一 · 点击卡片或按 1 / 2 / 3 选定',
            14,
            '#91f2f7',
        );
    }

    // 1. Skill spotlight (Step 5: Wave ultimate) — soft dim + corner reticles + dynamic downward arrow
    if (cue.highlightSkill !== null) {
        const sk = skillHitFn(cue.highlightSkill, playH, safe, model.skillCount);
        const pad = 10;
        const hx0 = Math.max(0, Math.round(sk.x0 - pad));
        const hx1 = Math.min(W, Math.round(sk.x1 + pad));
        const hy0 = Math.max(0, Math.round(sk.y0 - pad));
        const hy1 = Math.min(playH, Math.round(sk.y1 + pad));
        const maskAlpha = 0.42;
        if (hy0 > 0) {
            cmds.push({ id: 'tut-sk-mt', kind: 'rect', x: W * 0.5, y: hy0 * 0.5, w: W, h: hy0, fill: '#060910', alpha: maskAlpha, radius: 0 });
        }
        if (hy1 < playH) {
            const bh = playH - hy1;
            cmds.push({ id: 'tut-sk-mb', kind: 'rect', x: W * 0.5, y: hy1 + bh * 0.5, w: W, h: bh, fill: '#060910', alpha: maskAlpha, radius: 0 });
        }
        if (hx0 > 0 && hy1 > hy0) {
            cmds.push({ id: 'tut-sk-ml', kind: 'rect', x: hx0 * 0.5, y: (hy0 + hy1) * 0.5, w: hx0, h: hy1 - hy0, fill: '#060910', alpha: maskAlpha, radius: 0 });
        }
        if (hx1 < W && hy1 > hy0) {
            const rw = W - hx1;
            cmds.push({ id: 'tut-sk-mr', kind: 'rect', x: hx1 + rw * 0.5, y: (hy0 + hy1) * 0.5, w: rw, h: hy1 - hy0, fill: '#060910', alpha: maskAlpha, radius: 0 });
        }

        pushAnimatedCornerReticles(
            cmds,
            'tut-sk-reticles',
            sk.cx,
            sk.cy,
            hx1 - hx0 + 4,
            hy1 - hy0 + 4,
            '#ffd84d',
            '#5ce6f0',
            clock,
            4,
        );

        // Cascading downward energy chevrons + bold bouncing downward pixel arrow pointing right at the orb
        const bounce = Math.round(Math.abs(Math.sin(clock * 6.5)) * 12);
        const tipY = hy0 - 16 + bounce;
        pushFlowingArrowStream(cmds, 'tut-sk-stream', {
            startX: sk.cx,
            startY: hy0 - 134,
            endX: sk.cx,
            endY: hy0 - 94,
            dir: 'down',
            count: 3,
            steps: 3,
            pixel: 4,
            clock,
            baseColor: '#ffd84d',
            litColor: '#ffffff',
            dimColor: '#9e751c',
        });
        pushDynamicPixelArrow(cmds, 'tut-sk-arrow', {
            tipX: sk.cx,
            tipY,
            dir: 'down',
            pixel: 5,
            fill: '#ffd84d',
            hiColor: '#ffffff',
            accentColor: '#5ce6f0',
            headRadius: 4,
            shaftLen: 4,
            shaftWidth: 1,
        });

        const labelX = Math.max(120, Math.min(W - 110, sk.cx - 8));
        pushShadowText(cmds, 'tut-sk-callout-txt', labelX, hy0 - 160, cue.badge || '点大招清屏！', 20, '#ffe566');
    }

    // 2. Dynamic Arrow Guidance on Lanes (Steps 1, 2, 3)
    if (cue.targetLane >= 0) {
        const lx = laneCenterX(cue.targetLane);
        const bobDown = Math.round(Math.abs(Math.sin(clock * 5.8)) * 12);

        if (cue.gestureDir !== 0) {
            if (controlMode === 'gesture') {
                // Horizontal racing chevron stream + leading bouncing pixel arrow toward target lane (non-overlapping)
                const fromX = laneCenterX(model.playerCol);
                const toX = lx;
                const dirSign = toX >= fromX ? 1 : -1;
                const arrowDir: PixelArrowDir = dirSign > 0 ? 'right' : 'left';
                const trackY = Math.round(playH * 0.74);

                const streamStartX = fromX + dirSign * 28;
                const streamEndX = toX - dirSign * 102;
                const spanDist = Math.abs(streamEndX - streamStartX);
                if (spanDist >= 32) {
                    pushFlowingArrowStream(cmds, 'tut-lane-stream', {
                        startX: streamStartX,
                        startY: trackY,
                        endX: streamEndX,
                        endY: trackY,
                        dir: arrowDir,
                        count: spanDist > 260 ? 5 : 3,
                        steps: 3,
                        pixel: 4,
                        clock,
                        baseColor: pal.main,
                        litColor: pal.lit,
                        dimColor: pal.dim,
                    });
                }

                // Bouncing hero horizontal arrow right at the target-lane entry
                const lunge = Math.round(Math.abs(Math.sin(clock * 6.0)) * 16);
                const tipX = Math.round(toX - dirSign * (24 - lunge));
                pushDynamicPixelArrow(cmds, 'tut-move-arrow', {
                    tipX,
                    tipY: trackY,
                    dir: arrowDir,
                    pixel: 5,
                    fill: pal.main,
                    hiColor: '#ffffff',
                    accentColor: pal.accent,
                    headRadius: 4,
                    shaftLen: 4,
                    shaftWidth: 1,
                });
            } else {
                // Buttons mode: bouncing rightward arrow + trailing chevrons pointing at target MovePad button
                const side = cue.gestureDir < 0 ? 'left' : 'right';
                const pad = movePadHit(side, playH, 4, safe);
                pushAnimatedCornerReticles(
                    cmds,
                    'tut-pad-reticles',
                    pad.cx,
                    pad.cy,
                    pad.x1 - pad.x0,
                    pad.y1 - pad.y0,
                    '#ffd84d',
                    pal.main,
                    clock,
                    4,
                );
                const bounceX = Math.round(Math.abs(Math.sin(clock * 6.5)) * 12);
                pushFlowingArrowStream(cmds, 'tut-pad-stream', {
                    startX: pad.x0 - 134,
                    startY: pad.cy,
                    endX: pad.x0 - 82,
                    endY: pad.cy,
                    dir: 'right',
                    count: 3,
                    steps: 3,
                    pixel: 4,
                    clock,
                    baseColor: '#ffd84d',
                    litColor: '#ffffff',
                    dimColor: '#9e751c',
                });
                pushDynamicPixelArrow(cmds, 'tut-move-arrow', {
                    tipX: pad.x0 - 16 + bounceX,
                    tipY: pad.cy,
                    dir: 'right',
                    pixel: 5,
                    fill: '#ffd84d',
                    hiColor: '#ffffff',
                    accentColor: '#5ce6f0',
                    headRadius: 4,
                    shaftLen: 4,
                    shaftWidth: 1,
                });
            }

            // Target-lane vertical downward pointer arrow + steady clean borderless floating tag
            const laneBaseY = Math.round(playH * 0.62);
            const laneTipY = laneBaseY + bobDown;
            pushDynamicPixelArrow(cmds, 'tut-target-arrow', {
                tipX: lx,
                tipY: laneTipY,
                dir: 'down',
                pixel: 4,
                fill: pal.main,
                hiColor: '#ffffff',
                accentColor: pal.accent,
                headRadius: 4,
                shaftLen: 4,
                shaftWidth: 1,
            });
            if (cue.badge) {
                pushShadowText(cmds, 'tut-lane-badge-txt', lx, laneBaseY - 56, cue.badge, 18, pal.main);
            }
        } else {
            // Player is aligned on the right lane! Show sleek forward-flowing upward chevron stream
            const yBot = Math.round(playH * 0.72);
            const yTop = Math.round(playH * 0.56);
            pushFlowingArrowStream(cmds, 'tut-align-stream', {
                startX: lx,
                startY: yBot,
                endX: lx,
                endY: yTop,
                dir: 'up',
                count: 3,
                steps: 3,
                pixel: 4,
                clock,
                baseColor: pal.main,
                litColor: pal.lit,
                dimColor: pal.dim,
            });
            if (cue.badge) {
                pushShadowText(cmds, 'tut-lane-badge-txt', lx, yTop - 28, cue.badge, 17, pal.main);
            }
        }
    }

    // 3. Top-left Skip Tutorial button (compact stepped plaque in empty slot under avatar)
    const skip = tutorialSkipHit(safe);
    const skipHot = Boolean(hover && hover.x >= skip.x0 && hover.x <= skip.x1 && hover.y >= skip.y0 && hover.y <= skip.y1);
    pushCyberPixelPlate(cmds, 'tut-skip-btn', {
        x: skip.cx,
        y: skipHot ? skip.cy - 1 : skip.cy,
        w: skip.w,
        h: skip.h,
        fill: skipHot ? '#4c4f59' : '#2c2e36',
        rimTL: skipHot ? '#f5d882' : '#8a8d96',
        rimBR: '#5ce6f0',
        bezelColor: '#3e4048',
        lipColor: '#191a20',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
        shadow: true,
    });
    pushShadowText(cmds, 'tut-skip-txt', skip.cx, skipHot ? skip.cy - 1 : skip.cy, '跳过 ▸', 15, skipHot ? '#f5d882' : '#e2e4e9');

    // 4. Slim, airy translucent top instruction ribbon (keeps the 3D tunnel wide open)
    const banY = 172 + safe.top;
    const banW = 516;
    const banH = 54;
    const accentCol = cue.waitingAction ? '#ffd84d' : pal.main;
    cmds.push({
        id: 'tut-banner',
        kind: 'rect',
        x: W * 0.5,
        y: banY,
        w: banW,
        h: banH,
        fill: '#141720',
        alpha: 0.78,
        radius: 0,
    });
    cmds.push(
        { id: 'tut-ban-top', kind: 'rect', x: W * 0.5, y: banY - banH * 0.5, w: banW, h: 3, fill: accentCol, alpha: 0.92, radius: 0 },
        { id: 'tut-ban-bot', kind: 'rect', x: W * 0.5, y: banY + banH * 0.5, w: Math.round(banW * 0.72), h: 2, fill: '#5ce6f0', alpha: 0.55, radius: 0 },
    );

    // 5 tiny crisp step progress pips at top-left edge of ribbon
    const dotSub: DrawCommand[] = [];
    const dotX0 = Math.round(W * 0.5 - banW * 0.5 + 18);
    for (let i = 0; i < cue.totalSteps; i++) {
        const done = i < cue.stepIndex - 1;
        const curr = i === cue.stepIndex - 1;
        const dx = dotX0 + i * 12;
        dotSub.push({
            id: `tut-dot-${i}`,
            kind: 'rect',
            x: dx,
            y: banY - 10,
            w: curr ? 9 : 6,
            h: 6,
            fill: curr ? '#ffd84d' : done ? '#64f5b8' : '#4a4e5c',
            radius: 0,
        });
    }
    cmds.push({
        id: 'tut-step-dots',
        kind: 'graphicsBatch',
        fill: `tdots:${cue.stepIndex}:${cue.totalSteps}:${banY}`,
        graphicsCommands: dotSub,
    });

    pushShadowText(cmds, 'tut-ban-title', W * 0.5 + 22, banY - 9, cue.title, 18, '#ffffff');
    pushShadowText(cmds, 'tut-ban-sub', W * 0.5 + 22, banY + 13, cue.sub, 13, '#91f2f7');
}

/**
 * Subtle animated outward chevron arrows flanking the squad during the opening 2.6s of Stage 1.
 */
export function drawOpeningLaneHint(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    playH: number,
    controlMode: ControlMode,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    if (model.tutorialMode || model.phase !== 'playing' || model.stage !== 1 || model.elapsed > 2.6) return;
    const fade = model.elapsed < 1.8 ? 1 : Math.max(0, 1 - (model.elapsed - 1.8) / 0.8);
    if (fade <= 0.04) return;

    const cy = Math.round(playH * 0.75);
    if (controlMode === 'gesture' && fade > 0.25) {
        pushFlowingArrowStream(cmds, 'open-arrow-l', {
            startX: 290,
            startY: cy,
            endX: 196,
            endY: cy,
            dir: 'left',
            count: 2,
            steps: 3,
            pixel: 4,
            clock: model.clock,
            baseColor: '#5ce6f0',
            litColor: '#ffffff',
            dimColor: '#2c7e8c',
        });
        pushFlowingArrowStream(cmds, 'open-arrow-r', {
            startX: 430,
            startY: cy,
            endX: 524,
            endY: cy,
            dir: 'right',
            count: 2,
            steps: 3,
            pixel: 4,
            clock: model.clock,
            baseColor: '#5ce6f0',
            litColor: '#ffffff',
            dimColor: '#2c7e8c',
        });
    }

    const labelY = playH - safe.bottom - 146;
    const label = controlMode === 'buttons'
        ? '右侧按键换道 · 同道满伤开火'
        : '左右滑动 / 点击车道换道';
    pushShadowText(cmds, 'open-lane-txt', W * 0.5, labelY, label, 15, '#e0fdff', fade);
}

/**
 * Draw sleek non-blocking contextual just-in-time micro-tip ribbon during normal combat.
 */
export function drawCombatMicroTip(
    cmds: DrawCommand[],
    tip: ActiveMicroTip | null | undefined,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    if (!tip || tip.timer <= 0) return;
    const u = 1 - tip.timer / Math.max(0.1, tip.maxTimer);
    const fadeIn = Math.min(1, u / 0.12);
    const fadeOut = u > 0.82 ? Math.max(0, (1 - u) / 0.18) : 1;
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.04) return;

    const y = 182 + safe.top;
    const w = 516;
    const h = 38;
    cmds.push({
        id: 'microtip-bg',
        kind: 'rect',
        x: W * 0.5,
        y,
        w,
        h,
        fill: '#141720',
        alpha: alpha * 0.84,
        radius: 0,
    });
    cmds.push(
        { id: 'microtip-bar-l', kind: 'rect', x: W * 0.5 - w * 0.5 + 2, y, w: 5, h, fill: tip.accent, alpha, radius: 0 },
        { id: 'microtip-bar-t', kind: 'rect', x: W * 0.5, y: y - h * 0.5, w, h: 2, fill: tip.accent, alpha: alpha * 0.72, radius: 0 },
    );
    pushShadowText(cmds, 'microtip-txt', W * 0.5 + 6, y, `▸ ${tip.text}`, 16, '#ffffff', alpha);
}
