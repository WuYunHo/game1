import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { OUT_ICON_GRID, outOfMatchIconPixels, type OutOfMatchIconKind } from './OutOfMatchIcons';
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
import {
    PX_OUTLINE, pushCyberPixelOctagon, pushCyberPixelPlate,
    pushCyberPixelReadoutFrame, pushPixelSteppedRail,
} from '../CyberPixelPrimitives';

export const CYBER = Object.freeze({
    deckBg: '#26262a',
    deckInner: '#323338',
    plateBg: '#303136',
    plateRaised: '#3c3d43',
    activeBg: '#3b4247',
    activeBand: '#495157',
    cyan: '#5ce6f0',
    cyanMid: '#49cad6',
    cyanDim: '#3a464a',
    gold: '#f5d882',
    goldMid: '#deb657',
    goldDeep: '#4f4328',
    crimson: '#ff668c',
    crimsonDim: '#5c303e',
    steel: '#686a73',
    tick: '#989ba3',
    divider: '#52545c',
});

export const COLORS = Object.freeze({
    black: '#1b1b1e',
    shadow: '#141417',
    abyss: '#2d2e32',
    dungeonDark: '#303136',
    dungeonBrick: '#3c3d43',
    dungeonBrickHi: '#4d4f57',
    well: '#28292e',
    readoutFill: '#33343a',
    readoutBorder: '#6e7078',
    readoutHi: '#a0a3ab',
    navy: '#36373d',
    btnFill: '#3f4148',
    btnHover: '#4e5059',
    btnBorder: '#8a8d96',
    btnHi: '#e2e4e9',
    btnLip: '#232429',
    activeFill: '#344c54',
    activeLip: '#203036',
    ctaFill: '#c9922e',
    ctaHover: '#dba33b',
    ctaBorder: '#f7de92',
    ctaHi: '#fff6d6',
    ctaLip: '#664612',
    goodFill: '#2b6e52',
    goodBorder: '#64e3ad',
    goodHi: '#ccffe8',
    goodLip: '#184231',
    badFill: '#87324a',
    badBorder: '#ff7094',
    badHi: '#ffbfd0',
    badLip: '#4f1b2a',
    disabledFill: '#303136',
    disabledBorder: '#585a63',
    disabledHi: '#7a7d87',
    disabledLip: '#202125',
    cyan: '#5ce6f0',
    cyanBright: '#91f2f7',
    soulBlue: '#49cad6',
    arcane: '#8c909c',
    arcaneBright: '#cfd2db',
    ink: '#ffffff',
    cream: '#f2f3f5',
    muted: '#c8cbd2',
    dim: '#9598a1',
    gold: '#e0b85a',
    brightGold: '#f5d882',
    flameOrange: '#db9c3d',
    goodBright: '#7af0bc',
    badBright: '#ff8fab',
    awakenFill: '#5e3f8c',
    awakenHover: '#704da6',
    awakenBorder: '#d4b3ff',
    awakenHi: '#f2e6ff',
    awakenLip: '#342152',
    awakenBright: '#e3ccff',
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
    [COLORS.navy]: '#222328',
    '#163845': '#1d292e',
    '#381e26': '#29171d',
    '#1f3654': '#25272d',
    '#1c2230': '#222328',
    '#1a2130': '#222328',
    '#172c26': '#1a2924',
    '#204539': '#18332a',
    '#2e1620': '#24141b',
    '#241836': '#1f182b',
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
    cmds.push({ id, kind: 'text', x, y, text: value, size, bold: true, fill, alpha, align });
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
    cmds.push({ id: `${id}-sh`, kind: 'text', x: x + 2, y: y + 2, text: value, size, bold: true, fill: COLORS.black, alpha, align });
    cmds.push({ id, kind: 'text', x, y, text: value, size, bold: true, fill, alpha, align });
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

/**
 * Cyberpunk Pixel-Art octagonal medallion slot (for square portraits/icons)
 * or pixel-bracketed cyber-well (for wide metric cards). Zero smooth circles or hairlines.
 */
export function raritySlot(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rarityColor: string = CYBER.cyan,
    wellFill: string = COLORS.well,
) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const isSquare = Math.abs(rw - rh) <= 6;
    if (isSquare) {
        pushCyberPixelOctagon(cmds, id, {
            x: rx,
            y: ry,
            w: rw + 4,
            h: rh + 4,
            fill: wellFill,
            rim: rarityColor,
            hiColor: COLORS.ink,
            pixel: rw >= 60 ? 4 : 3,
            steps: 2,
            glowColor: rarityColor,
            glowAlpha: 0.14,
        });
    } else {
        cmds.push({
            id,
            kind: 'rect',
            x: rx,
            y: ry,
            w: rw,
            h: rh,
            fill: wellFill,
            stroke: CYBER.steel,
            line: 2,
            radius: 0,
            alpha: 0.86,
        });
        pushCyberPixelReadoutFrame(cmds, `${id}-px`, rx, ry, rw, rh, rarityColor, rarityColor, {
            pixel: 3,
        });
    }
}

/** Chunky Cyberpunk Pixel-Art telemetry divider (`■■ ■ // TITLE // ■ ■■`). */
export function sectionDivider(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    label: string,
    color: string = CYBER.gold,
    lineColor: string = CYBER.cyanMid,
) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const half = Math.round(w * 0.5);
    const labelGap = Math.min(half - 28, Math.max(60, label.length * 9 + 24));
    const segW = Math.max(16, half - labelGap);
    const leftX = rx - labelGap - Math.round(segW * 0.5);
    const rightX = rx + labelGap + Math.round(segW * 0.5);
    const sub: DrawCommand[] = [
        { id: `${id}-lls`, kind: 'rect', x: leftX, y: ry + 3, w: segW, h: 3, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-rls`, kind: 'rect', x: rightX, y: ry + 3, w: segW, h: 3, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-ll`, kind: 'rect', x: leftX, y: ry, w: segW, h: 3, fill: lineColor, radius: 0 },
        { id: `${id}-rl`, kind: 'rect', x: rightX, y: ry, w: segW, h: 3, fill: lineColor, radius: 0 },
        { id: `${id}-ldo`, kind: 'rect', x: rx - labelGap + 4, y: ry, w: 12, h: 12, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-rdo`, kind: 'rect', x: rx + labelGap - 4, y: ry, w: 12, h: 12, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-ld`, kind: 'rect', x: rx - labelGap + 4, y: ry, w: 6, h: 6, fill: CYBER.cyan, radius: 0 },
        { id: `${id}-rd`, kind: 'rect', x: rx + labelGap - 4, y: ry, w: 6, h: 6, fill: color, radius: 0 },
    ];
    cmds.push({
        id: `${id}-bar`,
        kind: 'graphicsBatch',
        fill: `sdiv:${rx}:${ry}:${w}:${color}:${lineColor}`,
        graphicsCommands: sub,
    });
    shadowText(cmds, `${id}-txt`, rx, ry, label, 14, color);
}

