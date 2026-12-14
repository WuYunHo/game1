import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { OUT_ICON_GRID, type OutOfMatchIconKind } from './OutOfMatchIcons';
import {
    ARMORY_DEFS, BLESSING_DEFS, HERO_DEFS, TALENT_DEFS, computeMetaOverview, getArmoryDef,
    getHeroAwakenCost, getHeroDef, getHeroLevel, getHeroUpgradeCost, getStageDef,
    getStageTheme, getTalentAwakenCost, getTalentUpgradeCost, getWeaponAwakenCost,
    getWeaponLevel, getWeaponUpgradeCost, isHeroUnlocked, isWeaponUnlocked, type MetaSave, type TalentId,
} from '../../meta/index';
import {
    OUT_UI, type HeroTab, type HeroViewportRect, type OutOfMatchHit,
    type OutOfMatchPage, type OutOfMatchState,
} from './OutOfMatchTypes';
import { getSafeAreaInsets, resolveSafeArea, type SafeAreaInsets } from '../SafeArea';
import { UI_THEME } from '../UiTheme';
import { getUiIconAssetKey, type UiArtKey } from '../UiPixelArt';

export const CYBER = Object.freeze({
    deckBg: UI_THEME.deckBg,
    deckInner: UI_THEME.deckInner,
    plateBg: UI_THEME.panelBg,
    plateRaised: UI_THEME.panelRaised,
    activeBg: UI_THEME.activeFill,
    activeBand: UI_THEME.activeHover,
    cyan: UI_THEME.cyan,
    cyanMid: UI_THEME.cyanMid,
    cyanDim: UI_THEME.cyanDim,
    gold: UI_THEME.brightGold,
    goldMid: UI_THEME.gold,
    goldDeep: UI_THEME.goldDeep,
    crimson: UI_THEME.crimson,
    crimsonDim: UI_THEME.crimsonDim,
    steel: UI_THEME.steel,
    tick: UI_THEME.tick,
    divider: UI_THEME.divider,
});

export const COLORS = Object.freeze({
    black: UI_THEME.inkBlack,
    shadow: UI_THEME.shadow,
    abyss: UI_THEME.abyss,
    dungeonDark: UI_THEME.dungeonDark,
    dungeonBrick: UI_THEME.dungeonBrick,
    dungeonBrickHi: UI_THEME.dungeonBrickHi,
    well: UI_THEME.well,
    readoutFill: UI_THEME.readoutFill,
    readoutBorder: UI_THEME.readoutBorder,
    readoutHi: UI_THEME.readoutHi,
    navy: UI_THEME.navy,
    btnFill: UI_THEME.btnFill,
    btnHover: UI_THEME.btnHover,
    btnBorder: UI_THEME.btnBorder,
    btnHi: UI_THEME.btnHi,
    btnLip: UI_THEME.btnLip,
    activeFill: UI_THEME.activeFill,
    activeLip: UI_THEME.activeLip,
    ctaFill: UI_THEME.ctaFill,
    ctaHover: UI_THEME.ctaHover,
    ctaBorder: UI_THEME.ctaBorder,
    ctaHi: UI_THEME.ctaHi,
    ctaLip: UI_THEME.ctaLip,
    goodFill: UI_THEME.goodFill,
    goodBorder: UI_THEME.goodBorder,
    goodHi: UI_THEME.goodHi,
    goodLip: UI_THEME.goodLip,
    badFill: UI_THEME.badFill,
    badBorder: UI_THEME.badBorder,
    badHi: UI_THEME.badHi,
    badLip: UI_THEME.badLip,
    disabledFill: UI_THEME.disabledFill,
    disabledBorder: UI_THEME.disabledBorder,
    disabledHi: UI_THEME.disabledHi,
    disabledLip: UI_THEME.disabledLip,
    cyan: UI_THEME.cyan,
    cyanBright: UI_THEME.cyanBright,
    soulBlue: UI_THEME.soulBlue,
    arcane: UI_THEME.arcane,
    arcaneBright: UI_THEME.arcaneBright,
    ink: UI_THEME.ink,
    cream: UI_THEME.cream,
    muted: UI_THEME.muted,
    dim: UI_THEME.dim,
    gold: UI_THEME.gold,
    brightGold: UI_THEME.brightGold,
    flameOrange: UI_THEME.flameOrange,
    goodBright: UI_THEME.goodBright,
    badBright: UI_THEME.badBright,
    awakenFill: UI_THEME.awakenFill,
    awakenHover: UI_THEME.awakenHover,
    awakenBorder: UI_THEME.awakenBorder,
    awakenHi: UI_THEME.awakenHi,
    awakenLip: UI_THEME.awakenLip,
    awakenBright: UI_THEME.awakenBright,
});

export const LIP_FOR_FILL: Record<string, string> = {
    [COLORS.ctaFill]: COLORS.ctaLip,
    [COLORS.ctaHover]: COLORS.ctaLip,
    [COLORS.btnFill]: COLORS.btnLip,
    [COLORS.btnHover]: COLORS.btnLip,
    [COLORS.activeFill]: COLORS.activeLip,
    [COLORS.goodFill]: COLORS.goodLip,
    [COLORS.badFill]: COLORS.badLip,
    [COLORS.disabledFill]: COLORS.disabledLip,
    [COLORS.awakenFill]: COLORS.awakenLip,
    [COLORS.awakenHover]: COLORS.awakenLip,
    [COLORS.navy]: UI_THEME.shadow,
};

export const TALENT_ICON_MAP: Record<TalentId, OutOfMatchIconKind> = {
    squad_start: 'squad_start',
    squad_cap: 'squad_cap',
    firepower: 'firepower',
    fire_rate: 'fire_rate',
    fire_range: 'fire_range',
    rice_yield: 'rice_yield',
};

export const GUN_ICONS: readonly OutOfMatchIconKind[] = ['gun0', 'gun1', 'gun2'];

export function clamp01(v: number): number {
    return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

export function layoutT(h: number): number {
    return clamp01((h - 960) / 320);
}

export function extraH(h: number): number {
    return Math.max(0, h - 1280);
}

export function usableHeight(h: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()): number {
    return Math.max(820, h - safe.top - safe.bottom);
}

export function isHot(hover: { x: number; y: number } | null, x: number, y: number, w: number, h: number): boolean {
    return Boolean(
        hover
        && hover.x >= x - w * 0.5
        && hover.x <= x + w * 0.5
        && hover.y >= y - h * 0.5
        && hover.y <= y + h * 0.5,
    );
}

export function text(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    value: string,
    size: number,
    fill: string = COLORS.cream,
    alpha?: number,
    align?: 'left' | 'center' | 'right',
) {
    cmds.push({
        id, kind: 'text', x, y, text: value, size, bold: true, fill, alpha, align,
        outline: UI_THEME.inkBlack, outlineWidth: size >= 20 ? 2 : 1.5,
    });
}

export function shadowText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    value: string,
    size: number,
    fill: string = COLORS.ink,
    alpha?: number,
    align?: 'left' | 'center' | 'right',
) {
    cmds.push({
        id, kind: 'text', x, y, text: value, size, bold: true, fill, alpha, align,
        outline: UI_THEME.inkBlack, outlineWidth: size >= 24 ? 3 : 2.2,
    });
}

export type FrameOptions = {
    alpha?: number;
    raised?: boolean;
    lip?: string;
    lipHeight?: number;
    rivets?: boolean;
    rivetColor?: string;
    /** Adds delicate My Heroes glowing cyan soul-flame corner accents. */
    soulFlames?: boolean;
    flameTone?: 'cyan' | 'gold' | 'crimson' | 'violet';
    /** Optional corner radius override (ignored for chunky stepped-pixel plaques unless explicitly circular). */
    radius?: number;
    /** Pixel unit size for stepped-pixel border craft. */
    pixel?: number;
    /** Adds crisp pixel-dot border trim around buttons. */
    pixelDots?: boolean;
};

/**
 * Delicate My Heroes glowing pixel soul-flame accent (1 batched Graphics node).
 */
export function soulFlame(
    cmds: DrawCommand[],
    id: string,
    cx: number,
    cy: number,
    scale = 1,
    tone: 'cyan' | 'gold' | 'crimson' | 'violet' = 'cyan',
) {
    const u = Math.max(2, Math.round(2.5 * scale));
    const outer = tone === 'gold'
        ? COLORS.flameOrange
        : tone === 'crimson'
            ? COLORS.badFill
            : tone === 'violet'
                ? COLORS.awakenFill
                : COLORS.soulBlue;
    const mid = tone === 'gold'
        ? COLORS.brightGold
        : tone === 'crimson'
            ? COLORS.badBorder
            : tone === 'violet'
                ? COLORS.awakenBorder
                : COLORS.cyanBright;
    const graphicsCommands: DrawCommand[] = [
        { id: `${id}-f0`, kind: 'rect', x: cx, y: cy + u * 0.5, w: u * 3.4, h: u * 2.8, fill: outer, radius: 0 },
        { id: `${id}-f1`, kind: 'rect', x: cx, y: cy - u * 1.0, w: u * 2.0, h: u * 2.0, fill: outer, radius: 0 },
        { id: `${id}-f2`, kind: 'rect', x: cx, y: cy - u * 2.1, w: u * 1.2, h: u * 1.2, fill: mid, radius: 0 },
        { id: `${id}-m0`, kind: 'rect', x: cx, y: cy + u * 0.6, w: u * 2.2, h: u * 2.0, fill: mid, radius: 0 },
        { id: `${id}-c0`, kind: 'rect', x: cx, y: cy + u * 0.8, w: u * 1.2, h: u * 1.2, fill: COLORS.ink, radius: 0 },
    ];
    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `flame:${tone}:${Math.round(cx)}:${Math.round(cy)}:${u}`,
        graphicsCommands,
    });
}

