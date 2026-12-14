/** Canvas/Cocos-agnostic draw commands for the grid early-combat mode. */
import { BATTLE_CONFIG, resolveEnemyDef } from '../../core/ZombieGateConfig';
import { getStageTheme } from '../../meta/MetaDefs';
import type { SceneThemeId } from '../../meta/MetaTypes';
import {
    ZombieGateModel, ZG_RULES, WEAPONS, evalShotPhase,
    type BurstPixel, type GateEntity, type EnemyEntity, type EnemyProjectile,
    type WeaponCrateEntity, type Feedback, type ShotEvent,
} from '../../core/ZombieGateModel';
import {
    formatDailyDateKey, formatDailyDateLabel, formatLeaderboardMetric, formatSelfHint,
    LB_UI, leaderboardButtonHit, leaderboardCloseHit, leaderboardPagerHit,
    leaderboardPanelCenter, leaderboardTabHit, leaderboardViewportRect, paginateLeaderboard,
    type LeaderboardRowView, type LeaderboardTab,
} from './LeaderboardUi';
import { MOVE_PAD, hitMovePad, movePadCenters, movePadHit } from './MovePadUi';
import {
    COMBAT_HUD, DEFAULT_CONTROL_MODE, controlCloseHit, controlIconHit, controlOptionHit,
    controlPopupCenter, pauseIconHit, type ControlMode,
} from './CombatHudUi';
import {
    getSafeAreaInsets, setSafeAreaInsets, type SafeAreaInsets,
} from '../SafeArea';
import { UI_THEME } from '../UiTheme';
import { getUiIconAssetKey, getUiSkillAssetKey, type UiArtKey } from '../UiPixelArt';
import type { ActiveMicroTip } from '../../core/TutorialFlow';
import {
    drawCombatMicroTip, drawOpeningLaneHint, drawTutorialCombatOverlay,
    tutorialBlessingCardHit, tutorialSkipHit,
} from './TutorialOverlay';

export type { LeaderboardRowView, LeaderboardTab, ControlMode, SafeAreaInsets, ActiveMicroTip };
export {
    leaderboardButtonHit, leaderboardCloseHit, leaderboardTabHit, leaderboardPagerHit,
    leaderboardViewportRect, hitMovePad, movePadHit,
    controlIconHit, pauseIconHit, controlOptionHit, controlCloseHit,
    tutorialSkipHit, tutorialBlessingCardHit,
    getSafeAreaInsets, setSafeAreaInsets,
};

export type DrawCommand = {
    id: string;
    kind: 'rect' | 'ellipse' | 'text' | 'line' | 'image' | 'graphicsBatch' | 'arc';
    x?: number; y?: number; w?: number; h?: number;
    x2?: number; y2?: number;
    fill?: string; stroke?: string; line?: number;
    text?: string; size?: number; bold?: boolean; align?: 'left' | 'center' | 'right';
    /** Full all-around text outline color (native Label.enableOutline in Cocos, strokeText in Canvas). */
    outline?: string;
    /** Full outline thickness in design px (default 2). */
    outlineWidth?: number;
    radius?: number; asset?: string; alpha?: number;
    /** Optional color tint applied to sprite images (e.g. radial glow, floor magic circle). */
    tint?: string;
    /** Optional 9-slice border insets [top, right, bottom, left] in source px for crisp UI scaling. */
    slice9?: readonly [number, number, number, number];
    /** Arc / circular sweep angles in screen radians (0 = 3 o'clock, growing clockwise). */
    startAngle?: number;
    endAngle?: number;
    /** True for pie/sector fill (cooldown sweep), false/omitted for circular ring stroke. */
    pie?: boolean;
    graphicsCommands?: DrawCommand[];
    /** Floor: integer camera row used to build geometry (rebuild only when this changes). */
    floorSnap?: number;
    /** Floor: fractional scroll in screen px; move node, do not redraw Graphics. */
    scrollY?: number;
};

/** Design width stays 720 (FIXED_WIDTH). Height follows the real visible area. */
export const W = 720;
let H = 1280;
/**
 * Denser Soul Knight-like floor: more / smaller tiles.
 * 22 cols = borders + 5 lanes × 4 tiles (playable 1..20).
 */
export const BOARD_COLS = 22;
export const BORDER_LEFT = 0;
export const BORDER_RIGHT = BOARD_COLS - 1;
/** Playable columns 1..20 → 5 logical lanes × 4 tiles. */
export const TILES_PER_LANE = 4;
export const PLAYABLE_FIRST_COL = 1;
/** Soft seams — Soul Knight floors are quiet, not high-contrast outlines. */
const CELL_GAP = 1;
export const TILE_W = W / BOARD_COLS;
/** Square tiles so the checkerboard can fill the screen edge-to-edge. */
export const ROW_PX = TILE_W;
const LANE_W = TILE_W * TILES_PER_LANE;
const CELL_W = LANE_W - CELL_GAP;
const GATE_H = Math.max(12, (ROW_PX - CELL_GAP) * 0.55);
/**
 * Character ≈ 1.5~2 tiles (Soul Knight: unit covers ~2×2 small floor cells).
 * Tile ≈ 32.7px → fish ~1.75, fly ~1.85, tank ~2.1 tiles.
 */
export const FISH_DRAW_PX = 56;
export const ENEMY_DRAW_PX = 60;
export const TANK_DRAW_PX = 68;
/** Equal-width gates: 10 playable tiles each. */
export const GATE_COLS_LEFT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const GATE_COLS_RIGHT = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20] as const;
const GATE_TILES = GATE_COLS_LEFT.length;

export function getPlayHeight(): number { return H; }
export function getPlayCenterY(): number { return H * 0.5; }
/** Call when canvas visible size changes (FIXED_WIDTH → height varies). */
export function setPlayHeight(height: number) {
    const next = Math.max(960, Math.round(height));
    if (next === H) return;
    H = next;
    floorCacheSnap = Number.NaN;
    floorCacheCmds = [];
    floorCacheH = 0;
}

/** Lower on screen (closer to device bottom) — Soul Knight-style fight lane. */
function playerScreenY(): number { return H * 0.84; }
function visibleRows(): number { return Math.ceil(H / ROW_PX) + 2; }

export function colToX(col: number): number {
    return (col + 0.5) * TILE_W;
}

/** Logical lane 0..2 → screen center of that lane. */
export function laneToX(lane: number): number {
    const clamped = Math.max(0, Math.min(ZG_RULES.laneCount - 1, lane));
    return ((clamped + 0.5) / ZG_RULES.laneCount) * W;
}

/** Pointer X → lane 0..2. */
export function colFromX(x: number): number {
    const lane = Math.floor((Math.max(0, Math.min(W - 1, x)) / W) * ZG_RULES.laneCount);
    return Math.max(0, Math.min(ZG_RULES.laneCount - 1, lane));
}

/** @deprecated Prefer colFromX — kept for older tests that speak in lanes. */
export function laneFromX(x: number): number {
    return colFromX(x);
}

export function worldToScreenY(worldY: number, cameraY: number): number {
    return H - (worldY - cameraY) * ROW_PX;
}

export function cameraForPlayer(playerY: number): number {
    return playerY - (H - playerScreenY()) / ROW_PX;
}

/** Cached floor geometry — avoid reallocating ~900 rect cmds every frame. */
let floorCacheSnap = Number.NaN;
let floorCacheH = 0;
let floorCacheTheme: SceneThemeId = 'blue';
let floorCacheCmds: DrawCommand[] = [];

const FLOOR_2D_PALETTES: Record<SceneThemeId, {
    borderDark: string;
    borderLight: string;
    tileDark: string;
    tileLight: string;
}> = {
    blue: {
        borderDark: '#203242',
        borderLight: '#283d50',
        tileDark: '#364d60',
        tileLight: '#3f596e',
    },
    red: {
        borderDark: '#30171c',
        borderLight: '#3d1e24',
        tileDark: '#522a30',
        tileLight: '#5e3239',
    },
    yellow: {
        borderDark: '#423118',
        borderLight: '#523e1f',
        tileDark: '#6e552d',
        tileLight: '#7d6236',
    },
};

function buildFloorTiles(floorSnap: number, sceneTheme: SceneThemeId = 'blue'): DrawCommand[] {
    if (
        floorSnap === floorCacheSnap
        && floorCacheH === H
        && floorCacheTheme === sceneTheme
        && floorCacheCmds.length > 0
    ) {
        return floorCacheCmds;
    }
    const pal = FLOOR_2D_PALETTES[sceneTheme];
    const floorByFill = new Map<string, DrawCommand[]>();
    const pushFloor = (id: string, x: number, y: number, w: number, h: number, fill: string) => {
        let bucket = floorByFill.get(fill);
        if (!bucket) {
            bucket = [];
            floorByFill.set(fill, bucket);
        }
        bucket.push({ id, kind: 'rect', x, y, w, h, radius: 0, fill });
    };
    // Cover full viewport including negative world rows (early game / tall FIXED_WIDTH).
    const rowStart = floorSnap - 2;
    const rowEnd = floorSnap + visibleRows() + 1;
    const tw = TILE_W - CELL_GAP;
    const th = ROW_PX - CELL_GAP;
    for (let row = rowStart; row <= rowEnd; row++) {
        const y = worldToScreenY(row, floorSnap);
        if (y < -ROW_PX || y > H + ROW_PX) continue;
        for (let col = 0; col < BOARD_COLS; col++) {
            const isBorder = col === BORDER_LEFT || col === BORDER_RIGHT;
            const dark = (row + col) % 2 === 0;
            const fill = isBorder
                ? (dark ? pal.borderDark : pal.borderLight)
                : (dark ? pal.tileDark : pal.tileLight);
            pushFloor(`f-${row}-${col}`, colToX(col), y, tw, th, fill);
        }
    }
    const floorTiles: DrawCommand[] = [];
    for (const bucket of floorByFill.values()) floorTiles.push(...bucket);
    floorCacheSnap = floorSnap;
    floorCacheH = H;
    floorCacheTheme = sceneTheme;
    floorCacheCmds = floorTiles;
    return floorTiles;
}

/** Start-button hit box in top-left UI coords (y grows downward). */
export function startButtonHit(safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()): { x0: number; x1: number; y0: number; y1: number; cx: number; cy: number } {
    const safeH = Math.max(400, H - safe.top - safe.bottom);
    const cy = Math.round(safe.top + safeH * 0.668);
    return { x0: 180, x1: 540, y0: cy - 43, y1: cy + 43, cx: W / 2, cy };
}

export const SKILL_BAR = Object.freeze({
    x0: 416,
    stepX: 114,
    bottomInset: 72,
    cardW: 102,
    cardH: 102,
});

export function skillButtonHit(
    index: 0 | 1 | 2,
    playH = H,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
    totalSlots: 1 | 2 | 3 = 3,
) {
    const hw = SKILL_BAR.cardW * 0.5;
    const hh = SKILL_BAR.cardH * 0.5;
    const clampedTotal = Math.max(1, Math.min(3, Math.round(totalSlots)));
    const visualIndex = Math.max(0, Math.min(2, (3 - clampedTotal) + index));
    // Shift left slightly only if right safe-area inset would clip the rightmost card.
    const maxRight = W - safe.right - 12;
    const rawRightEdge = SKILL_BAR.x0 + 2 * SKILL_BAR.stepX + hw;
    const rightOverflow = Math.max(0, rawRightEdge - maxRight);
    const cx = SKILL_BAR.x0 + visualIndex * SKILL_BAR.stepX - rightOverflow;
    const cy = playH - safe.bottom - SKILL_BAR.bottomInset;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy };
}

export const REVIVE_UI = Object.freeze({
    panelW: 560,
    panelH: 386,
    watchW: 444,
    watchH: 76,
    watchOffsetY: 46,
    declineW: 280,
    declineH: 48,
    declineOffsetY: 132,
});

export function revivePanelRect(playH = H) {
    const cx = W * 0.5;
    const cy = Math.round(playH * 0.48);
    const w = REVIVE_UI.panelW;
    const h = REVIVE_UI.panelH;
    return { cx, cy, w, h, x0: cx - w * 0.5, x1: cx + w * 0.5, y0: cy - h * 0.5, y1: cy + h * 0.5 };
}

export function reviveWatchHit(playH = H) {
    const panel = revivePanelRect(playH);
    const cx = panel.cx;
    const cy = panel.cy + REVIVE_UI.watchOffsetY;
    const w = REVIVE_UI.watchW;
    const h = REVIVE_UI.watchH;
    return { cx, cy, w, h, x0: cx - w * 0.5, x1: cx + w * 0.5, y0: cy - h * 0.5, y1: cy + h * 0.5 };
}

export function reviveDeclineHit(playH = H) {
    const panel = revivePanelRect(playH);
    const cx = panel.cx;
    const cy = panel.cy + REVIVE_UI.declineOffsetY;
    const w = REVIVE_UI.declineW;
    const h = REVIVE_UI.declineH;
    return { cx, cy, w, h, x0: cx - w * 0.5, x1: cx + w * 0.5, y0: cy - h * 0.5, y1: cy + h * 0.5 };
}

export type LeaderboardViewState = {
    open: boolean;
    rows: LeaderboardRowView[];
    tab?: LeaderboardTab;
    page?: number;
    dateKey?: string;
    useSubContext?: boolean;
};

export type MovePadViewState = {
    left: boolean;
    right: boolean;
};

export type CombatHudViewState = {
    controlMode: ControlMode;
    controlPopupOpen: boolean;
    paused: boolean;
    microTip?: ActiveMicroTip | null;
};