/**
 * Cyberpunk Pixel-Art ("Neo-Pixel Cyberdeck") tactical frame & button renderer:
 * - Raised / Interactive (`raised: true` or `pixelDots: true`): coarse stepped-pixel chamfered armor plate
 *   with hard black pixel outline (#05070c), 3D arcade pixel bottom lip, dual-tone stepped neon pixel rim,
 *   pixel bevel specular highlight, rivets, and micro cyber LEDs — zero smooth diagonals or anti-aliased hairlines.
 * - Quiet Cards / Status Readouts (`raised: false` && `!pixelDots`): dark translucent carbon plate
 *   wrapped in notched pixel black outline + chunky pixel L-reticles & stepped left telemetry bar.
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
    hiColor: string = COLORS.readoutHi,
    opts: FrameOptions = {},
) {
    const raised = opts.raised === true;
    const isButton = opts.pixelDots === true;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);

    // 1. Quiet translucent cyberpunk pixel readout panels & inline status strips
    if (!raised && !isButton) {
        const isTinyPill = rh <= 28;
        const accent = borderColor === COLORS.readoutBorder ? CYBER.cyanMid : borderColor;
        const counterAccent = accent === CYBER.cyan || accent === CYBER.cyanMid || accent === COLORS.cyanBright
            ? CYBER.gold
            : accent;
        cmds.push({
            id: `${id}-body`,
            kind: 'rect',
            x: rx,
            y: ry,
            w: rw,
            h: rh,
            fill,
            stroke: isTinyPill ? borderColor : CYBER.steel,
            line: 2,
            alpha: opts.alpha ?? 0.88,
            radius: 0,
        });
        pushCyberPixelReadoutFrame(cmds, `${id}-px`, rx, ry, rw, rh, accent, counterAccent, {
            pixel: isTinyPill ? 3 : (opts.pixel ?? 3),
            tinyPill: isTinyPill,
            cornerPips: Boolean(opts.soulFlames),
            pipColorTL: opts.flameTone === 'gold' ? CYBER.gold : opts.flameTone === 'violet' ? COLORS.awakenBorder : CYBER.crimson,
            pipColorBR: opts.flameTone === 'crimson' ? CYBER.gold : CYBER.cyan,
        });
        return;
    }

    // 2. Raised / Interactive Stepped-Pixel Cyberpunk Chamfered Plate
    const isGoldCta = fill === COLORS.ctaFill || fill === COLORS.ctaHover;
    const isActiveTeal = fill === COLORS.activeFill;
    const isDisabled = fill === COLORS.disabledFill;
    const isGood = fill === COLORS.goodFill || fill === '#172c26';
    const isBad = fill === COLORS.badFill;
    const isAwaken = fill === COLORS.awakenFill || fill === COLORS.awakenHover;

    const rimTL = isDisabled
        ? COLORS.disabledBorder
        : isGoldCta
            ? CYBER.gold
            : isActiveTeal
                ? CYBER.cyan
                : isGood
                    ? COLORS.goodBorder
                    : isBad
                        ? CYBER.crimson
                        : isAwaken
                            ? COLORS.awakenBorder
                            : borderColor === COLORS.brightGold
                                ? CYBER.cyan
                                : borderColor;
    const rimBR = isDisabled
        ? COLORS.disabledBorder
        : isGoldCta
            ? CYBER.cyan
            : isActiveTeal || borderColor === COLORS.brightGold
                ? CYBER.gold
                : isGood
                    ? CYBER.cyanMid
                    : isBad
                        ? CYBER.gold
                        : isAwaken
                            ? CYBER.cyan
                            : borderColor === COLORS.btnBorder
                                ? CYBER.tick
                                : borderColor;

    // Crisp pixel-block neon halo behind major CTA & active buttons (zero rounded blur)
    if (isButton && !isDisabled && (isGoldCta || isActiveTeal || isAwaken)) {
        cmds.push({
            id: `${id}-aura`,
            kind: 'rect',
            x: rx,
            y: ry + 2,
            w: rw + 12,
            h: rh + 12,
            fill: isGoldCta ? CYBER.gold : isAwaken ? COLORS.awakenBorder : CYBER.cyan,
            alpha: isGoldCta ? 0.16 : 0.13,
            radius: 0,
        });
    }

    const coreFill = isGoldCta
        ? (fill === COLORS.ctaHover ? '#b88228' : '#a1701e')
        : fill;
    const innerBezel = isDisabled
        ? '#2a2b30'
        : isGoldCta
            ? '#5c4114'
            : isActiveTeal
                ? CYBER.cyanDim
                : isGood
                    ? '#1f4f3c'
                    : isBad
                        ? '#572233'
                        : isAwaken
                            ? '#3d285e'
                            : '#32343b';
    const lipCol = opts.lip ?? LIP_FOR_FILL[fill] ?? COLORS.btnLip;
    const pixel = opts.pixel ?? (Math.min(rw, rh) <= 44 ? 3 : 4);
    const steps = Math.min(rw, rh) >= 72 ? 3 : 2;
    const lipH = raised ? Math.max(3, Math.round(opts.lipHeight ?? (isButton ? 5 : 4))) : 0;
    const ledCol = !isDisabled && rw >= 56 && rh >= 38
        ? (isGoldCta || isBad ? CYBER.crimson : isActiveTeal ? CYBER.cyan : isGood ? COLORS.goodBright : rimTL)
        : undefined;

    pushCyberPixelPlate(cmds, `${id}-body`, {
        x: rx,
        y: ry,
        w: rw,
        h: rh,
        fill: coreFill,
        rimTL,
        rimBR,
        hiColor: !isDisabled ? (isGoldCta ? COLORS.ctaHi : hiColor) : undefined,
        laserColor: !isDisabled && rh >= 34 ? (isGoldCta ? COLORS.ctaHi : rimTL) : undefined,
        bezelColor: innerBezel,
        lipColor: lipCol,
        lipHeight: lipH,
        pixel,
        steps,
        shadow: raised,
        rivets: opts.rivets,
        rivetColor: opts.rivetColor ?? rimTL,
        ledColor: ledCol,
        telemetryColors: isButton && !isDisabled && rw >= 260 && rh >= 56
            ? [CYBER.crimson, CYBER.cyan, CYBER.gold]
            : undefined,
    });
}

/** Chunky 12×12 pixel icon with black outline shell (exact CombatHudIcons craft). */
export function pushIcon(
    cmds: DrawCommand[],
    id: string,
    kind: OutOfMatchIconKind,
    cx: number,
    cy: number,
    bodyColor: string = COLORS.ink,
    cell = 2.5,
) {
    const pixels = outOfMatchIconPixels(kind);
    const ox = cx - (OUT_ICON_GRID * cell) * 0.5 + cell * 0.5;
    const oy = cy - (OUT_ICON_GRID * cell) * 0.5 + cell * 0.5;
    const graphicsCommands: DrawCommand[] = [];
    for (let i = 0; i < pixels.length; i++) {
        const p = pixels[i];
        graphicsCommands.push({
            id: `${id}-${i}`,
            kind: 'rect',
            x: ox + p.col * cell,
            y: oy + p.row * cell,
            w: cell,
            h: cell,
            fill: p.body ? bodyColor : COLORS.black,
            radius: 0,
        });
    }
    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `${kind}:${bodyColor}:${cell}:${Math.round(cx)}:${Math.round(cy)}`,
        graphicsCommands,
    });
}

