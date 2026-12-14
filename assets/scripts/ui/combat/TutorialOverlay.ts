/**
 * In-combat beginner tutorial overlay & contextual micro-tips (pure DrawCommand layer).
 * Uses My Heroes 9-slice cards, fantasy ribbons, full black-outlined typography,
 * animated pixel arrows, and sleek corner reticles — zero clunky boxes.
 */
import type { ZombieGateModel } from '../../core/ZombieGateModel';
import {
    TUTORIAL_BLESSINGS,
    buildTutorialCombatCue,
    type ActiveMicroTip,
    type TutorialCombatCue,
} from '../../core/TutorialFlow';
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';
import { UI_THEME } from '../UiTheme';
import {
    pushAnimatedCornerReticles,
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

function pushOutlinedText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
    alpha = 1,
    align: 'left' | 'center' | 'right' = 'center',
    outlineWidth = 2,
) {
    cmds.push({
        id,
        kind: 'text',
        x,
        y,
        text,
        size,
        bold: true,
        fill,
        alpha,
        align,
        outline: UI_THEME.inkBlack,
        outlineWidth,
    });
}

function stepPalette(step: TutorialCombatCue['step']): {
    main: string;
    lit: string;
    dim: string;
    accent: string;
} {
    if (step === 'pick_blessing') {
        return { main: UI_THEME.goodBright, lit: '#ffffff', dim: '#21784d', accent: UI_THEME.brightGold };
    }
    if (step === 'break_crate') {
        return { main: UI_THEME.awakenBright, lit: '#ffffff', dim: '#6d39a8', accent: UI_THEME.brightGold };
    }
    if (step === 'shoot_gate') {
        return { main: UI_THEME.brightGold, lit: '#ffffff', dim: '#9e6b18', accent: UI_THEME.goodBright };
    }
    if (step === 'cast_wave') {
        return { main: UI_THEME.brightGold, lit: '#ffffff', dim: '#9e6b18', accent: UI_THEME.cyan };
    }
    return { main: UI_THEME.goodBright, lit: '#ffffff', dim: '#21784d', accent: UI_THEME.cyan };
}