export function composeZombieGate(
    model: ZombieGateModel,
    hover: { x: number; y: number } | null = null,
    leaderboard: LeaderboardViewState = { open: false, rows: [] },
    movePad: MovePadViewState = { left: false, right: false },
    combatHud: CombatHudViewState = {
        controlMode: DEFAULT_CONTROL_MODE, controlPopupOpen: false, paused: false,
    },
    options: { hideWorld?: boolean } = {},
): DrawCommand[] {
    const cmds: DrawCommand[] = [];
    const cameraY = cameraForPlayer(model.playerY);
    const hideWorld = options.hideWorld === true;

    if (!hideWorld) {
        // Floor = 1 Graphics node; rebuild only when floorSnap or stage sceneTheme changes (cached).
        const floorSnap = Math.floor(cameraY);
        const scrollY = (cameraY - floorSnap) * ROW_PX;
        const sceneTheme = getStageTheme(model.stage || 1).sceneTheme;
        cmds.push({
            id: 'floor',
            kind: 'graphicsBatch',
            x: W / 2, y: H / 2, w: W, h: H,
            floorSnap,
            scrollY,
            graphicsCommands: buildFloorTiles(floorSnap, sceneTheme),
        });

        for (const gate of model.gates) drawGate(cmds, gate, cameraY, model);
        for (const crate of model.weaponCrates) drawWeaponCrate(cmds, crate, cameraY);
        for (const enemy of model.enemies) drawEnemy(cmds, enemy, cameraY);
        for (const proj of model.enemyProjectiles) drawEnemyProjectile(cmds, proj, cameraY);

        for (const shot of model.shots) drawShot(cmds, shot, cameraY, model);
        for (const muzzle of model.muzzles) {
            const t = muzzle.life / muzzle.maxLife;
            const weapon = WEAPONS[muzzle.tier] ?? WEAPONS[0];
            const muzzleColor = model.weaponColor || weapon.color;
            const size = 18 + muzzle.tier * 10;
            cmds.push({
                id: `muzzle-${muzzle.id}`, kind: 'ellipse',
                x: laneToX(muzzle.col), y: worldToScreenY(muzzle.y, cameraY),
                w: size * (1.2 - t * 0.4), h: size * (0.9 - t * 0.3),
                fill: muzzleColor, alpha: 0.35 + t * 0.55,
            });
        }

        if (model.slowFieldTimer > 0) {
            const pulse = 0.08 + Math.abs(Math.sin(model.clock * 4.5)) * 0.06;
            cmds.push({
                id: 'slowFieldTint', kind: 'rect',
                x: W * 0.5, y: H * 0.45, w: W * 0.94, h: H * 0.86,
                fill: model.slowFieldColor || '#7fd8ff', alpha: pulse, radius: 0,
            });
        }

        if (model.waveFxTimer > 0) {
            const maxDur = Math.max(0.1, model.waveFxMaxDuration || BATTLE_CONFIG.skills.wave.fxDuration);
            const range = model.waveFxRange || BATTLE_CONFIG.skills.wave.range;
            const p = Math.max(0, Math.min(1, 1 - model.waveFxTimer / maxDur));
            const waveY = worldToScreenY(model.playerY + p * range, cameraY);
            cmds.push({
                id: 'waveSweep', kind: 'rect',
                x: W * 0.5, y: waveY, w: W * 0.92, h: 28,
                fill: model.waveFxColor || '#64f5ec', alpha: 0.78 * (1 - p * 0.55), radius: 0,
            });
        }

        if (model.cleaveFxTimer > 0) {
            const p = Math.max(0, Math.min(1, 1 - model.cleaveFxTimer / 0.6));
            const cy = worldToScreenY(model.playerY + 1.5 + p * 9.0, cameraY);
            const cx = laneToX(model.cleaveFxLane);
            cmds.push({
                id: 'cleaveArc', kind: 'rect',
                x: Math.max(200, Math.min(W - 200, cx)), y: cy, w: Math.round(W * 0.68), h: 26,
                fill: '#ffd966', stroke: '#ffffff', line: 3, alpha: 0.85 * (1 - p * 0.7), radius: 0,
            });
        }

        if (model.breathTimer > 0) {
            const y0 = worldToScreenY(model.playerY + 0.6, cameraY);
            const y1 = worldToScreenY(model.playerY + 13.0, cameraY);
            const bh = Math.max(40, y0 - y1);
            const cy = (y0 + y1) * 0.5;
            const pulse = 0.24 + Math.abs(Math.sin(model.clock * 16)) * 0.16;
            for (let lane = 0; lane < ZG_RULES.laneCount; lane++) {
                const isMain = lane === model.playerCol;
                cmds.push({
                    id: `breathRibbon-${lane}`, kind: 'rect',
                    x: laneToX(lane), y: cy, w: isMain ? 128 : 76, h: bh,
                    fill: isMain ? '#e38cff' : '#ff9a4d', alpha: isMain ? pulse + 0.14 : pulse, radius: 0,
                });
            }
        }

        if (model.beamFxTimer > 0) {
            const t = Math.max(0, Math.min(1, model.beamFxTimer / 1.0));
            for (let lane = 0; lane < ZG_RULES.laneCount; lane++) {
                const lx = laneToX(lane);
                cmds.push({
                    id: `truthBeamOuter-${lane}`, kind: 'rect',
                    x: lx, y: H * 0.44, w: Math.round(86 * (0.65 + t * 0.5)), h: H * 0.88,
                    fill: '#f5d882', alpha: t * 0.55, radius: 0,
                });
                cmds.push({
                    id: `truthBeamCore-${lane}`, kind: 'rect',
                    x: lx, y: H * 0.44, w: Math.round(28 * (0.6 + t * 0.5)), h: H * 0.88,
                    fill: '#ffffff', alpha: t * 0.85, radius: 0,
                });
            }
        }

        if (model.novaFxTimer > 0) {
            const t = Math.max(0, Math.min(1, model.novaFxTimer / 1.1));
            const ny = worldToScreenY(model.playerY + (1 - t) * 16, cameraY);
            cmds.push({
                id: 'novaRing', kind: 'ellipse',
                x: W * 0.5, y: ny, w: Math.round(W * (0.55 + (1 - t) * 0.75)), h: Math.round(160 + (1 - t) * 180),
                fill: '#c77dff', stroke: '#ffe566', line: 5, alpha: t * 0.42,
            });
        }

        drawShockwaves(cmds, model, cameraY);
        drawSquad(cmds, model, cameraY);
        drawWorldParticles(cmds, model, cameraY);
        drawVoxelDebris2d(cmds, model, cameraY);
        for (const f of model.feedback) drawFeedback(cmds, f, cameraY);
    }

    drawCombatScreenFx(cmds, model);
    drawHud(cmds, model, hover, leaderboard.open, movePad, combatHud);

    if (model.impact > 0) {
        cmds.push({
            id: 'impact', kind: 'rect',
            x: W / 2, y: H / 2, w: W, h: H, fill: '#b42828', alpha: 0.22 * model.impact,
        });
    }

    if (combatHud.paused && (model.phase === 'playing' || model.phase === 'intro')) {
        drawPauseOverlay(cmds);
    }
    if (model.revivePromptActive && model.phase === 'playing') {
        drawReviveOverlay(cmds, model, hover);
    }

    if (model.phase === 'intro') {
        ensureIntroBurst(model);
        drawIntroBurst(cmds, model);
    } else if (model.phase !== 'playing' && !leaderboard.open && !combatHud.controlPopupOpen) {
        drawPanel(cmds, model, hover);
    }

    if (combatHud.controlPopupOpen) drawControlPopup(cmds, combatHud.controlMode, hover);
    if (leaderboard.open) drawLeaderboard(cmds, leaderboard, hover);

    return cmds;
}

/** Shatter the start plaque + CTA into chunky pixels (once per intro). */
export function buildIntroBurstPixels(): Omit<BurstPixel, 'id'>[] {
    const btn = startButtonHit();
    const panelY = Math.round(H * 0.594);
    const colors = ['#3a2a1c', '#8a6a48', '#241810', '#fff6e8', '#2a7f94', '#3aa0b8', '#7fd0e0', '#c8b090', '#141414'];
    const pixels: Omit<BurstPixel, 'id'>[] = [];
    const pushBlock = (cx: number, cy: number, bw: number, bh: number, count: number, speed: number) => {
        for (let i = 0; i < count; i++) {
            const px = cx + (Math.random() - 0.5) * bw;
            const py = cy + (Math.random() - 0.5) * bh;
            const ang = Math.random() * Math.PI * 2;
            const spd = speed * (0.55 + Math.random() * 0.9);
            const life = 0.35 + Math.random() * 0.45;
            pixels.push({
                x: px,
                y: py,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 120 - Math.random() * 220,
                life,
                maxLife: life,
                size: 4 + Math.floor(Math.random() * 8),
                fill: colors[Math.floor(Math.random() * colors.length)],
            });
        }
    };
    pushBlock(W / 2, panelY, 480, 190, 42, 420);
    pushBlock(W / 2, btn.cy, 340, 80, 28, 520);
    return pixels;
}

function ensureIntroBurst(model: ZombieGateModel) {
    if (model.burstPixels.length > 0) return;
    model.seedIntroBurst(buildIntroBurstPixels());
}

function drawIntroBurst(cmds: DrawCommand[], model: ZombieGateModel) {
    if (model.burstPixels.length === 0) return;
    const graphicsCommands: DrawCommand[] = [];
    for (const p of model.burstPixels) {
        const t = Math.max(0, p.life / p.maxLife);
        // Shrink slightly as shards fade.
        const s = Math.max(2, p.size * (0.55 + t * 0.45));
        graphicsCommands.push({
            id: `bp-${p.id}`,
            kind: 'rect',
            x: p.x,
            y: p.y,
            w: s,
            h: s,
            fill: p.fill,
            radius: 0,
        });
    }
    cmds.push({
        id: 'introBurst',
        kind: 'graphicsBatch',
        x: W / 2,
        y: H / 2,
        w: W,
        h: H,
        graphicsCommands,
    });
}

function drawGate(
    cmds: DrawCommand[],
    gate: GateEntity,
    cameraY: number,
    model: ZombieGateModel,
) {
    const y = worldToScreenY(gate.row, cameraY);
    if (y < -60 || y > H + 60) return;
    const x = laneToX(gate.lane);
    const approaching = !gate.resolved && gate.row - model.playerY < 5 && gate.row >= model.playerY - 0.2;
    const chosen = approaching && gate.lane === model.playerCol;
    const flash = gate.resolveFlash;
    const dim = gate.resolved && flash <= 0;
    const width = W / ZG_RULES.laneCount * 0.83;
    const height = width * 208 / 256;
    cmds.push({
        id: `gate-body-${gate.id}`, kind: 'image', asset: `gate-${gate.kind}`,
        x, y: y - height / 2, w: width, h: height, alpha: dim ? 0.45 : 1,
    });
    cmds.push({
        id: `gate-label-${gate.id}`, kind: 'text', text: gate.label,
        x, y: y - height * 0.73, size: flash > 0 ? 24 : 21, bold: true,
        fill: chosen ? '#fff3ac' : '#ffffff', alpha: dim ? 0.65 : 1,
    });
    if (!gate.resolved && (gate.charge ?? 0) > 0 && (gate.chargeStep ?? 0) > 0) {
        const ratio = Math.min(1, (gate.charge ?? 0) / (gate.chargeStep ?? 1));
        const barW = Math.round(width * 0.62);
        cmds.push({
            id: `gate-chgbg-${gate.id}`, kind: 'rect',
            x, y: y - height * 0.5, w: barW + 4, h: 8, fill: '#141414', radius: 0,
        });
        cmds.push({
            id: `gate-chg-${gate.id}`, kind: 'rect',
            x: x - barW * 0.5 + (barW * ratio) * 0.5, y: y - height * 0.5,
            w: Math.max(2, barW * ratio), h: 4, fill: '#ffe566', radius: 0,
        });
    }
}

function drawWeaponCrate(cmds: DrawCommand[], crate: WeaponCrateEntity, cameraY: number) {
    const x = laneToX(crate.lane);
    const y = worldToScreenY(crate.y, cameraY);
    if (y < -60 || y > H + 60) return;
    const weapon = WEAPONS[crate.tier] ?? WEAPONS[1];
    const ratio = Math.max(0, crate.hp / crate.maxHp);
    // Gift-box footprint ≈ 1.5 tiles (banner top gifts), hard black outline.
    const box = Math.round(TILE_W * 1.55);
    cmds.push({
        id: `crate-out-${crate.id}`, kind: 'rect',
        x, y, w: box + 6, h: box + 6, fill: '#141414', radius: 0,
    });
    cmds.push({
        id: `crate-${crate.id}`, kind: 'rect',
        x, y, w: box, h: box, fill: '#5a3d8a', radius: 0,
    });
    cmds.push({
        id: `crate-lid-${crate.id}`, kind: 'rect',
        x, y: y - box * 0.28, w: box, h: Math.round(box * 0.28), fill: weapon.color, radius: 0,
    });
    cmds.push({
        id: `crate-ribbon-${crate.id}`, kind: 'rect',
        x, y, w: 6, h: box, fill: '#ffe566', radius: 0,
    });
    pushHudText(cmds, `crate-icon-${crate.id}`, x, y - 4, '枪', 18, '#ffffff');
    cmds.push({
        id: `crate-name-${crate.id}`, kind: 'text',
        x, y: y + 14, text: weapon.name, size: 11, bold: true, fill: '#fff6e8',
    });
    const barW = box - 8;
    cmds.push({
        id: `crate-hpout-${crate.id}`, kind: 'rect',
        x, y: y + box * 0.42, w: barW + 4, h: 8, fill: '#141414', radius: 0,
    });
    cmds.push({
        id: `crate-hpbg-${crate.id}`, kind: 'rect',
        x, y: y + box * 0.42, w: barW, h: 4, fill: '#2a1010', radius: 0,
    });
    if (ratio > 0) {
        cmds.push({
            id: `crate-hp-${crate.id}`, kind: 'rect',
            x: x - barW * 0.5 + (barW * ratio) * 0.5, y: y + box * 0.42, w: barW * ratio, h: 4,
            fill: weapon.color, radius: 0,
        });
    }
    cmds.push({
        id: `crate-hptext-${crate.id}`, kind: 'text',
        x, y: y + box * 0.58, text: `${Math.ceil(crate.hp)}`, size: 11, bold: true, fill: '#fff6e8',
    });
    if (crate.hitFlash > 0) {
        cmds.push({
            id: `crate-flash-${crate.id}`, kind: 'rect',
            x, y, w: box + 2, h: box + 2,
            fill: '#ffffff', alpha: Math.min(0.5, crate.hitFlash * 4), radius: 0,
        });
    }
}

