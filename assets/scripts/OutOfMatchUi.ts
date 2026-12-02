import type { DrawCommand } from './ZombieGatePresentation';
import {
    OUT_ICON_GRID,
    outOfMatchIconPixels,
    type OutOfMatchIconKind,
} from './OutOfMatchIcons';
import {
    ACHIEVEMENT_DEFS,
    ARMORY_DEFS,
    BLESSING_DEFS,
    BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS,
    HERO_DEFS,
    STAGES_PER_CHAPTER,
    TALENT_DEFS,
    VISA_CHARGE_MAX,
    computeMetaOverview,
    computeNextGoalHint,
    createDefaultMetaSave,
    getArmoryDef,
    getHeroDef,
    getMaxUnlockedStage,
    getStageChapterList,
    getStageDef,
    getStageTheme,
    getTalentUpgradeCost,
    getWeaponLevel,
    getWeaponUpgradeCost,
    isStageCleared,
    isStageUnlocked,
    isWeaponUnlocked,
    type BlessingDef,
    type HeroId,
    type MetaSave,
    type RunSettlement,
    type TalentId,
    type WeaponId,
} from './RogueliteMeta';

/** Pages outside a running match. Stateless composer shared by Cocos and Canvas preview. */
export type OutOfMatchPage =
    | 'lobby'
    | 'heroes'
    | 'weapons'
    | 'blessing'
    | 'talents'
    | 'armory'
    | 'stages'
    | 'archive'
    | 'results'
    | 'settings'
    | 'help';

export type HeroTab = 'roster' | 'talents' | 'armory';
export type ArchiveTab = 'ach' | 'bless';
export type MatchResult = 'won' | 'lost' | null;

export type OutOfMatchState = {
    page: OutOfMatchPage;
    /** Whether the lightweight pre-battle info drawer above the Lobby Start CTA is expanded. */
    lobbyInfoOpen?: boolean;
    heroTab?: HeroTab;
    /** Currently previewed hero inside the Hero Main Screen (independent of deployed meta.selectedHero). */
    previewHeroId?: HeroId;
    /** Currently previewed meme weapon inside the Weapon Main Screen (independent of equipped meta.selectedWeapon). */
    previewWeaponId?: WeaponId;
    /** 0-based chapter page index inside the infinite stages browser. */
    stagePage?: number;
    archiveTab?: ArchiveTab;
    meta?: MetaSave;
    blessingOffer?: BlessingDef[];
    lastSettlement?: RunSettlement | null;
    result?: MatchResult;
    bestScore?: number;
    selectedWeaponTier?: number | WeaponId;
    score?: number;
    kills?: number;
    peakUnits?: number;
    elapsed?: number;
    controlMode?: 'buttons' | 'gesture';
    resetConfirmPending?: boolean;
    toast?: string;
    /** True in Cocos runtime when CombatTrack3D renders a live 3D voxel backdrop behind UI. */
    hasLive3dBackdrop?: boolean;
    /** Optional monotonic animation clock (seconds) for gentle ambient glow in 2D preview. */
    clock?: number;
};

export type OutOfMatchHit = {
    id: string;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
};

export const OUT_UI = Object.freeze({
    width: 720,
    topBarY: 50,
    navW: 124,
    navH: 84,
    buttonW: 354,
    buttonH: 78,
    panelW: 648,
});

const COLORS = Object.freeze({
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
});

