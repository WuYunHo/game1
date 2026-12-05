/** Canvas/Cocos-agnostic draw commands for the grid early-combat mode. */
import { BATTLE_CONFIG, resolveEnemyDef } from '../../core/ZombieGateConfig';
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

export type { LeaderboardRowView, LeaderboardTab, ControlMode, SafeAreaInsets };
export {
    leaderboardButtonHit, leaderboardCloseHit, leaderboardTabHit, leaderboardPagerHit,
    leaderboardViewportRect, hitMovePad, movePadHit,
    controlIconHit, pauseIconHit, controlOptionHit, controlCloseHit,
    getSafeAreaInsets, setSafeAreaInsets,
};

export type DrawCommand = {
    id: string;
    kind: 'rect' | 'ellipse' | 'text' | 'line' | 'image' | 'graphicsBatch';
    x?: number; y?: number; w?: number; h?: number;
    x2?: number; y2?: number;
    fill?: string; stroke?: string; line?: number;
    text?: string; size?: number; bold?: boolean;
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
let floorCacheCmds: DrawCommand[] = [];

function buildFloorTiles(floorSnap: number): DrawCommand[] {
    if (floorSnap === floorCacheSnap && floorCacheH === H && floorCacheCmds.length > 0) return floorCacheCmds;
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
            // Gilded Obsidian cool matte charcoal flagstones — quiet contrast so sprites & gold/cyan effects pop.
            const fill = isBorder
                ? (dark ? '#0b0e14' : '#0f131b')
                : (dark ? '#1c2230' : '#212838');
            pushFloor(`f-${row}-${col}`, colToX(col), y, tw, th, fill);
        }
    }
    const floorTiles: DrawCommand[] = [];
    for (const bucket of floorByFill.values()) floorTiles.push(...bucket);
    floorCacheSnap = floorSnap;
    floorCacheH = H;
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
) {
    const hw = SKILL_BAR.cardW * 0.5;
    const hh = SKILL_BAR.cardH * 0.5;
    // Shift left slightly only if right safe-area inset would clip the rightmost card.
    const maxRight = W - safe.right - 12;
    const rawRightEdge = SKILL_BAR.x0 + 2 * SKILL_BAR.stepX + hw;
    const rightOverflow = Math.max(0, rawRightEdge - maxRight);
    const cx = SKILL_BAR.x0 + index * SKILL_BAR.stepX - rightOverflow;
    const cy = playH - safe.bottom - SKILL_BAR.bottomInset;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy };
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
        // Floor = 1 Graphics node; rebuild only when floorSnap changes (cached).
        const floorSnap = Math.floor(cameraY);
        const scrollY = (cameraY - floorSnap) * ROW_PX;
        cmds.push({
            id: 'floor',
            kind: 'graphicsBatch',
            x: W / 2, y: H / 2, w: W, h: H,
            floorSnap,
            scrollY,
            graphicsCommands: buildFloorTiles(floorSnap),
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

        if (model.waveFxTimer > 0) {
            const waveCfg = BATTLE_CONFIG.skills.wave;
            const p = 1 - model.waveFxTimer / waveCfg.fxDuration;
            const waveY = worldToScreenY(model.playerY + p * waveCfg.range, cameraY);
            cmds.push({
                id: 'waveSweep', kind: 'rect',
                x: W * 0.5, y: waveY, w: W * 0.92, h: 26,
                fill: '#64f5ec', alpha: 0.72 * (1 - p * 0.6), radius: 0,
            });
        }

        drawSquad(cmds, model, cameraY);
        drawWorldParticles(cmds, model, cameraY);
        for (const f of model.feedback) drawFeedback(cmds, f, cameraY);
    }

    drawHud(cmds, model, hover, leaderboard.open, movePad, combatHud);

    if (model.feverActive && model.phase === 'playing') {
        const pulse = 0.16 + Math.abs(Math.sin(model.clock * 8)) * 0.16;
        cmds.push(
            { id: 'fever-edge-l', kind: 'rect', x: 7, y: H * 0.5, w: 14, h: H, fill: '#ffe566', alpha: pulse, radius: 0 },
            { id: 'fever-edge-r', kind: 'rect', x: W - 7, y: H * 0.5, w: 14, h: H, fill: '#ffe566', alpha: pulse, radius: 0 },
        );
    }

    if (model.impact > 0) {
        cmds.push({
            id: 'impact', kind: 'rect',
            x: W / 2, y: H / 2, w: W, h: H, fill: '#b42828', alpha: 0.18 * model.impact,
        });
    }

    if (combatHud.paused && (model.phase === 'playing' || model.phase === 'intro')) {
        drawPauseOverlay(cmds);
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

function drawSquad(cmds: DrawCommand[], model: ZombieGateModel, cameraY: number) {
    const x = laneToX(model.displayCol);
    const y = worldToScreenY(model.playerY, cameraY);
    const visual = Math.min(model.unitCount, 8);
    const weapon = model.weapon;
    const size = FISH_DRAW_PX;
    const stackX = Math.round(size * 0.38);
    const stackY = Math.round(size * 0.34);
    // Anchor foot + weapon pips under the whole formation, not under the leader alone.
    const stackBottom = squadLayoutBottom(visual, stackY);
    const footY = y + stackBottom + size * 0.42;
    const pipY = footY + 22;

    if (model.shieldTimer > 0) {
        cmds.push({
            id: 'squad-shield', kind: 'ellipse',
            x, y: y + stackBottom * 0.35, w: TILE_W * 1.85, h: size * 1.45,
            fill: '#64f5ec', alpha: 0.25, stroke: '#9dfffa', line: 3,
        });
    }

    const heroAsset = model.heroAsset || 'fish';
    for (let i = 0; i < visual; i++) {
        const { ox, oy } = squadOffset(i, stackX, stackY);
        cmds.push({
            id: `unit-${i}`, kind: 'image',
            x: Math.round(x + ox), y: Math.round(y + oy), w: size, h: size, asset: heroAsset,
        });
    }
    if (visual > 0 && model.weaponAsset) {
        cmds.push({
            id: 'unit-weapon-0', kind: 'image',
            x: Math.round(x + size * 0.42), y: Math.round(y + 2), w: 34, h: 34, asset: model.weaponAsset,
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
 * Emits horizontal scan-slices forming an asymmetric 45° Cyberpunk chamfered plate
 * (top-left and bottom-right corners clipped) inside a single batched Graphics call.
 */
function pushCombatCyberSlices(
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

/**
 * Cyberpunk × Gilded Obsidian asymmetric 45° chamfered plaque & button renderer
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
    const x0 = rx - rw * 0.5;
    const x1 = rx + rw * 0.5;
    const y0 = ry - rh * 0.5;
    const y1 = ry + rh * 0.5;
    const cut = Math.max(7, Math.min(18, Math.round(Math.min(rw, rh) * (isButton ? 0.22 : 0.08))));
    const lowFill = fill.toLowerCase();
    const isGoldCta = lowFill === '#b88422' || lowFill === '#cf972e';
    const isActiveTeal = lowFill === '#143f4d' || lowFill === '#0e2c3a';
    const isDisabled = lowFill === '#141822' || lowFill === '#121621';

    const rimTL = isDisabled
        ? '#242c3e'
        : isGoldCta
            ? '#f5d27a'
            : isActiveTeal || border.toLowerCase() === '#f5d27a' || border.toLowerCase() === '#d9ab4c'
                ? '#00f0ff'
                : border;
    const rimBR = isDisabled
        ? '#242c3e'
        : isGoldCta
            ? '#00f0ff'
            : isActiveTeal || border.toLowerCase() === '#f5d27a' || border.toLowerCase() === '#d9ab4c'
                ? '#f5d27a'
                : '#3f537a';

    const coreFill = isGoldCta
        ? (lowFill === '#cf972e' ? '#8f6416' : '#785212')
        : lowFill === '#161b26'
            ? '#0c101a'
            : lowFill === '#1e2433'
                ? '#121929'
                : lowFill === '#2a3247'
                    ? '#17263a'
                    : fill;
    const bezelCol = isDisabled ? '#181e2c' : isGoldCta ? '#3d2908' : '#102938';

    if (isButton && !isDisabled && (isGoldCta || isActiveTeal)) {
        cmds.push({
            id: `${id}-aura`,
            kind: 'rect',
            x: rx,
            y: ry + 1,
            w: rw + 8,
            h: rh + 6,
            fill: isGoldCta ? '#f5d27a' : '#00f0ff',
            alpha: 0.13,
            radius: 4,
        });
    }

    const sub: DrawCommand[] = [];
    if (!recessed) {
        pushCombatCyberSlices(sub, `${id}-sh`, rx + 1, ry + 4, rw + 2, rh, cut, '#04060a', 2);
    }
    pushCombatCyberSlices(sub, `${id}-bd`, rx, ry, rw, rh, cut, bezelCol, 1);
    pushCombatCyberSlices(sub, `${id}-in`, rx, ry, Math.max(8, rw - 4), Math.max(8, rh - 4), Math.max(4, cut - 2), coreFill, 1);

    if (!isDisabled && rh >= 32) {
        sub.push({
            id: `${id}-laser`,
            kind: 'rect',
            x: rx + cut * 0.35,
            y: y0 + 3,
            w: Math.max(20, rw - cut - 14),
            h: isButton ? 2.5 : 2,
            fill: isGoldCta ? (hi ?? '#fff4cc') : rimTL,
            radius: 0,
        });
    }
    if (!isDisabled && rw >= 60 && rh >= 36) {
        sub.push({
            id: `${id}-led`,
            kind: 'rect',
            x: x0 + 10,
            y: y1 - 9,
            w: 5,
            h: 5,
            fill: isGoldCta ? '#ff2a6d' : '#00f0ff',
            radius: 0,
        });
    }
    if (isButton && !isDisabled && rw >= 240 && rh >= 56) {
        const barY = y1 - 8;
        sub.push(
            { id: `${id}-tb0`, kind: 'rect', x: rx - 42, y: barY, w: 14, h: 3, fill: '#ff2a6d', radius: 0 },
            { id: `${id}-tb1`, kind: 'rect', x: rx + 2, y: barY, w: 58, h: 3, fill: '#00f0ff', radius: 0 },
            { id: `${id}-tb2`, kind: 'rect', x: rx + 46, y: barY, w: 18, h: 3, fill: '#f5d27a', radius: 0 },
        );
    }

    cmds.push({
        id: `${id}-body`,
        kind: 'graphicsBatch',
        fill: `cpx:${rx}:${ry}:${rw}:${rh}:${cut}:${coreFill}:${rimTL}:${rimBR}:${isButton ? 1 : 0}`,
        graphicsCommands: sub,
    });

    const lwMain = isButton ? 2 : 1.5;
    const lwDiag = isButton ? 2.5 : 2;
    cmds.push({ id: `${id}-e-tl`, kind: 'line', x: x0, y: y0 + cut, x2: x0 + cut, y2: y0, stroke: rimTL, line: lwDiag });
    cmds.push({ id: `${id}-e-t`, kind: 'line', x: x0 + cut, y: y0, x2: x1, y2: y0, stroke: rimTL, line: lwMain, alpha: 0.92 });
    cmds.push({ id: `${id}-e-l`, kind: 'line', x: x0, y: y0 + cut, x2: x0, y2: y1, stroke: rimTL, line: 1.5, alpha: 0.72 });
    cmds.push({ id: `${id}-e-r`, kind: 'line', x: x1, y: y0, x2: x1, y2: y1 - cut, stroke: rimBR, line: 1.5, alpha: 0.78 });
    cmds.push({ id: `${id}-e-br`, kind: 'line', x: x1, y: y1 - cut, x2: x1 - cut, y2: y1, stroke: rimBR, line: lwDiag });
    cmds.push({ id: `${id}-e-b`, kind: 'line', x: x0, y: y1, x2: x1 - cut, y2: y1, stroke: rimBR, line: lwMain, alpha: 0.88 });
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

/** Circular skill button: opaque only (alpha would split Graphics batches). */
function pushPixelRing(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    size: number,
    accent: string,
    lit: boolean,
) {
    cmds.push({
        id: `${id}-out`, kind: 'ellipse',
        x, y, w: size + 6, h: size + 6, fill: '#141414',
    });
    cmds.push({
        id: `${id}-disk`, kind: 'ellipse',
        x, y, w: size, h: size, fill: lit ? accent : '#3a3a3a',
    });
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
    const x = laneToX(f.col);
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

    // Top-left: Floating Cyberpunk circular hero orb + angled cyan/gold squad wing readout
    const avX = 48 + leftOff;
    const avY = 44 + topOff;
    cmds.push({
        id: 'hudUnitsPill', kind: 'rect',
        x: avX + 58, y: avY, w: 108, h: 38,
        fill: '#080c14', stroke: '#24304a', line: 1, radius: 0, alpha: 0.78,
    });
    cmds.push({ id: 'hudUnitsTop', kind: 'line', x: avX + 18, y: avY - 19, x2: avX + 112, y2: avY - 19, stroke: '#00f0ff', line: 1.5, alpha: 0.88 });
    cmds.push({ id: 'hudUnitsBR', kind: 'line', x: avX + 112, y: avY + 11, x2: avX + 104, y2: avY + 19, stroke: '#f5d27a', line: 2 });
    cmds.push({ id: 'hudUnitsBot', kind: 'line', x: avX + 18, y: avY + 19, x2: avX + 104, y2: avY + 19, stroke: '#f5d27a', line: 1.5, alpha: 0.82 });
    cmds.push({
        id: 'hudUnitsRing', kind: 'ellipse',
        x: avX, y: avY, w: 56, h: 56,
        fill: '#0c111d', stroke: '#00f0ff', line: 2.5, alpha: 0.94,
    });
    cmds.push({
        id: 'hudUnitsMark', kind: 'image',
        x: avX, y: avY, w: 42, h: 42, asset: model.heroAsset || 'fish',
    });
    pushFloatText(cmds, 'hudUnitsText', avX + 68, avY, `×${model.unitCount}`, 26, '#f5d27a');

    // Top-center: Open floating Cyberpunk bracketed stage title + razor-slim neon progress track
    const stageCenterX = 392;
    cmds.push({
        id: 'hudTitleRibbon', kind: 'rect',
        x: stageCenterX, y: 26 + topOff, w: 282, h: 24,
        fill: '#080c14', radius: 0, alpha: 0.62,
    });
    cmds.push({ id: 'hudTitleL', kind: 'line', x: stageCenterX - 141, y: 14 + topOff, x2: stageCenterX - 141, y2: 38 + topOff, stroke: '#00f0ff', line: 2 });
    cmds.push({ id: 'hudTitleR', kind: 'line', x: stageCenterX + 141, y: 14 + topOff, x2: stageCenterX + 141, y2: 38 + topOff, stroke: '#f5d27a', line: 2 });
    pushFloatText(cmds, 'hudTitleText', stageCenterX, 26 + topOff, model.runMods.stageName || `第 ${model.stage || 1} 关 · 珊瑚隧道`, 15, '#f5f8fc');

    drawStationRail(cmds, model, topOff);

    // Compact floating Cyberpunk Leaderboard orb tucked cleanly under avatar
    const boardBtn = leaderboardButtonHit(undefined, undefined, safe);
    const boardHot = !!(hover && hover.x >= boardBtn.x0 && hover.x <= boardBtn.x1
        && hover.y >= boardBtn.y0 && hover.y <= boardBtn.y1);
    const bdSize = boardHot || boardOpen ? LB_UI.buttonW + 4 : LB_UI.buttonW;
    cmds.push({
        id: 'hudBoardOrb', kind: 'ellipse',
        x: boardBtn.cx, y: boardBtn.cy, w: bdSize, h: bdSize,
        fill: boardOpen ? '#0e2c3a' : '#0b0f18',
        stroke: boardHot || boardOpen ? '#00f0ff' : '#f5d27a',
        line: 2,
        alpha: boardOpen || boardHot ? 0.94 : 0.78,
    });
    pushFloatText(cmds, 'hudBoardText', boardBtn.cx, boardBtn.cy, '榜', 18, boardHot || boardOpen ? '#00f0ff' : '#f5d27a');

    if (inCombat && !boardOpen) {
        drawCombatUtilityIcons(cmds, hover, combatHud);
        const spdMul = model.speedMultiplier;
        const spdColor = spdMul >= 1.5 ? '#ff2a6d' : spdMul >= 1.25 ? '#f5d27a' : '#00f0ff';
        cmds.push({
            id: 'hudSpeedPill', kind: 'rect',
            x: 124 + leftOff, y: 112 + topOff, w: 76, h: 24,
            fill: '#080c14', stroke: '#24304a', line: 1, radius: 0, alpha: 0.74,
        });
        cmds.push({
            id: 'hudSpeedBar', kind: 'rect',
            x: 88 + leftOff, y: 112 + topOff, w: 4, h: 22, fill: spdColor, radius: 0,
        });
        pushFloatText(cmds, 'hudSpeedText', 126 + leftOff, 112 + topOff, `×${spdMul.toFixed(1)}`, 14, spdColor);

        if (model.feverActive || model.combo >= 3) {
            const comboText = model.feverActive
                ? `狂热射速 ${model.feverTimer.toFixed(1)}s`
                : `连击 ×${model.combo}`;
            const cbRim = model.feverActive ? '#f5d27a' : '#00f0ff';
            cmds.push({
                id: 'hudComboPill', kind: 'rect',
                x: stageCenterX, y: 106 + topOff, w: 176, h: 26,
                fill: model.feverActive ? '#4a3108' : '#0b1524',
                stroke: cbRim,
                line: 1.5, radius: 0, alpha: 0.80,
            });
            pushFloatText(cmds, 'hudComboText', stageCenterX, 106 + topOff, comboText, 15, model.feverActive ? '#fff4cc' : '#00f0ff');
        }

        const alertText = combatAlertText(model);
        if (alertText) {
            cmds.push({
                id: 'hudAlertPill', kind: 'rect',
                x: stageCenterX, y: 142 + topOff, w: 214, h: 30,
                fill: '#4a0d20', stroke: '#ff2a6d', line: 2, radius: 0, alpha: 0.88,
            });
            pushFloatText(cmds, 'hudAlertText', stageCenterX, 142 + topOff, alertText, 17, '#ffffff');
        }
        drawSkillBar(cmds, model, hover);
    }

    const showPads = model.phase === 'playing'
        && !boardOpen
        && !combatHud.paused
        && !combatHud.controlPopupOpen
        && combatHud.controlMode === 'buttons';
    if (showPads) drawMovePad(cmds, hover, movePad);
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
    const fRatio = model.focusTimer > 0
        ? model.focusTimer / BATTLE_CONFIG.skills.focus.duration
        : model.focusCooldown > 0 ? 1 - model.focusCooldown / BATTLE_CONFIG.skills.focus.cooldown : 1;
    const sRatio = model.shieldTimer > 0
        ? model.shieldTimer / BATTLE_CONFIG.skills.shield.duration
        : model.shieldCooldown > 0 ? 1 - model.shieldCooldown / BATTLE_CONFIG.skills.shield.cooldown : 1;
    const wMax = Math.max(1, BATTLE_CONFIG.skills.wave.maxCharge);
    const fState = model.focusTimer > 0 ? `a${model.focusTimer.toFixed(1)}` : model.focusCooldown > 0 ? `c${Math.ceil(model.focusCooldown)}` : 'r';
    const sState = model.shieldTimer > 0 ? `a${model.shieldTimer.toFixed(1)}` : model.shieldCooldown > 0 ? `c${Math.ceil(model.shieldCooldown)}` : 'r';
    const feverKey = model.feverActive ? `f${model.feverTimer.toFixed(1)}` : model.combo >= 3 ? `c${model.combo}` : '';
    const alert = combatAlertText(model) ?? '';
    const safe = getSafeAreaInsets();
    return [
        playH, safe.top, safe.bottom, safe.left, safe.right,
        model.phase, model.stage, model.unitCount, model.weaponTier,
        model.score, model.kills, model.speedMultiplier.toFixed(1),
        railPx, feverKey, alert,
        fState, Math.round(Math.max(0, Math.min(1, fRatio)) * barW),
        sState, Math.round(Math.max(0, Math.min(1, sRatio)) * barW),
        Math.floor(model.waveCharge), model.waveFxTimer > 0 ? 1 : 0, Math.round(Math.min(1, model.waveCharge / wMax) * barW),
        movePad.left ? 1 : 0, movePad.right ? 1 : 0,
        combatHud.controlMode, combatHud.paused ? 1 : 0, combatHud.controlPopupOpen ? 1 : 0,
    ].join('|');
}

/** Razor-slim Cyberpunk electric-cyan & cyber-gold optical progress track. */
function drawStationRail(cmds: DrawCommand[], model: ZombieGateModel, topOff = 0) {
    const labels = ['起', '1', '2', '3', '终'];
    const y = 58 + topOff;
    const x0 = 224;
    const x1 = 560;
    const progress = Math.min(1, model.elapsed / Math.max(1, model.duration));
    cmds.push({
        id: 'hudRailBg', kind: 'rect',
        x: (x0 + x1) / 2, y, w: x1 - x0, h: 8,
        fill: '#080c14', stroke: '#24304a', line: 1, radius: 0, alpha: 0.84,
    });
    if (progress > 0) {
        const fillW = Math.max(8, Math.round((x1 - x0) * progress));
        cmds.push({
            id: 'hudRailFill', kind: 'rect',
            x: Math.round(x0 + fillW * 0.5), y, w: fillW, h: 4,
            fill: '#00f0ff', radius: 0,
        });
    }
    const cursor = progress * (labels.length - 1);
    for (let i = 0; i < labels.length; i++) {
        const x = x0 + (x1 - x0) * (i / (labels.length - 1));
        const reached = cursor + 0.02 >= i;
        const current = Math.abs(cursor - i) < 0.55;
        const d = current ? 14 : 10;
        cmds.push({
            id: `hudStop${i}`, kind: 'rect',
            x, y, w: d, h: d,
            fill: current ? '#f5d27a' : reached ? '#00f0ff' : '#121826',
            stroke: current ? '#ffffff' : reached ? '#f5d27a' : '#35486b',
            line: 1.5, radius: 0,
        });
        pushFloatText(cmds, `hudStopText${i}`, x, y + 18, labels[i], 11, current ? '#f5d27a' : reached ? '#00f0ff' : '#7b8aa8');
    }
}

/** Bottom: Floating Cyberpunk weapon orb + angled cyber-wing (left) & 3 floating neon circular skill orbs (right). */
function drawSkillBar(cmds: DrawCommand[], model: ZombieGateModel, hover: { x: number; y: number } | null) {
    const safe = getSafeAreaInsets();
    const y = H - safe.bottom - SKILL_BAR.bottomInset;
    const wpOrbX = 56 + safe.left;
    const weapon = model.weapon;
    const weaponTitle = model.weaponTier === 0 ? '水炮枪' : weapon.name;
    const wpRim = model.weaponColor || '#00f0ff';

    cmds.push({
        id: 'hudWeaponRibbon', kind: 'rect',
        x: wpOrbX + 124, y, w: 204, h: 54,
        fill: '#080c14', stroke: '#24304a', line: 1, radius: 0, alpha: 0.74,
    });
    cmds.push({ id: 'hudWeaponTop', kind: 'line', x: wpOrbX + 26, y: y - 27, x2: wpOrbX + 226, y2: y - 27, stroke: '#00f0ff', line: 1.5, alpha: 0.85 });
    cmds.push({ id: 'hudWeaponBR', kind: 'line', x: wpOrbX + 226, y: y + 16, x2: wpOrbX + 215, y2: y + 27, stroke: '#f5d27a', line: 2 });
    cmds.push({ id: 'hudWeaponBot', kind: 'line', x: wpOrbX + 26, y: y + 27, x2: wpOrbX + 215, y2: y + 27, stroke: '#f5d27a', line: 1.5, alpha: 0.75 });
    cmds.push({
        id: 'hudWeaponOrb', kind: 'ellipse',
        x: wpOrbX, y, w: 66, h: 66,
        fill: '#0c111d', stroke: wpRim, line: 2.5, alpha: 0.94,
    });
    if (model.weaponAsset) {
        cmds.push({
            id: 'hudWeaponArt', kind: 'image',
            x: wpOrbX, y, w: 46, h: 46, asset: model.weaponAsset,
        });
    }
    pushFloatText(cmds, 'hudWeaponName', wpOrbX + 128, y - 10, `${weaponTitle} LV.${model.weaponTier + 1}`, 16, '#f5f8fc');
    pushFloatText(cmds, 'hudScoreText', wpOrbX + 128, y + 13, `得分 ${model.score} · 击破 ${model.kills}`, 12, '#8fd8e6');

    const waveMax = BATTLE_CONFIG.skills.wave.maxCharge;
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
    }> = [
        {
            name: BATTLE_CONFIG.skills.focus.name,
            hotkey: '1',
            ready: model.canUseSkill('focus'),
            active: model.focusTimer > 0,
            ratio: model.focusTimer > 0
                ? model.focusTimer / BATTLE_CONFIG.skills.focus.duration
                : model.focusCooldown > 0
                    ? 1 - model.focusCooldown / BATTLE_CONFIG.skills.focus.cooldown
                    : 1,
            status: model.focusTimer > 0
                ? `${model.focusTimer.toFixed(1)}s`
                : model.focusCooldown > 0
                    ? `${Math.ceil(model.focusCooldown)}s`
                    : '就绪',
            orbFill: '#0b2b38',
            orbDim: '#0c101a',
            orbHi: '#9bfcff',
            edge: '#00f0ff',
        },
        {
            name: BATTLE_CONFIG.skills.shield.name,
            hotkey: '2',
            ready: model.canUseSkill('shield'),
            active: model.shieldTimer > 0,
            ratio: model.shieldTimer > 0
                ? model.shieldTimer / BATTLE_CONFIG.skills.shield.duration
                : model.shieldCooldown > 0
                    ? 1 - model.shieldCooldown / BATTLE_CONFIG.skills.shield.cooldown
                    : 1,
            status: model.shieldTimer > 0
                ? `${model.shieldTimer.toFixed(1)}s`
                : model.shieldCooldown > 0
                    ? `${Math.ceil(model.shieldCooldown)}s`
                    : '就绪',
            orbFill: '#420d22',
            orbDim: '#140f17',
            orbHi: '#ff9ec0',
            edge: '#ff2a6d',
        },
        {
            name: BATTLE_CONFIG.skills.wave.name,
            hotkey: '3',
            ready: model.canUseSkill('wave'),
            active: model.waveFxTimer > 0,
            ratio: Math.min(1, model.waveCharge / Math.max(1, waveMax)),
            status: model.canUseSkill('wave')
                ? '满能'
                : `${Math.floor(model.waveCharge)}/${waveMax}`,
            orbFill: '#4a3108',
            orbDim: '#12141c',
            orbHi: '#fff4cc',
            edge: '#f5d27a',
        },
    ];

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const hit = skillButtonHit(i as 0 | 1 | 2, H);
        const hot = !!(hover && hover.x >= hit.x0 && hover.x <= hit.x1 && hover.y >= hit.y0 && hover.y <= hit.y1);
        const lit = card.ready || card.active;
        const orbY = hit.cy - 6;
        const orbD = hot && lit ? 82 : 76;
        const ringCol = card.active ? '#ffffff' : lit ? card.edge : '#2c3954';
        const coreCol = lit ? card.orbFill : card.orbDim;

        if (lit) {
            cmds.push({
                id: `hudSkillGlow${i}`, kind: 'ellipse',
                x: hit.cx, y: orbY, w: orbD + 18, h: orbD + 18,
                fill: card.edge, alpha: card.active ? 0.34 : 0.16,
            });
        }
        cmds.push({
            id: `hudSkillOrb${i}`, kind: 'ellipse',
            x: hit.cx, y: orbY, w: orbD, h: orbD,
            fill: coreCol, stroke: ringCol, line: lit ? 2.5 : 1.5, alpha: lit ? 0.92 : 0.72,
        });
        cmds.push({
            id: `hudSkillShine${i}`, kind: 'rect',
            x: hit.cx, y: orbY - 22, w: 28, h: 2.5,
            fill: lit ? card.orbHi : '#2c3954', alpha: lit ? 0.85 : 0.35, radius: 0,
        });

        cmds.push({
            id: `hudSkillKeyBg${i}`, kind: 'rect',
            x: hit.cx - 28, y: orbY - 26, w: 20, h: 20,
            fill: '#06080e', stroke: ringCol, line: 1.5, alpha: 0.94, radius: 0,
        });
        cmds.push({
            id: `hudSkillKey${i}`, kind: 'text',
            x: hit.cx - 28, y: orbY - 26, text: card.hotkey, size: 11, bold: true,
            fill: lit ? card.orbHi : '#6d7c9c',
        });

        pushFloatText(cmds, `hudSkillText${i}`, hit.cx, orbY - 4, card.name, 15, lit ? '#ffffff' : '#93a3bf');
        pushFloatText(cmds, `hudSkillState${i}`, hit.cx, orbY + 17, card.status, 12, card.active ? '#fff4cc' : lit ? card.orbHi : '#6d7c9c');

        const barW = 68;
        const barY = hit.cy + 42;
        const ratio = Math.max(0, Math.min(1, card.ratio));
        cmds.push({
            id: `hudSkillBarBg${i}`, kind: 'rect',
            x: hit.cx, y: barY, w: barW, h: 5, fill: '#080c14', radius: 0, alpha: 0.86,
        });
        if (ratio > 0) {
            const fillW = Math.max(6, Math.round(barW * ratio));
            cmds.push({
                id: `hudSkillBarFill${i}`, kind: 'rect',
                x: Math.round(hit.cx - barW * 0.5 + fillW * 0.5), y: barY,
                w: fillW, h: 3,
                fill: card.active ? '#ffffff' : card.edge, radius: 0,
            });
        }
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
    cmds.push({
        id: 'hudControlOrb', kind: 'ellipse',
        x: ctrl.cx, y: ctrl.cy, w: ctrlSize, h: ctrlSize,
        fill: ctrlOpen ? '#0e2c3a' : '#0b0f18',
        stroke: ctrlHot || ctrlOpen ? '#00f0ff' : '#35486b',
        line: 2,
        alpha: ctrlOpen || ctrlHot ? 0.94 : 0.78,
    });
    pushCombatHudIcon(cmds, 'hudControlIcon', 'control', ctrl.cx, ctrl.cy, ctrlHot || ctrlOpen, 2.3);

    const pause = pauseIconHit();
    const pauseHot = !!(hover && hover.x >= pause.x0 && hover.x <= pause.x1
        && hover.y >= pause.y0 && hover.y <= pause.y1);
    const resume = combatHud.paused;
    const pauseSize = pauseHot || resume ? COMBAT_HUD.iconW + 4 : COMBAT_HUD.iconW;
    cmds.push({
        id: 'hudPauseOrb', kind: 'ellipse',
        x: pause.cx, y: pause.cy, w: pauseSize, h: pauseSize,
        fill: resume ? '#785212' : '#0b0f18',
        stroke: pauseHot || resume ? '#f5d27a' : '#00f0ff',
        line: 2,
        alpha: resume || pauseHot ? 0.94 : 0.78,
    });
    pushCombatHudIcon(
        cmds, 'hudPauseIcon', resume ? 'resume' : 'pause',
        pause.cx, pause.cy, pauseHot || resume, 2.3,
    );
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
    cmds.push({
        id: 'pauseClashOut', kind: 'ellipse',
        x: cx + 8, y: bannerY + 8, w: 56, h: 56, fill: '#07080c',
    });
    cmds.push({
        id: 'pauseClash', kind: 'ellipse',
        x: cx + 8, y: bannerY + 8, w: 44, h: 44, fill: '#f5d27a',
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
    drawControlOption(cmds, 1, 'gesture', '手势操作', '手指左右滑动 · 跟指换格', mode === 'gesture', hover);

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
    cmds.push({
        id: `${id}Orb`, kind: 'ellipse',
        x: cx, y: cy, w: d, h: d,
        fill: pressed ? '#0e2c3a' : '#0b0f18',
        stroke: lit ? '#00f0ff' : '#35486b',
        line: lit ? 2.5 : 1.5,
        alpha: lit ? 0.90 : 0.64,
    });
    pushFloatText(cmds, `${id}Glyph`, cx, cy - 8, label, 30, lit ? '#f5d27a' : '#f5f7fa');
    pushFloatText(cmds, `${id}Hint`, cx, cy + 22, id === 'moveL' ? '左道' : '右道', 13, '#9da8bf');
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
        x, y: y - 3, w: LB_UI.panelW - 34, h: LB_UI.panelH - 42, fill: '#080c14', stroke: '#1f2c45', line: 2, radius: 0,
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
        x, y: colY, w: LB_UI.viewportW, h: 26, fill: '#141822', stroke: '#2e3548', line: 1.5, radius: 0,
    });
    pushHudText(cmds, 'lbColRank', x - 208, colY, '名次', 13, '#7b869e');
    pushHudText(cmds, 'lbColPlayer', x - 64, colY, '深海舰长', 13, '#7b869e');
    pushHudText(cmds, 'lbColVal', x + 174, colY, tab === 'daily' ? '今日积分' : '最高通关', 13, '#7b869e');

    // Viewport Frame
    const vp = leaderboardViewportRect(H);
    cmds.push({
        id: 'lbViewport', kind: 'rect',
        x: vp.cx, y: vp.cy, w: vp.w, h: vp.h, fill: '#0b0e14', stroke: '#2e3548', line: 2, radius: 0,
    });

    if (useSubContext) {
        pushHudText(cmds, 'lbSubLoading', vp.cx, vp.cy, '正在同步微信好友榜...', 18, '#7b869e');
    } else if (slice.rows.length === 0) {
        pushHudText(cmds, 'lbEmpty', vp.cx, vp.cy - 32, '暂无好友数据', 20, '#7b869e');
    } else {
        slice.rows.forEach((row, index) => {
            const rank = slice.startRank + index;
            const ry = y + LB_UI.listStartOffsetY + index * LB_UI.rowGap;
            const rowFill = row.self ? '#0d2633' : index % 2 === 0 ? '#0e1422' : '#0a0f1a';
            const rowStroke = row.self ? '#00f0ff' : '#1f2b42';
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
