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

export const COLORS = Object.freeze({
    black: '#090e14',
    shadow: '#060c12',
    abyss: '#071420',
    well: '#0b1927',
    readoutFill: '#0c1e2e',
    readoutBorder: '#355a75',
    readoutHi: '#52809e',
    navy: '#12293d',
    btnFill: '#1d4966',
    btnHover: '#286385',
    btnBorder: '#5faad0',
    btnHi: '#9ce6ff',
    btnLip: '#0d2638',
    activeFill: '#1b6d82',
    activeLip: '#0d3b47',
    ctaFill: '#cc7b16',
    ctaHover: '#df8d22',
    ctaBorder: '#ffd966',
    ctaHi: '#fff2b2',
    ctaLip: '#6e3c06',
    goodFill: '#1f7a4c',
    goodBorder: '#72ebaa',
    goodHi: '#b8ffd6',
    goodLip: '#0f4228',
    badFill: '#7d222e',
    badBorder: '#ff8a96',
    badHi: '#ffc2c8',
    badLip: '#421017',
    disabledFill: '#23303a',
    disabledBorder: '#495c6b',
    disabledHi: '#64798a',
    disabledLip: '#131b21',
    cyan: '#3ec6c0',
    cyanBright: '#8ee3f0',
    ink: '#ffffff',
    cream: '#fff6e8',
    muted: '#c2dae8',
    dim: '#879eab',
    gold: '#e2b657',
    brightGold: '#ffe566',
    goodBright: '#9dffb0',
    badBright: '#ff9ca6',
    awakenFill: '#5d2b8a',
    awakenHover: '#7038a3',
    awakenBorder: '#e2a8ff',
    awakenHi: '#f4d9ff',
    awakenLip: '#2e1247',
    awakenBright: '#ebbdff',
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
    [COLORS.navy]: '#091622',
    '#163845': '#0b2029',
    '#381e26': '#1f0e13',
    '#152c3b': '#0a1822',
    '#133044': '#091a26',
    '#183c54': '#0b202e',
    '#193b4a': '#0c212b',
    '#17344a': '#0b1e2c',
    '#1a382d': '#0d2119',
    '#4f1e26': '#2b0d12',
    '#5b2025': '#300d11',
    '#8a6222': '#4c340e',
    '#9a6e22': '#52380c',
    '#183b2d': '#0c2219',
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
};

/**
 * Crisp 4-sided bordered Soul Knight plaque:
 * - Raised (`raised: true`): unmistakable clickable target with full bright 4-sided border + thick 3D bottom lip.
 * - Recessed (`raised: false`): flatter status/telemetry readout with muted border and no bottom lip.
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
    const alpha = opts.alpha;
    const raised = opts.raised === true;
    const lipH = raised ? (opts.lipHeight ?? 5) : 0;
    const lipColor = opts.lip ?? LIP_FOR_FILL[fill] ?? COLORS.btnLip;

    // Outer black contour (wraps face + 3D bottom lip)
    cmds.push({
        id: `${id}-out`,
        kind: 'rect',
        x,
        y: y + lipH * 0.5,
        w: w + 8,
        h: h + 8 + lipH,
        fill: COLORS.black,
        alpha,
        radius: 0,
    });

    // 3D raised bottom ledge under the button face
    if (raised && lipH > 0) {
        cmds.push({
            id: `${id}-lip`,
            kind: 'rect',
            x,
            y: y + h * 0.5 + lipH * 0.5,
            w: w + 4,
            h: lipH + 2,
            fill: lipColor,
            alpha,
            radius: 0,
        });
    }

    // Full 4-sided visible inner border frame
    cmds.push({
        id: `${id}-bdr`,
        kind: 'rect',
        x,
        y,
        w: w + 4,
        h: h + 4,
        fill: borderColor,
        alpha,
        radius: 0,
    });

    // Face fill + crisp top bevel highlight
    cmds.push({
        id: `${id}-body`,
        kind: 'rect',
        x,
        y,
        w,
        h,
        fill,
        alpha,
        radius: 0,
    });
    cmds.push({
        id: `${id}-hi`,
        kind: 'rect',
        x,
        y: y - h * 0.5 + 2,
        w: Math.max(4, w - 4),
        h: 3,
        fill: hiColor,
        alpha,
        radius: 0,
    });

    if (opts.rivets && w >= 120 && h >= 44) {
        const rx = w * 0.5 - 9;
        const ry = h * 0.5 - 9;
        const rc = opts.rivetColor ?? borderColor;
        const graphicsCommands: DrawCommand[] = [
            { id: `${id}-rv0`, kind: 'rect', x: x - rx, y: y - ry, w: 4, h: 4, fill: rc, radius: 0 },
            { id: `${id}-rv1`, kind: 'rect', x: x + rx, y: y - ry, w: 4, h: 4, fill: rc, radius: 0 },
            { id: `${id}-rv2`, kind: 'rect', x: x - rx, y: y + ry, w: 4, h: 4, fill: rc, radius: 0 },
            { id: `${id}-rv3`, kind: 'rect', x: x + rx, y: y + ry, w: 4, h: 4, fill: rc, radius: 0 },
        ];
        cmds.push({
            id: `${id}-rivets`,
            kind: 'graphicsBatch',
            fill: `rivets:${Math.round(x)}:${Math.round(y)}:${Math.round(w)}:${Math.round(h)}:${rc}`,
            graphicsCommands,
        });
    }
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
    dimColor: string = '#1a2f40',
) {
    const count = Math.max(1, max);
    const gap = 3;
    const segW = Math.max(4, (w - (count + 1) * gap) / count);
    const segH = Math.max(4, h - 6);
    const startX = x - w * 0.5 + gap + segW * 0.5;
    const graphicsCommands: DrawCommand[] = [
        { id: `${id}-bg`, kind: 'rect', x, y, w, h, fill: COLORS.black, radius: 0 },
    ];
    for (let i = 0; i < count; i++) {
        const on = i < current;
        graphicsCommands.push({
            id: `${id}-s${i}`,
            kind: 'rect',
            x: startX + i * (segW + gap),
            y,
            w: segW,
            h: segH,
            fill: on ? litColor : dimColor,
            radius: 0,
        });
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
            lipHeight: opts.lipHeight ?? (h >= 64 ? 6 : 5),
            rivets: opts.rivets ?? (w >= 220 && h >= 54),
            rivetColor: activeBorder,
        },
    );

    if (opts.icon) {
        const iconCell = h >= 68 ? 2.8 : 2.3;
        const iconX = x - w * 0.5 + Math.min(40, Math.round(h * 0.55));
        pushIcon(cmds, `btn-${id}-ico`, opts.icon, iconX, drawY, opts.iconColor ?? labelColor, iconCell);
        const txtX = x + 16;
        if (opts.sub) {
            shadowText(cmds, `btn-${id}-txt`, txtX, drawY - 12, label, size, labelColor);
            text(cmds, `btn-${id}-sub`, txtX, drawY + 18, opts.sub, Math.max(14, Math.round(size * 0.48)), opts.subColor ?? COLORS.ctaHi);
        } else {
            shadowText(cmds, `btn-${id}-txt`, txtX, drawY, label, size, labelColor);
        }
    } else if (opts.sub) {
        shadowText(cmds, `btn-${id}-txt`, x, drawY - 12, label, size, labelColor);
        text(cmds, `btn-${id}-sub`, x, drawY + 18, opts.sub, Math.max(14, Math.round(size * 0.48)), opts.subColor ?? COLORS.ctaHi);
    } else {
        shadowText(cmds, `btn-${id}-txt`, x, drawY, label, size, labelColor);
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
    const stripH = Math.round(lerp(32, 40, t));
    const stripY = actionY - Math.round(actionH * 0.5 + stripH * 0.5 + lerp(8, 10, t));
    const deckTop = stripY - Math.round(stripH * 0.5 + lerp(8, 12, t));
    return { h, t, navTop, rowGap, cardH, gridBot, row0Y, row1Y, gridTop, actionH, actionY, stripH, stripY, deckTop };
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

export function isWeaponMainScreen(page: OutOfMatchPage, heroTab?: HeroTab): boolean {
    return page === 'weapons' || page === 'armory' || (page === 'heroes' && heroTab === 'armory');
}

export function resolveHeroTab(page: OutOfMatchPage, heroTab?: HeroTab): 'roster' | 'talents' | null {
    if (isWeaponMainScreen(page, heroTab)) return null;
    if (page === 'heroes') return heroTab === 'talents' ? 'talents' : 'roster';
    if (page === 'talents') return 'talents';
    return null;
}

/** Iconic in-battle subway station signboard (`hudTitle` style, large high-contrast typography). */
export function stationHeader(
    cmds: DrawCommand[],
    heading: string,
    sub: string,
    y = 144,
    h = 68,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const cy = y + safe.top;
    framePlaque(cmds, 'out-hdr', 360, cy, 648, h, COLORS.navy, COLORS.gold, COLORS.brightGold, { rivets: true });
    cmds.push({ id: 'out-hdr-lamp-l', kind: 'rect', x: 64, y: cy, w: 12, h: 12, fill: COLORS.brightGold, radius: 0 });
    cmds.push({ id: 'out-hdr-lamp-r', kind: 'rect', x: 656, y: cy, w: 12, h: 12, fill: COLORS.brightGold, radius: 0 });
    shadowText(cmds, 'out-title', 360, cy - Math.round(h * 0.18), heading, h >= 64 ? 28 : 25, COLORS.ink);
    text(cmds, 'out-sub', 360, cy + Math.round(h * 0.26), sub, 14, COLORS.cyanBright);
}

/**
 * Dual-mode backdrop:
 * - Cocos (`hasLive3dBackdrop: true`): leaves open 3D hero viewports crystal-clear on lobby/armory/results
 *   and renders translucent deep-sea scrims behind sub-pages so the live 3D tunnel breathes underneath.
 * - Canvas Preview (`!hasLive3dBackdrop`): renders a rich 2D perspective deep-sea coral subway station.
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
            const topH = 192 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.74 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.76,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: COLORS.cyan, alpha: 0.55 });
            cmds.push({ id: 'live3d-rail-l', kind: 'rect', x: 8, y: (topH + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - topH - 8), fill: COLORS.navy, alpha: 0.88 });
            cmds.push({ id: 'live3d-rail-r', kind: 'rect', x: 712, y: (topH + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - topH - 8), fill: COLORS.navy, alpha: 0.88 });
        } else if (heroTab === 'roster') {
            const { deckTop } = heroDeckMetrics(h, safe);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            const topH = 226 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.78 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewHero.accent, alpha: 0.65 });
            cmds.push({ id: 'live3d-rail-l', kind: 'rect', x: 8, y: (topH + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - topH - 8), fill: COLORS.navy, alpha: 0.88 });
            cmds.push({ id: 'live3d-rail-r', kind: 'rect', x: 712, y: (topH + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - topH - 8), fill: COLORS.navy, alpha: 0.88 });
        } else if (weaponScreen) {
            const { deckTop } = heroDeckMetrics(h, safe);
            const topH = 180 + topOff;
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.78 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewW.color, alpha: 0.65 });
            cmds.push({ id: 'live3d-rail-l', kind: 'rect', x: 8, y: (topH + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - topH - 8), fill: COLORS.navy, alpha: 0.88 });
            cmds.push({ id: 'live3d-rail-r', kind: 'rect', x: 712, y: (topH + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - topH - 8), fill: COLORS.navy, alpha: 0.88 });
        } else if (page === 'results') {
            const winBot = topOff + Math.round(lerp(340, 536, t) + eh * 0.35);
            const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
            const topH = 188 + topOff;
            cmds.push({
                id: 'live3d-top-scrim', kind: 'rect',
                x: 360, y: topH * 0.5, w: 720, h: topH, fill: won ? '#071b26' : '#1b0b12', alpha: 0.74,
            });
            const deckH = Math.max(120, h - winBot);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: winBot + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.78,
            });
        } else {
            cmds.push({ id: 'live3d-full-scrim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss, alpha: 0.72 });
        }
        return;
    }

    // 2D Illustrated Deep-Sea Coral Subway Perspective Backdrop (Canvas preview & fallback)
    cmds.push({ id: 'out-bg', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss });

    const vx = 360;
    const vy = Math.round(h * 0.25);
    const botY = h;
    const trackCols = ['#0d202e', '#122a3b', '#173448', '#1e4258'];
    const batch: DrawCommand[] = [];

    const ribs = [
        { scale: 1.0, wall: '#0c1c29', arch: '#163042', hi: '#274f63' },
        { scale: 0.76, wall: '#0f2433', arch: '#1c3c52', hi: '#31627a' },
        { scale: 0.56, wall: '#122b3d', arch: '#214860', hi: '#3c738f' },
        { scale: 0.38, wall: '#153348', arch: '#25536e', hi: '#4986a3' },
        { scale: 0.23, wall: '#183c54', arch: '#2b5f7d', hi: '#5a9cb8' },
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

    batch.push({ id: 'bg-portal-o', kind: 'rect', x: vx, y: vy + 18, w: 108, h: 112, fill: COLORS.black, radius: 0 });
    batch.push({ id: 'bg-portal-c', kind: 'rect', x: vx, y: vy + 18, w: 94, h: 98, fill: '#124659', radius: 0 });
    batch.push({ id: 'bg-portal-g', kind: 'rect', x: vx, y: vy + 18, w: 66, h: 72, fill: '#36b5b0', radius: 0 });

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
        batch.push({ id: `bg-plat-${s}`, kind: 'rect', x: vx, y: ym, w: platW, h: sh, fill: '#10212e', radius: 0 });
        batch.push({ id: `bg-road-${s}`, kind: 'rect', x: vx, y: ym, w: roadW, h: sh, fill: col, radius: 0 });

        const curbW = Math.max(6, Math.round(roadW * 0.032));
        const curbCol = s % 2 === 0 ? COLORS.gold : '#1c2a36';
        batch.push({ id: `bg-cl-${s}`, kind: 'rect', x: vx - roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });
        batch.push({ id: `bg-cr-${s}`, kind: 'rect', x: vx + roadW * 0.5, y: ym, w: curbW, h: sh, fill: curbCol, radius: 0 });

        const laneOff = roadW * 0.167;
        batch.push({ id: `bg-dl-${s}`, kind: 'rect', x: vx - laneOff, y: ym, w: 2, h: sh, fill: '#3f6d82', radius: 0 });
        batch.push({ id: `bg-dr-${s}`, kind: 'rect', x: vx + laneOff, y: ym, w: 2, h: sh, fill: '#3f6d82', radius: 0 });
        if (s % 2 === 0) {
            batch.push({ id: `bg-rail-${s}`, kind: 'rect', x: vx, y: ym, w: Math.max(4, Math.round(roadW * 0.02)), h: sh * 0.72, fill: '#4cd6cf', radius: 0 });
        }
    }

    const lampSpots = [
        { x: 66, y: Math.round(h * 0.34), s: 18 },
        { x: 654, y: Math.round(h * 0.34), s: 18 },
        { x: 148, y: Math.round(h * 0.30), s: 14 },
        { x: 572, y: Math.round(h * 0.30), s: 14 },
    ];
    for (let i = 0; i < lampSpots.length; i++) {
        const l = lampSpots[i];
        batch.push({ id: `bg-lmp-o-${i}`, kind: 'rect', x: l.x, y: l.y, w: l.s + 6, h: l.s + 6, fill: COLORS.black, radius: 0 });
        batch.push({ id: `bg-lmp-g-${i}`, kind: 'rect', x: l.x, y: l.y, w: l.s, h: l.s, fill: COLORS.brightGold, radius: 0 });
    }

    cmds.push({
        id: 'out-2d-tunnel',
        kind: 'graphicsBatch',
        fill: `tunnel2d:${h}`,
        graphicsCommands: batch,
    });

    for (let i = 0; i < lampSpots.length; i++) {
        const l = lampSpots[i];
        const pulse = 1 + Math.sin(clock * 2.8 + i * 1.1) * 0.12;
        cmds.push({
            id: `out-lmp-halo-${i}`,
            kind: 'ellipse',
            x: l.x,
            y: l.y,
            w: Math.round(l.s * 3.8 * pulse),
            h: Math.round(l.s * 3.8 * pulse),
            fill: COLORS.brightGold,
            alpha: 0.18,
        });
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
        cmds.push({ id: 'out-2d-hero-pad', kind: 'ellipse', x: 360, y: heroY + 48, w: 152, h: 36, fill: hero.accent, alpha: 0.28 });
        cmds.push({ id: 'out-2d-hero-sh', kind: 'ellipse', x: 360, y: heroY + 46, w: 96, h: 20, fill: COLORS.black, alpha: 0.65 });
        cmds.push({ id: 'out-2d-hero-fl', kind: 'image', x: 292, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.92 });
        cmds.push({ id: 'out-2d-hero-fr', kind: 'image', x: 428, y: heroY + 28, w: 66, h: 66, asset: heroAsset, alpha: 0.92 });
        cmds.push({ id: 'out-2d-hero-fish', kind: 'image', x: 360, y: heroY, w: 108, h: 108, asset: heroAsset });
        cmds.push({ id: 'out-2d-hero-wp', kind: 'image', x: 404, y: heroY + 10, w: 58, h: 58, asset: equippedW.asset });

        const wpColor = equippedW.color;
        const cx = 198;
        const cy = heroY + 14 + Math.sin(clock * 2.8) * 5;
        cmds.push({ id: 'out-2d-crate-glow', kind: 'ellipse', x: cx, y: cy + 28, w: 76, h: 22, fill: wpColor, alpha: 0.35 });
        framePlaque(cmds, 'out-2d-crate', cx, cy, 52, 52, '#1a2f42', wpColor, COLORS.brightGold);
        cmds.push({ id: 'out-2d-crate-wp', kind: 'image', x: cx, y: cy, w: 44, h: 44, asset: equippedW.asset });
    } else if (page === 'results') {
        const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
        const resY = Math.round(lerp(250, 340, t) + eh * 0.2);
        cmds.push({
            id: 'out-2d-res-aura',
            kind: 'ellipse',
            x: 360,
            y: resY,
            w: 220,
            h: 110,
            fill: won ? hero.accent : COLORS.badBright,
            alpha: 0.24,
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

    for (let i = 0; i < 8; i++) {
        const phase = (clock * (0.18 + (i % 3) * 0.06) + i * 0.29) % 1;
        const mx = 100 + ((i * 83) % 520) + Math.sin(clock * 1.4 + i) * 16;
        const my = Math.round(lerp(180, h - 180, 1 - phase));
        const ms = 6 + (i % 3) * 3;
        cmds.push({
            id: `out-mote-${i}`,
            kind: 'ellipse',
            x: mx,
            y: my,
            w: ms,
            h: ms,
            fill: i % 2 === 0 ? '#7ae8e2' : COLORS.brightGold,
            alpha: 0.35 + (i % 2) * 0.18,
        });
    }

    if (page !== 'lobby' && heroTab !== 'roster' && !weaponScreen && page !== 'results') {
        cmds.push({ id: 'out-dim', kind: 'rect', x: 360, y: h * 0.5, w: 720, h, fill: COLORS.abyss, alpha: 0.64 });
    }
    if (page === 'lobby') {
        const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen), safe);
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'lobby-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.78 });
        cmds.push({ id: 'lobby-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: COLORS.cyan, alpha: 0.65 });
    } else if (heroTab === 'roster') {
        const { deckTop } = heroDeckMetrics(h, safe);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const deckH = Math.max(120, h - deckTop);
        const topH = 226 + topOff;
        cmds.push({ id: 'hero-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.70 });
        cmds.push({ id: 'hero-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80 });
        cmds.push({ id: 'hero-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewHero.accent, alpha: 0.75 });
    } else if (weaponScreen) {
        const { deckTop } = heroDeckMetrics(h, safe);
        const deckH = Math.max(120, h - deckTop);
        const topH = 180 + topOff;
        cmds.push({ id: 'wp-2d-top-scrim', kind: 'rect', x: 360, y: topH * 0.5, w: 720, h: topH, fill: COLORS.abyss, alpha: 0.72 });
        cmds.push({ id: 'wp-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80 });
        cmds.push({ id: 'wp-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewW.color, alpha: 0.75 });
    }
}

export function topBar(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    activePage: OutOfMatchPage,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
    settingsOpen = false,
) {
    const topOff = safe.top;
    const leftShift = Math.max(0, safe.left - 14);
    const rightShift = safe.right;
    const y = OUT_UI.topBarY + topOff;
    const bgH = 100 + topOff;
    cmds.push({ id: 'top-bar-bg', kind: 'rect', x: 360, y: bgH * 0.5, w: 720, h: bgH, fill: '#0a1622', alpha: 0.92 });
    cmds.push({ id: 'top-bar-rail', kind: 'rect', x: 360, y: topOff + 98, w: 720, h: 3, fill: COLORS.gold });

    // Non-clickable recessed currency readouts
    const riceX = 124 + leftShift;
    const visaX = 344 + leftShift;
    framePlaque(cmds, 'top-rice', riceX, y, 204, 68, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    cmds.push({ id: 'top-rice-well', kind: 'rect', x: riceX - 76, y, w: 46, h: 46, fill: COLORS.well, radius: 0 });
    pushIcon(cmds, 'top-rice-ico', 'rice', riceX - 76, y, COLORS.brightGold, 2.6);
    text(cmds, 'top-rice-label', riceX + 24, y - 14, '米饭', 15, COLORS.gold);
    shadowText(cmds, 'top-rice-val', riceX + 24, y + 13, String(meta.rice), 26, COLORS.brightGold);

    framePlaque(cmds, 'top-visa', visaX, y, 204, 68, COLORS.readoutFill, COLORS.cyan, COLORS.cyanBright, { raised: false });
    cmds.push({ id: 'top-visa-well', kind: 'rect', x: visaX - 76, y, w: 46, h: 46, fill: COLORS.well, radius: 0 });
    pushIcon(cmds, 'top-visa-ico', 'visa', visaX - 76, y, COLORS.cyanBright, 2.6);
    text(cmds, 'top-visa-label', visaX + 24, y - 14, 'VISA核心', 15, COLORS.cyanBright);
    shadowText(cmds, 'top-visa-val', visaX + 24, y + 13, String(meta.visaCores), 26, COLORS.ink);

    // Tactile raised 3D square utility buttons with clear labels
    const lbX = 568 - rightShift;
    const lbHot = isHot(hover, lbX, y, 66, 66);
    framePlaque(
        cmds, 'top-lb', lbX, lbHot ? y - 1 : y,
        lbHot ? 68 : 66, lbHot ? 68 : 66,
        lbHot ? COLORS.btnHover : COLORS.btnFill,
        lbHot ? COLORS.brightGold : COLORS.gold,
        lbHot ? COLORS.ctaHi : COLORS.brightGold,
        { raised: true, lip: COLORS.btnLip, lipHeight: 4 },
    );
    pushIcon(cmds, 'top-lb-ico', 'trophy', lbX, y - 10, lbHot ? COLORS.brightGold : COLORS.ink, 2.3);
    text(cmds, 'top-lb-txt', lbX, y + 19, '排行', 14, lbHot ? COLORS.brightGold : COLORS.ink);
    hits.push({ id: 'leaderboard', x0: lbX - 36, x1: lbX + 36, y0: 14 + topOff, y1: 88 + topOff });

    const setX = 654 - rightShift;
    const setHot = isHot(hover, setX, y, 66, 66);
    const setActive = activePage === 'settings' || settingsOpen;
    framePlaque(
        cmds, 'top-set', setX, setHot ? y - 1 : y,
        setHot || setActive ? 68 : 66, setHot || setActive ? 68 : 66,
        setActive ? COLORS.activeFill : setHot ? COLORS.btnHover : COLORS.btnFill,
        setActive || setHot ? COLORS.brightGold : COLORS.btnBorder,
        setActive || setHot ? COLORS.ctaHi : COLORS.btnHi,
        { raised: true, lip: setActive ? COLORS.activeLip : COLORS.btnLip, lipHeight: 4 },
    );
    pushIcon(cmds, 'top-set-ico', 'gear', setX, y - 10, setActive || setHot ? COLORS.brightGold : COLORS.ink, 2.3);
    text(cmds, 'top-set-txt', setX, y + 19, '设置', 14, setActive || setHot ? COLORS.brightGold : COLORS.ink);
    hits.push({ id: 'settings', x0: setX - 36, x1: setX + 36, y0: 14 + topOff, y1: 88 + topOff });
}

export function bottomNav(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    activePage: OutOfMatchPage,
    heroTab: HeroTab | undefined,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    if (activePage === 'blessing' || activePage === 'results') return;
    const botOff = safe.bottom;
    const navTop = h - botOff - 120;
    const dockY = h - botOff - 60;
    const bgH = 120 + botOff;
    cmds.push({ id: 'nav-dock-bg', kind: 'rect', x: 360, y: navTop + bgH * 0.5, w: 720, h: bgH, fill: '#0a1622', alpha: 0.96 });
    cmds.push({ id: 'nav-dock-rail', kind: 'rect', x: 360, y: navTop, w: 720, h: 4, fill: COLORS.gold });
    cmds.push({ id: 'nav-dock-edge', kind: 'rect', x: 360, y: navTop + 3, w: 720, h: 3, fill: COLORS.black });

    const weaponScreen = isWeaponMainScreen(activePage, heroTab);
    const tabs: Array<[OutOfMatchPage, string, OutOfMatchIconKind]> = [
        ['lobby', '大厅', 'station'],
        ['heroes', '英雄', 'hero'],
        ['weapons', '武器', 'armory'],
        ['stages', '关卡', 'map'],
        ['archive', '成就', 'medal'],
    ];

    const minX = Math.max(22, safe.left + 4);
    const maxX = Math.min(698, 720 - safe.right - 4);
    const spanW = maxX - minX;
    const useCompactX = safe.left > 18 || safe.right > 18;
    const navW = useCompactX ? Math.min(OUT_UI.navW, Math.floor((spanW - 32) / tabs.length)) : OUT_UI.navW;
    const stepX = useCompactX
        ? (spanW - navW) / Math.max(1, tabs.length - 1)
        : 138;
    const firstX = useCompactX ? minX + navW * 0.5 : 84;

    for (let i = 0; i < tabs.length; i++) {
        const [page, label, icon] = tabs[i];
        const x = Math.round(firstX + i * stepX);
        const active = page === 'weapons'
            ? weaponScreen
            : page === 'heroes'
                ? (!weaponScreen && (activePage === 'heroes' || activePage === 'talents'))
                : activePage === page;
        const hot = isHot(hover, x, dockY, navW, OUT_UI.navH);
        const cy = active ? dockY - 5 : dockY;
        framePlaque(
            cmds,
            `nav-${page}`,
            x,
            cy,
            navW,
            OUT_UI.navH,
            active ? COLORS.activeFill : hot ? COLORS.btnHover : COLORS.btnFill,
            active ? COLORS.brightGold : hot ? COLORS.cyanBright : COLORS.btnBorder,
            active ? COLORS.ctaHi : COLORS.btnHi,
            { raised: true, lip: active ? COLORS.activeLip : COLORS.btnLip, lipHeight: 5 },
        );
        pushIcon(
            cmds,
            `nav-${page}-ico`,
            icon,
            x,
            cy - 14,
            active ? COLORS.brightGold : hot ? COLORS.cyanBright : COLORS.ink,
            2.4,
        );
        shadowText(cmds, `nav-${page}-txt`, x, cy + 22, label, 18, active ? COLORS.brightGold : COLORS.ink);
        if (active) {
            cmds.push({ id: `nav-${page}-bar`, kind: 'rect', x, y: cy + 38, w: Math.min(78, navW - 24), h: 4, fill: COLORS.brightGold, radius: 0 });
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

