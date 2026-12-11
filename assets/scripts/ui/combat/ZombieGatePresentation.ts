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
    COMBAT_HUD_ICON_CELL, COMBAT_HUD_ICON_GRID, combatHudIconPixels,
    type CombatHudIconKind,
} from './CombatHudIcons';
import {
    getSafeAreaInsets, setSafeAreaInsets, type SafeAreaInsets,
} from '../SafeArea';
import {
    PX_OUTLINE, pushCyberPixelOctagon, pushCyberPixelPlate,
} from '../CyberPixelPrimitives';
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
    kind: 'rect' | 'ellipse' | 'text' | 'line' | 'image' | 'graphicsBatch';
    x?: number; y?: number; w?: number; h?: number;
    x2?: number; y2?: number;
    fill?: string; stroke?: string; line?: number;
    text?: string; size?: number; bold?: boolean; align?: 'left' | 'center' | 'right';
    radius?: number; asset?: string; alpha?: number;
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
                            ? (model.shieldColor || '#00f0ff')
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
                : (sqFx.kind === 'div' ? '#d966ff' : '#ff2a6d');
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
            const banY = Math.round(190 + topOff - outEnv * 18);
            const banW = Math.round(420 * overshoot);
            const banH = Math.round(62 * Math.min(1.06, overshoot));
            cmds.push({
                id: 'wpfx-ban-aura',
                kind: 'rect',
                x: W * 0.5,
                y: banY,
                w: banW + 52,
                h: banH + 22,
                fill: col,
                alpha: alpha * 0.22,
                radius: 0,
            });
            cmds.push({
                id: 'wpfx-ban-ol',
                kind: 'rect',
                x: W * 0.5,
                y: banY,
                w: banW + 8,
                h: banH + 8,
                fill: PX_OUTLINE,
                alpha: alpha * 0.96,
                radius: 0,
            });
            cmds.push({
                id: 'wpfx-ban-bg',
                kind: 'rect',
                x: W * 0.5,
                y: banY,
                w: banW,
                h: banH,
                fill: '#0c1322',
                stroke: col,
                line: 3,
                alpha: alpha * 0.94,
                radius: 0,
            });
            cmds.push(
                { id: 'wpfx-wl', kind: 'rect', x: Math.round(W * 0.5 - banW * 0.5 - 22), y: banY, w: 28, h: 4, fill: '#00f0ff', alpha, radius: 0 },
                { id: 'wpfx-wr', kind: 'rect', x: Math.round(W * 0.5 + banW * 0.5 + 22), y: banY, w: 28, h: 4, fill: '#ffe566', alpha, radius: 0 },
            );
            cmds.push({
                id: 'wpfx-ban-glc',
                kind: 'text',
                x: W * 0.5 + 2.5,
                y: banY - 10,
                text: `✦ 武器进化 · ${wpFx.name} ✦`,
                size: 21,
                bold: true,
                fill: '#00f0ff',
                alpha: alpha * 0.72,
            });
            cmds.push({
                id: 'wpfx-ban-txt',
                kind: 'text',
                x: W * 0.5,
                y: banY - 10,
                text: `✦ 武器进化 · ${wpFx.name} ✦`,
                size: 21,
                bold: true,
                fill: '#fff5cc',
                alpha,
            });
            cmds.push({
                id: 'wpfx-ban-sub',
                kind: 'text',
                x: W * 0.5,
                y: banY + 16,
                text: `▲ 弹幕火力飙升 · ${wpFx.tier + 1}阶形态激活 ▲`,
                size: 13,
                bold: true,
                fill: col,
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
            fill: '#ff2a6d', alpha: a * 0.38,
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
    /** Bold, vivid, chunky pixel-art outline for primary & navigation buttons. */
    pixelDots?: boolean;
    /** Flat recessed slab without drop shadow or heavy 3D lip. */
    recessed?: boolean;
};

const PIXEL_LIP_MAP: Record<string, string> = {
    '#b88422': '#5c3f0c',
    '#cf972e': '#6e4c10',
    '#143f4d': '#091f29',
    '#161b26': '#0a0c12',
    '#1e2433': '#0d1018',
    '#2a3247': '#121622',
    '#181c26': '#0b0d12',
    '#141822': '#090b10',
};

function inferPixelLip(fill: string): string {
    return PIXEL_LIP_MAP[fill.toLowerCase()] ?? '#0a0c12';
}

/**
 * Cyberpunk Pixel-Art stepped-chamfered plaque & button renderer
 * for combat modals (Leaderboard, Control Mode, Pause, Ready/Result).
 */
function pushPixelPlaque(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    border = '#35486b',
    hi?: string,
    opts?: PixelPlaqueOptions | number,
    _alpha?: number,
) {
    const cfg: PixelPlaqueOptions = typeof opts === 'object' && opts !== null ? opts : {};
    const recessed = cfg.recessed === true;
    const isButton = cfg.pixelDots === true;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const lowFill = fill.toLowerCase();
    const isGoldCta = lowFill === '#b88422' || lowFill === '#cf972e';
    const isActiveTeal = lowFill === '#143f4d' || lowFill === '#0e2c3a';
    const isDisabled = lowFill === '#141822' || lowFill === '#121621';

    const rimTL = isDisabled
        ? '#585a63'
        : isGoldCta
            ? '#f5d882'
            : isActiveTeal || border.toLowerCase() === '#f5d27a' || border.toLowerCase() === '#d9ab4c'
                ? '#5ce6f0'
                : border;
    const rimBR = isDisabled
        ? '#585a63'
        : isGoldCta
            ? '#5ce6f0'
            : isActiveTeal || border.toLowerCase() === '#f5d27a' || border.toLowerCase() === '#d9ab4c'
                ? '#f5d882'
                : '#989ba3';

    const coreFill = isGoldCta
        ? (lowFill === '#cf972e' ? '#b88228' : '#a1701e')
        : lowFill === '#161b26'
            ? '#2f3036'
            : lowFill === '#1e2433'
                ? '#3e4047'
                : lowFill === '#2a3247'
                    ? '#4d4f57'
                    : fill;
    const bezelCol = isDisabled ? '#2c2d33' : isGoldCta ? '#5c4114' : '#484a52';

    if (isButton && !isDisabled && (isGoldCta || isActiveTeal)) {
        cmds.push({
            id: `${id}-aura`,
            kind: 'rect',
            x: rx,
            y: ry + 2,
            w: rw + 12,
            h: rh + 12,
            fill: isGoldCta ? '#f5d27a' : '#00f0ff',
            alpha: 0.15,
            radius: 0,
        });
    }

    const pixel = cfg.pixel ?? (Math.min(rw, rh) <= 44 ? 3 : 4);
    const steps = Math.min(rw, rh) >= 180 ? 4 : Math.min(rw, rh) >= 64 ? 3 : 2;
    const lipH = recessed ? 0 : Math.max(3, Math.round(cfg.lipHeight ?? (isButton ? 5 : 6)));

    pushCyberPixelPlate(cmds, `${id}-body`, {
        x: rx,
        y: ry,
        w: rw,
        h: rh,
        fill: coreFill,
        rimTL,
        rimBR,
        hiColor: !isDisabled ? (isGoldCta ? (hi ?? '#fff4cc') : hi) : undefined,
        laserColor: !isDisabled && rh >= 32 ? (isGoldCta ? (hi ?? '#fff4cc') : rimTL) : undefined,
        bezelColor: bezelCol,
        lipColor: cfg.lip ?? inferPixelLip(fill),
        lipHeight: lipH,
        pixel,
        steps,
        shadow: !recessed,
        ledColor: !isDisabled && rw >= 60 && rh >= 36 ? (isGoldCta ? '#ff2a6d' : '#00f0ff') : undefined,
        telemetryColors: isButton && !isDisabled && rw >= 240 && rh >= 56
            ? ['#ff2a6d', '#00f0ff', '#f5d27a']
            : undefined,
    });
}

/** Crisp shadowed floating text directly over the battlefield (no box required). */
function pushFloatText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
) {
    cmds.push({ id: `${id}-sh`, kind: 'text', x: x + 2, y: y + 2, text, size, bold: true, fill: '#05070c' });
    cmds.push({ id, kind: 'text', x, y, text, size, bold: true, fill });
}