function drawEnemy(cmds: DrawCommand[], enemy: EnemyEntity, cameraY: number) {
    const x = Math.round(laneToX(enemy.displayLane) + (enemy.ox + (enemy.bobX ?? 0)) * (W / ZG_RULES.laneCount) * 0.28);
    const y = Math.round(worldToScreenY(enemy.y + (enemy.bobY ?? 0), cameraY));
    if (y < -60 || y > H + 60) return;
    const def = resolveEnemyDef(enemy.kind);
    const size = enemy.kind === 'guardian'
        ? Math.round(TANK_DRAW_PX * 1.28)
        : enemy.kind === 'elite'
            ? Math.round(TANK_DRAW_PX * 1.18)
            : enemy.kind === 'tank' ? TANK_DRAW_PX : ENEMY_DRAW_PX;
    const barW = Math.max(20, size - 4);
    if (enemy.kind === 'elite' || enemy.kind === 'guardian') {
        cmds.push({
            id: `enemy-aura-${enemy.id}`, kind: 'ellipse',
            x, y: y + size * 0.25, w: size * 1.15, h: size * 0.45,
            fill: enemy.kind === 'guardian' ? '#ff4d6d' : '#ffd65a', alpha: 0.45,
        });
    } else if (enemy.dashState === 'windup' || enemy.dashState === 'dashing') {
        cmds.push({
            id: `enemy-dash-${enemy.id}`, kind: 'rect',
            x: laneToX(enemy.lane), y: y + 90, w: W / ZG_RULES.laneCount * 0.68, h: 160,
            fill: '#ff4848', alpha: enemy.dashState === 'windup' ? 0.28 : 0.16, radius: 0,
        });
    }
    const hitSquash = enemy.hitFlash > 0.04 ? Math.min(1, enemy.hitFlash / 0.12) : 0;
    const drawW = Math.round(size * (1 + hitSquash * 0.14));
    const drawH = Math.round(size * (1 - hitSquash * 0.10));
    cmds.push({
        id: `enemy-${enemy.id}`, kind: 'image',
        x, y, w: drawW, h: drawH, asset: 'squirrel',
    });
    if (enemy.kind !== 'normal' && enemy.kind !== 'tank') {
        cmds.push({
            id: `enemy-tag-${enemy.id}`, kind: 'ellipse',
            x, y: y - size * 0.42, w: 12, h: 12, fill: def.tint,
        });
    }
    // Hit flash only — soft alpha shadows/flashes split Graphics batches and cost FPS.
    if (enemy.hitFlash > 0.04) {
        cmds.push({
            id: `enemy-flash-${enemy.id}`, kind: 'rect',
            x, y, w: size * 0.9, h: size * 0.9,
            fill: '#ffffff', alpha: Math.min(0.45, enemy.hitFlash * 3), radius: 0,
        });
    }
    if (enemy.state === 'chase') {
        const warnText = enemy.dashState === 'windup' ? '冲!' : enemy.kind === 'guardian' ? '守' : enemy.kind === 'elite' ? '王' : '!';
        cmds.push({
            id: `aggro-${enemy.id}`, kind: 'text',
            x, y: y - size * 0.55, text: warnText, size: 20, bold: true,
            fill: enemy.kind === 'guardian' ? '#ff4d6d' : enemy.kind === 'elite' ? '#ffe566' : '#ff6b6b',
        });
    }
    // Skip full HP bars on normals — saves dozens of Graphics nodes per frame.
    if (enemy.kind === 'tank' || enemy.kind === 'elite' || enemy.kind === 'guardian' || enemy.hp < enemy.maxHp) {
        const ratio = Math.max(0, enemy.hp / enemy.maxHp);
        cmds.push({
            id: `hpbg-${enemy.id}`, kind: 'rect',
            x, y: y + size * 0.58, w: barW, h: 5, fill: '#2a1010', radius: 0,
        });
        if (ratio > 0) {
            cmds.push({
                id: `hp-${enemy.id}`, kind: 'rect',
                x: x - barW * 0.5 + (barW * ratio) * 0.5, y: y + size * 0.58, w: barW * ratio, h: 5,
                fill: enemy.kind === 'guardian' ? '#ff4d6d' : enemy.kind === 'elite' ? '#ffd65a' : ratio < 0.35 ? '#ff5050' : '#ff9a4d', radius: 0,
            });
        }
    }
}

function drawEnemyProjectile(cmds: DrawCommand[], proj: EnemyProjectile, cameraY: number) {
    const x = laneToX(proj.lane);
    const y = worldToScreenY(proj.y, cameraY);
    if (y < -40 || y > H + 40) return;
    cmds.push({
        id: `eproj-out-${proj.id}`, kind: 'ellipse',
        x, y, w: 22, h: 22, fill: '#141414',
    });
    cmds.push({
        id: `eproj-${proj.id}`, kind: 'ellipse',
        x, y, w: 14, h: 14, fill: proj.color,
    });
}

function drawShot(cmds: DrawCommand[], shot: ShotEvent, cameraY: number, model: ZombieGateModel) {
    const weapon = WEAPONS[shot.tier] ?? WEAPONS[0];
    const shotColor = shot.fever ? '#ffe566' : (model.weaponColor || weapon.color);
    const shotPhase = evalShotPhase(shot);
    const lanePx = W / ZG_RULES.laneCount;
    const x1 = laneToX(shot.fromCol) + (shot.fromOffsetX ?? 0) * lanePx * 0.44;
    const y1 = worldToScreenY(shot.fromY, cameraY);
    const x2 = laneToX(shot.toCol) + (shot.toOffsetX ?? 0) * lanePx * 0.36;
    const y2 = worldToScreenY(shot.toY, cameraY);
    const beamW = weapon.beam + (shot.fever ? 2.5 : 0);
    if (shotPhase.phase === 'travel') {
        const t = 1 - shotPhase.travelProgress * 0.4;
        const bx = x1 + (x2 - x1) * shotPhase.travelProgress;
        const by = y1 + (y2 - y1) * shotPhase.travelProgress;
        cmds.push({
            id: `shot-${shot.id}`, kind: 'line',
            x: x1, y: y1,
            x2: bx, y2: by,
            stroke: shotColor, line: beamW,
            alpha: 0.4 + t * 0.6,
        });
        if (shot.tier >= 1 || shot.fever) {
            cmds.push({
                id: `shot-core-${shot.id}`, kind: 'line',
                x: x1, y: y1,
                x2: bx, y2: by,
                stroke: '#ffffff', line: Math.max(1, beamW * 0.42),
                alpha: 0.35 + t * 0.55,
            });
        }
        return;
    }
    // Impact spark bursts only after the projectile arrives at target.
    const spT = shotPhase.sparkProgress;
    const sparkSize = (12 + shot.tier * 6 + (shot.fever ? 6 : 0)) * (1.15 - spT * 0.75);
    cmds.push({
        id: `spark-${shot.id}`, kind: 'ellipse',
        x: x2, y: y2,
        w: sparkSize, h: sparkSize,
        fill: shotColor, alpha: Math.max(0, 1 - spT * 0.9),
    });
}

function drawWorldParticles(cmds: DrawCommand[], model: ZombieGateModel, cameraY: number) {
    if (model.particles.length === 0) return;
    const lanePx = W / ZG_RULES.laneCount;
    const graphicsCommands: DrawCommand[] = [];
    for (let i = 0; i < model.particles.length; i++) {
        const p = model.particles[i];
        const t = Math.max(0, Math.min(1, p.life / p.maxLife));
        const px = laneToX(p.col) + p.ox * lanePx * 0.48;
        const py = worldToScreenY(p.y, cameraY) - p.h * 22;
        if (py < -40 || py > H + 40) continue;
        const s = Math.max(3, Math.round((6 + p.size * 4) * (0.45 + t * 0.65)));
        graphicsCommands.push({
            id: `wp-${p.id}`,
            kind: 'rect',
            x: px,
            y: py,
            w: s,
            h: s,
            fill: p.color,
            alpha: Math.min(1, t * 1.5),
            radius: 0,
        });
    }
    if (graphicsCommands.length === 0) return;
    cmds.push({
        id: 'worldParticles',
        kind: 'graphicsBatch',
        x: W / 2,
        y: H / 2,
        w: W,
        h: H,
        graphicsCommands,
    });
}

/**
 * 品字形：头鱼在最上（第一排），往下每排多 1 只（1 / 2 / 3 / 3…），居中对齐。
 * screen y 向下增大，所以后排用正 oy。
 */
export function squadOffset(index: number, stackX: number, stackY: number): { ox: number; oy: number } {
    let remaining = Math.max(0, index);
    let row = 0;
    while (true) {
        const cols = Math.min(row + 1, 3);
        if (remaining < cols) {
            return {
                ox: (remaining - (cols - 1) * 0.5) * stackX,
                oy: row * stackY,
            };
        }
        remaining -= cols;
        row++;
    }
}

/** Bottom of the 品字形 stack relative to the leader (positive = below). */
export function squadLayoutBottom(count: number, stackY: number): number {
    const n = Math.max(0, Math.floor(count));
    if (n <= 0) return 0;
    return squadOffset(n - 1, 1, stackY).oy;
}

function drawShockwaves(cmds: DrawCommand[], model: ZombieGateModel, cameraY: number) {
    if (model.shockwaves.length === 0) return;
    const lanePx = W / ZG_RULES.laneCount;
    const segs = 12;
    for (let i = 0; i < model.shockwaves.length; i++) {
        const sw = model.shockwaves[i];
        const t = Math.max(0, Math.min(1, sw.life / Math.max(1e-4, sw.maxLife)));
        const cx = laneToX(sw.col);
        const cy = worldToScreenY(sw.y, cameraY);
        if (cy < -160 || cy > H + 160) continue;
        if (sw.style === 'pillar') {
            const beamW = Math.max(12, Math.round(sw.radius * lanePx * 0.36 * (0.45 + t * 0.7)));
            const beamH = Math.round(220 + (1 - t) * 180);
            cmds.push({
                id: `combat-sw-p-${sw.id}`,
                kind: 'rect',
                x: cx,
                y: cy - beamH * 0.42,
                w: beamW,
                h: beamH,
                fill: sw.color,
                alpha: t * 0.36,
                radius: 0,
            });
            cmds.push({
                id: `combat-sw-pc-${sw.id}`,
                kind: 'rect',
                x: cx,
                y: cy - beamH * 0.42,
                w: Math.max(4, Math.round(beamW * 0.36)),
                h: beamH,
                fill: '#ffffff',
                alpha: t * 0.62,
                radius: 0,
            });
            continue;
        }
        const rx = sw.radius * lanePx * 0.44;
        const ry = rx * 0.48;
        cmds.push({
            id: `combat-sw-g-${sw.id}`,
            kind: 'ellipse',
            x: cx,
            y: cy,
            w: Math.round(rx * 2),
            h: Math.round(ry * 2),
            fill: sw.color,
            alpha: t * 0.14,
        });
        const lw = Math.max(1.5, t * 4.5);
        for (let s = 0; s < segs; s++) {
            const a0 = (s / segs) * Math.PI * 2;
            const a1 = ((s + 1) / segs) * Math.PI * 2;
            cmds.push({
                id: `combat-sw-r-${sw.id}-${s}`,
                kind: 'line',
                x: Math.round(cx + Math.cos(a0) * rx),
                y: Math.round(cy + Math.sin(a0) * ry),
                x2: Math.round(cx + Math.cos(a1) * rx),
                y2: Math.round(cy + Math.sin(a1) * ry),
                stroke: sw.color,
                line: lw,
                alpha: t * 0.90,
            });
        }
    }
}

function drawVoxelDebris2d(cmds: DrawCommand[], model: ZombieGateModel, cameraY: number) {
    if (model.voxelDebris.length === 0) return;
    const lanePx = W / ZG_RULES.laneCount;
    const graphicsCommands: DrawCommand[] = [];
    for (let i = 0; i < model.voxelDebris.length; i++) {
        const v = model.voxelDebris[i];
        const t = Math.max(0, Math.min(1, v.life / Math.max(1e-4, v.maxLife)));
        const px = laneToX(v.col) + v.ox * lanePx * 0.50;
        const py = worldToScreenY(v.y, cameraY) - v.h * 26;
        if (py < -40 || py > H + 40) continue;
        const s = Math.max(3, Math.round(v.size * 44 * (0.4 + t * 0.65)));
        graphicsCommands.push({
            id: `vd-${v.id}`,
            kind: 'rect',
            x: Math.round(px),
            y: Math.round(py),
            w: s,
            h: s,
            fill: v.color,
            radius: 0,
        });
    }
    if (graphicsCommands.length === 0) return;
    cmds.push({
        id: 'voxelDebris2d',
        kind: 'graphicsBatch',
        x: W / 2,
        y: H / 2,
        w: W,
        h: H,
        graphicsCommands,
    });
}

/**
 * Full-screen & HUD-layer combat VFX (active in both Cocos 3D and Canvas 2D):
 * - Weapon evolution sleek banner + plasma edge rails
 * - Squad gain/loss edge pulse rails
 * - Fever / Focus / Shield speedlines
 */
