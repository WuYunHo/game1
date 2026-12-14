/**
 * Pure TypeScript procedural Pixel-Art UI Atlas ("My Heroes · Twilight Dungeon Pixel").
 * Generates crisp 9-slice panels, tactile rounded-pixel buttons, fantasy ribbon banners,
 * circular gemstone skill orbs, soft radial glow sprites, arcane floor rings,
 * 12 bespoke multi-color hero skill icons, and shaded multi-color system/currency icons.
 *
 * Zero Cocos imports so Node tests, Canvas preview, and Cocos Creator share exact bitmaps.
 */
import type { PixelBitmap, PixelPalette, Rgba } from '../render3d/CombatPixelArt';

export type UiSlice9 = readonly [number, number, number, number]; // [top, right, bottom, left]

export type UiSpriteAsset = {
    bitmap: PixelBitmap;
    /** Optional 9-slice border insets [top, right, bottom, left] in bitmap px. */
    slice9?: UiSlice9;
    /** True for smooth alpha gradients (radial glow); false for crisp NEAREST pixel art. */
    linear?: boolean;
};

export type UiArtKey =
    // 9-slice panels, buttons, ribbons & pills
    | 'ui-panel-modal'
    | 'ui-panel-modal-gold'
    | 'ui-panel-modal-awaken'
    | 'ui-panel-card'
    | 'ui-panel-card-good'
    | 'ui-panel-card-active'
    | 'ui-panel-readout'
    | 'ui-btn-cta'
    | 'ui-btn-cta-hot'
    | 'ui-btn-blue'
    | 'ui-btn-blue-hot'
    | 'ui-btn-active'
    | 'ui-btn-good'
    | 'ui-btn-bad'
    | 'ui-btn-awaken'
    | 'ui-btn-awaken-hot'
    | 'ui-btn-disabled'
    | 'ui-ribbon'
    | 'ui-ribbon-bad'
    | 'ui-pill'
    | 'ui-pill-gold'
    | 'ui-pill-cyan'
    // Circular gemstone orbs & soft radial fx
    | 'ui-orb-gold'
    | 'ui-orb-cyan'
    | 'ui-orb-good'
    | 'ui-orb-bad'
    | 'ui-orb-awaken'
    | 'ui-orb-neutral'
    | 'ui-orb-dim'
    | 'ui-orb-glass'
    | 'ui-glow-radial'
    | 'ui-floor-rune'
    // 12 bespoke hero skill icons
    | 'ui-skill-fish_tide'
    | 'ui-skill-axe_cleave'
    | 'ui-skill-axe_berserk'
    | 'ui-skill-dragon_reinforce'
    | 'ui-skill-dragon_breath'
    | 'ui-skill-dragon_domain'
    | 'ui-skill-book_rewrite'
    | 'ui-skill-book_frost'
    | 'ui-skill-book_beam'
    | 'ui-skill-cat_prism'
    | 'ui-skill-cat_phase'
    | 'ui-skill-cat_nova'
    // Multi-color shaded pixel system, currency & combat utility icons
    | 'ui-ico-rice'
    | 'ui-ico-visa'
    | 'ui-ico-trophy'
    | 'ui-ico-gear'
    | 'ui-ico-station'
    | 'ui-ico-hero'
    | 'ui-ico-talent'
    | 'ui-ico-armory'
    | 'ui-ico-map'
    | 'ui-ico-medal'
    | 'ui-ico-squad_start'
    | 'ui-ico-squad_cap'
    | 'ui-ico-firepower'
    | 'ui-ico-fire_rate'
    | 'ui-ico-fire_range'
    | 'ui-ico-rice_yield'
    | 'ui-ico-gun0'
    | 'ui-ico-gun1'
    | 'ui-ico-gun2'
    | 'ui-ico-lock'
    | 'ui-ico-skull'
    | 'ui-ico-blessing'
    | 'ui-ico-dice'
    | 'ui-ico-book'
    | 'ui-ico-check'
    | 'ui-ico-play'
    | 'ui-ico-debug'
    | 'ui-ico-pause'
    | 'ui-ico-resume'
    | 'ui-ico-control'
    | 'ui-ico-buttons'
    | 'ui-ico-gesture';

const TRANSPARENT: Rgba = [0, 0, 0, 0];

function hex(h: string, alpha = 255): Rgba {
    const clean = h.startsWith('#') ? h.slice(1) : h;
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
        alpha,
    ] as const;
}

function hash2(x: number, y: number): number {
    let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function makeBitmap(w: number, h: number, fn: (x: number, y: number) => Rgba): PixelBitmap {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const [r, g, b, a] = fn(x, y);
            const idx = (y * w + x) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = a;
        }
    }
    return { width: w, height: h, data };
}

function upscaleNearest(src: PixelBitmap, scale: number): PixelBitmap {
    if (scale <= 1) return src;
    const w = src.width * scale;
    const h = src.height * scale;
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        const sy = Math.floor(y / scale);
        for (let x = 0; x < w; x++) {
            const sx = Math.floor(x / scale);
            const sIdx = (sy * src.width + sx) * 4;
            const dIdx = (y * w + x) * 4;
            out[dIdx] = src.data[sIdx];
            out[dIdx + 1] = src.data[sIdx + 1];
            out[dIdx + 2] = src.data[sIdx + 2];
            out[dIdx + 3] = src.data[sIdx + 3];
        }
    }
    return { width: w, height: h, data: out };
}

/**
 * Rasterize a 16×16 (or arbitrary) multi-color ASCII pixel sprite and automatically
 * surround opaque pixels with a crisp 1px dark ink outline where empty cells touch body cells.
 */
function rasterizeOutlinedIcon(
    rows: readonly string[],
    palette: PixelPalette,
    outlineColor: Rgba = hex('#0b0814'),
    scale = 2,
): PixelBitmap {
    const h = rows.length;
    const w = rows[0]?.length ?? 0;
    const solid = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        const row = rows[y];
        for (let x = 0; x < w; x++) {
            const ch = row[x];
            if (ch !== '.' && ch !== ' ') solid[y * w + x] = 1;
        }
    }
    const base = makeBitmap(w, h, (x, y) => {
        const ch = rows[y][x];
        if (ch !== '.' && ch !== ' ') {
            return palette[ch] ?? TRANSPARENT;
        }
        // 4-neighbor + diagonal soft ink shell (skip far outer diagonals if orthogonal neighbors absent for sleek look)
        const up = y > 0 && solid[(y - 1) * w + x] === 1;
        const dn = y < h - 1 && solid[(y + 1) * w + x] === 1;
        const lt = x > 0 && solid[y * w + (x - 1)] === 1;
        const rt = x < w - 1 && solid[y * w + (x + 1)] === 1;
        if (up || dn || lt || rt) return outlineColor;
        return TRANSPARENT;
    });
    return upscaleNearest(base, scale);
}

/** Distance outside a rounded pixel rectangle (negative = inside). */
function roundedCornerCut(x: number, y: number, w: number, h: number, corner: number): number {
    const dx = Math.min(x, w - 1 - x);
    const dy = Math.min(y, h - 1 - y);
    if (dx >= corner || dy >= corner) return -1;
    const ox = corner - 1 - dx;
    const oy = corner - 1 - dy;
    return ox + oy - (corner - 1);
}

/**
 * Build a plump My Heroes-style rounded-pixel tactile 9-slice button (24×24 logical -> 48×48 px).
 * Features smooth 2px-step rounded silhouette, pure dark ink outline, glossy upper dome,
 * 3-band shaded body, corner specular glint, and tactile 3D pixel bottom lip.
 */
