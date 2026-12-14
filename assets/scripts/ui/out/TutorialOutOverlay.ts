/**
 * Out-of-match post-tutorial guide overlay (pure DrawCommand + hit filtering).
 * Uses dynamic bouncing pixel arrows + flowing energy chevrons + sleek corner reticles
 * instead of heavy dark modal boxes.
 */
import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';
import { UI_THEME } from '../UiTheme';
import {
    pushAnimatedCornerReticles,
    pushDynamicPixelArrow,
    pushFlowingArrowStream,
    type PixelArrowDir,
} from '../CyberPixelPrimitives';
import type { MetaGuideStep, OutOfMatchHit } from './OutOfMatchTypes';
import { COLORS, CYBER, isHot, shadowText, text } from './OutOfMatchWidgets';

const W = 720;

type GuideSpec = {
    targetHitId: string;
    title: string;
    sub: string;
};

type SpotlightStep = Exclude<MetaGuideStep, null | 'settings-inspect'>;

const GUIDE_SPECS: Record<SpotlightStep, GuideSpec> = {
    'talent-upgrade': {
        targetHitId: 'upgrade-talent-squad_start',
        title: '点「开局增援」永久多 1 条鱼起步',
        sub: '消耗 35 米饭 · 之后每局自动生效',
    },
    'go-lobby': {
        targetHitId: 'lobby',
        title: '强化成功！点「大厅」准备出战',
        sub: '攒够 VISA核心 可在「武器」解锁新枪',
    },
    'open-settings': {
        targetHitId: 'settings',
        title: '点右上角「设置」调手感与画质',
        sub: '可切手势 / 按键操作、调像素画质或重温教程',
    },
    'start-stage1': {
        targetHitId: 'start-flow',
        title: '准备就绪！点「开始战斗」挑战第 1 关',
        sub: '开局三选一 · 过门涨人 · 破箱换枪 · 射门升绿',
    },
};

/**
 * Lightweight, non-intrusive guidance over the open Settings modal:
 * highlights the 3 player-facing rows (Quality / Control Mode / Replay Tutorial),
 * lets the player freely try toggling Quality or Control Mode, and offers a single tap to continue.
 */
