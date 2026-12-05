import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { OUT_ICON_GRID, outOfMatchIconPixels, type OutOfMatchIconKind } from './OutOfMatchIcons';
import {
    ARMORY_DEFS, BLESSING_DEFS, TALENT_DEFS, computeMetaOverview, getArmoryDef,
    getHeroAwakenCost, getHeroDef, getHeroLevel, getHeroUpgradeCost, getStageDef,
    getStageTheme, getTalentAwakenCost, getTalentUpgradeCost, getWeaponAwakenCost,
    getWeaponLevel, getWeaponUpgradeCost, isWeaponUnlocked, type MetaSave, type TalentId,
} from '../../meta/index';
import {
    OUT_UI, type HeroTab, type HeroViewportRect, type OutOfMatchHit,
    type OutOfMatchPage, type OutOfMatchState,
} from './OutOfMatchTypes';
import { getSafeAreaInsets, resolveSafeArea, type SafeAreaInsets } from '../SafeArea';

export const CYBER = Object.freeze({
    deckBg: '#06080e',
    deckInner: '#0c111d',
    plateBg: '#0b0f18',
    plateRaised: '#111827',
    activeBg: '#0d1826',
    activeBand: '#142336',
    cyan: '#00f0ff',
    cyanMid: '#24c8d8',
    cyanDim: '#103b4a',
    gold: '#f5d27a',
    goldMid: '#d9ab4c',
    goldDeep: '#2b2110',
    crimson: '#ff2a6d',
    crimsonDim: '#471226',
    steel: '#24304a',
    tick: '#3f537a',
    divider: '#1b2438',
});

export const COLORS = Object.freeze({
    black: '#05070c',
    shadow: '#04060a',
    abyss: '#070a10',
    dungeonDark: '#0b0f18',
    dungeonBrick: '#121826',
    dungeonBrickHi: '#1c2538',
    well: '#090d16',
    readoutFill: '#0d1320',
    readoutBorder: '#24304a',
    readoutHi: '#3f537a',
    navy: '#101624',
    btnFill: '#121929',
    btnHover: '#17263a',
    btnBorder: '#35486b',
    btnHi: '#6ef2ec',
    btnLip: '#080c14',
    activeFill: '#0e2c3a',
    activeLip: '#071822',
    ctaFill: '#b88422',
    ctaHover: '#cf972e',
    ctaBorder: '#f7d883',
    ctaHi: '#fff4cc',
    ctaLip: '#4a3108',
    goodFill: '#114a34',
    goodBorder: '#3ef09a',
    goodHi: '#b8ffdc',
    goodLip: '#082419',
    badFill: '#6e162e',
    badBorder: '#ff2a6d',
    badHi: '#ff94b6',
    badLip: '#330814',
    disabledFill: '#121621',
    disabledBorder: '#242c3e',
    disabledHi: '#3a4660',
    disabledLip: '#090b12',
    cyan: '#00f0ff',
    cyanBright: '#6ef2ec',
    soulBlue: '#24c8d8',
    arcane: '#5e76a6',
    arcaneBright: '#a4bee8',
    ink: '#f5f8fc',
    cream: '#eef3fa',
    muted: '#93a3bf',
    dim: '#5c6b88',
    gold: '#d9ab4c',
    brightGold: '#f5d27a',
    flameOrange: '#c9882c',
    goodBright: '#5df5a8',
    badBright: '#ff6b96',
    awakenFill: '#3b1f63',
    awakenHover: '#4e2982',
    awakenBorder: '#c996ff',
    awakenHi: '#ebd9ff',
    awakenLip: '#1e0e33',
    awakenBright: '#d9b8ff',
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
    [COLORS.navy]: '#0b0e14',
    '#163845': '#0a1c24',
    '#381e26': '#1c0e13',
    '#1f3654': '#0e1929',
    '#1c2230': '#0d1018',
    '#1a2130': '#0c1018',
    '#172c26': '#0b1714',
    '#2e1620': '#170a10',
    '#241836': '#120c1c',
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
) {
    cmds.push({ id, kind: 'text', x, y, text: value, size, bold: true, fill, alpha });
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
) {
    cmds.push({ id: `${id}-sh`, kind: 'text', x: x + 2, y: y + 2, text: value, size, bold: true, fill: COLORS.black, alpha });
    cmds.push({ id, kind: 'text', x, y, text: value, size, bold: true, fill, alpha });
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
 * Cyberpunk circular medallion slot (for square portraits/icons) or chamfered cyber-well (for wide metric cards).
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
    const isCircle = Math.abs(w - h) <= 6;
    if (isCircle) {
        cmds.push({
            id,
            kind: 'ellipse',
            x,
            y,
            w: w + 4,
            h: h + 4,
            fill: wellFill,
            stroke: rarityColor,
            line: 2,
            alpha: 0.86,
        });
        cmds.push({
            id: `${id}-gl`,
            kind: 'ellipse',
            x,
            y,
            w: w + 10,
            h: h + 10,
            fill: rarityColor,
            alpha: 0.10,
        });
    } else {
        const x0 = x - w * 0.5;
        const x1 = x + w * 0.5;
        const y0 = y - h * 0.5;
        const y1 = y + h * 0.5;
        const tick = Math.min(10, Math.round(Math.min(w, h) * 0.22));
        cmds.push({
            id,
            kind: 'rect',
            x,
            y,
            w,
            h,
            fill: wellFill,
            stroke: CYBER.steel,
            line: 1,
            radius: 0,
            alpha: 0.78,
        });
        cmds.push({ id: `${id}-tlh`, kind: 'line', x: x0, y: y0, x2: x0 + tick, y2: y0, stroke: rarityColor, line: 2 });
        cmds.push({ id: `${id}-tlv`, kind: 'line', x: x0, y: y0, x2: x0, y2: y0 + tick, stroke: rarityColor, line: 2 });
        cmds.push({ id: `${id}-brh`, kind: 'line', x: x1 - tick, y: y1, x2: x1, y2: y1, stroke: rarityColor, line: 2, alpha: 0.85 });
        cmds.push({ id: `${id}-brv`, kind: 'line', x: x1, y: y1 - tick, x2: x1, y2: y1, stroke: rarityColor, line: 2, alpha: 0.85 });
    }
}

/** Sleek Cyberpunk telemetry divider (`── ◆ // TITLE // ◆ ──`). */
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
    const half = w * 0.5;
    const labelGap = Math.min(half - 28, Math.max(58, label.length * 9 + 22));
    const segW = Math.max(14, half - labelGap);
    const leftX = x - labelGap - segW * 0.5;
    const rightX = x + labelGap + segW * 0.5;
    cmds.push({
        id: `${id}-ll`, kind: 'rect', x: leftX, y, w: segW, h: 1.5, fill: lineColor, alpha: 0.58, radius: 0,
    });
    cmds.push({
        id: `${id}-rl`, kind: 'rect', x: rightX, y, w: segW, h: 1.5, fill: lineColor, alpha: 0.58, radius: 0,
    });
    cmds.push({
        id: `${id}-ld`, kind: 'rect', x: x - labelGap + 4, y, w: 6, h: 6, fill: CYBER.cyan, radius: 0,
    });
    cmds.push({
        id: `${id}-rd`, kind: 'rect', x: x + labelGap - 4, y, w: 6, h: 6, fill: color, radius: 0,
    });
    shadowText(cmds, `${id}-txt`, x, y, label, 14, color);
}