/** Cyberpunk optical corner telemetry ticks for combat modals (clear of top-right close button). */
function pushCombatSoulFlames(cmds: DrawCommand[], id: string, cx: number, cy: number, w: number, h: number) {
    const x1 = cx + w * 0.5;
    const y0 = cy - h * 0.5;
    const x0 = cx - w * 0.5;
    const y1 = cy + h * 0.5;
    const graphicsCommands: DrawCommand[] = [
        { id: `${id}-tr0`, kind: 'rect', x: x1 - 62, y: y0 + 10, w: 5, h: 5, fill: '#ff2a6d', radius: 0 },
        { id: `${id}-tr1`, kind: 'rect', x: x1 - 71, y: y0 + 10, w: 4, h: 4, fill: '#00f0ff', radius: 0 },
        { id: `${id}-tr2`, kind: 'rect', x: x1 - 79, y: y0 + 10, w: 4, h: 4, fill: '#f5d27a', radius: 0 },
        { id: `${id}-bl0`, kind: 'rect', x: x0 + 12, y: y1 - 10, w: 5, h: 5, fill: '#00f0ff', radius: 0 },
        { id: `${id}-bl1`, kind: 'rect', x: x0 + 21, y: y1 - 10, w: 10, h: 3, fill: '#f5d27a', radius: 0 },
    ];
    cmds.push({
        id: `${id}-flames`,
        kind: 'graphicsBatch',
        fill: `ctk:${Math.round(cx)}:${Math.round(cy)}:${Math.round(w)}:${Math.round(h)}`,
        graphicsCommands,
    });
}

/** Pixel-art weapon tier pip (hard black outline + stepped neon core). */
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
        id: `${id}-out`, kind: 'rect',
        x, y, w: s + 6, h: s + 6, fill: PX_OUTLINE, radius: 0,
    });
    cmds.push({
        id: `${id}-disk`, kind: 'rect',
        x, y, w: s, h: s, fill: lit ? accent : '#242e42', radius: 0,
    });
    if (lit) {
        cmds.push({
            id: `${id}-hi`, kind: 'rect',
            x, y: y - Math.round(s * 0.5) + 3, w: Math.max(4, s - 6), h: 3, fill: '#ffffff', radius: 0,
        });
    }
}

/** Plaques already have black chrome — one Label is enough (9× outline killed FPS). */
function pushHudText(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    text: string,
    size: number,
    fill: string,
) {
    cmds.push({ id, kind: 'text', x, y, text, size, bold: true, fill });
}

