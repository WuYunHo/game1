/** Canvas/Cocos-agnostic draw commands for the grid early-combat mode. */
import { BATTLE_CONFIG, resolveEnemyDef } from '../../core/ZombieGateConfig';
import {
    ZombieGateModel, ZG_RULES, WEAPONS, evalShotPhase,
    type BurstPixel, type GateEntity, type EnemyEntity, type EnemyProjectile,
    type WeaponCrateEntity, type Feedback, type ShotEvent,
} from '../../core/ZombieGateModel';
import {
    formatClearedStagesLabel, LB_UI, leaderboardButtonHit, leaderboardCloseHit, leaderboardPanelCenter,
    type LeaderboardRowView,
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

export type { LeaderboardRowView, ControlMode, SafeAreaInsets };
export {
    leaderboardButtonHit, leaderboardCloseHit, hitMovePad, movePadHit,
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
            // Quiet stone — tiny contrast, no hard outline look.
            const fill = isBorder
                ? (dark ? '#121820' : '#151c24')
                : (dark ? '#3a4a56' : '#3e4e5a');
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
    x0: 292,
    stepX: 150,
    bottomInset: 118,
    cardW: 138,
    cardH: 136,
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
    if (leaderboard.open) drawLeaderboard(cmds, leaderboard.rows, hover);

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

/** Soul Knight UI: hard black outline plaque (no rounded app chrome). */
function pushPixelPlaque(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    hi = '#6a7a88',
) {
    cmds.push({
        id: `${id}-out`, kind: 'rect',
        x, y, w: w + 6, h: h + 6, fill: '#141414', radius: 0,
    });
    cmds.push({
        id: `${id}-body`, kind: 'rect',
        x, y, w, h, fill, radius: 0,
    });
    cmds.push({
        id: `${id}-hi`, kind: 'rect',
        x, y: y - h * 0.5 + 2, w: w - 4, h: 3, fill: hi, radius: 0,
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
    pushPixelPlaque(cmds, 'hudUnits', 96 + leftOff, 48 + topOff, 164, 68, '#16324a', '#e2b657');
    cmds.push({
        id: 'hudUnitsMark', kind: 'text',
        x: 52 + leftOff, y: 48 + topOff, text: '鱼', size: 22, bold: true, fill: '#7fd0ff',
    });
    pushHudText(cmds, 'hudUnitsLabel', 118 + leftOff, 34 + topOff, '鱼小队', 15, '#d6e8f4');
    pushHudText(cmds, 'hudUnitsText', 118 + leftOff, 60 + topOff, `${model.unitCount}`, 26, '#fff6e8');

    pushPixelPlaque(cmds, 'hudTitle', 372, 36 + topOff, 430, 48, '#10283c', '#e2b657');
    pushHudText(cmds, 'hudTitleText', 372, 36 + topOff, model.runMods.stageName || `第 ${model.stage || 1} 关 · 珊瑚隧道`, 16, '#fff6e8');

    drawStationRail(cmds, model, topOff);

    const boardBtn = leaderboardButtonHit(undefined, undefined, safe);
    const boardHot = !!(hover && hover.x >= boardBtn.x0 && hover.x <= boardBtn.x1
        && hover.y >= boardBtn.y0 && hover.y <= boardBtn.y1);
    pushPixelPlaque(
        cmds,
        'hudBoard',
        boardBtn.cx,
        boardBtn.cy,
        boardHot || boardOpen ? LB_UI.buttonW + 6 : LB_UI.buttonW,
        boardHot || boardOpen ? LB_UI.buttonH + 4 : LB_UI.buttonH,
        boardOpen ? '#2a7f94' : '#16324a',
        boardHot ? '#7fd0e0' : '#e2b657',
    );
    pushHudText(cmds, 'hudBoardText', boardBtn.cx, boardBtn.cy, '排行', 16, '#fff6e8');

    if (inCombat && !boardOpen) {
        drawCombatUtilityIcons(cmds, hover, combatHud);
        const spdMul = model.speedMultiplier;
        const spdColor = spdMul >= 1.5 ? '#ff9a4d' : spdMul >= 1.25 ? '#ffe566' : '#7fd0e0';
        pushPixelPlaque(cmds, 'hudSpeed', 88 + leftOff, 108 + topOff, 132, 34, '#10283c', spdColor);
        pushHudText(cmds, 'hudSpeedText', 88 + leftOff, 108 + topOff, `速度 ×${spdMul.toFixed(1)}`, 15, spdColor);

        if (model.feverActive || model.combo >= 3) {
            const comboText = model.feverActive
                ? `狂热射速 ${model.feverTimer.toFixed(1)}s`
                : `连击 ×${model.combo}`;
            pushPixelPlaque(
                cmds, 'hudCombo', 196 + leftOff, 150 + topOff, 224, 34,
                model.feverActive ? '#7a2f12' : '#16324a',
                model.feverActive ? '#ffe566' : '#7fd0e0',
            );
            pushHudText(cmds, 'hudComboText', 196 + leftOff, 150 + topOff, comboText, 16, '#fff6e8');
        }

        const alertText = combatAlertText(model);
        if (alertText) {
            pushPixelPlaque(cmds, 'hudAlert', 196 + leftOff, 196 + topOff, 248, 52, '#8e2430', '#ffd0a8');
            pushHudText(cmds, 'hudAlertText', 196 + leftOff, 196 + topOff, alertText, 20, '#fff6e8');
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

/** 起点 — 1 — 2 — 3 — 终点, filled by elapsed time. */
function drawStationRail(cmds: DrawCommand[], model: ZombieGateModel, topOff = 0) {
    const labels = ['起点', '1', '2', '3', '终点'];
    const y = 108 + topOff;
    const x0 = 188;
    const x1 = 548;
    const progress = Math.min(1, model.elapsed / Math.max(1, model.duration));
    cmds.push({ id: 'hudRailBg', kind: 'rect', x: (x0 + x1) / 2, y, w: x1 - x0, h: 8, fill: '#1a3044', radius: 0 });
    if (progress > 0) {
        const fillW = Math.max(6, Math.round((x1 - x0) * progress));
        cmds.push({
            id: 'hudRailFill', kind: 'rect',
            x: Math.round(x0 + fillW * 0.5), y, w: fillW, h: 8,
            fill: '#e2b657', radius: 0,
        });
    }
    const cursor = progress * (labels.length - 1);
    for (let i = 0; i < labels.length; i++) {
        const x = x0 + (x1 - x0) * (i / (labels.length - 1));
        const reached = cursor + 0.02 >= i;
        const current = Math.abs(cursor - i) < 0.55;
        pushPixelPlaque(
            cmds, `hudStop${i}`, x, y, current ? 58 : 46, current ? 40 : 32,
            reached ? '#c9842a' : '#16324a',
            current ? '#ffe566' : '#e2b657',
        );
        pushHudText(cmds, `hudStopText${i}`, x, y, labels[i], i === 0 || i === 4 ? 13 : 16, '#fff6e8');
    }
}

/** Bottom weapon card plus the three active skill plaques. */
function drawSkillBar(cmds: DrawCommand[], model: ZombieGateModel, hover: { x: number; y: number } | null) {
    const safe = getSafeAreaInsets();
    const y = H - safe.bottom - SKILL_BAR.bottomInset;
    const weaponX = Math.max(112, 88 + safe.left + 24);
    const weapon = model.weapon;
    const weaponTitle = model.weaponTier === 0 ? '水炮枪' : weapon.name;
    pushPixelPlaque(cmds, 'hudWeapon', weaponX, y, 176, 136, '#10283c', '#e2b657');
    cmds.push({
        id: 'hudWeaponTag', kind: 'text',
        x: weaponX, y: y - 42, text: '当前武器', size: 13, bold: true, fill: '#d6e8f4',
    });
    pushHudText(cmds, 'hudWeaponName', weaponX, y - 8, weaponTitle, 22, '#fff6e8');
    pushHudText(cmds, 'hudWeaponLv', weaponX, y + 24, `LV.${model.weaponTier + 1}`, 16, '#e2b657');
    cmds.push({
        id: 'hudScoreText', kind: 'text',
        x: weaponX, y: y + 48, text: `得分 ${model.score} · 击破 ${model.kills}`, size: 12, bold: true, fill: '#9ec0d4',
    });

    const waveMax = BATTLE_CONFIG.skills.wave.maxCharge;
    const cards: Array<{
        name: string;
        hotkey: string;
        ready: boolean;
        active: boolean;
        ratio: number;
        status: string;
        fill: string;
        dimFill: string;
        edge: string;
    }> = [
        {
            name: BATTLE_CONFIG.skills.focus.name,
            hotkey: '[1]',
            ready: model.canUseSkill('focus'),
            active: model.focusTimer > 0,
            ratio: model.focusTimer > 0
                ? model.focusTimer / BATTLE_CONFIG.skills.focus.duration
                : model.focusCooldown > 0
                    ? 1 - model.focusCooldown / BATTLE_CONFIG.skills.focus.cooldown
                    : 1,
            status: model.focusTimer > 0
                ? `爆发 ${model.focusTimer.toFixed(1)}s`
                : model.focusCooldown > 0
                    ? `冷却 ${Math.ceil(model.focusCooldown)}s`
                    : '就绪！',
            fill: '#14586a',
            dimFill: '#122934',
            edge: '#7fd0e0',
        },
        {
            name: BATTLE_CONFIG.skills.shield.name,
            hotkey: '[2]',
            ready: model.canUseSkill('shield'),
            active: model.shieldTimer > 0,
            ratio: model.shieldTimer > 0
                ? model.shieldTimer / BATTLE_CONFIG.skills.shield.duration
                : model.shieldCooldown > 0
                    ? 1 - model.shieldCooldown / BATTLE_CONFIG.skills.shield.cooldown
                    : 1,
            status: model.shieldTimer > 0
                ? `护盾 ${model.shieldTimer.toFixed(1)}s`
                : model.shieldCooldown > 0
                    ? `冷却 ${Math.ceil(model.shieldCooldown)}s`
                    : '就绪！',
            fill: '#7a2430',
            dimFill: '#2c181d',
            edge: '#ffb0b0',
        },
        {
            name: BATTLE_CONFIG.skills.wave.name,
            hotkey: '[3]',
            ready: model.canUseSkill('wave'),
            active: model.waveFxTimer > 0,
            ratio: Math.min(1, model.waveCharge / Math.max(1, waveMax)),
            status: model.canUseSkill('wave')
                ? '满能释放！'
                : `充能 ${Math.floor(model.waveCharge)}/${waveMax}`,
            fill: '#8a6230',
            dimFill: '#2c2418',
            edge: '#ffe566',
        },
    ];

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const hit = skillButtonHit(i as 0 | 1 | 2, H);
        const hot = !!(hover && hover.x >= hit.x0 && hover.x <= hit.x1 && hover.y >= hit.y0 && hover.y <= hit.y1);
        const lit = card.ready || card.active;
        const w = hot && lit ? SKILL_BAR.cardW + 4 : SKILL_BAR.cardW;
        const h = hot && lit ? SKILL_BAR.cardH + 4 : SKILL_BAR.cardH;
        pushPixelPlaque(
            cmds, `hudSkill${i}`, hit.cx, hit.cy, w, h,
            lit ? card.fill : card.dimFill,
            card.active ? '#ffffff' : lit ? card.edge : '#4c5a66',
        );
        cmds.push({
            id: `hudSkillKey${i}`, kind: 'text',
            x: hit.cx - 40, y: hit.cy - 44, text: card.hotkey, size: 12, bold: true,
            fill: lit ? card.edge : '#7d8a96',
        });
        pushHudText(cmds, `hudSkillState${i}`, hit.cx + 8, hit.cy - 22, card.status, 15, card.active ? '#ffe566' : lit ? '#fff6e8' : '#9aa8b4');
        pushHudText(cmds, `hudSkillText${i}`, hit.cx, hit.cy + 14, card.name, 18, lit ? '#fff6e8' : '#b2bec8');

        const barW = SKILL_BAR.cardW - 24;
        const ratio = Math.max(0, Math.min(1, card.ratio));
        cmds.push({
            id: `hudSkillBarBg${i}`, kind: 'rect',
            x: hit.cx, y: hit.cy + 44, w: barW, h: 8, fill: '#141414', radius: 0,
        });
        if (ratio > 0) {
            const fillW = Math.max(4, Math.round(barW * ratio));
            cmds.push({
                id: `hudSkillBarFill${i}`, kind: 'rect',
                x: Math.round(hit.cx - barW * 0.5 + fillW * 0.5), y: hit.cy + 44,
                w: fillW, h: 6,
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
    pushPixelPlaque(
        cmds, 'hudControl', ctrl.cx, ctrl.cy,
        ctrlHot || ctrlOpen ? COMBAT_HUD.iconW + 4 : COMBAT_HUD.iconW,
        ctrlHot || ctrlOpen ? COMBAT_HUD.iconH + 4 : COMBAT_HUD.iconH,
        ctrlOpen ? '#2a7f94' : '#2b3540',
        ctrlHot ? '#7fd0e0' : '#7a8894',
    );
    pushCombatHudIcon(cmds, 'hudControlIcon', 'control', ctrl.cx, ctrl.cy, ctrlHot || ctrlOpen);

    const pause = pauseIconHit();
    const pauseHot = !!(hover && hover.x >= pause.x0 && hover.x <= pause.x1
        && hover.y >= pause.y0 && hover.y <= pause.y1);
    const resume = combatHud.paused;
    pushPixelPlaque(
        cmds, 'hudPause', pause.cx, pause.cy,
        pauseHot || resume ? COMBAT_HUD.iconW + 4 : COMBAT_HUD.iconW,
        pauseHot || resume ? COMBAT_HUD.iconH + 4 : COMBAT_HUD.iconH,
        resume ? '#2a7f94' : '#2b3540',
        pauseHot ? '#7fd0e0' : '#7a8894',
    );
    pushCombatHudIcon(
        cmds, 'hudPauseIcon', resume ? 'resume' : 'pause',
        pause.cx, pause.cy, pauseHot || resume,
    );
}

function drawPauseOverlay(cmds: DrawCommand[]) {
    const cx = W / 2;
    const bannerY = Math.round(H * 0.42);
    const bw = COMBAT_HUD.pauseBannerW;
    const bh = COMBAT_HUD.pauseBannerH;

    // Dim the battlefield.
    cmds.push({
        id: 'pauseScrim', kind: 'rect',
        x: cx, y: H / 2, w: W, h: H, fill: '#0a1218', alpha: 0.62, radius: 0,
    });
    // Soft edge vignette for a frosted pause feel.
    cmds.push({
        id: 'pauseVignetteTop', kind: 'rect',
        x: cx, y: Math.round(H * 0.12), w: W, h: Math.round(H * 0.28),
        fill: '#071018', alpha: 0.35, radius: 0,
    });
    cmds.push({
        id: 'pauseVignetteBot', kind: 'rect',
        x: cx, y: Math.round(H * 0.88), w: W, h: Math.round(H * 0.28),
        fill: '#071018', alpha: 0.4, radius: 0,
    });

    // Battle poster — loading-banner (大肥鱼 vs 飞飞鼠, same likeness as in-game).
    pushPixelPlaque(cmds, 'pauseBannerFrame', cx, bannerY, bw, bh, '#1a242c', '#7a8894');
    cmds.push({
        id: 'pauseBanner', kind: 'image',
        x: cx, y: bannerY, w: bw - 18, h: bh - 18, asset: 'banner',
    });
    // In-game sprites over the poster (exact fish / squirrel frames).
    cmds.push({
        id: 'pauseFish', kind: 'image',
        x: cx - 168, y: bannerY + 28, w: 148, h: 148, asset: 'fish',
    });
    cmds.push({
        id: 'pauseSquirrel', kind: 'image',
        x: cx + 176, y: bannerY + 36, w: 132, h: 132, asset: 'squirrel',
    });
    // Impact spark between them — reads as 激战中.
    cmds.push({
        id: 'pauseClashOut', kind: 'ellipse',
        x: cx + 8, y: bannerY + 8, w: 56, h: 56, fill: '#141414',
    });
    cmds.push({
        id: 'pauseClash', kind: 'ellipse',
        x: cx + 8, y: bannerY + 8, w: 44, h: 44, fill: '#ffe566',
    });
    // Frost / soft blur stand-in over the whole poster.
    cmds.push({
        id: 'pauseFrost', kind: 'rect',
        x: cx, y: bannerY, w: bw - 18, h: bh - 18, fill: '#b8d4e0', alpha: 0.28, radius: 0,
    });
    cmds.push({
        id: 'pauseFrostDark', kind: 'rect',
        x: cx, y: bannerY, w: bw - 18, h: bh - 18, fill: '#0a1218', alpha: 0.16, radius: 0,
    });
    for (let i = 0; i < 6; i++) {
        const bandY = bannerY - (bh - 18) * 0.5 + 24 + i * 52;
        cmds.push({
            id: `pauseScan${i}`, kind: 'rect',
            x: cx, y: bandY, w: bw - 28, h: 10, fill: '#ffffff', alpha: 0.07, radius: 0,
        });
    }

    pushPixelPlaque(cmds, 'pauseBadge', cx, bannerY + bh * 0.5 + 56, 320, 64, '#1a242c', '#7a8894');
    pushHudText(cmds, 'pauseBadgeText', cx, bannerY + bh * 0.5 + 56, '激战暂停中', 28, '#fff6e8');
    cmds.push({
        id: 'pauseHint', kind: 'text',
        x: cx, y: bannerY + bh * 0.5 + 100,
        text: '点右上角 ▶ 继续', size: 16, bold: true, fill: '#8a9aa4',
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
        x: W / 2, y: H / 2, w: W, h: H, fill: '#0a1218', alpha: 0.58, radius: 0,
    });
    pushPixelPlaque(cmds, 'ctrlPanel', x, y, COMBAT_HUD.popupW, COMBAT_HUD.popupH, '#1a242c', '#6a7a88');
    cmds.push({
        id: 'ctrlInner', kind: 'rect',
        x, y, w: COMBAT_HUD.popupW - 32, h: COMBAT_HUD.popupH - 32, fill: '#121820', radius: 0,
    });
    pushHudText(cmds, 'ctrlTitle', x, y + COMBAT_HUD.titleOffsetY, '操控方式', 30, '#fff6e8');
    cmds.push({
        id: 'ctrlSub', kind: 'text',
        x, y: y + COMBAT_HUD.subOffsetY,
        text: '选择局内换道方式', size: 17, bold: true, fill: '#8a9aa4',
    });

    drawControlOption(cmds, 0, 'buttons', '按键操作', '右侧换道键 · 按住连跳一格', mode === 'buttons', hover);
    drawControlOption(cmds, 1, 'gesture', '手势操作', '手指左右滑动 · 跟指换格', mode === 'gesture', hover);

    const close = controlCloseHit(H);
    const closeHot = !!(hover && hover.x >= close.x0 && hover.x <= close.x1
        && hover.y >= close.y0 && hover.y <= close.y1);
    cmds.push({
        id: 'ctrlCloseOut', kind: 'rect',
        x: close.cx, y: close.cy, w: COMBAT_HUD.closeW + 8, h: COMBAT_HUD.closeH + 8, fill: '#141414', radius: 0,
    });
    cmds.push({
        id: 'ctrlClose', kind: 'rect',
        x: close.cx, y: close.cy,
        w: closeHot ? COMBAT_HUD.closeW + 4 : COMBAT_HUD.closeW,
        h: closeHot ? COMBAT_HUD.closeH + 4 : COMBAT_HUD.closeH,
        fill: closeHot ? '#3aa0b8' : '#2a7f94', radius: 0,
    });
    pushHudText(cmds, 'ctrlCloseText', close.cx, close.cy, '关闭', 24, '#ffffff');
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
        selected ? '#243840' : '#1c2830',
        hot || selected ? '#3aa0b8' : '#4a5a64',
    );
    // Left glyph well — keeps title/sub clear of the icon.
    cmds.push({
        id: `ctrlOptWell${index}`, kind: 'rect',
        x: hit.cx - COMBAT_HUD.optionW * 0.5 + 56, y: hit.cy,
        w: 72, h: 72, fill: '#0e161c', radius: 0,
    });
    pushCombatHudIcon(
        cmds, `ctrlOptIcon${index}`, icon,
        hit.cx - COMBAT_HUD.optionW * 0.5 + 56, hit.cy,
        selected || hot, 2.5,
    );
    // Labels are center-aligned — anchor in the free column right of the glyph well.
    const textX = hit.cx + 28;
    pushHudText(cmds, `ctrlOptTitle${index}`, textX, hit.cy - 20, title, 22, selected ? '#fff6e8' : '#d8e4ec');
    cmds.push({
        id: `ctrlOptSub${index}`, kind: 'text',
        x: textX, y: hit.cy + 20, text: sub, size: 15, bold: true, fill: '#8a9aa4',
    });
    if (selected) {
        pushHudText(cmds, `ctrlOptMark${index}`, hit.cx + COMBAT_HUD.optionW * 0.5 - 44, hit.cy, '✓', 28, '#7fd0e0');
    }
}

/** Discrete ◀ ▶ plaques — hold to repeat shiftLane via input flags. */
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
    const w = lit ? MOVE_PAD.buttonW + 6 : MOVE_PAD.buttonW;
    const h = lit ? MOVE_PAD.buttonH + 4 : MOVE_PAD.buttonH;
    pushPixelPlaque(cmds, id, cx, cy, w, h, pressed ? '#2a7f94' : '#2b3540', lit ? '#7fd0e0' : '#7a8894');
    pushHudText(cmds, `${id}Glyph`, cx, cy - 16, label, 32, '#fff6e8');
    cmds.push({
        id: `${id}Hint`, kind: 'text',
        x: cx, y: cy + 28, text: id === 'moveL' ? '换左道' : '换右道', size: 16, bold: true, fill: '#fff6e8',
    });
}

function drawPanel(
    cmds: DrawCommand[],
    model: ZombieGateModel,
    hover: { x: number; y: number } | null,
) {
    const btn = startButtonHit();
    const panelY = Math.round(H * 0.594);
    // Wooden / dungeon plaque frame (SK difficulty sign vibe).
    pushPixelPlaque(cmds, 'panel', W / 2, panelY, 500, 210, '#3a2a1c', '#8a6a48');
    cmds.push({
        id: 'panelInner', kind: 'rect',
        x: W / 2, y: panelY, w: 470, h: 180, fill: '#241810', radius: 0,
    });
    const title = model.phase === 'ready' ? '深海地铁 · 珊瑚隧道'
        : model.phase === 'won' ? '前线守住！' : '鱼群覆灭';
    const sub = model.phase === 'ready'
        ? '三车道 · 过门成长 · 自动射击'
        : `得分 ${model.score}  人数峰值 ${model.peakUnits}`;
    pushHudText(cmds, 'title', W / 2, panelY - 50, title, 34, '#fff6e8');
    cmds.push({ id: 'sub', kind: 'text', x: W / 2, y: panelY - 2, text: sub, size: 18, bold: true, fill: '#c8b090' });

    const hot = !!(hover && hover.x >= btn.x0 && hover.x <= btn.x1 && hover.y >= btn.y0 && hover.y <= btn.y1);
    const btnFill = hot ? '#3aa0b8' : '#2a7f94';
    // Chunky CTA with black outline (not rounded pill).
    cmds.push({
        id: 'buttonOut', kind: 'rect',
        x: W / 2, y: btn.cy, w: 366, h: 92, fill: '#141414', radius: 0,
    });
    cmds.push({
        id: 'button', kind: 'rect',
        x: W / 2, y: btn.cy, w: 354, h: 80, fill: btnFill, radius: 0,
    });
    cmds.push({
        id: 'buttonHi', kind: 'rect',
        x: W / 2, y: btn.cy - 34, w: 340, h: 4, fill: '#7fd0e0', radius: 0,
    });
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

/** Friend board modal — same SK plaque language as HUD / start panel. */
function drawLeaderboard(
    cmds: DrawCommand[],
    rows: LeaderboardRowView[],
    hover: { x: number; y: number } | null,
) {
    const { x, y } = leaderboardPanelCenter(H);
    cmds.push({
        id: 'lbScrim', kind: 'rect',
        x: W / 2, y: H / 2, w: W, h: H, fill: '#0a1218', alpha: 0.55, radius: 0,
    });
    pushPixelPlaque(cmds, 'lbPanel', x, y, LB_UI.panelW, LB_UI.panelH, '#1a242c', '#6a7a88');
    cmds.push({
        id: 'lbInner', kind: 'rect',
        x, y, w: LB_UI.panelW - 28, h: LB_UI.panelH - 28, fill: '#121820', radius: 0,
    });
    pushHudText(cmds, 'lbTitle', x, y + LB_UI.titleOffsetY, '好友通关榜', 30, '#fff6e8');
    cmds.push({
        id: 'lbSub', kind: 'text',
        x, y: y + LB_UI.titleOffsetY + 34, text: '微信好友 · 最高通关数', size: 16, bold: true, fill: '#8a9aa4',
    });

    const list = rows.slice(0, LB_UI.maxRows);
    if (list.length === 0) {
        pushHudText(cmds, 'lbEmpty', x, y, '暂无好友数据', 20, '#7a8894');
    } else {
        list.forEach((row, index) => {
            const ry = y + LB_UI.listStartOffsetY + index * LB_UI.rowGap;
            const fill = row.self ? '#243840' : '#1c2830';
            const hi = row.self ? '#3aa0b8' : '#4a5a64';
            pushPixelPlaque(cmds, `lbRow${index}`, x, ry, LB_UI.rowW, LB_UI.rowH, fill, hi);
            pushHudText(
                cmds,
                `lbRank${index}`,
                x - 170,
                ry,
                `${index + 1}`,
                20,
                row.self ? '#7fd0e0' : '#c8d0d8',
            );
            pushHudText(
                cmds,
                `lbName${index}`,
                x - 40,
                ry,
                row.name,
                18,
                row.self ? '#fff6e8' : '#d8e4ec',
            );
            pushHudText(
                cmds,
                `lbScore${index}`,
                x + 150,
                ry,
                formatClearedStagesLabel(row),
                20,
                row.self ? '#ffe566' : '#fff6e8',
            );
        });
    }

    const close = leaderboardCloseHit(H);
    const hot = !!(hover && hover.x >= close.x0 && hover.x <= close.x1
        && hover.y >= close.y0 && hover.y <= close.y1);
    cmds.push({
        id: 'lbCloseOut', kind: 'rect',
        x: close.cx, y: close.cy, w: LB_UI.closeW + 8, h: LB_UI.closeH + 8, fill: '#141414', radius: 0,
    });
    cmds.push({
        id: 'lbClose', kind: 'rect',
        x: close.cx, y: close.cy, w: LB_UI.closeW, h: LB_UI.closeH, fill: hot ? '#3aa0b8' : '#2a7f94', radius: 0,
    });
    cmds.push({
        id: 'lbCloseHi', kind: 'rect',
        x: close.cx, y: close.cy - 30, w: LB_UI.closeW - 16, h: 4, fill: '#7fd0e0', radius: 0,
    });
    pushHudText(cmds, 'lbCloseText', close.cx, close.cy, '关闭', 26, '#ffffff');
}

/** Compose standalone friend-board overlay for out-of-match screens. */
export function composeLeaderboardOverlay(
    rows: LeaderboardRowView[],
    hover: { x: number; y: number } | null = null,
    playH = H,
): DrawCommand[] {
    setPlayHeight(playH);
    const cmds: DrawCommand[] = [];
    drawLeaderboard(cmds, rows, hover);
    return cmds;
}