function drawCombatScreenFx(cmds: DrawCommand[], model: ZombieGateModel) {
    if (model.phase !== 'playing') return;
    const safe = getSafeAreaInsets();
    const topOff = safe.top;

    // 1. Active state ambient cyber edge rails (Fever / Focus / Shield / Breath / SlowField / Ultimates)
    const hasSkillEdge = model.feverActive
        || model.focusTimer > 0
        || model.shieldTimer > 0
        || model.breathTimer > 0
        || model.slowFieldTimer > 0
        || model.beamFxTimer > 0
        || model.novaFxTimer > 0;
    if (hasSkillEdge) {
        const pulse = 0.14 + Math.abs(Math.sin(model.clock * 8.5)) * 0.16;
        const edgeCol = model.novaFxTimer > 0
            ? '#ffe566'
            : model.beamFxTimer > 0
                ? '#f5d882'
                : model.feverActive
                    ? '#ffe566'
                    : model.focusTimer > 0
                        ? (model.focusColor || '#ff9a4d')
                        : model.shieldTimer > 0
                            ? (model.shieldColor || UI_THEME.cyan)
                            : model.breathTimer > 0
                                ? '#e38cff'
                                : (model.slowFieldColor || '#7fd8ff');
        cmds.push(
            { id: 'fever-edge-l', kind: 'rect', x: 7, y: H * 0.5, w: 14, h: H, fill: edgeCol, alpha: pulse, radius: 0 },
            { id: 'fever-edge-r', kind: 'rect', x: W - 7, y: H * 0.5, w: 14, h: H, fill: edgeCol, alpha: pulse, radius: 0 },
        );
        // Animated vertical neon speedlines along screen edges
        for (let k = 0; k < 4; k++) {
            const phase = (model.clock * 2.8 + k * 0.27) % 1;
            const sy = Math.round(phase * H);
            const len = 64 + (k % 2) * 34;
            cmds.push(
                { id: `combat-spd-l-${k}`, kind: 'line', x: 16 + (k % 2) * 6, y: sy, x2: 16 + (k % 2) * 6, y2: sy + len, stroke: edgeCol, line: 2, alpha: 0.45 },
                { id: `combat-spd-r-${k}`, kind: 'line', x: W - 16 - (k % 2) * 6, y: H - sy, x2: W - 16 - (k % 2) * 6, y2: H - sy + len, stroke: edgeCol, line: 2, alpha: 0.45 },
            );
        }
    }
    if (model.novaFxTimer > 0.75) {
        const flashA = Math.min(0.26, ((model.novaFxTimer - 0.75) / 0.35) * 0.26);
        cmds.push({ id: 'nova-screen-flash', kind: 'rect', x: W * 0.5, y: H * 0.5, w: W, h: H, fill: '#ffe566', alpha: flashA, radius: 0 });
    } else if (model.beamFxTimer > 0.7) {
        const flashA = Math.min(0.20, ((model.beamFxTimer - 0.7) / 0.3) * 0.20);
        cmds.push({ id: 'beam-screen-flash', kind: 'rect', x: W * 0.5, y: H * 0.5, w: W, h: H, fill: '#f5d882', alpha: flashA, radius: 0 });
    }

    // 2. Squad increase / decrease reactive screen-edge burst
    const sqFx = model.squadDeltaFx;
    if (sqFx && sqFx.timer > 0) {
        const u = 1 - sqFx.timer / Math.max(1e-4, sqFx.maxTimer);
        if (u < 0.55) {
            const fade = Math.pow(1 - u / 0.55, 1.5);
            const gain = sqFx.delta > 0;
            const col = gain
                ? (sqFx.kind === 'mul' ? '#45b8ff' : sqFx.kind === 'boss' ? '#ffe566' : '#3cf0ae')
                : (sqFx.kind === 'div' ? '#d966ff' : UI_THEME.crimson);
            const wEdge = gain ? (sqFx.kind === 'mul' ? 16 : 10) : 14;
            cmds.push(
                { id: 'sqfx-edge-l', kind: 'rect', x: wEdge * 0.5, y: H * 0.5, w: wEdge, h: H, fill: col, alpha: fade * 0.46, radius: 0 },
                { id: 'sqfx-edge-r', kind: 'rect', x: W - wEdge * 0.5, y: H * 0.5, w: wEdge, h: H, fill: col, alpha: fade * 0.46, radius: 0 },
            );
        }
    }

    // 3. Weapon evolution celebration banner & radiant side plasma flash
    const wpFx = model.weaponFx;
    if (wpFx && wpFx.timer > 0) {
        const u = 1 - wpFx.timer / Math.max(1e-4, wpFx.maxTimer);
        const col = wpFx.color || '#ffe566';
        if (u < 0.25) {
            const flashA = Math.pow(1 - u / 0.25, 1.6) * 0.30;
            cmds.push({ id: 'wpfx-flash', kind: 'rect', x: W * 0.5, y: H * 0.5, w: W, h: H, fill: col, alpha: flashA, radius: 0 });
        }
        const inEnv = Math.min(1, (u + 0.04) / 0.18);
        const outEnv = u > 0.72 ? Math.min(1, (u - 0.72) / 0.28) : 0;
        const alpha = inEnv * (1 - outEnv);
        if (alpha > 0.04) {
            const overshoot = inEnv < 1 ? 0.65 + 0.48 * Math.sin(inEnv * Math.PI * 0.72) : 1;
            const banY = Math.round(188 + topOff - outEnv * 18);
            const banW = Math.round(456 * overshoot);
            const banH = Math.round(64 * Math.min(1.06, overshoot));
            cmds.push({
                id: 'wpfx-ban-aura',
                kind: 'image',
                asset: 'ui-glow-radial',
                x: W * 0.5,
                y: banY,
                w: banW + 120,
                h: banH + 80,
                tint: col,
                alpha: alpha * 0.42,
            });
            cmds.push({
                id: 'wpfx-ban-bg',
                kind: 'image',
                asset: 'ui-ribbon',
                x: W * 0.5,
                y: banY,
                w: banW,
                h: banH,
                alpha: alpha * 0.96,
            });
            cmds.push({
                id: 'wpfx-ban-txt',
                kind: 'text',
                x: W * 0.5,
                y: banY - 9,
                text: `✦ 武器进化 · ${wpFx.name} ✦`,
                size: 21,
                bold: true,
                fill: UI_THEME.ctaHi,
                outline: UI_THEME.inkBlack,
                outlineWidth: 3,
                alpha,
            });
            cmds.push({
                id: 'wpfx-ban-sub',
                kind: 'text',
                x: W * 0.5,
                y: banY + 15,
                text: `▲ 弹幕火力飙升 · ${wpFx.tier + 1}阶形态激活 ▲`,
                size: 13,
                bold: true,
                fill: col,
                outline: UI_THEME.inkBlack,
                outlineWidth: 2,
                alpha,
            });
        }
    }
}

function drawSquad(cmds: DrawCommand[], model: ZombieGateModel, cameraY: number) {
    const x = laneToX(model.displayCol);
    const y = worldToScreenY(model.playerY, cameraY);
    const visual = Math.min(model.unitCount, 8);
    const weapon = model.weapon;
    const popBoost = model.squadPopTimer > 0 ? Math.sin(Math.min(1, model.squadPopTimer / 0.45) * Math.PI) * 0.24 : 0;
    const hurtShakeX = model.squadHurtTimer > 0 ? Math.sin(model.clock * 70) * 6 * (model.squadHurtTimer / 0.42) : 0;
    const size = Math.round(FISH_DRAW_PX * (1 + popBoost));
    const stackX = Math.round(FISH_DRAW_PX * 0.38);
    const stackY = Math.round(FISH_DRAW_PX * 0.34);
    // Anchor foot + weapon pips under the whole formation, not under the leader alone.
    const stackBottom = squadLayoutBottom(visual, stackY);
    const footY = y + stackBottom + FISH_DRAW_PX * 0.42;
    const pipY = footY + 22;

    if (model.squadPopTimer > 0) {
        const a = Math.min(1, model.squadPopTimer / 0.40);
        const auraCol = model.weaponFx ? model.weaponFx.color : '#3cf0ae';
        cmds.push({
            id: 'squad-gain-aura', kind: 'ellipse',
            x, y: y + stackBottom * 0.35, w: Math.round(TILE_W * (2.2 + (1 - a) * 1.4)), h: Math.round(FISH_DRAW_PX * 1.35),
            fill: auraCol, alpha: a * 0.32,
        });
    }
    if (model.squadHurtTimer > 0) {
        const a = Math.min(1, model.squadHurtTimer / 0.38);
        cmds.push({
            id: 'squad-hurt-aura', kind: 'ellipse',
            x: x + hurtShakeX, y: y + stackBottom * 0.35, w: Math.round(TILE_W * 2.1), h: Math.round(FISH_DRAW_PX * 1.35),
            fill: UI_THEME.crimson, alpha: a * 0.38,
        });
    }
    if (model.shieldTimer > 0) {
        const shCol = model.shieldColor || '#64f5ec';
        cmds.push({
            id: 'squad-shield', kind: 'ellipse',
            x, y: y + stackBottom * 0.35, w: TILE_W * 1.85, h: FISH_DRAW_PX * 1.45,
            fill: shCol, alpha: 0.25, stroke: '#ffffff', line: 3,
        });
    }

    const heroAsset = model.heroAsset || 'fish';
    for (let i = 0; i < visual; i++) {
        const { ox, oy } = squadOffset(i, stackX, stackY);
        cmds.push({
            id: `unit-${i}`, kind: 'image',
            x: Math.round(x + ox + hurtShakeX), y: Math.round(y + oy), w: size, h: size, asset: heroAsset,
        });
    }
    if (visual > 0 && model.weaponAsset) {
        const wpPop = model.weaponFx ? Math.sin(Math.min(1, model.weaponFx.timer / model.weaponFx.maxTimer) * Math.PI) * 18 : 0;
        const wpSize = Math.round(34 + wpPop);
        if (model.weaponFx) {
            cmds.push({
                id: 'unit-weapon-glow', kind: 'ellipse',
                x: Math.round(x + size * 0.42 + hurtShakeX), y: Math.round(y + 2),
                w: wpSize + 24, h: wpSize + 24, fill: model.weaponFx.color, alpha: 0.45,
            });
        }
        cmds.push({
            id: 'unit-weapon-0', kind: 'image',
            x: Math.round(x + size * 0.42 + hurtShakeX), y: Math.round(y + 2), w: wpSize, h: wpSize, asset: model.weaponAsset,
        });
    }
    if (model.unitCount > 8) {
        cmds.push({
            id: 'unit-more', kind: 'text',
            x: x + size * 0.75, y: y - size * 0.7, text: `×${model.unitCount}`, size: 16, bold: true, fill: weapon.color,
        });
    }

    // Opaque foot disc sits under the rear row.
    cmds.push({
        id: 'squad-pad-out', kind: 'ellipse',
        x, y: footY, w: TILE_W * 1.15, h: 14, fill: '#141414',
    });
    cmds.push({
        id: 'squad-pad', kind: 'ellipse',
        x, y: footY, w: TILE_W * 1.0, h: 10, fill: '#e8c84a',
    });

    // Weapon pips always below the fish stack.
    for (let t = 0; t <= ZG_RULES.maxWeaponTier; t++) {
        const on = t <= model.weaponTier;
        const px = x - 34 + t * 34;
        pushPixelRing(cmds, `wpip-${t}`, px, pipY, 28, on ? (WEAPONS[t]?.color ?? '#ffe566') : '#6a6a6a', on);
    }
}

type PixelPlaqueOptions = {
    lip?: string;
    lipHeight?: number;
    pixel?: number;
    /** Bold tactile button style vs modal/card plaque. */
    pixelDots?: boolean;
    /** Recessed dark readout well without 3D button lip. */
    recessed?: boolean;
};

function resolveCombatPlaqueAsset(fill: string, isButton: boolean, recessed: boolean, border: string): UiArtKey {
    const low = fill.toLowerCase();
    if (recessed) return 'ui-panel-readout';
    if (low === UI_THEME.ctaFill || low === '#b88422' || low === '#a86c10') return 'ui-btn-cta';
    if (low === UI_THEME.ctaHover || low === '#cf972e' || low === '#c2831a') return 'ui-btn-cta-hot';
    if (low === UI_THEME.activeFill || low === '#143f4d' || low === '#0e2c3a') return 'ui-btn-active';
    if (low === UI_THEME.goodFill) return 'ui-btn-good';
    if (low === UI_THEME.badFill || low === '#6e162e') return 'ui-btn-bad';
    if (low === UI_THEME.awakenFill) return 'ui-btn-awaken';
    if (low === UI_THEME.disabledFill || low === '#141822' || low === '#121621') return 'ui-btn-disabled';
    if (!isButton && (low === UI_THEME.panelBg || low === '#161b26' || low === '#191d29')) {
        return border === UI_THEME.gold || border === UI_THEME.brightGold
            ? 'ui-panel-modal-gold'
            : 'ui-panel-modal';
    }
    if (low === UI_THEME.btnHover || low === '#2a3247' || low === '#31384a') return 'ui-btn-blue-hot';
    if (low === UI_THEME.btnFill || low === '#1e2433' || low === '#151c2c') return 'ui-btn-blue';
    return isButton ? 'ui-btn-blue' : 'ui-panel-modal';
}

/**
 * My Heroes 9-slice tactile pixel plaque & button renderer
 * for combat modals (Leaderboard, Control Mode, Pause, Revive, Ready/Result).
 */
function pushPixelPlaque(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    border: string = UI_THEME.readoutBorder,
    _hi?: string,
    opts?: PixelPlaqueOptions | number,
    alpha?: number,
) {
    const cfg: PixelPlaqueOptions = typeof opts === 'object' && opts !== null ? opts : {};
    const recessed = cfg.recessed === true;
    const isButton = cfg.pixelDots === true;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const asset = resolveCombatPlaqueAsset(fill, isButton, recessed, border);

    if (isButton && (asset === 'ui-btn-cta' || asset === 'ui-btn-cta-hot' || asset === 'ui-btn-active')) {
        cmds.push({
            id: `${id}-aura`,
            kind: 'image',
            asset: 'ui-glow-radial',
            x: rx,
            y: ry + 2,
            w: rw + 54,
            h: rh + 44,
            tint: asset === 'ui-btn-active' ? UI_THEME.cyan : UI_THEME.brightGold,
            alpha: 0.24,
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
        alpha,
    });
}

/** Crisp all-around black-outlined floating text directly over the battlefield (zero box required). */
function pushFloatText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
    align: 'left' | 'center' | 'right' = 'center',
    outlineWidth = 2.5,
) {
    cmds.push({
        id,
        kind: 'text',
        x,
        y,
        text,
        size,
        bold: true,
        fill,
        align,
        outline: UI_THEME.inkBlack,
        outlineWidth,
    });
}

/** Subtle corner sparkle accents for combat modals (no harsh red/cyan cyber dots). */
function pushCombatSoulFlames(_cmds: DrawCommand[], _id: string, _cx: number, _cy: number, _w: number, _h: number) {
    // Ornate 9-slice modal frames already carry built-in antique gold corner clasps.
}

/** Crisp circular weapon tier pip beneath squad formation. */
function pushPixelRing(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    size: number,
    accent: string,
    lit: boolean,
) {
    const s = Math.round(size);
    cmds.push({
        id: `${id}-out`, kind: 'ellipse',
        x, y, w: s + 6, h: s + 6, fill: UI_THEME.inkBlack,
    });
    cmds.push({
        id: `${id}-disk`, kind: 'ellipse',
        x, y, w: s, h: s, fill: lit ? accent : UI_THEME.panelBg,
    });
    if (lit) {
        cmds.push({
            id: `${id}-hi`, kind: 'ellipse',
            x: x - Math.round(s * 0.14), y: y - Math.round(s * 0.18),
            w: Math.max(4, Math.round(s * 0.34)), h: Math.max(3, Math.round(s * 0.24)),
            fill: '#ffffff', alpha: 0.78,
        });
    }
}

/** Crisp outlined HUD label. */
function pushHudText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
) {
    cmds.push({
        id, kind: 'text', x, y, text, size, bold: true, fill,
        outline: UI_THEME.inkBlack, outlineWidth: 2,
    });
}

function drawFeedback(cmds: DrawCommand[], f: Feedback, cameraY: number) {
    const t = f.life / f.maxLife;
    const rise = (1 - t) * (f.kind === 'damage' ? 36 : f.kind === 'gate' ? 28 : 20);
    const size = f.kind === 'damage' ? 22 : f.kind === 'gate' ? 28 : 24;
    const fill = f.kind === 'damage' ? UI_THEME.brightGold
        : f.good ? UI_THEME.goodBright : UI_THEME.badBright;
    const rawX = laneToX(f.col);
    const estHalfW = Math.min(260, Math.round(f.text.length * size * 0.44) + 18);
    const x = Math.max(estHalfW, Math.min(W - estHalfW, rawX));
    const y = worldToScreenY(f.y, cameraY) - 28 - rise;
    const alpha = Math.min(1, t * 1.4);
    cmds.push({
        id: `fb-${f.id}`, kind: 'text',
        x, y, text: f.text, size, bold: true, fill, alpha,
        outline: UI_THEME.inkBlack, outlineWidth: 2.5,
    });
}

