/**
 * In-combat left/right lane buttons (Soul Knight plaques, discrete shift).
 */
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';

export const MOVE_PAD = Object.freeze({
    buttonW: 92,
    buttonH: 92,
    /** Both circular lane pads float lightly on the right, clear above the skill orbs. */
    rightX: 650,
    /** 换左道, distance from the bottom. */
    topInset: 360,
    /** 换右道, distance from the bottom. */
    bottomInset: 244,
});

export function movePadCenters(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const cx = MOVE_PAD.rightX - safe.right;
    return {
        left: { cx, cy: playH - safe.bottom - MOVE_PAD.topInset },
        right: { cx, cy: playH - safe.bottom - MOVE_PAD.bottomInset },
    };
}

export function movePadHit(
    side: 'left' | 'right',
    playH: number,
    pad = 10,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const { left, right } = movePadCenters(playH, safe);
    const c = side === 'left' ? left : right;
    const hw = MOVE_PAD.buttonW * 0.5 + pad;
    const hh = MOVE_PAD.buttonH * 0.5 + pad;
    return {
        x0: c.cx - hw, x1: c.cx + hw,
        y0: c.cy - hh, y1: c.cy + hh,
        cx: c.cx, cy: c.cy,
    };
}

/** True if compose-space point sits on either lane button. */
export function hitMovePad(
    x: number,
    y: number,
    playH: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
): 'left' | 'right' | null {
    const L = movePadHit('left', playH, 10, safe);
    if (x >= L.x0 && x <= L.x1 && y >= L.y0 && y <= L.y1) return 'left';
    const R = movePadHit('right', playH, 10, safe);
    if (x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1) return 'right';
    return null;
}