/** Chunky segmented pixel progress bar (all subcommands opaque for Cocos batching). */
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
    dimColor: string = '#1b2130',
) {
    const count = Math.max(1, max);
    const gap = 3;
    const segW = Math.max(4, (w - (count + 1) * gap) / count);
    const segH = Math.max(4, h - 6);
    const startX = x - w * 0.5 + gap + segW * 0.5;
    const graphicsCommands: DrawCommand[] = [
        { id: `${id}-ol`, kind: 'rect', x, y, w: w + 8, h: h + 8, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-bdr`, kind: 'rect', x, y, w: w + 4, h: h + 4, fill: COLORS.readoutBorder, radius: 0 },
        { id: `${id}-bg`, kind: 'rect', x, y, w, h, fill: COLORS.black, radius: 0 },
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
            radius: 0,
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
                radius: 0,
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

/** Open floating Cyberpunk Pixel-Art tactical page header — stepped cyan/gold pixel horizon rail. */
export function stationHeader(
    cmds: DrawCommand[],
    heading: string,
    sub: string,
    y = 144,
    h = 68,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const cy = Math.round(y + safe.top);
    const hw = 256;
    const lineY = cy + Math.round(h * 0.05);
    cmds.push({
        id: 'out-hdr-mist', kind: 'rect',
        x: 360, y: cy, w: 536, h: h - 10,
        fill: CYBER.deckBg, alpha: 0.56, radius: 0,
    });
    // Stepped dual-tone Cyberpunk Pixel horizon rail beneath title
    pushPixelSteppedRail(cmds, 'out-hdr-rail', 360 - hw, 360 + hw, 56, lineY - 4, lineY + 2, CYBER.gold, CYBER.cyan, 3);
    // Chunky pixel optical lock pips flanking title
    cmds.push({
        id: 'out-hdr-pips',
        kind: 'graphicsBatch',
        fill: `hpips:${cy}:${h}`,
        graphicsCommands: [
            { id: 'out-hdr-pl-o', kind: 'rect', x: 360 - hw + 10, y: cy - Math.round(h * 0.18), w: 12, h: 12, fill: PX_OUTLINE, radius: 0 },
            { id: 'out-hdr-pl-i', kind: 'rect', x: 360 - hw + 10, y: cy - Math.round(h * 0.18), w: 6, h: 6, fill: CYBER.crimson, radius: 0 },
            { id: 'out-hdr-pr-o', kind: 'rect', x: 360 + hw - 10, y: cy - Math.round(h * 0.18), w: 12, h: 12, fill: PX_OUTLINE, radius: 0 },
            { id: 'out-hdr-pr-i', kind: 'rect', x: 360 + hw - 10, y: cy - Math.round(h * 0.18), w: 6, h: 6, fill: CYBER.cyan, radius: 0 },
        ],
    });
    cmds.push({ id: 'out-title-glc', kind: 'text', x: 363, y: cy - Math.round(h * 0.20), text: heading, size: h >= 64 ? 28 : 25, bold: true, fill: CYBER.cyanMid, alpha: 0.45 });
    shadowText(cmds, 'out-title', 360, cy - Math.round(h * 0.20), heading, h >= 64 ? 28 : 25, CYBER.gold);
    shadowText(cmds, 'out-sub', 360, cy + Math.round(h * 0.29), sub, 14, '#d8dbe2');
}

/**
 * Dual-mode My Heroes twilight pixel-dungeon backdrop:
 * - Cocos (`hasLive3dBackdrop: true`): keeps center 3D hero/weapon showcase crystal-clear
 *   while framing the viewport with dark-purple dungeon brick pilasters & glowing arcane deck rails.
 * - Canvas Preview (`!hasLive3dBackdrop`): renders a rich 2D My Heroes purple stone dungeon
 *   corridor with glowing violet-cyan boss portal, flickering wall soul-flames, and fiery lobby aura.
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
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.28 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: state.lobbyInfoOpen ? 0.50 : 0.24,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 540, h: 4, fill: CYBER.cyan, alpha: 0.72, radius: 0 });
        } else if (heroTab === 'roster') {
            const { deckTop } = heroDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const topH = 226 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.36 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.54,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 4, fill: previewHero.accent, alpha: 0.72, radius: 0 });
        } else if (weaponScreen) {
            const { deckTop } = heroDeckMetrics(h, safe);
            const topH = 180 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.36 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.54,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 4, fill: previewW.color, alpha: 0.72, radius: 0 });
        } else if (page === 'hero-detail' || page === 'weapon-detail') {
            const { deckTop } = detailDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const railColor = page === 'hero-detail' ? previewHero.accent : previewW.color;
            const topH = 158 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.38 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.56,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 640, h: 4, fill: railColor, alpha: 0.76, radius: 0 });
        } else if (page === 'results') {
            const winBot = topOff + Math.round(lerp(340, 536, t) + eh * 0.35);
            const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
            const topH = 188 + topOff;
            cmds.push({
                id: 'live3d-top-scrim', kind: 'rect',
                x: 360, y: topH * 0.5, w: 720, h: topH, fill: won ? '#2d2e33' : '#3b242c', alpha: 0.40,
            });
            const deckH = Math.max(120, h - winBot);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: winBot + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.52,
            });
        } else {
            cmds.push({ id: 'live3d-full-scrim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss, alpha: 0.44 });
        }
        return;
    }

    // 2D Illustrated Neutral Monochrome Concrete-Steel Cyber-Pixel Corridor Backdrop
    cmds.push({ id: 'out-bg', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss });

    const vx = 360;
    const vy = Math.round(h * 0.25);
    const botY = h;
    const trackCols = ['#44454a', '#4e5056', '#585a61', '#62646c'];
    const batch: DrawCommand[] = [];

    // Stepped neutral concrete-gray architectural arches receding toward luminous silver-white portal
    const ribs = [
        { scale: 1.0, wall: '#323338', arch: '#424348', hi: '#787a82' },
        { scale: 0.76, wall: '#3a3b40', arch: '#4c4d54', hi: '#8a8c94' },
        { scale: 0.56, wall: '#43444a', arch: '#575860', hi: '#9c9ea6' },
        { scale: 0.38, wall: '#4e4f56', arch: '#64666e', hi: '#b2b4bc' },
        { scale: 0.23, wall: '#5a5c64', arch: '#73757e', hi: '#c9cbd2' },
    ];
    for (let i = 0; i < ribs.length; i++) {
        const r = ribs[i];
        const rw = Math.round(720 * r.scale);
        const rh = Math.round(h * 0.68 * r.scale);
        const ry = Math.round(vy + rh * 0.18);
        batch.push({ id: `bg-arch-o-${i}`, kind: 'rect', x: vx, y: ry, w: rw, h: rh, fill: COLORS.black, radius: 0 });
        batch.push({ id: `bg-arch-b-${i}`, kind: 'rect', x: vx, y: ry, w: Math.max(12, rw - 24), h: Math.max(12, rh - 18), fill: r.arch, radius: 0 });
        batch.push({ id: `bg-arch-v-${i}`, kind: 'rect', x: vx, y: ry + 8, w: Math.max(10, rw - 52), h: Math.max(10, rh - 36), fill: r.wall, radius: 0 });
        batch.push({ id: `bg-arch-hi-${i}`, kind: 'rect', x: vx, y: ry - rh * 0.5 + 12, w: Math.max(8, rw - 34), h: 4, fill: r.hi, radius: 0 });
    }

    // Luminous monochrome silver-white sanctuary gate at vanishing point
    batch.push({ id: 'bg-portal-o', kind: 'rect', x: vx, y: vy + 18, w: 112, h: 116, fill: COLORS.black, radius: 0 });
    batch.push({ id: 'bg-portal-r', kind: 'rect', x: vx, y: vy + 18, w: 100, h: 104, fill: '#757780', radius: 0 });
    batch.push({ id: 'bg-portal-c', kind: 'rect', x: vx, y: vy + 18, w: 80, h: 84, fill: '#b5b8c0', radius: 0 });
    batch.push({ id: 'bg-portal-g', kind: 'rect', x: vx, y: vy + 18, w: 50, h: 56, fill: '#eceef2', radius: 0 });

    // Perspective neutral concrete slate floor with warm gold & charcoal curbs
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
        batch.push({ id: `bg-plat-${s}`, kind: 'rect', x: vx, y: ym, w: platW, h: sh, fill: '#35363b', radius: 0 });
        batch.push({ id: `bg-road-${s}`, kind: 'rect', x: vx, y: ym, w: roadW, h: sh, fill: col, radius: 0 });

        const curbW = Math.max(5, Math.round(roadW * 0.028));
        const curbCol = s % 2 === 0 ? COLORS.gold : '#47484f';
        batch.push({ id: `bg-cl-${s}`, kind: 'rect', x: vx - roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });
        batch.push({ id: `bg-cr-${s}`, kind: 'rect', x: vx + roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });

        const laneOff = roadW * 0.167;
        batch.push({ id: `bg-dl-${s}`, kind: 'rect', x: vx - laneOff, y: ym, w: 2, h: sh, fill: '#7a7c85', radius: 0 });
        batch.push({ id: `bg-dr-${s}`, kind: 'rect', x: vx + laneOff, y: ym, w: 2, h: sh, fill: '#7a7c85', radius: 0 });
        if (s % 2 === 0) {
            batch.push({ id: `bg-rail-${s}`, kind: 'rect', x: vx, y: ym, w: Math.max(3, Math.round(roadW * 0.016)), h: sh * 0.68, fill: '#e0e2e8', radius: 0 });
        }
    }

    cmds.push({
        id: 'out-2d-tunnel',
        kind: 'graphicsBatch',
        fill: `tunnel2d-go:${h}`,
        graphicsCommands: batch,
    });

    // Subtle champagne-gold hairline frame glow at left & right edges
    cmds.push({ id: 'out-2d-edge-l', kind: 'rect', x: 2, y: h * 0.5, w: 3, h, fill: COLORS.gold, alpha: 0.22 });
    cmds.push({ id: 'out-2d-edge-r', kind: 'rect', x: 718, y: h * 0.5, w: 3, h, fill: COLORS.gold, alpha: 0.22 });

    // 4 Glowing cyan soul-fire wall torches on the dungeon pillars
    const lampSpots = [
        { x: 66, y: Math.round(h * 0.34), s: 1.15 },
        { x: 654, y: Math.round(h * 0.34), s: 1.15 },
        { x: 148, y: Math.round(h * 0.30), s: 0.9 },
        { x: 572, y: Math.round(h * 0.30), s: 0.9 },
    ];
    for (let i = 0; i < lampSpots.length; i++) {
        const l = lampSpots[i];
        const pulse = 1 + Math.sin(clock * 3.1 + i * 1.1) * 0.12;
        const haloS = Math.round(52 * l.s * pulse / 4) * 4;
        cmds.push({
            id: `out-lmp-halo-${i}`,
            kind: 'rect',
            x: l.x,
            y: l.y,
            w: haloS,
            h: haloS,
            fill: COLORS.cyan,
            alpha: 0.16,
            radius: 0,
        });
        soulFlame(cmds, `out-lmp-flame-${i}`, l.x, l.y, l.s, 'cyan');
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
        // Chunky stepped-pixel floor energy pad beneath hero squad
        cmds.push({ id: 'out-2d-hero-flame', kind: 'rect', x: 360, y: heroY + 48, w: 204, h: 36, fill: COLORS.flameOrange, alpha: 0.22, radius: 0 });
        cmds.push({ id: 'out-2d-hero-pad', kind: 'rect', x: 360, y: heroY + 48, w: 148, h: 24, fill: COLORS.brightGold, alpha: 0.30, radius: 0 });
        cmds.push({ id: 'out-2d-hero-sh', kind: 'rect', x: 360, y: heroY + 48, w: 96, h: 14, fill: COLORS.black, alpha: 0.72, radius: 0 });
        cmds.push({ id: 'out-2d-hero-fl', kind: 'image', x: 292, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.92 });
        cmds.push({ id: 'out-2d-hero-fr', kind: 'image', x: 428, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.92 });
        cmds.push({ id: 'out-2d-hero-fish', kind: 'image', x: 360, y: heroY, w: 108, h: 108, asset: heroAsset });
        cmds.push({ id: 'out-2d-hero-wp', kind: 'image', x: 404, y: heroY + 10, w: 58, h: 58, asset: equippedW.asset });

        const wpColor = equippedW.color;
        const cx = 198;
        const cy = Math.round(heroY + 14 + Math.sin(clock * 2.8) * 5);
        cmds.push({ id: 'out-2d-crate-glow', kind: 'rect', x: cx, y: cy + 28, w: 72, h: 16, fill: wpColor, alpha: 0.34, radius: 0 });
        raritySlot(cmds, 'out-2d-crate', cx, cy, 52, 52, wpColor, '#121621');
        cmds.push({ id: 'out-2d-crate-wp', kind: 'image', x: cx, y: cy, w: 44, h: 44, asset: equippedW.asset });
    } else if (page === 'results') {
        const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
        const resY = Math.round(lerp(250, 340, t) + eh * 0.2);
        cmds.push({
            id: 'out-2d-res-aura',
            kind: 'rect',
            x: 360,
            y: resY,
            w: 228,
            h: 104,
            fill: won ? COLORS.brightGold : COLORS.badBright,
            alpha: 0.22,
            radius: 0,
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

    // Floating pixel arcane & soul-fire embers
    for (let i = 0; i < 8; i++) {
        const phase = (clock * (0.18 + (i % 3) * 0.06) + i * 0.29) % 1;
        const mx = 100 + ((i * 83) % 520) + Math.sin(clock * 1.4 + i) * 16;
        const my = Math.round(lerp(180, h - 180, 1 - phase));
        const ms = 5 + (i % 3) * 3;
        cmds.push({
            id: `out-mote-${i}`,
            kind: 'rect',
            x: mx,
            y: my,
            w: ms,
            h: ms,
            fill: i % 3 === 0 ? COLORS.cyanBright : i % 3 === 1 ? COLORS.arcaneBright : COLORS.brightGold,
            alpha: 0.40 + (i % 2) * 0.20,
            radius: 0,
        });
    }

    if (page !== 'lobby' && heroTab !== 'roster' && !weaponScreen && page !== 'hero-detail' && page !== 'weapon-detail' && page !== 'results') {
        cmds.push({ id: 'out-dim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss, alpha: 0.36 });
    }
    if (page === 'lobby') {
        const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen), safe);
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'lobby-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: state.lobbyInfoOpen ? 0.52 : 0.24 });
        cmds.push({ id: 'lobby-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 540, h: 4, fill: CYBER.cyan, alpha: 0.72, radius: 0 });
    } else if (page === 'hero-detail' || page === 'weapon-detail') {
        const { deckTop } = detailDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const railColor = page === 'hero-detail' ? previewHero.accent : previewW.color;
        const deckH = Math.max(120, h - deckTop);
        const topH = 158 + topOff;
        cmds.push({ id: 'det-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.36 });
        cmds.push({ id: 'det-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.54 });
        cmds.push({ id: 'det-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 640, h: 4, fill: railColor, alpha: 0.76, radius: 0 });
    } else if (heroTab === 'roster') {
        const { deckTop } = heroDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const deckH = Math.max(120, h - deckTop);
        const topH = 226 + topOff;
        cmds.push({ id: 'hero-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.32 });
        cmds.push({ id: 'hero-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.50 });
        cmds.push({ id: 'hero-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 4, fill: previewHero.accent, alpha: 0.72, radius: 0 });
    } else if (weaponScreen) {
        const { deckTop } = heroDeckMetrics(h, safe);
        const deckH = Math.max(120, h - deckTop);
        const topH = 180 + topOff;
        cmds.push({ id: 'wp-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.32 });
        cmds.push({ id: 'wp-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.50 });
        cmds.push({ id: 'wp-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 4, fill: previewW.color, alpha: 0.72, radius: 0 });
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
 * Shared Cyberpunk large-modal shell:
 * - Full-screen dark backdrop mask + 4 non-overlapping safe-clamped mask click bands (`${closeHitId}-mask-*`)
 * - Asymmetric 45° chamfered dark carbon modal panel with dual-tone cyan/gold neon rim
 * - Standardized top-right `✕` close button anchored to the upper-right corner of the modal background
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

    // 1. Soft neutral charcoal backdrop mask
    cmds.push({
        id: `${idPrefix}-scrim`,
        kind: 'rect',
        x: 360,
        y: h * 0.5,
        w: 720,
        h,
        fill: '#18181c',
        alpha: 0.52,
        radius: 0,
    });

    // 4 non-overlapping safe-area-clamped outer mask click strips (clicking dark shadow closes modal)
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

    // 2. Stepped-Pixel Cyberpunk Modal Terminal Body (neutral graphite-silver + softened neon rim)
    const borderCol = opts.border ?? CYBER.cyan;
    const counterCol = opts.accent ?? CYBER.gold;
    pushCyberPixelPlate(cmds, `${idPrefix}-panel`, {
        x: cx,
        y: cy,
        w: clampedW,
        h: clampedH,
        fill: '#2f3036',
        rimTL: borderCol,
        rimBR: counterCol,
        bezelColor: '#484a52',
        lipColor: '#1e1f24',
        lipHeight: 6,
        pixel: 4,
        steps: 4,
        shadow: true,
        laserColor: borderCol,
        ledColor: CYBER.crimson,
        telemetryColors: [CYBER.crimson, CYBER.cyan, CYBER.gold],
        scanTint: '#393b42',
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
        closeHot ? COLORS.badFill : '#42444c',
        closeHot ? CYBER.crimson : CYBER.cyanMid,
        closeHot ? COLORS.badHi : CYBER.cyan,
        { raised: true, pixelDots: true, pixel: 3, lipHeight: 4 },
    );
    shadowText(cmds, `${idPrefix}-close-x`, closeX, closeHot ? closeY - 1 : closeY, '✕', 20, closeHot ? COLORS.ink : CYBER.gold);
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

    // Translucent carbon-obsidian top pixel cyberdeck header + stepped cyan/gold pixel horizon rail
    cmds.push({ id: 'top-bar-bg', kind: 'rect', x: 360, y: bgH * 0.5, w: 720, h: bgH, fill: CYBER.deckBg, alpha: 0.80, radius: 0 });
    cmds.push({ id: 'top-bar-scan', kind: 'rect', x: 360, y: bgH - 22, w: 720, h: 2, fill: CYBER.cyan, alpha: 0.08, radius: 0 });
    const railLow = bgH + 2;
    const railHigh = bgH - 4;
    pushPixelSteppedRail(cmds, 'top-rail', 0, 720, 88, railLow, railHigh, CYBER.gold, CYBER.cyan, 4);

    // Show Stages & Archive as compact home-tier icon keys alongside Leaderboard & Settings
    const showHomeShortcuts = activePage === 'lobby' || activePage === 'stages' || activePage === 'archive' || stagesOpen || archiveOpen;
    const podW = showHomeShortcuts ? 164 : 192;
    const riceX = (showHomeShortcuts ? 104 : 120) + leftShift;
    const visaX = (showHomeShortcuts ? 280 : 336) + leftShift;
    const iconOff = showHomeShortcuts ? 54 : 64;
    const txtOff = showHomeShortcuts ? 16 : 18;
    const valSize = showHomeShortcuts ? 20 : 22;

    const drawCurrencyPod = (
        id: string,
        cx: number,
        rimTL: string,
        rimBR: string,
        ledCol: string,
        icon: OutOfMatchIconKind,
        icoCol: string,
        label: string,
        val: string,
        valCol: string,
    ) => {
        const pw = podW;
        const ph = 48;
        pushCyberPixelPlate(cmds, `${id}-pod`, {
            x: cx,
            y,
            w: pw,
            h: ph,
            fill: CYBER.plateBg,
            rimTL,
            rimBR,
            bezelColor: '#464850',
            lipColor: '#1f2025',
            lipHeight: 3,
            pixel: 3,
            steps: 2,
            shadow: false,
            ledColor: ledCol,
        });
        pushIcon(cmds, `${id}-ico`, icon, cx - iconOff, y, icoCol, showHomeShortcuts ? 2.2 : 2.4);
        text(cmds, `${id}-label`, cx + txtOff, y - 12, label, 11, rimTL);
        shadowText(cmds, `${id}-val`, cx + txtOff, y + 9, val, valSize, valCol);
    };

    drawCurrencyPod('top-rice', riceX, CYBER.gold, CYBER.cyanMid, CYBER.crimson, 'rice', CYBER.gold, '米饭', String(meta.rice), CYBER.gold);
    drawCurrencyPod('top-visa', visaX, CYBER.cyan, CYBER.gold, CYBER.cyan, 'visa', COLORS.cyanBright, 'VISA核心', String(meta.visaCores), COLORS.ink);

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
        framePlaque(
            cmds,
            id,
            kx,
            hot ? y - 1 : y,
            dim,
            dim,
            active ? COLORS.activeFill : hot ? COLORS.btnHover : COLORS.btnFill,
            active || hot ? CYBER.cyan : baseBorder,
            active || hot ? COLORS.ctaHi : baseBorder,
            { raised: true, lipHeight: 5, pixel: 3, pixelDots: true },
        );
        pushIcon(cmds, `${id}-ico`, icon, kx, y - 7, active || hot ? CYBER.cyan : baseIconCol, 2.0);
        text(cmds, `${id}-txt`, kx, y + 13, label, 11, active || hot ? CYBER.gold : COLORS.cream);
        hits.push({ id: hitId, x0: kx - hitHalfW, x1: kx + hitHalfW, y0: 18 + topOff, y1: 84 + topOff });
    };

    if (showHomeShortcuts) {
        drawTopIconKey('top-stg', 'stages', 468 - rightShift, 'map', '关卡', activePage === 'stages' || stagesOpen, CYBER.cyanMid, COLORS.cyanBright, 30);
        drawTopIconKey('top-arc', 'archive', 532 - rightShift, 'medal', '成就', activePage === 'archive' || archiveOpen, CYBER.gold, CYBER.gold, 30);
        drawTopIconKey('top-lb', 'leaderboard', 596 - rightShift, 'trophy', '排行', false, CYBER.gold, CYBER.gold, 30);
        drawTopIconKey('top-set', 'settings', 660 - rightShift, 'gear', '设置', settingsOpen, COLORS.btnBorder, COLORS.arcaneBright, 30);
    } else {
        drawTopIconKey('top-lb', 'leaderboard', 576 - rightShift, 'trophy', '排行', false, CYBER.gold, CYBER.gold, 32);
        drawTopIconKey('top-set', 'settings', 656 - rightShift, 'gear', '设置', activePage === 'settings' || settingsOpen, COLORS.btnBorder, COLORS.arcaneBright, 32);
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

    const NAV = {
        deckBg: '#26262a',
        deckInner: '#323338',
        cyan: '#5ce6f0',
        cyanMid: '#49cad6',
        cyanDim: '#3a464a',
        gold: COLORS.brightGold,
        crimson: '#ff668c',
        slotBg: '#323338',
        slotHoverBg: '#42444c',
        slotBorder: '#6e7078',
        slotTick: '#989ba3',
        activeBg: '#3c4347',
        divider: '#52545c',
    } as const;

    // 1. Cyberdeck Pixel-Art carbon-obsidian chassis + crisp pixel CRT scanlines
    cmds.push({ id: 'nav-deck-bg', kind: 'rect', x: 360, y: navTop + bgH * 0.5, w: 720, h: bgH, fill: NAV.deckBg, alpha: 0.94, radius: 0 });
    cmds.push({ id: 'nav-deck-topband', kind: 'rect', x: 360, y: navTop + 10, w: 720, h: 16, fill: NAV.deckInner, alpha: 0.72, radius: 0 });
    cmds.push({ id: 'nav-deck-glow', kind: 'rect', x: 360, y: navTop + 4, w: 720, h: 8, fill: NAV.cyan, alpha: 0.10 + pulse * 0.04, radius: 0 });
    cmds.push({ id: 'nav-deck-scan0', kind: 'rect', x: 360, y: navTop + 32, w: 720, h: 2, fill: NAV.cyan, alpha: 0.07, radius: 0 });
    cmds.push({ id: 'nav-deck-scan1', kind: 'rect', x: 360, y: navTop + 68, w: 720, h: 2, fill: NAV.cyan, alpha: 0.06, radius: 0 });

    // Stepped-pixel asymmetric horizon rail (zero smooth diagonal lines)
    const wingY = navTop - 4;
    const busY = navTop + 2;
    pushPixelSteppedRail(cmds, 'nav-rail', 0, 720, 88, wingY, busY, NAV.gold, NAV.cyan, 4);

    // Wing pixel hazard ticks batched into a single draw call
    const wingTicks: DrawCommand[] = [];
    for (let k = 0; k < 4; k++) {
        wingTicks.push({ id: `nav-wt-l${k}`, kind: 'rect', x: 14 + k * 8, y: wingY + 7, w: 4, h: 4, fill: k === 0 ? NAV.crimson : NAV.gold, radius: 0 });
        wingTicks.push({ id: `nav-wt-r${k}`, kind: 'rect', x: 706 - k * 8, y: wingY + 7, w: 4, h: 4, fill: k === 0 ? NAV.crimson : NAV.gold, radius: 0 });
    }
    cmds.push({ id: 'nav-deck-ticks', kind: 'graphicsBatch', fill: `nav-wt:${Math.round(wingY)}`, graphicsCommands: wingTicks });

    const weaponScreen = isWeaponMainScreen(activePage, heroTab);
    const tabs: Array<[OutOfMatchPage, string, OutOfMatchIconKind, string]> = [
        ['lobby', '大厅', 'station', '01'],
        ['heroes', '英雄', 'hero', '02'],
        ['weapons', '武器', 'armory', '03'],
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

    // Pixel circuit connectors between adjacent modules
    for (let i = 0; i < tabs.length - 1; i++) {
        const cxMid = Math.round(firstX + (i + 0.5) * stepX);
        cmds.push({ id: `nav-conn-${i}-line`, kind: 'rect', x: cxMid, y: dockY + 2, w: 3, h: 44, fill: NAV.divider, radius: 0 });
        cmds.push({ id: `nav-conn-${i}-node`, kind: 'rect', x: cxMid, y: dockY + 2, w: 7, h: 7, fill: NAV.cyan, alpha: 0.55, radius: 0 });
    }

    for (let i = 0; i < tabs.length; i++) {
        const [page, label, icon, code] = tabs[i];
        const x = Math.round(firstX + i * stepX);
        const active = page === 'weapons'
            ? weaponScreen
            : page === 'heroes'
                ? (!weaponScreen && (activePage === 'heroes' || activePage === 'talents'))
                : activePage === page;
        const hot = isHot(hover, x, dockY, navW, OUT_UI.navH);

        if (active) {
            const w = navW - 4;
            const plateH = 78;
            const cy = dockY - 7;
            const x0 = Math.round(x - w * 0.5);
            const x1 = x0 + w;
            const y0 = Math.round(cy - plateH * 0.5);
            const y1 = y0 + plateH;

            // Crisp pixel-block holographic glow & dock energy bridge (zero ellipses)
            cmds.push({ id: `nav-${page}-aura-c`, kind: 'rect', x, y: cy + 2, w: w + 16, h: plateH + 14, fill: NAV.cyan, alpha: 0.12 + pulse * 0.05, radius: 0 });
            cmds.push({ id: `nav-${page}-bridge`, kind: 'rect', x, y: busY, w: w + 20, h: 4, fill: NAV.cyan, alpha: 0.85 + pulse * 0.15, radius: 0 });

            // Stepped-pixel Cyber-Armor Cartridge with Cyan TL <-> Gold BR pixel rim + 3D bottom lip
            pushCyberPixelPlate(cmds, `nav-${page}-plate`, {
                x,
                y: cy,
                w,
                h: plateH,
                fill: NAV.activeBg,
                rimTL: NAV.cyan,
                rimBR: NAV.gold,
                bezelColor: NAV.cyanDim,
                lipColor: '#222429',
                lipHeight: 5,
                pixel: 4,
                steps: 3,
                shadow: true,
                laserColor: NAV.cyan,
                ledColor: NAV.crimson,
                scanTint: '#485057',
            });

            // 3-block pixel neon power bar along bottom of active cartridge
            cmds.push({
                id: `nav-${page}-pbar`,
                kind: 'graphicsBatch',
                fill: `nav-pb:${x}:${y1}:${w}`,
                graphicsCommands: [
                    { id: `nav-${page}-pb0`, kind: 'rect', x: x - 26, y: y1 - 10, w: 12, h: 4, fill: NAV.crimson, radius: 0 },
                    { id: `nav-${page}-pb1`, kind: 'rect', x: x + 4, y: y1 - 10, w: 40, h: 4, fill: NAV.cyan, radius: 0 },
                    { id: `nav-${page}-pb2`, kind: 'rect', x: x + 36, y: y1 - 10, w: 16, h: 4, fill: NAV.gold, radius: 0 },
                ],
            });

            // Pixel-block crimson LED glow + icon backing glow
            cmds.push({ id: `nav-${page}-led-gl`, kind: 'rect', x: x0 + 11, y: y1 - 10, w: 12, h: 12, fill: NAV.crimson, alpha: 0.24 + pulse * 0.14, radius: 0 });
            cmds.push({ id: `nav-${page}-ico-gl`, kind: 'rect', x, y: cy - 12, w: Math.round(44 * compactScale), h: 28, fill: NAV.cyan, alpha: 0.14 + pulse * 0.05, radius: 0 });

            // Tactical module code (01..03)
            text(cmds, `nav-${page}-code`, x1 - 16, y0 + 13, code, 10, NAV.cyan, 0.94);

            // Chromatic pixel-split icon
            pushIcon(cmds, `nav-${page}-ico-glc`, icon, x + 3, cy - 12, NAV.cyanMid, 2.45 * compactScale);
            pushIcon(cmds, `nav-${page}-ico`, icon, x, cy - 12, COLORS.ctaHi, 2.45 * compactScale);

            // Crisp active label with hard pixel shadow
            cmds.push({ id: `nav-${page}-txt-sh`, kind: 'text', x: x + 2, y: cy + 17, text: label, size: 17, bold: true, fill: PX_OUTLINE });
            cmds.push({ id: `nav-${page}-txt`, kind: 'text', x, y: cy + 15, text: label, size: 17, bold: true, fill: COLORS.ink });
        } else {
            const w = navW - 10;
            const plateH = 66;
            const cy = hot ? dockY - 1 : dockY + 2;
            const x1 = Math.round(x + w * 0.5);
            const y0 = Math.round(cy - plateH * 0.5);
            const y1 = y0 + plateH;

            if (hot) {
                cmds.push({ id: `nav-${page}-hot-gl`, kind: 'rect', x, y: cy, w: w + 10, h: plateH + 8, fill: NAV.cyan, alpha: 0.14, radius: 0 });
            }

            pushCyberPixelPlate(cmds, `nav-${page}-plate`, {
                x,
                y: cy,
                w,
                h: plateH,
                fill: hot ? NAV.slotHoverBg : NAV.slotBg,
                rimTL: hot ? NAV.cyan : NAV.slotTick,
                rimBR: hot ? NAV.gold : NAV.slotBorder,
                bezelColor: '#42444c',
                lipColor: '#202126',
                lipHeight: hot ? 4 : 2,
                pixel: 3,
                steps: 2,
                shadow: false,
                ledColor: hot ? NAV.cyan : '#5e6069',
            });

            cmds.push({ id: `nav-${page}-trk`, kind: 'rect', x: x + 2, y: y1 - 8, w: hot ? 52 : 36, h: 3, fill: hot ? NAV.cyan : '#595b63', radius: 0 });
            text(cmds, `nav-${page}-code`, x1 - 14, y0 + 12, code, 9, hot ? NAV.cyan : '#9b9ea6', hot ? 0.95 : 0.88);
            pushIcon(
                cmds,
                `nav-${page}-ico`,
                icon,
                x,
                cy - 10,
                hot ? COLORS.cyanBright : COLORS.muted,
                2.15 * compactScale,
            );
            shadowText(cmds, `nav-${page}-txt`, x, cy + 15, label, 15, hot ? COLORS.ink : '#d4d6dc');
        }

        // First-time hero / weapon unlock visual cue when player earns enough VISA cores
        if (
            page === 'heroes'
            && !active
            && meta
            && meta.tutorial?.completed
            && meta.visaCores >= 3
            && meta.unlockedHeroes.length <= 1
        ) {
            const dotX = Math.round(x + navW * 0.5 - 24);
            const dotY = Math.round(dockY - 26);
            cmds.push({
                id: 'nav-heroes-new-bg',
                kind: 'rect',
                x: dotX,
                y: dotY,
                w: 58,
                h: 20,
                fill: '#6e4910',
                stroke: CYBER.gold,
                line: 2,
                radius: 0,
            });
            text(cmds, 'nav-heroes-new-txt', dotX, dotY, '可解锁!', 11, '#fff6d6');
        }
        if (
            page === 'weapons'
            && !active
            && meta
            && meta.tutorial?.completed
            && meta.visaCores >= 2
            && meta.unlockedWeapons.length <= 1
        ) {
            const dotX = Math.round(x + navW * 0.5 - 24);
            const dotY = Math.round(dockY - 26);
            cmds.push({
                id: 'nav-weapons-new-bg',
                kind: 'rect',
                x: dotX,
                y: dotY,
                w: 58,
                h: 20,
                fill: '#6e4910',
                stroke: CYBER.gold,
                line: 2,
                radius: 0,
            });
            text(cmds, 'nav-weapons-new-txt', dotX, dotY, '可解锁!', 11, '#fff6d6');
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

