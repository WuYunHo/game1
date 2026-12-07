/**
 * Out-of-match post-tutorial guide overlay (pure DrawCommand + hit filtering).
 * Uses dynamic bouncing pixel arrows + flowing energy chevrons + sleek corner reticles
 * instead of heavy dark modal boxes.
 */
import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';
import {
    pushAnimatedCornerReticles,
    pushCyberPixelPlate,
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

const GUIDE_SPECS: Record<Exclude<MetaGuideStep, null>, GuideSpec> = {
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
    'start-stage1': {
        targetHitId: 'start-flow',
        title: '点「开始战斗」挑战正式第 1 关！',
        sub: '过门涨人 · 破箱换枪 · 射门升绿',
    },
};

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

    // 1. Soft, breathable dark scrim around target (lighter so underlying UI stays clear)
    const maskAlpha = 0.46;
    if (hy0 > 0) {
        cmds.push({ id: 'mguide-mt', kind: 'rect', x: W * 0.5, y: hy0 * 0.5, w: W, h: hy0, fill: '#080a10', alpha: maskAlpha, radius: 0 });
    }
    if (hy1 < h) {
        const bh = h - hy1;
        cmds.push({ id: 'mguide-mb', kind: 'rect', x: W * 0.5, y: hy1 + bh * 0.5, w: W, h: bh, fill: '#080a10', alpha: maskAlpha, radius: 0 });
    }
    if (hx0 > 0 && hy1 > hy0) {
        cmds.push({ id: 'mguide-ml', kind: 'rect', x: hx0 * 0.5, y: (hy0 + hy1) * 0.5, w: hx0, h: hy1 - hy0, fill: '#080a10', alpha: maskAlpha, radius: 0 });
    }
    if (hx1 < W && hy1 > hy0) {
        const rw = W - hx1;
        cmds.push({ id: 'mguide-mr', kind: 'rect', x: hx1 + rw * 0.5, y: (hy0 + hy1) * 0.5, w: rw, h: hy1 - hy0, fill: '#080a10', alpha: maskAlpha, radius: 0 });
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
        baseColor: CYBER.gold,
        litColor: '#ffffff',
        dimColor: '#9e751c',
    });

    pushDynamicPixelArrow(cmds, 'mguide-arrow', {
        tipX: arrowX,
        tipY,
        dir: arrowDir,
        pixel: 5,
        fill: '#ffd84d',
        hiColor: '#ffffff',
        accentColor: CYBER.cyan,
        headRadius: 4,
        shaftLen: 4,
        shaftWidth: 1,
    });

    // 4. Slim, airy translucent instruction ribbon behind the arrow tail
    const boxW = 504;
    const boxH = 60;
    const rawBoxY = placeBelow ? hy1 + 178 : hy0 - 178;
    const boxY = Math.max(safe.top + 168, Math.min(h - safe.bottom - 136, rawBoxY));
    cmds.push({
        id: 'mguide-ribbon',
        kind: 'rect',
        x: W * 0.5,
        y: boxY,
        w: boxW,
        h: boxH,
        fill: '#141720',
        alpha: 0.86,
        radius: 0,
    });
    cmds.push(
        { id: 'mguide-rib-t', kind: 'rect', x: W * 0.5, y: boxY - boxH * 0.5, w: boxW, h: 3, fill: CYBER.gold, radius: 0 },
        { id: 'mguide-rib-b', kind: 'rect', x: W * 0.5, y: boxY + boxH * 0.5, w: Math.round(boxW * 0.7), h: 2, fill: CYBER.cyan, alpha: 0.72, radius: 0 },
    );
    shadowText(cmds, 'mguide-title', W * 0.5, boxY - 11, spec.title, 19, CYBER.gold);
    text(cmds, 'mguide-sub', W * 0.5, boxY + 15, spec.sub, 14, COLORS.cyanBright);

    // 5. Top-right Skip Meta Guide button (always clear of target)
    const skipW = 126;
    const skipH = 38;
    const skipX = W - safe.right - skipW * 0.5 - 24;
    const skipY = safe.top + 116;
    const skipHot = isHot(hover, skipX, skipY, skipW, skipH);
    pushCyberPixelPlate(cmds, 'mguide-skip', {
        x: skipX,
        y: skipHot ? skipY - 1 : skipY,
        w: skipW,
        h: skipH,
        fill: skipHot ? COLORS.btnHover : '#30323a',
        rimTL: skipHot ? CYBER.gold : CYBER.tick,
        rimBR: CYBER.cyanMid,
        bezelColor: '#42444c',
        lipColor: '#1a1b21',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
        shadow: true,
    });
    shadowText(cmds, 'mguide-skip-txt', skipX, skipHot ? skipY - 1 : skipY, '跳过引导 ▸', 14, skipHot ? CYBER.gold : COLORS.cream);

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
