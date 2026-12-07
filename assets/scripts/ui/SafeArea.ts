/**
 * Mobile safe-area insets in top-left Y-down compose coordinates (design width = 720).
 * Platform-agnostic so Cocos runtime, HTML5 preview, and Node unit tests share one contract.
 */
export type SafeAreaInsets = {
    top: number;
    bottom: number;
    left: number;
    right: number;
};

export type RectLike = {
    x: number;
    y: number;
    width: number;
    height: number;
};

export type WeChatWindowInfoLike = {
    screenWidth?: number;
    screenHeight?: number;
    windowWidth?: number;
    windowHeight?: number;
    statusBarHeight?: number;
    safeArea?: {
        top?: number;
        bottom?: number;
        left?: number;
        right?: number;
        width?: number;
        height?: number;
    };
};

export type WeChatMenuButtonLike = {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    width?: number;
    height?: number;
};

export type SafeAreaProbeInput = {
    playW?: number;
    playH: number;
    /** Cocos view.getVisibleSize() in design coordinates. */
    visibleSize?: { width: number; height: number } | null;
    /** Cocos sys.getSafeAreaRect(false) in bottom-left Y-up design coordinates. */
    cocosSafeRect?: RectLike | null;
    /** WeChat wx.getWindowInfo() / wx.getSystemInfoSync(). */
    wxWindowInfo?: WeChatWindowInfoLike | null;
    /** WeChat wx.getMenuButtonBoundingClientRect() (top-right capsule). */
    wxMenuButton?: WeChatMenuButtonLike | null;
    /** Optional CSS env(safe-area-inset-*) values in CSS pixels + viewport size. */
    cssInsets?: (Partial<SafeAreaInsets> & { viewportW?: number; viewportH?: number }) | null;
};

export const ZERO_SAFE_AREA: Readonly<SafeAreaInsets> = Object.freeze({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
});

const MAX_TOP_INSET = 220;
const MAX_BOTTOM_INSET = 140;
const MAX_SIDE_INSET = 48;
const MIN_USABLE_HEIGHT = 820;
const WECHAT_CAPSULE_PAD_PX = 6;

let currentInsets: Readonly<SafeAreaInsets> = ZERO_SAFE_AREA;

function clampNonNegInt(v: unknown, max: number): number {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return 0;
    return Math.min(max, Math.round(v));
}

/** Sanitize and clamp safe-area insets so UI never collapses on short viewports. */
export function normalizeSafeAreaInsets(
    insets?: Partial<SafeAreaInsets> | null,
    playH?: number,
): SafeAreaInsets {
    if (!insets) return { top: 0, bottom: 0, left: 0, right: 0 };
    let top = clampNonNegInt(insets.top, MAX_TOP_INSET);
    let bottom = clampNonNegInt(insets.bottom, MAX_BOTTOM_INSET);
    const left = clampNonNegInt(insets.left, MAX_SIDE_INSET);
    const right = clampNonNegInt(insets.right, MAX_SIDE_INSET);

    if (typeof playH === 'number' && Number.isFinite(playH) && playH > 0) {
        const maxVertical = Math.max(0, Math.round(playH) - MIN_USABLE_HEIGHT);
        if (top + bottom > maxVertical) {
            if (maxVertical <= 0) {
                top = 0;
                bottom = 0;
            } else {
                const ratio = maxVertical / (top + bottom);
                top = Math.floor(top * ratio);
                bottom = Math.max(0, maxVertical - top);
            }
        }
    }

    return { top, bottom, left, right };
}

export function getSafeAreaInsets(): Readonly<SafeAreaInsets> {
    return currentInsets;
}

export function resolveSafeArea(
    override?: Partial<SafeAreaInsets> | null,
    playH?: number,
): Readonly<SafeAreaInsets> {
    if (!override) return currentInsets;
    return normalizeSafeAreaInsets(override, playH);
}

export function setSafeAreaInsets(
    insets?: Partial<SafeAreaInsets> | null,
    playH?: number,
): Readonly<SafeAreaInsets> {
    const next = normalizeSafeAreaInsets(insets, playH);
    if (
        next.top === currentInsets.top
        && next.bottom === currentInsets.bottom
        && next.left === currentInsets.left
        && next.right === currentInsets.right
    ) {
        return currentInsets;
    }
    currentInsets = Object.freeze(next);
    return currentInsets;
}

/**
 * Combine Cocos safeAreaRect, WeChat safeArea + top-right capsule, and Web CSS env() insets
 * into unified top-left Y-down compose-space insets.
 */