function buildTactileButton9Slice(cfg: {
    topFill: string;
    midFill: string;
    botFill: string;
    rim: string;
    hi: string;
    lip: string;
    lipDark: string;
    flat?: boolean;
}): UiSpriteAsset {
    const W = 24;
    const H = 24;
    const outline = hex('#0b0814');
    const rim = hex(cfg.rim);
    const hi = hex(cfg.hi);
    const topFill = hex(cfg.topFill);
    const midFill = hex(cfg.midFill);
    const botFill = hex(cfg.botFill);
    const lip = hex(cfg.lip);
    const lipDark = hex(cfg.lipDark);
    const lipRows = cfg.flat ? 1 : 3;

    const base = makeBitmap(W, H, (x, y) => {
        const cut = roundedCornerCut(x, y, W, H, 3);
        if (cut > 0) return TRANSPARENT;
        if (cut === 0 || x === 0 || x === W - 1 || y === 0 || y === H - 1) return outline;

        // Bottom 3D lip zone inside outline
        const lipTop = H - 1 - lipRows;
        if (y >= lipTop) {
            if (x === 1 || x === W - 2 || y === H - 2) return lipDark;
            return lip;
        }

        // Face border ring (1px inside outline above lip)
        const faceBot = lipTop - 1;
        const onTop = y === 1;
        const onBot = y === faceBot;
        const onSide = x === 1 || x === W - 2;
        const isInnerCorner = roundedCornerCut(x - 1, y - 1, W - 2, faceBot, 2) === 0;
        if (onTop) {
            return (x >= 3 && x <= W - 4) ? hi : rim;
        }
        if (onSide || onBot || isInnerCorner) {
            if (onBot) return lip;
            return rim;
        }

        // Specular gloss bar + cute top-left pixel sparkle glint
        if (y === 2) {
            if (x === 3 || x === 4) return hi;
            return topFill;
        }
        if (y === 3 && x === 2) return hi;

        // Soft 3-band vertical gradient across face for lush gemstone volume
        const faceH = Math.max(1, faceBot - 2);
        const v = (y - 2) / faceH;
        if (v < 0.34) return topFill;
        if (v < 0.74) return midFill;
        return botFill;
    });

    return {
        bitmap: upscaleNearest(base, 2),
        slice9: [14, 14, 16, 14],
    };
}

/**
 * Build an ornate My Heroes twilight dungeon 9-slice modal panel (32×32 logical -> 64×64 px)
 * with antique gold corner clasps, chiseled stone masonry texture, and deep inner shadow.
 */
function buildModalPanel9Slice(cfg: {
    rimOuter: string;
    rimHi: string;
    rimShade: string;
    clasp: string;
    bodyTop: string;
    bodyMid: string;
    bodyBot: string;
    innerShadow: string;
}): UiSpriteAsset {
    const W = 32;
    const H = 32;
    const outline = hex('#0b0814');
    const rimOuter = hex(cfg.rimOuter);
    const rimHi = hex(cfg.rimHi);
    const rimShade = hex(cfg.rimShade);
    const clasp = hex(cfg.clasp);
    const bodyTop = hex(cfg.bodyTop);
    const bodyMid = hex(cfg.bodyMid);
    const bodyBot = hex(cfg.bodyBot);
    const innerSh = hex(cfg.innerShadow);

    const base = makeBitmap(W, H, (x, y) => {
        const cut = roundedCornerCut(x, y, W, H, 3);
        if (cut > 0) return TRANSPARENT;
        if (cut === 0 || x === 0 || x === W - 1 || y === 0 || y === H - 1) return outline;

        // Ornate 2px metal/gold corner clasps (7px along corners)
        const dx = Math.min(x, W - 1 - x);
        const dy = Math.min(y, H - 1 - y);
        const inCornerClasp = (dx <= 6 && dy <= 2) || (dy <= 6 && dx <= 2);

        if (dx === 1 || dy === 1) {
            if (inCornerClasp) return dy === 1 && y < H / 2 ? rimHi : clasp;
            if (y === 1) return rimHi;
            if (y === H - 2) return rimShade;
            return rimOuter;
        }
        if (dx === 2 || dy === 2) {
            if (inCornerClasp && (dx === 2 && dy === 2)) return rimHi;
            if (inCornerClasp) return rimShade;
            return outline;
        }
        // Corner diagonal filigree jewel pixel inside frame
        if ((dx === 3 && dy === 3)) return clasp;
        if ((dx === 3 && dy === 4) || (dx === 4 && dy === 3)) return rimShade;

        // Subtle bottom lip shadow + inner top recess shadow
        if (y === 3) return innerSh;
        if (y === H - 4) return innerSh;

        // Subtle chiseled stone masonry variation in interior
        const v = (y - 3) / (H - 7);
        const n = hash2(Math.floor(x / 4), Math.floor(y / 4));
        if (v < 0.25) return n > 0.65 ? bodyMid : bodyTop;
        if (v < 0.78) return n > 0.72 ? bodyTop : bodyMid;
        return bodyBot;
    });

    return {
        bitmap: upscaleNearest(base, 2),
        slice9: [20, 20, 20, 20],
    };
}

/**
 * Build a sleek, airy dark-violet RPG card or recessed readout well (24×24 logical -> 48×48 px).
 */
function buildCard9Slice(cfg: {
    fillTop: string;
    fillBot: string;
    rim: string;
    hi: string;
    lip: string;
    recessed?: boolean;
}): UiSpriteAsset {
    const W = 24;
    const H = 24;
    const outline = hex('#0b0814');
    const rim = hex(cfg.rim);
    const hi = hex(cfg.hi);
    const fillTop = hex(cfg.fillTop);
    const fillBot = hex(cfg.fillBot);
    const lip = hex(cfg.lip);

    const base = makeBitmap(W, H, (x, y) => {
        const cut = roundedCornerCut(x, y, W, H, 3);
        if (cut > 0) return TRANSPARENT;
        if (cut === 0 || x === 0 || x === W - 1 || y === 0 || y === H - 1) return outline;

        if (!cfg.recessed && y >= H - 3) {
            return y === H - 2 ? outline : lip;
        }
        const botRimY = cfg.recessed ? H - 2 : H - 4;
        if (y === 1) return cfg.recessed ? lip : hi;
        if (y === botRimY) return cfg.recessed ? hi : lip;
        if (x === 1 || x === W - 2) return rim;

        if (cfg.recessed && y === 2) return lip;
        const v = (y - 2) / Math.max(1, botRimY - 2);
        return v < 0.45 ? fillTop : fillBot;
    });

    return {
        bitmap: upscaleNearest(base, 2),
        slice9: [12, 12, 14, 12],
    };
}

/**
 * Build a fantasy swallowtail scroll/ribbon header banner (48×16 logical -> 96×32 px).
 * Breaks rectangular box monotony for section titles, stage headers, and combat alerts.
 */
function buildRibbonBanner9Slice(cfg: {
    bodyTop: string;
    bodyBot: string;
    trim: string;
    trimHi: string;
    tailDark: string;
}): UiSpriteAsset {
    const W = 48;
    const H = 16;
    const outline = hex('#0b0814');
    const bodyTop = hex(cfg.bodyTop);
    const bodyBot = hex(cfg.bodyBot);
    const trim = hex(cfg.trim);
    const trimHi = hex(cfg.trimHi);
    const tailDark = hex(cfg.tailDark);

    const base = makeBitmap(W, H, (x, y) => {
        const dx = Math.min(x, W - 1 - x);
        const cy = Math.abs(y - (H - 1) * 0.5);

        // Swallowtail notch at far left/right tips (dx 0..5)
        if (dx < 6) {
            const notchNeed = Math.floor(cy * 0.9);
            if (dx < 4 - notchNeed) return TRANSPARENT;
            if (y === 0 || y === H - 1) return dx >= 2 ? outline : TRANSPARENT;
            if (dx === 4 - notchNeed) return outline;
            if (y === 1 || y === H - 2) return trim;
            return tailDark;
        }

        // Main arched ribbon body
        if (y === 0 || y === H - 1) return outline;
        if (y === 1) return trimHi;
        if (y === H - 2) return trim;
        if (dx === 6) return trim;
        return y < H * 0.48 ? bodyTop : bodyBot;
    });

    return {
        bitmap: upscaleNearest(base, 2),
        slice9: [8, 24, 8, 24],
    };
}

