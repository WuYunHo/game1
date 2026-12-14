/**
 * Boot loading screen — My Heroes Twilight Dungeon cover with ornate 9-slice gold frame,
 * soft moonlit radial aura, fantasy ribbon title, and sleek glowing capsule progress bar.
 */
import type { DrawCommand } from './ZombieGatePresentation';
import { UI_THEME } from '../UiTheme';

export const LOAD_UI = Object.freeze({
    bannerW: 656,
    bannerH: 368,
    barW: 520,
    barH: 26,
    barShellH: 40,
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

/** Full-screen boot UI in top-left compose coords (My Heroes Twilight Dungeon cover). */
export function composeLoadingScreen(
    playW: number,
    playH: number,
    state: LoadingViewState,
): DrawCommand[] {
    const cmds: DrawCommand[] = [];
    const cx = playW * 0.5;
    const p = Math.max(0, Math.min(1, state.progress));
    const pct = Math.round(p * 100);

    // Deep twilight dungeon backdrop matching loading-banner.png
    cmds.push({
        id: 'loadBg', kind: 'rect',
        x: cx, y: playH * 0.5, w: playW, h: playH, fill: UI_THEME.abyss, radius: 0,
    });
    // Soft circular moonlit cyan & warm gold radial auras behind poster
    cmds.push({
        id: 'loadAuraOuter', kind: 'image', asset: 'ui-glow-radial',
        x: cx, y: Math.round(playH * 0.40), w: 720, h: 520, tint: '#4a7de0', alpha: 0.24,
    });
    cmds.push({
        id: 'loadAuraInner', kind: 'image', asset: 'ui-glow-radial',
        x: cx, y: Math.round(playH * 0.42), w: 500, h: 360, tint: UI_THEME.cyan, alpha: 0.16,
    });

    // Subtle top & bottom twilight header trim
    cmds.push({
        id: 'loadBandTop', kind: 'rect',
        x: cx, y: 36, w: playW, h: 72, fill: UI_THEME.deckBg, alpha: 0.72, radius: 0,
    });
    cmds.push({
        id: 'loadBandTopRail', kind: 'rect',
        x: cx, y: 72, w: playW, h: 3, fill: UI_THEME.gold, alpha: 0.65, radius: 0,
    });
    cmds.push({
        id: 'loadBandBot', kind: 'rect',
        x: cx, y: playH - 42, w: playW, h: 84, fill: UI_THEME.deckBg, alpha: 0.72, radius: 0,
    });
    cmds.push({
        id: 'loadBandBotRail', kind: 'rect',
        x: cx, y: playH - 84, w: playW, h: 3, fill: UI_THEME.gold, alpha: 0.55, radius: 0,
    });

    // Title + fantasy ribbon subtitle
    const titleY = Math.round(playH * 0.125);
    cmds.push({
        id: 'loadTitle', kind: 'text',
        x: cx, y: titleY,
        text: '肥鱼大冒险', size: 48, bold: true,
        fill: UI_THEME.brightGold, outline: UI_THEME.inkBlack, outlineWidth: 4,
    });
    cmds.push({
        id: 'loadSubRibbon', kind: 'image', asset: 'ui-ribbon',
        x: cx, y: titleY + 48, w: 380, h: 34,
    });
    cmds.push({
        id: 'loadSub', kind: 'text',
        x: cx, y: titleY + 48,
        text: 'DEEPSEA · 暮夜地牢突围', size: 16, bold: true,
        fill: UI_THEME.cyanBright, outline: UI_THEME.inkBlack, outlineWidth: 2,
    });

    // Ornate gold-framed key-art banner (9-slice modal frame)
    const bannerY = Math.round(playH * 0.43);
    cmds.push({
        id: 'loadBannerFrame', kind: 'image', asset: 'ui-panel-modal-gold',
        x: cx, y: bannerY, w: LOAD_UI.bannerW, h: LOAD_UI.bannerH,
    });
    if (state.bannerReady) {
        cmds.push({
            id: 'loadBanner', kind: 'image',
            x: cx, y: bannerY,
            w: LOAD_UI.bannerW - 20, h: LOAD_UI.bannerH - 20,
            asset: 'banner',
        });
    } else {
        cmds.push({
            id: 'loadBannerPlace', kind: 'rect',
            x: cx, y: bannerY, w: LOAD_UI.bannerW - 20, h: LOAD_UI.bannerH - 20,
            fill: UI_THEME.well, radius: 6,
        });
        cmds.push({
            id: 'loadBannerHint', kind: 'text',
            x: cx, y: bannerY, text: '大肥鱼小队集结中…', size: 22, bold: true,
            fill: UI_THEME.muted, outline: UI_THEME.inkBlack, outlineWidth: 2,
        });
    }

    // Sleek rounded capsule loading bar (9-slice pill shell + smooth glowing fill)
    const barY = Math.round(playH * 0.72);
    cmds.push({
        id: 'loadBarShell', kind: 'image', asset: 'ui-pill-gold',
        x: cx, y: barY, w: LOAD_UI.barW + 24, h: LOAD_UI.barShellH,
    });
    cmds.push({
        id: 'loadBarTrack', kind: 'rect',
        x: cx, y: barY, w: LOAD_UI.barW, h: LOAD_UI.barH - 4,
        fill: UI_THEME.well, radius: 10,
    });
    if (p > 0.01) {
        const fillW = Math.max(18, Math.round(LOAD_UI.barW * p));
        const fillCx = Math.round(cx - LOAD_UI.barW * 0.5 + fillW * 0.5);
        cmds.push({
            id: 'loadBarFill', kind: 'rect',
            x: fillCx, y: barY, w: fillW, h: LOAD_UI.barH - 8,
            fill: p >= 0.85 ? UI_THEME.brightGold : UI_THEME.cyan, radius: 8,
        });
        cmds.push({
            id: 'loadBarGloss', kind: 'rect',
            x: fillCx, y: barY - 4, w: Math.max(8, fillW - 10), h: 4,
            fill: '#ffffff', alpha: 0.48, radius: 2,
        });
        cmds.push({
            id: 'loadBarTipGlow', kind: 'image', asset: 'ui-glow-radial',
            x: Math.round(cx - LOAD_UI.barW * 0.5 + fillW), y: barY,
            w: 44, h: 44, tint: UI_THEME.brightGold, alpha: 0.65,
        });
    }

    cmds.push({
        id: 'loadPct', kind: 'text',
        x: cx, y: barY + 46,
        text: `加载中 ${pct}%`, size: 22, bold: true,
        fill: UI_THEME.brightGold, outline: UI_THEME.inkBlack, outlineWidth: 3,
    });
    cmds.push({
        id: 'loadTip', kind: 'text',
        x: cx, y: barY + 80,
        text: '左右换道 · 过门成长 · 自动射击 · 大招清屏', size: 15, bold: true,
        fill: UI_THEME.muted, outline: UI_THEME.inkBlack, outlineWidth: 2,
    });

    return cmds;
}