/**
 * Draw the Stage-0 interactive combat tutorial HUD with animated pixel arrows,
 * lush 9-slice opening blessing cards, and slim translucent twilight instruction ribbon.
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

    // 0. Opening 3-choose-1 blessing picker (Step 1) over the live 3D tunnel
    if (cue.step === 'pick_blessing') {
        cmds.push({
            id: 'tut-bless-scrim',
            kind: 'rect',
            x: W * 0.5,
            y: playH * 0.5,
            w: W,
            h: playH,
            fill: UI_THEME.scrim,
            alpha: 0.42,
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

            if (rec || hot) {
                cmds.push({
                    id: `tut-bless-glow-${i}`,
                    kind: 'image',
                    asset: 'ui-glow-radial',
                    x: card.cx,
                    y: drawY,
                    w: card.w + 48,
                    h: card.h + 36,
                    tint: rec ? UI_THEME.goodBorder : UI_THEME.brightGold,
                    alpha: hot ? 0.28 : 0.18,
                });
            }

            cmds.push({
                id: `tut-bless-card-${i}`,
                kind: 'image',
                asset: rec ? 'ui-panel-card-good' : hot ? 'ui-panel-card-active' : 'ui-panel-card',
                x: card.cx,
                y: drawY,
                w: hot ? card.w + 4 : card.w,
                h: card.h,
            });

            if (rec) {
                pushAnimatedCornerReticles(
                    cmds,
                    'tut-bless-reticles',
                    card.cx,
                    drawY,
                    card.w + 10,
                    card.h + 10,
                    UI_THEME.goodBright,
                    UI_THEME.brightGold,
                    clock,
                    4,
                );
                const bounce = Math.round(Math.abs(Math.sin(clock * 6.2)) * 10);
                pushDynamicPixelArrow(cmds, 'tut-bless-arrow', {
                    tipX: Math.max(44, card.x0 - 12 + bounce),
                    tipY: drawY,
                    dir: 'right',
                    pixel: 4,
                    fill: UI_THEME.brightGold,
                    hiColor: '#ffffff',
                    accentColor: UI_THEME.goodBright,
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

            pushOutlinedText(cmds, `tut-bless-name-${i}`, card.x0 + 26, titleY, b.name, 22, rec ? UI_THEME.ctaHi : UI_THEME.ink, 1, 'left', 3);

            const tagText = rec ? '★ 新手推荐' : `选项 ${i + 1}`;
            const tagCol = rec ? UI_THEME.goodBright : UI_THEME.cyanBright;
            pushOutlinedText(cmds, `tut-bless-tag-${i}`, card.x1 - 24, titleY, tagText, 14, tagCol, 1, 'right', 2);

            cmds.push(
                { id: `tut-bless-gbg-${i}`, kind: 'rect', x: stripCX, y: goodY, w: stripW, h: stripH, fill: '#123d2d', alpha: 0.90, radius: 6 },
                { id: `tut-bless-good-${i}`, kind: 'text', x: stripCX - stripW * 0.5 + 12, y: goodY, text: `▲ ${b.benefitText}`, size: 16, bold: true, fill: UI_THEME.goodBright, align: 'left', outline: UI_THEME.inkBlack, outlineWidth: 2 },
            );

            cmds.push(
                { id: `tut-bless-bbg-${i}`, kind: 'rect', x: stripCX, y: badY, w: stripW, h: stripH - 2, fill: '#471828', alpha: 0.90, radius: 6 },
                { id: `tut-bless-bad-${i}`, kind: 'text', x: stripCX - stripW * 0.5 + 12, y: badY, text: `▼ ${b.costText}`, size: 14, bold: true, fill: UI_THEME.badBright, align: 'left', outline: UI_THEME.inkBlack, outlineWidth: 2 },
            );

            const goX = Math.round(card.x1 - 60);
            const goY = drawY + Math.round(card.h * 0.14);
            cmds.push({
                id: `tut-bless-go-${i}`,
                kind: 'image',
                asset: rec || hot ? 'ui-btn-cta' : 'ui-btn-blue',
                x: goX,
                y: goY,
                w: 84,
                h: 42,
            });
            pushOutlinedText(cmds, `tut-bless-go-txt-${i}`, goX, goY - 1, '选定 ▸', 15, UI_THEME.ink, 1, 'center', 2);
        }

        pushOutlinedText(
            cmds,
            'tut-bless-foot',
            W * 0.5,
            Math.min(playH - safe.bottom - 144, lastCardY1 + 26),
            '正式开局前也会三选一 · 点击卡片或按 1 / 2 / 3 选定',
            14,
            UI_THEME.cyanBright,
            1,
            'center',
            2,
        );
    }

    // 1. Skill spotlight (Step 5: Wave ultimate)
    if (cue.highlightSkill !== null) {
        const sk = skillHitFn(cue.highlightSkill, playH, safe, model.skillCount);
        const pad = 10;
        const hx0 = Math.max(0, Math.round(sk.x0 - pad));
        const hx1 = Math.min(W, Math.round(sk.x1 + pad));
        const hy0 = Math.max(0, Math.round(sk.y0 - pad));
        const hy1 = Math.min(playH, Math.round(sk.y1 + pad));
        const maskAlpha = 0.44;
        if (hy0 > 0) {
            cmds.push({ id: 'tut-sk-mt', kind: 'rect', x: W * 0.5, y: hy0 * 0.5, w: W, h: hy0, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
        }
        if (hy1 < playH) {
            const bh = playH - hy1;
            cmds.push({ id: 'tut-sk-mb', kind: 'rect', x: W * 0.5, y: hy1 + bh * 0.5, w: W, h: bh, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
        }
        if (hx0 > 0 && hy1 > hy0) {
            cmds.push({ id: 'tut-sk-ml', kind: 'rect', x: hx0 * 0.5, y: (hy0 + hy1) * 0.5, w: hx0, h: hy1 - hy0, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
        }
        if (hx1 < W && hy1 > hy0) {
            const rw = W - hx1;
            cmds.push({ id: 'tut-sk-mr', kind: 'rect', x: hx1 + rw * 0.5, y: (hy0 + hy1) * 0.5, w: rw, h: hy1 - hy0, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
        }

        pushAnimatedCornerReticles(
            cmds,
            'tut-sk-reticles',
            sk.cx,
            sk.cy,
            hx1 - hx0 + 4,
            hy1 - hy0 + 4,
            UI_THEME.brightGold,
            UI_THEME.cyan,
            clock,
            4,
        );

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
            baseColor: UI_THEME.brightGold,
            litColor: '#ffffff',
            dimColor: '#9e6b18',
        });
        pushDynamicPixelArrow(cmds, 'tut-sk-arrow', {
            tipX: sk.cx,
            tipY,
            dir: 'down',
            pixel: 5,
            fill: UI_THEME.brightGold,
            hiColor: '#ffffff',
            accentColor: UI_THEME.cyan,
            headRadius: 4,
            shaftLen: 4,
            shaftWidth: 1,
        });

        const labelX = Math.max(120, Math.min(W - 110, sk.cx - 8));
        pushOutlinedText(cmds, 'tut-sk-callout-txt', labelX, hy0 - 160, cue.badge || '点大招清屏！', 20, UI_THEME.brightGold, 1, 'center', 3);
    }

    // 2. Dynamic Arrow Guidance on Lanes (Steps 1, 2, 3)
    if (cue.targetLane >= 0) {
        const lx = laneCenterX(cue.targetLane);
        const bobDown = Math.round(Math.abs(Math.sin(clock * 5.8)) * 12);

        if (cue.gestureDir !== 0) {
            if (controlMode === 'gesture') {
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
                const side = cue.gestureDir < 0 ? 'left' : 'right';
                const pad = movePadHit(side, playH, 4, safe);
                pushAnimatedCornerReticles(
                    cmds,
                    'tut-pad-reticles',
                    pad.cx,
                    pad.cy,
                    pad.x1 - pad.x0,
                    pad.y1 - pad.y0,
                    UI_THEME.brightGold,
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
                    baseColor: UI_THEME.brightGold,
                    litColor: '#ffffff',
                    dimColor: '#9e6b18',
                });
                pushDynamicPixelArrow(cmds, 'tut-move-arrow', {
                    tipX: pad.x0 - 16 + bounceX,
                    tipY: pad.cy,
                    dir: 'right',
                    pixel: 5,
                    fill: UI_THEME.brightGold,
                    hiColor: '#ffffff',
                    accentColor: UI_THEME.cyan,
                    headRadius: 4,
                    shaftLen: 4,
                    shaftWidth: 1,
                });
            }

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
                pushOutlinedText(cmds, 'tut-lane-badge-txt', lx, laneBaseY - 56, cue.badge, 18, pal.main, 1, 'center', 3);
            }
        } else {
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
                pushOutlinedText(cmds, 'tut-lane-badge-txt', lx, yTop - 28, cue.badge, 17, pal.main, 1, 'center', 3);
            }
        }
    }

    // 3. Top-left Skip Tutorial pill button (sleek capsule instead of chunky block)
    const skip = tutorialSkipHit(safe);
    const skipHot = Boolean(hover && hover.x >= skip.x0 && hover.x <= skip.x1 && hover.y >= skip.y0 && hover.y <= skip.y1);
    cmds.push({
        id: 'tut-skip-btn',
        kind: 'image',
        asset: skipHot ? 'ui-pill-gold' : 'ui-pill',
        x: skip.cx,
        y: skipHot ? skip.cy - 1 : skip.cy,
        w: skip.w,
        h: skip.h,
    });
    pushOutlinedText(cmds, 'tut-skip-txt', skip.cx, skipHot ? skip.cy - 1 : skip.cy, '跳过 ▸', 15, skipHot ? UI_THEME.brightGold : UI_THEME.cream, 1, 'center', 2);

    // 4. Sleek translucent twilight pill instruction ribbon (keeps the 3D tunnel wide open)
    const banY = 172 + safe.top;
    const banW = 524;
    const banH = 54;
    cmds.push({
        id: 'tut-banner',
        kind: 'image',
        asset: cue.waitingAction ? 'ui-pill-gold' : 'ui-pill-cyan',
        x: W * 0.5,
        y: banY,
        w: banW,
        h: banH,
        alpha: 0.92,
    });

    // 5 crisp step progress dots at left of ribbon
    const dotSub: DrawCommand[] = [];
    const dotX0 = Math.round(W * 0.5 - banW * 0.5 + 24);
    for (let i = 0; i < cue.totalSteps; i++) {
        const done = i < cue.stepIndex - 1;
        const curr = i === cue.stepIndex - 1;
        const dx = dotX0 + i * 12;
        dotSub.push({
            id: `tut-dot-${i}`,
            kind: 'ellipse',
            x: dx,
            y: banY - 10,
            w: curr ? 9 : 6,
            h: curr ? 9 : 6,
            fill: curr ? UI_THEME.brightGold : done ? UI_THEME.goodBright : UI_THEME.steel,
        });
    }
    cmds.push({
        id: 'tut-step-dots',
        kind: 'graphicsBatch',
        fill: `tdots:${cue.stepIndex}:${cue.totalSteps}:${banY}`,
        graphicsCommands: dotSub,
    });

    pushOutlinedText(cmds, 'tut-ban-title', W * 0.5 + 22, banY - 9, cue.title, 18, UI_THEME.ink, 1, 'center', 2);
    pushOutlinedText(cmds, 'tut-ban-sub', W * 0.5 + 22, banY + 13, cue.sub, 13, UI_THEME.cyanBright, 1, 'center', 2);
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
            baseColor: UI_THEME.cyan,
            litColor: '#ffffff',
            dimColor: UI_THEME.cyanDim,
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
            baseColor: UI_THEME.cyan,
            litColor: '#ffffff',
            dimColor: UI_THEME.cyanDim,
        });
    }

    const labelY = Math.min(playH - safe.bottom - 180, cy - 36);
    const label = controlMode === 'buttons'
        ? '右侧按键换道 · 同道满伤开火'
        : '左右滑动 / 点击车道换道';
    pushOutlinedText(cmds, 'open-lane-txt', W * 0.5, labelY, label, 15, UI_THEME.cyanBright, fade, 'center', 2.5);
}

/**
 * Draw sleek non-blocking contextual just-in-time micro-tip pill during normal combat.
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
        kind: 'image',
        asset: 'ui-pill-gold',
        x: W * 0.5,
        y,
        w,
        h,
        alpha: alpha * 0.90,
    });
    pushOutlinedText(cmds, 'microtip-txt', W * 0.5, y, `✦ ${tip.text}`, 16, UI_THEME.ink, alpha, 'center', 2);
}