function drawFeedback(cmds: DrawCommand[], f: Feedback, cameraY: number) {
    const t = f.life / f.maxLife;
    const rise = (1 - t) * (f.kind === 'damage' ? 36 : f.kind === 'gate' ? 28 : 20);
    const size = f.kind === 'damage' ? 22 : f.kind === 'gate' ? 28 : 24;
    const fill = f.kind === 'damage' ? '#ffe566'
        : f.good ? '#9dffb0' : '#ff8f8f';
    const rawX = laneToX(f.col);
    const estHalfW = Math.min(260, Math.round(f.text.length * size * 0.44) + 18);
    const x = Math.max(estHalfW, Math.min(W - estHalfW, rawX));
    const y = worldToScreenY(f.y, cameraY) - 28 - rise;
    const alpha = Math.min(1, t * 1.4);
    // Single shadow offset, not 8-way outline (Label storm).
    cmds.push({
        id: `fb-${f.id}-s`, kind: 'text',
        x: x + 2, y: y + 2, text: f.text, size, bold: true, fill: '#141414', alpha,
    });
    cmds.push({
        id: `fb-${f.id}`, kind: 'text',
        x, y, text: f.text, size, bold: true, fill, alpha,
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

    // Top-left: Cyberpunk Pixel-Art octagonal hero pod + stepped-pixel squad counter wing
    const avX = 48 + leftOff;
    const avY = 44 + topOff;
    const sqFx = model.squadDeltaFx;
    const sqActive = Boolean(sqFx && sqFx.timer > 0);
    const sqGain = Boolean(sqFx && sqFx.delta > 0);
    const sqT = sqFx ? Math.max(0, Math.min(1, sqFx.timer / Math.max(1e-4, sqFx.maxTimer))) : 0;
    const sqPop = sqActive ? Math.sin(Math.min(1, (1 - sqT) / 0.35) * Math.PI) : 0;
    const sqShakeX = sqActive && !sqGain ? Math.round(Math.sin(model.clock * 72) * 4 * sqT) : 0;
    const unitsRim = sqActive ? (sqGain ? '#64e3ad' : '#ff668c') : '#5ce6f0';
    const unitsTxtCol = sqActive ? (sqGain ? '#b0ffcf' : '#ff8fab') : '#f5d882';

    if (sqActive) {
        const auraS = Math.round((68 + (1 - sqT) * 28) / 4) * 4;
        cmds.push({
            id: 'hudUnitsAura', kind: 'rect',
            x: avX + sqShakeX, y: avY,
            w: auraS, h: auraS,
            fill: unitsRim, alpha: sqT * 0.28, radius: 0,
        });
    }
    pushCyberPixelPlate(cmds, 'hudUnitsPill', {
        x: avX + 64 + sqShakeX,
        y: avY,
        w: 102,
        h: 40,
        fill: sqActive && !sqGain ? '#572838' : '#323338',
        rimTL: unitsRim,
        rimBR: '#f5d882',
        bezelColor: '#4a4c54',
        lipColor: '#202126',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
    });
    const ringS = Math.round(56 + sqPop * 8);
    pushCyberPixelOctagon(cmds, 'hudUnitsRing', {
        x: avX + sqShakeX,
        y: avY,
        w: ringS,
        h: ringS,
        fill: '#383a42',
        rim: unitsRim,
        rimBR: '#f5d882',
        hiColor: '#e8eaef',
        lipColor: '#202126',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
    });
    cmds.push({
        id: 'hudUnitsMark', kind: 'image',
        x: avX + sqShakeX, y: avY, w: Math.round(42 + sqPop * 6), h: Math.round(42 + sqPop * 6), asset: model.heroAsset || 'fish',
    });
    pushFloatText(cmds, 'hudUnitsText', avX + 68 + sqShakeX, avY, `×${model.unitCount}`, Math.round(26 + sqPop * 6), unitsTxtCol);
    if (sqActive && sqFx) {
        const deltaStr = sqFx.delta > 0 ? `+${sqFx.delta}` : `−${Math.abs(sqFx.delta)}`;
        const riseY = Math.round(avY + 24 - (1 - sqT) * 18);
        cmds.push({
            id: 'hudUnitsDeltaSh', kind: 'text',
            x: avX + 126 + 2, y: riseY + 2, text: deltaStr, size: 22, bold: true, fill: '#05070c', alpha: Math.min(1, sqT * 1.5),
        });
        cmds.push({
            id: 'hudUnitsDelta', kind: 'text',
            x: avX + 126, y: riseY, text: deltaStr, size: 22, bold: true,
            fill: sqGain ? '#5df5a8' : '#ff4d6d', alpha: Math.min(1, sqT * 1.5),
        });
    }

    // Top-center: Cyberpunk Pixel-Art bracketed stage header + neutral dark-gray scrim behind progress rail
    const stageCenterX = 392;
    cmds.push({
        id: 'hudTopRailScrim', kind: 'rect',
        x: stageCenterX, y: 48 + topOff, w: 376, h: 74,
        fill: '#242529', alpha: 0.62, radius: 0,
    });
    cmds.push({
        id: 'hudTitleRibbon', kind: 'rect',
        x: stageCenterX, y: 26 + topOff, w: 282, h: 24,
        fill: '#33343a', stroke: PX_OUTLINE, line: 3, radius: 0, alpha: 0.90,
    });
    cmds.push({ id: 'hudTitleL', kind: 'rect', x: stageCenterX - 140, y: 26 + topOff, w: 4, h: 24, fill: '#5ce6f0', radius: 0 });
    cmds.push({ id: 'hudTitleR', kind: 'rect', x: stageCenterX + 140, y: 26 + topOff, w: 4, h: 24, fill: '#f5d882', radius: 0 });
    pushFloatText(cmds, 'hudTitleText', stageCenterX, 26 + topOff, model.runMods.stageName || `第 ${model.stage || 1} 关 · 珊瑚隧道`, 15, '#ffffff');

    drawStationRail(cmds, model, topOff);

    // Compact floating Cyberpunk Pixel-Octagonal Leaderboard key tucked cleanly under avatar (hidden during tutorial)
    if (!model.tutorialMode) {
        const boardBtn = leaderboardButtonHit(undefined, undefined, safe);
        const boardHot = !!(hover && hover.x >= boardBtn.x0 && hover.x <= boardBtn.x1
            && hover.y >= boardBtn.y0 && hover.y <= boardBtn.y1);
        const bdSize = boardHot || boardOpen ? LB_UI.buttonW + 4 : LB_UI.buttonW;
        pushCyberPixelOctagon(cmds, 'hudBoardOrb', {
            x: boardBtn.cx,
            y: boardBtn.cy,
            w: bdSize,
            h: bdSize,
            fill: boardOpen ? '#344c54' : '#383a42',
            rim: boardHot || boardOpen ? '#5ce6f0' : '#f5d882',
            rimBR: boardHot || boardOpen ? '#f5d882' : '#989ba3',
            hiColor: '#fff6d6',
            lipColor: '#202126',
            lipHeight: 3,
            pixel: 3,
            steps: 2,
        });
        pushFloatText(cmds, 'hudBoardText', boardBtn.cx, boardBtn.cy, '榜', 18, boardHot || boardOpen ? '#5ce6f0' : '#f5d882');
    }

    if (inCombat && !boardOpen) {
        drawCombatUtilityIcons(cmds, hover, combatHud);
        if (!model.tutorialMode) {
            const spdMul = model.speedMultiplier;
            const spdColor = spdMul >= 1.5 ? '#ff668c' : spdMul >= 1.25 ? '#f5d882' : '#5ce6f0';
            cmds.push({
                id: 'hudSpeedPill', kind: 'rect',
                x: 124 + leftOff, y: 112 + topOff, w: 76, h: 24,
                fill: '#33343a', stroke: PX_OUTLINE, line: 3, radius: 0, alpha: 0.90,
            });
            cmds.push({
                id: 'hudSpeedBar', kind: 'rect',
                x: 88 + leftOff, y: 112 + topOff, w: 4, h: 24, fill: spdColor, radius: 0,
            });
            pushFloatText(cmds, 'hudSpeedText', 126 + leftOff, 112 + topOff, `×${spdMul.toFixed(1)}`, 14, spdColor);
        }

        if (model.feverActive || model.combo >= 3) {
            const comboText = model.feverActive
                ? `狂热射速 ${model.feverTimer.toFixed(1)}s`
                : `连击 ×${model.combo}`;
            const cbRim = model.feverActive ? '#f5d27a' : '#00f0ff';
            cmds.push({
                id: 'hudComboOl', kind: 'rect',
                x: stageCenterX, y: 106 + topOff, w: 184, h: 32,
                fill: PX_OUTLINE, alpha: 0.90, radius: 0,
            });
            cmds.push({
                id: 'hudComboPill', kind: 'rect',
                x: stageCenterX, y: 106 + topOff, w: 178, h: 26,
                fill: model.feverActive ? '#4a3108' : '#0b1524',
                stroke: cbRim,
                line: 2, radius: 0, alpha: 0.92,
            });
            pushFloatText(cmds, 'hudComboText', stageCenterX, 106 + topOff, comboText, 15, model.feverActive ? '#fff4cc' : '#00f0ff');
        }

        const alertText = model.tutorialMode ? null : combatAlertText(model);
        if (alertText) {
            cmds.push({
                id: 'hudAlertOl', kind: 'rect',
                x: stageCenterX, y: 142 + topOff, w: 222, h: 36,
                fill: PX_OUTLINE, alpha: 0.92, radius: 0,
            });
            cmds.push({
                id: 'hudAlertPill', kind: 'rect',
                x: stageCenterX, y: 142 + topOff, w: 216, h: 30,
                fill: '#4a0d20', stroke: '#ff2a6d', line: 3, radius: 0, alpha: 0.94,
            });
            pushFloatText(cmds, 'hudAlertText', stageCenterX, 142 + topOff, alertText, 17, '#ffffff');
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

/** Chunky Cyberpunk Pixel-Art electric-cyan & cyber-gold progress track. */
function drawStationRail(cmds: DrawCommand[], model: ZombieGateModel, topOff = 0) {
    const labels = ['起', '1', '2', '3', '终'];
    const y = 58 + topOff;
    const x0 = 224;
    const x1 = 560;
    const span = x1 - x0;
    const progress = Math.min(1, model.elapsed / Math.max(1, model.duration));
    const railSub: DrawCommand[] = [
        { id: 'hudRailOl', kind: 'rect', x: (x0 + x1) * 0.5, y, w: span + 6, h: 14, fill: PX_OUTLINE, radius: 0 },
        { id: 'hudRailBg', kind: 'rect', x: (x0 + x1) * 0.5, y, w: span, h: 8, fill: '#2c2d33', radius: 0 },
    ];
    if (progress > 0) {
        const fillW = Math.max(8, Math.round((span * progress) / 4) * 4);
        railSub.push(
            { id: 'hudRailFill', kind: 'rect', x: Math.round(x0 + fillW * 0.5), y, w: fillW, h: 6, fill: '#5ce6f0', radius: 0 },
            { id: 'hudRailHi', kind: 'rect', x: Math.round(x0 + fillW * 0.5), y: y - 2, w: fillW, h: 2, fill: '#e0fdff', radius: 0 },
        );
    }
    const cursor = progress * (labels.length - 1);
    for (let i = 0; i < labels.length; i++) {
        const x = Math.round(x0 + span * (i / (labels.length - 1)));
        const reached = cursor + 0.02 >= i;
        const current = Math.abs(cursor - i) < 0.55;
        const d = current ? 14 : 10;
        railSub.push(
            { id: `hudStopOl${i}`, kind: 'rect', x, y, w: d + 6, h: d + 6, fill: PX_OUTLINE, radius: 0 },
            { id: `hudStopRim${i}`, kind: 'rect', x, y, w: d + 2, h: d + 2, fill: current ? '#ffffff' : reached ? '#f5d27a' : '#35486b', radius: 0 },
            { id: `hudStop${i}`, kind: 'rect', x, y, w: d - 2, h: d - 2, fill: current ? '#f5d27a' : reached ? '#00f0ff' : '#121826', radius: 0 },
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
        pushFloatText(cmds, `hudStopText${i}`, x, y + 19, labels[i], 11, current ? '#f5d27a' : reached ? '#00f0ff' : '#7b8aa8');
    }
}

/** Bottom: Cyberpunk Pixel-Art weapon octagon + stepped wing (left) & 3 pixel-octagonal neon skill pads (right). */
function drawSkillBar(cmds: DrawCommand[], model: ZombieGateModel, hover: { x: number; y: number } | null) {
    const safe = getSafeAreaInsets();
    const y = H - safe.bottom - SKILL_BAR.bottomInset;
    const wpOrbX = 56 + safe.left;
    const weapon = model.weapon;
    const weaponTitle = model.weaponName ? weapon.name : (model.weaponTier === 0 ? '水炮枪' : weapon.name);
    const wpRim = model.weaponColor || '#00f0ff';
    const wpFx = model.weaponFx;
    const wpActive = Boolean(wpFx && wpFx.timer > 0);
    const wpT = wpFx ? Math.max(0, Math.min(1, wpFx.timer / Math.max(1e-4, wpFx.maxTimer))) : 0;
    const wpPop = wpActive ? Math.sin(Math.min(1, (1 - wpT) / 0.36) * Math.PI) : 0;

    if (wpActive) {
        const auraS = Math.round((84 + (1 - wpT) * 44) / 4) * 4;
        cmds.push({
            id: 'hudWeaponAura', kind: 'rect',
            x: wpOrbX, y,
            w: auraS, h: auraS,
            fill: wpRim, alpha: wpT * 0.36, radius: 0,
        });
        for (let r = 0; r < 6; r++) {
            const ang = model.clock * 4 + (r / 6) * Math.PI * 2;
            const rad = 42 + (1 - wpT) * 16;
            cmds.push({
                id: `hudWeaponRay${r}`, kind: 'rect',
                x: Math.round((wpOrbX + Math.cos(ang) * rad) / 4) * 4,
                y: Math.round((y + Math.sin(ang) * rad) / 4) * 4,
                w: 8, h: 8,
                fill: r % 2 === 0 ? '#ffe566' : wpRim, alpha: wpT * 0.9, radius: 0,
            });
        }
    }
    pushCyberPixelPlate(cmds, 'hudWeaponRibbon', {
        x: wpOrbX + 128,
        y,
        w: 196,
        h: 54,
        fill: wpActive ? '#464852' : '#323338',
        rimTL: wpActive ? '#ffe566' : '#5ce6f0',
        rimBR: '#f5d882',
        bezelColor: '#4a4c54',
        lipColor: '#202126',
        lipHeight: 4,
        pixel: 3,
        steps: 2,
    });
    const wpOrbS = Math.round(66 + wpPop * 12);
    pushCyberPixelOctagon(cmds, 'hudWeaponOrb', {
        x: wpOrbX,
        y,
        w: wpOrbS,
        h: wpOrbS,
        fill: '#383a42',
        rim: wpActive ? '#ffe566' : wpRim,
        rimBR: '#f5d882',
        hiColor: '#fff6d6',
        lipColor: '#202126',
        lipHeight: 4,
        pixel: 3,
        steps: 2,
    });
    if (model.weaponAsset) {
        cmds.push({
            id: 'hudWeaponArt', kind: 'image',
            x: wpOrbX, y, w: Math.round(46 + wpPop * 10), h: Math.round(46 + wpPop * 10), asset: model.weaponAsset,
        });
    }
    if (wpActive) {
        cmds.push({
            id: 'hudWeaponUpTag', kind: 'text',
            x: wpOrbX, y: Math.round(y - 44 - (1 - wpT) * 12),
            text: '▲ 进化! ▲', size: 15, bold: true, fill: '#ffe566', alpha: Math.min(1, wpT * 1.4),
        });
    }
    pushFloatText(cmds, 'hudWeaponName', wpOrbX + 128, y - 10, `${weaponTitle} LV.${model.weaponTier + 1}`, Math.round(16 + wpPop * 3), wpActive ? '#ffe566' : '#f5f8fc');
    pushFloatText(cmds, 'hudScoreText', wpOrbX + 128, y + 13, `得分 ${model.score} · 击破 ${model.kills}`, 12, '#8fd8e6');

    const totalSlots = model.skillCount;
    const cards: Array<{
        name: string;
        hotkey: string;
        ready: boolean;
        active: boolean;
        ratio: number;
        status: string;
        orbFill: string;
        orbDim: string;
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
            name: def.name,
            hotkey: String(i + 1),
            ready,
            active,
            ratio,
            status,
            orbFill: def.orbFill,
            orbDim: def.orbDim,
            orbHi: def.orbHi,
            edge: def.edge,
        });
    }

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const hit = skillButtonHit(i as 0 | 1 | 2, H, safe, totalSlots);
        const hot = !!(hover && hover.x >= hit.x0 && hover.x <= hit.x1 && hover.y >= hit.y0 && hover.y <= hit.y1);
        const lit = card.ready || card.active;
        const orbY = hit.cy - 6;
        const orbD = hot && lit ? 82 : 76;
        const ringCol = card.active ? '#ffffff' : lit ? card.edge : '#2c3954';
        const coreCol = lit ? card.orbFill : card.orbDim;

        pushCyberPixelOctagon(cmds, `hudSkillOrb${i}`, {
            x: hit.cx,
            y: orbY,
            w: orbD,
            h: orbD,
            fill: coreCol,
            rim: ringCol,
            hiColor: lit ? card.orbHi : '#2c3954',
            lipColor: '#050810',
            lipHeight: lit ? 4 : 2,
            pixel: 4,
            steps: 3,
            glowColor: lit ? card.edge : undefined,
            glowAlpha: card.active ? 0.30 : 0.16,
        });

        cmds.push({
            id: `hudSkillKeyBg${i}`, kind: 'rect',
            x: hit.cx - 28, y: orbY - 28, w: 22, h: 22,
            fill: '#2a2b30', stroke: ringCol, line: 2, alpha: 0.96, radius: 0,
        });
        cmds.push({
            id: `hudSkillKey${i}`, kind: 'text',
            x: hit.cx - 28, y: orbY - 28, text: card.hotkey, size: 11, bold: true,
            fill: lit ? card.orbHi : '#6d7c9c',
        });

        pushFloatText(cmds, `hudSkillText${i}`, hit.cx, orbY - 4, card.name, 15, lit ? '#ffffff' : '#93a3bf');
        pushFloatText(cmds, `hudSkillState${i}`, hit.cx, orbY + 17, card.status, 12, card.active ? '#fff4cc' : lit ? card.orbHi : '#6d7c9c');

        const barW = 72;
        const barY = hit.cy + 42;
        const ratio = Math.max(0, Math.min(1, card.ratio));
        const segs = 6;
        const gap = 2;
        const segW = Math.floor((barW - (segs + 1) * gap) / segs);
        const litSegs = Math.round(ratio * segs);
        const barSub: DrawCommand[] = [
            { id: `hudSkillBarOl${i}`, kind: 'rect', x: hit.cx, y: barY, w: barW + 4, h: 10, fill: PX_OUTLINE, radius: 0 },
            { id: `hudSkillBarBg${i}`, kind: 'rect', x: hit.cx, y: barY, w: barW, h: 6, fill: '#28292e', radius: 0 },
        ];
        const startX = Math.round(hit.cx - barW * 0.5 + gap + segW * 0.5);
        for (let s = 0; s < segs; s++) {
            barSub.push({
                id: `hudSkillBarS${i}-${s}`,
                kind: 'rect',
                x: startX + s * (segW + gap),
                y: barY,
                w: segW,
                h: 4,
                fill: s < litSegs ? (card.active ? '#ffffff' : card.edge) : '#42444c',
                radius: 0,
            });
        }
        cmds.push({
            id: `hudSkillBar${i}`,
            kind: 'graphicsBatch',
            fill: `skbar:${i}:${litSegs}:${card.active ? 1 : 0}:${barY}`,
            graphicsCommands: barSub,
        });
    }
}

const HUD_ICON_BATCH_CACHE = new Map<string, DrawCommand[]>();

/** Soul Knight utility glyph — chunky cells with black outline shell. */
function pushCombatHudIcon(
    cmds: DrawCommand[],
    id: string,
    kind: CombatHudIconKind,
    cx: number,
    cy: number,
    lit = false,
    cell = COMBAT_HUD_ICON_CELL,
) {
    const cacheKey = `${id}|${kind}|${lit ? 1 : 0}|${cx}|${cy}|${cell}`;
    let graphicsCommands = HUD_ICON_BATCH_CACHE.get(cacheKey);
    if (!graphicsCommands) {
        const grid = COMBAT_HUD_ICON_GRID;
        const ox = cx - (grid * cell) * 0.5 + cell * 0.5;
        const oy = cy - (grid * cell) * 0.5 + cell * 0.5;
        const body = lit ? '#7fd0e0' : '#fff6e8';
        const shell = '#141414';
        const pixels = combatHudIconPixels(kind);
        graphicsCommands = [];
        for (let i = 0; i < pixels.length; i++) {
            const p = pixels[i];
            graphicsCommands.push({
                id: `${id}-${i}`,
                kind: 'rect',
                x: ox + p.col * cell,
                y: oy + p.row * cell,
                w: cell,
                h: cell,
                fill: p.body ? body : shell,
                radius: 0,
            });
        }
        HUD_ICON_BATCH_CACHE.set(cacheKey, graphicsCommands);
    }
    // Stable id — glyph/lit encoded in first/last fills + length for signature.
    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `${kind}:${lit ? 'lit' : 'dim'}:${cell}`,
        graphicsCommands,
    });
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
    pushCyberPixelOctagon(cmds, 'hudControlOrb', {
        x: ctrl.cx,
        y: ctrl.cy,
        w: ctrlSize,
        h: ctrlSize,
        fill: ctrlOpen ? '#344c54' : '#383a42',
        rim: ctrlHot || ctrlOpen ? '#5ce6f0' : '#8a8d96',
        rimBR: ctrlHot || ctrlOpen ? '#f5d882' : '#686a73',
        hiColor: ctrlHot || ctrlOpen ? '#e0fdff' : '#d2d4db',
        lipColor: '#202126',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
    });
    pushCombatHudIcon(cmds, 'hudControlIcon', 'control', ctrl.cx, ctrl.cy, ctrlHot || ctrlOpen, 2.3);

    const pause = pauseIconHit();
    const pauseHot = !!(hover && hover.x >= pause.x0 && hover.x <= pause.x1
        && hover.y >= pause.y0 && hover.y <= pause.y1);
    const resume = combatHud.paused;
    const pauseSize = pauseHot || resume ? COMBAT_HUD.iconW + 4 : COMBAT_HUD.iconW;
    pushCyberPixelOctagon(cmds, 'hudPauseOrb', {
        x: pause.cx,
        y: pause.cy,
        w: pauseSize,
        h: pauseSize,
        fill: resume ? '#a1701e' : '#383a42',
        rim: pauseHot || resume ? '#f5d882' : '#5ce6f0',
        rimBR: pauseHot || resume ? '#5ce6f0' : '#f5d882',
        hiColor: '#fff6d6',
        lipColor: '#202126',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
    });
    pushCombatHudIcon(
        cmds, 'hudPauseIcon', resume ? 'resume' : 'pause',
        pause.cx, pause.cy, pauseHot || resume, 2.3,
    );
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
        x: W * 0.5, y: H * 0.5, w: W, h: H, fill: '#07090f', alpha: 0.76, radius: 0,
    });
    pushPixelPlaque(
        cmds, 'revivePanel', panel.cx, panel.cy, panel.w, panel.h,
        '#191d29', '#f5c451', '#ffe89c',
        { pixel: 4, lipHeight: 8, pixelDots: true },
    );
    pushShadowHudText(cmds, 'reviveTitle', panel.cx, panel.cy - 134, '⚠ 紧急空投 · 濒死复活', 30, '#ffd966');
    pushHudText(
        cmds,
        'reviveSub',
        panel.cx,
        panel.cy - 88,
        `已坚持 ${Math.floor(model.elapsed)}s / ${Math.round(model.duration)}s（完成进度 ${pct}%）`,
        17,
        '#9eeaf5',
    );
    cmds.push({
        id: 'revivePerkBg', kind: 'rect',
        x: panel.cx, y: panel.cy - 30, w: panel.w - 64, h: 64,
        fill: '#111622', stroke: '#35b8d4', line: 2, radius: 0,
    });
    pushShadowHudText(
        cmds,
        'revivePerkMain',
        panel.cx,
        panel.cy - 42,
        `空投 +${model.reviveTargetUnits} 鱼 · 3.2s 无敌护盾 · 清空贴脸敌群`,
        18,
        '#9dffb0',
    );
    pushHudText(
        cmds,
        'revivePerkSub',
        panel.cx,
        panel.cy - 14,
        '保住本局进度与首通核心（每局限用 1 次）',
        14,
        '#c7d2e4',
    );

    const wy = watchHot ? watch.cy - 1 : watch.cy;
    pushPixelPlaque(
        cmds, 'reviveWatchBtn', watch.cx, wy, watchHot ? watch.w + 4 : watch.w, watch.h,
        watchHot ? '#c2831a' : '#a86c10',
        watchHot ? '#fff3cc' : '#f5c451',
        '#fff3cc',
        { pixel: 4, lipHeight: 6, pixelDots: true },
    );
    pushShadowHudText(cmds, 'reviveWatchTxt', watch.cx, wy - 8, '▶ 观看视频 · 立即空投复活', 23, '#ffffff');
    pushHudText(cmds, 'reviveWatchSub', watch.cx, wy + 19, '满编重返战场 · 护盾反击', 13, '#fff3cc');

    const dy = declineHot ? decline.cy - 1 : decline.cy;
    pushPixelPlaque(
        cmds, 'reviveDeclineBtn', decline.cx, dy, decline.w, decline.h,
        declineHot ? '#31384a' : '#1e2433',
        declineHot ? '#9da8bf' : '#4a556e',
        '#8e9ec2',
        { pixel: 3, lipHeight: 4 },
    );
    pushHudText(cmds, 'reviveDeclineTxt', decline.cx, dy - 1, '放弃复活，直接结算', 16, declineHot ? '#ffffff' : '#aeb9cf');
}