/** Maps an accent hex color to the closest circular gemstone orb sprite. */
export function resolveOrbAssetForColor(color: string): UiArtKey {
    const low = color.toLowerCase();
    if (low === UI_THEME.disabledBorder || low === UI_THEME.dim || low === UI_THEME.steel) return 'ui-orb-dim';
    if (low === UI_THEME.readoutBorder || low === UI_THEME.arcane) return 'ui-orb-neutral';
    const r = parseInt(low.slice(1, 3), 16) || 0;
    const g = parseInt(low.slice(3, 5), 16) || 0;
    const b = parseInt(low.slice(5, 7), 16) || 0;
    if (r >= 195 && g >= 145 && b < 150) return 'ui-orb-gold';
    if (r >= 195 && g < 135 && b < 175) return 'ui-orb-bad';
    if (g >= 180 && b >= 185 && r < 165) return 'ui-orb-cyan';
    if (g >= 175 && r < 160 && b < 195) return 'ui-orb-good';
    if (b >= 175 && r >= 135) return 'ui-orb-awaken';
    if (r >= 190 && g >= 130) return 'ui-orb-gold';
    return 'ui-orb-cyan';
}

/**
 * My Heroes circular gemstone medallion slot (for square portraits/icons)
 * or recessed 9-slice readout well (for wide metric cards).
 */
export function raritySlot(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rarityColor: string = CYBER.cyan,
    _wellFill: string = COLORS.well,
) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const isSquare = Math.abs(rw - rh) <= 8;
    if (isSquare) {
        const d = Math.max(rw, rh) + 6;
        cmds.push({
            id: `${id}-glow`,
            kind: 'image',
            asset: 'ui-glow-radial',
            x: rx,
            y: ry,
            w: d + 20,
            h: d + 20,
            tint: rarityColor,
            alpha: 0.26,
        });
        cmds.push({
            id,
            kind: 'image',
            asset: resolveOrbAssetForColor(rarityColor),
            x: rx,
            y: ry,
            w: d,
            h: d,
        });
    } else {
        cmds.push({
            id,
            kind: 'image',
            asset: 'ui-panel-readout',
            x: rx,
            y: ry,
            w: rw,
            h: rh,
            alpha: 0.95,
        });
    }
}

/** Elegant My Heroes gold/violet section divider with circular gemstone stops. */
export function sectionDivider(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    label: string,
    color: string = CYBER.gold,
    lineColor: string = UI_THEME.readoutBorder,
) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const half = Math.round(w * 0.5);
    const labelGap = Math.min(half - 28, Math.max(60, label.length * 9 + 24));
    const segW = Math.max(16, half - labelGap);
    const leftX = rx - labelGap - Math.round(segW * 0.5);
    const rightX = rx + labelGap + Math.round(segW * 0.5);
    const sub: DrawCommand[] = [
        { id: `${id}-lls`, kind: 'rect', x: leftX, y: ry + 2, w: segW, h: 2, fill: UI_THEME.inkBlack, radius: 1 },
        { id: `${id}-rls`, kind: 'rect', x: rightX, y: ry + 2, w: segW, h: 2, fill: UI_THEME.inkBlack, radius: 1 },
        { id: `${id}-ll`, kind: 'rect', x: leftX, y: ry, w: segW, h: 2, fill: lineColor, radius: 1 },
        { id: `${id}-rl`, kind: 'rect', x: rightX, y: ry, w: segW, h: 2, fill: lineColor, radius: 1 },
        { id: `${id}-ldo`, kind: 'ellipse', x: rx - labelGap + 4, y: ry, w: 10, h: 10, fill: UI_THEME.inkBlack },
        { id: `${id}-rdo`, kind: 'ellipse', x: rx + labelGap - 4, y: ry, w: 10, h: 10, fill: UI_THEME.inkBlack },
        { id: `${id}-ld`, kind: 'ellipse', x: rx - labelGap + 4, y: ry, w: 6, h: 6, fill: color },
        { id: `${id}-rd`, kind: 'ellipse', x: rx + labelGap - 4, y: ry, w: 6, h: 6, fill: color },
    ];
    cmds.push({
        id: `${id}-bar`,
        kind: 'graphicsBatch',
        fill: `sdiv:${rx}:${ry}:${w}:${color}:${lineColor}`,
        graphicsCommands: sub,
    });
    shadowText(cmds, `${id}-txt`, rx, ry, label, 14, color);
}

function resolvePlaqueAsset(
    fill: string,
    borderColor: string,
    raised: boolean,
    isButton: boolean,
    rh: number,
): UiArtKey {
    const low = fill.toLowerCase();
    const bLow = borderColor.toLowerCase();
    const isGoldBorder = bLow === UI_THEME.gold || bLow === UI_THEME.brightGold || bLow === UI_THEME.ctaBorder;
    const isCyanBorder = bLow === UI_THEME.cyan || bLow === UI_THEME.cyanBright || bLow === UI_THEME.cyanMid || bLow === UI_THEME.activeBorder;
    const isGoodBorder = bLow === UI_THEME.goodBorder || bLow === UI_THEME.goodBright;

    // 1. Quiet readout cards & compact status pills
    if (!raised && !isButton) {
        if (rh <= 32) {
            if (isGoldBorder || low === UI_THEME.goldDeep) return 'ui-pill-gold';
            if (isCyanBorder || low === UI_THEME.activeFill || low === UI_THEME.cyanDim) return 'ui-pill-cyan';
            return 'ui-pill';
        }
        if (low === UI_THEME.goodFill || isGoodBorder) return 'ui-panel-card-good';
        if (low === UI_THEME.activeFill || isCyanBorder || isGoldBorder) return 'ui-panel-card-active';
        if (low === UI_THEME.readoutFill || low === UI_THEME.well || low === UI_THEME.abyss) return 'ui-panel-readout';
        return 'ui-panel-card';
    }

    // 2. Tactile interactive buttons & raised selectable cards
    if (low === UI_THEME.ctaHover) return 'ui-btn-cta-hot';
    if (low === UI_THEME.ctaFill) return 'ui-btn-cta';
    if (low === UI_THEME.activeFill || low === UI_THEME.activeHover) return 'ui-btn-active';
    if (low === UI_THEME.goodFill || low === UI_THEME.goodHover) return 'ui-btn-good';
    if (low === UI_THEME.badFill || low === UI_THEME.badHover) return 'ui-btn-bad';
    if (low === UI_THEME.awakenHover) return 'ui-btn-awaken-hot';
    if (low === UI_THEME.awakenFill) return 'ui-btn-awaken';
    if (low === UI_THEME.disabledFill) return 'ui-btn-disabled';
    if (low === UI_THEME.btnHover) return 'ui-btn-blue-hot';
    if (low === UI_THEME.btnFill) return 'ui-btn-blue';
    // Raised cards (e.g. list cards, stage nodes, fold bars)
    if (!isButton) {
        if (isGoodBorder) return 'ui-panel-card-good';
        if (isGoldBorder || isCyanBorder) return 'ui-panel-card-active';
        return 'ui-panel-card';
    }
    return isGoldBorder ? 'ui-btn-cta' : isCyanBorder ? 'ui-btn-active' : 'ui-btn-blue';
}

/**
 * My Heroes 9-slice tactile rounded-pixel card, pill & button renderer.
 * Replaces heavy stacked rectangles with true 9-slice pixel-art sprites and soft radial glows.
 */