function drawHud(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    hover: { x: number; y: number } | null,
    boardOpen: boolean,
    movePad: MovePadViewState,
    combatHud: CombatHudViewState,
) {
    const safe = getSafeAreaInsets();
    const topOff = safe.top;
    const leftOff = safe.left;
    const inCombat = model.phase === 'playing' || model.phase === 'intro';

    // Top-left: My Heroes break-the-frame circular hero medallion + sleek capsule squad counter
    const avX = 48 + leftOff;
    const avY = 44 + topOff;
    const sqFx = model.squadDeltaFx;
    const sqActive = Boolean(sqFx && sqFx.timer > 0);
    const sqGain = Boolean(sqFx && sqFx.delta > 0);
    const sqT = sqFx ? Math.max(0, Math.min(1, sqFx.timer / Math.max(1e-4, sqFx.maxTimer))) : 0;
    const sqPop = sqActive ? Math.sin(Math.min(1, (1 - sqT) / 0.35) * Math.PI) : 0;
    const sqShakeX = sqActive && !sqGain ? Math.round(Math.sin(model.clock * 72) * 4 * sqT) : 0;
    const unitsOrbAsset: UiArtKey = sqActive ? (sqGain ? 'ui-orb-good' : 'ui-orb-bad') : 'ui-orb-gold';
    const unitsTxtCol = sqActive ? (sqGain ? UI_THEME.goodBright : UI_THEME.badBright) : UI_THEME.brightGold;

    if (sqActive) {
        const auraS = Math.round(88 + (1 - sqT) * 34);
        cmds.push({
            id: 'hudUnitsAura', kind: 'image', asset: 'ui-glow-radial',
            x: avX + sqShakeX, y: avY,
            w: auraS, h: auraS,
            tint: sqGain ? UI_THEME.goodBright : UI_THEME.crimson,
            alpha: sqT * 0.58,
        });
    }
    // Sleek rounded capsule count pill tucked behind circular hero medallion
    cmds.push({
        id: 'hudUnitsPill',
        kind: 'image',
        asset: sqActive && !sqGain ? 'ui-pill' : 'ui-pill-gold',
        x: avX + 58 + sqShakeX,
        y: avY,
        w: 102,
        h: 36,
        alpha: 0.90,
    });
    const ringS = Math.round(58 + sqPop * 8);
    cmds.push({
        id: 'hudUnitsRing',
        kind: 'image',
        asset: unitsOrbAsset,
        x: avX + sqShakeX,
        y: avY,
        w: ringS,
        h: ringS,
    });
    cmds.push({
        id: 'hudUnitsMark', kind: 'image',
        x: avX + sqShakeX, y: avY - 2,
        w: Math.round(46 + sqPop * 6), h: Math.round(46 + sqPop * 6),
        asset: model.heroAsset || 'fish',
    });
    pushFloatText(cmds, 'hudUnitsText', avX + 66 + sqShakeX, avY, `×${model.unitCount}`, Math.round(25 + sqPop * 5), unitsTxtCol, 'center', 3);
    if (sqActive && sqFx) {
        const deltaStr = sqFx.delta > 0 ? `+${sqFx.delta}` : `−${Math.abs(sqFx.delta)}`;
        const riseY = Math.round(avY + 24 - (1 - sqT) * 18);
        cmds.push({
            id: 'hudUnitsDelta', kind: 'text',
            x: avX + 122, y: riseY, text: deltaStr, size: 22, bold: true,
            fill: sqGain ? UI_THEME.goodBright : UI_THEME.crimson,
            outline: UI_THEME.inkBlack, outlineWidth: 3,
            alpha: Math.min(1, sqT * 1.5),
        });
    }

    // Top-center: 100% DE-BOXED frameless floating stage title + sleek capsule progress rail
    const stageCenterX = 392;
    pushFloatText(
        cmds,
        'hudTitleText',
        stageCenterX,
        24 + topOff,
        model.runMods.stageName || `第 ${model.stage || 1} 关 · 珊瑚隧道`,
        16,
        UI_THEME.ink,
        'center',
        3,
    );

    drawStationRail(cmds, model, topOff);

    // Compact translucent circular Leaderboard orb tucked cleanly under avatar (hidden during tutorial)
    if (!model.tutorialMode) {
        const boardBtn = leaderboardButtonHit(undefined, undefined, safe);
        const boardHot = !!(hover && hover.x >= boardBtn.x0 && hover.x <= boardBtn.x1
            && hover.y >= boardBtn.y0 && hover.y <= boardBtn.y1);
        const bdSize = boardHot || boardOpen ? LB_UI.buttonW + 4 : LB_UI.buttonW;
        cmds.push({
            id: 'hudBoardOrb',
            kind: 'image',
            asset: boardOpen ? 'ui-orb-cyan' : boardHot ? 'ui-orb-gold' : 'ui-orb-glass',
            x: boardBtn.cx,
            y: boardBtn.cy,
            w: bdSize,
            h: bdSize,
        });
        cmds.push({
            id: 'hudBoardIcon',
            kind: 'image',
            asset: 'ui-ico-trophy',
            x: boardBtn.cx,
            y: boardBtn.cy,
            w: 24,
            h: 24,
        });
    }

    if (inCombat && !boardOpen) {
        drawCombatUtilityIcons(cmds, hover, combatHud);
        if (!model.tutorialMode) {
            const spdMul = model.speedMultiplier;
            const spdColor = spdMul >= 1.5 ? UI_THEME.badBright : spdMul >= 1.25 ? UI_THEME.brightGold : UI_THEME.cyanBright;
            cmds.push({
                id: 'hudSpeedPill', kind: 'image', asset: 'ui-pill',
                x: 120 + leftOff, y: 112 + topOff, w: 68, h: 24, alpha: 0.78,
            });
            pushFloatText(cmds, 'hudSpeedText', 120 + leftOff, 112 + topOff, `×${spdMul.toFixed(1)}`, 14, spdColor, 'center', 2);
        }

        // Frameless floating combo / fever callout (no bulky rectangle!)
        if (model.feverActive || model.combo >= 3) {
            const comboText = model.feverActive
                ? `✦ 狂热射速 ${model.feverTimer.toFixed(1)}s`
                : `⚡ 连击 ×${model.combo}`;
            const cbCol = model.feverActive ? UI_THEME.brightGold : UI_THEME.cyanBright;
            cmds.push({
                id: 'hudComboGlow', kind: 'image', asset: 'ui-glow-radial',
                x: stageCenterX, y: 102 + topOff, w: 200, h: 52,
                tint: model.feverActive ? UI_THEME.flameOrange : UI_THEME.cyan,
                alpha: 0.28,
            });
            pushFloatText(cmds, 'hudComboText', stageCenterX, 102 + topOff, comboText, model.feverActive ? 18 : 17, cbCol, 'center', 3);
        }

        // Fantasy red-gold swallowtail alert ribbon
        const alertText = model.tutorialMode ? null : combatAlertText(model);
        if (alertText) {
            cmds.push({
                id: 'hudAlertRibbon', kind: 'image', asset: 'ui-ribbon-bad',
                x: stageCenterX, y: 140 + topOff, w: 268, h: 36, alpha: 0.96,
            });
            pushFloatText(cmds, 'hudAlertText', stageCenterX, 140 + topOff, alertText, 16, UI_THEME.ink, 'center', 2.5);
        }
        drawSkillBar(cmds, model, hover);
    }

    const showPads = model.phase === 'playing'
        && !boardOpen
        && !combatHud.paused
        && !combatHud.controlPopupOpen
        && !(model.tutorialMode && model.tutorialStep === 'pick_blessing')
        && combatHud.controlMode === 'buttons';
    if (showPads) drawMovePad(cmds, hover, movePad);

    if (model.phase === 'playing' && !boardOpen && !combatHud.paused && !combatHud.controlPopupOpen) {
        if (model.tutorialMode) {
            drawTutorialCombatOverlay(cmds, model, H, combatHud.controlMode, hover, skillButtonHit, safe);
        } else {
            drawOpeningLaneHint(cmds, model, H, combatHud.controlMode, safe);
            drawCombatMicroTip(cmds, combatHud.microTip, safe);
        }
    }
}

function combatAlertText(model: ZombieGateModel): string | null {
    const playerY = model.playerY;
    const raidRange = ZG_RULES.aggroRange + 1.5;
    let hasWindup = false;
    let hasRaid = false;
    for (let i = 0; i < model.enemies.length; i++) {
        const e = model.enemies[i];
        if (e.state === 'dead') continue;
        const ahead = e.y - playerY;
        if (e.kind === 'guardian' && ahead > 0 && ahead < 11) return '镇闸巨鼠阻路！';
        if (e.kind === 'elite' && ahead > 0 && ahead < 11) return '鼠王突袭！';
        if (e.dashState === 'windup') hasWindup = true;
        if (!hasRaid && e.hp > 0 && ahead > 0 && ahead < raidRange) hasRaid = true;
    }
    if (hasWindup) return '冲锋警报！快变道';
    if (model.isClimaxWave && model.phase === 'playing') return '关底高压冲刺！';
    if (hasRaid) return '空鼠来袭！';
    return null;
}

/**
 * Lightweight frame signature for the 2D combat HUD when hideWorld=true.
 * Allows skipping composeZombieGate + DrawCommandRenderer on frames where HUD visuals are unchanged.
 */
export function combatHudFrameSignature(
    model: ZombieGateModel,
    movePad: MovePadViewState,
    combatHud: CombatHudViewState,
    playH = H,
): string {
    const railPx = Math.round(Math.min(1, model.elapsed / Math.max(1, model.duration)) * 360);
    const barW = SKILL_BAR.cardW - 24;
    const skillSigs: string[] = [];
    for (let i = 0; i < model.heroSkills.length; i++) {
        const def = model.heroSkills[i];
        const st = model.skillStates[i];
        if (!def || !st) continue;
        if (def.resource === 'charge') {
            const ratio = Math.min(1, st.charge / Math.max(1, st.maxCharge));
            skillSigs.push(`${def.id}:${Math.floor(st.charge)}:${st.activeTimer > 0 ? 1 : 0}:${Math.round(ratio * barW)}`);
        } else {
            const ratio = st.activeTimer > 0
                ? st.activeTimer / Math.max(0.1, st.maxActiveTimer)
                : st.cooldown > 0 ? 1 - st.cooldown / Math.max(0.1, st.maxCooldown) : 1;
            const stateTag = st.activeTimer > 0 ? `a${st.activeTimer.toFixed(1)}` : st.cooldown > 0 ? `c${Math.ceil(st.cooldown)}` : 'r';
            skillSigs.push(`${def.id}:${stateTag}:${Math.round(Math.max(0, Math.min(1, ratio)) * barW)}`);
        }
    }
    const feverKey = model.feverActive ? `f${model.feverTimer.toFixed(1)}` : model.combo >= 3 ? `c${model.combo}` : '';
    const alert = combatAlertText(model) ?? '';
    const safe = getSafeAreaInsets();
    const sqSig = model.squadDeltaFx ? `${model.squadDeltaFx.burstId}:${Math.round(model.squadDeltaFx.timer * 15)}` : '';
    const wpSig = model.weaponFx ? `${model.weaponFx.burstId}:${Math.round(model.weaponFx.timer * 15)}` : '';
    const fxSig = [
        model.waveFxTimer > 0 ? 1 : 0,
        model.revivePromptActive ? 1 : 0,
        model.cleaveFxTimer > 0 ? 1 : 0,
        model.beamFxTimer > 0 ? 1 : 0,
        model.novaFxTimer > 0 ? 1 : 0,
        model.breathTimer > 0 ? 1 : 0,
        model.slowFieldTimer > 0 ? 1 : 0,
    ].join('');
    const tutSig = model.tutorialMode
        ? `t:${model.tutorialStep}:${model.tutorialWaitingAction ? 1 : 0}:${Math.round(model.clock * 20)}:${model.playerCol}`
        : (model.stage === 1 && model.elapsed <= 2.9 ? `o:${Math.round(model.elapsed * 10)}` : '');
    const tipSig = combatHud.microTip ? `mt:${combatHud.microTip.id}:${Math.round(combatHud.microTip.timer * 10)}` : '';
    return [
        playH, safe.top, safe.bottom, safe.left, safe.right,
        model.heroId, model.skillCount,
        model.phase, model.stage, model.unitCount, model.weaponTier,
        model.score, model.kills, model.speedMultiplier.toFixed(1),
        railPx, feverKey, alert, sqSig, wpSig, fxSig, tutSig, tipSig,
        ...skillSigs,
        movePad.left ? 1 : 0, movePad.right ? 1 : 0,
        combatHud.controlMode, combatHud.paused ? 1 : 0, combatHud.controlPopupOpen ? 1 : 0,
    ].join('|');
}

/** Sleek My Heroes capsule progress rail with circular glowing checkpoints. */
function drawStationRail(cmds: DrawCommand[], model: ZombieGateModel, topOff = 0) {
    const labels = ['起', '1', '2', '3', '终'];
    const y = 56 + topOff;
    const x0 = 224;
    const x1 = 560;
    const span = x1 - x0;
    const progress = Math.min(1, model.elapsed / Math.max(1, model.duration));

    cmds.push({
        id: 'hudRailTrack',
        kind: 'image',
        asset: 'ui-pill',
        x: Math.round((x0 + x1) * 0.5),
        y,
        w: span + 14,
        h: 14,
        alpha: 0.88,
    });

    const railSub: DrawCommand[] = [];
    if (progress > 0) {
        const fillW = Math.max(10, Math.round(span * progress));
        const fillCol = progress >= 0.82 ? UI_THEME.brightGold : UI_THEME.cyan;
        railSub.push(
            { id: 'hudRailFill', kind: 'rect', x: Math.round(x0 + fillW * 0.5), y, w: fillW, h: 6, fill: fillCol, radius: 3 },
            { id: 'hudRailHi', kind: 'rect', x: Math.round(x0 + fillW * 0.5), y: y - 1.5, w: Math.max(6, fillW - 4), h: 2, fill: '#ffffff', alpha: 0.72, radius: 1 },
        );
    }
    const cursor = progress * (labels.length - 1);
    for (let i = 0; i < labels.length; i++) {
        const x = Math.round(x0 + span * (i / (labels.length - 1)));
        const reached = cursor + 0.02 >= i;
        const current = Math.abs(cursor - i) < 0.55;
        const d = current ? 15 : 11;
        railSub.push(
            { id: `hudStopOl${i}`, kind: 'ellipse', x, y, w: d + 5, h: d + 5, fill: UI_THEME.inkBlack },
            { id: `hudStopRim${i}`, kind: 'ellipse', x, y, w: d + 1, h: d + 1, fill: current ? '#ffffff' : reached ? UI_THEME.brightGold : UI_THEME.readoutBorder },
            { id: `hudStop${i}`, kind: 'ellipse', x, y, w: Math.max(5, d - 3), h: Math.max(5, d - 3), fill: current ? UI_THEME.brightGold : reached ? UI_THEME.cyan : UI_THEME.readoutFill },
        );
    }
    cmds.push({
        id: 'hudRailBatch',
        kind: 'graphicsBatch',
        fill: `rail:${Math.round(progress * 80)}:${topOff}`,
        graphicsCommands: railSub,
    });
    for (let i = 0; i < labels.length; i++) {
        const x = Math.round(x0 + span * (i / (labels.length - 1)));
        const reached = cursor + 0.02 >= i;
        const current = Math.abs(cursor - i) < 0.55;
        pushFloatText(cmds, `hudStopText${i}`, x, y + 18, labels[i], 11, current ? UI_THEME.brightGold : reached ? UI_THEME.cyanBright : UI_THEME.muted, 'center', 2);
    }
}