function drawPauseOverlay(cmds: DrawCommand[]) {
    const cx = W / 2;
    const bannerY = Math.round(H * 0.42);
    const bw = COMBAT_HUD.pauseBannerW;
    const bh = COMBAT_HUD.pauseBannerH;

    cmds.push({
        id: 'pauseScrim', kind: 'rect',
        x: cx, y: H / 2, w: W, h: H, fill: '#080a0f', alpha: 0.70, radius: 0,
    });
    cmds.push({
        id: 'pauseVignetteTop', kind: 'rect',
        x: cx, y: Math.round(H * 0.12), w: W, h: Math.round(H * 0.28),
        fill: '#050609', alpha: 0.40, radius: 0,
    });
    cmds.push({
        id: 'pauseVignetteBot', kind: 'rect',
        x: cx, y: Math.round(H * 0.88), w: W, h: Math.round(H * 0.28),
        fill: '#050609', alpha: 0.44, radius: 0,
    });

    pushPixelPlaque(cmds, 'pauseBannerFrame', cx, bannerY, bw, bh, '#161b26', '#d9ab4c', '#f5d27a');
    cmds.push({
        id: 'pauseBanner', kind: 'image',
        x: cx, y: bannerY, w: bw - 18, h: bh - 18, asset: 'banner',
    });
    cmds.push({
        id: 'pauseFish', kind: 'image',
        x: cx - 168, y: bannerY + 28, w: 148, h: 148, asset: 'fish',
    });
    cmds.push({
        id: 'pauseSquirrel', kind: 'image',
        x: cx + 176, y: bannerY + 36, w: 132, h: 132, asset: 'squirrel',
    });
    pushCyberPixelOctagon(cmds, 'pauseClash', {
        x: cx + 8,
        y: bannerY + 8,
        w: 48,
        h: 48,
        fill: '#f5d27a',
        rim: '#00f0ff',
        hiColor: '#ffffff',
        pixel: 4,
        steps: 2,
    });
    cmds.push({
        id: 'pauseFrost', kind: 'rect',
        x: cx, y: bannerY, w: bw - 18, h: bh - 18, fill: '#4ce8e0', alpha: 0.12, radius: 0,
    });
    cmds.push({
        id: 'pauseFrostDark', kind: 'rect',
        x: cx, y: bannerY, w: bw - 18, h: bh - 18, fill: '#080a0f', alpha: 0.20, radius: 0,
    });
    for (let i = 0; i < 6; i++) {
        const bandY = bannerY - (bh - 18) * 0.5 + 24 + i * 52;
        cmds.push({
            id: `pauseScan${i}`, kind: 'rect',
            x: cx, y: bandY, w: bw - 28, h: 10, fill: '#ffffff', alpha: 0.05, radius: 0,
        });
    }
    pushCombatSoulFlames(cmds, 'pauseFl', cx, bannerY, bw, bh);

    pushPixelPlaque(cmds, 'pauseBadge', cx, bannerY + bh * 0.5 + 56, 320, 64, '#161b26', '#d9ab4c', '#f5d27a');
    pushHudText(cmds, 'pauseBadgeText', cx, bannerY + bh * 0.5 + 56, '激战暂停中', 28, '#f5d27a');
    cmds.push({
        id: 'pauseHint', kind: 'text',
        x: cx, y: bannerY + bh * 0.5 + 102,
        text: '点右上角 ▶ 继续', size: 16, bold: true, fill: '#9da8bf',
    });
}