/**
 * Build a sleek rounded-pixel capsule pill (24×12 logical -> 48×24 px) for
 * currency pods, squad badges, progress bar tracks, and floating tags.
 */
function buildPill9Slice(cfg: {
    topFill: string;
    botFill: string;
    rim: string;
    hi: string;
    alpha?: number;
}): UiSpriteAsset {
    const W = 24;
    const H = 12;
    const a = cfg.alpha ?? 242;
    const outline = hex('#0b0814', Math.min(255, a + 13));
    const rim = hex(cfg.rim, a);
    const hi = hex(cfg.hi, a);
    const topFill = hex(cfg.topFill, a);
    const botFill = hex(cfg.botFill, a);

    const base = makeBitmap(W, H, (x, y) => {
        const cut = roundedCornerCut(x, y, W, H, 4);
        if (cut > 0) return TRANSPARENT;
        if (cut === 0 || x === 0 || x === W - 1 || y === 0 || y === H - 1) return outline;
        const innerCut = roundedCornerCut(x - 1, y - 1, W - 2, H - 2, 3);
        if (innerCut === 0 || x === 1 || x === W - 2 || y === 1 || y === H - 2) {
            return y <= 2 ? hi : rim;
        }
        return y < H * 0.5 ? topFill : botFill;
    });

    return {
        bitmap: upscaleNearest(base, 2),
        slice9: [8, 14, 8, 14],
    };
}

/**
 * Build a true circular pixel-art gemstone orb / medallion frame (32×32 logical -> 64×64 px)
 * with curved specular glass highlight, metallic circular bezel, and crisp dark ink outline.
 */
function buildCircularOrb(cfg: {
    rimHi: string;
    rimMid: string;
    rimDark: string;
    coreTop: string;
    coreMid: string;
    coreBot: string;
    alpha?: number;
}): UiSpriteAsset {
    const S = 32;
    const c = (S - 1) * 0.5;
    const a = cfg.alpha ?? 255;
    const outline = hex('#0b0814', Math.min(255, a + 20));
    const rimHi = hex(cfg.rimHi, a);
    const rimMid = hex(cfg.rimMid, a);
    const rimDark = hex(cfg.rimDark, a);
    const coreTop = hex(cfg.coreTop, a);
    const coreMid = hex(cfg.coreMid, a);
    const coreBot = hex(cfg.coreBot, a);
    const gloss = hex('#ffffff', Math.round(a * 0.52));

    const base = makeBitmap(S, S, (x, y) => {
        const dx = x - c;
        const dy = y - c;
        const r = Math.hypot(dx, dy);
        if (r > 15.3) return TRANSPARENT;
        // Outer crisp dark outline
        if (r > 14.1) return outline;
        // Metallic / gemstone circular bezel
        if (r > 12.1) {
            if (dy < -5.5 && dx < 6) return rimHi;
            if (dy > 6.5) return rimDark;
            return rimMid;
        }
        // Subtle inner rim dark lip
        if (r > 11.2) return outline;

        // Curved glass specular crescent in upper-left quadrant
        const gx = dx + 2.5;
        const gy = dy + 4.8;
        if (dy < -2 && r > 7.2 && r < 10.6 && gx * gx * 0.45 + gy * gy < 28) {
            return gloss;
        }

        // Smooth 3-tier vertical orb dome shading
        const v = (dy + 11.2) / 22.4;
        if (v < 0.36) return coreTop;
        if (v < 0.72) return coreMid;
        return coreBot;
    });

    return {
        bitmap: upscaleNearest(base, 2),
    };
}

/** Smooth pure-white dual-Gaussian radial glow (64×64 linear, tinted cleanly via Sprite.color / Canvas tint). */
function buildRadialGlow(): UiSpriteAsset {
    const bitmap = makeBitmap(64, 64, (x, y) => {
        const dx = (x - 31.5) / 30.5;
        const dy = (y - 31.5) / 30.5;
        const r2 = dx * dx + dy * dy;
        if (r2 >= 1) return TRANSPARENT;
        const edgeFade = 1 - r2;
        const core = Math.exp(-r2 * 5.2);
        const halo = Math.exp(-r2 * 2.1) * edgeFade;
        const intensity = Math.min(1, core * 0.55 + halo * 0.65);
        const a = Math.round(intensity * 230);
        return a > 1 ? ([255, 255, 255, a] as const) : TRANSPARENT;
    });
    return { bitmap, linear: true };
}

/** Elliptical pixel-art glowing magic pedestal rune ring (white-tinted to any hero/weapon accent). */
function buildFloorRuneRing(): UiSpriteAsset {
    const W = 64;
    const H = 28;
    const cx = (W - 1) * 0.5;
    const cy = (H - 1) * 0.5;
    const base = makeBitmap(W, H, (x, y) => {
        const nx = (x - cx) / 29.5;
        const ny = (y - cy) / 11.5;
        const r = Math.hypot(nx, ny);
        if (r > 1.0) return TRANSPARENT;
        // Soft inner magic aura disc
        if (r < 0.58) {
            const a = Math.round((1 - r / 0.58) * 65 + 22);
            return [255, 255, 255, a] as const;
        }
        // Inner rune ring
        if (r >= 0.62 && r <= 0.71) {
            const ang = Math.atan2(ny, nx);
            const dash = Math.sin(ang * 12) > -0.25;
            return dash ? ([255, 255, 255, 195] as const) : ([255, 255, 255, 55] as const);
        }
        // Outer crisp ring
        if (r >= 0.85 && r <= 0.96) {
            return [255, 255, 255, 235] as const;
        }
        return [255, 255, 255, 42] as const;
    });
    return { bitmap: upscaleNearest(base, 2) };
}

// ---------------------------------------------------------------------------
// 12 BESPOKE MULTI-COLOR 16×16 PIXEL-ART HERO SKILL ICONS (upscaled 2× -> 32×32)
// ---------------------------------------------------------------------------
function buildSkillIcons(): Record<
    | 'ui-skill-fish_tide'
    | 'ui-skill-axe_cleave'
    | 'ui-skill-axe_berserk'
    | 'ui-skill-dragon_reinforce'
    | 'ui-skill-dragon_breath'
    | 'ui-skill-dragon_domain'
    | 'ui-skill-book_rewrite'
    | 'ui-skill-book_frost'
    | 'ui-skill-book_beam'
    | 'ui-skill-cat_prism'
    | 'ui-skill-cat_phase'
    | 'ui-skill-cat_nova',
    UiSpriteAsset