export function framePlaque(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string = COLORS.readoutFill,
    borderColor: string = COLORS.readoutBorder,
    _hiColor: string = COLORS.readoutHi,
    opts: FrameOptions = {},
) {
    const raised = opts.raised === true;
    const isButton = opts.pixelDots === true;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const asset = resolvePlaqueAsset(fill, borderColor, raised, isButton, rh);

    // Soft radial aura behind hero CTAs, active tabs & awaken buttons (zero harsh square halos)
    if (
        isButton
        && (asset === 'ui-btn-cta' || asset === 'ui-btn-cta-hot' || asset === 'ui-btn-active' || asset === 'ui-btn-awaken' || asset === 'ui-btn-awaken-hot')
    ) {
        const glowTint = asset === 'ui-btn-cta' || asset === 'ui-btn-cta-hot'
            ? UI_THEME.brightGold
            : asset === 'ui-btn-awaken' || asset === 'ui-btn-awaken-hot'
                ? UI_THEME.awakenBorder
                : UI_THEME.cyan;
        cmds.push({
            id: `${id}-aura`,
            kind: 'image',
            asset: 'ui-glow-radial',
            x: rx,
            y: ry + 2,
            w: rw + 48,
            h: rh + 40,
            tint: glowTint,
            alpha: asset === 'ui-btn-cta-hot' ? 0.34 : 0.22,
        });
    }

    cmds.push({
        id: `${id}-body`,
        kind: 'image',
        asset,
        x: rx,
        y: ry,
        w: rw,
        h: rh,
        alpha: opts.alpha ?? (raised || isButton ? 1 : 0.95),
    });
}

/** Crisp multi-color shaded 16×16→32×32 pixel-art system & currency icon. */
export function pushIcon(
    cmds: DrawCommand[],
    id: string,
    kind: OutOfMatchIconKind,
    cx: number,
    cy: number,
    _bodyColor: string = COLORS.ink,
    cell = 2.5,
) {
    const px = Math.max(16, Math.round(OUT_ICON_GRID * cell));
    cmds.push({
        id,
        kind: 'image',
        asset: getUiIconAssetKey(kind),
        x: Math.round(cx),
        y: Math.round(cy),
        w: px,
        h: px,
    });
}

/** Sleek rounded segmented pixel progress bar. */
export function segmentedBar(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    current: number,
    max: number,
    litColor: string = COLORS.cyanBright,
    dimColor: string = UI_THEME.well,
) {
    const count = Math.max(1, max);
    const gap = 3;
    const segW = Math.max(4, (w - (count + 1) * gap) / count);
    const segH = Math.max(4, h - 6);
    const startX = x - w * 0.5 + gap + segW * 0.5;
    const rOuter = Math.min(8, Math.round((h + 6) * 0.5));
    const rInner = Math.max(2, rOuter - 2);
    const graphicsCommands: DrawCommand[] = [
        { id: `${id}-ol`, kind: 'rect', x, y, w: w + 6, h: h + 6, fill: UI_THEME.inkBlack, radius: rOuter },
        { id: `${id}-bdr`, kind: 'rect', x, y, w: w + 2, h: h + 2, fill: UI_THEME.readoutBorder, radius: rInner },
        { id: `${id}-bg`, kind: 'rect', x, y, w, h, fill: UI_THEME.well, radius: Math.max(2, rInner - 1) },
    ];
    for (let i = 0; i < count; i++) {
        const on = i < current;
        const sx = startX + i * (segW + gap);
        graphicsCommands.push({
            id: `${id}-s${i}`,
            kind: 'rect',
            x: sx,
            y,
            w: segW,
            h: segH,
            fill: on ? litColor : dimColor,
            radius: 2,
        });
        if (on && segH >= 8) {
            graphicsCommands.push({
                id: `${id}-sh${i}`,
                kind: 'rect',
                x: sx,
                y: y - segH * 0.5 + 1.5,
                w: Math.max(2, segW - 2),
                h: 2,
                fill: COLORS.ink,
                radius: 1,
            });
        }
    }
    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `seg:${current}/${count}:${litColor}:${Math.round(x)}:${Math.round(y)}:${Math.round(w)}`,
        graphicsCommands,
    });
}

type ButtonOptions = {
    border?: string;
    hi?: string;
    lip?: string;
    lipHeight?: number;
    icon?: OutOfMatchIconKind;
    iconColor?: string;
    sub?: string;
    subColor?: string;
    pad?: number;
    rivets?: boolean;
    disabled?: boolean;
    /** Optional override for DrawCommand id prefix (prevents id collision when a modal reuses an underlying hit id). */
    cmdId?: string;
};

export function button(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    id: string,
    x: number,
    y: number,
    label: string,
    w: number = OUT_UI.buttonW,
    h: number = OUT_UI.buttonH,
    fill: string = COLORS.btnFill,
    border: string = COLORS.btnBorder,
    size = 22,
    opts: ButtonOptions = {},
) {
    const disabled = Boolean(opts.disabled);
    const hot = !disabled && isHot(hover, x, y, w, h);
    const activeBorder = hot ? COLORS.brightGold : (opts.border ?? border);
    const activeHi = disabled ? COLORS.disabledHi : hot ? COLORS.ctaHi : (opts.hi ?? COLORS.btnHi);
    const activeFill = hot && fill === COLORS.ctaFill
        ? COLORS.ctaHover
        : hot && fill === COLORS.btnFill
            ? COLORS.btnHover
            : hot && fill === COLORS.awakenFill
                ? COLORS.awakenHover
                : fill;
    const drawY = hot ? y - 1 : y;
    const labelColor = disabled ? COLORS.dim : COLORS.ink;
    const cid = opts.cmdId ?? `btn-${id}`;

    framePlaque(
        cmds,
        cid,
        x,
        drawY,
        hot ? w + 4 : w,
        hot ? h + 2 : h,
        activeFill,
        activeBorder,
        activeHi,
        {
            raised: !disabled,
            lip: opts.lip,
            lipHeight: opts.lipHeight ?? (h >= 64 ? 7 : 5),
            rivets: opts.rivets ?? (w >= 220 && h >= 54),
            rivetColor: activeBorder,
            pixelDots: true,
        },
    );

    const textY = disabled ? drawY : drawY - 2;
    const subY = w >= 260 && h >= 56 ? textY + 13 : textY + 18;
    const mainSubY = w >= 260 && h >= 56 ? textY - 13 : textY - 12;
    if (opts.icon) {
        const iconCell = h >= 68 ? 2.8 : 2.3;
        const iconX = x - w * 0.5 + Math.min(40, Math.round(h * 0.55));
        pushIcon(cmds, `${cid}-ico`, opts.icon, iconX, textY, opts.iconColor ?? labelColor, iconCell);
        const txtX = x + 16;
        if (opts.sub) {
            shadowText(cmds, `${cid}-txt`, txtX, mainSubY, label, size, labelColor);
            text(cmds, `${cid}-sub`, txtX, subY, opts.sub, Math.max(13, Math.round(size * 0.48)), opts.subColor ?? COLORS.ctaHi);
        } else {
            shadowText(cmds, `${cid}-txt`, txtX, textY, label, size, labelColor);
        }
    } else if (opts.sub) {
        shadowText(cmds, `${cid}-txt`, x, mainSubY, label, size, labelColor);
        text(cmds, `${cid}-sub`, x, subY, opts.sub, Math.max(13, Math.round(size * 0.48)), opts.subColor ?? COLORS.ctaHi);
    } else {
        shadowText(cmds, `${cid}-txt`, x, textY, label, size, labelColor);
    }

    if (!disabled) {
        const pad = opts.pad ?? 3;
        hits.push({
            id,
            x0: x - w * 0.5 - pad,
            x1: x + w * 0.5 + pad,
            y0: y - h * 0.5 - pad,
            y1: y + h * 0.5 + pad,
        });
    }
}

export function lobbyDeckMetrics(
    playH: number,
    infoOpen: boolean,
    safe?: Partial<SafeAreaInsets> | null,
) {
    const h = Math.max(960, Math.round(playH));
    const s = resolveSafeArea(safe, h);
    const t = layoutT(usableHeight(h, s));
    const navTop = h - s.bottom - 120;
    const ctaW = Math.round(lerp(484, 532, t));
    const ctaH = Math.round(lerp(76, 92, t));
    const ctaBotGap = Math.round(lerp(18, 24, t));
    const ctaY = navTop - ctaBotGap - Math.floor(ctaH * 0.5);
    const ctaTop = ctaY - Math.floor(ctaH * 0.5);

    const barW = ctaW;
    const barH = Math.round(lerp(38, 44, t));
    const barGap = Math.round(lerp(14, 18, t));
    const barY = ctaTop - barGap - Math.floor(barH * 0.5);

    const padV = Math.round(lerp(12, 14, t));
    const rowGap = Math.round(lerp(10, 12, t));
    const hdrH = Math.round(lerp(38, 42, t));
    const chargeH = Math.round(lerp(40, 46, t));
    const goalH = Math.round(lerp(44, 50, t));
    const drawerH = padV * 2 + hdrH + chargeH + goalH + rowGap * 2;
    const drawerBot = ctaTop - barGap;
    const drawerTop = drawerBot - drawerH;
    const drawerY = Math.round((drawerTop + drawerBot) * 0.5);
    const hdrY = drawerTop + padV + Math.floor(hdrH * 0.5);
    const chargeY = hdrY + Math.ceil(hdrH * 0.5) + rowGap + Math.floor(chargeH * 0.5);
    const goalY = chargeY + Math.ceil(chargeH * 0.5) + rowGap + Math.floor(goalH * 0.5);

    const deckTop = infoOpen
        ? drawerTop - Math.round(lerp(12, 16, t))
        : barY - Math.floor(barH * 0.5) - Math.round(lerp(12, 16, t));

    return {
        h, t, navTop, ctaW, ctaH, ctaY,
        barW, barH, barY,
        drawerH, drawerY, hdrH, hdrY, chargeH, chargeY, goalH, goalY,
        deckTop,
    };
}