function drawControlPopup(
    cmds: DrawCommand[],
    mode: ControlMode,
    hover: { x: number; y: number } | null,
) {
    const { x, y } = controlPopupCenter(H);
    cmds.push({
        id: 'ctrlScrim', kind: 'rect',
        x: W / 2, y: H / 2, w: W, h: H, fill: '#080a0f', alpha: 0.68, radius: 0,
    });
    pushPixelPlaque(cmds, 'ctrlPanel', x, y, COMBAT_HUD.popupW, COMBAT_HUD.popupH, '#161b26', '#d9ab4c', '#f5d27a');
    cmds.push({
        id: 'ctrlInner', kind: 'rect',
        x, y, w: COMBAT_HUD.popupW - 32, h: COMBAT_HUD.popupH - 32, fill: '#10131b', radius: 0,
    });
    pushCombatSoulFlames(cmds, 'ctrlFl', x, y, COMBAT_HUD.popupW, COMBAT_HUD.popupH);
    pushHudText(cmds, 'ctrlTitle', x, y + COMBAT_HUD.titleOffsetY, '操控方式', 30, '#f5d27a');
    cmds.push({
        id: 'ctrlSub', kind: 'text',
        x, y: y + COMBAT_HUD.subOffsetY,
        text: '选择局内换道方式', size: 17, bold: true, fill: '#9da8bf',
    });

    drawControlOption(cmds, 0, 'buttons', '按键操作', '右侧换道键 · 按住连跳一格', mode === 'buttons', hover);
    drawControlOption(cmds, 1, 'gesture', '手势操作', '拖动或点击左/中/右车道换道', mode === 'gesture', hover);

    const close = controlCloseHit(H);
    const closeHot = !!(hover && hover.x >= close.x0 && hover.x <= close.x1
        && hover.y >= close.y0 && hover.y <= close.y1);
    const closeDim = closeHot ? 44 : 40;
    pushPixelPlaque(
        cmds, 'ctrlClose', close.cx, closeHot ? close.cy - 1 : close.cy,
        closeDim, closeDim,
        closeHot ? '#6e162e' : '#151c2c',
        closeHot ? '#ff2a6d' : '#24c8d8',
        closeHot ? '#ff94b6' : '#00f0ff',
        { pixelDots: true, lipHeight: 4 },
    );
    pushShadowHudText(cmds, 'ctrlCloseText', close.cx, closeHot ? close.cy - 1 : close.cy, '✕', 20, closeHot ? '#ffffff' : '#f5d27a');
    cmds.push({
        id: 'ctrlMaskHint', kind: 'text',
        x, y: y + COMBAT_HUD.popupH * 0.5 - 30,
        text: '点击空白遮罩或右上角 ✕ 关闭', size: 13, bold: true, fill: '#5c6b88',
    });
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
        selected ? '#143f4d' : hot ? '#2a3247' : '#1e2433',
        selected ? '#f5d27a' : hot ? '#6ef2ec' : '#485473',
        selected ? '#fff3cc' : '#8595bd',
        { pixelDots: true, lipHeight: 6 },
    );
    cmds.push({
        id: `ctrlOptWell${index}`, kind: 'rect',
        x: hit.cx - COMBAT_HUD.optionW * 0.5 + 56, y: hit.cy,
        w: 72, h: 72, fill: '#0c0f16', radius: 0,
    });
    pushCombatHudIcon(
        cmds, `ctrlOptIcon${index}`, icon,
        hit.cx - COMBAT_HUD.optionW * 0.5 + 56, hit.cy,
        selected || hot, 2.5,
    );
    const textX = hit.cx + 28;
    pushHudText(cmds, `ctrlOptTitle${index}`, textX, hit.cy - 20, title, 22, selected ? '#f5d27a' : '#f5f7fa');
    cmds.push({
        id: `ctrlOptSub${index}`, kind: 'text',
        x: textX, y: hit.cy + 20, text: sub, size: 15, bold: true, fill: '#9da8bf',
    });
    if (selected) {
        pushHudText(cmds, `ctrlOptMark${index}`, hit.cx + COMBAT_HUD.optionW * 0.5 - 44, hit.cy, '✓', 28, '#f5d27a');
    }
}