function drawSettingsInspectGuide(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    h: number,
    clock: number,
    safe: Readonly<SafeAreaInsets>,
) {
    const qualityHit = hits.find(ht => ht.id === 'setting-quality');
    const controlHit = hits.find(ht => ht.id === 'setting-0');
    const tutorialHit = hits.find(ht => ht.id === 'setting-tutorial');
    const resetHit = hits.find(ht => ht.id === 'setting-reset');
    const devHit = hits.find(ht => ht.id === 'setting-dev-debug');
    const closeHit = hits.find(ht => ht.id === 'settings-close');
    const maskT = hits.find(ht => ht.id === 'settings-close-mask-t');
    const maskB = hits.find(ht => ht.id === 'settings-close-mask-b');

    const modalY0 = maskT ? maskT.y1 + 2 : closeHit ? closeHit.y0 - 6 : Math.round(h * 0.5 - 302);
    const modalY1 = maskB ? maskB.y0 - 2 : devHit ? devHit.y1 + 78 : Math.round(h * 0.5 + 302);

    // 1. Gently highlight the 3 core player settings (Quality / Control Mode / Tutorial) with breathing reticles
    if (qualityHit && (tutorialHit || controlHit)) {
        const lastFocus = tutorialHit ?? controlHit!;
        const fx0 = Math.min(qualityHit.x0, lastFocus.x0) - 4;
        const fx1 = Math.max(qualityHit.x1, lastFocus.x1) + 4;
        const fy0 = qualityHit.y0 - 4;
        const fy1 = lastFocus.y1 + 4;
        pushAnimatedCornerReticles(
            cmds,
            'mguide-reticles',
            Math.round((fx0 + fx1) * 0.5),
            Math.round((fy0 + fy1) * 0.5),
            Math.round(fx1 - fx0),
            Math.round(fy1 - fy0),
            CYBER.gold,
            CYBER.cyan,
            clock,
            4,
        );
    }

    // 2. Softly veil Reset & Dev Debug rows so new players stay focused and can't accidentally wipe progress
    if (resetHit && devHit) {
        const dx0 = Math.min(resetHit.x0, devHit.x0);
        const dx1 = Math.max(resetHit.x1, devHit.x1);
        const dy0 = resetHit.y0;
        const dy1 = devHit.y1;
        cmds.push({
            id: 'mguide-set-veil',
            kind: 'rect',
            x: Math.round((dx0 + dx1) * 0.5),
            y: Math.round((dy0 + dy1) * 0.5),
            w: Math.round(dx1 - dx0),
            h: Math.round(dy1 - dy0),
            fill: UI_THEME.scrim,
            alpha: 0.52,
            radius: 8,
        });
    }

    // 3. Slim top instruction capsule ribbon cleanly above the Settings modal
    const boxW = Math.min(600, W - safe.left - safe.right - 24);
    const boxH = 60;
    const rawRibY = modalY0 - 46;
    const boxY = Math.max(safe.top + 36, Math.min(modalY0 - 38, rawRibY));
    cmds.push({
        id: 'mguide-ribbon',
        kind: 'image',
        asset: 'ui-pill-gold',
        x: W * 0.5,
        y: boxY,
        w: boxW,
        h: boxH,
        alpha: 0.96,
    });
    shadowText(cmds, 'mguide-title', W * 0.5, boxY - 11, '画质 / 操作模式 / 重温教程 都在这里', 18, UI_THEME.brightGold);
    text(cmds, 'mguide-sub', W * 0.5, boxY + 14, '可点下方按需试用 · 调好后点「继续」即可开战', 13, UI_THEME.cyanBright);

    // 4. Clean single-row CTA + Skip cleanly below the modal (zero overlap with modal hits)
    const btnH = 50;
    const minBtnY = modalY1 + Math.ceil(btnH * 0.5) + 14;
    const maxBtnY = h - safe.bottom - Math.ceil(btnH * 0.5) - 10;
    const btnY = minBtnY <= maxBtnY
        ? Math.min(maxBtnY, Math.max(minBtnY, modalY1 + 44))
        : Math.round(h - safe.bottom - Math.ceil(btnH * 0.5) - 6);

    const doneW = 310;
    const skipW = 152;
    const gap = 18;
    const rowHalf = Math.round((doneW + gap + skipW) * 0.5);
    const doneX = Math.round(W * 0.5 - rowHalf + doneW * 0.5);
    const skipX = Math.round(W * 0.5 + rowHalf - skipW * 0.5);

    const doneHot = isHot(hover, doneX, btnY, doneW, btnH);
    cmds.push({
        id: 'mguide-set-done',
        kind: 'image',
        asset: doneHot ? 'ui-btn-cta-hot' : 'ui-btn-cta',
        x: doneX,
        y: doneHot ? btnY - 1 : btnY,
        w: doneHot ? doneW + 4 : doneW,
        h: btnH,
    });
    shadowText(cmds, 'mguide-set-done-txt', doneX, doneHot ? btnY - 1 : btnY, '知道了 · 继续 ▸', 19, COLORS.ink);

    const skipHot = isHot(hover, skipX, btnY, skipW, btnH);
    cmds.push({
        id: 'mguide-skip',
        kind: 'image',
        asset: skipHot ? 'ui-btn-blue-hot' : 'ui-btn-blue',
        x: skipX,
        y: skipHot ? btnY - 1 : btnY,
        w: skipW,
        h: btnH,
    });
    shadowText(cmds, 'mguide-skip-txt', skipX, skipHot ? btnY - 1 : btnY, '跳过引导 ▸', 15, skipHot ? UI_THEME.brightGold : COLORS.cream);

    // Subtle bouncing arrow pointing right at the Continue button
    const bounce = Math.round(Math.abs(Math.sin(clock * 6.2)) * 10);
    pushDynamicPixelArrow(cmds, 'mguide-arrow', {
        tipX: Math.max(40, doneX - doneW * 0.5 - 12 + bounce),
        tipY: btnY,
        dir: 'right',
        pixel: 4,
        fill: UI_THEME.brightGold,
        hiColor: '#ffffff',
        accentColor: UI_THEME.cyan,
        headRadius: 4,
        shaftLen: 4,
        shaftWidth: 1,
    });

    const keep: OutOfMatchHit[] = [];
    if (qualityHit) keep.push({ ...qualityHit });
    if (controlHit) keep.push({ ...controlHit });
    if (closeHit) keep.push({ ...closeHit });
    keep.push(
        {
            id: 'settings-guide-done',
            x0: doneX - doneW * 0.5 - 2,
            x1: doneX + doneW * 0.5 + 2,
            y0: btnY - btnH * 0.5 - 2,
            y1: btnY + btnH * 0.5 + 2,
        },
        {
            id: 'tutorial-skip-meta',
            x0: skipX - skipW * 0.5 - 2,
            x1: skipX + skipW * 0.5 + 2,
            y0: btnY - btnH * 0.5 - 2,
            y1: btnY + btnH * 0.5 + 2,
        },
    );
    hits.length = 0;
    for (const item of keep) hits.push(item);
}