> {
    return {
        // 1. 深海巨浪: crashing cyan-white ocean tidal wave crest
        'ui-skill-fish_tide': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......WWWWW....',
                '.....WWCCCCWW...',
                '....WCCWWWWCCW..',
                '...WCCW....WWW..',
                '..WCCW..WW......',
                '..WCBW.WCCW.....',
                '.WCCBW..WCCW....',
                '.WCBBDW..WW.....',
                '.WCBBDDW....WW..',
                '.WBBBBDDWW.WCCW.',
                '..WBBBBDDDDCCW..',
                '..WDDDDDDDDDW...',
                '...WWWWWWWWW....',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#7af7ff'),
                B: hex('#28a8e6'),
                D: hex('#165a9e'),
            }),
        },
        // 2. 裂地旋斧: gleaming golden battle axe mid-swing with crescent arc
        'ui-skill-axe_cleave': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.........WWWW...',
                '.......WWGGGGW..',
                '......WGGWWGGGW.',
                '.....WGGW..GGGW.',
                '....WGGW.RRGGW..',
                '....WGG.BRRGGW..',
                '.....WWBBRGGW...',
                '......BBRGGW....',
                '.....BBR.WW.....',
                '....BBR.........',
                '...BBR....WW....',
                '..BBR...WWGGW...',
                '..BB.....WWW....',
                '................',
                '................',
            ], {
                W: hex('#fff9d6'),
                G: hex('#ffd447'),
                R: hex('#d9791e'),
                B: hex('#7a4320'),
            }),
        },
        // 3. 战神霸体: blazing crimson-gold berserk war aura / flame shield
        'ui-skill-axe_berserk': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......RR.......',
                '......ROOR......',
                '....R.OYYO.R....',
                '...ROOYYYYOOR...',
                '..ROYYWWWWYYOR..',
                '..ROYWGGGGWYOR..',
                '..RRYGWWWWGYRR..',
                '..RRYGGRRGGYRR..',
                '...RRYGGGGYRR...',
                '...RROYYYYORR...',
                '....RROOOORR....',
                '.....RRDDRR.....',
                '......RRRR......',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe066'),
                G: hex('#ffb838'),
                O: hex('#ff683b'),
                R: hex('#e62e53'),
                D: hex('#8a1530'),
            }),
        },
        // 4. 龙群空降: emerald-gold soaring twin dragon wings
        'ui-skill-dragon_reinforce': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '.WW..........WW.',
                '.WLL........LLW.',
                '.WLLG..YY..GLLW.',
                '..WLGGYYYYGGLW..',
                '..WGGGWYYWGGGW..',
                '...WGGYYYYGGW...',
                '...WDDGYYGDDW...',
                '....WDDGGDDW....',
                '.....WDDDDW.....',
                '......WGGW......',
                '......WYYW......',
                '.......WW.......',
                '................',
                '................',
            ], {
                W: hex('#e6fff5'),
                L: hex('#7af5be'),
                G: hex('#28c47e'),
                D: hex('#16754e'),
                Y: hex('#ffe27a'),
            }),
        },
        // 5. 龙息横扫: magenta-amber roaring dragon breath fire wave
        'ui-skill-dragon_breath': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '..........PP....',
                '........PPMMP...',
                '......PPMWWMMP..',
                '....PPPOYYWWMP..',
                '...POOOYYYYWMP..',
                '..POYYWWWWYYMP..',
                '.PWWYYYYYYYYMP..',
                '..POYYWWWWYYMP..',
                '...POOOYYYYWMP..',
                '....PPPOYYWWMP..',
                '......PPMWWMMP..',
                '........PPMMP...',
                '..........PP....',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe066'),
                O: hex('#ff8c38'),
                M: hex('#ff59c7'),
                P: hex('#b442e8'),
            }),
        },
        // 6. 穹顶龙威: royal violet-gold imperial dragon crown & domain ring
        'ui-skill-dragon_domain': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......YY.......',
                '..YY..YWWY..YY..',
                '..YGY.YGGY.YGY..',
                '..YGGYYGGYYGGY..',
                '..YGGPWWWWPGGY..',
                '...YPPVVVVPPY...',
                '...YPVWWWWVPY...',
                '...YPVVVVVVPY...',
                '...YGGGGGGGGY...',
                '..PPYYYYYYYYPP..',
                '.PPV........VPP.',
                '..PPVVVVVVVVPP..',
                '....PPPPPPPP....',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe67a'),
                G: hex('#eba52a'),
                V: hex('#c79eff'),
                P: hex('#7e46cf'),
            }),
        },
        // 7. 法典改写: glowing amber-gold open grimoire with magic spark
        'ui-skill-book_rewrite': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......WW.......',
                '......WYYW......',
                '.......WW.......',
                '..GGGG....GGGG..',
                '.GWWWWG..GWWWWG.',
                '.GWCCWWGGWWCCWG.',
                '.GWWWWWWWWWWWWG.',
                '.GWOOOWGGWOOOWG.',
                '.GWWWWWWWWWWWWG.',
                '.GDDDDGYYGDDDDG.',
                '..BBBBGYYGBBBB..',
                '...BBBBBBBBBB...',
                '................',
                '................',
                '................',
            ], {
                W: hex('#fffaf0'),
                Y: hex('#ffe266'),
                G: hex('#f0a830'),
                O: hex('#d96828'),
                C: hex('#5ce6f0'),
                D: hex('#c7b899'),
                B: hex('#734124'),
            }),
        },
        // 8. 寒霜秘页: sparkling ice-cyan crystal snowflake star
        'ui-skill-book_frost': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......WW.......',
                '.....W.CC.W.....',
                '......WCCW......',
                '..W....CC....W..',
                '..CC..WBBW..CC..',
                '...CCWBWWBWCC...',
                '.WWCCBWWWWBCCWW.',
                '.WWCCBWWWWBCCWW.',
                '...CCWBWWBWCC...',
                '..CC..WBBW..CC..',
                '..W....CC....W..',
                '......WCCW......',
                '.....W.CC.W.....',
                '.......WW.......',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#8cf7ff'),
                B: hex('#34a8e8'),
            }),
        },
        // 9. 真理圣光: blazing golden heavenly sun-pillar beam
        'ui-skill-book_beam': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.....GGWWGG.....',
                '.....GYWWYG.....',
                '....GGYWWYGG....',
                '....GGYWWYGG....',
                '..GGGGYWWYGGGG..',
                '.GYYYYWWWWYYYYG.',
                '.GWWWWWWWWWWWWG.',
                '.GYYYYWWWWYYYYG.',
                '..GGGGYWWYGGGG..',
                '....GGYWWYGG....',
                '....GGYWWYGG....',
                '.....GYWWYG.....',
                '.....GGWWGG.....',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#fff08a'),
                G: hex('#f0a624'),
            }),
        },
        // 10. 双星超频: purple-cyan twin star prisms
        'ui-skill-cat_prism': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '....WW..........',
                '...WCCW.........',
                '..WCWWCW........',
                '.WWCWWCWW...PP..',
                '..WCWWCW...PWWP.',
                '...WCCW...PWWWWP',
                '....WW...PPWWWWP',
                '..........PWWWWP',
                '.....PP....PWWP.',
                '....PWWP....PP..',
                '...PWYYWP.......',
                '....PWWP........',
                '.....PP.........',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#66f5ff'),
                P: hex('#c77dff'),
                Y: hex('#ffe27a'),
            }),
        },
        // 11. 星界相位: ethereal cyan-violet crescent phase rift
        'ui-skill-cat_phase': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '......CCCC......',
                '....CCWWWWCC....',
                '...CWWCCCCPPP...',
                '..CWWC....VPPP..',
                '..CWC..WW..VPP..',
                '..CWC.WCCW..VP..',
                '..CWC.WCCW..VP..',
                '..CWC..WW..VPP..',
                '..CWWC....VPPP..',
                '...CWWCCCCPPP...',
                '....CCWWWWCC....',
                '......PPPP......',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#64f5ff'),
                V: hex('#d4a8ff'),
                P: hex('#9254e8'),
            }),
        },
        // 12. 超新星陨: exploding supernova magenta-gold star core
        'ui-skill-cat_nova': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......YY.......',
                '..M....YY....M..',
                '...M..YWWY..M...',
                '....MPYWWYPM....',
                '....PPYWWYPP....',
                '..PPYYWWWWYYPP..',
                '.YYYYWWWWWWYYYY.',
                '.YYYYWWWWWWYYYY.',
                '..PPYYWWWWYYPP..',
                '....PPYWWYPP....',
                '....MPYWWYPM....',
                '...M..YWWY..M...',
                '..M....YY....M..',
                '.......YY.......',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe466'),
                P: hex('#ff6be8'),
                M: hex('#b042f5'),
            }),
        },
    };
}

