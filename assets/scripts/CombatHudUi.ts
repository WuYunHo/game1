/**
 * In-combat utility plaques: control-mode switch + pause/resume.
 * Anchored on the left edge (`leftSide`), stacked vertically under the progress rail.
 */
export type ControlMode = 'buttons' | 'gesture';

export const CONTROL_MODE_KEY = 'deepsea_control_mode';

export const COMBAT_HUD = Object.freeze({
    /** Square Soul Knight utility plaques (icon, not text bar). */
    iconW: 56,
    iconH: 56,
    /** Left-edge column center X (mirrors TOP inset from the right). */
    leftSideX: 56,
    /** First utility icon Y (below progress rail). */
    controlY: 152,
    /** Second utility icon Y — stacked under control. */
    pauseY: 228,
    /** Control-mode modal — roomy so title / options / close never collide. */
    popupW: 620,
    popupH: 560,
    optionW: 540,
    optionH: 112,
    /** Vertical centers relative to popup center. */
    titleOffsetY: -214,
    subOffsetY: -172,
    option0OffsetY: -78,
    option1OffsetY: 54,
    closeOffsetY: 206,
    closeW: 300,
    closeH: 76,
    /** Pause battle poster (reuse loading-banner art). */
    pauseBannerW: 640,
    pauseBannerH: 360,
});

export function combatIconHit(cx: number, cy: number, pad = 10) {
    const hw = COMBAT_HUD.iconW * 0.5 + pad;
    const hh = COMBAT_HUD.iconH * 0.5 + pad;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy };
}

export function controlIconHit() {
    return combatIconHit(COMBAT_HUD.leftSideX, COMBAT_HUD.controlY);
}

export function pauseIconHit() {
    return combatIconHit(COMBAT_HUD.leftSideX, COMBAT_HUD.pauseY);
}

export function controlPopupCenter(playH: number) {
    return { x: 360, y: Math.round(playH * 0.48) };
}

export function controlOptionHit(playH: number, index: 0 | 1) {
    const { x, y } = controlPopupCenter(playH);
    const cy = y + (index === 0 ? COMBAT_HUD.option0OffsetY : COMBAT_HUD.option1OffsetY);
    const hw = COMBAT_HUD.optionW * 0.5;
    const hh = COMBAT_HUD.optionH * 0.5;
    return { x0: x - hw, x1: x + hw, y0: cy - hh, y1: cy + hh, cx: x, cy };
}

export function controlCloseHit(playH: number) {
    const { x, y } = controlPopupCenter(playH);
    const cy = y + COMBAT_HUD.closeOffsetY;
    const hw = COMBAT_HUD.closeW * 0.5;
    const hh = COMBAT_HUD.closeH * 0.5;
    return { x0: x - hw, x1: x + hw, y0: cy - hh, y1: cy + hh, cx: x, cy };
}
