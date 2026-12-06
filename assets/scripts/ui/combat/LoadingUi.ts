/**
 * Boot loading screen — My Heroes pixel-dungeon twilight cover chrome + corner soul-flames + glowing energy bar.
 */
import type { DrawCommand } from './ZombieGatePresentation';
import { PX_OUTLINE, pushCyberPixelPlate } from '../CyberPixelPrimitives';

export const LOAD_UI = Object.freeze({
    bannerW: 656,
    bannerH: 368,
    barW: 520,
    barH: 28,
    barShellH: 42,
    /** Match engine splash poster (~35% bar) so the handoff looks continuous. */
    startProgress: 0.35,
    minMs: 900,
});

export type LoadingViewState = {
    /** 0..1 displayed fill (already eased). */
    progress: number;
    /** True once banner sprite is available. */
    bannerReady: boolean;
};

function pushLoadPlaque(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    border = '#5ce6f0',
    counter = '#f5d882',
) {
    pushCyberPixelPlate(cmds, `${id}-frame`, {
        x,
        y,
        w,
        h,
        fill,
        rimTL: border,
        rimBR: counter,
        bezelColor: '#4a4c54',
        lipColor: '#202126',
        lipHeight: 5,
        pixel: 4,
        steps: Math.min(w, h) >= 80 ? 4 : 2,
        shadow: true,
        laserColor: border,
    });
}

function pushLoadSoulFlame(cmds: DrawCommand[], id: string, cx: number, cy: number) {
    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `ldc:${Math.round(cx)}:${Math.round(cy)}`,
        graphicsCommands: [
            { id: `${id}-0`, kind: 'rect', x: cx, y: cy, w: 6, h: 6, fill: '#00f0ff', radius: 0 },
            { id: `${id}-1`, kind: 'rect', x: cx + 8, y: cy, w: 4, h: 4, fill: '#ff2a6d', radius: 0 },
        ],
    });
}