// ---------------------------------------------------------------------------
// MULTI-COLOR SHADED 16×16 PIXEL SYSTEM, CURRENCY & UTILITY ICONS
// ---------------------------------------------------------------------------
function buildSystemIcons(): Record<
    | 'ui-ico-rice'
    | 'ui-ico-visa'
    | 'ui-ico-trophy'
    | 'ui-ico-gear'
    | 'ui-ico-station'
    | 'ui-ico-hero'
    | 'ui-ico-talent'
    | 'ui-ico-armory'
    | 'ui-ico-map'
    | 'ui-ico-medal'
    | 'ui-ico-squad_start'
    | 'ui-ico-squad_cap'
    | 'ui-ico-firepower'
    | 'ui-ico-fire_rate'
    | 'ui-ico-fire_range'
    | 'ui-ico-rice_yield'
    | 'ui-ico-gun0'
    | 'ui-ico-gun1'
    | 'ui-ico-gun2'
    | 'ui-ico-lock'
    | 'ui-ico-skull'
    | 'ui-ico-blessing'
    | 'ui-ico-dice'
    | 'ui-ico-book'
    | 'ui-ico-check'
    | 'ui-ico-play'
    | 'ui-ico-debug'
    | 'ui-ico-pause'
    | 'ui-ico-resume'
    | 'ui-ico-control'
    | 'ui-ico-buttons'
    | 'ui-ico-gesture',
    UiSpriteAsset