export function hasAffordableGoal(meta: MetaSave): boolean {
    for (const h of HERO_DEFS) {
        if (!isHeroUnlocked(meta, h.id) && meta.visaCores >= h.unlockVisa) return true;
    }
    for (const w of ARMORY_DEFS) {
        if (!isWeaponUnlocked(meta, w.id) && meta.visaCores >= w.unlockVisa) return true;
    }
    for (const b of BLESSING_DEFS) {
        if (b.unlockVisa > 0 && meta.unlockedBlessings.indexOf(b.id) < 0 && meta.visaCores >= b.unlockVisa) return true;
    }
    for (const t of TALENT_DEFS) {
        const cost = getTalentUpgradeCost(meta, t.id);
        if (cost !== null && meta.rice >= cost) return true;
        if ((meta.talents[t.id] ?? 0) >= t.maxLevel) {
            const awCost = getTalentAwakenCost(meta, t.id);
            if (awCost !== null && meta.visaCores >= awCost) return true;
        }
    }
    const eqWeapon = getArmoryDef(meta.selectedWeapon);
    const eqCost = getWeaponUpgradeCost(meta, eqWeapon.id);
    if (eqCost !== null && meta.rice >= eqCost) return true;
    if (getWeaponLevel(meta, eqWeapon.id) >= eqWeapon.maxLevel) {
        const wAwCost = getWeaponAwakenCost(meta, eqWeapon.id);
        if (wAwCost !== null && meta.visaCores >= wAwCost) return true;
    }
    const depHero = getHeroDef(meta.selectedHero);
    const heroCost = getHeroUpgradeCost(meta, depHero.id);
    if (heroCost !== null && meta.rice >= heroCost) return true;
    if (getHeroLevel(meta, depHero.id) >= depHero.maxLevel) {
        const hAwCost = getHeroAwakenCost(meta, depHero.id);
        if (hAwCost !== null && meta.visaCores >= hAwCost) return true;
    }
    return false;
}

export function heroDeckMetrics(playH: number, safe?: Partial<SafeAreaInsets> | null) {
    const h = Math.max(960, Math.round(playH));
    const s = resolveSafeArea(safe, h);
    const t = layoutT(usableHeight(h, s));
    const navTop = h - s.bottom - 120;
    const rowGap = Math.round(lerp(10, 14, t));
    const cardH = Math.round(lerp(104, 152, t));
    const gridBot = navTop - Math.round(lerp(12, 18, t));
    const row1Y = gridBot - Math.floor(cardH * 0.5);
    const row0Y = row1Y - cardH - rowGap;
    const gridTop = row0Y - Math.floor(cardH * 0.5);
    const actionH = Math.round(lerp(58, 72, t));
    const actionY = gridTop - Math.round(actionH * 0.5 + lerp(10, 14, t));
    const deckTop = actionY - Math.round(actionH * 0.5 + lerp(8, 12, t));
    return { h, t, navTop, rowGap, cardH, gridBot, row0Y, row1Y, gridTop, actionH, actionY, deckTop };
}

/** Interactive full-width 3D voxel showcase viewport in the Hero Main Screen (lobby-style upper stage). */
export function heroShowcaseViewport(playH = 1280, safe?: Partial<SafeAreaInsets> | null): HeroViewportRect {
    const h = Math.max(960, Math.round(playH));
    const s = resolveSafeArea(safe, h);
    const { deckTop } = heroDeckMetrics(h, s);
    const x0 = 36;
    const x1 = 684;
    const y0 = 226 + s.top;
    const y1 = deckTop - 4;
    return {
        x: (x0 + x1) * 0.5,
        y: (y0 + y1) * 0.5,
        w: x1 - x0,
        h: Math.max(120, y1 - y0),
        x0,
        x1,
        y0,
        y1,
    };
}

/** Interactive full-width 3D voxel showcase viewport in the Weapon Main Screen. */
export function weaponShowcaseViewport(playH = 1280, safe?: Partial<SafeAreaInsets> | null): HeroViewportRect {
    const h = Math.max(960, Math.round(playH));
    const s = resolveSafeArea(safe, h);
    const { deckTop } = heroDeckMetrics(h, s);
    const x0 = 36;
    const x1 = 684;
    const y0 = 180 + s.top;
    const y1 = deckTop - 4;
    return {
        x: (x0 + x1) * 0.5,
        y: (y0 + y1) * 0.5,
        w: x1 - x0,
        h: Math.max(120, y1 - y0),
        x0,
        x1,
        y0,
        y1,
    };
}

export function detailDeckMetrics(playH: number, safe?: Partial<SafeAreaInsets> | null) {
    const h = Math.max(960, Math.round(playH));
    const s = resolveSafeArea(safe, h);
    const uh = usableHeight(h, s);
    const t = layoutT(uh);
    const panelW = Math.min(688, 720 - s.left - s.right - 16);
    const panelH = Math.min(980, Math.max(700, uh - 36));
    const minY = s.top + Math.ceil(panelH * 0.5) + 12;
    const maxY = h - s.bottom - Math.ceil(panelH * 0.5) - 12;
    const rawY = Math.round(s.top + uh * 0.5);
    const cy = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : Math.round(h * 0.5);
    const cx = 360;
    const x0 = Math.round(cx - panelW * 0.5);
    const x1 = Math.round(cx + panelW * 0.5);
    const y0 = Math.round(cy - panelH * 0.5);
    const y1 = Math.round(cy + panelH * 0.5);
    const innerW = panelW - 40;
    const dt = clamp01((panelH - 820) / 160);

    const headerY = y0 + 36;
    const stageTop = y0 + 74;
    const botEdge = y1 - 48;
    const gap = Math.round(lerp(10, 16, dt));

    const actionH = Math.round(lerp(74, 84, dt));
    const actionY = botEdge - Math.floor(actionH * 0.5);
    const actionTop = actionY - Math.floor(actionH * 0.5);

    const nextH = Math.round(lerp(42, 50, dt));
    const nextY = actionTop - gap - Math.floor(nextH * 0.5);
    const nextTop = nextY - Math.floor(nextH * 0.5);

    const statRowH = Math.round(lerp(86, 108, dt));
    const statGap = Math.round(lerp(10, 14, dt));
    const statRow1Y = nextTop - gap - Math.floor(statRowH * 0.5);
    const statRow0Y = statRow1Y - statRowH - statGap;
    const statTop = statRow0Y - Math.floor(statRowH * 0.5);

    const dividerY = statTop - gap - 10;
    const heroSecBot = dividerY - 10 - gap;
    const heroSecH = Math.max(220, heroSecBot - stageTop);

    const vpGap = 14;
    const vpW = Math.round(innerW * 0.54);
    const vpX0 = cx - Math.floor(innerW * 0.5);
    const vpX1 = vpX0 + vpW;
    const infoX0 = vpX1 + vpGap;
    const infoX1 = cx + Math.floor(innerW * 0.5);
    const infoW = infoX1 - infoX0;
    const deckTop = heroSecBot + gap;

    return {
        h, t, dt, cx, cy, panelW, panelH, x0, x1, y0, y1, innerW,
        headerY, stageTop, botEdge, gap,
        actionH, actionY, actionTop,
        nextH, nextY, nextTop,
        statRowH, statGap, statRow0Y, statRow1Y, statTop,
        dividerY, heroSecBot, heroSecH,
        vpGap, vpW, vpX0, vpX1, infoX0, infoX1, infoW,
        deckTop,
    };
}

/** Interactive left-column 3D voxel / portrait showcase viewport inside Hero / Weapon Detail Large Modals. */
export function detailShowcaseViewport(playH = 1280, safe?: Partial<SafeAreaInsets> | null): HeroViewportRect {
    const m = detailDeckMetrics(playH, safe);
    const x0 = m.vpX0;
    const x1 = m.vpX1;
    const y0 = m.stageTop;
    const y1 = Math.max(y0 + 180, m.heroSecBot);
    return {
        x: Math.round((x0 + x1) * 0.5),
        y: Math.round((y0 + y1) * 0.5),
        w: x1 - x0,
        h: y1 - y0,
        x0,
        x1,
        y0,
        y1,
    };
}

export function isWeaponMainScreen(page: OutOfMatchPage, heroTab?: HeroTab): boolean {
    return page === 'weapons' || page === 'armory' || (page === 'heroes' && heroTab === 'armory');
}

export function isDetailScreen(page: OutOfMatchPage): boolean {
    return page === 'hero-detail' || page === 'weapon-detail';
}

