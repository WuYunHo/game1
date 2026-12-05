/**
 * Boot loading screen — My Heroes pixel-dungeon twilight cover chrome + corner soul-flames + glowing energy bar.
 */
import type { DrawCommand } from './ZombieGatePresentation';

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
    border = '#00f0ff',
    counter = '#f5d27a',
) {
    const x0 = x - w * 0.5;
    const x1 = x + w * 0.5;
    const y0 = y - h * 0.5;
    const y1 = y + h * 0.5;
    const tk = Math.min(18, Math.round(Math.min(w, h) * 0.28));
    cmds.push({
        id: `${id}-frame`,
        kind: 'rect',
        x,
        y,
        w,
        h,
        fill,
        stroke: '#24304a',
        line: 1.5,
        radius: 0,
        alpha: 0.90,
    });
    cmds.push({ id: `${id}-tlh`, kind: 'line', x: x0, y: y0, x2: x0 + tk, y2: y0, stroke: border, line: 2.5 });
    cmds.push({ id: `${id}-tlv`, kind: 'line', x: x0, y: y0, x2: x0, y2: y0 + tk, stroke: border, line: 2.5 });
    cmds.push({ id: `${id}-brh`, kind: 'line', x: x1 - tk, y: y1, x2: x1, y2: y1, stroke: counter, line: 2.5 });
    cmds.push({ id: `${id}-brv`, kind: 'line', x: x1, y: y1 - tk, x2: x1, y2: y1, stroke: counter, line: 2.5 });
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
        x: cx, y: playH * 0.5, w: playW, h: playH, fill: '#06080e', radius: 0,
    });
    cmds.push({
        id: 'loadAuraOuter', kind: 'ellipse',
        x: cx, y: Math.round(playH * 0.30), w: 680, h: 460, fill: '#00f0ff', alpha: 0.08,
    });
    cmds.push({
        id: 'loadAuraInner', kind: 'ellipse',
        x: cx, y: Math.round(playH * 0.34), w: 440, h: 280, fill: '#f5d27a', alpha: 0.09,
    });
    cmds.push({
        id: 'loadBandTop', kind: 'rect',
        x: cx, y: 42, w: playW, h: 84, fill: '#0b0f18', radius: 0,
    });
    cmds.push({
        id: 'loadBandTopRail', kind: 'rect',
        x: cx, y: 84, w: playW, h: 2, fill: '#00f0ff', alpha: 0.65, radius: 0,
    });
    cmds.push({
        id: 'loadBandBot', kind: 'rect',
        x: cx, y: playH - 48, w: playW, h: 96, fill: '#0b0f18', radius: 0,
    });
    cmds.push({
        id: 'loadBandBotRail', kind: 'rect',
        x: cx, y: playH - 96, w: playW, h: 2, fill: '#f5d27a', alpha: 0.55, radius: 0,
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
    pushLoadPlaque(cmds, 'loadBannerFrame', cx, bannerY, LOAD_UI.bannerW, LOAD_UI.bannerH, '#0c101a', '#00f0ff', '#f5d27a');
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
    pushLoadPlaque(cmds, 'loadBarShell', cx, barY, LOAD_UI.barW + 24, LOAD_UI.barShellH, '#0c101a', '#00f0ff', '#f5d27a');
    cmds.push({
        id: 'loadBarTrack', kind: 'rect',
        x: cx, y: barY, w: LOAD_UI.barW, h: LOAD_UI.barH, fill: '#06080e', radius: 0,
    });
    if (p > 0.01) {
        const fillW = Math.max(12, LOAD_UI.barW * p);
        const fx = cx - LOAD_UI.barW * 0.5 + fillW * 0.5;
        cmds.push({
            id: 'loadBarFill', kind: 'rect',
            x: fx, y: barY,
            w: Math.max(8, fillW - 4), h: LOAD_UI.barH - 8, fill: '#00f0ff', radius: 0,
        });
        cmds.push({
            id: 'loadBarShine', kind: 'rect',
            x: fx, y: barY - 6,
            w: Math.max(6, fillW - 14), h: 3, fill: '#f5d27a', radius: 0,
        });
    }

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