> {
    return {
        // Steaming golden-white rice bowl in ceramic red-gold bowl
        'ui-ico-rice': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.....S...S......',
                '......S...S.....',
                '.....WWWWWW.....',
                '...WWWWWWWWWW...',
                '..WWCWWWWWWCWW..',
                '..WWWWWWWWWWWW..',
                '.GGGGGGGGGGGGGG.',
                '.GRRRRRRRRRRRRG.',
                '..RRRRRRRRRRRR..',
                '..DRRRRRRRRRRD..',
                '...DDRRRRRRDD...',
                '....GGGGGGGG....',
                '.....DDDDDD.....',
                '................',
                '................',
            ], {
                S: hex('#fff4cc', 210),
                W: hex('#ffffff'),
                C: hex('#e6dfd5'),
                G: hex('#ffe066'),
                R: hex('#e04658'),
                D: hex('#8f2035'),
            }),
        },
        // Glowing faceted cyan-gold VISA energy crystal
        'ui-ico-visa': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......GG.......',
                '.....GGWWGG.....',
                '....GWWCCWWG....',
                '...GWCCWWCCWG...',
                '..GWCWWWWWCCWG..',
                '..GWCWCCCCWCWG..',
                '..GWCWCCCCWCWG..',
                '..GWCBBBBBBCWG..',
                '...GWBBBBBBWG...',
                '....GBBBBBBG....',
                '.....GGDDGG.....',
                '.......GG.......',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#7af7ff'),
                B: hex('#28a8e6'),
                D: hex('#165a9e'),
                G: hex('#ffe27a'),
            }),
        },
        // Gleaming golden trophy cup
        'ui-ico-trophy': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '....YYYYYYYY....',
                '..GGYWWYYYYYGG..',
                '.G.GYWWYYYYYG.G.',
                '.G.GYWWYYYYYG.G.',
                '..GGYYYYYYYYGG..',
                '....YYYYYYYY....',
                '.....YOOOOY.....',
                '......YOOY......',
                '......YOOY......',
                '.....YYYYYY.....',
                '....GOOOOOOG....',
                '...GGGGGGGGGG...',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe466'),
                G: hex('#f0ad28'),
                O: hex('#b56e12'),
            }),
        },
        // Brushed steel & cyan core settings gear
        'ui-ico-gear': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '......LLLL......',
                '...L..LLLL..L...',
                '..LLLMLLLLML....',
                '..LLLLCCCCLLLL..',
                '...LLCWCCWCLL...',
                '.LLLLCCWWCCLLLL.',
                '.MMMMCCWWCCMMMM.',
                '...MMCCCCCCMM...',
                '..MMMMDDDDMMMM..',
                '..MMMDMMMMDMMM..',
                '...D..DDDD..D...',
                '......DDDD......',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#66f0ff'),
                L: hex('#dce4f5'),
                M: hex('#99a6c4'),
                D: hex('#5e6885'),
            }),
        },
        // Adventure dungeon portal / main lobby emblem
        'ui-ico-station': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '......YYYY......',
                '....YYGGGGYY....',
                '...YGWWWWWWGY...',
                '..YGWCCCCCCWGY..',
                '..YGWCWWWWCWGY..',
                '..YGWCWWWWCWGY..',
                '..YGWCWWWWCWGY..',
                '..SSWCCCCCCWSS..',
                '..SSWCCCCCCWSS..',
                '..SSWBBBBBBWSS..',
                '..SSWBBBBBBWSS..',
                '.DDDDDDDDDDDDDD.',
                '................',
                '................',
                '................',
            ], {
                Y: hex('#ffe27a'),
                G: hex('#d99a26'),
                W: hex('#ffffff'),
                C: hex('#66f2ff'),
                B: hex('#2894d4'),
                S: hex('#7066a3'),
                D: hex('#3b3363'),
            }),
        },
        // Hero crown & cape crest
        'ui-ico-hero': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '....YY.YY.YY....',
                '....YGGYYGGY....',
                '.....BBBBBB.....',
                '....BWWWWWWB....',
                '....BWCWWCWB....',
                '....BWWWWWWB....',
                '.....BBBBBB.....',
                '...RRYYYYYYRR...',
                '..RRRBBBBBBBRR..',
                '..RRBBBBBBBBBR..',
                '..RRBBBBBBBBBR..',
                '...RBB....BBR...',
                '................',
                '................',
                '................',
            ], {
                Y: hex('#ffe27a'),
                G: hex('#e09a24'),
                W: hex('#ffe8db'),
                C: hex('#4ac8ff'),
                B: hex('#3b6ad4'),
                R: hex('#e63e5c'),
            }),
        },
        // Radiant talent star crystal
        'ui-ico-talent': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......YY.......',
                '.......YY.......',
                '......YWWY......',
                '.....YWWWWY.....',
                '..YYYYWWWWYYYY..',
                '.YYWWWWWWWWWWYY.',
                '..YYYYWWWWYYYY..',
                '.....YGGGGY.....',
                '......YGGY......',
                '.......GG.......',
                '.......GG.......',
                '................',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe466'),
                G: hex('#f09d24'),
            }),
        },
        // Crossed twin magic blaster / sword armory crest
        'ui-ico-armory': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '..WW........WW..',
                '..WCC......CCW..',
                '...WCC....CCW...',
                '....WCC..CCW....',
                '.....WCCCCW.....',
                '......CCCC......',
                '.....GCCCCG.....',
                '....GGYGGYGG....',
                '...GG.YYYY.GG...',
                '..GG..O..O..GG..',
                '.....OO..OO.....',
                '....OO....OO....',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#7af2ff'),
                Y: hex('#ffe27a'),
                G: hex('#e09b24'),
                O: hex('#8f4c1a'),
            }),
        },
        // Dungeon stage map scroll & pin
        'ui-ico-map': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '......RRRR......',
                '....RRWWWWWR....',
                '...RRWYYYYWRR...',
                '...RRWYYYYWRR...',
                '....RRWWWWRR....',
                '.....RRRRRR.....',
                '......RRRR......',
                '..PPP..RR..PPP..',
                '.PDDPP....PPDDP.',
                '.PDDPPPPPPPPDDP.',
                '..PPPPPPPPPPPP..',
                '...DDDDDDDDDD...',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe466'),
                R: hex('#ff5274'),
                P: hex('#f0dbb8'),
                D: hex('#b59467'),
            }),
        },
        // Gold achievement ribbon medal
        'ui-ico-medal': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '...RRR....RRR...',
                '...RRRR..RRRR...',
                '....RRRRRRRR....',
                '.....YYYYYY.....',
                '...YYWWWWWWYY...',
                '..YYWWGGGGWWYY..',
                '..YYWGYYYYGWYY..',
                '..YYWGYYYYGWYY..',
                '..YYWWGGGGWWYY..',
                '...YYGGGGGGYY...',
                '.....YYYYYY.....',
                '................',
                '................',
                '................',
                '................',
            ], {
                R: hex('#e83b5c'),
                W: hex('#ffffff'),
                Y: hex('#ffe466'),
                G: hex('#e09a20'),
            }),
        },
        // Squad start reinforcement (+ fish)
        'ui-ico-squad_start': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '..........GG....',
                '........GGGGGG..',
                '..........GG....',
                '....CCCCCC......',
                '..CCWWWWWWCC....',
                '.CCWWBBBBWWCC.C.',
                '.CBBBBBBBBBBCCC.',
                '.CBBBBBBBBBBCCC.',
                '..CCBBBBBBCC..C.',
                '....CCCCCC......',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], {
                G: hex('#64f2a8'),
                W: hex('#ffffff'),
                C: hex('#7af2ff'),
                B: hex('#2e8ee6'),
            }),
        },
        // Squad cap multi-badge
        'ui-ico-squad_cap': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '......GGGG......',
                '.....GWWWWG.....',
                '......GGGG......',
                '..GG........GG..',
                '.GWWG..GG..GWWG.',
                '..GG..GWWG..GG..',
                '......GWWG......',
                '....GGGGGGGG....',
                '...GLLLLLLLLG...',
                '...GGGGGGGGGG...',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                L: hex('#99ffd0'),
                G: hex('#2ad485'),
            }),
        },
        // Firepower lightning flame bolt
        'ui-ico-firepower': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '........YYY.....',
                '.......YYWY.....',
                '......YYWY......',
                '.....YYWY.......',
                '....YYWWYYYY....',
                '...YYWWWWWWYY...',
                '.......OOWY.....',
                '......OOWY......',
                '.....OOWY.......',
                '....OOOY........',
                '...OOO..........',
                '................',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe666'),
                O: hex('#ff7b33'),
            }),
        },
        // Fire rate rapid twin chevrons
        'ui-ico-fire_rate': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '...YY....YY.....',
                '...YWW...YWW....',
                '...YWWW..YWWW...',
                '...YWWWW.YWWWW..',
                '...YWWW..YWWW...',
                '...YWW...YWW....',
                '...YY....YY.....',
                '................',
                '..GGGGGGGGGGGG..',
                '..YYYYYYYYYYYY..',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe466'),
                G: hex('#f09c24'),
            }),
        },
        // Fire range sonar target reticle
        'ui-ico-fire_range': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '......CCCC......',
                '....CC....CC....',
                '...C...WW...C...',
                '..C..C.WW.C..C..',
                '..C.C..CC..C.C..',
                '.CC.C.CWWC.C.CC.',
                '.CC.C.CWWC.C.CC.',
                '..C.C..CC..C.C..',
                '..C..C.WW.C..C..',
                '...C...WW...C...',
                '....CC....CC....',
                '......CCCC......',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                C: hex('#5ceeff'),
            }),
        },
        // Rice yield harvest golden bowl
        'ui-ico-rice_yield': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '...YY......YY...',
                '..YWWY....YWWY..',
                '...YY......YY...',
                '.....WWWWWW.....',
                '...WWWWWWWWWW...',
                '..WWWWWWWWWWWW..',
                '..YYYYYYYYYYYY..',
                '..YGGGGGGGGGGY..',
                '...GGGGGGGGGG...',
                '....OOOOOOOO....',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], {
                W: hex('#ffffff'),
                Y: hex('#ffe670'),
                G: hex('#eba52a'),
                O: hex('#9e5e12'),
            }),
        },
        // Guns 0..2
        'ui-ico-gun0': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '................',
                '...CCCCCCCCCC...',
                '..CWWWWWWWWWWC..',
                '..CBBBBBBBBBBC..',
                '..CBBBBBBBBBBC..',
                '..CCCBBB........',
                '..CCC...........',
                '..DDD...........',
                '................',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), C: hex('#7af2ff'), B: hex('#2e8ee6'), D: hex('#1b4b82') }),
        },
        'ui-ico-gun1': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '..YYYYYYYYYYYY..',
                '.YWWWWWWWWWWWWY.',
                '..OOOOOOOOOOOO..',
                '.YWWWWWWWWWWWWY.',
                '..YYYYYYYYYYYY..',
                '..OOOY..........',
                '..OOO...........',
                '..DDD...........',
                '................',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#ffe466'), O: hex('#f09024'), D: hex('#8f4510') }),
        },
        'ui-ico-gun2': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '....YY..........',
                '..OOWWWWWWWWWWW.',
                '.OORRRRRRRRRRRW.',
                '.OORRRYYYYYRRRW.',
                '.OORRRRRRRRRRRW.',
                '..OODDDDDDD.....',
                '..OODD..........',
                '..DDD...........',
                '................',
                '................',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#ffe466'), O: hex('#ff8c38'), R: hex('#e83b5c'), D: hex('#8a1c34') }),
        },
        // Padlock
        'ui-ico-lock': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.....LLLLLL.....',
                '....LL....LL....',
                '....LL....LL....',
                '...YYYYYYYYYY...',
                '..YYWWWWWWWWYY..',
                '..YYGGKKKKGGYY..',
                '..YYGGKKKKGGYY..',
                '..YYGGGKKGGGYY..',
                '..YYGGGGGGGGYY..',
                '...OOOOOOOOOO...',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], { L: hex('#d4d8eb'), W: hex('#fff7cc'), Y: hex('#ffe066'), G: hex('#e09822'), O: hex('#995a10'), K: hex('#1b142e') }),
        },
        // Danger skull
        'ui-ico-skull': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.....WWWWWW.....',
                '...WWWWWWWWWW...',
                '..WWCCCCCCCCWW..',
                '..WWCRRWWRRCWW..',
                '..WWCRRWWRRCWW..',
                '..WWWWWWWWWWWW..',
                '...WWWCCCCWWW...',
                '....WWWWWWWW....',
                '....WW.WW.WW....',
                '....CC.CC.CC....',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#fff2f5'), C: hex('#d4c2d9'), R: hex('#ff3d63') }),
        },
        // Winged blessing crest
        'ui-ico-blessing': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.WW..........WW.',
                '.WYY...WW...YYW.',
                '..WYY.WCCW.YYW..',
                '...WYYWCCWYYW...',
                '....YYCCCCYY....',
                '.....YCCCCY.....',
                '....YYCWWCYY....',
                '...WGGCCCCGGW...',
                '.....GGGGGG.....',
                '......GGGG......',
                '.......GG.......',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#ffe466'), G: hex('#e69a24'), C: hex('#66f2ff') }),
        },
        // Lucky reroll die
        'ui-ico-dice': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '..WWWWWWWWWWWW..',
                '.WWCCCCCCCCCCWW.',
                '.WC..PP..PP..CW.',
                '.WC..PP..PP..CW.',
                '.WC..........CW.',
                '.WC....RR....CW.',
                '.WC....RR....CW.',
                '.WC..........CW.',
                '.WC..PP..PP..CW.',
                '.WC..PP..PP..CW.',
                '.WCCCCCCCCCCCCW.',
                '..DDDDDDDDDDDD..',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), C: hex('#ebe4ff'), D: hex('#a699cc'), P: hex('#3b3066'), R: hex('#ff4a6e') }),
        },
        // Adventure guide book
        'ui-ico-book': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '...BBBBBBBBBB...',
                '..BWWWWWWWWWWB..',
                '..BBGGGGGGGGBB..',
                '..BBGYYYYYYGBB..',
                '..BBGYYYYYYGBB..',
                '..BBGGGGGGGGBB..',
                '..BBBBBBBBBBBB..',
                '..BBBBBBBBBBBB..',
                '..BWWWWWWWWWWB..',
                '..BBBBBBBBBBBB..',
                '...DDDDDDDDDD...',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#fff7e8'), Y: hex('#ffe466'), G: hex('#e09822'), B: hex('#3c68b8'), D: hex('#213c70') }),
        },
        // Checkmark
        'ui-ico-check': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '............WW..',
                '...........WGG..',
                '..........WGGG..',
                '.........WGGG...',
                '..WW....WGGG....',
                '.WGGW..WGGG.....',
                '..WGGWWGGG......',
                '...WGGGGG.......',
                '....WGGG........',
                '.....GG.........',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), G: hex('#64f2a8') }),
        },
        // Play / launch arrow
        'ui-ico-play': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '....WW..........',
                '....WYY.........',
                '....WYYY........',
                '....WYYYY.......',
                '....WYYYYY......',
                '....WYYYYYY.....',
                '....WYYYYYY.....',
                '....WGGGGGG.....',
                '....WGGGGG......',
                '....WGGGG.......',
                '....WGGG........',
                '....WW..........',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#ffe466'), G: hex('#f09d24') }),
        },
        // Dev debug console
        'ui-ico-debug': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '..PPPPPPPPPPPP..',
                '.PPDDDDDDDDDDPP.',
                '.PD..GG......DP.',
                '.PD...GG.....DP.',
                '.PD....GG....DP.',
                '.PD...GG.....DP.',
                '.PD..GG.GGGG.DP.',
                '.PD..........DP.',
                '.PPDDDDDDDDDDPP.',
                '..PPPPPPPPPPPP..',
                '.....PPPPPP.....',
                '................',
                '................',
                '................',
                '................',
            ], { P: hex('#d9a6ff'), D: hex('#1b1433'), G: hex('#64f2a8') }),
        },
        // Combat utility icons: Pause, Resume, Control, Buttons, Gesture
        'ui-ico-pause': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '...WWW....WWW...',
                '...WYW....WYW...',
                '...WYW....WYW...',
                '...WYW....WYW...',
                '...WYW....WYW...',
                '...WYW....WYW...',
                '...WYW....WYW...',
                '...WYW....WYW...',
                '...GYG....GYG...',
                '...GGG....GGG...',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#f2edff'), G: hex('#bfb6e0') }),
        },
        'ui-ico-resume': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '....WW..........',
                '....WYY.........',
                '....WYYY........',
                '....WYYYY.......',
                '....WYYYYY......',
                '....WYYYYY......',
                '....WGGGG.......',
                '....WGGG........',
                '....WGG.........',
                '....WW..........',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#ffe466'), G: hex('#f09c24') }),
        },
        'ui-ico-control': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '....CC....CC....',
                '...CCC....CCC...',
                '..CWWC....CWWC..',
                '...CCC....CCC...',
                '....CC....CC....',
                '................',
                '..WWWWWWWWWWWW..',
                '..WBBBBBBBBBBW..',
                '..WBBYYYYYYBBW..',
                '..WBBBBBBBBBBW..',
                '..WWWWWWWWWWWW..',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), C: hex('#7af2ff'), B: hex('#2d4d82'), Y: hex('#ffe27a') }),
        },
        'ui-ico-buttons': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '................',
                '..CCCC....CCCC..',
                '.CWWWWC..CWWWWC.',
                '.CWCCWC..CWCCWC.',
                '.CWWWWC..CWWWWC.',
                '..BBBB....BBBB..',
                '................',
                '....YY....YY....',
                '...YWWY..YWWY...',
                '....YY....YY....',
                '................',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), C: hex('#7af2ff'), B: hex('#2d6aa6'), Y: hex('#ffe27a') }),
        },
        'ui-ico-gesture': {
            bitmap: rasterizeOutlinedIcon([
                '................',
                '.......WW.......',
                '......WYYW......',
                '......WYYW......',
                '..CC..WYYW..CC..',
                '.CWWC.WYYW.CWWC.',
                '..CC.WWYYWW.CC..',
                '.....WYYYYW.....',
                '....WWYYYYWW....',
                '....WYYYYYYW....',
                '.....WYYYYW.....',
                '......WWWW......',
                '................',
                '................',
                '................',
                '................',
            ], { W: hex('#ffffff'), Y: hex('#ffe4c4'), C: hex('#7af2ff') }),
        },
    };
}