/** Discrete ◀ ▶ translucent obsidian circular lane pads. */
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
    pushCyberPixelOctagon(cmds, `${id}Orb`, {
        x: cx,
        y: pressed ? cy + 2 : cy,
        w: d,
        h: d,
        fill: pressed ? '#344c54' : '#383a42',
        rim: lit ? '#5ce6f0' : '#8a8d96',
        rimBR: lit ? '#f5d882' : '#686a73',
        hiColor: lit ? '#e0fdff' : '#d2d4db',
        lipColor: '#202126',
        lipHeight: pressed ? 2 : 5,
        pixel: 4,
        steps: 3,
        glowColor: lit ? '#5ce6f0' : undefined,
        glowAlpha: 0.14,
    });
    pushFloatText(cmds, `${id}Glyph`, cx, (pressed ? cy + 2 : cy) - 8, label, 30, lit ? '#f5d27a' : '#f5f7fa');
    pushFloatText(cmds, `${id}Hint`, cx, (pressed ? cy + 2 : cy) + 22, id === 'moveL' ? '左道' : '右道', 13, '#9da8bf');
}

function drawPanel(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    hover: { x: number; y: number } | null,
) {
    const btn = startButtonHit();
    const panelY = Math.round(H * 0.594);
    pushPixelPlaque(cmds, 'panel', W / 2, panelY, 500, 210, '#161b26', '#d9ab4c', '#f5d27a');
    cmds.push({
        id: 'panelInner', kind: 'rect',
        x: W / 2, y: panelY, w: 470, h: 180, fill: '#10131b', radius: 0,
    });
    pushCombatSoulFlames(cmds, 'panelFl', W / 2, panelY, 500, 210);
    const title = model.phase === 'ready' ? '深海地铁 · 珊瑚隧道'
        : model.phase === 'won' ? '前线守住！' : '鱼群覆灭';
    const sub = model.phase === 'ready'
        ? '三车道 · 过门成长 · 自动射击'
        : `得分 ${model.score}  人数峰值 ${model.peakUnits}`;
    pushHudText(cmds, 'title', W / 2, panelY - 50, title, 34, '#f5d27a');
    cmds.push({ id: 'sub', kind: 'text', x: W / 2, y: panelY - 2, text: sub, size: 18, bold: true, fill: '#9da8bf' });

    const hot = !!(hover && hover.x >= btn.x0 && hover.x <= btn.x1 && hover.y >= btn.y0 && hover.y <= btn.y1);
    pushPixelPlaque(
        cmds, 'button', W / 2, btn.cy, 354, 80,
        hot ? '#cf972e' : '#b88422',
        '#f7d883',
        '#fff3cc',
        { pixelDots: true, lipHeight: 8 },
    );
    pushHudText(
        cmds,
        'buttonText',
        W / 2,
        btn.cy,
        model.phase === 'ready' ? '开始战斗' : model.phase === 'won' ? '再来一局' : '重新挑战',
        30,
        '#ffffff',
    );
}

