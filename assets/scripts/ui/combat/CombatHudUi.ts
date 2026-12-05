/**
 * In-combat utility plaques: control-mode switch + pause/resume.
 * Anchored on the top-right edge, offset by mobile safe-area insets.
 */
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';

export type ControlMode = 'buttons' | 'gesture';

export const DEFAULT_CONTROL_MODE: ControlMode = 'gesture';
export const CONTROL_MODE_KEY = 'deepsea_control_mode';

export type PixelQuality = '1' | '1/2' | '1/4';

export const PIXEL_QUALITIES: readonly PixelQuality[] = ['1', '1/2', '1/4'];
export const DEFAULT_PIXEL_QUALITY: PixelQuality = '1';
export const PIXEL_QUALITY_KEY = 'deepsea_pixel_quality';

export function normalizePixelQuality(raw: unknown): PixelQuality {
    if (raw === '1' || raw === '1/2' || raw === '1/4') return raw;
    return DEFAULT_PIXEL_QUALITY;
}

export function nextPixelQuality(current: PixelQuality): PixelQuality {
    const idx = PIXEL_QUALITIES.indexOf(current);
    return PIXEL_QUALITIES[(idx + 1) % PIXEL_QUALITIES.length];
}

export function pixelQualityScale(quality: PixelQuality): 1 | 2 | 4 {
    if (quality === '1/4') return 4;
    if (quality === '1/2') return 2;
    return 1;
}

export function pixelQualityLabel(quality: PixelQuality): string {
    if (quality === '1/4') return '1/4 分辨率';
    if (quality === '1/2') return '1/2 分辨率';
    return '1 分辨率';
}

export function controlModeLabel(mode: ControlMode): string {
    return mode === 'buttons' ? '按键操作' : '手势操作';
}

export const COMBAT_HUD = Object.freeze({
    /** Compact floating circular utility buttons (icon-only, airy). */
    iconW: 48,
    iconH: 48,
    /** Pause sits on the top-right, control mode neatly under it. */
    pauseX: 668,
    pauseY: 42,
    controlX: 668,
    controlY: 112,
    /** @deprecated Left column. Hits use pauseX / controlX. */
    leftSideX: 668,
    /** Control-mode modal — roomy so title / options / top-right close never collide. */
    popupW: 600,
    popupH: 432,
    optionW: 520,
    optionH: 108,
    /** Vertical centers relative to popup center. */
    titleOffsetY: -162,
    subOffsetY: -124,
    option0OffsetY: -30,
    option1OffsetY: 98,
    /** Top-right close button anchored inside the upper-right corner of the modal panel. */
    closeOffsetX: 270,
    closeOffsetY: -186,
    closeW: 44,
    closeH: 44,
    /** Pause battle poster (reuse loading-banner art). */
    pauseBannerW: 620,
    pauseBannerH: 348,
});

export function combatIconHit(cx: number, cy: number, pad = 10) {
    const hw = COMBAT_HUD.iconW * 0.5 + pad;
    const hh = COMBAT_HUD.iconH * 0.5 + pad;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy };
}

export function controlIconHit(safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    return combatIconHit(COMBAT_HUD.controlX - safe.right, COMBAT_HUD.controlY + safe.top);
}

export function pauseIconHit(safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    return combatIconHit(COMBAT_HUD.pauseX - safe.right, COMBAT_HUD.pauseY + safe.top);
}

export function controlPopupCenter(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const safeH = Math.max(COMBAT_HUD.popupH + 24, playH - safe.top - safe.bottom);
    const minY = safe.top + Math.ceil(COMBAT_HUD.popupH * 0.5) + 12;
    const maxY = playH - safe.bottom - Math.ceil(COMBAT_HUD.popupH * 0.5) - 12;
    const rawY = Math.round(safe.top + safeH * 0.48);
    const y = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : Math.round(playH * 0.5);
    return { x: 360, y };
}

export function controlOptionHit(playH: number, index: 0 | 1, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const { x, y } = controlPopupCenter(playH, safe);
    const cy = y + (index === 0 ? COMBAT_HUD.option0OffsetY : COMBAT_HUD.option1OffsetY);
    const hw = COMBAT_HUD.optionW * 0.5;
    const hh = COMBAT_HUD.optionH * 0.5;
    return { x0: x - hw, x1: x + hw, y0: cy - hh, y1: cy + hh, cx: x, cy };
}

export function controlPopupRect(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const { x, y } = controlPopupCenter(playH, safe);
    const hw = COMBAT_HUD.popupW * 0.5;
    const hh = COMBAT_HUD.popupH * 0.5;
    return { x0: x - hw, x1: x + hw, y0: y - hh, y1: y + hh, cx: x, cy: y, w: COMBAT_HUD.popupW, h: COMBAT_HUD.popupH };
}

export function controlCloseHit(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const { x, y } = controlPopupCenter(playH, safe);
    const cx = x + COMBAT_HUD.closeOffsetX;
    const cy = y + COMBAT_HUD.closeOffsetY;
    const hw = COMBAT_HUD.closeW * 0.5;
    const hh = COMBAT_HUD.closeH * 0.5;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy };
}