export function resolveHeroTab(page: OutOfMatchPage, heroTab?: HeroTab): 'roster' | 'talents' | null {
    if (isWeaponMainScreen(page, heroTab)) return null;
    if (page === 'heroes') return heroTab === 'talents' ? 'talents' : 'roster';
    if (page === 'talents') return 'talents';
    return null;
}

/** My Heroes ornate swallowtail ribbon page header with crisp outlined gold title. */
export function stationHeader(
    cmds: DrawCommand[],
    heading: string,
    sub: string,
    y = 144,
    h = 68,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const cy = Math.round(y + safe.top);
    const ribbonY = cy - Math.round(h * 0.22);
    const ribbonW = Math.min(548, Math.max(368, heading.length * 30 + 132));
    const ribbonH = Math.max(40, Math.min(48, h - 18));
    cmds.push({
        id: 'out-hdr-ribbon',
        kind: 'image',
        asset: 'ui-ribbon',
        x: 360,
        y: ribbonY,
        w: ribbonW,
        h: ribbonH,
    });
    shadowText(cmds, 'out-title', 360, ribbonY, heading, h >= 64 ? 25 : 22, UI_THEME.brightGold);
    shadowText(cmds, 'out-sub', 360, cy + Math.round(h * 0.36), sub, 14, UI_THEME.cream);
}

/**
 * Dual-mode My Heroes twilight pixel-dungeon backdrop:
 * - Cocos (`hasLive3dBackdrop: true`): keeps center 3D hero/weapon showcase crystal-clear
 *   while framing the viewport with twilight indigo scrims & subtle glowing deck rails.
 * - Canvas Preview (`!hasLive3dBackdrop`): renders a lush 2D My Heroes twilight indigo-violet
 *   dungeon sanctuary matching loading-banner.png with moonlit archway, radial torch halos,
 *   and a circular arcane magic rune pedestal beneath the hero squad.
 */