/**
 * Overlay a light cutout scrim + animated corner reticles + dynamic bouncing pixel arrow
 * pointing directly at the active tutorial target, restricting hits to `[target, 'tutorial-skip-meta']`.
 */
export function drawMetaTutorialSpotlight(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    step: MetaGuideStep,
    h: number,
    clock = 0,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    if (!step) return;
    if (step === 'settings-inspect') {
        drawSettingsInspectGuide(cmds, hits, hover, h, clock, safe);
        return;
    }
    const spec = GUIDE_SPECS[step];
    const target = hits.find(ht => ht.id === spec.targetHitId);
    if (!target) return;

    const pad = 6;
    const hx0 = Math.max(0, Math.round(target.x0 - pad));
    const hx1 = Math.min(W, Math.round(target.x1 + pad));
    const hy0 = Math.max(0, Math.round(target.y0 - pad));
    const hy1 = Math.min(h, Math.round(target.y1 + pad));
    const tcx = Math.round((hx0 + hx1) * 0.5);
    const tcy = Math.round((hy0 + hy1) * 0.5);
    const tw = hx1 - hx0;
    const th = hy1 - hy0;

    // 1. Soft twilight scrim around target
    const maskAlpha = 0.50;
    if (hy0 > 0) {
        cmds.push({ id: 'mguide-mt', kind: 'rect', x: W * 0.5, y: hy0 * 0.5, w: W, h: hy0, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
    }
    if (hy1 < h) {
        const bh = h - hy1;
        cmds.push({ id: 'mguide-mb', kind: 'rect', x: W * 0.5, y: hy1 + bh * 0.5, w: W, h: bh, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
    }
    if (hx0 > 0 && hy1 > hy0) {
        cmds.push({ id: 'mguide-ml', kind: 'rect', x: hx0 * 0.5, y: (hy0 + hy1) * 0.5, w: hx0, h: hy1 - hy0, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
    }
    if (hx1 < W && hy1 > hy0) {
        const rw = W - hx1;
        cmds.push({ id: 'mguide-mr', kind: 'rect', x: hx1 + rw * 0.5, y: (hy0 + hy1) * 0.5, w: rw, h: hy1 - hy0, fill: UI_THEME.scrim, alpha: maskAlpha, radius: 0 });
    }

    // 2. Animated pixel corner reticles breathing around the target
    pushAnimatedCornerReticles(cmds, 'mguide-reticles', tcx, tcy, tw + 4, th + 4, CYBER.gold, CYBER.cyan, clock, 4);

    // 3. Dynamic bouncing pixel arrow + trailing chevron stream pointing straight at the target
    const placeBelow = tcy < h * 0.52;
    const arrowDir: PixelArrowDir = placeBelow ? 'up' : 'down';
    const arrowX = Math.max(36, Math.min(W - 36, tcx));
    const bounce = Math.round(Math.abs(Math.sin(clock * 6.5)) * 12);
    const tipY = placeBelow ? hy1 + 8 + bounce : hy0 - 8 - bounce;

    pushFlowingArrowStream(cmds, 'mguide-stream', {
        startX: arrowX,
        startY: placeBelow ? hy1 + 118 : hy0 - 118,
        endX: arrowX,
        endY: placeBelow ? hy1 + 86 : hy0 - 86,
        dir: arrowDir,
        count: 3,
        steps: 3,
        pixel: 4,
        clock,
        baseColor: UI_THEME.brightGold,
        litColor: '#ffffff',
        dimColor: UI_THEME.goldMid,
    });

    pushDynamicPixelArrow(cmds, 'mguide-arrow', {
        tipX: arrowX,
        tipY,
        dir: arrowDir,
        pixel: 5,
        fill: UI_THEME.brightGold,
        hiColor: '#ffffff',
        accentColor: UI_THEME.cyan,
        headRadius: 4,
        shaftLen: 4,
        shaftWidth: 1,
    });

    // 4. Sleek translucent capsule instruction ribbon behind the arrow tail
    const boxW = 504;
    const boxH = 62;
    const rawBoxY = placeBelow ? hy1 + 198 : hy0 - 178;
    const boxY = Math.max(safe.top + 168, Math.min(h - safe.bottom - 136, rawBoxY));
    cmds.push({
        id: 'mguide-ribbon',
        kind: 'image',
        asset: 'ui-pill-gold',
        x: W * 0.5,
        y: boxY,
        w: boxW,
        h: boxH,
        alpha: 0.95,
    });
    shadowText(cmds, 'mguide-title', W * 0.5, boxY - 11, spec.title, 19, UI_THEME.brightGold);
    text(cmds, 'mguide-sub', W * 0.5, boxY + 15, spec.sub, 14, UI_THEME.cyanBright);

    // 5. Skip Meta Guide button — automatically shifts to top-left when target is in top-right (e.g. Settings)
    const skipW = 126;
    const skipH = 38;
    const targetInTopRight = tcx > W * 0.55 && tcy < safe.top + 220;
    const skipX = targetInTopRight
        ? safe.left + skipW * 0.5 + 24
        : W - safe.right - skipW * 0.5 - 24;
    const skipY = safe.top + 116;
    const skipHot = isHot(hover, skipX, skipY, skipW, skipH);
    cmds.push({
        id: 'mguide-skip',
        kind: 'image',
        asset: skipHot ? 'ui-btn-blue-hot' : 'ui-pill',
        x: skipX,
        y: skipHot ? skipY - 1 : skipY,
        w: skipW,
        h: skipH,
        alpha: 0.94,
    });
    shadowText(cmds, 'mguide-skip-txt', skipX, skipHot ? skipY - 1 : skipY, '跳过引导 ▸', 14, skipHot ? UI_THEME.brightGold : COLORS.cream);

    const skipHit: OutOfMatchHit = {
        id: 'tutorial-skip-meta',
        x0: skipX - skipW * 0.5 - 2,
        x1: skipX + skipW * 0.5 + 2,
        y0: skipY - skipH * 0.5 - 2,
        y1: skipY + skipH * 0.5 + 2,
    };

    hits.length = 0;
    hits.push({ ...target });
    const overlapsTarget = !(skipHit.x1 <= target.x0 || skipHit.x0 >= target.x1 || skipHit.y1 <= target.y0 || skipHit.y0 >= target.y1);
    if (!overlapsTarget) {
        hits.push(skipHit);
    }
}