/** Full-screen boot UI in top-left compose coords (Cyberpunk × Gilded Obsidian terminal cover). */
export function composeLoadingScreen(
    playW: number,
    playH: number,
    state: LoadingViewState,
): DrawCommand[] {
    const cmds: DrawCommand[] = [];
    const cx = playW * 0.5;
    const p = Math.max(0, Math.min(1, state.progress));
    const pct = Math.round(p * 100);

    cmds.push({
        id: 'loadBg', kind: 'rect',
        x: cx, y: playH * 0.5, w: playW, h: playH, fill: '#2c2d32', radius: 0,
    });
    cmds.push({
        id: 'loadAuraOuter', kind: 'rect',
        x: cx, y: Math.round(playH * 0.34), w: 660, h: 420, fill: '#ffffff', alpha: 0.05, radius: 0,
    });
    cmds.push({
        id: 'loadAuraInner', kind: 'rect',
        x: cx, y: Math.round(playH * 0.36), w: 420, h: 260, fill: '#f5d882', alpha: 0.06, radius: 0,
    });
    cmds.push({
        id: 'loadBandTop', kind: 'rect',
        x: cx, y: 42, w: playW, h: 84, fill: '#36373d', radius: 0,
    });
    cmds.push({
        id: 'loadBandTopRail', kind: 'rect',
        x: cx, y: 84, w: playW, h: 4, fill: '#5ce6f0', alpha: 0.72, radius: 0,
    });
    cmds.push({
        id: 'loadBandBot', kind: 'rect',
        x: cx, y: playH - 48, w: playW, h: 96, fill: '#36373d', radius: 0,
    });
    cmds.push({
        id: 'loadBandBotRail', kind: 'rect',
        x: cx, y: playH - 96, w: playW, h: 4, fill: '#f5d882', alpha: 0.68, radius: 0,
    });

    const titleY = Math.round(playH * 0.13);
    cmds.push({
        id: 'loadTitleSh', kind: 'text',
        x: cx + 3, y: titleY + 2,
        text: '肥鱼大冒险', size: 46, bold: true, fill: '#00c8d9', alpha: 0.45,
    });
    cmds.push({
        id: 'loadTitle', kind: 'text',
        x: cx, y: titleY,
        text: '肥鱼大冒险', size: 46, bold: true, fill: '#f5d27a',
    });
    cmds.push({
        id: 'loadSub', kind: 'text',
        x: cx, y: titleY + 42,
        text: 'DEEPSEA // 向僵尸开炮', size: 17, bold: true, fill: '#6ef2ec',
    });

    const bannerY = Math.round(playH * 0.43);
    pushLoadPlaque(cmds, 'loadBannerFrame', cx, bannerY, LOAD_UI.bannerW, LOAD_UI.bannerH, '#36373d', '#5ce6f0', '#f5d882');
    if (state.bannerReady) {
        cmds.push({
            id: 'loadBanner', kind: 'image',
            x: cx, y: bannerY,
            w: LOAD_UI.bannerW - 18, h: LOAD_UI.bannerH - 18,
            asset: 'banner',
        });
    } else {
        cmds.push({
            id: 'loadBannerPlace', kind: 'rect',
            x: cx, y: bannerY, w: LOAD_UI.bannerW - 18, h: LOAD_UI.bannerH - 18,
            fill: '#0e1422', radius: 0,
        });
        cmds.push({
            id: 'loadBannerHint', kind: 'text',
            x: cx, y: bannerY, text: '大肥鱼出击中…', size: 22, bold: true, fill: '#93a3bf',
        });
    }
    const flX = LOAD_UI.bannerW * 0.5 - 12;
    const flY = LOAD_UI.bannerH * 0.5 - 12;
    pushLoadSoulFlame(cmds, 'loadFlTL', cx - flX, bannerY - flY);
    pushLoadSoulFlame(cmds, 'loadFlBR', cx + flX - 8, bannerY + flY);

    const barY = Math.round(playH * 0.72);
    pushLoadPlaque(cmds, 'loadBarShell', cx, barY, LOAD_UI.barW + 24, LOAD_UI.barShellH, '#36373d', '#5ce6f0', '#f5d882');
    const segCount = 20;
    const segGap = 4;
    const segW = Math.floor((LOAD_UI.barW - (segCount + 1) * segGap) / segCount);
    const litSegs = Math.round(p * segCount);
    const barSub: DrawCommand[] = [
        { id: 'loadBarOl', kind: 'rect', x: cx, y: barY, w: LOAD_UI.barW + 4, h: LOAD_UI.barH + 4, fill: PX_OUTLINE, radius: 0 },
        { id: 'loadBarTrack', kind: 'rect', x: cx, y: barY, w: LOAD_UI.barW, h: LOAD_UI.barH, fill: '#25262b', radius: 0 },
    ];
    const startX = Math.round(cx - LOAD_UI.barW * 0.5 + segGap + segW * 0.5);
    for (let i = 0; i < segCount; i++) {
        const sx = startX + i * (segW + segGap);
        const on = i < litSegs;
        barSub.push({
            id: `loadBarSeg${i}`,
            kind: 'rect',
            x: sx,
            y: barY,
            w: segW,
            h: LOAD_UI.barH - 8,
            fill: on ? (i >= segCount - 3 ? '#f5d882' : '#5ce6f0') : '#42444c',
            radius: 0,
        });
        if (on) {
            barSub.push({
                id: `loadBarSegHi${i}`,
                kind: 'rect',
                x: sx,
                y: barY - Math.round((LOAD_UI.barH - 8) * 0.5) + 2,
                w: segW,
                h: 3,
                fill: '#ffffff',
                radius: 0,
            });
        }
    }
    cmds.push({
        id: 'loadBarBatch',
        kind: 'graphicsBatch',
        fill: `lbar:${litSegs}:${barY}`,
        graphicsCommands: barSub,
    });

    cmds.push({
        id: 'loadPctSh', kind: 'text',
        x: cx + 2, y: barY + 54,
        text: `加载中 ${pct}%`, size: 22, bold: true, fill: '#04060a',
    });
    cmds.push({
        id: 'loadPct', kind: 'text',
        x: cx, y: barY + 52,
        text: `加载中 ${pct}%`, size: 22, bold: true, fill: '#f5d27a',
    });
    cmds.push({
        id: 'loadTip', kind: 'text',
        x: cx, y: barY + 88,
        text: '格子换道 · 过门成长 · 自动射击', size: 16, bold: true, fill: '#8fd8e6',
    });

    return cmds;
}