export function drawBackdrop(
    cmds: DrawCommand[],
    state: OutOfMatchState,
    h: number,
    clock: number,
    safe: Readonly<SafeAreaInsets> = resolveSafeArea(state.safeArea, h),
) {
    const page = state.page;
    const weaponScreen = isWeaponMainScreen(page, state.heroTab);
    const heroTab = resolveHeroTab(page, state.heroTab);
    const hero = getHeroDef(state.meta?.selectedHero);
    const heroAsset = hero.asset;
    const equippedW = getArmoryDef(state.meta?.selectedWeapon ?? state.selectedWeaponTier);
    const previewW = getArmoryDef(state.previewWeaponId ?? state.meta?.selectedWeapon ?? state.selectedWeaponTier);
    const live3d = state.hasLive3dBackdrop === true;
    const uh = usableHeight(h, safe);
    const t = layoutT(uh);
    const eh = extraH(uh);
    const topOff = safe.top;

    if (live3d) {
        if (page === 'lobby') {
            const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen), safe);
            const topH = 110 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.32 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: state.lobbyInfoOpen ? 0.56 : 0.28,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 540, h: 3, fill: UI_THEME.gold, alpha: 0.72, radius: 2 });
        } else if (heroTab === 'roster') {
            const { deckTop } = heroDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const topH = 226 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.38 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.58,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 3, fill: previewHero.accent, alpha: 0.76, radius: 2 });
        } else if (weaponScreen) {
            const { deckTop } = heroDeckMetrics(h, safe);
            const topH = 180 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.38 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.58,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 3, fill: previewW.color, alpha: 0.76, radius: 2 });
        } else if (page === 'hero-detail' || page === 'weapon-detail') {
            const { deckTop } = detailDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const railColor = page === 'hero-detail' ? previewHero.accent : previewW.color;
            const topH = 158 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.40 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.60,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 640, h: 3, fill: railColor, alpha: 0.78, radius: 2 });
        } else if (page === 'results') {
            const winBot = topOff + Math.round(lerp(340, 536, t) + eh * 0.35);
            const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
            const topH = 188 + topOff;
            cmds.push({
                id: 'live3d-top-scrim', kind: 'rect',
                x: 360, y: topH * 0.5, w: 720, h: topH, fill: won ? UI_THEME.deckBg : '#2e1424', alpha: 0.44,
            });
            const deckH = Math.max(120, h - winBot);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: winBot + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.56,
            });
        } else {
            cmds.push({ id: 'live3d-full-scrim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: UI_THEME.abyss, alpha: 0.48 });
        }
        return;
    }

    // 2D Illustrated My Heroes Twilight Indigo-Plum Pixel Dungeon Hall (matches loading-banner.png)
    cmds.push({ id: 'out-bg', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: UI_THEME.abyss });

    const vx = 360;
    const vy = Math.round(h * 0.25);
    const botY = h;
    const trackCols = ['#201a3b', '#261f47', '#2d2554', '#352c63'];
    const batch: DrawCommand[] = [];

    // Twilight indigo stone dungeon arches receding toward moonlit cyan sanctuary portal
    const ribs = [
        { scale: 1.0, wall: '#181330', arch: '#251e47', hi: '#4e4382' },
        { scale: 0.76, wall: '#1d1738', arch: '#2d2457', hi: '#5e5199' },
        { scale: 0.56, wall: '#231c45', arch: '#352b66', hi: '#7163b3' },
        { scale: 0.38, wall: '#2a2252', arch: '#3f3378', hi: '#8577cc' },
        { scale: 0.23, wall: '#322961', arch: '#4a3c8c', hi: '#9e91e3' },
    ];
    for (let i = 0; i < ribs.length; i++) {
        const r = ribs[i];
        const rw = Math.round(720 * r.scale);
        const rh = Math.round(h * 0.68 * r.scale);
        const ry = Math.round(vy + rh * 0.18);
        batch.push({ id: `bg-arch-o-${i}`, kind: 'rect', x: vx, y: ry, w: rw, h: rh, fill: UI_THEME.inkBlack, radius: 10 });
        batch.push({ id: `bg-arch-b-${i}`, kind: 'rect', x: vx, y: ry, w: Math.max(12, rw - 24), h: Math.max(12, rh - 18), fill: r.arch, radius: 8 });
        batch.push({ id: `bg-arch-v-${i}`, kind: 'rect', x: vx, y: ry + 8, w: Math.max(10, rw - 52), h: Math.max(10, rh - 36), fill: r.wall, radius: 6 });
        batch.push({ id: `bg-arch-hi-${i}`, kind: 'rect', x: vx, y: ry - rh * 0.5 + 12, w: Math.max(8, rw - 42), h: 4, fill: r.hi, radius: 2 });
    }

    // Luminous moonlit cyan-indigo sanctuary portal at vanishing point
    batch.push({ id: 'bg-portal-o', kind: 'rect', x: vx, y: vy + 18, w: 114, h: 118, fill: UI_THEME.inkBlack, radius: 22 });
    batch.push({ id: 'bg-portal-r', kind: 'rect', x: vx, y: vy + 18, w: 102, h: 106, fill: '#27688a', radius: 18 });
    batch.push({ id: 'bg-portal-c', kind: 'rect', x: vx, y: vy + 18, w: 80, h: 86, fill: UI_THEME.cyan, radius: 14 });
    batch.push({ id: 'bg-portal-g', kind: 'rect', x: vx, y: vy + 18, w: 50, h: 58, fill: '#dffcff', radius: 10 });

    // Perspective twilight dungeon cobblestone floor with antique-gold curbs
    const steps = 16;
    const roadTop = vy + 68;
    const roadSpan = Math.max(120, botY - roadTop);
    for (let s = 0; s < steps; s++) {
        const f0 = s / steps;
        const f1 = (s + 1) / steps;
        const p0 = f0 * f0 * 0.65 + f0 * 0.35;
        const p1 = f1 * f1 * 0.65 + f1 * 0.35;
        const y0 = roadTop + p0 * roadSpan;
        const y1 = roadTop + p1 * roadSpan;
        const ym = (y0 + y1) * 0.5;
        const sh = Math.max(4, y1 - y0 + 1);
        const roadW = lerp(112, 620, (p0 + p1) * 0.5);
        const platW = lerp(146, 720, (p0 + p1) * 0.5);
        const col = trackCols[Math.min(trackCols.length - 1, Math.floor((s / steps) * trackCols.length))];
        batch.push({ id: `bg-plat-${s}`, kind: 'rect', x: vx, y: ym, w: platW, h: sh, fill: '#191430', radius: 0 });
        batch.push({ id: `bg-road-${s}`, kind: 'rect', x: vx, y: ym, w: roadW, h: sh, fill: col, radius: 0 });

        const curbW = Math.max(5, Math.round(roadW * 0.026));
        const curbCol = s % 2 === 0 ? UI_THEME.gold : '#3a3066';
        batch.push({ id: `bg-cl-${s}`, kind: 'rect', x: vx - roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });
        batch.push({ id: `bg-cr-${s}`, kind: 'rect', x: vx + roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });

        const laneOff = roadW * 0.167;
        batch.push({ id: `bg-dl-${s}`, kind: 'rect', x: vx - laneOff, y: ym, w: 2, h: sh, fill: '#4f4582', radius: 0 });
        batch.push({ id: `bg-dr-${s}`, kind: 'rect', x: vx + laneOff, y: ym, w: 2, h: sh, fill: '#4f4582', radius: 0 });
        if (s % 2 === 0) {
            batch.push({ id: `bg-rail-${s}`, kind: 'rect', x: vx, y: ym, w: Math.max(3, Math.round(roadW * 0.015)), h: sh * 0.65, fill: '#6b5da8', radius: 1 });
        }
    }

    cmds.push({
        id: 'out-2d-tunnel',
        kind: 'graphicsBatch',
        fill: `tunnel2d-twilight:${h}`,
        graphicsCommands: batch,
    });

    // Soft moonlit portal bloom radiating out of the archway
    cmds.push({
        id: 'out-2d-portal-glow',
        kind: 'image',
        asset: 'ui-glow-radial',
        x: vx,
        y: vy + 20,
        w: 260,
        h: 220,
        tint: UI_THEME.cyan,
        alpha: 0.30,
    });

    // Subtle antique-gold edge trim
    cmds.push({ id: 'out-2d-edge-l', kind: 'rect', x: 2, y: h * 0.5, w: 3, h, fill: UI_THEME.gold, alpha: 0.24 });
    cmds.push({ id: 'out-2d-edge-r', kind: 'rect', x: 718, y: h * 0.5, w: 3, h, fill: UI_THEME.gold, alpha: 0.24 });

    // 4 Glowing soul-fire dungeon wall sconces with soft circular radial glow
    const lampSpots = [
        { x: 66, y: Math.round(h * 0.34), s: 1.15, tone: 'cyan' as const },
        { x: 654, y: Math.round(h * 0.34), s: 1.15, tone: 'cyan' as const },
        { x: 148, y: Math.round(h * 0.30), s: 0.9, tone: 'gold' as const },
        { x: 572, y: Math.round(h * 0.30), s: 0.9, tone: 'gold' as const },
    ];
    for (let i = 0; i < lampSpots.length; i++) {
        const l = lampSpots[i];
        const pulse = 1 + Math.sin(clock * 3.1 + i * 1.1) * 0.12;
        const haloS = Math.round(86 * l.s * pulse);
        cmds.push({
            id: `out-lmp-halo-${i}`,
            kind: 'image',
            asset: 'ui-glow-radial',
            x: l.x,
            y: l.y,
            w: haloS,
            h: haloS,
            tint: l.tone === 'gold' ? UI_THEME.brightGold : UI_THEME.cyan,
            alpha: 0.36,
        });
        soulFlame(cmds, `out-lmp-flame-${i}`, l.x, l.y, l.s, l.tone);
    }

    const coralY = Math.round(lerp(420, 560, t) + eh * 0.45);
    cmds.push({ id: 'out-coral-art-l', kind: 'image', x: 64, y: coralY, w: 92, h: 102, asset: 'coral-rose', alpha: 0.92 });
    cmds.push({ id: 'out-coral-art-r', kind: 'image', x: 656, y: coralY, w: 92, h: 102, asset: 'coral-jade', alpha: 0.92 });

    const stageCenterY = page === 'lobby'
        ? Math.round(lerp(368, 512, t) + eh * 0.38)
        : Math.round(lerp(334, 466, t) + eh * 0.36);
    if (page === 'lobby') {
        const gateY = stageCenterY - 82;
        cmds.push({ id: 'out-2d-gate-l', kind: 'image', x: 222, y: gateY, w: 132, h: 108, asset: 'gate-add', alpha: 0.94 });
        cmds.push({ id: 'out-2d-gate-r', kind: 'image', x: 498, y: gateY, w: 132, h: 108, asset: 'gate-mul', alpha: 0.94 });
        shadowText(cmds, 'out-2d-gate-lt', 222, gateY - 26, '+3', 18, COLORS.goodBright);
        shadowText(cmds, 'out-2d-gate-rt', 498, gateY - 26, '×2', 18, COLORS.cyanBright);

        const heroY = Math.round(stageCenterY + 38 + Math.sin(clock * 2.4) * 4);
        // Circular arcane floor magic circle + soft warm pedestal glow (replaces stacked rectangles!)
        cmds.push({
            id: 'out-2d-hero-flame', kind: 'image', asset: 'ui-glow-radial',
            x: 360, y: heroY + 46, w: 264, h: 112, tint: UI_THEME.brightGold, alpha: 0.34,
        });
        cmds.push({
            id: 'out-2d-hero-pad', kind: 'image', asset: 'ui-floor-rune',
            x: 360, y: heroY + 46, w: 228, h: 106, tint: UI_THEME.cyanBright, alpha: 0.78,
        });
        cmds.push({
            id: 'out-2d-hero-sh', kind: 'ellipse',
            x: 360, y: heroY + 48, w: 104, h: 20, fill: UI_THEME.inkBlack, alpha: 0.62,
        });
        cmds.push({ id: 'out-2d-hero-fl', kind: 'image', x: 292, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.94 });
        cmds.push({ id: 'out-2d-hero-fr', kind: 'image', x: 428, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.94 });
        cmds.push({ id: 'out-2d-hero-fish', kind: 'image', x: 360, y: heroY, w: 108, h: 108, asset: heroAsset });
        cmds.push({ id: 'out-2d-hero-wp', kind: 'image', x: 404, y: heroY + 10, w: 58, h: 58, asset: equippedW.asset });

        const wpColor = equippedW.color;
        const cx = 198;
        const cy = Math.round(heroY + 14 + Math.sin(clock * 2.8) * 5);
        cmds.push({ id: 'out-2d-crate-floor', kind: 'image', asset: 'ui-glow-radial', x: cx, y: cy + 22, w: 88, h: 40, tint: wpColor, alpha: 0.42 });
        raritySlot(cmds, 'out-2d-crate', cx, cy, 54, 54, wpColor);
        cmds.push({ id: 'out-2d-crate-wp', kind: 'image', x: cx, y: cy, w: 44, h: 44, asset: equippedW.asset });
    } else if (page === 'results') {
        const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
        const resY = Math.round(lerp(250, 340, t) + eh * 0.2);
        cmds.push({
            id: 'out-2d-res-aura',
            kind: 'image',
            asset: 'ui-glow-radial',
            x: 360,
            y: resY,
            w: 310,
            h: 190,
            tint: won ? UI_THEME.brightGold : UI_THEME.crimson,
            alpha: 0.42,
        });
        cmds.push({
            id: 'out-2d-res-rune',
            kind: 'image',
            asset: 'ui-floor-rune',
            x: 360,
            y: resY + 40,
            w: 240,
            h: 108,
            tint: won ? UI_THEME.brightGold : UI_THEME.badBright,
            alpha: 0.62,
        });
        if (won) {
            cmds.push({ id: 'out-2d-res-f1', kind: 'image', x: 268, y: resY + 12, w: 68, h: 68, asset: heroAsset });
            cmds.push({ id: 'out-2d-res-f2', kind: 'image', x: 452, y: resY + 12, w: 68, h: 68, asset: heroAsset });
            cmds.push({ id: 'out-2d-res-f0', kind: 'image', x: 360, y: resY - 8 - Math.abs(Math.sin(clock * 4)) * 8, w: 94, h: 94, asset: heroAsset });
        } else {
            cmds.push({ id: 'out-2d-res-fish', kind: 'image', x: 292, y: resY + 6, w: 78, h: 78, asset: heroAsset, alpha: 0.85 });
            cmds.push({ id: 'out-2d-res-sq', kind: 'image', x: 432, y: resY + 6, w: 82, h: 82, asset: 'squirrel', alpha: 0.9 });
        }
    }

    // Floating circular arcane & soul-fire fireflies
    for (let i = 0; i < 8; i++) {
        const phase = (clock * (0.18 + (i % 3) * 0.06) + i * 0.29) % 1;
        const mx = 100 + ((i * 83) % 520) + Math.sin(clock * 1.4 + i) * 16;
        const my = Math.round(lerp(180, h - 180, 1 - phase));
        const ms = 5 + (i % 3) * 2;
        cmds.push({
            id: `out-mote-${i}`,
            kind: 'ellipse',
            x: mx,
            y: my,
            w: ms,
            h: ms,
            fill: i % 3 === 0 ? UI_THEME.cyanBright : i % 3 === 1 ? UI_THEME.arcaneBright : UI_THEME.brightGold,
            alpha: 0.44 + (i % 2) * 0.22,
        });
    }

    if (page !== 'lobby' && heroTab !== 'roster' && !weaponScreen && page !== 'hero-detail' && page !== 'weapon-detail' && page !== 'results') {
        cmds.push({ id: 'out-dim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: UI_THEME.abyss, alpha: 0.42 });
    }
    if (page === 'lobby') {
        const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen), safe);
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'lobby-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: state.lobbyInfoOpen ? 0.58 : 0.28 });
        cmds.push({ id: 'lobby-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 540, h: 3, fill: UI_THEME.gold, alpha: 0.70, radius: 2 });
    } else if (page === 'hero-detail' || page === 'weapon-detail') {
        const { deckTop } = detailDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const railColor = page === 'hero-detail' ? previewHero.accent : previewW.color;
        const deckH = Math.max(120, h - deckTop);
        const topH = 158 + topOff;
        cmds.push({ id: 'det-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.40 });
        cmds.push({ id: 'det-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.58 });
        cmds.push({ id: 'det-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 640, h: 3, fill: railColor, alpha: 0.78, radius: 2 });
    } else if (heroTab === 'roster') {
        const { deckTop } = heroDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const deckH = Math.max(120, h - deckTop);
        const topH = 226 + topOff;
        cmds.push({ id: 'hero-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.36 });
        cmds.push({ id: 'hero-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.54 });
        cmds.push({ id: 'hero-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 3, fill: previewHero.accent, alpha: 0.74, radius: 2 });
    } else if (weaponScreen) {
        const { deckTop } = heroDeckMetrics(h, safe);
        const deckH = Math.max(120, h - deckTop);
        const topH = 180 + topOff;
        cmds.push({ id: 'wp-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: UI_THEME.abyss, alpha: 0.36 });
        cmds.push({ id: 'wp-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: UI_THEME.abyss, alpha: 0.54 });
        cmds.push({ id: 'wp-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 3, fill: previewW.color, alpha: 0.74, radius: 2 });
    }
}

export type ModalShellMetrics = {
    cx: number;
    cy: number;
    panelW: number;
    panelH: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    closeX: number;
    closeY: number;
};

/**
 * Shared My Heroes ornate RPG modal shell:
 * - Full-screen twilight scrim + 4 non-overlapping safe-clamped mask click bands (`${closeHitId}-mask-*`)
 * - Crisp 9-slice rounded-pixel RPG modal frame (`ui-panel-modal-gold` / `ui-panel-modal-awaken` / `ui-panel-modal`)
 * - Standardized top-right `✕` close button anchored to upper-right corner of modal frame
 */
export function pushCyberModalShell(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    idPrefix: string,
    closeHitId: string,
    panelW: number,
    panelH: number,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
    opts: { border?: string; accent?: string } = {},
): ModalShellMetrics {
    const uh = usableHeight(h, safe);
    const clampedW = Math.min(panelW, 720 - safe.left - safe.right - 16);
    const clampedH = Math.min(panelH, Math.max(320, uh - 28));
    const minY = safe.top + Math.ceil(clampedH * 0.5) + 12;
    const maxY = h - safe.bottom - Math.ceil(clampedH * 0.5) - 12;
    const rawY = Math.round(safe.top + uh * 0.5);
    const cy = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : Math.round(h * 0.5);
    const cx = 360;
    const x0 = Math.round(cx - clampedW * 0.5);
    const x1 = Math.round(cx + clampedW * 0.5);
    const y0 = Math.round(cy - clampedH * 0.5);
    const y1 = Math.round(cy + clampedH * 0.5);

    // 1. Twilight indigo backdrop mask
    cmds.push({
        id: `${idPrefix}-scrim`,
        kind: 'rect',
        x: 360,
        y: h * 0.5,
        w: 720,
        h,
        fill: UI_THEME.scrim,
        alpha: 0.72,
        radius: 0,
    });

    // 4 non-overlapping safe-area-clamped outer mask click strips
    const sL = safe.left;
    const sR = 720 - safe.right;
    const sT = safe.top;
    const sB = h - safe.bottom;
    const addMaskBand = (suffix: string, bx0: number, bx1: number, by0: number, by1: number) => {
        if (bx1 - bx0 >= 4 && by1 - by0 >= 4) {
            hits.push({ id: `${closeHitId}-mask-${suffix}`, x0: bx0, x1: bx1, y0: by0, y1: by1 });
        }
    };
    addMaskBand('t', sL, sR, sT, Math.min(sB, y0 - 2));
    addMaskBand('b', sL, sR, Math.max(sT, y1 + 2), sB);
    addMaskBand('l', sL, Math.min(sR, x0 - 2), Math.max(sT, y0), Math.min(sB, y1));
    addMaskBand('r', Math.max(sL, x1 + 2), sR, Math.max(sT, y0), Math.min(sB, y1));

    // 2. Ornate 9-slice My Heroes RPG modal body
    const bLow = (opts.border ?? '').toLowerCase();
    const modalAsset: UiArtKey = bLow === UI_THEME.awakenBorder || bLow === UI_THEME.awakenBright
        ? 'ui-panel-modal-awaken'
        : bLow === UI_THEME.cyan || bLow === UI_THEME.cyanMid || bLow === UI_THEME.readoutBorder
            ? 'ui-panel-modal'
            : 'ui-panel-modal-gold';
    cmds.push({
        id: `${idPrefix}-panel`,
        kind: 'image',
        asset: modalAsset,
        x: cx,
        y: cy,
        w: clampedW,
        h: clampedH,
    });

    // 3. Standardized Top-Right `✕` Close Button inside upper-right corner of modal frame
    const closeX = x1 - 28;
    const closeY = y0 + 28;
    const closeHot = isHot(hover, closeX, closeY, 44, 44);
    const cd = closeHot ? 44 : 40;
    framePlaque(
        cmds,
        `${idPrefix}-close`,
        closeX,
        closeHot ? closeY - 1 : closeY,
        cd,
        cd,
        closeHot ? COLORS.badFill : COLORS.btnFill,
        closeHot ? COLORS.badBorder : COLORS.btnBorder,
        closeHot ? COLORS.badHi : COLORS.btnHi,
        { raised: true, pixelDots: true, pixel: 3, lipHeight: 4 },
    );
    shadowText(cmds, `${idPrefix}-close-x`, closeX, closeHot ? closeY - 1 : closeY, '✕', 20, closeHot ? COLORS.ink : UI_THEME.brightGold);
    hits.push({
        id: closeHitId,
        x0: closeX - 22,
        x1: closeX + 22,
        y0: closeY - 22,
        y1: closeY + 22,
    });

    return { cx, cy, panelW: clampedW, panelH: clampedH, x0, x1, y0, y1, closeX, closeY };
}

export function topBar(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    activePage: OutOfMatchPage,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
    settingsOpen = false,
    stagesOpen = false,
    archiveOpen = false,
) {
    const topOff = safe.top;
    const leftShift = Math.max(0, safe.left - 14);
    const rightShift = safe.right;
    const y = OUT_UI.topBarY + topOff;
    const bgH = 88 + topOff;

    // Twilight indigo-plum header deck with antique-gold bottom trim
    cmds.push({ id: 'top-bar-bg', kind: 'rect', x: 360, y: bgH * 0.5, w: 720, h: bgH, fill: UI_THEME.deckBg, alpha: 0.92, radius: 0 });
    cmds.push({ id: 'top-bar-hi', kind: 'rect', x: 360, y: bgH - 4, w: 720, h: 2, fill: UI_THEME.gold, alpha: 0.86, radius: 0 });
    cmds.push({ id: 'top-bar-sh', kind: 'rect', x: 360, y: bgH - 1, w: 720, h: 3, fill: UI_THEME.inkBlack, alpha: 0.92, radius: 0 });

    const showHomeShortcuts = activePage === 'lobby' || activePage === 'stages' || activePage === 'archive' || stagesOpen || archiveOpen;
    const podW = showHomeShortcuts ? 164 : 192;
    const riceX = (showHomeShortcuts ? 104 : 120) + leftShift;
    const visaX = (showHomeShortcuts ? 280 : 336) + leftShift;
    const iconOff = showHomeShortcuts ? 56 : 66;
    const txtOff = showHomeShortcuts ? 16 : 18;
    const valSize = showHomeShortcuts ? 20 : 22;

    const drawCurrencyPod = (
        id: string,
        cx: number,
        pillAsset: UiArtKey,
        icon: OutOfMatchIconKind,
        label: string,
        lblCol: string,
        val: string,
        valCol: string,
    ) => {
        const pw = podW;
        const ph = 46;
        cmds.push({
            id: `${id}-pod`,
            kind: 'image',
            asset: pillAsset,
            x: cx,
            y,
            w: pw,
            h: ph,
        });
        pushIcon(cmds, `${id}-ico`, icon, cx - iconOff, y, valCol, showHomeShortcuts ? 2.3 : 2.5);
        text(cmds, `${id}-label`, cx + txtOff, y - 11, label, 11, lblCol);
        shadowText(cmds, `${id}-val`, cx + txtOff, y + 9, val, valSize, valCol);
    };

    drawCurrencyPod('top-rice', riceX, 'ui-pill-gold', 'rice', '米饭', UI_THEME.gold, String(meta.rice), UI_THEME.brightGold);
    drawCurrencyPod('top-visa', visaX, 'ui-pill-cyan', 'visa', 'VISA核心', UI_THEME.cyanBright, String(meta.visaCores), UI_THEME.ink);

    const drawTopIconKey = (
        id: string,
        hitId: string,
        kx: number,
        icon: OutOfMatchIconKind,
        label: string,
        active: boolean,
        baseBorder: string,
        baseIconCol: string,
        hitHalfW = 30,
    ) => {
        const hot = isHot(hover, kx, y, 56, 56);
        const dim = hot || active ? 56 : 54;
        const ky = hot ? y - 1 : y;
        framePlaque(
            cmds,
            id,
            kx,
            ky,
            dim,
            dim,
            active ? COLORS.activeFill : hot ? COLORS.btnHover : COLORS.btnFill,
            active || hot ? UI_THEME.brightGold : baseBorder,
            active || hot ? UI_THEME.ctaHi : baseBorder,
            { raised: true, lipHeight: 5, pixel: 3, pixelDots: true },
        );
        pushIcon(cmds, `${id}-ico`, icon, kx, ky - 7, active || hot ? UI_THEME.brightGold : baseIconCol, 2.0);
        text(cmds, `${id}-txt`, kx, ky + 14, label, 11, active || hot ? UI_THEME.brightGold : UI_THEME.cream);
        hits.push({ id: hitId, x0: kx - hitHalfW, x1: kx + hitHalfW, y0: 18 + topOff, y1: 84 + topOff });
    };

    if (showHomeShortcuts) {
        drawTopIconKey('top-stg', 'stages', 468 - rightShift, 'map', '关卡', activePage === 'stages' || stagesOpen, UI_THEME.cyanMid, UI_THEME.cyanBright, 30);
        drawTopIconKey('top-arc', 'archive', 532 - rightShift, 'medal', '成就', activePage === 'archive' || archiveOpen, UI_THEME.gold, UI_THEME.brightGold, 30);
        drawTopIconKey('top-lb', 'leaderboard', 596 - rightShift, 'trophy', '排行', false, UI_THEME.gold, UI_THEME.brightGold, 30);
        drawTopIconKey('top-set', 'settings', 660 - rightShift, 'gear', '设置', settingsOpen, UI_THEME.btnBorder, UI_THEME.arcaneBright, 30);
    } else {
        drawTopIconKey('top-lb', 'leaderboard', 576 - rightShift, 'trophy', '排行', false, UI_THEME.gold, UI_THEME.brightGold, 32);
        drawTopIconKey('top-set', 'settings', 656 - rightShift, 'gear', '设置', activePage === 'settings' || settingsOpen, UI_THEME.btnBorder, UI_THEME.arcaneBright, 32);
    }
}

export function bottomNav(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    activePage: OutOfMatchPage,
    heroTab: HeroTab | undefined,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
    clock = 0,
    meta?: MetaSave,
) {
    if (activePage === 'blessing' || activePage === 'results' || activePage === 'hero-detail' || activePage === 'weapon-detail') return;
    const botOff = safe.bottom;
    const navTop = h - botOff - 108;
    const dockY = h - botOff - 58;
    const bgH = 108 + botOff;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.8);

    // 1. Twilight dungeon deck bar with warm antique-gold top trim
    cmds.push({ id: 'nav-deck-bg', kind: 'rect', x: 360, y: navTop + bgH * 0.5, w: 720, h: bgH, fill: UI_THEME.deckBg, alpha: 0.96, radius: 0 });
    cmds.push({ id: 'nav-deck-topband', kind: 'rect', x: 360, y: navTop + 12, w: 720, h: 18, fill: UI_THEME.deckInner, alpha: 0.64, radius: 0 });
    cmds.push({ id: 'nav-deck-rail-ol', kind: 'rect', x: 360, y: navTop - 1, w: 720, h: 5, fill: UI_THEME.inkBlack, radius: 0 });
    cmds.push({ id: 'nav-deck-rail', kind: 'rect', x: 360, y: navTop, w: 720, h: 2.5, fill: UI_THEME.gold, alpha: 0.92, radius: 0 });

    const weaponScreen = isWeaponMainScreen(activePage, heroTab);
    const tabs: Array<[OutOfMatchPage, string, OutOfMatchIconKind]> = [
        ['lobby', '大厅', 'station'],
        ['heroes', '英雄', 'hero'],
        ['weapons', '武器', 'armory'],
    ];

    const minX = Math.max(28, safe.left + 8);
    const maxX = Math.min(692, 720 - safe.right - 8);
    const spanW = maxX - minX;
    const useCompactX = safe.left > 18 || safe.right > 18;
    const navW = useCompactX ? Math.min(OUT_UI.navW, Math.floor((spanW - 28) / tabs.length)) : OUT_UI.navW;
    const stepX = useCompactX
        ? (spanW - navW) / Math.max(1, tabs.length - 1)
        : 218;
    const firstX = useCompactX ? minX + navW * 0.5 : 142;
    const compactScale = Math.min(1, navW / 180);

    for (let i = 0; i < tabs.length; i++) {
        const [page, label, icon] = tabs[i];
        const x = Math.round(firstX + i * stepX);
        const active = page === 'weapons'
            ? weaponScreen
            : page === 'heroes'
                ? (!weaponScreen && (activePage === 'heroes' || activePage === 'talents'))
                : activePage === page;
        const hot = isHot(hover, x, dockY, navW, OUT_UI.navH);

        if (active) {
            const w = navW - 2;
            const plateH = 78;
            const cy = dockY - 7;

            // Soft radial glow behind elevated active tab
            cmds.push({
                id: `nav-${page}-aura`, kind: 'image', asset: 'ui-glow-radial',
                x, y: cy, w: w + 44, h: plateH + 36, tint: UI_THEME.cyan, alpha: 0.30 + pulse * 0.08,
            });
            cmds.push({
                id: `nav-${page}-plate`, kind: 'image', asset: 'ui-btn-active',
                x, y: cy, w, h: plateH,
            });
            cmds.push({
                id: `nav-${page}-topgem`, kind: 'rect',
                x, y: cy - plateH * 0.5 + 4, w: Math.round(w * 0.52), h: 3, fill: UI_THEME.brightGold, radius: 2,
            });
            pushIcon(cmds, `nav-${page}-ico`, icon, x, cy - 11, UI_THEME.brightGold, 2.6 * compactScale);
            shadowText(cmds, `nav-${page}-txt`, x, cy + 18, label, 17, UI_THEME.brightGold);
        } else {
            const w = navW - 10;
            const plateH = 66;
            const cy = hot ? dockY - 1 : dockY + 2;

            cmds.push({
                id: `nav-${page}-plate`, kind: 'image',
                asset: hot ? 'ui-btn-blue-hot' : 'ui-panel-card',
                x, y: cy, w, h: plateH,
            });
            pushIcon(
                cmds,
                `nav-${page}-ico`,
                icon,
                x,
                cy - 10,
                hot ? UI_THEME.cyanBright : UI_THEME.muted,
                2.2 * compactScale,
            );
            shadowText(cmds, `nav-${page}-txt`, x, cy + 16, label, 15, hot ? UI_THEME.ink : UI_THEME.muted);
        }

        // First-time hero / weapon unlock pill cue when player earns enough VISA cores
        if (
            page === 'heroes'
            && !active
            && meta
            && meta.tutorial?.completed
            && meta.visaCores >= 3
            && meta.unlockedHeroes.length <= 1
        ) {
            const dotX = Math.round(x + navW * 0.5 - 26);
            const dotY = Math.round(dockY - 27);
            cmds.push({
                id: 'nav-heroes-new-bg', kind: 'image', asset: 'ui-pill-gold',
                x: dotX, y: dotY, w: 62, h: 22,
            });
            text(cmds, 'nav-heroes-new-txt', dotX, dotY, '可解锁!', 11, UI_THEME.brightGold);
        }
        if (
            page === 'weapons'
            && !active
            && meta
            && meta.tutorial?.completed
            && meta.visaCores >= 2
            && meta.unlockedWeapons.length <= 1
        ) {
            const dotX = Math.round(x + navW * 0.5 - 26);
            const dotY = Math.round(dockY - 27);
            cmds.push({
                id: 'nav-weapons-new-bg', kind: 'image', asset: 'ui-pill-gold',
                x: dotX, y: dotY, w: 62, h: 22,
            });
            text(cmds, 'nav-weapons-new-txt', dotX, dotY, '可解锁!', 11, UI_THEME.brightGold);
        }

        hits.push({
            id: page,
            x0: x - navW * 0.5 - 2,
            x1: x + navW * 0.5 + 2,
            y0: dockY - OUT_UI.navH * 0.5 - 4,
            y1: dockY + OUT_UI.navH * 0.5 + 4,
        });
    }
}