function pushMiniTrophy(cmds: DrawCommand[], id: string, cx: number, cy: number, color: string) {
    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `trophy:${Math.round(cx)}:${Math.round(cy)}:${color}`,
        graphicsCommands: [
            { id: `${id}-cup`, kind: 'rect', x: cx, y: cy - 3, w: 12, h: 8, fill: color, radius: 0 },
            { id: `${id}-lh`, kind: 'rect', x: cx - 8, y: cy - 4, w: 3, h: 5, fill: color, radius: 0 },
            { id: `${id}-rh`, kind: 'rect', x: cx + 8, y: cy - 4, w: 3, h: 5, fill: color, radius: 0 },
            { id: `${id}-stem`, kind: 'rect', x: cx, y: cy + 3, w: 4, h: 4, fill: color, radius: 0 },
            { id: `${id}-base`, kind: 'rect', x: cx, y: cy + 6, w: 10, h: 3, fill: '#f0b238', radius: 0 },
        ],
    });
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
    cmds.push({ id: `${id}-sh`, kind: 'text', x: x + 2, y: y + 2, text, size, bold: true, fill: '#0a0714' });
    cmds.push({ id, kind: 'text', x, y, text, size, bold: true, fill });
}

function hitInBox(hover: { x: number; y: number } | null, box: { x0: number; x1: number; y0: number; y1: number }): boolean {
    return !!(hover && hover.x >= box.x0 && hover.x <= box.x1 && hover.y >= box.y0 && hover.y <= box.y1);
}