function skillOrbAsset(skillId: string): UiArtKey {
    switch (skillId) {
        case 'fish_tide':
        case 'book_frost':
        case 'cat_phase':
            return 'ui-orb-cyan';
        case 'axe_berserk':
            return 'ui-orb-bad';
        case 'dragon_reinforce':
            return 'ui-orb-good';
        case 'dragon_breath':
        case 'dragon_domain':
        case 'cat_prism':
            return 'ui-orb-awaken';
        case 'axe_cleave':
        case 'book_rewrite':
        case 'book_beam':
        case 'cat_nova':
        default:
            return 'ui-orb-gold';
    }
}

/** Bottom: De-boxed circular weapon medallion + floating text (left) & My Heroes circular gemstone skill orbs with pie CD sweep (right). */
function drawSkillBar(cmds: DrawCommand[], model: ZombieGateModel, hover: { x: number; y: number } | null) {
    const safe = getSafeAreaInsets();
    const y = H - safe.bottom - SKILL_BAR.bottomInset;
    const wpOrbX = 56 + safe.left;
    const weapon = model.weapon;
    const weaponTitle = model.weaponName ? weapon.name : (model.weaponTier === 0 ? '水炮枪' : weapon.name);
    const wpRim = model.weaponColor || UI_THEME.cyan;
    const wpFx = model.weaponFx;
    const wpActive = Boolean(wpFx && wpFx.timer > 0);
    const wpT = wpFx ? Math.max(0, Math.min(1, wpFx.timer / Math.max(1e-4, wpFx.maxTimer))) : 0;
    const wpPop = wpActive ? Math.sin(Math.min(1, (1 - wpT) / 0.36) * Math.PI) : 0;

    if (wpActive) {
        const auraS = Math.round(98 + (1 - wpT) * 44);
        cmds.push({
            id: 'hudWeaponAura', kind: 'image', asset: 'ui-glow-radial',
            x: wpOrbX, y, w: auraS, h: auraS,
            tint: UI_THEME.brightGold, alpha: wpT * 0.65,
        });
        for (let r = 0; r < 6; r++) {
            const ang = model.clock * 4.5 + (r / 6) * Math.PI * 2;
            const rad = 40 + (1 - wpT) * 16;
            cmds.push({
                id: `hudWeaponRay${r}`, kind: 'ellipse',
                x: Math.round(wpOrbX + Math.cos(ang) * rad),
                y: Math.round(y + Math.sin(ang) * rad),
                w: 7, h: 7,
                fill: r % 2 === 0 ? UI_THEME.brightGold : wpRim, alpha: wpT * 0.9,
            });
        }
    } else {
        cmds.push({
            id: 'hudWeaponGlow', kind: 'image', asset: 'ui-glow-radial',
            x: wpOrbX, y, w: 84, h: 84, tint: wpRim, alpha: 0.24,
        });
    }

    const wpOrbS = Math.round(64 + wpPop * 10);
    cmds.push({
        id: 'hudWeaponOrb', kind: 'image',
        asset: wpActive ? 'ui-orb-gold' : 'ui-orb-cyan',
        x: wpOrbX, y, w: wpOrbS, h: wpOrbS,
    });
    if (model.weaponAsset) {
        cmds.push({
            id: 'hudWeaponArt', kind: 'image',
            x: wpOrbX, y, w: Math.round(44 + wpPop * 8), h: Math.round(44 + wpPop * 8), asset: model.weaponAsset,
        });
    }
    if (wpActive) {
        cmds.push({
            id: 'hudWeaponUpTag', kind: 'text',
            x: wpOrbX, y: Math.round(y - 44 - (1 - wpT) * 12),
            text: '▲ 进化! ▲', size: 15, bold: true, fill: UI_THEME.brightGold,
            outline: UI_THEME.inkBlack, outlineWidth: 3, alpha: Math.min(1, wpT * 1.4),
        });
    }
    // Frameless all-around outlined weapon name & score directly beside circular medallion
    const textX = wpOrbX + 42;
    pushFloatText(cmds, 'hudWeaponName', textX, y - 10, `${weaponTitle} LV.${model.weaponTier + 1}`, Math.round(17 + wpPop * 3), wpActive ? UI_THEME.brightGold : UI_THEME.ink, 'left', 3);
    pushFloatText(cmds, 'hudScoreText', textX, y + 13, `得分 ${model.score} · 击破 ${model.kills}`, 13, UI_THEME.cyanBright, 'left', 2.5);

    const totalSlots = model.skillCount;
    const cards: Array<{
        id: string;
        name: string;
        hotkey: string;
        resource: 'cooldown' | 'charge';
        ready: boolean;
        active: boolean;
        ratio: number;
        status: string;
        orbHi: string;
        edge: string;
    }> = [];

    for (let i = 0; i < model.heroSkills.length; i++) {
        const def = model.heroSkills[i];
        const st = model.skillStates[i];
        if (!def || !st) continue;
        const ready = model.canUseSkillSlot(i);
        const active = st.activeTimer > 0;
        const isCharge = def.resource === 'charge';
        const ratio = isCharge
            ? (active ? Math.min(1, st.activeTimer / Math.max(0.1, st.maxActiveTimer)) : Math.min(1, st.charge / Math.max(1, st.maxCharge)))
            : active
                ? st.activeTimer / Math.max(0.1, st.maxActiveTimer)
                : st.cooldown > 0
                    ? 1 - st.cooldown / Math.max(0.1, st.maxCooldown)
                    : 1;
        const status = isCharge
            ? (active ? `${st.activeTimer.toFixed(1)}s` : ready ? '满能' : `${Math.floor(st.charge)}/${st.maxCharge}`)
            : active
                ? `${st.activeTimer.toFixed(1)}s`
                : st.cooldown > 0
                    ? `${Math.ceil(st.cooldown)}s`
                    : '就绪';
        cards.push({
            id: def.id,
            name: def.name,
            hotkey: String(i + 1),
            resource: def.resource,
            ready,
            active,
            ratio: Math.max(0, Math.min(1, ratio)),
            status,
            orbHi: def.orbHi,
            edge: def.edge,
        });
    }

    const TOP_ANGLE = -Math.PI * 0.5;
    const FULL_CIRCLE = Math.PI * 2;

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const hit = skillButtonHit(i as 0 | 1 | 2, H, safe, totalSlots);
        const hot = !!(hover && hover.x >= hit.x0 && hover.x <= hit.x1 && hover.y >= hit.y0 && hover.y <= hit.y1);
        const lit = card.ready || card.active;
        const isUlt = card.resource === 'charge';
        const orbY = hit.cy - 6;
        const baseD = isUlt ? 82 : 76;
        const orbD = hot && lit ? baseD + 5 : baseD;

        // Soft circular aura behind ready / active skill orb
        if (lit) {
            cmds.push({
                id: `hudSkillGlow${i}`, kind: 'image', asset: 'ui-glow-radial',
                x: hit.cx, y: orbY,
                w: orbD + 38, h: orbD + 38,
                tint: card.active ? UI_THEME.brightGold : card.edge,
                alpha: card.active ? 0.56 : 0.34,
            });
        }

        // True circular gemstone medallion
        cmds.push({
            id: `hudSkillOrb${i}`, kind: 'image',
            asset: lit ? skillOrbAsset(card.id) : 'ui-orb-dim',
            x: hit.cx, y: orbY, w: orbD, h: orbD,
        });

        // Bespoke multi-color pixel hero skill icon centered inside orb
        const iconS = Math.round(orbD * 0.54);
        cmds.push({
            id: `hudSkillIcon${i}`, kind: 'image',
            asset: getUiSkillAssetKey(card.id),
            x: hit.cx, y: orbY - (lit ? 3 : 0), w: iconS, h: iconS,
            alpha: lit ? 1 : 0.48,
        });

        // True circular cooldown pie sweep & circular progress bezel ring
        if (!lit) {
            const sweepStart = TOP_ANGLE + card.ratio * FULL_CIRCLE;
            const sweepEnd = TOP_ANGLE + FULL_CIRCLE;
            if (sweepEnd - sweepStart > 0.03) {
                cmds.push({
                    id: `hudSkillPie${i}`, kind: 'arc', pie: true,
                    x: hit.cx, y: orbY, w: orbD - 10, h: orbD - 10,
                    startAngle: sweepStart, endAngle: sweepEnd,
                    fill: UI_THEME.inkBlack, alpha: 0.62,
                });
            }
            if (card.ratio > 0.02) {
                cmds.push({
                    id: `hudSkillArc${i}`, kind: 'arc', pie: false,
                    x: hit.cx, y: orbY, w: orbD - 4, h: orbD - 4,
                    startAngle: TOP_ANGLE, endAngle: sweepStart,
                    stroke: card.edge, line: 4, alpha: 0.92,
                });
            }
        } else if (card.active) {
            const activeEnd = TOP_ANGLE + Math.max(0.05, card.ratio) * FULL_CIRCLE;
            cmds.push({
                id: `hudSkillArc${i}`, kind: 'arc', pie: false,
                x: hit.cx, y: orbY, w: orbD - 3, h: orbD - 3,
                startAngle: TOP_ANGLE, endAngle: activeEnd,
                stroke: '#ffffff', line: 4.5, alpha: 0.96,
            });
        }

        // Compact circular hotkey badge at top-left shoulder
        const keyX = Math.round(hit.cx - orbD * 0.36);
        const keyY = Math.round(orbY - orbD * 0.34);
        cmds.push({
            id: `hudSkillKeyOut${i}`, kind: 'ellipse',
            x: keyX, y: keyY, w: 22, h: 22, fill: UI_THEME.inkBlack,
        });
        cmds.push({
            id: `hudSkillKeyBg${i}`, kind: 'ellipse',
            x: keyX, y: keyY, w: 18, h: 18,
            fill: lit ? UI_THEME.panelRaised : UI_THEME.readoutFill,
            stroke: lit ? card.edge : UI_THEME.readoutBorder, line: 1.5,
        });
        cmds.push({
            id: `hudSkillKey${i}`, kind: 'text',
            x: keyX, y: keyY, text: card.hotkey, size: 11, bold: true,
            fill: lit ? card.orbHi : UI_THEME.muted,
            outline: UI_THEME.inkBlack, outlineWidth: 1.5,
        });

        // Status / cooldown readout (large crisp countdown when cooling down, compact tag when ready)
        if (!lit) {
            pushFloatText(cmds, `hudSkillState${i}`, hit.cx, orbY, card.status, 17, UI_THEME.ink, 'center', 3);
        } else {
            pushFloatText(
                cmds,
                `hudSkillState${i}`,
                hit.cx,
                orbY + Math.round(orbD * 0.25),
                card.status,
                card.active ? 14 : 11,
                card.active ? UI_THEME.brightGold : card.orbHi,
                'center',
                2.5,
            );
        }

        // Sleek bottom capsule badge with skill name (preserves hudSkillText0..2 contract)
        const badgeY = hit.cy + 39;
        cmds.push({
            id: `hudSkillBadge${i}`, kind: 'image',
            asset: card.active ? 'ui-pill-gold' : lit ? (isUlt ? 'ui-pill-gold' : 'ui-pill-cyan') : 'ui-pill',
            x: hit.cx, y: badgeY, w: 88, h: 23, alpha: lit ? 0.96 : 0.80,
        });
        pushFloatText(
            cmds,
            `hudSkillText${i}`,
            hit.cx,
            badgeY,
            card.name,
            13,
            lit ? UI_THEME.ink : UI_THEME.muted,
            'center',
            2,
        );
    }
}

function drawCombatUtilityIcons(
    cmds: DrawCommand[],
    hover: { x: number; y: number } | null,
    combatHud: CombatHudViewState,
) {
    const ctrl = controlIconHit();
    const ctrlHot = !!(hover && hover.x >= ctrl.x0 && hover.x <= ctrl.x1
        && hover.y >= ctrl.y0 && hover.y <= ctrl.y1);
    const ctrlOpen = combatHud.controlPopupOpen;
    const ctrlSize = ctrlHot || ctrlOpen ? COMBAT_HUD.iconW + 4 : COMBAT_HUD.iconW;
    cmds.push({
        id: 'hudControlOrb', kind: 'image',
        asset: ctrlHot || ctrlOpen ? 'ui-orb-cyan' : 'ui-orb-glass',
        x: ctrl.cx, y: ctrl.cy, w: ctrlSize, h: ctrlSize,
    });
    cmds.push({
        id: 'hudControlIcon', kind: 'image',
        asset: getUiIconAssetKey('control'),
        x: ctrl.cx, y: ctrl.cy, w: 24, h: 24,
    });

    const pause = pauseIconHit();
    const pauseHot = !!(hover && hover.x >= pause.x0 && hover.x <= pause.x1
        && hover.y >= pause.y0 && hover.y <= pause.y1);
    const resume = combatHud.paused;
    const pauseSize = pauseHot || resume ? COMBAT_HUD.iconW + 4 : COMBAT_HUD.iconW;
    cmds.push({
        id: 'hudPauseOrb', kind: 'image',
        asset: resume || pauseHot ? 'ui-orb-gold' : 'ui-orb-glass',
        x: pause.cx, y: pause.cy, w: pauseSize, h: pauseSize,
    });
    cmds.push({
        id: 'hudPauseIcon', kind: 'image',
        asset: getUiIconAssetKey(resume ? 'resume' : 'pause'),
        x: pause.cx, y: pause.cy, w: 24, h: 24,
    });
}