export function computeMobileSafeAreaInsets(input: SafeAreaProbeInput): SafeAreaInsets {
    const playW = input.playW ?? 720;
    const playH = Math.max(960, Math.round(input.playH));
    let top = 0;
    let bottom = 0;
    let left = 0;
    let right = 0;

    // 1. WeChat Mini Game safeArea + top-right capsule button (authoritative when present)
    const wxInfo = input.wxWindowInfo;
    let hasAuthoritativeWxSafeArea = false;
    if (wxInfo) {
        // Prefer windowWidth/windowHeight (the actual game canvas viewport, matching Cocos screenAdapter.windowSize)
        // so Android system navigation bars (where screenHeight > windowHeight) do not create a phantom bottom inset.
        const sw = (typeof wxInfo.windowWidth === 'number' && wxInfo.windowWidth > 0)
            ? wxInfo.windowWidth
            : (typeof wxInfo.screenWidth === 'number' && wxInfo.screenWidth > 0 ? wxInfo.screenWidth : 0);
        const sh = (typeof wxInfo.windowHeight === 'number' && wxInfo.windowHeight > 0)
            ? wxInfo.windowHeight
            : (typeof wxInfo.screenHeight === 'number' && wxInfo.screenHeight > 0 ? wxInfo.screenHeight : 0);
        if (sw > 0 && sh > 0) {
            const scaleX = playW / sw;
            const scaleY = playH / sh;
            const sa = wxInfo.safeArea;
            const validWxSafeArea = Boolean(
                sa
                && typeof sa.bottom === 'number'
                && sa.bottom > 0
                && (sa.width == null || sa.width > 0)
                && (sa.height == null || sa.height > 0),
            );
            if (sa && validWxSafeArea) {
                hasAuthoritativeWxSafeArea = true;
                if (typeof sa.top === 'number') top = Math.max(top, Math.max(0, sa.top) * scaleY);
                if (typeof sa.bottom === 'number') bottom = Math.max(bottom, Math.max(0, sh - sa.bottom) * scaleY);
                if (typeof sa.left === 'number') left = Math.max(left, Math.max(0, sa.left) * scaleX);
                if (typeof sa.right === 'number') right = Math.max(right, Math.max(0, sw - sa.right) * scaleX);
            } else if (typeof wxInfo.statusBarHeight === 'number') {
                top = Math.max(top, Math.max(0, wxInfo.statusBarHeight) * scaleY);
            }
            const menu = input.wxMenuButton;
            if (menu && typeof menu.bottom === 'number' && menu.bottom > 0) {
                // Keep top-right buttons (pause, control, leaderboard, settings) clear of the WeChat capsule.
                top = Math.max(top, (menu.bottom + WECHAT_CAPSULE_PAD_PX) * scaleY);
            }
        }
    }

    // 2. Cocos sys.getSafeAreaRect(false) (bottom-left Y-up in visible design space).
    // Skipped when WeChat already provided a valid safeArea so stale or symmetric engine-plugin rects
    // never mirror the top notch onto the bottom edge.
    const vis = input.visibleSize;
    const rect = input.cocosSafeRect;
    if (!hasAuthoritativeWxSafeArea && vis && rect && vis.width > 0 && vis.height > 0 && rect.width > 0 && rect.height > 0) {
        const scaleX = playW / vis.width;
        const scaleY = playH / vis.height;
        const rLeft = Math.max(0, rect.x) * scaleX;
        const rBottom = Math.max(0, rect.y) * scaleY;
        const rRight = Math.max(0, vis.width - (rect.x + rect.width)) * scaleX;
        const rTop = Math.max(0, vis.height - (rect.y + rect.height)) * scaleY;
        top = Math.max(top, rTop);
        bottom = Math.max(bottom, rBottom);
        left = Math.max(left, rLeft);
        right = Math.max(right, rRight);
    }

    // 3. Mobile Web CSS env(safe-area-inset-*)
    const css = input.cssInsets;
    if (css) {
        const vw = css.viewportW ?? 0;
        const vh = css.viewportH ?? 0;
        const scaleX = vw > 0 ? playW / vw : 1;
        const scaleY = vh > 0 ? playH / vh : 1;
        if (typeof css.top === 'number') top = Math.max(top, css.top * scaleY);
        if (typeof css.bottom === 'number') bottom = Math.max(bottom, css.bottom * scaleY);
        if (typeof css.left === 'number') left = Math.max(left, css.left * scaleX);
        if (typeof css.right === 'number') right = Math.max(right, css.right * scaleX);
    }

    return normalizeSafeAreaInsets({ top, bottom, left, right }, playH);
}