/**
 * Cyberpunk × Gilded Obsidian tactical frame & button renderer:
 * - Raised / Interactive (`raised: true` or `pixelDots: true`): asymmetric 45° chamfered cyber-armor plate
 *   (top-left & bottom-right diagonal cuts) with dual-tone neon vector rim strokes, top laser strip,
 *   and micro crimson/cyan signal LED — matching the Cyberdeck Tabbar aesthetic.
 * - Quiet Cards / Status Readouts (`raised: false` && `!pixelDots`): airy translucent dark carbon plate
 *   with crisp corner neon brackets & side laser accent (zero heavy boxy clutter).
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
    const x0 = rx - rw * 0.5;
    const x1 = rx + rw * 0.5;
    const y0 = ry - rh * 0.5;
    const y1 = ry + rh * 0.5;

    // 1. Quiet translucent cyber-glass readout panels & inline status strips
    if (!raised && !isButton) {
        const isTinyPill = rh <= 28;
        const accent = borderColor === COLORS.readoutBorder ? CYBER.cyanMid : borderColor;
        cmds.push({
            id: `${id}-body`,
            kind: 'rect',
            x: rx,
            y: ry,
            w: rw,
            h: rh,
            fill,
            stroke: isTinyPill ? borderColor : CYBER.steel,
            line: 1,
            alpha: opts.alpha ?? 0.86,
            radius: 0,
        });
        if (isTinyPill) {
            cmds.push({
                id: `${id}-lbar`,
                kind: 'rect',
                x: x0 + 2,
                y: ry,
                w: 3,
                h: Math.max(8, rh - 4),
                fill: accent,
                alpha: 0.9,
                radius: 0,
            });
            cmds.push({
                id: `${id}-rbar`,
                kind: 'rect',
                x: x1 - 2,
                y: ry,
                w: 3,
                h: Math.max(8, rh - 4),
                fill: accent,
                alpha: 0.45,
                radius: 0,
            });
            return;
        }
        const tk = Math.max(7, Math.min(14, Math.round(Math.min(rw, rh) * 0.24)));
        // Top-left & bottom-right neon L-reticles + left telemetry accent bar
        cmds.push({ id: `${id}-tlh`, kind: 'line', x: x0, y: y0, x2: x0 + tk, y2: y0, stroke: accent, line: 2 });
        cmds.push({ id: `${id}-tlv`, kind: 'line', x: x0, y: y0, x2: x0, y2: y0 + tk, stroke: accent, line: 2 });
        cmds.push({ id: `${id}-brh`, kind: 'line', x: x1 - tk, y: y1, x2: x1, y2: y1, stroke: accent, line: 2, alpha: 0.85 });
        cmds.push({ id: `${id}-brv`, kind: 'line', x: x1, y: y1 - tk, x2: x1, y2: y1, stroke: accent, line: 2, alpha: 0.85 });
        cmds.push({
            id: `${id}-lbar`,
            kind: 'rect',
            x: x0 + 2,
            y: ry,
            w: 3,
            h: Math.max(12, rh - tk * 1.4),
            fill: accent,
            alpha: 0.55,
            radius: 0,
        });
        if (opts.soulFlames && rw >= 180 && rh >= 48) {
            cmds.push({ id: `${id}-led0`, kind: 'rect', x: x1 - 10, y: y0 + 10, w: 5, h: 5, fill: CYBER.crimson, radius: 0 });
            cmds.push({ id: `${id}-led1`, kind: 'rect', x: x0 + 10, y: y1 - 10, w: 5, h: 5, fill: CYBER.cyan, radius: 0 });
        }
        return;
    }

    // 2. Raised / Interactive Asymmetric 45° Cyberpunk Chamfered Plate
    const cut = Math.max(6, Math.min(15, Math.round(Math.min(rw, rh) * 0.22)));
    const isGoldCta = fill === COLORS.ctaFill || fill === COLORS.ctaHover;
    const isActiveTeal = fill === COLORS.activeFill;
    const isDisabled = fill === COLORS.disabledFill;
    const isGood = fill === COLORS.goodFill || fill === '#172c26';
    const isBad = fill === COLORS.badFill;
    const isAwaken = fill === COLORS.awakenFill || fill === COLORS.awakenHover;

    // Dual-tone Cyberpunk rim pairing (TL primary neon <-> BR counter-accent)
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

    // Subtle holographic glow behind major CTA & active buttons
    if (isButton && !isDisabled && (isGoldCta || isActiveTeal || isAwaken)) {
        cmds.push({
            id: `${id}-aura`,
            kind: 'rect',
            x: rx,
            y: ry + 1,
            w: rw + 8,
            h: rh + 6,
            fill: isGoldCta ? CYBER.gold : isAwaken ? COLORS.awakenBorder : CYBER.cyan,
            alpha: isGoldCta ? 0.14 : 0.11,
            radius: 4,
        });
    }

    const coreFill = isGoldCta
        ? (fill === COLORS.ctaHover ? '#8f6416' : '#785212')
        : fill;
    const innerBezel = isDisabled
        ? '#181e2c'
        : isGoldCta
            ? '#3d2908'
            : isActiveTeal
                ? CYBER.cyanDim
                : '#192338';

    const sub: DrawCommand[] = [];
    // Crisp dark cyber drop shadow
    if (raised) {
        pushCyberChamferSlices(sub, `${id}-sh`, rx + 1, ry + 3, rw + 1, rh, cut, COLORS.shadow, 2);
    }
    // Outer bezel + core chamfered body
    pushCyberChamferSlices(sub, `${id}-bd`, rx, ry, rw, rh, cut, innerBezel, 1);
    pushCyberChamferSlices(sub, `${id}-in`, rx, ry, Math.max(8, rw - 4), Math.max(8, rh - 4), Math.max(4, cut - 2), coreFill, 1);

    // Subtle upper cyber-band gloss & laser edge strip
    if (rh >= 34 && !isDisabled) {
        const bandW = Math.max(16, rw - cut - 12);
        sub.push({
            id: `${id}-laser`,
            kind: 'rect',
            x: rx + cut * 0.35,
            y: y0 + 3,
            w: bandW,
            h: isButton ? 2.5 : 2,
            fill: isGoldCta ? COLORS.ctaHi : rimTL,
            radius: 0,
        });
    }

    // Bottom-left micro signal LED + wide CTA 3-segment telemetry bar
    if (!isDisabled && rw >= 52 && rh >= 36) {
        const ledCol = isGoldCta || isBad ? CYBER.crimson : isActiveTeal ? CYBER.cyan : isGood ? COLORS.goodBright : rimTL;
        sub.push({
            id: `${id}-led`,
            kind: 'rect',
            x: x0 + 9,
            y: y1 - 8,
            w: isButton ? 5 : 4,
            h: isButton ? 5 : 4,
            fill: ledCol,
            radius: 0,
        });
        if (isButton && rw >= 260 && rh >= 56) {
            const barY = y1 - 8;
            sub.push(
                { id: `${id}-tb0`, kind: 'rect', x: rx - 46, y: barY, w: 18, h: 3, fill: CYBER.crimson, radius: 0 },
                { id: `${id}-tb1`, kind: 'rect', x: rx + 2, y: barY, w: 66, h: 3, fill: CYBER.cyan, radius: 0 },
                { id: `${id}-tb2`, kind: 'rect', x: rx + 52, y: barY, w: 22, h: 3, fill: CYBER.gold, radius: 0 },
            );
        }
    }

    cmds.push({
        id: `${id}-body`,
        kind: 'graphicsBatch',
        fill: `cfp:${rx}:${ry}:${rw}:${rh}:${cut}:${coreFill}:${rimTL}:${rimBR}:${isButton ? 1 : 0}`,
        graphicsCommands: sub,
    });

    // Razor-sharp 45° vector neon perimeter lines (TL primary <-> BR counter-accent)
    const lwMain = isButton ? 2 : 1.5;
    const lwDiag = isButton ? 2.5 : 2;
    cmds.push({ id: `${id}-e-tl`, kind: 'line', x: x0, y: y0 + cut, x2: x0 + cut, y2: y0, stroke: rimTL, line: lwDiag });
    cmds.push({ id: `${id}-e-t`, kind: 'line', x: x0 + cut, y: y0, x2: x1, y2: y0, stroke: rimTL, line: lwMain, alpha: 0.92 });
    cmds.push({ id: `${id}-e-l`, kind: 'line', x: x0, y: y0 + cut, x2: x0, y2: y1, stroke: rimTL, line: 1.5, alpha: 0.72 });
    cmds.push({ id: `${id}-e-r`, kind: 'line', x: x1, y: y0, x2: x1, y2: y1 - cut, stroke: rimBR, line: 1.5, alpha: 0.78 });
    cmds.push({ id: `${id}-e-br`, kind: 'line', x: x1, y: y1 - cut, x2: x1 - cut, y2: y1, stroke: rimBR, line: lwDiag });
    cmds.push({ id: `${id}-e-b`, kind: 'line', x: x0, y: y1, x2: x1 - cut, y2: y1, stroke: rimBR, line: lwMain, alpha: 0.88 });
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

    framePlaque(
        cmds,
        `btn-${id}`,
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
    if (opts.icon) {
        const iconCell = h >= 68 ? 2.8 : 2.3;
        const iconX = x - w * 0.5 + Math.min(40, Math.round(h * 0.55));
        pushIcon(cmds, `btn-${id}-ico`, opts.icon, iconX, textY, opts.iconColor ?? labelColor, iconCell);
        const txtX = x + 16;
        if (opts.sub) {
            shadowText(cmds, `btn-${id}-txt`, txtX, textY - 12, label, size, labelColor);
            text(cmds, `btn-${id}-sub`, txtX, textY + 18, opts.sub, Math.max(14, Math.round(size * 0.48)), opts.subColor ?? COLORS.ctaHi);
        } else {
            shadowText(cmds, `btn-${id}-txt`, txtX, textY, label, size, labelColor);
        }
    } else if (opts.sub) {
        shadowText(cmds, `btn-${id}-txt`, x, textY - 12, label, size, labelColor);
        text(cmds, `btn-${id}-sub`, x, textY + 18, opts.sub, Math.max(14, Math.round(size * 0.48)), opts.subColor ?? COLORS.ctaHi);
    } else {
        shadowText(cmds, `btn-${id}-txt`, x, textY, label, size, labelColor);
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
    const t = layoutT(usableHeight(h, s));
    const headerY = 126 + s.top;
    const botEdge = h - s.bottom - Math.round(lerp(14, 24, t));
    const gap = Math.round(lerp(8, 12, t));
    const actionH = Math.round(lerp(66, 84, t));
    const actionY = botEdge - Math.floor(actionH * 0.5);
    const actionTop = actionY - Math.floor(actionH * 0.5);

    const passiveH = Math.round(lerp(82, 114, t));
    const passiveY = actionTop - gap - Math.floor(passiveH * 0.5);
    const passiveTop = passiveY - Math.floor(passiveH * 0.5);

    const statRowH = Math.round(lerp(62, 84, t));
    const statGap = Math.round(lerp(8, 10, t));
    const statRow1Y = passiveTop - gap - Math.floor(statRowH * 0.5);
    const statRow0Y = statRow1Y - statRowH - statGap;
    const statTop = statRow0Y - Math.floor(statRowH * 0.5);

    const progH = Math.round(lerp(56, 72, t));
    const progY = statTop - gap - Math.floor(progH * 0.5);
    const deckTop = progY - Math.floor(progH * 0.5) - Math.round(lerp(8, 12, t));

    return {
        h, t, headerY, botEdge, gap,
        actionH, actionY, actionTop,
        passiveH, passiveY, passiveTop,
        statRowH, statGap, statRow0Y, statRow1Y, statTop,
        progH, progY, deckTop,
    };
}

/** Interactive full-width 3D voxel showcase viewport inside Hero / Weapon Detail Pages. */
export function detailShowcaseViewport(playH = 1280, safe?: Partial<SafeAreaInsets> | null): HeroViewportRect {
    const h = Math.max(960, Math.round(playH));
    const s = resolveSafeArea(safe, h);
    const { deckTop } = detailDeckMetrics(h, s);
    const x0 = 36;
    const x1 = 684;
    const y0 = 158 + s.top;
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

/** Open floating Cyberpunk tactical page header — stepped cyan/gold telemetry horizon, zero boxy clutter. */
export function stationHeader(
    cmds: DrawCommand[],
    heading: string,
    sub: string,
    y = 144,
    h = 68,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const cy = y + safe.top;
    const hw = 256;
    const lineY = cy + Math.round(h * 0.05);
    cmds.push({
        id: 'out-hdr-mist', kind: 'rect',
        x: 360, y: cy, w: 536, h: h - 10,
        fill: CYBER.deckBg, alpha: 0.48, radius: 0,
    });
    // Stepped dual-tone Cyberpunk horizon rail beneath title
    cmds.push({ id: 'out-hdr-line-l', kind: 'line', x: 360 - hw, y: lineY - 4, x2: 360 - hw + 56, y2: lineY - 4, stroke: CYBER.gold, line: 1.5, alpha: 0.8 });
    cmds.push({ id: 'out-hdr-line-ld', kind: 'line', x: 360 - hw + 56, y: lineY - 4, x2: 360 - hw + 64, y2: lineY + 2, stroke: CYBER.cyan, line: 1.5, alpha: 0.85 });
    cmds.push({ id: 'out-hdr-line', kind: 'line', x: 360 - hw + 64, y: lineY + 2, x2: 360 + hw - 64, y2: lineY + 2, stroke: CYBER.cyan, line: 1.5, alpha: 0.72 });
    cmds.push({ id: 'out-hdr-line-rd', kind: 'line', x: 360 + hw - 64, y: lineY + 2, x2: 360 + hw - 56, y2: lineY - 4, stroke: CYBER.cyan, line: 1.5, alpha: 0.85 });
    cmds.push({ id: 'out-hdr-line-r', kind: 'line', x: 360 + hw - 56, y: lineY - 4, x2: 360 + hw, y2: lineY - 4, stroke: CYBER.gold, line: 1.5, alpha: 0.8 });
    // Micro optical lock pips flanking title
    cmds.push({ id: 'out-hdr-pip-l', kind: 'rect', x: 360 - hw + 8, y: cy - Math.round(h * 0.18), w: 5, h: 5, fill: CYBER.crimson, radius: 0 });
    cmds.push({ id: 'out-hdr-pip-r', kind: 'rect', x: 360 + hw - 8, y: cy - Math.round(h * 0.18), w: 5, h: 5, fill: CYBER.cyan, radius: 0 });
    cmds.push({ id: 'out-title-glc', kind: 'text', x: 362, y: cy - Math.round(h * 0.20), text: heading, size: h >= 64 ? 28 : 25, bold: true, fill: CYBER.cyanMid, alpha: 0.42 });
    shadowText(cmds, 'out-title', 360, cy - Math.round(h * 0.20), heading, h >= 64 ? 28 : 25, CYBER.gold);
    shadowText(cmds, 'out-sub', 360, cy + Math.round(h * 0.29), sub, 14, '#9dd9e6');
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
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.42 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: state.lobbyInfoOpen ? 0.68 : 0.34,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 540, h: 1.5, fill: CYBER.cyan, alpha: 0.58, radius: 0 });
        } else if (heroTab === 'roster') {
            const { deckTop } = heroDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const topH = 226 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.54 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.72,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 2, fill: previewHero.accent, alpha: 0.65, radius: 1 });
        } else if (weaponScreen) {
            const { deckTop } = heroDeckMetrics(h, safe);
            const topH = 180 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.54 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.72,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 2, fill: previewW.color, alpha: 0.65, radius: 1 });
        } else if (page === 'hero-detail' || page === 'weapon-detail') {
            const { deckTop } = detailDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const railColor = page === 'hero-detail' ? previewHero.accent : previewW.color;
            const topH = 158 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.56 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.78,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 640, h: 2, fill: railColor, alpha: 0.78, radius: 1 });
        } else if (page === 'results') {
            const winBot = topOff + Math.round(lerp(340, 536, t) + eh * 0.35);
            const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
            const topH = 188 + topOff;
            cmds.push({
                id: 'live3d-top-scrim', kind: 'rect',
                x: 360, y: topH * 0.5, w: 720, h: topH, fill: won ? '#10141f' : '#210e15', alpha: 0.52,
            });
            const deckH = Math.max(120, h - winBot);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: winBot + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.68,
            });
        } else {
            cmds.push({ id: 'live3d-full-scrim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss, alpha: 0.62 });
        }
        return;
    }

    // 2D Illustrated Gilded Obsidian Corridor Backdrop (Canvas preview & fallback)
    cmds.push({ id: 'out-bg', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss });

    const vx = 360;
    const vy = Math.round(h * 0.25);
    const botY = h;
    const trackCols = ['#121620', '#161b26', '#1b212f', '#212838'];
    const batch: DrawCommand[] = [];

    // Stepped cool-obsidian architectural arches receding toward the frost-cyan & gold sanctuary portal
    const ribs = [
        { scale: 1.0, wall: '#0f121a', arch: '#191e2b', hi: '#303950' },
        { scale: 0.76, wall: '#121620', arch: '#1f2536', hi: '#3b4661' },
        { scale: 0.56, wall: '#151a26', arch: '#252c40', hi: '#485575' },
        { scale: 0.38, wall: '#191f2e', arch: '#2d354d', hi: '#5a698f' },
        { scale: 0.23, wall: '#1e2538', arch: '#36405c', hi: '#7385b0' },
    ];
    for (let i = 0; i < ribs.length; i++) {
        const r = ribs[i];
        const rw = Math.round(720 * r.scale);
        const rh = Math.round(h * 0.68 * r.scale);
        const ry = Math.round(vy + rh * 0.18);
        batch.push({ id: `bg-arch-o-${i}`, kind: 'rect', x: vx, y: ry, w: rw, h: rh, fill: COLORS.black, radius: 0 });
        batch.push({ id: `bg-arch-b-${i}`, kind: 'rect', x: vx, y: ry, w: Math.max(12, rw - 24), h: Math.max(12, rh - 18), fill: r.arch, radius: 0 });
        batch.push({ id: `bg-arch-v-${i}`, kind: 'rect', x: vx, y: ry + 8, w: Math.max(10, rw - 52), h: Math.max(10, rh - 36), fill: r.wall, radius: 0 });
        batch.push({ id: `bg-arch-hi-${i}`, kind: 'rect', x: vx, y: ry - rh * 0.5 + 12, w: Math.max(8, rw - 34), h: 3, fill: r.hi, radius: 0 });
    }

    // Restrained glacier-cyan & champagne-gold sanctuary gate at vanishing point
    batch.push({ id: 'bg-portal-o', kind: 'rect', x: vx, y: vy + 18, w: 112, h: 116, fill: COLORS.black, radius: 0 });
    batch.push({ id: 'bg-portal-r', kind: 'rect', x: vx, y: vy + 18, w: 100, h: 104, fill: '#2a364d', radius: 0 });
    batch.push({ id: 'bg-portal-c', kind: 'rect', x: vx, y: vy + 18, w: 80, h: 84, fill: '#195463', radius: 0 });
    batch.push({ id: 'bg-portal-g', kind: 'rect', x: vx, y: vy + 18, w: 50, h: 56, fill: '#4ce8e0', radius: 0 });

    // Perspective obsidian slate floor with subtle champagne-gold runner curbs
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
        batch.push({ id: `bg-plat-${s}`, kind: 'rect', x: vx, y: ym, w: platW, h: sh, fill: '#10141d', radius: 0 });
        batch.push({ id: `bg-road-${s}`, kind: 'rect', x: vx, y: ym, w: roadW, h: sh, fill: col, radius: 0 });

        const curbW = Math.max(5, Math.round(roadW * 0.028));
        const curbCol = s % 2 === 0 ? COLORS.gold : '#232938';
        batch.push({ id: `bg-cl-${s}`, kind: 'rect', x: vx - roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });
        batch.push({ id: `bg-cr-${s}`, kind: 'rect', x: vx + roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });

        const laneOff = roadW * 0.167;
        batch.push({ id: `bg-dl-${s}`, kind: 'rect', x: vx - laneOff, y: ym, w: 2, h: sh, fill: '#313a4f', radius: 0 });
        batch.push({ id: `bg-dr-${s}`, kind: 'rect', x: vx + laneOff, y: ym, w: 2, h: sh, fill: '#313a4f', radius: 0 });
        if (s % 2 === 0) {
            batch.push({ id: `bg-rail-${s}`, kind: 'rect', x: vx, y: ym, w: Math.max(3, Math.round(roadW * 0.016)), h: sh * 0.68, fill: '#3cd6cf', radius: 0 });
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
        const pulse = 1 + Math.sin(clock * 3.1 + i * 1.1) * 0.14;
        cmds.push({
            id: `out-lmp-halo-${i}`,
            kind: 'ellipse',
            x: l.x,
            y: l.y,
            w: Math.round(58 * l.s * pulse),
            h: Math.round(58 * l.s * pulse),
            fill: COLORS.cyan,
            alpha: 0.18,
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

        const heroY = stageCenterY + 38 + Math.sin(clock * 2.4) * 4;
        // Fiery golden-orange ground slash aura inspired by My Heroes cover banner
        cmds.push({ id: 'out-2d-hero-flame', kind: 'ellipse', x: 360, y: heroY + 48, w: 204, h: 48, fill: COLORS.flameOrange, alpha: 0.24 });
        cmds.push({ id: 'out-2d-hero-pad', kind: 'ellipse', x: 360, y: heroY + 48, w: 146, h: 32, fill: COLORS.brightGold, alpha: 0.32 });
        cmds.push({ id: 'out-2d-hero-sh', kind: 'ellipse', x: 360, y: heroY + 46, w: 96, h: 20, fill: COLORS.black, alpha: 0.72 });
        cmds.push({ id: 'out-2d-hero-fl', kind: 'image', x: 292, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.92 });
        cmds.push({ id: 'out-2d-hero-fr', kind: 'image', x: 428, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.92 });
        cmds.push({ id: 'out-2d-hero-fish', kind: 'image', x: 360, y: heroY, w: 108, h: 108, asset: heroAsset });
        cmds.push({ id: 'out-2d-hero-wp', kind: 'image', x: 404, y: heroY + 10, w: 58, h: 58, asset: equippedW.asset });

        const wpColor = equippedW.color;
        const cx = 198;
        const cy = heroY + 14 + Math.sin(clock * 2.8) * 5;
        cmds.push({ id: 'out-2d-crate-glow', kind: 'ellipse', x: cx, y: cy + 28, w: 78, h: 22, fill: wpColor, alpha: 0.38 });
        raritySlot(cmds, 'out-2d-crate', cx, cy, 52, 52, wpColor, '#121621');
        cmds.push({ id: 'out-2d-crate-wp', kind: 'image', x: cx, y: cy, w: 44, h: 44, asset: equippedW.asset });
    } else if (page === 'results') {
        const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
        const resY = Math.round(lerp(250, 340, t) + eh * 0.2);
        cmds.push({
            id: 'out-2d-res-aura',
            kind: 'ellipse',
            x: 360,
            y: resY,
            w: 236,
            h: 116,
            fill: won ? COLORS.brightGold : COLORS.badBright,
            alpha: 0.26,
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
        cmds.push({ id: 'out-dim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss, alpha: 0.56 });
    }
    if (page === 'lobby') {
        const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen), safe);
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'lobby-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: state.lobbyInfoOpen ? 0.70 : 0.36 });
        cmds.push({ id: 'lobby-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 540, h: 1.5, fill: CYBER.cyan, alpha: 0.58, radius: 0 });
    } else if (page === 'hero-detail' || page === 'weapon-detail') {
        const { deckTop } = detailDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const railColor = page === 'hero-detail' ? previewHero.accent : previewW.color;
        const deckH = Math.max(120, h - deckTop);
        const topH = 158 + topOff;
        cmds.push({ id: 'det-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.56 });
        cmds.push({ id: 'det-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.78 });
        cmds.push({ id: 'det-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 640, h: 2, fill: railColor, alpha: 0.78, radius: 1 });
    } else if (heroTab === 'roster') {
        const { deckTop } = heroDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const deckH = Math.max(120, h - deckTop);
        const topH = 226 + topOff;
        cmds.push({ id: 'hero-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.52 });
        cmds.push({ id: 'hero-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.72 });
        cmds.push({ id: 'hero-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 2, fill: previewHero.accent, alpha: 0.65, radius: 1 });
    } else if (weaponScreen) {
        const { deckTop } = heroDeckMetrics(h, safe);
        const deckH = Math.max(120, h - deckTop);
        const topH = 180 + topOff;
        cmds.push({ id: 'wp-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.52 });
        cmds.push({ id: 'wp-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.72 });
        cmds.push({ id: 'wp-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 620, h: 2, fill: previewW.color, alpha: 0.65, radius: 1 });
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
    const clampedW = Math.min(panelW, 720 - safe.left - safe.right - 20);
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

    // 1. Dark translucent backdrop mask
    cmds.push({
        id: `${idPrefix}-scrim`,
        kind: 'rect',
        x: 360,
        y: h * 0.5,
        w: 720,
        h,
        fill: CYBER.deckBg,
        alpha: 0.72,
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

    // 2. Asymmetric 45° chamfered Cyberpunk modal body
    const cut = 18;
    const borderCol = opts.border ?? CYBER.cyan;
    const counterCol = opts.accent ?? CYBER.gold;
    const sub: DrawCommand[] = [];
    pushCyberChamferSlices(sub, `${idPrefix}-sh`, cx + 2, cy + 5, clampedW + 4, clampedH, cut, COLORS.shadow, 2);
    pushCyberChamferSlices(sub, `${idPrefix}-bd`, cx, cy, clampedW, clampedH, cut, '#102938', 1);
    pushCyberChamferSlices(sub, `${idPrefix}-in`, cx, cy, clampedW - 4, clampedH - 4, cut - 2, '#0a0f1a', 1);
    sub.push(
        { id: `${idPrefix}-laser`, kind: 'rect', x: cx - 12, y: y0 + 3, w: clampedW - cut - 76, h: 2.5, fill: borderCol, radius: 0 },
        { id: `${idPrefix}-led0`, kind: 'rect', x: x0 + 12, y: y1 - 11, w: 5, h: 5, fill: CYBER.crimson, radius: 0 },
        { id: `${idPrefix}-led1`, kind: 'rect', x: x0 + 22, y: y1 - 11, w: 14, h: 3, fill: CYBER.cyan, radius: 0 },
    );
    cmds.push({
        id: `${idPrefix}-panel`,
        kind: 'graphicsBatch',
        fill: `cmod:${cx}:${cy}:${clampedW}:${clampedH}:${borderCol}:${counterCol}`,
        graphicsCommands: sub,
    });
    cmds.push({ id: `${idPrefix}-e-tl`, kind: 'line', x: x0, y: y0 + cut, x2: x0 + cut, y2: y0, stroke: borderCol, line: 2.5 });
    cmds.push({ id: `${idPrefix}-e-t`, kind: 'line', x: x0 + cut, y: y0, x2: x1, y2: y0, stroke: borderCol, line: 2, alpha: 0.92 });
    cmds.push({ id: `${idPrefix}-e-l`, kind: 'line', x: x0, y: y0 + cut, x2: x0, y2: y1, stroke: borderCol, line: 1.5, alpha: 0.72 });
    cmds.push({ id: `${idPrefix}-e-r`, kind: 'line', x: x1, y: y0, x2: x1, y2: y1 - cut, stroke: counterCol, line: 1.5, alpha: 0.78 });
    cmds.push({ id: `${idPrefix}-e-br`, kind: 'line', x: x1, y: y1 - cut, x2: x1 - cut, y2: y1, stroke: counterCol, line: 2.5 });
    cmds.push({ id: `${idPrefix}-e-b`, kind: 'line', x: x0, y: y1, x2: x1 - cut, y2: y1, stroke: counterCol, line: 2, alpha: 0.88 });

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
        closeHot ? COLORS.badFill : '#151c2c',
        closeHot ? CYBER.crimson : CYBER.cyanMid,
        closeHot ? COLORS.badHi : CYBER.cyan,
        { raised: true, pixelDots: true },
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

    // Translucent carbon-obsidian top cyberdeck header + inverted stepped cyan/gold horizon rail
    cmds.push({ id: 'top-bar-bg', kind: 'rect', x: 360, y: bgH * 0.5, w: 720, h: bgH, fill: CYBER.deckBg, alpha: 0.72 });
    cmds.push({ id: 'top-bar-scan', kind: 'rect', x: 360, y: bgH - 22, w: 720, h: 1, fill: CYBER.cyan, alpha: 0.06 });
    const railLow = bgH + 2;
    const railHigh = bgH - 4;
    cmds.push({ id: 'top-rail-lw', kind: 'line', x: 0, y: railLow, x2: 88, y2: railLow, stroke: CYBER.gold, line: 1.5, alpha: 0.75 });
    cmds.push({ id: 'top-rail-ld', kind: 'line', x: 88, y: railLow, x2: 96, y2: railHigh, stroke: CYBER.cyan, line: 1.5, alpha: 0.78 });
    cmds.push({ id: 'top-rail-bus', kind: 'line', x: 96, y: railHigh, x2: 624, y2: railHigh, stroke: CYBER.cyan, line: 1.5, alpha: 0.50 });
    cmds.push({ id: 'top-rail-rd', kind: 'line', x: 624, y: railHigh, x2: 632, y2: railLow, stroke: CYBER.cyan, line: 1.5, alpha: 0.78 });
    cmds.push({ id: 'top-rail-rw', kind: 'line', x: 632, y: railLow, x2: 720, y2: railLow, stroke: CYBER.gold, line: 1.5, alpha: 0.75 });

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
        const cut = 10;
        const px0 = cx - pw * 0.5;
        const px1 = cx + pw * 0.5;
        const py0 = y - ph * 0.5;
        const py1 = y + ph * 0.5;
        const podSub: DrawCommand[] = [];
        pushCyberChamferSlices(podSub, `${id}-bd`, cx, y, pw, ph, cut, '#192338', 1);
        pushCyberChamferSlices(podSub, `${id}-in`, cx, y, pw - 3, ph - 3, cut - 2, CYBER.plateBg, 1);
        podSub.push({ id: `${id}-led`, kind: 'rect', x: px0 + 9, y: py1 - 8, w: 4, h: 4, fill: ledCol, radius: 0 });
        cmds.push({ id: `${id}-pod`, kind: 'graphicsBatch', fill: `cpod:${cx}:${y}:${pw}:${rimTL}:${rimBR}`, graphicsCommands: podSub });
        cmds.push({ id: `${id}-etl`, kind: 'line', x: px0, y: py0 + cut, x2: px0 + cut, y2: py0, stroke: rimTL, line: 2 });
        cmds.push({ id: `${id}-et`, kind: 'line', x: px0 + cut, y: py0, x2: px1, y2: py0, stroke: rimTL, line: 1.5, alpha: 0.85 });
        cmds.push({ id: `${id}-ebr`, kind: 'line', x: px1, y: py1 - cut, x2: px1 - cut, y2: py1, stroke: rimBR, line: 2 });
        cmds.push({ id: `${id}-eb`, kind: 'line', x: px0, y: py1, x2: px1 - cut, y2: py1, stroke: rimBR, line: 1.5, alpha: 0.72 });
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

/**
 * Emits horizontal 1-2px scan-slices forming an asymmetric 45° Cyberpunk chamfered plate
 * (top-left and bottom-right corners clipped) inside a single batched Graphics call.
 */
function pushCyberChamferSlices(
    target: DrawCommand[],
    idPrefix: string,
    x: number,
    y: number,
    w: number,
    h: number,
    cut: number,
    fill: string,
    step = 1,
) {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const x0 = x - hw;
    const y0 = y - hh;
    const c = Math.max(0, Math.min(Math.floor(cut), Math.floor(Math.min(w, h) * 0.42)));
    let idx = 0;

    for (let dy = 0; dy < c; dy += step) {
        const sh = Math.min(step, c - dy);
        const trimL = Math.max(0, c - dy - sh * 0.5);
        const sw = Math.max(1, w - trimL);
        target.push({
            id: `${idPrefix}-t${idx++}`,
            kind: 'rect',
            x: x0 + trimL + sw * 0.5,
            y: y0 + dy + sh * 0.5,
            w: sw,
            h: sh + 0.5,
            fill,
            radius: 0,
        });
    }

    const midH = h - c * 2;
    if (midH > 0) {
        target.push({
            id: `${idPrefix}-m`,
            kind: 'rect',
            x,
            y,
            w,
            h: midH + 0.5,
            fill,
            radius: 0,
        });
    }

    for (let dy = 0; dy < c; dy += step) {
        const sh = Math.min(step, c - dy);
        const trimR = Math.max(0, dy + sh * 0.5);
        const sw = Math.max(1, w - trimR);
        target.push({
            id: `${idPrefix}-b${idx++}`,
            kind: 'rect',
            x: x0 + sw * 0.5,
            y: y + hh - c + dy + sh * 0.5,
            w: sw,
            h: sh + 0.5,
            fill,
            radius: 0,
        });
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
) {
    if (activePage === 'blessing' || activePage === 'results' || activePage === 'hero-detail' || activePage === 'weapon-detail') return;
    const botOff = safe.bottom;
    const navTop = h - botOff - 108;
    const dockY = h - botOff - 58;
    const bgH = 108 + botOff;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.8);

    const CYBER = {
        deckBg: '#06080e',
        deckInner: '#0c111d',
        cyan: '#00f0ff',
        cyanMid: '#24c8d8',
        cyanDim: '#103b4a',
        gold: COLORS.brightGold,
        goldDeep: '#2b2110',
        crimson: '#ff2a6d',
        slotBg: '#0c101a',
        slotHoverBg: '#102130',
        slotBorder: '#24304a',
        slotTick: '#3f537a',
        activeBg: '#0d1522',
        activeBand: '#142033',
        divider: '#1b2438',
    } as const;

    // 1. Cyberdeck carbon-obsidian translucent chassis + holographic micro-scanlines
    cmds.push({ id: 'nav-deck-bg', kind: 'rect', x: 360, y: navTop + bgH * 0.5, w: 720, h: bgH, fill: CYBER.deckBg, alpha: 0.92 });
    cmds.push({ id: 'nav-deck-topband', kind: 'rect', x: 360, y: navTop + 10, w: 720, h: 16, fill: CYBER.deckInner, alpha: 0.65 });
    cmds.push({ id: 'nav-deck-glow', kind: 'rect', x: 360, y: navTop + 2, w: 720, h: 9, fill: CYBER.cyan, alpha: 0.09 + pulse * 0.03 });
    cmds.push({ id: 'nav-deck-scan0', kind: 'rect', x: 360, y: navTop + 30, w: 720, h: 1, fill: CYBER.cyan, alpha: 0.055 });
    cmds.push({ id: 'nav-deck-scan1', kind: 'rect', x: 360, y: navTop + 66, w: 720, h: 1, fill: CYBER.cyan, alpha: 0.045 });

    // Profiled asymmetric horizon rail: raised outer wing conduits dropping 45° into center bus
    const wingY = navTop - 4;
    const busY = navTop + 2;
    cmds.push({ id: 'nav-rail-lw', kind: 'line', x: 0, y: wingY, x2: 86, y2: wingY, stroke: CYBER.gold, line: 2, alpha: 0.85 });
    cmds.push({ id: 'nav-rail-ld', kind: 'line', x: 86, y: wingY, x2: 94, y2: busY, stroke: CYBER.cyan, line: 2, alpha: 0.85 });
    cmds.push({ id: 'nav-rail-bus', kind: 'line', x: 94, y: busY, x2: 626, y2: busY, stroke: CYBER.cyan, line: 1.5, alpha: 0.68 });
    cmds.push({ id: 'nav-rail-rd', kind: 'line', x: 626, y: busY, x2: 634, y2: wingY, stroke: CYBER.cyan, line: 2, alpha: 0.85 });
    cmds.push({ id: 'nav-rail-rw', kind: 'line', x: 634, y: wingY, x2: 720, y2: wingY, stroke: CYBER.gold, line: 2, alpha: 0.85 });

    // Wing telemetry hazard ticks batched into a single draw call
    const wingTicks: DrawCommand[] = [];
    for (let k = 0; k < 4; k++) {
        wingTicks.push({ id: `nav-wt-l${k}`, kind: 'rect', x: 14 + k * 7, y: wingY + 5, w: 3, h: 3, fill: k === 0 ? CYBER.crimson : CYBER.gold, radius: 0 });
        wingTicks.push({ id: `nav-wt-r${k}`, kind: 'rect', x: 706 - k * 7, y: wingY + 5, w: 3, h: 3, fill: k === 0 ? CYBER.crimson : CYBER.gold, radius: 0 });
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
    const barScale = Math.min(1.5, navW / 128);

    // Subtle vertical cyber-circuit connectors between adjacent modules
    for (let i = 0; i < tabs.length - 1; i++) {
        const cxMid = Math.round(firstX + (i + 0.5) * stepX);
        cmds.push({ id: `nav-conn-${i}-line`, kind: 'line', x: cxMid, y: dockY - 22, x2: cxMid, y2: dockY + 26, stroke: CYBER.divider, line: 1.5, alpha: 0.9 });
        cmds.push({ id: `nav-conn-${i}-node`, kind: 'rect', x: cxMid, y: dockY + 2, w: 4, h: 4, fill: CYBER.cyan, alpha: 0.42, radius: 0 });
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
            const w = navW - 2;
            const plateH = 80;
            const cy = dockY - 7;
            const cut = Math.round(13 * compactScale);
            const x0 = x - w * 0.5;
            const x1 = x + w * 0.5;
            const y0 = cy - plateH * 0.5;
            const y1 = cy + plateH * 0.5;

            // Holographic projection aura & energy dock bridge
            cmds.push({ id: `nav-${page}-aura-c`, kind: 'rect', x, y: cy + 2, w: w + 12, h: plateH + 10, fill: CYBER.cyan, alpha: 0.10 + pulse * 0.05, radius: 6 });
            cmds.push({ id: `nav-${page}-aura-g`, kind: 'ellipse', x, y: cy + 20, w: w + 6, h: 34, fill: CYBER.gold, alpha: 0.13 + pulse * 0.04 });
            cmds.push({ id: `nav-${page}-bridge`, kind: 'rect', x, y: busY, w: w + 18, h: 3, fill: CYBER.cyan, alpha: 0.75 + pulse * 0.2, radius: 1 });

            // Batched chamfered cyber-armor body (dark border + obsidian core + subtle warm cyber-gold lower deck glow + scan accent)
            const bodyCmds: DrawCommand[] = [];
            pushCyberChamferSlices(bodyCmds, `nav-${page}-sh`, x + 1, cy + 4, w + 2, plateH, cut, COLORS.black, 2);
            pushCyberChamferSlices(bodyCmds, `nav-${page}-bd`, x, cy, w, plateH, cut, CYBER.cyanDim, 1);
            pushCyberChamferSlices(bodyCmds, `nav-${page}-in`, x, cy, w - 4, plateH - 4, Math.max(4, cut - 2), CYBER.activeBg, 1);
            // Recessed header & gilded cyber-core strip
            bodyCmds.push({ id: `nav-${page}-hd`, kind: 'rect', x: x + cut * 0.45, y: y0 + 10, w: w - cut - 10, h: 12, fill: CYBER.activeBand, radius: 0 });
            bodyCmds.push({ id: `nav-${page}-core`, kind: 'rect', x: x - 4, y: y1 - 15, w: w - cut - 14, h: 16, fill: CYBER.goldDeep, radius: 0 });
            // Top neon laser strip
            bodyCmds.push({ id: `nav-${page}-laser`, kind: 'rect', x: x + cut * 0.35, y: y0 + 3, w: Math.max(24, w - cut - 16), h: 3, fill: CYBER.cyan, radius: 0 });
            // Bottom-left signal lock crimson LED
            bodyCmds.push({ id: `nav-${page}-led`, kind: 'rect', x: x0 + 10, y: y1 - 10, w: 5, h: 5, fill: CYBER.crimson, radius: 0 });
            // 3-segment neon power telemetry bar (crimson + electric cyan + cyber gold)
            const barY = y1 - 9;
            const s1 = Math.round(10 * barScale);
            const s2 = Math.round(40 * barScale);
            const s3 = Math.round(14 * barScale);
            bodyCmds.push({ id: `nav-${page}-pb0`, kind: 'rect', x: x - Math.round(22 * barScale), y: barY, w: s1, h: 3, fill: CYBER.crimson, radius: 0 });
            bodyCmds.push({ id: `nav-${page}-pb1`, kind: 'rect', x: x + Math.round(6 * barScale), y: barY, w: s2, h: 3, fill: CYBER.cyan, radius: 0 });
            bodyCmds.push({ id: `nav-${page}-pb2`, kind: 'rect', x: x + Math.round(37 * barScale), y: barY, w: s3, h: 3, fill: CYBER.gold, radius: 0 });

            cmds.push({
                id: `nav-${page}-plate`,
                kind: 'graphicsBatch',
                fill: `cyber-act:${x}:${cy}:${w}:${plateH}:${cut}`,
                graphicsCommands: bodyCmds,
            });

            // Dual-tone razor-sharp 45° vector neon perimeter (Electric Cyan TL <-> Cyber Gold BR)
            cmds.push({ id: `nav-${page}-e-tl`, kind: 'line', x: x0, y: y0 + cut, x2: x0 + cut, y2: y0, stroke: CYBER.cyan, line: 2.5 });
            cmds.push({ id: `nav-${page}-e-t`, kind: 'line', x: x0 + cut, y: y0, x2: x1, y2: y0, stroke: CYBER.cyan, line: 2 });
            cmds.push({ id: `nav-${page}-e-l`, kind: 'line', x: x0, y: y0 + cut, x2: x0, y2: y1, stroke: CYBER.cyanMid, line: 2, alpha: 0.9 });
            cmds.push({ id: `nav-${page}-e-r`, kind: 'line', x: x1, y: y0, x2: x1, y2: y1 - cut, stroke: CYBER.gold, line: 2, alpha: 0.92 });
            cmds.push({ id: `nav-${page}-e-br`, kind: 'line', x: x1, y: y1 - cut, x2: x1 - cut, y2: y1, stroke: CYBER.gold, line: 2.5 });
            cmds.push({ id: `nav-${page}-e-b`, kind: 'line', x: x0, y: y1, x2: x1 - cut, y2: y1, stroke: CYBER.gold, line: 2, alpha: 0.88 });

            // Subtle holographic scanline + crimson LED bloom
            cmds.push({ id: `nav-${page}-led-gl`, kind: 'ellipse', x: x0 + 10, y: y1 - 10, w: 12, h: 12, fill: CYBER.crimson, alpha: 0.25 + pulse * 0.14 });
            cmds.push({ id: `nav-${page}-ico-gl`, kind: 'ellipse', x, y: cy - 11, w: 46 * compactScale, h: 28, fill: CYBER.cyan, alpha: 0.14 + pulse * 0.06 });

            // Tactical module code (01..05) tucked in top-right corner
            text(cmds, `nav-${page}-code`, x1 - 14, y0 + 12, code, 10, CYBER.cyan, 0.92);

            // Chromatic cyber-split icon (subtle cyan ghost + luminous warm gold-white primary)
            pushIcon(cmds, `nav-${page}-ico-glc`, icon, x + 2, cy - 12, CYBER.cyanMid, 2.45 * compactScale);
            pushIcon(cmds, `nav-${page}-ico`, icon, x, cy - 12, COLORS.ctaHi, 2.45 * compactScale);

            // Crisp active label with dark-cyan tech shadow
            cmds.push({ id: `nav-${page}-txt-sh`, kind: 'text', x: x + 1.5, y: cy + 16.5, text: label, size: 17, bold: true, fill: '#041c24', alpha: 0.95 });
            cmds.push({ id: `nav-${page}-txt`, kind: 'text', x, y: cy + 15, text: label, size: 17, bold: true, fill: COLORS.ink });
        } else {
            const w = navW - 8;
            const plateH = 68;
            const cy = hot ? dockY - 1 : dockY + 2;
            const cut = Math.round(10 * compactScale);
            const x0 = x - w * 0.5;
            const x1 = x + w * 0.5;
            const y0 = cy - plateH * 0.5;
            const y1 = cy + plateH * 0.5;

            if (hot) {
                cmds.push({ id: `nav-${page}-hot-gl`, kind: 'rect', x, y: cy, w: w + 8, h: plateH + 6, fill: CYBER.cyan, alpha: 0.12, radius: 4 });
            }

            // Single batched stealth chamfered cyber-slot
            const slotCmds: DrawCommand[] = [];
            pushCyberChamferSlices(slotCmds, `nav-${page}-bd`, x, cy, w, plateH, cut, hot ? CYBER.cyanMid : CYBER.slotBorder, 1);
            pushCyberChamferSlices(slotCmds, `nav-${page}-in`, x, cy, w - 3, plateH - 3, Math.max(3, cut - 2), hot ? CYBER.slotHoverBg : CYBER.slotBg, 1);
            // Dormant or energized bottom-left LED pip + slim bottom telemetry track
            slotCmds.push({ id: `nav-${page}-led`, kind: 'rect', x: x0 + 10, y: y1 - 9, w: 4, h: 4, fill: hot ? CYBER.cyan : '#222d44', radius: 0 });
            slotCmds.push({ id: `nav-${page}-trk`, kind: 'rect', x: x + 2, y: y1 - 8, w: Math.round((hot ? 54 : 36) * barScale), h: 2, fill: hot ? CYBER.cyan : '#212c42', radius: 0 });

            cmds.push({
                id: `nav-${page}-plate`,
                kind: 'graphicsBatch',
                fill: `cyber-idle:${hot ? 1 : 0}:${x}:${cy}:${w}:${plateH}:${cut}`,
                graphicsCommands: slotCmds,
            });

            // Crisp 45° chamfer highlight ticks on top-left and bottom-right corners
            cmds.push({ id: `nav-${page}-e-tl`, kind: 'line', x: x0, y: y0 + cut, x2: x0 + cut, y2: y0, stroke: hot ? CYBER.cyan : CYBER.slotTick, line: hot ? 2 : 1.5 });
            cmds.push({ id: `nav-${page}-e-br`, kind: 'line', x: x1, y: y1 - cut, x2: x1 - cut, y2: y1, stroke: hot ? CYBER.gold : '#2d3b59', line: hot ? 2 : 1.5 });
            if (hot) {
                cmds.push({ id: `nav-${page}-e-t`, kind: 'line', x: x0 + cut, y: y0, x2: x1, y2: y0, stroke: CYBER.cyan, line: 1.5, alpha: 0.9 });
            }

            // Dim tactical module index (01..05)
            text(cmds, `nav-${page}-code`, x1 - 13, y0 + 11, code, 9, hot ? CYBER.cyan : '#4e5f80', hot ? 0.95 : 0.85);

            pushIcon(
                cmds,
                `nav-${page}-ico`,
                icon,
                x,
                cy - 10,
                hot ? COLORS.cyanBright : COLORS.muted,
                2.15 * compactScale,
            );
            shadowText(cmds, `nav-${page}-txt`, x, cy + 15, label, 15, hot ? COLORS.ink : '#9ba9c4');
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