function drawReviveOverlay(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    hover: { x: number; y: number } | null,
) {
    const panel = revivePanelRect(H);
    const watch = reviveWatchHit(H);
    const decline = reviveDeclineHit(H);
    const watchHot = hitInBox(hover, watch);
    const declineHot = hitInBox(hover, decline);
    const pct = Math.min(99, Math.max(1, Math.round((model.elapsed / Math.max(1, model.duration)) * 100)));

    cmds.push({
        id: 'reviveScrim', kind: 'rect',
        x: W * 0.5, y: H * 0.5, w: W, h: H, fill: UI_THEME.scrim, alpha: 0.78, radius: 0,
    });
    pushPixelPlaque(
        cmds, 'revivePanel', panel.cx, panel.cy, panel.w, panel.h,
        UI_THEME.panelBg, UI_THEME.brightGold, UI_THEME.ctaHi,
        { pixel: 4, lipHeight: 8 },
    );
    cmds.push({
        id: 'reviveRibbon', kind: 'image', asset: 'ui-ribbon',
        x: panel.cx, y: panel.cy - 134, w: 404, h: 52,
    });
    pushShadowHudText(cmds, 'reviveTitle', panel.cx, panel.cy - 134, '紧急空投 · 濒死复活', 28, UI_THEME.brightGold);
    pushHudText(
        cmds,
        'reviveSub',
        panel.cx,
        panel.cy - 86,
        `已坚持 ${Math.floor(model.elapsed)}s / ${Math.round(model.duration)}s（完成进度 ${pct}%）`,
        16,
        UI_THEME.cyanBright,
    );
    cmds.push({
        id: 'revivePerkBg', kind: 'image', asset: 'ui-panel-readout',
        x: panel.cx, y: panel.cy - 28, w: panel.w - 58, h: 68,
    });
    pushShadowHudText(
        cmds,
        'revivePerkMain',
        panel.cx,
        panel.cy - 40,
        `空投 +${model.reviveTargetUnits} 鱼 · 3.2s 无敌护盾 · 清空贴脸敌群`,
        17,
        UI_THEME.goodBright,
    );
    pushHudText(
        cmds,
        'revivePerkSub',
        panel.cx,
        panel.cy - 12,
        '保住本局进度与首通核心（每局限用 1 次）',
        14,
        UI_THEME.muted,
    );

    const wy = watchHot ? watch.cy - 1 : watch.cy;
    pushPixelPlaque(
        cmds, 'reviveWatchBtn', watch.cx, wy, watchHot ? watch.w + 4 : watch.w, watch.h,
        watchHot ? UI_THEME.ctaHover : UI_THEME.ctaFill,
        watchHot ? UI_THEME.ctaHi : UI_THEME.ctaBorder,
        UI_THEME.ctaHi,
        { pixel: 4, lipHeight: 6, pixelDots: true },
    );
    cmds.push({
        id: 'reviveWatchIco', kind: 'image', asset: 'ui-ico-play',
        x: watch.cx - 166, y: wy - 6, w: 28, h: 28,
    });
    pushShadowHudText(cmds, 'reviveWatchTxt', watch.cx + 12, wy - 8, '观看视频 · 立即空投复活', 22, UI_THEME.ink);
    pushHudText(cmds, 'reviveWatchSub', watch.cx, wy + 19, '满编重返战场 · 护盾反击', 13, UI_THEME.ctaHi);

    const dy = declineHot ? decline.cy - 1 : decline.cy;
    pushPixelPlaque(
        cmds, 'reviveDeclineBtn', decline.cx, dy, decline.w, decline.h,
        declineHot ? UI_THEME.btnHover : UI_THEME.btnFill,
        declineHot ? UI_THEME.btnBorder : UI_THEME.readoutBorder,
        UI_THEME.btnHi,
        { pixel: 3, lipHeight: 4, pixelDots: true },
    );
    pushHudText(cmds, 'reviveDeclineTxt', decline.cx, dy - 1, '放弃复活，直接结算', 16, declineHot ? UI_THEME.ink : UI_THEME.muted);
}

function drawPauseOverlay(cmds: DrawCommand[]) {
    const cx = W / 2;
    const bannerY = Math.round(H * 0.42);
    const bw = COMBAT_HUD.pauseBannerW;
    const bh = COMBAT_HUD.pauseBannerH;

    cmds.push({
        id: 'pauseScrim', kind: 'rect',
        x: cx, y: H / 2, w: W, h: H, fill: UI_THEME.scrim, alpha: 0.74, radius: 0,
    });
    cmds.push({
        id: 'pauseVignetteTop', kind: 'rect',
        x: cx, y: Math.round(H * 0.12), w: W, h: Math.round(H * 0.28),
        fill: UI_THEME.shadow, alpha: 0.36, radius: 0,
    });
    cmds.push({
        id: 'pauseVignetteBot', kind: 'rect',
        x: cx, y: Math.round(H * 0.88), w: W, h: Math.round(H * 0.28),
        fill: UI_THEME.shadow, alpha: 0.42, radius: 0,
    });

    pushPixelPlaque(cmds, 'pauseBannerFrame', cx, bannerY, bw, bh, UI_THEME.panelBg, UI_THEME.gold, UI_THEME.brightGold);
    cmds.push({
        id: 'pauseBanner', kind: 'image',
        x: cx, y: bannerY, w: bw - 22, h: bh - 22, asset: 'banner',
    });
    cmds.push({
        id: 'pauseFish', kind: 'image',
        x: cx - 168, y: bannerY + 28, w: 148, h: 148, asset: 'fish',
    });
    cmds.push({
        id: 'pauseSquirrel', kind: 'image',
        x: cx + 176, y: bannerY + 36, w: 132, h: 132, asset: 'squirrel',
    });
    cmds.push({
        id: 'pauseClashGlow', kind: 'image', asset: 'ui-glow-radial',
        x: cx + 8, y: bannerY + 8, w: 92, h: 92, tint: UI_THEME.brightGold, alpha: 0.52,
    });
    cmds.push({
        id: 'pauseClash', kind: 'image', asset: 'ui-orb-gold',
        x: cx + 8, y: bannerY + 8, w: 46, h: 46,
    });
    cmds.push({
        id: 'pauseFrost', kind: 'rect',
        x: cx, y: bannerY, w: bw - 22, h: bh - 22, fill: UI_THEME.cyan, alpha: 0.10, radius: 0,
    });
    cmds.push({
        id: 'pauseFrostDark', kind: 'rect',
        x: cx, y: bannerY, w: bw - 22, h: bh - 22, fill: UI_THEME.scrim, alpha: 0.18, radius: 0,
    });
    pushCombatSoulFlames(cmds, 'pauseFl', cx, bannerY, bw, bh);

    cmds.push({
        id: 'pauseBadge', kind: 'image', asset: 'ui-ribbon',
        x: cx, y: bannerY + bh * 0.5 + 56, w: 344, h: 62,
    });
    pushHudText(cmds, 'pauseBadgeText', cx, bannerY + bh * 0.5 + 56, '激战暂停中', 28, UI_THEME.brightGold);
    pushFloatText(cmds, 'pauseHint', cx, bannerY + bh * 0.5 + 104, '点右上角 ▶ 继续', 16, UI_THEME.muted, 'center', 2);
}

function drawControlPopup(
    cmds: DrawCommand[],
    mode: ControlMode,
    hover: { x: number; y: number } | null,
) {
    const { x, y } = controlPopupCenter(H);
    cmds.push({
        id: 'ctrlScrim', kind: 'rect',
        x: W / 2, y: H / 2, w: W, h: H, fill: UI_THEME.scrim, alpha: 0.72, radius: 0,
    });
    pushPixelPlaque(cmds, 'ctrlPanel', x, y, COMBAT_HUD.popupW, COMBAT_HUD.popupH, UI_THEME.panelBg, UI_THEME.gold, UI_THEME.brightGold);
    pushCombatSoulFlames(cmds, 'ctrlFl', x, y, COMBAT_HUD.popupW, COMBAT_HUD.popupH);
    cmds.push({
        id: 'ctrlRibbon', kind: 'image', asset: 'ui-ribbon',
        x, y: y + COMBAT_HUD.titleOffsetY, w: 280, h: 48,
    });
    pushHudText(cmds, 'ctrlTitle', x, y + COMBAT_HUD.titleOffsetY, '操控方式', 28, UI_THEME.brightGold);
    pushFloatText(cmds, 'ctrlSub', x, y + COMBAT_HUD.subOffsetY, '选择局内换道方式', 16, UI_THEME.muted, 'center', 2);

    drawControlOption(cmds, 0, 'buttons', '按键操作', '右侧换道键 · 按住连跳一格', mode === 'buttons', hover);
    drawControlOption(cmds, 1, 'gesture', '手势操作', '拖动或点击左/中/右车道换道', mode === 'gesture', hover);

    const close = controlCloseHit(H);
    const closeHot = !!(hover && hover.x >= close.x0 && hover.x <= close.x1
        && hover.y >= close.y0 && hover.y <= close.y1);
    const closeDim = closeHot ? 44 : 40;
    pushPixelPlaque(
        cmds, 'ctrlClose', close.cx, closeHot ? close.cy - 1 : close.cy,
        closeDim, closeDim,
        closeHot ? UI_THEME.badFill : UI_THEME.btnFill,
        closeHot ? UI_THEME.badBorder : UI_THEME.btnBorder,
        closeHot ? UI_THEME.badHi : UI_THEME.btnHi,
        { pixelDots: true, lipHeight: 4 },
    );
    pushShadowHudText(cmds, 'ctrlCloseText', close.cx, closeHot ? close.cy - 1 : close.cy, '✕', 20, closeHot ? UI_THEME.ink : UI_THEME.brightGold);
    pushFloatText(cmds, 'ctrlMaskHint', x, y + COMBAT_HUD.popupH * 0.5 - 30, '点击空白遮罩或右上角 ✕ 关闭', 13, UI_THEME.dim, 'center', 1.5);
}

function drawControlOption(
    cmds: DrawCommand[],
    index: 0 | 1,
    icon: 'buttons' | 'gesture',
    title: string,
    sub: string,
    selected: boolean,
    hover: { x: number; y: number } | null,
) {
    const hit = controlOptionHit(H, index);
    const hot = !!(hover && hover.x >= hit.x0 && hover.x <= hit.x1
        && hover.y >= hit.y0 && hover.y <= hit.y1);
    pushPixelPlaque(
        cmds, `ctrlOpt${index}`, hit.cx, hit.cy,
        COMBAT_HUD.optionW, COMBAT_HUD.optionH,
        selected ? UI_THEME.activeFill : hot ? UI_THEME.btnHover : UI_THEME.btnFill,
        selected ? UI_THEME.brightGold : hot ? UI_THEME.cyan : UI_THEME.btnBorder,
        selected ? UI_THEME.ctaHi : UI_THEME.btnHi,
        { pixelDots: true, lipHeight: 6 },
    );
    const wellX = hit.cx - COMBAT_HUD.optionW * 0.5 + 56;
    cmds.push({
        id: `ctrlOptWell${index}`, kind: 'image',
        asset: selected ? 'ui-orb-cyan' : 'ui-orb-neutral',
        x: wellX, y: hit.cy, w: 64, h: 64,
    });
    cmds.push({
        id: `ctrlOptIcon${index}`, kind: 'image',
        asset: getUiIconAssetKey(icon),
        x: wellX, y: hit.cy, w: 34, h: 34,
    });
    const textX = hit.cx + 24;
    pushHudText(cmds, `ctrlOptTitle${index}`, textX, hit.cy - 18, title, 22, selected ? UI_THEME.brightGold : UI_THEME.ink);
    pushFloatText(cmds, `ctrlOptSub${index}`, textX, hit.cy + 18, sub, 14, selected ? UI_THEME.cyanBright : UI_THEME.muted, 'center', 2);
    if (selected) {
        cmds.push({
            id: `ctrlOptMark${index}`, kind: 'image', asset: 'ui-ico-check',
            x: hit.cx + COMBAT_HUD.optionW * 0.5 - 42, y: hit.cy, w: 28, h: 28,
        });
    }
}

/** Discrete ◀ ▶ translucent circular lane pads. */
function drawMovePad(
    cmds: DrawCommand[],
    hover: { x: number; y: number } | null,
    movePad: MovePadViewState,
) {
    const { left, right } = movePadCenters(H);
    drawMoveButton(cmds, 'moveL', left.cx, left.cy, '◀', movePad.left, hover);
    drawMoveButton(cmds, 'moveR', right.cx, right.cy, '▶', movePad.right, hover);
}

function drawMoveButton(
    cmds: DrawCommand[],
    id: string,
    cx: number,
    cy: number,
    label: string,
    pressed: boolean,
    hover: { x: number; y: number } | null,
) {
    const hot = !!(hover && Math.abs(hover.x - cx) <= MOVE_PAD.buttonW * 0.5 + 8
        && Math.abs(hover.y - cy) <= MOVE_PAD.buttonH * 0.5 + 8);
    const lit = pressed || hot;
    const d = lit ? MOVE_PAD.buttonW + 4 : MOVE_PAD.buttonW;
    const by = pressed ? cy + 2 : cy;
    if (lit) {
        cmds.push({
            id: `${id}Glow`, kind: 'image', asset: 'ui-glow-radial',
            x: cx, y: by, w: d + 34, h: d + 34, tint: UI_THEME.cyan, alpha: pressed ? 0.42 : 0.24,
        });
    }
    cmds.push({
        id: `${id}Orb`, kind: 'image',
        asset: lit ? 'ui-orb-cyan' : 'ui-orb-glass',
        x: cx, y: by, w: d, h: d, alpha: lit ? 0.96 : 0.84,
    });
    pushFloatText(cmds, `${id}Glyph`, cx, by - 7, label, 28, lit ? UI_THEME.brightGold : UI_THEME.ink, 'center', 3);
    pushFloatText(cmds, `${id}Hint`, cx, by + 22, id === 'moveL' ? '左道' : '右道', 12, lit ? UI_THEME.cyanBright : UI_THEME.muted, 'center', 2);
}

function drawPanel(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    hover: { x: number; y: number } | null,
) {
    const btn = startButtonHit();
    const panelY = Math.round(H * 0.594);
    pushPixelPlaque(cmds, 'panel', W / 2, panelY, 500, 210, UI_THEME.panelBg, UI_THEME.gold, UI_THEME.brightGold);
    pushCombatSoulFlames(cmds, 'panelFl', W / 2, panelY, 500, 210);
    const title = model.phase === 'ready' ? '深海地铁 · 珊瑚隧道'
        : model.phase === 'won' ? '前线守住！' : '鱼群覆灭';
    const sub = model.phase === 'ready'
        ? '三车道 · 过门成长 · 自动射击'
        : `得分 ${model.score}  人数峰值 ${model.peakUnits}`;
    cmds.push({
        id: 'panelRibbon', kind: 'image', asset: 'ui-ribbon',
        x: W / 2, y: panelY - 50, w: 380, h: 52,
    });
    pushHudText(cmds, 'title', W / 2, panelY - 50, title, 30, UI_THEME.brightGold);
    pushFloatText(cmds, 'sub', W / 2, panelY - 2, sub, 17, UI_THEME.muted, 'center', 2);

    const hot = !!(hover && hover.x >= btn.x0 && hover.x <= btn.x1 && hover.y >= btn.y0 && hover.y <= btn.y1);
    pushPixelPlaque(
        cmds, 'button', W / 2, btn.cy, 354, 80,
        hot ? UI_THEME.ctaHover : UI_THEME.ctaFill,
        UI_THEME.ctaBorder,
        UI_THEME.ctaHi,
        { pixelDots: true, lipHeight: 8 },
    );
    pushHudText(
        cmds,
        'buttonText',
        W / 2,
        btn.cy,
        model.phase === 'ready' ? '开始战斗' : model.phase === 'won' ? '再来一局' : '重新挑战',
        30,
        UI_THEME.ink,
    );
}