const LIP_FOR_FILL: Record<string, string> = {
    [COLORS.ctaFill]: COLORS.ctaLip,
    [COLORS.ctaHover]: COLORS.ctaLip,
    [COLORS.btnFill]: COLORS.btnLip,
    [COLORS.btnHover]: COLORS.btnLip,
    [COLORS.activeFill]: COLORS.activeLip,
    [COLORS.goodFill]: COLORS.goodLip,
    [COLORS.badFill]: COLORS.badLip,
    [COLORS.disabledFill]: COLORS.disabledLip,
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

const TALENT_ICON_MAP: Record<TalentId, OutOfMatchIconKind> = {
    squad_start: 'squad_start',
    squad_cap: 'squad_cap',
    firepower: 'firepower',
    fire_rate: 'fire_rate',
    fire_range: 'fire_range',
    rice_yield: 'rice_yield',
};

const GUN_ICONS: readonly OutOfMatchIconKind[] = ['gun0', 'gun1', 'gun2'];

function clamp01(v: number): number {
    return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function layoutT(h: number): number {
    return clamp01((h - 960) / 320);
}

function extraH(h: number): number {
    return Math.max(0, h - 1280);
}

function isHot(hover: { x: number; y: number } | null, x: number, y: number, w: number, h: number): boolean {
    return Boolean(
        hover
        && hover.x >= x - w * 0.5
        && hover.x <= x + w * 0.5
        && hover.y >= y - h * 0.5
        && hover.y <= y + h * 0.5,
    );
}

function text(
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

function shadowText(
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

type FrameOptions = {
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
function framePlaque(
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
function pushIcon(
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
function segmentedBar(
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

function button(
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

export type HeroViewportRect = {
    x: number;
    y: number;
    w: number;
    h: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
};

function lobbyDeckMetrics(playH: number, infoOpen: boolean) {
    const h = Math.max(960, Math.round(playH));
    const t = layoutT(h);
    const navTop = h - 120;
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

function hasAffordableGoal(meta: MetaSave): boolean {
    for (const w of ARMORY_DEFS) {
        if (!isWeaponUnlocked(meta, w.id) && meta.visaCores >= w.unlockVisa) return true;
    }
    for (const b of BLESSING_DEFS) {
        if (b.unlockVisa > 0 && meta.unlockedBlessings.indexOf(b.id) < 0 && meta.visaCores >= b.unlockVisa) return true;
    }
    for (const t of TALENT_DEFS) {
        const cost = getTalentUpgradeCost(meta, t.id);
        if (cost !== null && meta.rice >= cost) return true;
    }
    const eqCost = getWeaponUpgradeCost(meta, meta.selectedWeapon);
    return eqCost !== null && meta.rice >= eqCost;
}

function heroDeckMetrics(playH: number) {
    const h = Math.max(960, Math.round(playH));
    const t = layoutT(h);
    const navTop = h - 120;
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
export function heroShowcaseViewport(playH = 1280): HeroViewportRect {
    const { deckTop } = heroDeckMetrics(playH);
    const x0 = 36;
    const x1 = 684;
    const y0 = 226;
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
export function weaponShowcaseViewport(playH = 1280): HeroViewportRect {
    const { deckTop } = heroDeckMetrics(playH);
    const x0 = 36;
    const x1 = 684;
    const y0 = 180;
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

function isWeaponMainScreen(page: OutOfMatchPage, heroTab?: HeroTab): boolean {
    return page === 'weapons' || page === 'armory' || (page === 'heroes' && heroTab === 'armory');
}

function resolveHeroTab(page: OutOfMatchPage, heroTab?: HeroTab): 'roster' | 'talents' | null {
    if (isWeaponMainScreen(page, heroTab)) return null;
    if (page === 'heroes') return heroTab === 'talents' ? 'talents' : 'roster';
    if (page === 'talents') return 'talents';
    return null;
}

/** Iconic in-battle subway station signboard (`hudTitle` style, large high-contrast typography). */
function stationHeader(cmds: DrawCommand[], heading: string, sub: string, y = 144, h = 68) {
    framePlaque(cmds, 'out-hdr', 360, y, 648, h, COLORS.navy, COLORS.gold, COLORS.brightGold, { rivets: true });
    cmds.push({ id: 'out-hdr-lamp-l', kind: 'rect', x: 64, y, w: 12, h: 12, fill: COLORS.brightGold, radius: 0 });
    cmds.push({ id: 'out-hdr-lamp-r', kind: 'rect', x: 656, y, w: 12, h: 12, fill: COLORS.brightGold, radius: 0 });
    shadowText(cmds, 'out-title', 360, y - Math.round(h * 0.18), heading, h >= 64 ? 28 : 25, COLORS.ink);
    text(cmds, 'out-sub', 360, y + Math.round(h * 0.26), sub, 14, COLORS.cyanBright);
}

/**
 * Dual-mode backdrop:
 * - Cocos (`hasLive3dBackdrop: true`): leaves open 3D hero viewports crystal-clear on lobby/armory/results
 *   and renders translucent deep-sea scrims behind sub-pages so the live 3D tunnel breathes underneath.
 * - Canvas Preview (`!hasLive3dBackdrop`): renders a rich 2D perspective deep-sea coral subway station.
 */
function drawBackdrop(cmds: DrawCommand[], state: OutOfMatchState, h: number, clock: number) {
    const page = state.page;
    const weaponScreen = isWeaponMainScreen(page, state.heroTab);
    const heroTab = resolveHeroTab(page, state.heroTab);
    const hero = getHeroDef(state.meta?.selectedHero);
    const heroAsset = hero.asset;
    const equippedW = getArmoryDef(state.meta?.selectedWeapon ?? state.selectedWeaponTier);
    const previewW = getArmoryDef(state.previewWeaponId ?? state.meta?.selectedWeapon ?? state.selectedWeaponTier);
    const live3d = state.hasLive3dBackdrop === true;
    const t = layoutT(h);
    const eh = extraH(h);

    if (live3d) {
        if (page === 'lobby') {
            const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen));
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: 96, w: 720, h: 192, fill: COLORS.abyss, alpha: 0.74 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.76,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: COLORS.cyan, alpha: 0.55 });
            cmds.push({ id: 'live3d-rail-l', kind: 'rect', x: 8, y: (192 + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - 200), fill: COLORS.navy, alpha: 0.88 });
            cmds.push({ id: 'live3d-rail-r', kind: 'rect', x: 712, y: (192 + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - 200), fill: COLORS.navy, alpha: 0.88 });
        } else if (heroTab === 'roster') {
            const { deckTop } = heroDeckMetrics(h);
            const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: 113, w: 720, h: 226, fill: COLORS.abyss, alpha: 0.78 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewHero.accent, alpha: 0.65 });
            cmds.push({ id: 'live3d-rail-l', kind: 'rect', x: 8, y: (226 + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - 234), fill: COLORS.navy, alpha: 0.88 });
            cmds.push({ id: 'live3d-rail-r', kind: 'rect', x: 712, y: (226 + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - 234), fill: COLORS.navy, alpha: 0.88 });
        } else if (weaponScreen) {
            const { deckTop } = heroDeckMetrics(h);
            cmds.push({ id: 'live3d-top-scrim', kind: 'rect', x: 360, y: 90, w: 720, h: 180, fill: COLORS.abyss, alpha: 0.78 });
            const deckH = Math.max(120, h - deckTop);
            cmds.push({
                id: 'live3d-deck-scrim', kind: 'rect',
                x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80,
            });
            cmds.push({ id: 'live3d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewW.color, alpha: 0.65 });
            cmds.push({ id: 'live3d-rail-l', kind: 'rect', x: 8, y: (180 + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - 188), fill: COLORS.navy, alpha: 0.88 });
            cmds.push({ id: 'live3d-rail-r', kind: 'rect', x: 712, y: (180 + deckTop) * 0.5, w: 6, h: Math.max(40, deckTop - 188), fill: COLORS.navy, alpha: 0.88 });
        } else if (page === 'results') {
            const winBot = Math.round(lerp(340, 536, t) + eh * 0.35);
            const won = state.lastSettlement ? state.lastSettlement.won : state.result === 'won';
            cmds.push({
                id: 'live3d-top-scrim', kind: 'rect',
                x: 360, y: 94, w: 720, h: 188, fill: won ? '#071b26' : '#1b0b12', alpha: 0.74,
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
        const { deckTop } = lobbyDeckMetrics(h, Boolean(state.lobbyInfoOpen));
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'lobby-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.78 });
        cmds.push({ id: 'lobby-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: COLORS.cyan, alpha: 0.65 });
    } else if (heroTab === 'roster') {
        const { deckTop } = heroDeckMetrics(h);
        const previewHero = getHeroDef(state.previewHeroId ?? state.meta?.selectedHero);
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'hero-2d-top-scrim', kind: 'rect', x: 360, y: 113, w: 720, h: 226, fill: COLORS.abyss, alpha: 0.70 });
        cmds.push({ id: 'hero-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80 });
        cmds.push({ id: 'hero-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewHero.accent, alpha: 0.75 });
    } else if (weaponScreen) {
        const { deckTop } = heroDeckMetrics(h);
        const deckH = Math.max(120, h - deckTop);
        cmds.push({ id: 'wp-2d-top-scrim', kind: 'rect', x: 360, y: 90, w: 720, h: 180, fill: COLORS.abyss, alpha: 0.72 });
        cmds.push({ id: 'wp-2d-deck-scrim', kind: 'rect', x: 360, y: deckTop + deckH * 0.5, w: 720, h: deckH, fill: COLORS.abyss, alpha: 0.80 });
        cmds.push({ id: 'wp-2d-deck-rail', kind: 'rect', x: 360, y: deckTop, w: 720, h: 3, fill: previewW.color, alpha: 0.75 });
    }
}

function topBar(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    activePage: OutOfMatchPage,
) {
    const y = OUT_UI.topBarY;
    cmds.push({ id: 'top-bar-bg', kind: 'rect', x: 360, y, w: 720, h: 100, fill: '#0a1622', alpha: 0.92 });
    cmds.push({ id: 'top-bar-rail', kind: 'rect', x: 360, y: 98, w: 720, h: 3, fill: COLORS.gold });

    // Non-clickable recessed currency readouts
    framePlaque(cmds, 'top-rice', 124, y, 204, 68, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    cmds.push({ id: 'top-rice-well', kind: 'rect', x: 48, y, w: 46, h: 46, fill: COLORS.well, radius: 0 });
    pushIcon(cmds, 'top-rice-ico', 'rice', 48, y, COLORS.brightGold, 2.6);
    text(cmds, 'top-rice-label', 148, y - 14, '米饭', 15, COLORS.gold);
    shadowText(cmds, 'top-rice-val', 148, y + 13, String(meta.rice), 26, COLORS.brightGold);

    framePlaque(cmds, 'top-visa', 344, y, 204, 68, COLORS.readoutFill, COLORS.cyan, COLORS.cyanBright, { raised: false });
    cmds.push({ id: 'top-visa-well', kind: 'rect', x: 268, y, w: 46, h: 46, fill: COLORS.well, radius: 0 });
    pushIcon(cmds, 'top-visa-ico', 'visa', 268, y, COLORS.cyanBright, 2.6);
    text(cmds, 'top-visa-label', 368, y - 14, 'VISA核心', 15, COLORS.cyanBright);
    shadowText(cmds, 'top-visa-val', 368, y + 13, String(meta.visaCores), 26, COLORS.ink);

    // Tactile raised 3D square utility buttons with clear labels
    const lbHot = isHot(hover, 568, y, 66, 66);
    framePlaque(
        cmds, 'top-lb', 568, lbHot ? y - 1 : y,
        lbHot ? 68 : 66, lbHot ? 68 : 66,
        lbHot ? COLORS.btnHover : COLORS.btnFill,
        lbHot ? COLORS.brightGold : COLORS.gold,
        lbHot ? COLORS.ctaHi : COLORS.brightGold,
        { raised: true, lip: COLORS.btnLip, lipHeight: 4 },
    );
    pushIcon(cmds, 'top-lb-ico', 'trophy', 568, y - 10, lbHot ? COLORS.brightGold : COLORS.ink, 2.3);
    text(cmds, 'top-lb-txt', 568, y + 19, '排行', 14, lbHot ? COLORS.brightGold : COLORS.ink);
    hits.push({ id: 'leaderboard', x0: 532, x1: 604, y0: 14, y1: 88 });

    const setHot = isHot(hover, 654, y, 66, 66);
    const setActive = activePage === 'settings';
    framePlaque(
        cmds, 'top-set', 654, setHot ? y - 1 : y,
        setHot || setActive ? 68 : 66, setHot || setActive ? 68 : 66,
        setActive ? COLORS.activeFill : setHot ? COLORS.btnHover : COLORS.btnFill,
        setActive || setHot ? COLORS.brightGold : COLORS.btnBorder,
        setActive || setHot ? COLORS.ctaHi : COLORS.btnHi,
        { raised: true, lip: setActive ? COLORS.activeLip : COLORS.btnLip, lipHeight: 4 },
    );
    pushIcon(cmds, 'top-set-ico', 'gear', 654, y - 10, setActive || setHot ? COLORS.brightGold : COLORS.ink, 2.3);
    text(cmds, 'top-set-txt', 654, y + 19, '设置', 14, setActive || setHot ? COLORS.brightGold : COLORS.ink);
    hits.push({ id: 'settings', x0: 618, x1: 690, y0: 14, y1: 88 });
}

function bottomNav(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    activePage: OutOfMatchPage,
    heroTab: HeroTab | undefined,
    h: number,
) {
    if (activePage === 'blessing' || activePage === 'results') return;
    const dockY = h - 60;
    cmds.push({ id: 'nav-dock-bg', kind: 'rect', x: 360, y: dockY, w: 720, h: 120, fill: '#0a1622', alpha: 0.96 });
    cmds.push({ id: 'nav-dock-rail', kind: 'rect', x: 360, y: h - 120, w: 720, h: 4, fill: COLORS.gold });
    cmds.push({ id: 'nav-dock-edge', kind: 'rect', x: 360, y: h - 117, w: 720, h: 3, fill: COLORS.black });

    const weaponScreen = isWeaponMainScreen(activePage, heroTab);
    const tabs: Array<[OutOfMatchPage, string, OutOfMatchIconKind]> = [
        ['lobby', '大厅', 'station'],
        ['heroes', '英雄', 'hero'],
        ['weapons', '武器', 'armory'],
        ['stages', '关卡', 'map'],
        ['archive', '成就', 'medal'],
    ];

    for (let i = 0; i < tabs.length; i++) {
        const [page, label, icon] = tabs[i];
        const x = 84 + i * 138;
        const active = page === 'weapons'
            ? weaponScreen
            : page === 'heroes'
                ? (!weaponScreen && (activePage === 'heroes' || activePage === 'talents'))
                : activePage === page;
        const hot = isHot(hover, x, dockY, OUT_UI.navW, OUT_UI.navH);
        const cy = active ? dockY - 5 : dockY;
        framePlaque(
            cmds,
            `nav-${page}`,
            x,
            cy,
            OUT_UI.navW,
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
            cmds.push({ id: `nav-${page}-bar`, kind: 'rect', x, y: cy + 38, w: 78, h: 4, fill: COLORS.brightGold, radius: 0 });
        }
        hits.push({
            id: page,
            x0: x - OUT_UI.navW * 0.5 - 2,
            x1: x + OUT_UI.navW * 0.5 + 2,
            y0: dockY - OUT_UI.navH * 0.5 - 4,
            y1: dockY + OUT_UI.navH * 0.5 + 4,
        });
    }
}

function lobbyPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    infoOpen: boolean,
    h: number,
) {
    const stage = getStageDef(meta.selectedStage);
    const hero = getHeroDef(meta.selectedHero);
    const weapon = getArmoryDef(meta.equippedWeapon);
    const overview = computeMetaOverview(meta);
    const goal = computeNextGoalHint(meta);
    const canUpgrade = hasAffordableGoal(meta);
    const m = lobbyDeckMetrics(h, infoOpen);
    const t = m.t;

    stationHeader(
        cmds,
        stage.fullTitle,
        `${hero.name} · 已通关 ${meta.highestClearedStage} 关 · 时长 ${stage.duration}s · 难度 ×${overview.difficulty.toFixed(2)}`,
    );

    // Floating corner status readouts (recessed, non-clickable, crisp typography)
    const badgeY = Math.round(lerp(220, 226, t));
    framePlaque(cmds, 'lobby-squad-badge', 124, badgeY, 208, 62, COLORS.readoutFill, hero.accent, COLORS.readoutHi, { alpha: 0.90, raised: false });
    cmds.push({ id: 'lobby-squad-well', kind: 'rect', x: 48, y: badgeY, w: 42, h: 42, fill: COLORS.well, radius: 0 });
    cmds.push({ id: 'lobby-squad-ico', kind: 'image', x: 48, y: badgeY, w: 38, h: 38, asset: hero.asset });
    text(cmds, 'lobby-squad-lbl', 148, badgeY - 13, `${hero.name} · ${hero.codename}`, 14, hero.accent);
    shadowText(cmds, 'lobby-squad-val', 148, badgeY + 12, `开局 ${overview.initialUnits} / ${overview.maxUnits}`, 19, COLORS.ink);

    framePlaque(cmds, 'lobby-arm-badge', 596, badgeY, 208, 62, COLORS.readoutFill, weapon.color, weapon.color, { alpha: 0.90, raised: false });
    cmds.push({ id: 'lobby-arm-well', kind: 'rect', x: 520, y: badgeY, w: 42, h: 42, fill: COLORS.well, radius: 0 });
    cmds.push({ id: 'lobby-arm-ico', kind: 'image', x: 520, y: badgeY, w: 38, h: 38, asset: weapon.asset });
    text(cmds, 'lobby-arm-lbl', 620, badgeY - 13, `${weapon.name} LV.${overview.equippedWeaponLevel}`, 14, weapon.color);
    shadowText(cmds, 'lobby-arm-val', 620, badgeY + 12, `火力 ×${overview.damageMul.toFixed(2)}`, 20, COLORS.ink);

    // Lightweight foldable pre-battle info bar (collapsed by default; expands upward above CTA)
    if (!infoOpen) {
        const foldHot = isHot(hover, 360, m.barY, m.barW, m.barH);
        const foldY = foldHot ? m.barY - 1 : m.barY;
        framePlaque(
            cmds,
            'lobby-fold-bar',
            360,
            foldY,
            foldHot ? m.barW + 4 : m.barW,
            m.barH,
            foldHot ? COLORS.btnHover : '#133044',
            foldHot ? COLORS.brightGold : canUpgrade ? COLORS.gold : COLORS.btnBorder,
            foldHot ? COLORS.ctaHi : canUpgrade ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip: '#091a26', lipHeight: 4 },
        );
        pushIcon(
            cmds,
            'lobby-fold-ico',
            canUpgrade ? 'talent' : 'visa',
            360 - m.barW * 0.5 + 28,
            foldY,
            canUpgrade ? COLORS.brightGold : COLORS.cyanBright,
            2.0,
        );
        const summary = canUpgrade
            ? `充能 ${meta.visaCharge}/${VISA_CHARGE_MAX} · 倍率 ×${overview.riceMultiplier.toFixed(2)} · 可强化`
            : `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX} · 米饭倍率 ×${overview.riceMultiplier.toFixed(2)}`;
        text(cmds, 'lobby-fold-txt', 340, foldY, summary, 15, canUpgrade ? COLORS.brightGold : COLORS.muted);
        text(
            cmds,
            'lobby-fold-cue',
            360 + m.barW * 0.5 - 46,
            foldY,
            '展开 ▴',
            15,
            foldHot || canUpgrade ? COLORS.brightGold : COLORS.cyanBright,
        );
        hits.push({
            id: 'toggle-lobby-info',
            x0: 360 - m.barW * 0.5 - 2,
            x1: 360 + m.barW * 0.5 + 2,
            y0: m.barY - m.barH * 0.5 - 2,
            y1: m.barY + m.barH * 0.5 + 2,
        });
    } else {
        framePlaque(
            cmds,
            'lobby-drawer-bg',
            360,
            m.drawerY,
            648,
            m.drawerH,
            '#0b1b29',
            COLORS.cyan,
            COLORS.cyanBright,
            { alpha: 0.96, raised: false, rivets: true },
        );

        const foldHot = isHot(hover, 284, m.hdrY, 464, m.hdrH);
        const hdrDrawY = foldHot ? m.hdrY - 1 : m.hdrY;
        framePlaque(
            cmds,
            'lobby-fold-open',
            284,
            hdrDrawY,
            464,
            m.hdrH,
            foldHot ? COLORS.btnHover : COLORS.activeFill,
            foldHot ? COLORS.brightGold : COLORS.cyanBright,
            COLORS.ctaHi,
            { raised: true, lip: COLORS.activeLip, lipHeight: 4 },
        );
        pushIcon(cmds, 'lobby-fold-open-ico', 'visa', 82, hdrDrawY, COLORS.cyanBright, 2.0);
        shadowText(cmds, 'lobby-fold-open-txt', 252, hdrDrawY, '战前情报 · 充能与推荐目标', 16, COLORS.ink);
        text(cmds, 'lobby-fold-open-cue', 470, hdrDrawY, '收起 ▾', 15, COLORS.brightGold);
        hits.push({
            id: 'toggle-lobby-info',
            x0: 50,
            x1: 518,
            y0: m.hdrY - m.hdrH * 0.5 - 2,
            y1: m.hdrY + m.hdrH * 0.5 + 2,
        });

        button(
            cmds,
            hits,
            hover,
            'help',
            600,
            m.hdrY,
            '指南',
            136,
            m.hdrH,
            COLORS.btnFill,
            COLORS.btnBorder,
            16,
            { icon: 'book', iconColor: COLORS.cyanBright, lipHeight: 4, pad: 2, rivets: false },
        );

        // Recessed VISA pity charge & rice multiplier bar
        framePlaque(cmds, 'lobby-charge', 360, m.chargeY, 616, m.chargeH, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { raised: false });
        text(cmds, 'lobby-charge-txt', 148, m.chargeY, `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX}`, 15, COLORS.cyanBright);
        segmentedBar(cmds, 'lobby-charge-bar', 326, m.chargeY, 132, 16, meta.visaCharge, VISA_CHARGE_MAX, COLORS.cyanBright);
        const yieldTxt = meta.activeAffixes.length > 0
            ? `倍率 ×${overview.riceMultiplier.toFixed(2)} (${meta.activeAffixes.length}词条)`
            : `米饭倍率 ×${overview.riceMultiplier.toFixed(2)}`;
        text(cmds, 'lobby-yield-txt', 536, m.chargeY, yieldTxt, 15, COLORS.brightGold);

        // Raised Goal Action Button
        const goalHot = isHot(hover, 360, m.goalY, 616, m.goalH);
        const goalDrawY = goalHot ? m.goalY - 1 : m.goalY;
        framePlaque(
            cmds,
            'lobby-goal',
            360,
            goalDrawY,
            616,
            m.goalH,
            goalHot ? COLORS.btnHover : '#183c54',
            goalHot ? COLORS.ctaBorder : COLORS.gold,
            COLORS.brightGold,
            { raised: true, lip: '#0b202e', lipHeight: 4 },
        );
        pushIcon(cmds, 'lobby-goal-ico', 'talent', 78, goalDrawY, COLORS.brightGold, 2.1);
        shadowText(cmds, 'lobby-goal-txt', 344, goalDrawY, `推荐目标：${goal.text}`, 16, COLORS.brightGold);
        text(cmds, 'lobby-goal-go', 628, goalDrawY, '前往 ▸', 15, COLORS.cyanBright);
        hits.push({
            id: 'quick-upgrade',
            x0: 50,
            x1: 670,
            y0: m.goalY - m.goalH * 0.5 - 2,
            y1: m.goalY + m.goalH * 0.5 + 2,
        });
    }

    // Hero CTA — radiant golden-amber 3D raised plaque anchored cleanly above bottomNav
    button(
        cmds,
        hits,
        hover,
        'start-flow',
        360,
        m.ctaY,
        '开始战斗',
        m.ctaW,
        m.ctaH,
        COLORS.ctaFill,
        COLORS.ctaBorder,
        Math.round(lerp(28, 36, t)),
        {
            border: COLORS.ctaBorder,
            hi: COLORS.ctaHi,
            lip: COLORS.ctaLip,
            lipHeight: 6,
            icon: 'play',
            iconColor: COLORS.ctaHi,
            sub: `选出发祝福 · 挑战第 ${stage.id} 关 (${stage.duration}s)`,
            subColor: COLORS.ctaHi,
            pad: 3,
        },
    );
}

function blessingPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    offer: BlessingDef[],
    h: number,
) {
    stationHeader(cmds, '出发祝福 · 三选一', '肉鸽构筑先导：选一项祝福带入本局（收益与代价并存）');

    const t = layoutT(h);
    const backY = h - Math.round(lerp(44, 62, t));
    const actionY = backY - Math.round(lerp(68, 86, t));
    const cardH = Math.round(lerp(166, 216, t));
    const step = Math.round(lerp(186, 246, t));
    const firstY = Math.round((184 + (actionY - 46) - step * 2) * 0.5);

    for (let i = 0; i < 3; i++) {
        const b = offer[i];
        if (!b) continue;
        const y = firstY + i * step;
        const hot = isHot(hover, 360, y, 648, cardH);
        const rare = b.unlockVisa > 0;
        const accent = rare ? COLORS.brightGold : COLORS.cyanBright;

        framePlaque(
            cmds,
            `bless-card-${i}`,
            360,
            hot ? y - 1 : y,
            hot ? 652 : 648,
            cardH,
            hot ? COLORS.btnHover : COLORS.btnFill,
            hot ? COLORS.brightGold : accent,
            hot ? COLORS.ctaHi : COLORS.btnHi,
            { raised: true, lip: COLORS.btnLip, lipHeight: 6, rivets: true, rivetColor: accent },
        );

        const wellX = 104;
        const wellH = cardH - 36;
        cmds.push({ id: `bless-well-${i}`, kind: 'rect', x: wellX, y, w: 98, h: wellH, fill: COLORS.well, radius: 0 });
        pushIcon(cmds, `bless-ico-${i}`, 'blessing', wellX, y - 16, accent, 3.6);
        text(cmds, `bless-tag-${i}`, wellX, y + wellH * 0.5 - 20, rare ? '稀有协议' : '常规协议', 15, accent);

        const cx = 390;
        shadowText(cmds, `bless-name-${i}`, cx, y - Math.round(cardH * 0.28), b.name, 26, COLORS.ink);
        const stripH = Math.round(lerp(38, 46, t));
        cmds.push({ id: `bless-good-bg-${i}`, kind: 'rect', x: cx, y: y + 2, w: 384, h: stripH, fill: '#123828', radius: 0 });
        text(cmds, `bless-good-${i}`, cx, y + 2, `▲ ${b.benefitText}`, 19, COLORS.goodBright);
        cmds.push({ id: `bless-bad-bg-${i}`, kind: 'rect', x: cx, y: y + stripH + 10, w: 384, h: stripH - 2, fill: '#3a1620', radius: 0 });
        text(cmds, `bless-bad-${i}`, cx, y + stripH + 10, `▼ ${b.costText}`, 17, COLORS.badBright);

        framePlaque(cmds, `bless-go-${i}`, 632, y + 18, 86, 42, COLORS.activeFill, accent, COLORS.ink, { raised: false });
        text(cmds, `bless-go-txt-${i}`, 632, y + 18, '选定 ▸', 16, COLORS.ink);

        hits.push({ id: `pick-blessing-${i}`, x0: 34, x1: 686, y0: y - cardH * 0.5 - 3, y1: y + cardH * 0.5 + 3 });
    }

    const canReroll = meta.rice >= BLESSING_REROLL_RICE;
    button(
        cmds,
        hits,
        hover,
        'reroll-blessing',
        196,
        actionY,
        `刷新 (${BLESSING_REROLL_RICE} 米饭)`,
        310,
        Math.round(lerp(56, 68, t)),
        canReroll ? COLORS.ctaFill : COLORS.disabledFill,
        canReroll ? COLORS.ctaBorder : COLORS.disabledBorder,
        20,
        {
            lip: canReroll ? COLORS.ctaLip : COLORS.disabledLip,
            icon: 'dice',
            iconColor: canReroll ? COLORS.ctaHi : COLORS.dim,
            pad: 3,
        },
    );
    button(
        cmds,
        hits,
        hover,
        'skip-blessing',
        524,
        actionY,
        '不带祝福出发',
        310,
        Math.round(lerp(56, 68, t)),
        COLORS.btnFill,
        COLORS.cyanBright,
        20,
        { icon: 'play', iconColor: COLORS.ink, pad: 3 },
    );
    button(cmds, hits, hover, 'back-lobby', 360, backY, '返回大厅', 300, Math.round(lerp(48, 58, t)), COLORS.btnFill, COLORS.btnBorder, 19);
}

function heroSubTabs(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    activeTab: 'roster' | 'talents',
    previewHeroId?: HeroId,
) {
    const deployed = getHeroDef(meta.selectedHero);
    const preview = getHeroDef(previewHeroId ?? meta.selectedHero);
    const subtitle = activeTab === 'roster'
        ? (preview.id === deployed.id
            ? `当前上阵：${deployed.name} · ${deployed.codename}（${deployed.role}）`
            : `预览中：${preview.name} · 当前上阵：${deployed.name}`)
        : `当前上阵：${deployed.name} · 消耗米饭永久强化，随时免费洗点`;
    stationHeader(cmds, '英雄主界面', subtitle, 138, 60);

    const tabY = 198;
    const tabs: Array<['roster' | 'talents', string, string, OutOfMatchIconKind]> = [
        ['roster', 'hero-tab-roster', `英雄列表 (${HERO_DEFS.length})`, 'hero'],
        ['talents', 'hero-tab-talents', '营地天赋', 'talent'],
    ];
    for (let i = 0; i < tabs.length; i++) {
        const [tabKey, hitId, label, icon] = tabs[i];
        const x = 198 + i * 324;
        const active = activeTab === tabKey;
        button(
            cmds,
            hits,
            hover,
            hitId,
            x,
            tabY,
            label,
            304,
            42,
            active ? COLORS.activeFill : COLORS.btnFill,
            active ? COLORS.brightGold : COLORS.btnBorder,
            17,
            {
                icon,
                iconColor: active ? COLORS.brightGold : COLORS.cyanBright,
                lip: active ? COLORS.activeLip : COLORS.btnLip,
                lipHeight: 4,
                pad: 2,
                rivets: false,
            },
        );
    }
}

function heroRosterPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
) {
    const previewHero = getHeroDef(state.previewHeroId ?? meta.selectedHero);
    const isDeployed = previewHero.id === meta.selectedHero;
    const live3d = state.hasLive3dBackdrop === true;
    heroSubTabs(cmds, hits, hover, meta, 'roster', previewHero.id);

    const weapon = getArmoryDef(meta.equippedWeapon);
    const overview = computeMetaOverview(meta, previewHero.id);
    const m = heroDeckMetrics(h);
    const vp = heroShowcaseViewport(h);
    const t = m.t;

    // Lobby-style floating corner badges in the open upper 3D showcase stage (non-clickable)
    const badgeY = vp.y0 + 30;
    framePlaque(
        cmds,
        'hero-role-pill',
        128,
        badgeY,
        184,
        44,
        COLORS.readoutFill,
        previewHero.accent,
        previewHero.accent,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-name', 128, badgeY - 9, `${previewHero.name} · ${previewHero.codename}`, 16, COLORS.ink);
    text(cmds, 'hero-role-txt', 128, badgeY + 12, previewHero.role, 13, previewHero.accent);

    framePlaque(
        cmds,
        'hero-active-pill',
        592,
        badgeY,
        184,
        44,
        isDeployed ? '#143828' : COLORS.readoutFill,
        isDeployed ? COLORS.goodBorder : COLORS.cyanBright,
        isDeployed ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-active-txt', 592, badgeY - 9, isDeployed ? '当前上阵 ✓' : '预览查看中', 15, isDeployed ? COLORS.goodBright : COLORS.cyanBright);
    text(cmds, 'hero-vp-hint', 592, badgeY + 12, '左右拖动 360° 预览', 12, COLORS.muted);

    // Subtle pedestal glow in 2D preview behind the centered 3D voxel model
    if (!live3d) {
        cmds.push({
            id: 'hero-port-aura',
            kind: 'ellipse',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(22, 36, t)),
            w: Math.round(lerp(186, 240, t)),
            h: Math.round(lerp(36, 48, t)),
            fill: previewHero.accent,
            alpha: 0.28,
        });
    }

    // Lower Command Deck (Lobby-style): Telemetry Strip + Passive & Deploy CTA + Left-Aligned Hero List
    framePlaque(cmds, 'hero-stat-strip', 360, m.stripY, 648, m.stripH, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { alpha: 0.94, raised: false });
    const stats: Array<[string, string]> = [
        [`开局 ${overview.initialUnits}/${overview.maxUnits}`, COLORS.cyanBright],
        [`火力 ×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        [`射程 ${overview.fireRange.toFixed(1)}格`, COLORS.goodBright],
        [`武装 ${weapon.name} LV.${overview.equippedWeaponLevel}`, weapon.color],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [label, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `hero-stat-${i}`, sx, m.stripY, label, 14, col);
    }

    // Passive Readout (left) + Explicit Deploy ("上阵") Button (right)
    framePlaque(
        cmds,
        'hero-pass-box',
        228,
        m.actionY,
        384,
        m.actionH,
        COLORS.readoutFill,
        COLORS.gold,
        COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: previewHero.accent },
    );
    shadowText(cmds, 'hero-pass-title', 228, m.actionY - Math.round(m.actionH * 0.22), `专属特性 · ${previewHero.passiveTitle}`, 16, COLORS.brightGold);
    text(cmds, 'hero-pass-desc', 228, m.actionY + Math.round(m.actionH * 0.22), previewHero.passiveDesc, 14, COLORS.cream);

    button(
        cmds,
        hits,
        hover,
        'deploy-hero',
        556,
        m.actionY,
        isDeployed ? '已上阵 ✓' : `设为上阵 · ${previewHero.name}`,
        252,
        m.actionH,
        isDeployed ? COLORS.goodFill : COLORS.ctaFill,
        isDeployed ? COLORS.goodBorder : COLORS.ctaBorder,
        Math.round(lerp(18, 21, t)),
        {
            hi: isDeployed ? COLORS.goodHi : COLORS.ctaHi,
            lip: isDeployed ? COLORS.goodLip : COLORS.ctaLip,
            lipHeight: 5,
            icon: isDeployed ? 'check' : 'play',
            iconColor: isDeployed ? COLORS.goodHi : COLORS.ctaHi,
            pad: 2,
            rivets: false,
        },
    );

    // Left-Aligned Hero List Grid (3 columns per row: Row 0 = 0..2, Row 1 = 3..4 left-aligned!)
    const cardW = 204;
    const cardH = m.cardH;
    for (let i = 0; i < HERO_DEFS.length; i++) {
        const item = HERO_DEFS[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 136 + col * 224;
        const y = row === 0 ? m.row0Y : m.row1Y;
        const deployed = meta.selectedHero === item.id;
        const previewing = previewHero.id === item.id;
        const hot = isHot(hover, x, y, cardW, cardH);

        const fill = previewing ? COLORS.activeFill : deployed ? '#173b36' : hot ? COLORS.btnHover : COLORS.btnFill;
        const border = previewing ? COLORS.brightGold : deployed ? COLORS.goodBorder : hot ? COLORS.ctaHi : item.accent;
        const lip = previewing ? COLORS.activeLip : deployed ? COLORS.goodLip : COLORS.btnLip;

        framePlaque(
            cmds,
            `hero-card-${item.id}`,
            x,
            hot ? y - 1 : y,
            cardW,
            cardH,
            fill,
            border,
            previewing || hot ? COLORS.ctaHi : item.accent,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const pillH = 24;
        const pillY = y + cardH * 0.5 - 16;
        const bodyCenterY = Math.round((y - cardH * 0.5 + (pillY - pillH * 0.5)) * 0.5);
        const wellS = Math.round(lerp(52, 74, t));
        const portX = x - Math.round(lerp(58, 54, t));
        cmds.push({ id: `hero-cwell-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY, w: wellS + 6, h: wellS + 6, fill: COLORS.well, radius: 0 });
        cmds.push({ id: `hero-crim-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY - wellS * 0.5 - 1, w: wellS + 2, h: 3, fill: item.accent, radius: 0 });
        cmds.push({
            id: `hero-cart-${item.id}`,
            kind: 'image',
            x: portX,
            y: bodyCenterY,
            w: wellS,
            h: wellS,
            asset: item.asset,
        });

        const txtX = x + Math.round(lerp(32, 36, t));
        shadowText(cmds, `hero-cname-${item.id}`, txtX, bodyCenterY - Math.round(lerp(13, 18, t)), item.name, Math.round(lerp(18, 21, t)), previewing ? COLORS.brightGold : COLORS.ink);
        text(cmds, `hero-crole-${item.id}`, txtX, bodyCenterY + Math.round(lerp(12, 10, t)), item.role, 13, previewing ? COLORS.ctaHi : COLORS.muted);
        if (cardH >= 132) {
            text(cmds, `hero-ccode-${item.id}`, txtX, bodyCenterY + 30, item.codename, 12, COLORS.dim);
        }

        const pillFill = deployed ? '#143828' : previewing ? '#6e4910' : COLORS.well;
        const pillBorder = deployed ? COLORS.goodBorder : previewing ? COLORS.brightGold : item.accent;
        const pillText = deployed ? '已上阵 ✓' : previewing ? '预览中' : item.shortTrait;
        const pillCol = deployed ? COLORS.goodBright : previewing ? COLORS.brightGold : item.accent;
        framePlaque(
            cmds,
            `hero-cpill-${item.id}`,
            x,
            pillY,
            182,
            pillH,
            pillFill,
            pillBorder,
            COLORS.ink,
            { raised: false },
        );
        text(cmds, `hero-cstat-${item.id}`, x, pillY, pillText, 13, pillCol);

        hits.push({
            id: `preview-hero-${item.id}`,
            x0: x - cardW * 0.5 - 2,
            x1: x + cardW * 0.5 + 2,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }
}

function talentsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    h: number,
) {
    heroSubTabs(cmds, hits, hover, meta, 'talents');
    const overview = computeMetaOverview(meta);
    const t = layoutT(h);

    const sumY = 250;
    framePlaque(cmds, 'tal-summary', 360, sumY, 648, 40, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { raised: false });
    const stats: Array<[string, string, string]> = [
        ['开局', `${overview.initialUnits}人`, COLORS.cyanBright],
        ['上限', `${overview.maxUnits}人`, COLORS.goodBright],
        ['火力', `×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        ['射程', `${overview.fireRange.toFixed(1)}格`, COLORS.ink],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [lbl, val, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `tal-sum-${i}`, sx, sumY, `${lbl} ${val}`, 16, col);
    }

    const respecY = h - Math.round(lerp(154, 168, t));
    const gridTop = 280;
    const gridBot = respecY - 38;
    const rowGap = Math.round(lerp(12, 20, t));
    const cardH = Math.min(206, Math.floor((gridBot - gridTop - rowGap * 2) / 3));
    const step = cardH + rowGap;
    const row0Y = gridTop + Math.floor(cardH * 0.5);

    for (let i = 0; i < TALENT_DEFS.length; i++) {
        const def = TALENT_DEFS[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = col === 0 ? 194 : 526;
        const y = row0Y + row * step;
        const lv = meta.talents[def.id] ?? 0;
        const cost = getTalentUpgradeCost(meta, def.id);
        const maxed = cost === null;
        const affordable = cost !== null && meta.rice >= cost;
        const hot = isHot(hover, x, y, 312, cardH);

        const fill = maxed ? COLORS.goodFill : affordable ? COLORS.btnFill : COLORS.disabledFill;
        const border = hot ? COLORS.brightGold : maxed ? COLORS.goodBorder : affordable ? COLORS.ctaBorder : COLORS.disabledBorder;
        const lip = maxed ? COLORS.goodLip : affordable ? COLORS.btnLip : COLORS.disabledLip;

        framePlaque(
            cmds,
            `tal-${def.id}`,
            x,
            hot ? y - 1 : y,
            312,
            cardH,
            fill,
            border,
            hot ? COLORS.ctaHi : def.accent,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const topY = y - Math.round(cardH * 0.28);
        cmds.push({ id: `tal-well-${def.id}`, kind: 'rect', x: x - 114, y: topY, w: 44, h: 44, fill: COLORS.well, radius: 0 });
        pushIcon(cmds, `tal-ico-${def.id}`, TALENT_ICON_MAP[def.id], x - 114, topY, def.accent, 2.5);
        shadowText(cmds, `tal-name-${def.id}`, x - 18, topY, def.name, 21, COLORS.ink);
        text(cmds, `tal-lv-${def.id}`, x + 108, topY, `${lv}/${def.maxLevel}`, 16, def.accent);

        segmentedBar(cmds, `tal-bar-${def.id}`, x, y - 2, 276, 16, lv, def.maxLevel, def.accent);
        text(cmds, `tal-desc-${def.id}`, x, y + Math.round(cardH * 0.16), def.shortDesc, 15, COLORS.muted);

        const pillY = y + Math.round(cardH * 0.34);
        framePlaque(
            cmds,
            `tal-pill-${def.id}`,
            x,
            pillY,
            274,
            32,
            maxed ? '#103624' : affordable ? '#6e4910' : COLORS.well,
            maxed ? COLORS.goodBorder : affordable ? COLORS.ctaBorder : COLORS.disabledBorder,
            COLORS.ink,
            { raised: false },
        );
        text(
            cmds,
            `tal-cost-${def.id}`,
            x,
            pillY,
            maxed ? '已满级 ✓' : `升级 · ${cost} 米饭`,
            16,
            maxed ? COLORS.goodBright : affordable ? COLORS.brightGold : COLORS.badBright,
        );
        hits.push({
            id: `upgrade-talent-${def.id}`,
            x0: x - 159,
            x1: x + 159,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }

    button(
        cmds,
        hits,
        hover,
        'respec-talents',
        360,
        respecY,
        '免费洗点（全额退还米饭）',
        460,
        52,
        COLORS.btnFill,
        COLORS.cyanBright,
        20,
        { icon: 'dice', iconColor: COLORS.cyanBright },
    );
}

function weaponsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
) {
    const deployedWeapon = getArmoryDef(meta.selectedWeapon);
    const previewWeapon = getArmoryDef(state.previewWeaponId ?? meta.selectedWeapon);
    const unlocked = isWeaponUnlocked(meta, previewWeapon.id);
    const isEquipped = previewWeapon.id === deployedWeapon.id;
    const lv = getWeaponLevel(meta, previewWeapon.id);
    const upCost = getWeaponUpgradeCost(meta, previewWeapon.id);
    const live3d = state.hasLive3dBackdrop === true;

    const subtitle = isEquipped
        ? `当前装备：${deployedWeapon.name} · ${deployedWeapon.codename}（LV.${lv}/${deployedWeapon.maxLevel}）`
        : `预览中：${previewWeapon.name} · 当前装备：${deployedWeapon.name} · 核心解锁 / 米饭强化`;
    stationHeader(cmds, '武器主界面', subtitle, 136, 58);

    const overview = computeMetaOverview(meta, undefined, previewWeapon.id);
    const m = heroDeckMetrics(h);
    const vp = weaponShowcaseViewport(h);
    const t = m.t;

    // Floating corner status badges in the open upper 3D showcase stage (recessed, non-clickable)
    const badgeY = vp.y0 + 30;
    framePlaque(
        cmds,
        'wp-role-pill',
        136,
        badgeY,
        200,
        44,
        COLORS.readoutFill,
        previewWeapon.color,
        previewWeapon.color,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'wp-name', 136, badgeY - 9, `${previewWeapon.name} · ${previewWeapon.codename}`, 16, COLORS.ink);
    text(cmds, 'wp-role-txt', 136, badgeY + 12, `${previewWeapon.role} · LV.${lv}/${previewWeapon.maxLevel}`, 13, previewWeapon.color);

    framePlaque(
        cmds,
        'wp-active-pill',
        584,
        badgeY,
        200,
        44,
        isEquipped ? '#143828' : unlocked ? COLORS.readoutFill : '#2a1d2e',
        isEquipped ? COLORS.goodBorder : unlocked ? COLORS.cyanBright : COLORS.brightGold,
        isEquipped ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.90, raised: false },
    );
    const statusLabel = isEquipped
        ? '当前装备 ✓'
        : unlocked
            ? '已解锁 · 可装备'
            : `未解锁 · ${previewWeapon.unlockVisa}核心`;
    const statusColor = isEquipped
        ? COLORS.goodBright
        : unlocked
            ? COLORS.cyanBright
            : COLORS.brightGold;
    shadowText(cmds, 'wp-active-txt', 584, badgeY - 9, statusLabel, 15, statusColor);
    text(cmds, 'wp-vp-hint', 584, badgeY + 12, '左右拖动 360° 预览', 12, COLORS.muted);

    if (!live3d) {
        cmds.push({
            id: 'wp-port-aura',
            kind: 'ellipse',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(22, 36, t)),
            w: Math.round(lerp(196, 256, t)),
            h: Math.round(lerp(36, 48, t)),
            fill: previewWeapon.color,
            alpha: 0.28,
        });
    }

    // Lower Command Deck: Telemetry Strip + Trait & Dual Action Buttons + Left-Aligned 5 Meme Weapon Grid
    framePlaque(cmds, 'wp-stat-strip', 360, m.stripY, 648, m.stripH, COLORS.readoutFill, COLORS.readoutBorder, previewWeapon.color, { alpha: 0.94, raised: false });
    const basePellets = 1 + (previewWeapon.pelletsBonus ?? 0);
    const stats: Array<[string, string]> = [
        [`强化 LV.${lv}/${previewWeapon.maxLevel}`, previewWeapon.color],
        [`火力 ×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        [`间隔 ×${overview.intervalMul.toFixed(2)}`, COLORS.cyanBright],
        [`射程 ${overview.fireRange.toFixed(1)}格 · ${basePellets}弹起`, COLORS.goodBright],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [label, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `wp-stat-${i}`, sx, m.stripY, label, 14, col);
    }

    // Left: Recessed Meme Weapon Trait Plaque (x = 172, w = 272 -> [36, 308])
    framePlaque(
        cmds,
        'wp-pass-box',
        172,
        m.actionY,
        272,
        m.actionH,
        COLORS.readoutFill,
        COLORS.gold,
        COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: previewWeapon.color },
    );
    shadowText(cmds, 'wp-pass-title', 172, m.actionY - Math.round(m.actionH * 0.22), `梗技 · ${previewWeapon.passiveTitle}`, 16, COLORS.brightGold);
    text(cmds, 'wp-pass-desc', 172, m.actionY + Math.round(m.actionH * 0.22), previewWeapon.shortTrait, 14, COLORS.cream);

    // Middle-Right: Unlock / Equip Primary Button (x = 412, w = 176 -> hit [322, 502])
    const canUnlock = !unlocked && meta.visaCores >= previewWeapon.unlockVisa;
    const primaryLabel = isEquipped
        ? '已装备 ✓'
        : unlocked
            ? `装备 · ${previewWeapon.name}`
            : `解锁 ${previewWeapon.unlockVisa}核心`;
    const primaryFill = isEquipped
        ? COLORS.goodFill
        : unlocked
            ? COLORS.ctaFill
            : canUnlock
                ? COLORS.activeFill
                : COLORS.disabledFill;
    const primaryBorder = isEquipped
        ? COLORS.goodBorder
        : unlocked
            ? COLORS.ctaBorder
            : canUnlock
                ? COLORS.brightGold
                : COLORS.disabledBorder;
    const primaryLip = isEquipped
        ? COLORS.goodLip
        : unlocked
            ? COLORS.ctaLip
            : canUnlock
                ? COLORS.activeLip
                : COLORS.disabledLip;
    button(
        cmds,
        hits,
        hover,
        'weapon-primary',
        412,
        m.actionY,
        primaryLabel,
        176,
        m.actionH,
        primaryFill,
        primaryBorder,
        Math.round(lerp(16, 18, t)),
        {
            hi: isEquipped ? COLORS.goodHi : COLORS.ctaHi,
            lip: primaryLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Far-Right: Rice Upgrade Button (x = 598, w = 172 -> hit [510, 686])
    const canUp = unlocked && upCost !== null && meta.rice >= upCost;
    const upLabel = !unlocked
        ? '需先解锁'
        : upCost === null
            ? '已满级 ✓'
            : `强化 ${upCost}米`;
    const upFill = !unlocked
        ? COLORS.disabledFill
        : upCost === null
            ? COLORS.goodFill
            : canUp
                ? COLORS.ctaFill
                : COLORS.badFill;
    const upBorder = !unlocked
        ? COLORS.disabledBorder
        : upCost === null
            ? COLORS.goodBorder
            : canUp
                ? COLORS.ctaBorder
                : COLORS.badBorder;
    const upLip = !unlocked
        ? COLORS.disabledLip
        : upCost === null
            ? COLORS.goodLip
            : canUp
                ? COLORS.ctaLip
                : COLORS.badLip;
    button(
        cmds,
        hits,
        hover,
        'weapon-upgrade',
        598,
        m.actionY,
        upLabel,
        172,
        m.actionH,
        upFill,
        upBorder,
        Math.round(lerp(16, 18, t)),
        {
            lip: upLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Left-Aligned 5 Meme Weapon Cards Grid (Row 0 = 0..2, Row 1 = 3..4 left-aligned!)
    const cardW = 204;
    const cardH = m.cardH;
    for (let i = 0; i < ARMORY_DEFS.length; i++) {
        const item = ARMORY_DEFS[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 136 + col * 224;
        const y = row === 0 ? m.row0Y : m.row1Y;
        const itemUnlocked = isWeaponUnlocked(meta, item.id);
        const itemEquipped = deployedWeapon.id === item.id;
        const previewing = previewWeapon.id === item.id;
        const itemLv = getWeaponLevel(meta, item.id);
        const hot = isHot(hover, x, y, cardW, cardH);

        const fill = previewing
            ? COLORS.activeFill
            : itemEquipped
                ? '#173b36'
                : hot
                    ? COLORS.btnHover
                    : itemUnlocked
                        ? COLORS.btnFill
                        : COLORS.disabledFill;
        const border = previewing
            ? COLORS.brightGold
            : itemEquipped
                ? COLORS.goodBorder
                : hot
                    ? COLORS.ctaHi
                    : itemUnlocked
                        ? item.color
                        : COLORS.disabledBorder;
        const lip = previewing
            ? COLORS.activeLip
            : itemEquipped
                ? COLORS.goodLip
                : itemUnlocked
                    ? COLORS.btnLip
                    : COLORS.disabledLip;

        framePlaque(
            cmds,
            `wp-card-${item.id}`,
            x,
            hot ? y - 1 : y,
            cardW,
            cardH,
            fill,
            border,
            previewing || hot ? COLORS.ctaHi : item.color,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const pillH = 24;
        const pillY = y + cardH * 0.5 - 16;
        const bodyCenterY = Math.round((y - cardH * 0.5 + (pillY - pillH * 0.5)) * 0.5);
        const wellS = Math.round(lerp(52, 74, t));
        const portX = x - Math.round(lerp(58, 54, t));
        cmds.push({ id: `wp-cwell-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY, w: wellS + 6, h: wellS + 6, fill: COLORS.well, radius: 0 });
        cmds.push({ id: `wp-crim-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY - wellS * 0.5 - 1, w: wellS + 2, h: 3, fill: itemUnlocked ? item.color : COLORS.disabledBorder, radius: 0 });
        cmds.push({
            id: `wp-cart-${item.id}`,
            kind: 'image',
            x: portX,
            y: bodyCenterY,
            w: wellS,
            h: wellS,
            asset: item.asset,
            alpha: itemUnlocked || previewing ? 1 : 0.65,
        });

        const txtX = x + Math.round(lerp(32, 36, t));
        shadowText(cmds, `wp-cname-${item.id}`, txtX, bodyCenterY - Math.round(lerp(13, 18, t)), item.name, Math.round(lerp(18, 21, t)), previewing ? COLORS.brightGold : itemUnlocked ? COLORS.ink : COLORS.muted);
        text(cmds, `wp-crole-${item.id}`, txtX, bodyCenterY + Math.round(lerp(12, 10, t)), itemUnlocked ? `${item.role} LV.${itemLv}` : `${item.unlockVisa}核心解锁`, 13, previewing ? COLORS.ctaHi : itemUnlocked ? COLORS.muted : COLORS.brightGold);
        if (cardH >= 132) {
            text(cmds, `wp-ccode-${item.id}`, txtX, bodyCenterY + 30, item.codename, 12, COLORS.dim);
        }

        const pillFill = itemEquipped ? '#143828' : previewing ? '#6e4910' : COLORS.well;
        const pillBorder = itemEquipped ? COLORS.goodBorder : previewing ? COLORS.brightGold : itemUnlocked ? item.color : COLORS.disabledBorder;
        const pillText = itemEquipped
            ? '已装备 ✓'
            : previewing
                ? '预览中'
                : itemUnlocked
                    ? item.shortTrait
                    : `需 ${item.unlockVisa} VISA核心`;
        const pillCol = itemEquipped
            ? COLORS.goodBright
            : previewing
                ? COLORS.brightGold
                : itemUnlocked
                    ? item.color
                    : COLORS.dim;
        framePlaque(
            cmds,
            `wp-cpill-${item.id}`,
            x,
            pillY,
            182,
            pillH,
            pillFill,
            pillBorder,
            COLORS.ink,
            { raised: false },
        );
        text(cmds, `wp-cstat-${item.id}`, x, pillY, pillText, 13, pillCol);

        hits.push({
            id: `preview-weapon-${item.id}`,
            x0: x - cardW * 0.5 - 2,
            x1: x + cardW * 0.5 + 2,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }
}

function stagesPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    stagePage: number | undefined,
    h: number,
) {
    const overview = computeMetaOverview(meta);
    const maxUnlocked = getMaxUnlockedStage(meta);
    const maxPage = Math.floor((maxUnlocked - 1) / STAGES_PER_CHAPTER) + 1;
    const defaultPage = Math.floor((meta.selectedStage - 1) / STAGES_PER_CHAPTER);
    const pageIdx = Math.max(0, Math.min(maxPage, stagePage ?? defaultPage));
    const chapterStages = getStageChapterList(pageIdx);
    const firstId = chapterStages[0].id;
    const lastId = chapterStages[chapterStages.length - 1].id;
    const chapterTheme = getStageTheme(firstId);
    const selectedDef = getStageDef(meta.selectedStage);
    const t = layoutT(h);

    stationHeader(
        cmds,
        `深海推图 · 第 ${pageIdx + 1} 区`,
        '通关当前关自动解锁下一关 · 每关全服固定同图',
    );

    // Chapter pager bar
    const chapY = 200;
    const chapH = 44;
    const canPrev = pageIdx > 0;
    const canNext = pageIdx < maxPage;
    button(
        cmds,
        hits,
        hover,
        'stage-page-prev',
        84,
        chapY,
        '◀ 上区',
        96,
        chapH,
        canPrev ? COLORS.btnFill : COLORS.disabledFill,
        canPrev ? COLORS.btnBorder : COLORS.disabledBorder,
        16,
        { pad: 2, rivets: false, disabled: !canPrev },
    );
    framePlaque(
        cmds,
        'stg-chap-plaque',
        360,
        chapY,
        436,
        chapH,
        COLORS.readoutFill,
        chapterTheme.accent,
        chapterTheme.accent,
        { raised: false },
    );
    shadowText(
        cmds,
        'stg-chap-title',
        360,
        chapY,
        `第 ${firstId}-${lastId} 关 · ${chapterStages[0].themeName}（${chapterTheme.tag}）`,
        17,
        COLORS.ink,
    );
    button(
        cmds,
        hits,
        hover,
        'stage-page-next',
        636,
        chapY,
        '下区 ▶',
        96,
        chapH,
        canNext ? COLORS.btnFill : COLORS.disabledFill,
        canNext ? COLORS.btnBorder : COLORS.disabledBorder,
        16,
        { pad: 2, rivets: false, disabled: !canNext },
    );

    // 5-stage horizontal selector row for current chapter
    const nodeH = Math.round(lerp(82, 108, t));
    const nodeY = Math.round(lerp(274, 294, t));
    const nodeW = 120;
    cmds.push({ id: 'stg-rail-bg', kind: 'rect', x: 360, y: nodeY, w: 540, h: 6, fill: '#1a3044', radius: 0 });

    for (let i = 0; i < chapterStages.length; i++) {
        const s = chapterStages[i];
        const x = 96 + i * 132;
        const unlocked = isStageUnlocked(meta, s.id);
        const cleared = isStageCleared(meta, s.id);
        const selected = meta.selectedStage === s.id;
        const hot = isHot(hover, x, nodeY, nodeW, nodeH);

        const fill = selected
            ? COLORS.activeFill
            : cleared
                ? '#183f36'
                : unlocked
                    ? COLORS.btnFill
                    : COLORS.disabledFill;
        const border = selected || hot
            ? COLORS.brightGold
            : s.isMilestone && unlocked
                ? COLORS.ctaBorder
                : cleared
                    ? COLORS.goodBorder
                    : unlocked
                        ? COLORS.btnBorder
                        : COLORS.disabledBorder;
        const lip = selected ? COLORS.activeLip : unlocked ? COLORS.btnLip : COLORS.disabledLip;

        framePlaque(
            cmds,
            `stg-card-${s.id}`,
            x,
            hot ? nodeY - 1 : nodeY,
            nodeW,
            nodeH,
            fill,
            border,
            selected || hot ? COLORS.ctaHi : s.isMilestone ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip, lipHeight: 5, rivets: s.isMilestone },
        );

        const tagY = nodeY - Math.round(nodeH * 0.30);
        text(
            cmds,
            `stg-tag-${s.id}`,
            x,
            tagY,
            s.isMilestone ? '★ 节点守关' : `第 ${s.id} 关`,
            13,
            s.isMilestone ? COLORS.brightGold : unlocked ? COLORS.cyanBright : COLORS.dim,
        );

        shadowText(
            cmds,
            `stg-num-${s.id}`,
            x,
            nodeY + 1,
            s.id < 10 ? `0${s.id}` : String(s.id),
            Math.round(lerp(24, 28, t)),
            selected ? COLORS.brightGold : unlocked ? COLORS.ink : COLORS.dim,
        );

        const stY = nodeY + Math.round(nodeH * 0.32);
        const statusTxt = selected
            ? '出战中'
            : cleared
                ? '已通关 ✓'
                : unlocked
                    ? '可挑战'
                    : '未解锁';
        const statusCol = selected
            ? COLORS.brightGold
            : cleared
                ? COLORS.goodBright
                : unlocked
                    ? COLORS.cyanBright
                    : COLORS.dim;
        text(cmds, `stg-stat-${s.id}`, x, stY, statusTxt, 13, statusCol);

        hits.push({
            id: `stage-action-${s.id}`,
            x0: x - nodeW * 0.5 - 2,
            x1: x + nodeW * 0.5 + 2,
            y0: nodeY - nodeH * 0.5 - 3,
            y1: nodeY + nodeH * 0.5 + 3,
        });
    }

    // Selected stage detail plaque
    const detailH = Math.round(lerp(114, 148, t));
    const detailY = nodeY + Math.round(nodeH * 0.5 + detailH * 0.5 + lerp(16, 24, t));
    framePlaque(
        cmds,
        'stg-detail',
        360,
        detailY,
        648,
        detailH,
        COLORS.navy,
        selectedDef.isMilestone ? COLORS.brightGold : COLORS.cyan,
        COLORS.ctaHi,
        { raised: false, rivets: true, rivetColor: selectedDef.isMilestone ? COLORS.brightGold : COLORS.cyan },
    );

    const showJump = meta.selectedStage !== maxUnlocked || pageIdx !== Math.floor((maxUnlocked - 1) / STAGES_PER_CHAPTER);
    const titleY = detailY - Math.round(detailH * 0.28);
    shadowText(
        cmds,
        'stg-det-title',
        showJump ? 266 : 360,
        titleY,
        `${selectedDef.fullTitle} · ${selectedDef.themeTag}`,
        Math.round(lerp(19, 22, t)),
        selectedDef.isMilestone ? COLORS.brightGold : COLORS.ink,
    );
    if (showJump) {
        button(
            cmds,
            hits,
            hover,
            'stage-go-latest',
            596,
            titleY,
            `跳至第${maxUnlocked}关`,
            148,
            34,
            COLORS.ctaFill,
            COLORS.ctaBorder,
            14,
            { pad: 2, rivets: false, lipHeight: 3 },
        );
    }

    const specY = detailY + Math.round(detailH * 0.03);
    cmds.push({ id: 'stg-det-well', kind: 'rect', x: 360, y: specY, w: 616, h: 30, fill: COLORS.well, radius: 0 });
    text(
        cmds,
        'stg-det-spec',
        360,
        specY,
        `单局 ${selectedDef.duration}s · 基础难度 ×${selectedDef.baseDifficulty.toFixed(2)} · 米饭 ×${selectedDef.riceMul.toFixed(2)} · 首通 +${selectedDef.firstClearVisa}核心`,
        14,
        COLORS.cyanBright,
    );

    const ruleY = detailY + Math.round(detailH * 0.31);
    text(
        cmds,
        'stg-det-rule',
        360,
        ruleY,
        `全服固定同图 · 已通关 ${meta.highestClearedStage} 关 · 通关第 ${maxUnlocked} 关解锁第 ${maxUnlocked + 1} 关`,
        14,
        COLORS.muted,
    );

    const afxHdrY = detailY + Math.round(detailH * 0.5 + lerp(24, 34, t));
    text(cmds, 'stg-affix-hdr', 360, afxHdrY, '危险词条（可选叠加 · 提升敌人强度与米饭倍率，不改变关卡地图）', 14, COLORS.brightGold);

    const afxH = Math.round(lerp(72, 102, t));
    const afxStep = Math.round(lerp(84, 118, t));
    const afx0Y = afxHdrY + Math.round(lerp(50, 66, t));

    for (let i = 0; i < HEAT_AFFIX_DEFS.length; i++) {
        const a = HEAT_AFFIX_DEFS[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = col === 0 ? 194 : 526;
        const y = afx0Y + row * afxStep;
        const on = meta.activeAffixes.indexOf(a.id) >= 0;
        const hot = isHot(hover, x, y, 312, afxH);

        framePlaque(
            cmds,
            `afx-${a.id}`,
            x,
            hot ? y - 1 : y,
            312,
            afxH,
            on ? COLORS.badFill : hot ? COLORS.btnHover : COLORS.btnFill,
            on ? COLORS.badBorder : hot ? COLORS.brightGold : COLORS.btnBorder,
            on ? COLORS.badHi : COLORS.btnHi,
            { raised: true, lip: on ? COLORS.badLip : COLORS.btnLip, lipHeight: 5, rivets: true, rivetColor: on ? COLORS.badBorder : COLORS.btnBorder },
        );
        cmds.push({ id: `afx-well-${a.id}`, kind: 'rect', x: x - 116, y, w: 44, h: 44, fill: COLORS.well, radius: 0 });
        pushIcon(cmds, `afx-ico-${a.id}`, 'skull', x - 116, y, on ? COLORS.badBright : COLORS.dim, 2.4);
        shadowText(cmds, `afx-name-${a.id}`, x - 20, y - 15, a.name, 19, on ? COLORS.brightGold : COLORS.ink);
        text(cmds, `afx-pct-${a.id}`, x + 104, y - 15, `+${a.riceBonusPct}%`, 15, COLORS.goodBright);
        text(cmds, `afx-desc-${a.id}`, x + 22, y + 16, a.desc, 14, COLORS.muted);
        hits.push({ id: `toggle-affix-${a.id}`, x0: x - 159, x1: x + 159, y0: y - afxH * 0.5 - 3, y1: y + afxH * 0.5 + 3 });
    }

    const footY = Math.min(h - 148, afx0Y + afxStep + Math.round(afxH * 0.5 + lerp(36, 46, t)));
    framePlaque(cmds, 'stg-foot', 360, footY, 648, 46, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    shadowText(
        cmds,
        'stg-foot-txt',
        360,
        footY,
        `综合难度 ×${overview.difficulty.toFixed(2)} · 综合米饭 ×${overview.riceMultiplier.toFixed(2)} · 最高通关 ${meta.highestClearedStage} 关`,
        16,
        COLORS.brightGold,
    );
}

function archivePage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    tab: ArchiveTab,
    h: number,
) {
    stationHeader(cmds, '深海里程碑与祝福池', '达成里程碑自动发奖 · 用 VISA核心解锁稀有祝福');
    const t = layoutT(h);

    const tabY = 204;
    button(cmds, hits, hover, 'archive-tab-ach', 148, tabY, `里程碑 (${meta.achievements.length}/${ACHIEVEMENT_DEFS.length})`, 202, 48, tab === 'ach' ? COLORS.activeFill : COLORS.btnFill, tab === 'ach' ? COLORS.brightGold : COLORS.btnBorder, 17, { pad: 2, rivets: false });
    button(cmds, hits, hover, 'archive-tab-bless', 360, tabY, `祝福池 (${meta.unlockedBlessings.length}/${BLESSING_DEFS.length})`, 202, 48, tab === 'bless' ? COLORS.activeFill : COLORS.btnFill, tab === 'bless' ? COLORS.brightGold : COLORS.btnBorder, 17, { pad: 2, rivets: false });
    button(cmds, hits, hover, 'help', 572, tabY, '新手指南', 202, 48, COLORS.btnFill, COLORS.btnBorder, 17, { pad: 2, rivets: false });

    const footY = h - Math.round(lerp(150, 160, t));
    const gridTop = 242;
    const gridBot = footY - 36;
    const cardH = Math.round(lerp(112, 172, t));
    const step = Math.round((gridBot - gridTop - cardH) / 3);
    const row0Y = Math.round(gridTop + cardH * 0.5);

    if (tab === 'ach') {
        for (let i = 0; i < ACHIEVEMENT_DEFS.length; i++) {
            const a = ACHIEVEMENT_DEFS[i];
            const col = i % 2;
            const row = Math.floor(i / 2);
            const x = col === 0 ? 194 : 526;
            const y = row0Y + row * step;
            const done = meta.achievements.indexOf(a.id) >= 0;

            framePlaque(
                cmds,
                `arc-ach-${a.id}`,
                x,
                y,
                312,
                cardH,
                done ? '#183b2d' : COLORS.readoutFill,
                done ? COLORS.goodBorder : COLORS.readoutBorder,
                done ? COLORS.goodHi : COLORS.readoutHi,
                { raised: false, rivets: true, rivetColor: done ? COLORS.goodBorder : COLORS.readoutBorder },
            );
            const topY = y - Math.round(cardH * 0.25);
            cmds.push({ id: `arc-ach-well-${a.id}`, kind: 'rect', x: x - 116, y: topY, w: 38, h: 38, fill: COLORS.well, radius: 0 });
            pushIcon(cmds, `arc-ach-ico-${a.id}`, done ? 'check' : 'medal', x - 116, topY, done ? COLORS.goodBright : COLORS.dim, 2.2);
            shadowText(cmds, `arc-ach-name-${a.id}`, x - 16, topY, a.name, 18, done ? COLORS.goodBright : COLORS.ink);
            text(cmds, `arc-ach-st-${a.id}`, x + 104, topY, done ? '已完成' : '未达成', 14, done ? COLORS.goodBright : COLORS.muted);
            text(cmds, `arc-ach-desc-${a.id}`, x, y + 4, a.desc, 14, COLORS.muted);
            const rewY = y + Math.round(cardH * 0.30);
            cmds.push({ id: `arc-ach-rewbg-${a.id}`, kind: 'rect', x, y: rewY, w: 280, h: 28, fill: COLORS.well, radius: 0 });
            text(cmds, `arc-ach-rew-${a.id}`, x, rewY, `+${a.rewardRice}米饭  +${a.rewardVisa}核心`, 15, COLORS.brightGold);
        }
    } else {
        for (let i = 0; i < BLESSING_DEFS.length; i++) {
            const b = BLESSING_DEFS[i];
            const col = i % 2;
            const row = Math.floor(i / 2);
            const x = col === 0 ? 194 : 526;
            const y = row0Y + row * step;
            const unlocked = meta.unlockedBlessings.indexOf(b.id) >= 0;
            const canBuy = !unlocked && meta.visaCores >= b.unlockVisa;
            const hot = !unlocked && isHot(hover, x, y, 312, cardH);

            framePlaque(
                cmds,
                `arc-bls-${b.id}`,
                x,
                hot ? y - 1 : y,
                312,
                cardH,
                unlocked ? COLORS.readoutFill : canBuy ? COLORS.btnFill : COLORS.disabledFill,
                hot ? COLORS.brightGold : unlocked ? COLORS.cyan : canBuy ? COLORS.ctaBorder : COLORS.disabledBorder,
                unlocked ? COLORS.cyanBright : COLORS.ctaHi,
                { raised: !unlocked, lip: canBuy ? COLORS.btnLip : COLORS.disabledLip, lipHeight: 5, rivets: true },
            );
            const topY = y - Math.round(cardH * 0.25);
            cmds.push({ id: `arc-bls-well-${b.id}`, kind: 'rect', x: x - 116, y: topY, w: 38, h: 38, fill: COLORS.well, radius: 0 });
            pushIcon(cmds, `arc-bls-ico-${b.id}`, unlocked ? 'blessing' : 'lock', x - 116, topY, unlocked ? COLORS.cyanBright : COLORS.brightGold, 2.2);
            shadowText(cmds, `arc-bls-name-${b.id}`, x - 16, topY, b.name, 18, unlocked ? COLORS.ink : COLORS.muted);
            text(cmds, `arc-bls-st-${b.id}`, x + 104, topY, unlocked ? '已解锁' : `${b.unlockVisa}核心`, 14, unlocked ? COLORS.cyanBright : COLORS.brightGold);
            text(cmds, `arc-bls-g-${b.id}`, x, y + 4, `▲ ${b.benefitText}`, 14, COLORS.goodBright);
            const botY = y + Math.round(cardH * 0.30);
            cmds.push({ id: `arc-bls-bbg-${b.id}`, kind: 'rect', x, y: botY, w: 280, h: 28, fill: COLORS.well, radius: 0 });
            text(cmds, `arc-bls-b-${b.id}`, x, botY, unlocked ? `▼ ${b.costText}` : `点此解锁 (${b.unlockVisa}核心)`, 14, unlocked ? COLORS.badBright : COLORS.brightGold);
            if (!unlocked) {
                hits.push({ id: `unlock-blessing-${b.id}`, x0: x - 159, x1: x + 159, y0: y - cardH * 0.5 - 3, y1: y + cardH * 0.5 + 3 });
            }
        }
    }

    framePlaque(cmds, 'arc-stats', 360, footY, 648, 46, COLORS.readoutFill, COLORS.readoutBorder, COLORS.readoutHi, { raised: false });
    text(
        cmds,
        'arc-stats-txt',
        360,
        footY,
        `生涯：出战 ${meta.stats.runs} · 胜 ${meta.stats.wins} · 击破 ${meta.stats.totalKills} · 峰值 ${meta.stats.bestPeakUnits} 人`,
        15,
        COLORS.cyanBright,
    );
}

function resultsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
) {
    const settlement = state.lastSettlement;
    const won = settlement ? settlement.won : state.result === 'won';
    const hero = getHeroDef(meta.selectedHero);
    const stageName = settlement?.stageName ?? getStageDef(meta.selectedStage).name;
    const blessingName = settlement?.blessingName ?? '无祝福';
    const score = state.score ?? 0;
    const kills = state.kills ?? 0;
    const peak = state.peakUnits ?? 0;
    const elapsed = Math.floor(state.elapsed ?? 0);
    const t = layoutT(h);

    stationHeader(cmds, won ? '前线守住 · 胜利凯旋！' : '小队覆灭 · 撤离返航', `${hero.name} · ${stageName} · 祝福：${blessingName}`);

    const subBtnY = h - Math.round(lerp(50, 74, t));
    const retryY = subBtnY - Math.round(lerp(86, 100, t));
    const goalY = retryY - Math.round(lerp(76, 88, t));
    const ecoH = Math.round(lerp(196, 228, t));
    const ecoY = goalY - Math.round(ecoH * 0.5 + lerp(36, 44, t));
    const combatH = Math.round(lerp(134, 162, t));
    const combatY = ecoY - Math.round(ecoH * 0.5 + combatH * 0.5 + lerp(16, 22, t));

    framePlaque(
        cmds,
        'res-combat',
        360,
        combatY,
        648,
        combatH,
        won ? '#163845' : '#381e26',
        won ? COLORS.cyanBright : COLORS.badBright,
        won ? COLORS.cyanBright : COLORS.badHi,
        { raised: false, rivets: true, rivetColor: won ? COLORS.cyanBright : COLORS.badBright },
    );
    const metrics: Array<[string, string, string]> = [
        ['得分', String(score), COLORS.brightGold],
        ['击破', String(kills), COLORS.ink],
        ['人数峰值', String(peak), COLORS.ink],
        ['存活时长', `${elapsed}s`, COLORS.cyanBright],
    ];
    const metricY = combatY - Math.round(combatH * 0.14);
    for (let i = 0; i < metrics.length; i++) {
        const [lbl, val, col] = metrics[i];
        const mx = 122 + i * 158;
        cmds.push({ id: `res-mwell-${i}`, kind: 'rect', x: mx, y: metricY, w: 142, h: Math.round(combatH * 0.52), fill: COLORS.well, radius: 0 });
        text(cmds, `res-mlbl-${i}`, mx, metricY - 20, lbl, 15, COLORS.muted);
        shadowText(cmds, `res-mval-${i}`, mx, metricY + 12, val, 28, col);
    }
    text(
        cmds,
        'res-tip',
        360,
        combatY + Math.round(combatH * 0.34),
        won
            ? (settlement?.unlockedNextStage
                ? `已自动解锁第 ${settlement.unlockedNextStage} 关！全部战利品已存入深海仓库`
                : '关卡已清空！全部战利品已存入深海仓库')
            : '遇到双减益门可走空道，或用米饭点天赋后再战',
        16,
        won ? COLORS.goodBright : COLORS.badBright,
    );

    const riceGain = (settlement?.riceEarned ?? 0) + (settlement?.riceFromAchievements ?? 0);
    const visaGain = settlement?.visaEarned ?? 0;
    framePlaque(cmds, 'res-economy', 360, ecoY, 648, ecoH, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false, rivets: true });
    shadowText(cmds, 'res-eco-hdr', 360, ecoY - Math.round(ecoH * 0.38), '本局双货币结算', 19, COLORS.ink);

    const vaultY = ecoY - Math.round(ecoH * 0.08);
    cmds.push({ id: 'res-rice-well', kind: 'rect', x: 202, y: vaultY, w: 288, h: 78, fill: COLORS.well, radius: 0 });
    pushIcon(cmds, 'res-rice-ico', 'rice', 98, vaultY, COLORS.brightGold, 3);
    shadowText(cmds, 'res-rice-gain', 236, vaultY - 14, `米饭 +${riceGain}`, 26, COLORS.brightGold);
    text(
        cmds,
        'res-rice-det',
        236,
        vaultY + 18,
        settlement
            ? `基础 ${settlement.riceBase} · 加成 +${settlement.riceBonus}${settlement.riceFromAchievements > 0 ? ` · 成就 +${settlement.riceFromAchievements}` : ''}`
            : '基础结算 + 倍率加成',
        14,
        COLORS.muted,
    );

    cmds.push({ id: 'res-visa-well', kind: 'rect', x: 518, y: vaultY, w: 288, h: 78, fill: COLORS.well, radius: 0 });
    pushIcon(cmds, 'res-visa-ico', 'visa', 414, vaultY, COLORS.cyanBright, 3);
    shadowText(cmds, 'res-visa-gain', 552, vaultY - 14, `VISA核心 +${visaGain}`, 26, COLORS.cyanBright);
    text(
        cmds,
        'res-visa-det',
        552,
        vaultY + 18,
        settlement
            ? `通关+${settlement.visaFromClear} · 词条+${settlement.visaFromAffixAndBlessing} · 充能+${settlement.visaFromCharge}`
            : '通关与充能奖励',
        14,
        COLORS.muted,
    );

    const chgY = ecoY + Math.round(ecoH * 0.22);
    segmentedBar(cmds, 'res-charge-bar', 132, chgY, 128, 16, meta.visaCharge, VISA_CHARGE_MAX, COLORS.cyanBright);
    const chargeText = settlement?.chargeTriggered
        ? `保底充能已满！+1 VISA核心 (${meta.visaCharge}/${VISA_CHARGE_MAX})`
        : `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX}（满3格 +1 VISA核心）`;
    text(cmds, 'res-charge-txt', 442, chgY, chargeText, 15, settlement?.chargeTriggered ? COLORS.goodBright : COLORS.cyanBright);

    const achText = settlement && settlement.newAchievements.length > 0
        ? `达成新成就 ${settlement.newAchievements.length} 项！额外 +${settlement.riceFromAchievements} 米饭 / +${settlement.visaFromAchievements} 核心`
        : `当前库存：${meta.rice} 米饭 · ${meta.visaCores} VISA核心`;
    text(cmds, 'res-ach-txt', 360, ecoY + Math.round(ecoH * 0.39), achText, 15, settlement && settlement.newAchievements.length > 0 ? COLORS.brightGold : COLORS.muted);

    const goal = computeNextGoalHint(meta);
    framePlaque(cmds, 'res-goal', 360, goalY, 648, 48, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    pushIcon(cmds, 'res-goal-ico', 'talent', 66, goalY, COLORS.brightGold, 2.2);
    text(cmds, 'res-goal-txt', 376, goalY, `下一步建议：${goal.text}`, 16, COLORS.brightGold);

    button(
        cmds,
        hits,
        hover,
        'result-retry',
        360,
        retryY,
        won ? `挑战第 ${meta.selectedStage} 关` : `重试第 ${meta.selectedStage} 关`,
        440,
        Math.round(lerp(66, 78, t)),
        COLORS.ctaFill,
        COLORS.ctaBorder,
        26,
        { lip: COLORS.ctaLip, hi: COLORS.ctaHi, icon: 'play', iconColor: COLORS.ctaHi, pad: 3 },
    );
    button(cmds, hits, hover, 'result-upgrade', 196, subBtnY, '前往强化', 306, Math.round(lerp(56, 64, t)), COLORS.btnFill, COLORS.ctaBorder, 20, { icon: 'talent', iconColor: COLORS.brightGold, pad: 3 });
    button(cmds, hits, hover, 'result-home', 524, subBtnY, '返回大厅', 306, Math.round(lerp(56, 64, t)), COLORS.btnFill, COLORS.btnBorder, 20, { icon: 'station', iconColor: COLORS.ink, pad: 3 });
}

function settingsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    state: OutOfMatchState,
    h: number,
) {
    stationHeader(cmds, '系统设置', '操控方式与本地深海肉鸽存档管理');
    const t = layoutT(h);

    const rows: Array<{ label: string; value: string; hitId: string | null; icon: OutOfMatchIconKind }> = [
        { label: '操控方式（点击切换）', value: state.controlMode === 'gesture' ? '手势拖动' : '按钮换道', hitId: 'setting-0', icon: 'gear' },
        { label: '键盘换道', value: '← → / A D', hitId: null, icon: 'map' },
        { label: '局内暂停 / 排行榜', value: 'P / Esc · T', hitId: null, icon: 'trophy' },
        { label: '局外肉鸽存档', value: state.resetConfirmPending ? '再次点击确认清空！' : '清空米饭/核心/天赋', hitId: 'setting-reset', icon: 'skull' },
    ];

    const rowH = Math.round(lerp(78, 98, t));
    const step = Math.round(lerp(96, 126, t));
    const row0Y = Math.round(lerp(248, 286, t));

    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const y = row0Y + i * step;
        const clickable = Boolean(r.hitId);
        const hot = clickable && isHot(hover, 360, y, 624, rowH);
        const warn = r.hitId === 'setting-reset' && state.resetConfirmPending;

        framePlaque(
            cmds,
            `set-row-${i}`,
            360,
            hot ? y - 1 : y,
            624,
            rowH,
            warn ? COLORS.badFill : clickable ? (hot ? COLORS.btnHover : COLORS.btnFill) : COLORS.readoutFill,
            warn ? COLORS.badBorder : hot ? COLORS.brightGold : clickable ? COLORS.btnBorder : COLORS.readoutBorder,
            warn ? COLORS.badHi : clickable ? COLORS.btnHi : COLORS.readoutHi,
            { raised: clickable, lip: warn ? COLORS.badLip : COLORS.btnLip, lipHeight: 5, rivets: true },
        );
        cmds.push({ id: `set-well-${i}`, kind: 'rect', x: 96, y, w: 48, h: 48, fill: COLORS.well, radius: 0 });
        pushIcon(cmds, `set-ico-${i}`, r.icon, 96, y, warn ? COLORS.badBright : COLORS.cyanBright, 2.5);
        shadowText(cmds, `set-lbl-${i}`, 254, y, r.label, 20, COLORS.ink);
        cmds.push({ id: `set-valbg-${i}`, kind: 'rect', x: 544, y, w: 204, h: 44, fill: COLORS.well, radius: 0 });
        text(cmds, `set-val-${i}`, 544, y, clickable ? `${r.value} ▸` : r.value, 17, clickable ? (warn ? COLORS.badBright : COLORS.brightGold) : COLORS.muted);

        if (r.hitId) {
            hits.push({ id: r.hitId, x0: 46, x1: 674, y0: y - rowH * 0.5 - 3, y1: y + rowH * 0.5 + 3 });
        }
    }

    const closeY = h - Math.round(lerp(166, 190, t));
    button(cmds, hits, hover, 'settings-close', 360, closeY, '返回大厅', 320, 66, COLORS.btnFill, COLORS.cyanBright, 21, { icon: 'station', iconColor: COLORS.ink });
}

function helpPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    h: number,
) {
    stationHeader(cmds, '深海远征指南', '四步掌握三车道战斗与肉鸽外循环');
    const t = layoutT(h);

    const cards: Array<[string, string, string, OutOfMatchIconKind, string]> = [
        ['01', '三道自动射', '左右换道选门增减人数，打碎武器箱升级枪械', 'gun1', COLORS.cyanBright],
        ['02', '每局赚米饭', '无论胜负都能获得米饭，用来点天赋和强化武器', 'rice', COLORS.brightGold],
        ['03', '攒VISA核心', '通关、成就、失败 3 次充能都能拿核心解锁新内容', 'visa', COLORS.cyanBright],
        ['04', '祝福与词条', '开局三选一祝福 + 站点危险词条，每局体验不同', 'blessing', COLORS.goodBright],
    ];

    const cardH = Math.round(lerp(92, 126, t));
    const step = Math.round(lerp(108, 148, t));
    const card0Y = Math.round(lerp(246, 286, t));

    for (let i = 0; i < cards.length; i++) {
        const [num, heading, copy, icon, accent] = cards[i];
        const y = card0Y + i * step;
        framePlaque(cmds, `hlp-card-${i}`, 360, y, 636, cardH, COLORS.readoutFill, accent, accent, { raised: false, rivets: true, rivetColor: accent });
        cmds.push({ id: `hlp-well-${i}`, kind: 'rect', x: 94, y, w: 62, h: cardH - 26, fill: COLORS.well, radius: 0 });
        pushIcon(cmds, `hlp-ico-${i}`, icon, 94, y - 10, accent, 2.7);
        text(cmds, `hlp-num-${i}`, 94, y + Math.round((cardH - 26) * 0.5 - 12), num, 15, COLORS.brightGold);
        shadowText(cmds, `hlp-title-${i}`, 254, y - 18, heading, 22, COLORS.ink);
        text(cmds, `hlp-copy-${i}`, 402, y + 18, copy, 15, COLORS.muted);
    }

    const closeY = h - Math.round(lerp(166, 190, t));
    button(cmds, hits, hover, 'help-close', 360, closeY, '返回大厅', 320, 64, COLORS.btnFill, COLORS.cyanBright, 21, { icon: 'station', iconColor: COLORS.ink });
}

export function outOfMatchHitTargets(state: OutOfMatchState, playH = 1280): OutOfMatchHit[] {
    const hits: OutOfMatchHit[] = [];
    const dummy: DrawCommand[] = [];
    composeOutOfMatchUi(state, null, playH, hits, dummy);
    return hits;
}

/** Compose all screens outside a running match using the same DrawCommand contract as the combat HUD. */
export function composeOutOfMatchUi(
    state: OutOfMatchState,
    hover: { x: number; y: number } | null = null,
    playH = 1280,
    hitTargets: OutOfMatchHit[] = [],
    commandTarget: DrawCommand[] = [],
): DrawCommand[] {
    const cmds = commandTarget;
    const h = Math.max(960, Math.round(playH));
    const meta = state.meta ?? createDefaultMetaSave();
    const offer = state.blessingOffer ?? [];
    const archiveTab: ArchiveTab = state.archiveTab ?? 'ach';
    const clock = Number.isFinite(state.clock) ? (state.clock as number) : 0;

    drawBackdrop(cmds, state, h, clock);
    topBar(cmds, hitTargets, hover, meta, state.page);
    bottomNav(cmds, hitTargets, hover, state.page, state.heroTab, h);

    const heroTab = resolveHeroTab(state.page, state.heroTab);
    if (isWeaponMainScreen(state.page, state.heroTab)) {
        weaponsPage(cmds, hitTargets, hover, meta, state, h);
    } else {
        switch (state.page) {
            case 'lobby':
                lobbyPage(cmds, hitTargets, hover, meta, Boolean(state.lobbyInfoOpen), h);
                break;
            case 'heroes':
                if (heroTab === 'talents') talentsPage(cmds, hitTargets, hover, meta, h);
                else heroRosterPage(cmds, hitTargets, hover, meta, state, h);
                break;
            case 'blessing':
                blessingPage(cmds, hitTargets, hover, meta, offer, h);
                break;
            case 'talents':
                talentsPage(cmds, hitTargets, hover, meta, h);
                break;
            case 'stages':
                stagesPage(cmds, hitTargets, hover, meta, state.stagePage, h);
                break;
            case 'archive':
                archivePage(cmds, hitTargets, hover, meta, archiveTab, h);
                break;
            case 'results':
                resultsPage(cmds, hitTargets, hover, meta, state, h);
                break;
            case 'settings':
                settingsPage(cmds, hitTargets, hover, state, h);
                break;
            case 'help':
                helpPage(cmds, hitTargets, hover, h);
                break;
        }
    }

    if (state.toast) {
        framePlaque(cmds, 'out-toast', 360, 104, 580, 40, '#142f3e', COLORS.brightGold, COLORS.ctaHi, { raised: false });
        shadowText(cmds, 'out-toast-txt', 360, 104, state.toast, 16, COLORS.brightGold);
    }

    return cmds;
}