let cachedUiAtlas: Record<UiArtKey, UiSpriteAsset> | null = null;

export function getUiPixelAtlas(): Record<UiArtKey, UiSpriteAsset> {
    if (cachedUiAtlas) return cachedUiAtlas;
    cachedUiAtlas = {
        // Ornate 9-slice dungeon modals
        'ui-panel-modal': buildModalPanel9Slice({
            rimOuter: '#d9a438',
            rimHi: '#ffe680',
            rimShade: '#7d5014',
            clasp: '#f5c249',
            bodyTop: '#261f47',
            bodyMid: '#1f193b',
            bodyBot: '#18132e',
            innerShadow: '#120e24',
        }),
        'ui-panel-modal-gold': buildModalPanel9Slice({
            rimOuter: '#f0bc42',
            rimHi: '#fff3a8',
            rimShade: '#8c5510',
            clasp: '#ffe27a',
            bodyTop: '#2c234d',
            bodyMid: '#231c40',
            bodyBot: '#1a1430',
            innerShadow: '#130e24',
        }),
        'ui-panel-modal-awaken': buildModalPanel9Slice({
            rimOuter: '#b878f5',
            rimHi: '#f0d6ff',
            rimShade: '#5d2b8f',
            clasp: '#e3bfff',
            bodyTop: '#2b1c4d',
            bodyMid: '#22163d',
            bodyBot: '#19102e',
            innerShadow: '#110a21',
        }),

        // Airy RPG cards & recessed readout cavities
        'ui-panel-card': buildCard9Slice({
            fillTop: '#2b244d',
            fillBot: '#211b3d',
            rim: '#594e8c',
            hi: '#8b7ec7',
            lip: '#141026',
        }),
        'ui-panel-card-good': buildCard9Slice({
            fillTop: '#1d4d3e',
            fillBot: '#14382d',
            rim: '#5ae6a0',
            hi: '#a6ffd2',
            lip: '#0c241c',
        }),
        'ui-panel-card-active': buildCard9Slice({
            fillTop: '#21536e',
            fillBot: '#173b4f',
            rim: '#5ceeff',
            hi: '#b5f8ff',
            lip: '#0d2533',
        }),
        'ui-panel-readout': buildCard9Slice({
            fillTop: '#181330',
            fillBot: '#1e183b',
            rim: '#4b4278',
            hi: '#6f65a3',
            lip: '#110d24',
            recessed: true,
        }),

        // Tactile My Heroes rounded-pixel buttons
        'ui-btn-cta': buildTactileButton9Slice({
            topFill: '#f5a128',
            midFill: '#e68817',
            botFill: '#cc6c0e',
            rim: '#ffe27a',
            hi: '#fff7c4',
            lip: '#8f4408',
            lipDark: '#5c2803',
        }),
        'ui-btn-cta-hot': buildTactileButton9Slice({
            topFill: '#ffb73b',
            midFill: '#f79b22',
            botFill: '#de7c12',
            rim: '#fff09c',
            hi: '#ffffff',
            lip: '#a6510a',
            lipDark: '#6b3004',
        }),
        'ui-btn-blue': buildTactileButton9Slice({
            topFill: '#3b68ab',
            midFill: '#2c5087',
            botFill: '#213d6b',
            rim: '#6fa7f2',
            hi: '#b8dcff',
            lip: '#16294a',
            lipDark: '#0e1a30',
        }),
        'ui-btn-blue-hot': buildTactileButton9Slice({
            topFill: '#4c7ec7',
            midFill: '#3964a3',
            botFill: '#2a4d82',
            rim: '#94c4ff',
            hi: '#e0f0ff',
            lip: '#1c345c',
            lipDark: '#12223d',
        }),
        'ui-btn-active': buildTactileButton9Slice({
            topFill: '#2b92b5',
            midFill: '#1e7391',
            botFill: '#165870',
            rim: '#5ceeff',
            hi: '#c4fbff',
            lip: '#0e3d4f',
            lipDark: '#092733',
        }),
        'ui-btn-good': buildTactileButton9Slice({
            topFill: '#2ca666',
            midFill: '#1f8752',
            botFill: '#17693f',
            rim: '#64f2a8',
            hi: '#c7ffe1',
            lip: '#0f472b',
            lipDark: '#092e1b',
        }),
        'ui-btn-bad': buildTactileButton9Slice({
            topFill: '#bd334e',
            midFill: '#9c283e',
            botFill: '#7d1e30',
            rim: '#ff7890',
            hi: '#ffc7d2',
            lip: '#52111e',
            lipDark: '#360a13',
        }),
        'ui-btn-awaken': buildTactileButton9Slice({
            topFill: '#8342cc',
            midFill: '#6a32a8',
            botFill: '#522485',
            rim: '#d9a6ff',
            hi: '#f2deff',
            lip: '#36165c',
            lipDark: '#230d3d',
        }),
        'ui-btn-awaken-hot': buildTactileButton9Slice({
            topFill: '#9752e3',
            midFill: '#7d3ec4',
            botFill: '#632e9e',
            rim: '#e8c4ff',
            hi: '#ffffff',
            lip: '#421c70',
            lipDark: '#2c114d',
        }),
        'ui-btn-disabled': buildTactileButton9Slice({
            topFill: '#2b2640',
            midFill: '#231f33',
            botFill: '#1b1829',
            rim: '#464061',
            hi: '#615982',
            lip: '#14111f',
            lipDark: '#0d0b14',
            flat: true,
        }),

        // Fantasy swallowtail ribbons & capsule pills
        'ui-ribbon': buildRibbonBanner9Slice({
            bodyTop: '#33285e',
            bodyBot: '#211940',
            trim: '#e6b23e',
            trimHi: '#ffe680',
            tailDark: '#1b1436',
        }),
        'ui-ribbon-bad': buildRibbonBanner9Slice({
            bodyTop: '#8f1f38',
            bodyBot: '#5c1224',
            trim: '#ff7890',
            trimHi: '#ffd1da',
            tailDark: '#470d1c',
        }),
        'ui-pill': buildPill9Slice({
            topFill: '#1d1838',
            botFill: '#141026',
            rim: '#594e8c',
            hi: '#887cc2',
            alpha: 232,
        }),
        'ui-pill-gold': buildPill9Slice({
            topFill: '#241c3d',
            botFill: '#171229',
            rim: '#e6b23e',
            hi: '#ffe47a',
            alpha: 242,
        }),
        'ui-pill-cyan': buildPill9Slice({
            topFill: '#192642',
            botFill: '#11192e',
            rim: '#4ce6f5',
            hi: '#b0fbff',
            alpha: 242,
        }),

        // True circular gemstone orbs & radial FX
        'ui-orb-gold': buildCircularOrb({
            rimHi: '#fff7c4',
            rimMid: '#f2be44',
            rimDark: '#996012',
            coreTop: '#4a336e',
            coreMid: '#291e4a',
            coreBot: '#181130',
        }),
        'ui-orb-cyan': buildCircularOrb({
            rimHi: '#d9fdff',
            rimMid: '#4ce6f5',
            rimDark: '#1d7294',
            coreTop: '#24587a',
            coreMid: '#183b57',
            coreBot: '#10263b',
        }),
        'ui-orb-good': buildCircularOrb({
            rimHi: '#d4ffe8',
            rimMid: '#58eb9f',
            rimDark: '#197546',
            coreTop: '#226b4a',
            coreMid: '#174a34',
            coreBot: '#0f3022',
        }),
        'ui-orb-bad': buildCircularOrb({
            rimHi: '#ffd6df',
            rimMid: '#ff6682',
            rimDark: '#8c1d34',
            coreTop: '#7a243b',
            coreMid: '#541728',
            coreBot: '#380e1a',
        }),
        'ui-orb-awaken': buildCircularOrb({
            rimHi: '#f5e0ff',
            rimMid: '#cf94ff',
            rimDark: '#692ea8',
            coreTop: '#5c2e94',
            coreMid: '#3f1e69',
            coreBot: '#291247',
        }),
        'ui-orb-neutral': buildCircularOrb({
            rimHi: '#dce0f5',
            rimMid: '#7d74ab',
            rimDark: '#423b66',
            coreTop: '#312954',
            coreMid: '#221c3d',
            coreBot: '#161229',
        }),
        'ui-orb-dim': buildCircularOrb({
            rimHi: '#6b638f',
            rimMid: '#484266',
            rimDark: '#2a263d',
            coreTop: '#252038',
            coreMid: '#1b172b',
            coreBot: '#13101f',
        }),
        'ui-orb-glass': buildCircularOrb({
            rimHi: '#d6cff2',
            rimMid: '#8a80ba',
            rimDark: '#4a4270',
            coreTop: '#262045',
            coreMid: '#1b1633',
            coreBot: '#120e24',
            alpha: 196,
        }),
        'ui-glow-radial': buildRadialGlow(),
        'ui-floor-rune': buildFloorRuneRing(),

        ...buildSkillIcons(),
        ...buildSystemIcons(),
    };
    return cachedUiAtlas;
}

export function getUiSkillAssetKey(skillId: string): UiArtKey {
    const key = `ui-skill-${skillId}` as UiArtKey;
    const atlas = getUiPixelAtlas();
    return atlas[key] ? key : 'ui-skill-fish_tide';
}

export function getUiIconAssetKey(kind: string): UiArtKey {
    const key = `ui-ico-${kind}` as UiArtKey;
    const atlas = getUiPixelAtlas();
    return atlas[key] ? key : 'ui-ico-talent';
}