function pushShadowHudText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
) {
    cmds.push({
        id, kind: 'text', x, y, text, size, bold: true, fill,
        outline: UI_THEME.inkBlack, outlineWidth: 3,
    });
}

function hitInBox(hover: { x: number; y: number } | null, box: { x0: number; x1: number; y0: number; y1: number }): boolean {
    return !!(hover && hover.x >= box.x0 && hover.x <= box.x1 && hover.y >= box.y0 && hover.y <= box.y1);
}

/** Friend board modal — My Heroes ornate twilight dungeon modal with twin trophies, dual tabs, pagination, medals, and circular accents. */
function drawLeaderboard(
    cmds: DrawCommand[],
    state: LeaderboardViewState,
    hover: { x: number; y: number } | null,
) {
    const tab: LeaderboardTab = state.tab ?? 'stages';
    const rawPage = Math.max(0, Math.floor(state.page ?? 0));
    const dateKey = state.dateKey ?? formatDailyDateKey();
    const useSubContext = state.useSubContext === true;
    const slice = paginateLeaderboard(state.rows, tab, rawPage, LB_UI.maxRows);

    const { x, y } = leaderboardPanelCenter(H);
    cmds.push({
        id: 'lbScrim', kind: 'rect',
        x: W / 2, y: H / 2, w: W, h: H, fill: UI_THEME.scrim, alpha: 0.78, radius: 0,
    });
    pushPixelPlaque(cmds, 'lbPanel', x, y, LB_UI.panelW, LB_UI.panelH, UI_THEME.panelBg, UI_THEME.gold, UI_THEME.brightGold, {
        pixel: 4,
        lipHeight: 10,
    });
    pushCombatSoulFlames(cmds, 'lbFl', x, y, LB_UI.panelW, LB_UI.panelH);

    // Header: ornate fantasy ribbon + twin pixel trophies + title + subtitle
    const titleY = y + LB_UI.titleOffsetY;
    cmds.push({
        id: 'lbRibbon', kind: 'image', asset: 'ui-ribbon',
        x, y: titleY, w: 368, h: 52,
    });
    cmds.push({ id: 'lbTrophyL', kind: 'image', asset: 'ui-ico-trophy', x: x - 118, y: titleY, w: 28, h: 28 });
    cmds.push({ id: 'lbTrophyR', kind: 'image', asset: 'ui-ico-trophy', x: x + 118, y: titleY, w: 28, h: 28 });
    pushShadowHudText(cmds, 'lbTitle', x, titleY, tab === 'daily' ? '每日积分榜' : '好友通关榜', 28, UI_THEME.brightGold);
    pushFloatText(
        cmds,
        'lbSub',
        x,
        y + LB_UI.subOffsetY,
        tab === 'daily' ? `微信好友 · 今日积分 (${formatDailyDateLabel(dateKey)})` : '微信好友 · 最高通关数',
        14,
        UI_THEME.muted,
        'center',
        2,
    );

    // Dual-board Tabs
    const tabs: Array<{ id: LeaderboardTab; label: string }> = [
        { id: 'stages', label: '生涯通关榜' },
        { id: 'daily', label: '每日积分榜' },
    ];
    for (const item of tabs) {
        const box = leaderboardTabHit(item.id, H);
        const active = tab === item.id;
        const hot = hitInBox(hover, box);
        const ty = hot && !active ? box.cy - 1 : box.cy;
        pushPixelPlaque(
            cmds,
            `lbTab-${item.id}`,
            box.cx,
            ty,
            box.w,
            box.h,
            active ? UI_THEME.activeFill : hot ? UI_THEME.btnHover : UI_THEME.btnFill,
            active ? UI_THEME.brightGold : hot ? UI_THEME.cyan : UI_THEME.btnBorder,
            active ? UI_THEME.ctaHi : UI_THEME.btnHi,
            { pixel: 4, pixelDots: true, lipHeight: active ? 7 : 5 },
        );
        if (active) {
            cmds.push({
                id: `lbTabBar-${item.id}`,
                kind: 'rect',
                x: box.cx,
                y: box.y1 - 8,
                w: box.w - 44,
                h: 3,
                fill: UI_THEME.brightGold,
                radius: 2,
            });
        }
        pushShadowHudText(cmds, `lbTabTxt-${item.id}`, box.cx, ty - 2, item.label, 18, active ? UI_THEME.brightGold : UI_THEME.cream);
    }

    // Column Header Strip
    const colY = y + LB_UI.colHeaderOffsetY;
    cmds.push({
        id: 'lbColBg', kind: 'rect',
        x, y: colY, w: LB_UI.viewportW, h: 26, fill: UI_THEME.dungeonBrick, stroke: UI_THEME.readoutBorder, line: 1.5, radius: 6,
    });
    pushHudText(cmds, 'lbColRank', x - 208, colY, '名次', 13, UI_THEME.muted);
    pushHudText(cmds, 'lbColPlayer', x - 64, colY, '深海舰长', 13, UI_THEME.muted);
    pushHudText(cmds, 'lbColVal', x + 174, colY, tab === 'daily' ? '今日积分' : '最高通关', 13, UI_THEME.muted);

    // Viewport Frame (recessed 9-slice well — preserves lbViewport ID)
    const vp = leaderboardViewportRect(H);
    cmds.push({
        id: 'lbViewport', kind: 'image', asset: 'ui-panel-readout',
        x: vp.cx, y: vp.cy, w: vp.w, h: vp.h,
    });

    if (useSubContext) {
        pushHudText(cmds, 'lbSubLoading', vp.cx, vp.cy, '正在同步微信好友榜...', 18, UI_THEME.muted);
    } else if (slice.rows.length === 0) {
        pushHudText(cmds, 'lbEmpty', vp.cx, vp.cy - 32, '暂无好友数据', 20, UI_THEME.muted);
    } else {
        slice.rows.forEach((row, index) => {
            const rank = slice.startRank + index;
            const ry = y + LB_UI.listStartOffsetY + index * LB_UI.rowGap;
            cmds.push({
                id: `lbRow${index}-body`,
                kind: 'image',
                asset: row.self ? 'ui-panel-card-active' : 'ui-panel-card',
                x,
                y: ry,
                w: LB_UI.rowW,
                h: LB_UI.rowH,
                alpha: row.self ? 1 : index % 2 === 0 ? 0.96 : 0.80,
            });

            const accentBar = row.self
                ? UI_THEME.cyan
                : rank === 1 ? UI_THEME.brightGold : rank === 2 ? '#d6e4f7' : rank === 3 ? UI_THEME.flameOrange : null;
            if (accentBar) {
                cmds.push({
                    id: `lbBar${index}`,
                    kind: 'rect',
                    x: x - LB_UI.rowW * 0.5 + 5,
                    y: ry,
                    w: 4,
                    h: LB_UI.rowH - 12,
                    fill: accentBar,
                    radius: 2,
                });
            }

            const badgeX = x - 208;
            if (rank <= 3) {
                const badgeFill = rank === 1 ? UI_THEME.gold : rank === 2 ? '#c7d6ec' : '#d6894a';
                cmds.push({
                    id: `lbBadge${index}`, kind: 'ellipse',
                    x: badgeX, y: ry, w: 30, h: 30, fill: badgeFill, stroke: UI_THEME.inkBlack, line: 2,
                });
                cmds.push({
                    id: `lbRank${index}`, kind: 'text',
                    x: badgeX, y: ry, text: `${rank}`, size: 15, bold: true, fill: UI_THEME.inkBlack,
                });
            } else {
                pushHudText(cmds, `lbRank${index}`, badgeX, ry, `${rank}`, 16, row.self ? UI_THEME.cyanBright : UI_THEME.muted);
            }

            const avatarX = x - 160;
            cmds.push({
                id: `lbAv${index}`, kind: 'image',
                asset: row.self ? 'ui-orb-cyan' : 'ui-orb-neutral',
                x: avatarX, y: ry, w: 32, h: 32,
            });
            pushHudText(
                cmds,
                `lbAvCh${index}`,
                avatarX,
                ry,
                (row.name || '舰').slice(0, 1),
                14,
                row.self ? UI_THEME.brightGold : UI_THEME.cream,
            );

            pushHudText(
                cmds,
                `lbName${index}`,
                x - 56,
                ry,
                row.self && row.name !== '我' ? `${row.name} (我)` : row.name,
                17,
                row.self ? UI_THEME.ink : UI_THEME.cream,
            );

            pushHudText(
                cmds,
                `lbScore${index}`,
                x + 174,
                ry,
                formatLeaderboardMetric(row, tab),
                18,
                row.self || rank === 1 ? UI_THEME.brightGold : UI_THEME.cyanBright,
            );
        });

        const divY = y + LB_UI.selfDividerOffsetY;
        cmds.push({
            id: 'lbSelfDiv', kind: 'rect',
            x, y: divY, w: LB_UI.selfCardW, h: 2, fill: UI_THEME.divider, radius: 1,
        });
        const selfY = y + LB_UI.selfCardOffsetY;
        const summary = slice.selfSummary;
        const isFirst = summary.rank === 1;
        cmds.push({
            id: 'lbSelfCard-body',
            kind: 'image',
            asset: 'ui-panel-card-active',
            x,
            y: selfY,
            w: LB_UI.selfCardW,
            h: LB_UI.selfCardH,
        });
        cmds.push({
            id: 'lbSelfBar',
            kind: 'rect',
            x: x - LB_UI.selfCardW * 0.5 + 5,
            y: selfY,
            w: 4,
            h: LB_UI.selfCardH - 12,
            fill: isFirst ? UI_THEME.brightGold : UI_THEME.cyan,
            radius: 2,
        });
        cmds.push({
            id: 'lbSelfRankBg', kind: 'image',
            asset: isFirst ? 'ui-pill-gold' : 'ui-pill-cyan',
            x: x - 202, y: selfY, w: 62, h: 30,
        });
        pushHudText(
            cmds,
            'lbSelfRank',
            x - 202,
            selfY,
            summary.rank ? `#${summary.rank}` : '未上榜',
            summary.rank ? 16 : 12,
            isFirst ? UI_THEME.brightGold : UI_THEME.cyanBright,
        );
        pushHudText(cmds, 'lbSelfTitle', x - 44, selfY - 11, '我的当前战绩', 15, UI_THEME.ink);
        pushHudText(cmds, 'lbSelfHint', x - 44, selfY + 12, formatSelfHint(summary, tab), 13, UI_THEME.cyanBright);
        pushShadowHudText(cmds, 'lbSelfScore', x + 174, selfY, formatLeaderboardMetric(summary.row, tab), 20, UI_THEME.brightGold);
    }

    // Pagination Controls
    const totalPages = useSubContext ? 4 : slice.totalPages;
    const currentPage = useSubContext ? rawPage : slice.page;
    const prevBox = leaderboardPagerHit('prev', H);
    const nextBox = leaderboardPagerHit('next', H);
    const canPrev = currentPage > 0;
    const canNext = currentPage < totalPages - 1;
    const prevHot = canPrev && hitInBox(hover, prevBox);
    const nextHot = canNext && hitInBox(hover, nextBox);

    pushPixelPlaque(
        cmds, 'lbPrev', prevBox.cx, prevHot ? prevBox.cy - 1 : prevBox.cy, prevBox.w, prevBox.h,
        !canPrev ? UI_THEME.disabledFill : prevHot ? UI_THEME.btnHover : UI_THEME.btnFill,
        !canPrev ? UI_THEME.disabledBorder : prevHot ? UI_THEME.brightGold : UI_THEME.btnBorder,
        !canPrev ? UI_THEME.disabledHi : UI_THEME.btnHi,
        { pixel: 3, pixelDots: canPrev, lipHeight: canPrev ? 6 : 3 },
    );
    pushHudText(cmds, 'lbPrevText', prevBox.cx, (prevHot ? prevBox.cy - 1 : prevBox.cy) - 2, '◀ 上页', 15, canPrev ? UI_THEME.ink : UI_THEME.dim);

    cmds.push({
        id: 'lbPagePill', kind: 'image', asset: 'ui-pill',
        x, y: prevBox.cy, w: 144, h: 34,
    });
    pushHudText(
        cmds,
        'lbPageText',
        x,
        prevBox.cy,
        useSubContext ? `第 ${currentPage + 1} 页` : `${currentPage + 1} / ${totalPages} 页`,
        15,
        UI_THEME.muted,
    );

    pushPixelPlaque(
        cmds, 'lbNext', nextBox.cx, nextHot ? nextBox.cy - 1 : nextBox.cy, nextBox.w, nextBox.h,
        !canNext ? UI_THEME.disabledFill : nextHot ? UI_THEME.btnHover : UI_THEME.btnFill,
        !canNext ? UI_THEME.disabledBorder : nextHot ? UI_THEME.brightGold : UI_THEME.btnBorder,
        !canNext ? UI_THEME.disabledHi : UI_THEME.btnHi,
        { pixel: 3, pixelDots: canNext, lipHeight: canNext ? 6 : 3 },
    );
    pushHudText(cmds, 'lbNextText', nextBox.cx, (nextHot ? nextBox.cy - 1 : nextBox.cy) - 2, '下页 ▶', 15, canNext ? UI_THEME.ink : UI_THEME.dim);

    // Top-Right `✕` Close Button anchored to upper-right corner of modal frame (emits lbClose-body + lbCloseText)
    const close = leaderboardCloseHit(H);
    const hot = hitInBox(hover, close);
    const closeY = hot ? close.cy - 1 : close.cy;
    const closeDim = hot ? 44 : 40;
    pushPixelPlaque(
        cmds, 'lbClose', close.cx, closeY, closeDim, closeDim,
        hot ? UI_THEME.badFill : UI_THEME.btnFill,
        hot ? UI_THEME.badBorder : UI_THEME.btnBorder,
        hot ? UI_THEME.badHi : UI_THEME.btnHi,
        { pixel: 3, pixelDots: true, lipHeight: 4 },
    );
    pushShadowHudText(cmds, 'lbCloseText', close.cx, closeY, '✕', 20, hot ? UI_THEME.ink : UI_THEME.brightGold);
}

/** Compose standalone friend-board overlay for out-of-match screens. */
export function composeLeaderboardOverlay(
    rows: LeaderboardRowView[],
    hover: { x: number; y: number } | null = null,
    playH = H,
    opts?: {
        tab?: LeaderboardTab;
        page?: number;
        dateKey?: string;
        useSubContext?: boolean;
    },
): DrawCommand[] {
    setPlayHeight(playH);
    const cmds: DrawCommand[] = [];
    drawLeaderboard(cmds, {
        open: true,
        rows,
        tab: opts?.tab,
        page: opts?.page,
        dateKey: opts?.dateKey,
        useSubContext: opts?.useSubContext,
    }, hover);
    return cmds;
}