/** Friend board modal — heavy chunky dark-purple pixel dungeon popup with dual tabs, pagination, medals, and pixel-dot buttons. */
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
        x: W / 2, y: H / 2, w: W, h: H, fill: '#080a0f', alpha: 0.78, radius: 0,
    });
    pushPixelPlaque(cmds, 'lbPanel', x, y, LB_UI.panelW, LB_UI.panelH, '#161b26', '#d9ab4c', '#f5d27a', {
        pixel: 4,
        lipHeight: 10,
        lip: '#0a0c12',
    });
    cmds.push({
        id: 'lbInner', kind: 'rect',
        x, y: y - 3, w: LB_UI.panelW - 34, h: LB_UI.panelH - 42, fill: '#28292e', stroke: '#585a63', line: 2, radius: 0,
    });
    pushCombatSoulFlames(cmds, 'lbFl', x, y, LB_UI.panelW, LB_UI.panelH);

    // Header: twin pixel trophies + title + subtitle
    const titleY = y + LB_UI.titleOffsetY;
    pushMiniTrophy(cmds, 'lbTrophyL', x - 118, titleY, '#f5d27a');
    pushMiniTrophy(cmds, 'lbTrophyR', x + 118, titleY, '#f5d27a');
    pushShadowHudText(cmds, 'lbTitle', x, titleY, tab === 'daily' ? '每日积分榜' : '好友通关榜', 30, '#f5d27a');
    cmds.push({
        id: 'lbSub', kind: 'text',
        x, y: y + LB_UI.subOffsetY,
        text: tab === 'daily' ? `微信好友 · 今日积分 (${formatDailyDateLabel(dateKey)})` : '微信好友 · 最高通关数',
        size: 15, bold: true, fill: '#9da8bf',
    });

    // Dual-board Tabs (Gilded Obsidian buttons)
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
            active ? '#143f4d' : hot ? '#2a3247' : '#1e2433',
            active ? '#f5d27a' : hot ? '#4ce8e0' : '#485473',
            active ? '#fff3cc' : hot ? '#6ef2ec' : '#8595bd',
            { pixel: 4, pixelDots: true, lipHeight: active ? 7 : 5 },
        );
        if (active) {
            cmds.push({
                id: `lbTabBar-${item.id}`,
                kind: 'rect',
                x: box.cx,
                y: box.y1 - 8,
                w: box.w - 40,
                h: 3,
                fill: '#00f0ff',
                radius: 0,
            });
        }
        pushShadowHudText(cmds, `lbTabTxt-${item.id}`, box.cx, ty - 2, item.label, 18, active ? '#f5d27a' : '#c7d0e0');
    }

    // Column Header Strip
    const colY = y + LB_UI.colHeaderOffsetY;
    cmds.push({
        id: 'lbColBg', kind: 'rect',
        x, y: colY, w: LB_UI.viewportW, h: 26, fill: '#35363c', stroke: '#5c5e66', line: 1.5, radius: 0,
    });
    pushHudText(cmds, 'lbColRank', x - 208, colY, '名次', 13, '#b8bac2');
    pushHudText(cmds, 'lbColPlayer', x - 64, colY, '深海舰长', 13, '#b8bac2');
    pushHudText(cmds, 'lbColVal', x + 174, colY, tab === 'daily' ? '今日积分' : '最高通关', 13, '#b8bac2');

    // Viewport Frame
    const vp = leaderboardViewportRect(H);
    cmds.push({
        id: 'lbViewport', kind: 'rect',
        x: vp.cx, y: vp.cy, w: vp.w, h: vp.h, fill: '#26272c', stroke: '#5c5e66', line: 2, radius: 0,
    });

    if (useSubContext) {
        pushHudText(cmds, 'lbSubLoading', vp.cx, vp.cy, '正在同步微信好友榜...', 18, '#b8bac2');
    } else if (slice.rows.length === 0) {
        pushHudText(cmds, 'lbEmpty', vp.cx, vp.cy - 32, '暂无好友数据', 20, '#b8bac2');
    } else {
        slice.rows.forEach((row, index) => {
            const rank = slice.startRank + index;
            const ry = y + LB_UI.listStartOffsetY + index * LB_UI.rowGap;
            const rowFill = row.self ? '#344a52' : index % 2 === 0 ? '#323338' : '#2c2d32';
            const rowStroke = row.self ? '#5ce6f0' : '#4a4c54';
            cmds.push({
                id: `lbRow${index}-body`,
                kind: 'rect',
                x,
                y: ry,
                w: LB_UI.rowW,
                h: LB_UI.rowH,
                fill: rowFill,
                stroke: rowStroke,
                line: row.self ? 2 : 1,
                radius: 0,
            });

            const accentBar = row.self
                ? '#00f0ff'
                : rank === 1 ? '#f5d27a' : rank === 2 ? '#c7d6ec' : rank === 3 ? '#ff2a6d' : null;
            if (accentBar) {
                cmds.push({
                    id: `lbBar${index}`,
                    kind: 'rect',
                    x: x - LB_UI.rowW * 0.5 + 3,
                    y: ry,
                    w: 4,
                    h: LB_UI.rowH - 4,
                    fill: accentBar,
                    radius: 0,
                });
            }

            const badgeX = x - 208;
            if (rank <= 3) {
                const badgeFill = rank === 1 ? '#e6b85c' : rank === 2 ? '#c7d2e4' : '#cf854a';
                cmds.push({
                    id: `lbBadge${index}`, kind: 'rect',
                    x: badgeX, y: ry, w: 34, h: 26, fill: badgeFill, stroke: '#07080c', line: 2, radius: 0,
                });
                pushHudText(cmds, `lbRank${index}`, badgeX, ry, `${rank}`, 16, '#140f05');
            } else {
                pushHudText(cmds, `lbRank${index}`, badgeX, ry, `${rank}`, 16, row.self ? '#6ef2ec' : '#7b869e');
            }

            const avatarX = x - 160;
            cmds.push({
                id: `lbAv${index}`, kind: 'rect',
                x: avatarX, y: ry, w: 30, h: 30,
                fill: row.self ? '#184452' : '#1e2433',
                stroke: row.self ? '#4ce8e0' : '#3b445c',
                line: 1.5, radius: 0,
            });
            pushHudText(
                cmds,
                `lbAvCh${index}`,
                avatarX,
                ry,
                (row.name || '舰').slice(0, 1),
                15,
                row.self ? '#f5d27a' : '#c7d0e0',
            );

            pushHudText(
                cmds,
                `lbName${index}`,
                x - 56,
                ry,
                row.self && row.name !== '我' ? `${row.name} (我)` : row.name,
                17,
                row.self ? '#ffffff' : '#eef1f6',
            );

            pushHudText(
                cmds,
                `lbScore${index}`,
                x + 174,
                ry,
                formatLeaderboardMetric(row, tab),
                18,
                row.self || rank === 1 ? '#f5d27a' : '#6ef2ec',
            );
        });

        const divY = y + LB_UI.selfDividerOffsetY;
        cmds.push({
            id: 'lbSelfDiv', kind: 'rect',
            x, y: divY, w: LB_UI.selfCardW, h: 2, fill: '#2e3548', radius: 0,
        });
        const selfY = y + LB_UI.selfCardOffsetY;
        const summary = slice.selfSummary;
        const isFirst = summary.rank === 1;
        cmds.push({
            id: 'lbSelfCard-body',
            kind: 'rect',
            x,
            y: selfY,
            w: LB_UI.selfCardW,
            h: LB_UI.selfCardH,
            fill: '#132a36',
            stroke: isFirst ? '#e6b85c' : '#3cd6cf',
            line: 2,
            radius: 0,
        });
        cmds.push({
            id: 'lbSelfBar',
            kind: 'rect',
            x: x - LB_UI.selfCardW * 0.5 + 3,
            y: selfY,
            w: 4,
            h: LB_UI.selfCardH - 4,
            fill: isFirst ? '#f5d27a' : '#4ce8e0',
            radius: 0,
        });
        cmds.push({
            id: 'lbSelfRankBg', kind: 'rect',
            x: x - 202, y: selfY, w: 60, h: 32,
            fill: isFirst ? '#e6b85c' : '#0e1d26',
            stroke: isFirst ? '#07080c' : '#3cd6cf',
            line: 1.5, radius: 0,
        });
        pushHudText(
            cmds,
            'lbSelfRank',
            x - 202,
            selfY,
            summary.rank ? `#${summary.rank}` : '未上榜',
            summary.rank ? 17 : 13,
            isFirst ? '#140f05' : '#6ef2ec',
        );
        pushHudText(cmds, 'lbSelfTitle', x - 44, selfY - 11, '我的当前战绩', 15, '#ffffff');
        pushHudText(cmds, 'lbSelfHint', x - 44, selfY + 12, formatSelfHint(summary, tab), 13, '#6ef2ec');
        pushShadowHudText(cmds, 'lbSelfScore', x + 174, selfY, formatLeaderboardMetric(summary.row, tab), 20, '#f5d27a');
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
        !canPrev ? '#141822' : prevHot ? '#2a3247' : '#1e2433',
        !canPrev ? '#2a3040' : prevHot ? '#f5d27a' : '#525f80',
        !canPrev ? '#3d4559' : prevHot ? '#fff3cc' : '#8e9ec2',
        { pixel: 3, pixelDots: canPrev, lipHeight: canPrev ? 6 : 3 },
    );
    pushHudText(cmds, 'lbPrevText', prevBox.cx, (prevHot ? prevBox.cy - 1 : prevBox.cy) - 2, '◀ 上页', 15, canPrev ? '#f5f7fa' : '#58627a');

    cmds.push({
        id: 'lbPagePill', kind: 'rect',
        x, y: prevBox.cy, w: 144, h: 34, fill: '#121620', stroke: '#2e3548', line: 1.5, radius: 0,
    });
    pushHudText(
        cmds,
        'lbPageText',
        x,
        prevBox.cy,
        useSubContext ? `第 ${currentPage + 1} 页` : `${currentPage + 1} / ${totalPages} 页`,
        15,
        '#9da8bf',
    );

    pushPixelPlaque(
        cmds, 'lbNext', nextBox.cx, nextHot ? nextBox.cy - 1 : nextBox.cy, nextBox.w, nextBox.h,
        !canNext ? '#141822' : nextHot ? '#2a3247' : '#1e2433',
        !canNext ? '#2a3040' : nextHot ? '#f5d27a' : '#525f80',
        !canNext ? '#3d4559' : nextHot ? '#fff3cc' : '#8e9ec2',
        { pixel: 3, pixelDots: canNext, lipHeight: canNext ? 6 : 3 },
    );
    pushHudText(cmds, 'lbNextText', nextBox.cx, (nextHot ? nextBox.cy - 1 : nextBox.cy) - 2, '下页 ▶', 15, canNext ? '#f5f7fa' : '#58627a');

    // Top-Right `✕` Close Button anchored to upper-right corner of modal frame
    const close = leaderboardCloseHit(H);
    const hot = hitInBox(hover, close);
    const closeY = hot ? close.cy - 1 : close.cy;
    const closeDim = hot ? 44 : 40;
    pushPixelPlaque(
        cmds, 'lbClose', close.cx, closeY, closeDim, closeDim,
        hot ? '#6e162e' : '#151c2c',
        hot ? '#ff2a6d' : '#24c8d8',
        hot ? '#ff94b6' : '#00f0ff',
        { pixel: 3, pixelDots: true, lipHeight: 4 },
    );
    pushShadowHudText(cmds, 'lbCloseText', close.cx, closeY, '✕', 20, hot ? '#ffffff' : '#f5d27a');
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
