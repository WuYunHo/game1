import { VoxelGrid, fillEllipsoid, type VoxelGeometryData } from './VoxelGrid';

/**
 * High-Detail 3D Voxel Heroes regenerated directly from the original character models
 * (`HeroVoxels.ts` & `tools/art-hd/*-hd.png`) at 2x fine voxel resolution (V = 0.022):
 *   - Classic 2-head-tall chibi proportions faithfully matching the original silhouettes & outfits
 *   - Ultra-detailed anime faces: 7x7 multi-tone jewel eyes with winged eyelashes, subtle sclera
 *     shadow, deep pupils, dual emissive catchlights, delicate arched eyebrows, layered rosy cheek
 *     blush with anime hatch lines, and expressive character-specific mouths
 *   - Rich multi-layered 3D hair: sculpted crown with parting crease & broken anime halo highlights,
 *     protruding tapered 3D bangs with forehead/brow air gaps, curved cheek-framing locks, distinct
 *     wavy ribbon strands on sides & back with shadow grooves and curled tips
 *   - Authentic original-model accessories & outfits (Fish's tilted "IV" rose lace hat & side ponytail,
 *     Dragon's ribbed horns, rose-knot tassel, wings & ghost buddy, Book's daisy ribbon & gold-star
 *     spellbook, Cat's twin side buns, fluffy ears & starlight cutout dress, Axe's gothic crown,
 *     bat-wing bows & giant X-cross battleaxe)
 * Coordinate convention: front faces -Z, viewer's left = +X, viewer's right = -X, grounded at minPos.y = 0.
 * Kept separate from legacy `HeroVoxels.ts` so old models remain intact.
 */

const V_HD = 0.022;

const SKIN = '#ffe5d6';
const SKIN_SHADE = '#f0c4b2';
const SKIN_DEEP = '#dfb09d';
const BLUSH_SOFT = '#ffd2c8';
const BLUSH_MID = '#ffaba6';
const BLUSH_LINE = '#f2828c';
const WHITE = '#f8faff';
const WHITE_SHADE = '#d7e0f2';
const SCLERA_SHADE = '#d9d6e8';

type DetailedEyePalette = {
    lash: string;
    brow: string;
    topDark: string;
    top: string;
    mid: string;
    bot: string;
    glow: string;
};

type MouthKind = 'smile' | 'petite' | 'cat_w' | 'fang';

/** Paint a smooth rounded 3D tube along waypoints `[x, y, z, radius]`. */
function paintTube(
    g: VoxelGrid,
    pts: readonly (readonly [number, number, number, number])[],
    colorFn: (t: number, x: number, y: number, z: number, cx: number, cy: number, cz: number) => string | null,
    emissive = false,
) {
    for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0, z0, r0] = pts[i];
        const [x1, y1, z1, r1] = pts[i + 1];
        const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
        const steps = Math.max(2, Math.ceil(dist * 2.5));
        for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const t = (i + u) / (pts.length - 1);
            const cx = x0 + (x1 - x0) * u;
            const cy = y0 + (y1 - y0) * u;
            const cz = z0 + (z1 - z0) * u;
            const rad = r0 + (r1 - r0) * u;
            fillEllipsoid(g, cx, cy, cz, rad, rad, rad, (x, y, z) => colorFn(t, x, y, z, cx, cy, cz), emissive);
        }
    }
}

/** Paint a sculpted anisotropic 3D hair ribbon/strand along waypoints `[x, y, z, rx, ry, rz]`. */
function paintHairRibbon(
    g: VoxelGrid,
    pts: readonly (readonly [number, number, number, number, number, number])[],
    colorFn: (t: number, x: number, y: number, z: number, cx: number, cy: number, cz: number) => string | null,
) {
    for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0, z0, rx0, ry0, rz0] = pts[i];
        const [x1, y1, z1, rx1, ry1, rz1] = pts[i + 1];
        const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
        const steps = Math.max(2, Math.ceil(dist * 2.4));
        for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const t = (i + u) / (pts.length - 1);
            const cx = x0 + (x1 - x0) * u;
            const cy = y0 + (y1 - y0) * u;
            const cz = z0 + (z1 - z0) * u;
            const rx = rx0 + (rx1 - rx0) * u;
            const ry = ry0 + (ry1 - ry0) * u;
            const rz = rz0 + (rz1 - rz0) * u;
            fillEllipsoid(g, cx, cy, cz, rx, ry, rz, (x, y, z) => colorFn(t, x, y, z, cx, cy, cz));
        }
    }
}

/** Shared high-detail boots & ankles base (y = 0..8, exact 2x scale of HeroVoxels.ts y = 0..4). */
function sculptChibiBoots(
    g: VoxelGrid,
    opts: {
        sole: string;
        bootDark: string;
        bootMain: string;
        bootTop: string;
        leg: string;
        legShade?: string;
        sideButton?: string;
        laces?: string;
        thighBand?: string;
    },
) {
    const legShade = opts.legShade ?? SKIN_SHADE;
    for (const side of [-1, 1]) {
        const cx = side * 4;
        for (let y = 0; y <= 6; y++) {
            for (let dx = -2; dx <= 2; dx++) {
                for (let z = -6; z <= 2; z++) {
                    // Rounded toe & heel corners
                    if (Math.abs(dx) === 2 && (z <= -5 || z >= 2)) continue;
                    if (y >= 5 && z <= -5) continue;
                    if (y === 6 && z <= -4) continue;
                    if (y === 4 && z === -6 && Math.abs(dx) >= 1) continue;
                    let col = opts.bootMain;
                    if (y <= 1) col = opts.sole;
                    else if (y === 6) col = opts.bootTop;
                    else if (z <= -5) col = opts.bootTop;
                    else if (z >= 1) col = opts.bootDark;
                    if (opts.laces && y >= 2 && y <= 5 && z === -4 && Math.abs(dx) <= 1 && (dx + y) % 2 === 0) {
                        col = opts.laces;
                    }
                    g.set(cx + dx, y, z, col);
                }
            }
        }
        if (opts.sideButton) {
            g.set(side * 6, 4, -2, opts.sideButton);
            g.set(side * 6, 5, -2, opts.sideButton);
            g.set(side * 7, 4, -2, opts.sideButton);
        }
        // Short leg / stocking peek (y = 7..9)
        for (let y = 7; y <= 9; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1)) continue;
                    const isBand = opts.thighBand && y === 8;
                    const col = isBand ? opts.thighBand! : z >= 0 ? legShade : opts.leg;
                    g.set(cx + dx, y, z, col);
                }
            }
        }
    }
}

/**
 * HIGH-DETAIL ANIME CHIBI HEAD & FACE (y = 27..51, front canvas at z = -10).
 * Features:
 *   - Softly contoured round cheeks & smoothly tapered anime chin
 *   - Flush z = -10 face plane (zero stair-stepping & zero unwanted AO shadows on eyes)
 *   - 7x7 jewel-gradient sparkling eyes with arched winged eyelashes, subtle sclera shadow,
 *     deep pupil, luminous lower crescent, and dual emissive catchlights
 *   - Delicate curved eyebrows, layered soft blush with anime hatch strokes, expressive mouth
 */
function sculptDetailedChibiHead(
    g: VoxelGrid,
    opts: {
        baseHair: string;
        hairShadow: string;
        leftEye: DetailedEyePalette;
        rightEye?: DetailedEyePalette;
        mouth: MouthKind;
        skin?: string;
        blushMid?: string;
        blushLine?: string;
        mouthColor?: string;
    },
) {
    const skin = opts.skin ?? SKIN;
    const blushMid = opts.blushMid ?? BLUSH_MID;
    const blushLine = opts.blushLine ?? BLUSH_LINE;
    const rightEye = opts.rightEye ?? opts.leftEye;
    const mouthCol = opts.mouthColor ?? '#9e4c56';

    // 1. Delicate neck connector with soft under-chin shadow (y = 26..28)
    fillEllipsoid(g, 0, 27, -0.5, 4.2, 2.2, 3.8, (_x, y, z) => (
        y <= 26 || z > 1 ? SKIN_DEEP : SKIN_SHADE
    ));

    // 2. Plump rounded chibi cranium & cheeks (y = 28..51)
    fillEllipsoid(g, 0, 39.5, 0, 13.4, 11.4, 11.2, (x, y, z) => {
        if (z <= -3 && Math.abs(x) <= 11 && y >= 29 && y <= 45) {
            if (y <= 30 && Math.abs(x) >= 5) return SKIN_SHADE;
            if (y <= 29) return SKIN_SHADE;
            return skin;
        }
        return z > 4 ? opts.hairShadow : opts.baseHair;
    });

    // 3. Smoothly tapered flat anime face canvas at z = -10 (clear z = -11..-12 over face)
    for (let y = 29; y <= 44; y++) {
        const maxX =
            y === 29 ? 5 :
            y === 30 ? 8 :
            y === 31 ? 10 :
            y <= 40 ? 11 :
            y === 41 ? 10 :
            y === 42 ? 9 : 8;
        for (let x = -maxX; x <= maxX; x++) {
            const ax = Math.abs(x);
            const jawShade =
                (y === 29 && ax >= 3) ||
                (y === 30 && ax >= 6) ||
                (y === 31 && ax >= 9);
            g.set(x, y, -10, jawShade ? SKIN_SHADE : skin);
            g.del(x, y, -11);
            g.del(x, y, -12);
        }
    }
    // Soft chin underside contour
    for (let x = -4; x <= 4; x++) {
        g.set(x, 28, -9, SKIN_SHADE);
    }

    // 4. Layered soft rosy cheek blush + anime `///` hatch accents (y = 31..33, |x| = 7..10)
    for (const side of [-1, 1]) {
        for (let dx = 7; dx <= 10; dx++) {
            g.set(side * dx, 32, -10, dx === 8 || dx === 9 ? blushMid : BLUSH_SOFT);
            if (dx >= 7 && dx <= 9) g.set(side * dx, 31, -10, BLUSH_SOFT);
            if (dx === 8 || dx === 9) g.set(side * dx, 33, -10, BLUSH_SOFT);
        }
        // Two crisp subtle anime blush lines
        g.set(side * 8, 32, -10, blushLine);
        g.set(side * 9, 32, -10, blushMid);
        g.set(side * 10, 32, -10, blushLine);
    }

    // 5. Expressive character-specific mouth (y = 30..32, z = -10)
    if (opts.mouth === 'cat_w') {
        // Cute `:3` cat mouth
        g.set(-3, 32, -10, '#783c54');
        g.set(-2, 31, -10, '#783c54');
        g.set(-1, 31, -10, '#783c54');
        g.set(0, 32, -10, '#783c54');
        g.set(1, 31, -10, '#783c54');
        g.set(2, 31, -10, '#783c54');
        g.set(3, 32, -10, '#783c54');
    } else if (opts.mouth === 'fang') {
        // Playful smirk with crisp tiny white vampire fang on viewer's right (-X)
        g.set(-3, 32, -10, '#6e3040');
        g.set(-2, 31, -10, '#6e3040');
        g.set(-1, 31, -10, '#6e3040');
        g.set(0, 31, -10, '#6e3040');
        g.set(1, 31, -10, '#6e3040');
        g.set(2, 32, -10, '#6e3040');
        g.set(-2, 30, -10, WHITE, true);
    } else if (opts.mouth === 'petite') {
        // Serene gentle smile (Book)
        g.set(-1, 31, -10, mouthCol);
        g.set(0, 31, -10, mouthCol);
        g.set(1, 31, -10, mouthCol);
    } else {
        // Cute curved anime smile (Fish, Dragon)
        g.set(-2, 32, -10, BLUSH_SOFT);
        g.set(-1, 31, -10, mouthCol);
        g.set(0, 31, -10, mouthCol);
        g.set(1, 31, -10, mouthCol);
        g.set(2, 32, -10, BLUSH_SOFT);
    }

    // 6. Delicate arched anime eyebrows (y = 41..42, |x| = 4..8, z = -10)
    for (const side of [-1, 1]) {
        const pal = side > 0 ? opts.leftEye : rightEye;
        g.set(side * 4, 41, -10, pal.brow);
        g.set(side * 5, 42, -10, pal.brow);
        g.set(side * 6, 42, -10, pal.brow);
        g.set(side * 7, 41, -10, pal.brow);
    }

    // 7. HIGH-DETAIL 7x7 JEWEL-GRADIENT SPARKLING ANIME EYES (|x| = 3..10, y = 33..40, z = -10)
    for (const side of [-1, 1]) {
        const pal = side > 0 ? opts.leftEye : rightEye;

        // Arched upper eyelash + delicate outer cat-wing flick
        for (let dx = 4; dx <= 8; dx++) {
            g.set(side * dx, 39, -10, pal.lash);
        }
        g.set(side * 5, 40, -10, pal.lash);
        g.set(side * 6, 40, -10, pal.lash);
        g.set(side * 7, 40, -10, pal.lash);
        g.set(side * 3, 38, -10, pal.lash);
        g.set(side * 9, 39, -10, pal.lash);
        g.set(side * 10, 39, -10, pal.lash); // winged outer flick
        g.set(side * 9, 38, -10, pal.lash);
        g.set(side * 10, 38, -10, pal.lash);

        // Subtle outer lower-lash accent
        g.set(side * 8, 33, -10, pal.topDark);
        g.set(side * 9, 34, -10, pal.brow);

        // Consistent anime cel-shading catchlights (rounded teardrop at top-left +X, tiny dot at lower-right -X)
        const hiLeft = side > 0 ? 7 : -5;
        const hiMid = side > 0 ? 6 : -6;
        const smallSpec = side > 0 ? 4 : -8;
        const pupilA = side > 0 ? 5 : -6;
        const pupilB = side > 0 ? 6 : -7;

        for (let dx = 3; dx <= 9; dx++) {
            const x = side * dx;
            const isInnerSclera = dx === 3;
            const isOuterSclera = dx === 9;

            // Row y = 38: deep upper iris shadow + top half of glossy catchlight
            if (dx >= 4 && dx <= 8) {
                if (x === hiLeft) g.set(x, 38, -10, WHITE, true);
                else g.set(x, 38, -10, pal.topDark);
            }

            // Row y = 37: shadowed top sclera + upper iris + rounded 2-wide glossy catchlight
            if (isInnerSclera || isOuterSclera) {
                g.set(x, 37, -10, SCLERA_SHADE);
            } else if (x === hiLeft || x === hiMid) {
                g.set(x, 37, -10, WHITE, true);
            } else {
                g.set(x, 37, -10, pal.top);
            }

            // Row y = 36: bright white sclera + saturated iris + dark pupil center
            if (isInnerSclera || isOuterSclera) {
                g.set(x, 36, -10, WHITE);
            } else if (x === pupilA || x === pupilB) {
                g.set(x, 36, -10, pal.lash);
            } else {
                g.set(x, 36, -10, dx === 4 || dx === 8 ? pal.top : pal.mid);
            }

            // Row y = 35: bright sclera + vivid mid-iris + deep pupil lower
            if (isInnerSclera || isOuterSclera) {
                g.set(x, 35, -10, WHITE);
            } else if (x === pupilA) {
                g.set(x, 35, -10, pal.topDark);
            } else {
                g.set(x, 35, -10, pal.mid);
            }

            // Row y = 34: rounded lower sclera + glowing lower iris + small lower-right sparkle
            if (isInnerSclera) {
                g.set(x, 34, -10, WHITE);
            } else if (x === smallSpec) {
                g.set(x, 34, -10, WHITE, true);
            } else if (dx >= 4 && dx <= 8) {
                g.set(x, 34, -10, dx >= 5 && dx <= 7 ? pal.bot : pal.mid);
            }

            // Row y = 33: sparkling luminous lower crescent (rounded bottom iris)
            if (dx >= 5 && dx <= 7) {
                g.set(x, 33, -10, dx === 6 ? pal.glow : pal.bot, dx === 6);
            }
        }
    }
}

type HairPalette = {
    deep: string;
    shadow: string;
    base: string;
    light: string;
    highlight: string;
    mid: string;
    lower: string;
    tip: string;
    tipGlow: string;
};

/**
 * HIGH-DETAIL LAYERED 3D CROWN, PARTED PROTRUDING BANGS & CHEEK-FRAMING LOCKS.
 * Sculpted with real strand separation, crown parting groove, broken anime specular shine patches,
 * arched 3D bang volume (z = -11..-12) leaving eyebrows & eyes clearly visible, and tapered cheek locks.
 */
function sculptDetailedHairFrontAndCrown(
    g: VoxelGrid,
    pal: HairPalette,
    opts: {
        crownLift?: number;
        partOffsetX?: number;
        bangCenterDipY?: number;
        cheekLockTipY?: number;
        cheekInnerColor?: string;
        cheekInnerMidColor?: string;
        sideCurlOutward?: boolean;
    } = {},
) {
    const lift = opts.crownLift ?? 0;
    const partX = opts.partOffsetX ?? 0;
    const centerDipY = opts.bangCenterDipY ?? 37;
    const cheekTipY = opts.cheekLockTipY ?? 24;

    // 1. Volumetric sculpted crown dome with crown parting groove & arched organic anime halo shine clusters
    fillEllipsoid(g, 0, 42 + lift * 0.5, 0.8, 15.0, 11.8 + lift * 0.5, 12.2, (x, y, z) => {
        // Leave front face completely open
        if (z < -2 && y < 44 && Math.abs(x) <= 11) return null;
        if (z < -6 && y < 46 && Math.abs(x) <= 9) return null;
        // Subtle crown parting indent right at the top
        if (y >= 52 + lift && Math.abs(x - partX) <= 0 && z >= -4 && z <= 4) return null;
        // Soft parting shadow line
        if (y >= 50 + lift && Math.abs(x - partX) <= 1 && z >= -5 && z <= 5) return pal.shadow;

        // Curved arched anime "angel ring" specular clusters hugging the dome contour (never a stiff bar!)
        const archY = 47.2 + lift - (x * x) * 0.032;
        const dyHalo = Math.abs(y - archY);
        const clusterWave = Math.sin(x * 0.78 + z * 0.22);
        if (dyHalo <= 1.35 && z >= -9 && z <= 4 && Math.abs(x) <= 12 && clusterWave > 0.28) {
            return dyHalo <= 0.72 && clusterWave > 0.55 ? pal.highlight : pal.light;
        }
        // Subtle directional hair-strand shading grooves radiating from crown
        const angleKey = Math.round(Math.atan2(x, z + 0.1) * 4.5);
        if (angleKey % 2 === 0 && y < 50 + lift && z > 2) return pal.shadow;
        if (y >= 49 + lift && z < 3) return pal.light;
        return pal.base;
    });

    // 2. Smoothly domed 3D sculpted bang locks (z = -11..-12) — follows curved forehead dome with zero flat shelf!
    const bangMaxYAt = (absX: number) => Math.round(48.6 + lift - absX * absX * 0.055);
    const isBangShine = (bx: number, y: number) => {
        const archY = 45.6 + lift - bx * bx * 0.038;
        const dy = Math.abs(y - archY);
        const patch = Math.abs(bx) <= 1 || Math.abs(bx) === 5 || Math.abs(bx) === 8;
        return patch && dy <= 0.85;
    };

    // Center iconic V-lock dipping cleanly between the eyes
    const centerSpecs: readonly (readonly [number, number])[] = [
        [-2, centerDipY + 5],
        [-1, centerDipY + 2],
        [0, centerDipY],
        [1, centerDipY + 2],
        [2, centerDipY + 5],
    ];
    for (const [bx, minY] of centerSpecs) {
        const maxY = bangMaxYAt(Math.abs(bx));
        for (let y = minY; y <= maxY; y++) {
            const isTip = y <= minY + 1;
            const shine = isBangShine(bx, y);
            const col = isTip ? pal.shadow : shine ? pal.highlight : y >= maxY - 2 ? pal.light : pal.base;
            g.set(bx, y, -11, col);
            // Soft curved mid-bang thickness (never protruding into a boxy top ledge!)
            if (y >= minY + 2 && y <= maxY - 3 && Math.abs(bx) <= 1) {
                g.set(bx, y, -12, shine ? pal.highlight : pal.base);
            }
        }
    }

    // Flanking feathered bang locks (|x| = 3..9) with graceful air gaps over eyebrows (|x| = 3, 6..7)
    for (const side of [-1, 1]) {
        const lockCols: readonly (readonly [number, number, boolean])[] = [
            // [dx, minY, hasMidDepth]
            [3, 44, false],
            [4, 42, true],
            [5, 41, true],
            [6, 43, false],
            [7, 43, false],
            [8, 40, true],
            [9, 38, true],
        ];
        for (const [dx, minY, bulge] of lockCols) {
            const x = side * dx;
            const maxY = bangMaxYAt(dx);
            for (let y = minY; y <= maxY; y++) {
                const isTip = y === minY;
                const shine = isBangShine(x, y);
                const col = isTip ? pal.shadow : shine ? pal.highlight : y >= maxY - 2 ? pal.light : pal.base;
                g.set(x, y, -11, col);
                if (bulge && y >= minY + 2 && y <= maxY - 3) {
                    g.set(x, y, -12, shine ? pal.highlight : pal.base);
                }
            }
        }
    }

    // 3. Sweeping 3D temple curtains & cheek-hugging side locks framing both sides of the face
    for (const side of [-1, 1]) {
        // Upper-to-mid temple curtain hugging cheeks smoothly (x = ±10..±14, y = 30..45)
        for (let y = 30; y <= 45 + lift; y++) {
            const t = Math.max(0, Math.min(1, (45 - y) / 15));
            const innerX = Math.round(9.8 + Math.sin(t * Math.PI * 0.72) * 2.0);
            const outerX = Math.round(innerX + 3.2);
            for (let dx = innerX; dx <= outerX; dx++) {
                const x = side * dx;
                const zFront = dx <= innerX + 1 && y <= 43 + lift ? -11 : -10;
                const zBack = -4;
                for (let z = zFront; z <= zBack; z++) {
                    if (dx === outerX && z === zFront) continue;
                    const archY = 44.5 + lift - dx * dx * 0.02;
                    const isShine = Math.abs(y - archY) <= 0.8 && z <= -8 && dx <= innerX + 1;
                    const isGroove = dx === innerX && z === zFront && y < 41;
                    const col = isShine ? pal.highlight : isGroove ? pal.shadow : z > -6 ? pal.shadow : pal.base;
                    g.set(x, y, z, col);
                }
            }
        }

        // Tapered curved cheek-framing lower front lock (y = cheekTipY..36)
        const outDir = opts.sideCurlOutward ? 1 : -1;
        paintHairRibbon(
            g,
            [
                [side * 12.2, 35, -8.5, 2.0, 2.0, 2.0],
                [side * 12.6, 30, -8.8, 1.8, 1.8, 1.8],
                [side * (11.5 + outDir * 0.8), Math.round((30 + cheekTipY) * 0.5), -8.6, 1.5, 1.5, 1.5],
                [side * (10.5 + outDir * 2.0), cheekTipY, -8.0, 1.0, 1.1, 1.1],
            ],
            (t, _x, _y, z) => {
                if (opts.cheekInnerColor && t > 0.35) {
                    return t > 0.62 ? opts.cheekInnerColor : (opts.cheekInnerMidColor ?? opts.cheekInnerColor);
                }
                return t > 0.7 ? pal.tip : t > 0.4 ? pal.mid : z > -7.5 ? pal.shadow : pal.base;
            },
        );
    }
}

/**
 * HIGH-DETAIL MULTI-STRAND WAVY 3D BACK & SIDE HAIR (y = bottomY..46, z = 0..16).
 * Builds a rich volumetric inner canopy + 7 distinct undulating outer 3D hair ribbons with deep
 * grooves, back-crown anime highlight halo, flared wavy side locks, and staggered curled tips!
 */
function sculptLayeredWavyBackHair(
    g: VoxelGrid,
    pal: HairPalette,
    opts: {
        bottomY?: number;
        sideFlare?: number;
        waveAmp?: number;
        skipOuterSideLocks?: boolean;
    } = {},
) {
    const bottomY = opts.bottomY ?? 10;
    const flare = opts.sideFlare ?? 4.6;
    const waveAmp = opts.waveAmp ?? 1.8;
    const spanY = Math.max(1, 43 - bottomY);

    const toneAt = (y: number, x: number, isHighlightBand: boolean, isGroove: boolean, isTipEdge: boolean): string => {
        if (isHighlightBand) return pal.highlight;
        // Organic wavy transition boundary per hair lock so gradient flows smoothly along strands
        const lockOffset = Math.sin(x * 0.55) * 2.1;
        const t = Math.max(0, Math.min(1, (43 - (y + lockOffset)) / spanY));
        if (isGroove) return t < 0.45 ? pal.deep : pal.shadow;
        if (isTipEdge && t > 0.74) return pal.tipGlow;
        if (t < 0.34) return pal.base;
        if (t < 0.58) return pal.mid;
        if (t < 0.80) return pal.lower;
        return pal.tip;
    };

    // 1. Rich contoured back-hair canopy with carved vertical strand flutes & curved back-crown halo shine
    for (let y = bottomY; y <= 43; y++) {
        const t = (43 - y) / spanY;
        const rx = Math.round(14.0 + Math.sin(t * Math.PI * 0.82) * flare);
        const minZ = y >= 30 ? 0 : y >= 22 ? 3 : 5;
        const baseMaxZ = 11.4 + Math.sin(t * Math.PI * 0.9) * 2.6;

        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            const nx = x / (rx + 0.5);
            // Natural scalloped multi-point hair hem at bottom 3 rows
            if (y <= bottomY + 2) {
                const tooth = Math.sin(x * 0.85) * 0.5 + 0.5;
                if (y === bottomY && (tooth < 0.55 || ax >= rx - 1)) continue;
                if (y === bottomY + 1 && (tooth < 0.25 || ax >= rx)) continue;
            }
            // Undulating 3D vertical hair waves across the back
            const wavePhase = x * 0.52 + Math.sin(t * Math.PI * 2.1) * 1.1;
            const waveZ = Math.cos(wavePhase) * waveAmp;
            const maxZ = Math.min(16, Math.round(baseMaxZ * Math.sqrt(Math.max(0.15, 1 - nx * nx * 0.62)) + waveZ));

            const isGroove = Math.cos(wavePhase) < -0.58 && y < 38;
            const haloArchY = 39.2 - (x * x) * 0.025;
            const isHalo = Math.abs(y - haloArchY) <= 1.1 && Math.cos(wavePhase) > 0.12 && ax <= 12;

            for (let z = minZ; z <= maxZ; z++) {
                // Keep torso cavity clear
                if (z < 6 && ax < 11 && y < 27) continue;
                if (z < 9 && ax < 10 && y >= 27 && y < 39) continue;
                const isOuterSurface = z >= maxZ - 1 || ax >= rx - 1;
                const col = toneAt(y, x, isHalo && isOuterSurface, isGroove && isOuterSurface, isOuterSurface);
                g.set(x, y, z, col);
            }
        }
    }

    // 2. Sculpted outer wavy side curls fanning out cleanly in front/3/4 silhouette!
    if (!opts.skipOuterSideLocks) {
        for (const side of [-1, 1]) {
            // Primary billowing S-curve outer curl
            paintHairRibbon(
                g,
                [
                    [side * 13.8, 34, -1.5, 2.6, 2.8, 3.0],
                    [side * 16.5, 26, -0.5, 2.8, 2.8, 2.8],
                    [side * 15.2, 19, 0.5, 2.6, 2.6, 2.6],
                    [side * 18.2, 13, 0.5, 2.3, 2.2, 2.2],
                    [side * 20.5, bottomY + 1, 0.0, 1.4, 1.4, 1.4],
                ],
                (t, _x, y, z) => {
                    const isEdge = z < -1 || t > 0.72;
                    if (t < 0.25) return pal.base;
                    if (t < 0.52) return z > 1.5 ? pal.shadow : pal.mid;
                    if (t < 0.76) return pal.lower;
                    return isEdge && y <= bottomY + 5 ? pal.tipGlow : pal.tip;
                },
            );
            // Secondary deeper rear curl for multi-layered 3D fullness
            paintHairRibbon(
                g,
                [
                    [side * 13.0, 32, 4.5, 2.5, 2.6, 2.8],
                    [side * 16.0, 23, 5.5, 2.6, 2.6, 2.6],
                    [side * 17.8, 15, 5.0, 2.2, 2.2, 2.2],
                    [side * 16.2, bottomY, 4.0, 1.4, 1.4, 1.4],
                ],
                (t, _x, _y, z) => (
                    t < 0.35 ? pal.shadow : t < 0.65 ? pal.mid : z > 5.5 ? pal.lower : pal.tip
                ),
            );
        }
    }
}

/**
 * High-Detail Hero 1: 大肥鱼 (regenerated from legacy DeepSeek chibi model & `deepseek-fish-hd.png`).
 * Features:
 *   - Tilted "IV" mini top hat with scalloped white lace brim, gold band, 3 white roses & olive leaves
 *   - Iconic big sweeping indigo ahoge (+X) & high wavy side ponytail (-X)
 *   - Navy-and-white scalloped fin-ears with pinched 3D bright blue bows & gold pearls
 *   - Rich indigo-to-royal-to-cyan cascading wavy hair + glowing electric-cyan inner cheek curls
 *   - Navy winter capelet with fur trim & gold scroll embroidery, chest bow with pearl brooch,
 *     bell skirt with white apron, 4 double-breasted gold buttons, gold buckle & gold floral hem embroidery
 */
export function buildTestFishGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#16204d',
        shadow: '#1e2c66',
        base: '#2a3c85',
        light: '#3b52ad',
        highlight: '#6482e0',
        mid: '#2258c4',
        lower: '#1c86f5',
        tip: '#2db2ff',
        tipGlow: '#5ce0ff',
    };
    const NAVY_DARK = '#131a3d';
    const NAVY = '#1c2659';
    const NAVY_HI = '#29387a';
    const GOLD = '#ffd452';
    const GOLD_SHADE = '#d9a430';

    // 1. Dark navy boots with gold side buttons & leg peeks (y = 0..9)
    sculptChibiBoots(g, {
        sole: '#0f1430',
        bootDark: NAVY_DARK,
        bootMain: NAVY,
        bootTop: NAVY_HI,
        leg: SKIN,
        sideButton: GOLD,
    });

    // 2. Flared navy bell skirt with fluffy white fur hem, white apron, 4 gold buttons & gold embroidery (y = 8..18)
    for (let y = 8; y <= 18; y++) {
        const t = (y - 8) / 10;
        const rx = 12.6 - t * 4.2;
        const rz = 9.8 - t * 3.0;
        for (let x = -13; x <= 13; x++) {
            for (let z = -10; z <= 10; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y <= 9 || (y === 10 && r2 > 0.76)) {
                    // Fluffy scalloped white fur hem
                    const fluff = (x + z) % 3 === 0 ? WHITE_SHADE : WHITE;
                    g.set(x, y, z, z > 2 ? WHITE_SHADE : fluff);
                } else if (y >= 17) {
                    // Waist belt with gold trim
                    g.set(x, y, z, NAVY_DARK);
                } else if (z < 0 && ax <= 4) {
                    // Crisp white front apron panel
                    g.set(x, y, z, ax === 4 ? WHITE_SHADE : WHITE);
                } else {
                    g.set(x, y, z, (x + y) % 4 === 0 ? NAVY_HI : NAVY);
                }
            }
        }
        // Double-breasted 4 gold buttons on white front apron (y = 12..13 & 15..16)
        if (y === 12 || y === 15) {
            for (const bx of [-2, 2]) {
                for (let z = -10; z <= -2; z++) {
                    if (g.has(bx, y, z)) {
                        g.set(bx, y, z - 1, GOLD);
                        g.set(bx, y + 1, z - 1, GOLD_SHADE);
                        break;
                    }
                }
            }
        }
        // Gold leaf scroll embroidery on navy skirt side panels (y = 11..13)
        if (y >= 11 && y <= 13) {
            for (const bx of [-8, -7, -6, 6, 7, 8]) {
                const isLeaf = (y === 12 && Math.abs(bx) === 7) || (y === 11 && Math.abs(bx) === 8) || (y === 13 && Math.abs(bx) === 6);
                if (!isLeaf) continue;
                for (let z = -10; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        g.set(bx, y, z, GOLD);
                        break;
                    }
                }
            }
        }
    }
    // Crisp 3D golden square belt buckle on front (y = 17..19, x = -2..2)
    for (let bx = -2; bx <= 2; bx++) {
        for (let by = 17; by <= 19; by++) {
            const isHole = Math.abs(bx) <= 0 && by === 18;
            g.set(bx, by, -8, isHole ? NAVY_DARK : GOLD);
        }
    }

    // 3. Navy winter capelet with white fur collar/hem, gold scroll filigree, cuffs, hands & pearl bow (y = 19..26)
    for (let y = 19; y <= 26; y++) {
        const t = (y - 19) / 7;
        const rx = 11.8 - t * 4.6;
        const rz = 9.0 - t * 3.0;
        for (let x = -12; x <= 12; x++) {
            for (let z = -9; z <= 9; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 19 && r2 > 0.62) {
                    g.set(x, y, z, z > 2 ? WHITE_SHADE : WHITE);
                } else if (y === 20 && r2 > 0.78) {
                    g.set(x, y, z, z > 2 ? WHITE_SHADE : WHITE);
                } else if (y >= 25) {
                    g.set(x, y, z, z > 2 ? WHITE_SHADE : WHITE);
                } else {
                    g.set(x, y, z, (x + y) % 5 === 0 ? NAVY_HI : NAVY);
                }
            }
        }
    }
    // Gold capelet scroll embroidery (front & back!)
    for (const side of [-1, 1]) {
        for (const [dx, dy] of [[6, 21], [7, 22], [8, 21], [5, 22]] as const) {
            for (let z = -9; z <= -2; z++) {
                if (g.has(side * dx, dy, z)) { g.set(side * dx, dy, z, GOLD); break; }
            }
            for (let z = 9; z >= 2; z--) {
                if (g.has(side * dx, dy, z)) { g.set(side * dx, dy, z, GOLD); break; }
            }
        }
        // Cute peeking fur cuffs, gold button & hands
        fillEllipsoid(g, side * 11.5, 18.5, -1, 1.8, 1.8, 2.0, (_x, _y, z) => (z > 0 ? WHITE_SHADE : WHITE));
        fillEllipsoid(g, side * 12.0, 16.5, -1.5, 1.4, 1.4, 1.4, (_x, y) => (y < 16 ? SKIN_SHADE : SKIN));
        g.set(side * 12, 19, -3, GOLD);
    }
    // Detailed 3D navy chest ribbon bow & luminous cream-gold pearl brooch (y = 21..25, z = -8..-9)
    for (const side of [-1, 1]) {
        for (let dx = 1; dx <= 4; dx++) {
            for (let dy = 22; dy <= 24; dy++) {
                if (dx === 4 && dy === 24) continue;
                g.set(side * dx, dy, -8, dx === 1 ? NAVY_DARK : NAVY_HI);
                if (dx <= 3) g.set(side * dx, dy, -9, NAVY);
            }
        }
        // Hanging ribbon tails
        g.set(side * 2, 21, -9, NAVY_DARK);
        g.set(side * 2, 20, -9, NAVY);
    }
    // Pearl brooch center
    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = 22; dy <= 24; dy++) {
            const isCenter = dx === 0 && dy === 23;
            g.set(dx, dy, -9, isCenter ? '#fff8d6' : GOLD, isCenter);
        }
    }
    g.set(0, 23, -10, '#fffbe6', true);
    g.set(0, 20, -8, GOLD);

    // 4. High-detail chibi head & sparkling sapphire-blue anime eyes (y = 27..51)
    sculptDetailedChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            lash: '#13162b',
            brow: '#1e2c66',
            topDark: '#0e1d52',
            top: '#15348f',
            mid: '#1b64db',
            bot: '#38b2ff',
            glow: '#94ecff',
        },
        mouth: 'smile',
    });

    // 5. Lush layered indigo crown, protruding bangs & iconic electric-cyan inner cheek curls!
    sculptDetailedHairFrontAndCrown(g, HAIR, {
        partOffsetX: 1,
        bangCenterDipY: 37,
        cheekLockTipY: 23,
        cheekInnerMidColor: '#1e78e8',
        cheekInnerColor: '#36c2ff',
    });
    // Extra inner electric-cyan tucked cheek curl right below cheeks (signature DeepSeek detail!)
    for (const side of [-1, 1]) {
        paintHairRibbon(
            g,
            [
                [side * 11.2, 31.5, -7.2, 1.4, 1.4, 1.3],
                [side * 11.4, 28.0, -7.4, 1.5, 1.5, 1.4],
                [side * 10.6, 25.5, -7.2, 1.3, 1.3, 1.2],
                [side * 12.0, 24.5, -6.8, 1.0, 1.0, 1.0],
            ],
            (t) => (t < 0.35 ? '#1c6be0' : t < 0.7 ? '#26a8ff' : '#5ce0ff'),
        );
    }

    // 6. Multi-strand cascading wavy indigo-to-cyan back & side hair (y = 9..43)
    sculptLayeredWavyBackHair(g, HAIR, { bottomY: 9, sideFlare: 5.0, waveAmp: 1.9 });

    // 7. High wavy side ponytail sweeping out on screen-right (-X, y = 32..49) behind the tilted hat!
    paintHairRibbon(
        g,
        [
            [-12.5, 46, 3.0, 3.4, 3.2, 3.0],
            [-16.5, 43, 3.2, 3.8, 3.6, 3.2],
            [-19.5, 39, 3.0, 3.4, 3.2, 2.8],
            [-22.5, 36.5, 2.5, 2.2, 2.0, 2.0],
            [-24.2, 37.5, 2.2, 1.2, 1.1, 1.1],
        ],
        (t, _x, y, z) => (
            y >= 45 && z < 4 ? HAIR.highlight :
            t < 0.35 ? HAIR.base :
            t < 0.65 ? HAIR.mid :
            t < 0.85 ? HAIR.lower : HAIR.tipGlow
        ),
    );
    // Lower sweeping ponytail wisp
    paintHairRibbon(
        g,
        [
            [-16.5, 41, 4.0, 2.6, 2.6, 2.4],
            [-20.0, 36, 4.2, 2.2, 2.2, 2.0],
            [-22.8, 33, 4.0, 1.4, 1.4, 1.4],
        ],
        (t) => (t < 0.4 ? HAIR.mid : t < 0.75 ? HAIR.lower : HAIR.tipGlow),
    );

    // 8. Scalloped navy-and-white fin-ears & pinched 3D bright-blue butterfly bows with gold pearls!
    for (const side of [-1, 1]) {
        for (let dx = 14; dx <= 22; dx++) {
            const x = side * dx;
            const t = (dx - 14) / 8;
            const topY = Math.round(37 - t * 3);
            const botY = Math.round(34 - t * 2);
            const zSpan = dx <= 18 ? 2 : 1;
            for (let z = -zSpan; z <= zSpan; z++) {
                if (dx >= 21 && z !== 0) continue;
                g.set(x, topY, z, NAVY);
                g.set(x, topY - 1, z, NAVY_HI);
                g.set(x, botY, z, (dx + z) % 2 === 0 ? WHITE : WHITE_SHADE);
            }
        }
        // Sculpted 3D pinched butterfly bow sitting on the fin-ear
        const bx = side * 16.5;
        const by = 39;
        for (let dx = -3; dx <= 3; dx++) {
            for (let dy = -2; dy <= 2; dy++) {
                if (Math.abs(dx) === 0 && Math.abs(dy) >= 2) continue;
                if (Math.abs(dx) === 1 && Math.abs(dy) === 2) continue;
                for (let z = -2; z <= 1; z++) {
                    if (Math.abs(dx) === 3 && (z === -2 || z === 1)) continue;
                    const isCenter = Math.abs(dx) <= 1 && Math.abs(dy) <= 0;
                    const col = isCenter ? GOLD : dy >= 1 ? '#38a6ff' : '#166ef0';
                    g.set(Math.round(bx + dx), by + dy, z, col, isCenter && z === -2);
                }
            }
        }
        g.set(Math.round(bx), by, -3, '#fff099', true);
    }

    // 9. Large iconic curved indigo ahoge sweeping up & screen-left (+X, y = 51..64)
    paintTube(
        g,
        [
            [0.5, 51, 0, 1.3],
            [1.0, 55, 0, 1.5],
            [3.0, 59, 0, 1.8],
            [6.5, 62.5, 0, 1.9],
            [10.5, 62.5, 0, 1.8],
            [13.5, 60, 0, 1.5],
            [14.0, 56.5, 0, 1.2],
            [12.0, 55, 0, 0.9],
        ],
        (t, _x, y, z) => (
            z > 0.6 ? HAIR.shadow :
            t > 0.3 && t < 0.7 && y > 60 ? HAIR.highlight :
            t > 0.2 && t < 0.75 ? HAIR.light : HAIR.base
        ),
    );

    // 10. Tilted mini top hat ("IV" + gold band + white scalloped lace brim + 3 white roses & olive leaves)
    const hx = -8.2;
    const hy = 50.5;
    const hz = -1.5;
    const tilt = 0.34; // leans jauntily toward -X
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    for (let dy = 0; dy <= 11; dy++) {
        const isLace = dy === 0;
        const isBrim = dy === 1;
        const rad = isLace ? 6.8 : isBrim ? 6.0 : 4.5 + dy * 0.06;
        for (let dx = -7; dx <= 7; dx++) {
            for (let dz = -7; dz <= 7; dz++) {
                const d2 = dx * dx + dz * dz;
                if (d2 > rad * rad) continue;
                // Scalloped lace edge on bottom brim
                if (isLace && d2 > 34 && (Math.round(Math.atan2(dz, dx) * 6) & 1) === 0) continue;
                const wx = Math.round(hx + dx * ct - dy * st);
                const wy = Math.round(hy + dx * st + dy * ct);
                const wz = Math.round(hz + dz);
                if (wy > 64) continue;
                let col = NAVY;
                if (isLace) col = WHITE;
                else if (isBrim) col = d2 > 22 ? GOLD : NAVY_DARK;
                else if (dy === 2 || dy === 3) col = dy === 2 ? GOLD_SHADE : GOLD;
                else if (dy === 11) col = NAVY_HI;
                else if (dz < -2 && dy >= 5 && dy <= 9) col = NAVY_DARK;
                g.set(wx, wy, wz, col);
            }
        }
    }
    // Crisp golden "IV" emblem cleanly laid across front cylinder of tilted hat
    const ivPts: readonly (readonly [number, number])[] = [
        // I (viewer's left = +dx)
        [2, 5], [2, 6], [2, 7], [2, 8], [2, 9],
        // V (viewer's right = -dx) — clean connected diagonal strokes
        [0, 9], [0, 8], [0, 7], [-1, 6], [-1, 5], [-2, 6], [-2, 7], [-3, 8], [-3, 9],
    ];
    for (const [dx, dy] of ivPts) {
        const wx = Math.round(hx + dx * ct - dy * st);
        const wy = Math.round(hy + dx * st + dy * ct);
        g.set(wx, wy, Math.round(hz - 4.7), '#ffe478', true);
        g.set(wx, wy, Math.round(hz - 4.0), '#d9a430');
    }
    // Three white roses with olive leaves along the front brim
    const roseCenters: readonly (readonly [number, number, number])[] = [
        [-2.8, 2.5, -5.2], [0.0, 2.8, -5.5], [2.6, 2.5, -5.0],
    ];
    for (const [rdx, rdy, rdz] of roseCenters) {
        const rx = hx + rdx * ct - rdy * st;
        const ry = hy + rdx * st + rdy * ct;
        const rz = hz + rdz;
        fillEllipsoid(g, rx, ry, rz, 1.5, 1.5, 1.2, (x, y) => (
            Math.round(x + y) % 2 === 0 ? WHITE : '#e2eaf8'
        ));
    }
    // Olive leaves tucked under the roses
    for (const [ldx, ldy] of [[-4.4, 1.8], [-1.4, 1.5], [1.4, 1.5], [4.2, 1.8]] as const) {
        const lx = Math.round(hx + ldx * ct - ldy * st);
        const ly = Math.round(hy + ldx * st + ldy * ct);
        g.set(lx, ly, Math.round(hz - 5.2), '#8aa844');
        g.set(lx, ly - 1, Math.round(hz - 5.2), '#6c8732');
    }

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * High-Detail Hero 2: 银鳞龙 (regenerated from legacy ChatGPT dragon model & `chatgpt-dragon-hd.png`).
 * Features:
 *   - Curved ribbed silver-lavender dragon horns + delicate silver ahoge
 *   - Pointed elf ears + sculpted white coiled rose-knot hair ornament with pearl & silver tassel (-X)
 *   - Billowing silver-white & pale-lavender layered wavy hair with soft violet jewel eyes
 *   - Ceremonial white slit gown with rose-knot waist ornaments, hanging silver tassels, silver dragon wings
 *   - Curled scaly silver dragon tail + cute floating pale-cyan ghost buddy
 */
export function buildTestDragonGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#9a94b8',
        shadow: '#b8b3d4',
        base: '#e5e2f5',
        light: '#f3f1fc',
        highlight: '#ffffff',
        mid: '#dcd8ed',
        lower: '#cbc6e3',
        tip: '#beb8d9',
        tipGlow: '#f6f5ff',
    };
    const DRESS_W = '#f7f7ff';
    const DRESS_MID = '#e2e0f0';
    const DRESS_SHADE = '#b8b4d0';
    const SILVER_LINE = '#7b7899';

    // 1. White strapped shoes & legs (y = 0..9)
    sculptChibiBoots(g, {
        sole: '#696682',
        bootDark: DRESS_SHADE,
        bootMain: DRESS_MID,
        bootTop: DRESS_W,
        leg: SKIN,
        thighBand: SILVER_LINE,
    });

    // 2. Layered ceremonial silver-white gown with front leg slit (+X), rose-knot ornaments & tassels (y = 8..26)
    for (let y = 8; y <= 18; y++) {
        const t = (y - 8) / 10;
        const rx = 12.6 - t * 4.4;
        const rz = 9.6 - t * 3.0;
        for (let x = -13; x <= 13; x++) {
            for (let z = -10; z <= 10; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                // Signature right-leg (+X) dress slit showing skin
                if (z < -2 && x >= 2 && x <= 5 && y <= 14) {
                    g.set(x, y, z, x === 5 ? SKIN_SHADE : SKIN);
                    continue;
                }
                let col = DRESS_W;
                if (y <= 9 && r2 > 0.72) col = DRESS_SHADE;
                else if (y === 18) col = Math.abs(x) <= 3 && z < 0 ? '#c4b8f0' : SILVER_LINE;
                else if (z > 2) col = DRESS_MID;
                else if ((x + y) % 5 === 0) col = DRESS_MID;
                g.set(x, y, z, col);
            }
        }
    }
    // Bodice & high white Mandarin-style collar (y = 19..26)
    for (let y = 19; y <= 26; y++) {
        const t = (y - 19) / 7;
        const rx = 8.4 - t * 2.2;
        const rz = 6.8 - t * 1.6;
        for (let x = -9; x <= 9; x++) {
            for (let z = -7; z <= 7; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isBareShoulder = y >= 23 && y <= 25 && Math.abs(x) >= 5 && z < 1;
                const isCollar = y >= 25 && Math.abs(x) <= 4;
                let col = isBareShoulder ? SKIN : isCollar ? DRESS_W : z > 1 ? DRESS_MID : DRESS_W;
                if (y === 24 && Math.abs(x) <= 3 && z <= -5) col = SILVER_LINE;
                g.set(x, y, z, col);
            }
        }
    }
    // Flared white ceremonial sleeves & peeking hands
    for (const side of [-1, 1]) {
        paintTube(
            g,
            [
                [side * 7.5, 22, -1, 2.2],
                [side * 10.2, 18.5, -1, 2.6],
                [side * 12.2, 16.5, -1, 2.2],
            ],
            (_t, _x, _y, z) => (z > 0.5 ? DRESS_SHADE : DRESS_W),
        );
        fillEllipsoid(g, side * 13.0, 15.8, -1.5, 1.5, 1.3, 1.3, (_x, y) => (y < 15.5 ? SKIN_SHADE : SKIN));
    }
    // Rose-knot ornaments on waist & dress hem + hanging silver tassels
    for (const [rx, ry, rz] of [[5, 18, -7.5], [-5, 18, -7.5], [-3, 10, -9.2]] as const) {
        fillEllipsoid(g, rx, ry, rz, 1.8, 1.8, 1.1, (x, y) => (
            (Math.round(x) + Math.round(y)) % 2 === 0 ? WHITE : SILVER_LINE
        ));
    }
    for (let y = 12; y <= 17; y++) {
        g.set(-6, y, -8, y === 17 || y === 14 ? SILVER_LINE : DRESS_MID);
        if (y >= 14) g.set(-4, y, -8, SILVER_LINE);
    }

    // 3. High-detail chibi head & soft shimmering violet eyes (y = 27..51)
    sculptDetailedChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            lash: '#2d2345',
            brow: '#6d648c',
            topDark: '#4f3a85',
            top: '#6e56ad',
            mid: '#947cd4',
            bot: '#b9a6f0',
            glow: '#e8dfff',
        },
        mouth: 'smile',
    });

    // 4. Silvery-white layered crown, bangs & sweeping cheek locks
    sculptDetailedHairFrontAndCrown(g, HAIR, {
        bangCenterDipY: 36,
        cheekLockTipY: 22,
    });
    sculptLayeredWavyBackHair(g, HAIR, { bottomY: 9, sideFlare: 5.4, waveAmp: 2.0 });

    // 5. Pointed elf ears protruding cleanly at temples (x = ±14..±19, y = 35..39)
    for (const side of [-1, 1]) {
        for (let dx = 14; dx <= 19; dx++) {
            const x = side * dx;
            const t = (dx - 14) / 5;
            const topY = Math.round(38 - t * 0.5);
            const botY = Math.round(35 + t * 2.5);
            for (let y = botY; y <= topY; y++) {
                g.set(x, y, -3, y === botY && dx <= 16 ? BLUSH_MID : dx >= 18 ? SKIN_SHADE : SKIN);
                if (dx <= 17) g.set(x, y, -2, SKIN_SHADE);
            }
        }
    }

    // 6. Sculpted white coiled rose-knot hair clip with silver pearl & hanging tassel (-X, proud on hair surface!)
    fillEllipsoid(g, -13.2, 43.8, -8.8, 3.2, 3.2, 1.5, (x, y) => {
        const d = Math.hypot(x + 13.2, y - 43.8);
        return Math.round(d * 1.65) % 2 === 0 ? WHITE : SILVER_LINE;
    });
    for (let y = 32; y <= 40; y++) {
        const col = y === 39 || y === 37 ? WHITE : y <= 35 ? DRESS_W : SILVER_LINE;
        g.set(-13, y, -9, col);
        if (y <= 35) g.set(-14, y, -9, DRESS_MID);
    }

    // 7. Curved ribbed silver-lavender dragon horns (y = 49..64) & delicate silver ahoge
    for (const side of [-1, 1]) {
        paintTube(
            g,
            [
                [side * 8.2, 49.5, -1.0, 3.2],
                [side * 10.8, 53.5, -1.0, 2.7],
                [side * 10.5, 57.5, -0.5, 2.1],
                [side * 9.0, 61.0, 0.0, 1.5],
                [side * 9.8, 63.8, 0.0, 0.9],
            ],
            (t, _x, y, z) => {
                const isRib = Math.round(y) % 3 === 0;
                if (isRib) return '#8d86b0';
                if (z > 0.6) return '#b6afd4';
                return t > 0.55 ? WHITE : '#dfdcf2';
            },
        );
    }
    paintTube(
        g,
        [[0, 51, 0, 1.1], [0, 55, 0, 1.2], [2.2, 59, 0, 1.2], [5.0, 58.5, 0, 1.0], [4.5, 56.5, 0, 0.8]],
        (_t, _x, _y, z) => (z > 0.5 ? HAIR.shadow : WHITE),
    );

    // 8. Sculpted silver-white dragon wings peeking cleanly behind shoulders (x = ±10..±23, y = 20..33)
    for (const side of [-1, 1]) {
        for (let dx = 10; dx <= 23; dx++) {
            const t = (dx - 10) / 13;
            const topY = Math.round(29 + Math.sin(t * Math.PI * 0.72) * 4.0 - t * 3.5);
            const botY = Math.round(23 - Math.sin(t * Math.PI) * 3.5 - t * 2.0);
            const wz = Math.round(3 + t * 4);
            for (let y = botY; y <= topY; y++) {
                const isEdge = y === topY || dx === 23 || (dx === 16 && y >= botY + 2);
                g.set(side * dx, y, wz, isEdge ? SILVER_LINE : DRESS_SHADE);
                g.set(side * dx, y, wz - 1, isEdge ? DRESS_W : DRESS_MID);
            }
        }
    }

    // 9. Curled scaly silver dragon tail curving behind & sweeping out around legs
    paintTube(
        g,
        [
            [0, 10, 8, 2.5], [-6, 9, 10, 2.6], [-12, 10, 9, 2.6],
            [-16, 12.5, 6, 2.4], [-17, 16, 3, 2.0], [-14.5, 18.5, 2, 1.5],
        ],
        (_t, x, y, z) => ((Math.round(x) + Math.round(y)) % 2 === 0 ? WHITE : z > 7 ? '#b3add0' : '#d5d0eb'),
    );
    // Secondary tail tip peeking on screen-left (+X) matching HD silhouette
    paintTube(
        g,
        [[6, 8, 8, 2.0], [11.5, 7, 6, 1.8], [15.5, 8.5, 4, 1.5], [14.0, 10.5, 3, 1.1]],
        (_t, x, y) => ((Math.round(x) + Math.round(y)) % 2 === 0 ? WHITE : '#cbc6e3'),
    );

    // 10. Cute hovering pale-cyan mini ghost buddy beside her shoulder (-X, y = 27..35)
    fillEllipsoid(g, -20.5, 31.5, -2.5, 3.6, 3.6, 2.8, (_x, y, z) => (
        y <= 28.5 ? '#a2d2f7' : z < -4 ? '#effaff' : '#d4eeff'
    ), true);
    // Wispy ghost tail tip pointing outward
    paintTube(
        g,
        [[-23.5, 30.5, -2.5, 1.8], [-25.5, 31.2, -2.5, 1.1]],
        () => '#b8e0ff',
        true,
    );
    // Cute twin dark oval ghost eyes
    for (const gx of [-19, -21]) {
        g.set(gx, 32, -5, '#3b4a6e');
        g.set(gx, 31, -5, '#3b4a6e');
    }

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * High-Detail Hero 3: 小书灵 (regenerated from legacy Claude scholar model & `claude-book-hd.png`).
 * Features:
 *   - Flowing silky copper-ginger long hair with separated cascading strands & golden highlights
 *   - Large sculpted terracotta-orange daisy hair ornament with golden center & twin cream/olive ribbon tails (-X)
 *   - Warm sparkling amber-gold eyes & serene gentle smile
 *   - Cream & dark-olive scholar dress with 4-button corset belt, hanging orange sash, floral capelet,
 *     laced cream boots, and a closed 3D brown spellbook with glowing gold starburst held at front-left (+X)
 */
export function buildTestBookGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#78280e',
        shadow: '#a83c16',
        base: '#d45c26',
        light: '#eb7838',
        highlight: '#ffb46e',
        mid: '#c9511e',
        lower: '#b54316',
        tip: '#9e3610',
        tipGlow: '#e8783a',
    };
    const CREAM = '#f5ecd8';
    const CREAM_SHADE = '#d9ccb0';
    const OLIVE = '#323626';
    const OLIVE_HI = '#4a5039';
    const ORANGE = '#e05d22';
    const GOLD = '#ffd452';

    // 1. Laced cream scholar boots (y = 0..8)
    sculptChibiBoots(g, {
        sole: '#543f2d',
        bootDark: '#8a735c',
        bootMain: CREAM_SHADE,
        bootTop: CREAM,
        leg: CREAM,
        legShade: CREAM_SHADE,
        laces: '#5e4632',
    });

    // 2. Layered cream & dark-olive scholar dress with gold-buttoned corset & hanging orange sash (y = 8..18)
    for (let y = 8; y <= 18; y++) {
        const t = (y - 8) / 10;
        const rx = 12.8 - t * 4.4;
        const rz = 9.8 - t * 3.0;
        for (let x = -13; x <= 13; x++) {
            for (let z = -10; z <= 10; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y >= 16) {
                    // Dark olive corset waist belt
                    g.set(x, y, z, OLIVE);
                } else if (y === 8) {
                    g.set(x, y, z, CREAM_SHADE);
                } else if (z < 0 && ax <= 5 - Math.floor(t * 2)) {
                    // Pleated cream center panel
                    g.set(x, y, z, ax % 2 === 0 ? CREAM : CREAM_SHADE);
                } else {
                    // Dark olive outer dress panels with cream ruffled under-trim
                    const isUnderRuffle = y === 9 && r2 > 0.72;
                    g.set(x, y, z, isUnderRuffle ? CREAM : (x + y) % 4 === 0 ? OLIVE_HI : OLIVE);
                }
            }
        }
        // Gold corset buttons (y = 16..18)
        if (y === 16 || y === 18) {
            for (const bx of [-2, 2]) {
                for (let z = -10; z <= -2; z++) {
                    if (g.has(bx, y, z)) { g.set(bx, y, z - 1, GOLD); break; }
                }
            }
        }
        // Orange floral medallions on lower skirt sides
        if (y === 12 || y === 13) {
            for (const bx of [-7, 7]) {
                for (let z = -10; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        g.set(bx, y, z, ORANGE);
                        if (y === 12) g.set(bx, y, z - 1, GOLD);
                        break;
                    }
                }
            }
        }
    }
    // Hanging terracotta-orange sash ribbon on front-right (-X, y = 9..17)
    for (let y = 9; y <= 17; y++) {
        const sx = y <= 12 ? -3 : -2;
        g.set(sx, y, -8, ORANGE);
        g.set(sx - 1, y, -8, y <= 11 ? '#b84214' : ORANGE);
        if (y >= 15) g.set(sx, y, -9, ORANGE);
    }

    // 3. Cream scholar capelet with orange daisy collar brooch, dark bow & puffed sleeves (y = 19..26)
    for (let y = 19; y <= 26; y++) {
        const t = (y - 19) / 7;
        const rx = 11.4 - t * 4.4;
        const rz = 8.6 - t * 2.8;
        for (let x = -12; x <= 12; x++) {
            for (let z = -9; z <= 9; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isTrim = y === 20 && r2 > 0.74;
                const isBow = y >= 21 && y <= 24 && z < -4 && Math.abs(x) <= 2;
                g.set(x, y, z, isBow ? OLIVE : isTrim ? '#c49654' : z > 2 ? CREAM_SHADE : CREAM);
            }
        }
    }
    // Orange flower brooch at neck
    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = 24; dy <= 25; dy++) {
            g.set(dx, dy, -8, dx === 0 && dy === 25 ? GOLD : ORANGE);
        }
    }
    // Right arm (-X) hanging gently with ruffled cuff
    paintTube(
        g,
        [[-7.5, 22, -1, 2.2], [-10.0, 18.5, -1, 2.3], [-11.4, 16.5, -1.5, 1.8]],
        (_t, _x, _y, z) => (z > 0.5 ? CREAM_SHADE : CREAM),
    );
    fillEllipsoid(g, -12.2, 15.5, -2.0, 1.4, 1.3, 1.3, (_x, y) => (y < 15 ? SKIN_SHADE : SKIN));

    // Left arm (+X) cradling closed 3D brown leather spellbook with glowing gold starburst!
    paintTube(
        g,
        [[7.5, 22, -1, 2.2], [9.5, 18.5, -3.5, 2.2], [7.5, 17.0, -6.5, 1.8]],
        () => CREAM,
    );
    // 3D tilted leather spellbook (x = 4..10, y = 16..24, z = -10..-6)
    for (let bx = 4; bx <= 10; bx++) {
        for (let by = 16; by <= 24; by++) {
            for (let bz = -10; bz <= -6; bz++) {
                const isPages = bx === 4 || by === 24;
                const isGoldTrim = (bx === 5 || bx === 10 || by === 16 || by === 23) && bz === -10;
                const col = isPages
                    ? (bz === -10 ? CREAM_SHADE : '#fff8e6')
                    : isGoldTrim
                        ? '#c49038'
                        : bz === -10
                            ? '#59331e'
                            : '#402212';
                g.set(bx, by, bz, col);
            }
        }
    }
    // Glowing golden starburst emblem on front cover
    const starPts: readonly (readonly [number, number])[] = [
        [7, 20], [7, 21], [7, 22], [7, 19], [7, 18], [6, 20], [8, 20], [9, 20], [6, 21], [8, 19], [6, 19], [8, 21],
    ];
    for (const [sx, sy] of starPts) {
        g.set(sx, sy, -10, sx === 7 && sy === 20 ? '#fff6b8' : GOLD, true);
    }
    // Hand cradling bottom of book
    fillEllipsoid(g, 6.2, 16.2, -9.2, 1.8, 1.3, 1.3, () => SKIN);

    // 4. High-detail chibi head & warm sparkling amber-gold eyes (y = 27..51)
    sculptDetailedChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            lash: '#3b180b',
            brow: '#7d2f12',
            topDark: '#5e2708',
            top: '#8c440c',
            mid: '#cf7c19',
            bot: '#f2b130',
            glow: '#ffec8c',
        },
        mouth: 'petite',
        mouthColor: '#b56a62',
    });

    // 5. Lush silky copper-ginger crown, parted bangs & flowing cascading multi-strand hair!
    // Slight crownLift = 3 so Book stays tall & plush (~1.25m) without tall horns/hat
    sculptDetailedHairFrontAndCrown(g, HAIR, {
        crownLift: 3,
        bangCenterDipY: 37,
        cheekLockTipY: 23,
    });
    sculptLayeredWavyBackHair(g, HAIR, { bottomY: 9, sideFlare: 5.2, waveAmp: 1.7 });

    // Extra sweeping silky outer hair tips framing both sides cleanly (matching `claude-book-hd.png`)
    for (const side of [-1, 1]) {
        paintHairRibbon(
            g,
            [
                [side * 14.5, 36, -3.5, 2.2, 2.4, 2.2],
                [side * 16.5, 26, -3.0, 2.4, 2.5, 2.2],
                [side * 19.0, 17, -2.0, 2.0, 2.2, 1.8],
                [side * 21.0, 11.5, -1.5, 1.2, 1.3, 1.2],
            ],
            (t) => (t < 0.35 ? HAIR.base : t < 0.7 ? HAIR.mid : HAIR.tip),
        );
    }

    // 6. Large sculpted orange daisy flower + golden center + twin cream/olive ribbon tails (-X, proud on temple hair!)
    const fx = -13.2;
    const fy = 47.8;
    const fz = -9.2;
    for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -4; dy <= 4; dy++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > 18) continue;
            // Carve petal notches around the outer daisy ring
            const ang = Math.atan2(dy, dx);
            const petalWave = Math.cos(ang * 8);
            if (d2 > 11 && petalWave < -0.1) continue;
            const isCenter = d2 <= 3.2;
            const isEdge = d2 > 12;
            const wx = Math.round(fx + dx);
            const wy = Math.round(fy + dy);
            const wz = Math.round(fz + Math.max(0, -dx * 0.35));
            g.set(wx, wy, wz, isCenter ? GOLD : isEdge ? '#ff8438' : ORANGE, isCenter);
            g.set(wx, wy, wz + 1, isCenter ? '#d9a42e' : '#8f2e0e');
        }
    }
    // Twin cream & dark-olive ribbon tails hanging down gracefully from the daisy
    paintHairRibbon(
        g,
        [[-13.8, 43.5, -8.5, 1.4, 1.5, 1.1], [-15.8, 38.5, -8.0, 1.6, 1.5, 1.0], [-16.8, 33.8, -7.5, 1.3, 1.3, 0.9]],
        (_t, x) => (Math.round(x) <= -16 ? OLIVE : CREAM),
    );
    paintHairRibbon(
        g,
        [[-15.0, 43.0, -7.0, 1.4, 1.4, 1.0], [-18.0, 39.0, -6.4, 1.5, 1.4, 0.9], [-19.4, 36.0, -6.0, 1.2, 1.2, 0.8]],
        (_t, _x, y) => (Math.round(y) % 3 === 0 ? OLIVE : CREAM_SHADE),
    );

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * High-Detail Hero 4: 星瞳猫 (regenerated from legacy Gemini cat model & `gemini-cat-hd.png`).
 * Features:
 *   - Periwinkle-blue → lavender → orchid-pink gradient wavy long hair + twin side hair buns
 *   - Fluffy 3D cat ears with scalloped white fur tufts & soft pink inner triangles + periwinkle ahoge
 *   - Glowing iridescent 4-point cyan-to-lavender star hairpin (-X)
 *   - Iconic heterochromia eyes (crimson-rose left +X, golden-amber right -X) & cute `:3` cat mouth
 *   - Dark starlight cutout outfit with white ruffled petticoat, gold-trimmed skirt tails, glowing star gems,
 *     white ruffled socks, dark boots, and curled gradient cat tail
 */
export function buildTestCatGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#4d58b5',
        shadow: '#616fd1',
        base: '#7a8bf0',
        light: '#94a6ff',
        highlight: '#c4d2ff',
        mid: '#9f7ef2',
        lower: '#c980f2',
        tip: '#e694f5',
        tipGlow: '#ffbdf8',
    };
    const NIGHT = '#211f45';
    const NIGHT_HI = '#363269';
    const LAVENDER = '#dcd4ff';
    const CYAN = '#6cf5ff';
    const GOLD = '#f0cc75';

    // 1. Dark boots with lavender soles, white ruffled socks & thigh band (y = 0..9)
    sculptChibiBoots(g, {
        sole: '#9888e8',
        bootDark: '#171530',
        bootMain: '#2b2754',
        bootTop: WHITE,
        leg: SKIN,
        thighBand: NIGHT,
    });
    // Fluffy white sock cuffs at y = 5..7
    for (const side of [-1, 1]) {
        fillEllipsoid(g, side * 4, 6.2, -1.5, 2.4, 1.5, 2.8, (_x, _y, z) => (z > 0 ? WHITE_SHADE : WHITE));
    }

    // 2. Dark starlight gothic dress with white ruffled petticoat, gold-trimmed split skirt & star gems (y = 8..26)
    for (let y = 8; y <= 18; y++) {
        const t = (y - 8) / 10;
        const rx = 12.2 - t * 4.4;
        const rz = 9.4 - t * 3.0;
        for (let x = -13; x <= 13; x++) {
            for (let z = -10; z <= 10; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y <= 10 && r2 > 0.65) {
                    // White ruffled petticoat hem
                    g.set(x, y, z, (x + z) % 2 === 0 ? WHITE : WHITE_SHADE);
                } else if (y === 11 && r2 > 0.78 && Math.abs(x) >= 3) {
                    g.set(x, y, z, GOLD);
                } else if (y === 17 || y === 18) {
                    // Lavender sash & subtle midriff cutout detail
                    g.set(x, y, z, z < -3 && ax <= 2 ? SKIN : '#9c7ce6');
                } else {
                    g.set(x, y, z, (x + y) % 4 === 0 ? NIGHT_HI : NIGHT);
                }
            }
        }
    }
    // Starlight bodice (y = 19..26)
    for (let y = 19; y <= 26; y++) {
        const t = (y - 19) / 7;
        const rx = 8.4 - t * 2.2;
        const rz = 6.6 - t * 1.6;
        for (let x = -9; x <= 9; x++) {
            for (let z = -7; z <= 7; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isBareShoulder = y >= 23 && y <= 25 && Math.abs(x) >= 5 && z < 1;
                const isTrim = y === 22 && z < 0 && Math.abs(x) <= 4;
                g.set(x, y, z, isBareShoulder ? SKIN : isTrim ? WHITE : NIGHT);
            }
        }
    }
    // Glowing 4-point cyan star gems on chest & waist
    for (const sy of [23, 18]) {
        const sz = sy === 23 ? -7 : -8;
        g.set(0, sy, sz, '#e0ffff', true);
        g.set(0, sy + 1, sz, CYAN, true);
        g.set(0, sy - 1, sz, CYAN, true);
        g.set(-1, sy, sz, CYAN, true);
        g.set(1, sy, sz, CYAN, true);
    }
    // Flared dark starlight sleeves with white cuffs, gold edge & cute hands
    for (const side of [-1, 1]) {
        paintTube(
            g,
            [[side * 7.5, 22, -1, 2.2], [side * 10.5, 18.5, -1, 2.6], [side * 12.2, 16.5, -1, 2.4]],
            (t, _x, y) => (t > 0.72 ? WHITE : y < 17.5 ? GOLD : NIGHT),
        );
        fillEllipsoid(g, side * 13.0, 15.8, -1.5, 1.4, 1.3, 1.3, (_x, y) => (y < 15.5 ? SKIN_SHADE : SKIN));
    }

    // 3. High-detail chibi head with iconic heterochromia eyes (crimson +X, gold -X) & `:3` cat mouth!
    sculptDetailedChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            lash: '#241430',
            brow: '#584c9e',
            topDark: '#6b1236',
            top: '#a31c4f',
            mid: '#db3770',
            bot: '#ff6ca0',
            glow: '#ffd0e2',
        },
        rightEye: {
            lash: '#241430',
            brow: '#584c9e',
            topDark: '#6b3e0a',
            top: '#a66812',
            mid: '#de9a1f',
            bot: '#f7c842',
            glow: '#fff3a8',
        },
        mouth: 'cat_w',
    });

    // 4. Periwinkle-to-orchid layered wavy hair + twin sculpted side hair buns!
    sculptDetailedHairFrontAndCrown(g, HAIR, {
        bangCenterDipY: 36,
        cheekLockTipY: 22,
        sideCurlOutward: false,
    });
    sculptLayeredWavyBackHair(g, HAIR, { bottomY: 9, sideFlare: 5.4, waveAmp: 2.0 });

    // Twin cute braided side hair buns right below the cat ears (x = ±15.5, y = 44, z = -1)
    for (const side of [-1, 1]) {
        fillEllipsoid(g, side * 15.5, 44.5, -1.0, 3.2, 3.4, 3.0, (x, y, z) => {
            const groove = (Math.round(x) + Math.round(y)) % 3 === 0;
            if (y >= 46.5 && z < 0) return HAIR.highlight;
            return groove ? HAIR.shadow : HAIR.base;
        });
        // Cute little wisp curling beneath each bun
        paintTube(
            g,
            [[side * 16.5, 41.5, -1, 1.4], [side * 18.8, 39.8, -1, 1.0]],
            () => HAIR.light,
        );
    }

    // 5. Large fluffy 3D cat ears with scalloped white tufts & pink inner triangles (y = 48..60)
    for (const side of [-1, 1]) {
        for (let dy = 0; dy <= 11; dy++) {
            const halfW = Math.round(5.4 - dy * 0.44);
            const cx = side * (9.2 + dy * 0.2);
            const depth = dy <= 5 ? 3 : dy <= 9 ? 2 : 1;
            for (let dx = -halfW; dx <= halfW; dx++) {
                const isInner = dy >= 1 && dy <= 8 && Math.abs(dx) <= Math.max(0, halfW - 1);
                const isWhiteTuft = isInner && dy <= 4 && Math.abs(dx) >= halfW - 2;
                const innerCol = isWhiteTuft ? WHITE : '#ffbac9';
                for (let dz = -depth; dz <= depth; dz++) {
                    if (Math.abs(dx) === halfW && Math.abs(dz) === depth) continue;
                    const col = dz < 0 && isInner ? innerCol : dz > 0 ? HAIR.deep : dy >= 8 ? HAIR.light : HAIR.base;
                    g.set(Math.round(cx + dx), 48 + dy, -1 + dz, col);
                }
            }
        }
    }

    // 6. Glowing iridescent 4-point star hairpin standing proud on screen-right (-X, y = 42..51)
    const sx = -11.5;
    const sy = 46.5;
    const sz = -11;
    for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -4; dy <= 4; dy++) {
            const manh = Math.abs(dx) + Math.abs(dy);
            if (manh > 4) continue;
            if (Math.abs(dx) >= 2 && Math.abs(dy) >= 2) continue;
            const col = manh === 0 ? '#ffffff' : dx + dy > 0 ? CYAN : '#b39eff';
            const wx = Math.round(sx + dx);
            const wy = Math.round(sy + dy);
            g.set(wx, wy, sz, col, true);
            g.set(wx, wy, sz + 1, NIGHT);
        }
    }

    // 7. Curled periwinkle ahoge centered between the cat ears (y = 51..61)
    paintTube(
        g,
        [[0, 51, 0, 1.2], [0.5, 55, 0, 1.3], [-0.5, 59, 0, 1.4], [-3.8, 60.5, 0, 1.3], [-6.0, 58.0, 0, 1.0]],
        (_t, _x, y, z) => (z > 0.5 ? HAIR.shadow : y >= 58 ? HAIR.highlight : HAIR.base),
    );

    // 8. Lush curled gradient periwinkle-to-orchid cat tail sweeping behind & up on screen-right (-X)
    paintTube(
        g,
        [
            [0, 10, 8, 2.4], [-5.5, 8.5, 10, 2.6], [-11, 9, 9, 2.8],
            [-15.5, 12, 6, 2.9], [-16.5, 16, 3.5, 2.7], [-14.0, 19, 3, 2.1],
        ],
        (t, _x, y, _z, _cx, cy) => (
            t >= 0.52 ? (y > cy ? HAIR.tipGlow : HAIR.tip) : (y > cy ? HAIR.light : HAIR.base)
        ),
    );
    // Tiny dangling star charm on left skirt tail (+X)
    g.set(11, 10, -2, LAVENDER, true);
    g.set(11, 9, -2, '#e694f5', true);

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * High-Detail Hero 5: 金斧姬 (regenerated from legacy Grok axe model & `grok-axe-hd.png`).
 * Features:
 *   - Honey-blonde layered wavy hair with high billowing twintails, gothic black ribbon bows,
 *     cute bat-wing accent (+X), tilted black-and-gold `Ø` gothic crown (-X), & huge golden ahoge
 *   - Pointed elf ears, sparkling sapphire-blue eyes & mischievous vampire-fang smile
 *   - Black-and-crimson gothic battle dress with crimson upturned collar, black neck bow,
 *     gold `Ø` waist buckle, gold skirt embroidery, crimson petticoat lining, dark stockings
 *   - Giant black-and-gold double battleaxe with glowing golden X centerpiece held on screen-right (-X)
 */
export function buildTestAxeGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#a66b1c',
        shadow: '#cc8c29',
        base: '#f2bd52',
        light: '#ffd573',
        highlight: '#fff0a8',
        mid: '#e8ad41',
        lower: '#dba035',
        tip: '#f5c762',
        tipGlow: '#ffe899',
    };
    const OBSIDIAN = '#1f1b26';
    const OBSIDIAN_HI = '#332d3d';
    const OBSIDIAN_DARK = '#131018';
    const CRIMSON = '#9e1d36';
    const CRIMSON_HI = '#c72a47';
    const GOLD = '#f5c84c';
    const GOLD_HI = '#ffe88c';

    // 1. Black strapped gothic shoes with gold buckles & dark sheer stockings (y = 0..9)
    sculptChibiBoots(g, {
        sole: OBSIDIAN_DARK,
        bootDark: OBSIDIAN_DARK,
        bootMain: OBSIDIAN,
        bootTop: OBSIDIAN_HI,
        leg: '#5e4b4a',
        legShade: '#423333',
        sideButton: GOLD,
    });

    // 2. Black-and-crimson gothic dress with crimson petticoat lining, gold embroidery & gold Ø buckle (y = 8..26)
    for (let y = 8; y <= 18; y++) {
        const t = (y - 8) / 10;
        const rx = 13.0 - t * 4.6;
        const rz = 9.8 - t * 3.0;
        for (let x = -13; x <= 13; x++) {
            for (let z = -10; z <= 10; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y <= 9 || (y === 10 && r2 > 0.78)) {
                    // Rich crimson inner skirt lining peeking underneath
                    g.set(x, y, z, y === 8 ? '#781426' : CRIMSON);
                } else if (y === 11 && r2 > 0.80 && (x + z) % 2 === 0) {
                    // Gold baroque embroidery along black skirt hem
                    g.set(x, y, z, GOLD);
                } else if (y >= 17) {
                    g.set(x, y, z, OBSIDIAN_DARK);
                } else {
                    g.set(x, y, z, (x + y) % 4 === 0 ? OBSIDIAN_HI : OBSIDIAN);
                }
            }
        }
    }
    // Iconic gold Ø waist buckle (y = 16..19, x = -2..2, z = -8)
    for (let bx = -2; bx <= 2; bx++) {
        for (let by = 16; by <= 20; by++) {
            const isRing = (Math.abs(bx) === 2 && by >= 17 && by <= 19) || (Math.abs(bx) <= 1 && (by === 16 || by === 20));
            const isSlash = bx + (by - 18) === 0;
            if (isRing || isSlash) g.set(bx, by, -8, GOLD);
        }
    }
    // Gothic bodice, white lace neckline, black chest bow & upturned crimson vampire collar (y = 19..26)
    for (let y = 19; y <= 26; y++) {
        const t = (y - 19) / 7;
        const rx = 8.8 - t * 2.2;
        const rz = 6.8 - t * 1.4;
        for (let x = -9; x <= 9; x++) {
            for (let z = -7; z <= 7; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isLace = y === 24 && z < -2 && Math.abs(x) <= 5;
                const isCollar = y >= 25 && (Math.abs(x) >= 3 || z >= 1);
                g.set(x, y, z, isCollar ? CRIMSON_HI : isLace ? WHITE : OBSIDIAN);
            }
        }
    }
    // Flared high vampire collar tips extending past shoulders
    for (const side of [-1, 1]) {
        for (let dx = 6; dx <= 9; dx++) {
            g.set(side * dx, 26, -2, CRIMSON_HI);
            g.set(side * dx, 25, -2, CRIMSON);
            g.set(side * dx, 26, -1, CRIMSON);
        }
    }
    // Black ribbon bow at chest
    for (let bx = -3; bx <= 3; bx++) {
        for (let by = 22; by <= 24; by++) {
            if (Math.abs(bx) === 0 && by === 24) continue;
            g.set(bx, by, -8, Math.abs(bx) <= 1 ? OBSIDIAN_DARK : OBSIDIAN_HI);
        }
    }
    // Sleeves with gold trim, white ruffled cuffs & hands
    for (const side of [-1, 1]) {
        paintTube(
            g,
            [[side * 7.5, 22, -1, 2.2], [side * 10.5, 19, -1.5, 2.4], [side * 12.2, 17, -2.5, 2.0]],
            (t) => (t > 0.75 ? WHITE : t > 0.6 ? GOLD : OBSIDIAN),
        );
        fillEllipsoid(g, side * 13.0, 16.5, -3.2, 1.4, 1.3, 1.3, (_x, y) => (y < 16 ? SKIN_SHADE : SKIN));
    }

    // 3. High-detail chibi head, sparkling sapphire-blue eyes & cute vampire fang smile!
    sculptDetailedChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            lash: '#171526',
            brow: '#7d521b',
            topDark: '#0e2466',
            top: '#1743a8',
            mid: '#2072db',
            bot: '#42b8ff',
            glow: '#a8f0ff',
        },
        mouth: 'fang',
    });

    // 4. Voluminous honey-blonde crown, protruding bangs, cheek locks & layered wavy back hair
    sculptDetailedHairFrontAndCrown(g, HAIR, {
        partOffsetX: 1,
        bangCenterDipY: 36,
        cheekLockTipY: 22,
    });
    sculptLayeredWavyBackHair(g, HAIR, { bottomY: 11, sideFlare: 4.5, waveAmp: 1.8, skipOuterSideLocks: true });

    // 5. Pointed elf ears peeking cleanly at temples
    for (const side of [-1, 1]) {
        for (let dx = 14; dx <= 18; dx++) {
            const x = side * dx;
            const topY = dx <= 16 ? 37 : 36;
            const botY = dx <= 15 ? 35 : 36;
            for (let y = botY; y <= topY; y++) {
                g.set(x, y, -3, y === botY && dx <= 15 ? BLUSH_MID : dx === 18 ? SKIN_SHADE : SKIN);
            }
        }
    }

    // 6. Billowing sculpted golden wavy twintails + gothic black bows + cute bat wing (+X)!
    for (const side of [-1, 1]) {
        // Multi-curve cascading wavy golden twintails (y = 11..48)
        paintHairRibbon(
            g,
            [
                [side * 14.5, 46, 0.5, 3.2, 3.6, 3.2],
                [side * 17.5, 38, 1.0, 3.8, 4.0, 3.6],
                [side * 16.0, 29, 1.5, 3.8, 3.8, 3.4],
                [side * 19.2, 20, 1.0, 3.4, 3.4, 3.0],
                [side * 17.2, 13, 0.5, 2.5, 2.4, 2.2],
                [side * 20.5, 11.5, 0.0, 1.4, 1.4, 1.4],
            ],
            (t, _x, y, z) => {
                const isBandHi = (Math.abs(y - 40) <= 1.2 || Math.abs(y - 22) <= 1.2) && z < 1;
                if (isBandHi) return HAIR.highlight;
                if (z > 2.2) return HAIR.shadow;
                return t > 0.78 ? HAIR.tipGlow : t > 0.45 ? HAIR.base : HAIR.light;
            },
        );
        // Secondary inner spiral curl for rich twintail volume
        paintHairRibbon(
            g,
            [
                [side * 15.0, 34, -2.5, 2.4, 2.4, 2.2],
                [side * 13.8, 25, -2.5, 2.2, 2.2, 2.0],
                [side * 15.8, 17, -2.0, 1.8, 1.8, 1.6],
                [side * 13.8, 12, -2.0, 1.2, 1.2, 1.2],
            ],
            (t) => (t < 0.4 ? HAIR.base : t < 0.75 ? HAIR.mid : HAIR.tipGlow),
        );

        // Large gothic black ribbon bow tied at top of each twintail
        const bx = side * 13.5;
        const by = 48.5;
        for (let dx = -4; dx <= 4; dx++) {
            for (let dy = -3; dy <= 3; dy++) {
                if (Math.abs(dx) <= 1 && Math.abs(dy) >= 2) continue;
                if (Math.abs(dx) === 4 && Math.abs(dy) === 3) continue;
                for (let dz = -2; dz <= 1; dz++) {
                    const col = Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? OBSIDIAN_DARK : dy >= 1 ? OBSIDIAN_HI : OBSIDIAN;
                    g.set(Math.round(bx + dx), Math.round(by + dy), Math.round(-3 + dz), col);
                }
            }
        }
    }
    // Signature cute gothic black bat wing peeking from screen-left (+X) twintail bow!
    for (let dx = 16; dx <= 22; dx++) {
        const t = (dx - 16) / 6;
        const topY = Math.round(45 - t * 2);
        const botY = Math.round(41 - t * 1.5);
        for (let y = botY; y <= topY; y++) {
            if (dx === 19 && y === botY) continue;
            g.set(dx, y, -2, y === topY ? OBSIDIAN_HI : OBSIDIAN_DARK);
            g.set(dx, y, -1, OBSIDIAN);
        }
    }

    // 7. Tilted black-and-gold gothic crown with Ø emblem sitting proudly on top-right (-X, y = 52..62)
    const cx = -7.0;
    const cy = 52.8;
    const cz = -3.8;
    const ctilt = 0.28;
    const cc = Math.cos(ctilt);
    const cs = Math.sin(ctilt);
    for (let dx = -5; dx <= 5; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
            if (Math.abs(dx) === 5 && Math.abs(dz) === 3) continue;
            for (let dy = 0; dy <= 3; dy++) {
                const wx = Math.round(cx + dx * cc - dy * cs);
                const wy = Math.round(cy + dx * cs + dy * cc);
                const wz = Math.round(cz + dz);
                if (wy > 64) continue;
                g.set(wx, wy, wz, dy === 0 || dy === 3 ? GOLD : OBSIDIAN);
            }
        }
    }
    // 3 gothic crown prongs with golden diamond tips
    for (const [pdx, h] of [[-4, 6], [0, 8], [4, 6]] as const) {
        for (let dy = 3; dy <= h; dy++) {
            const span = dy <= 4 ? 1 : 0;
            for (let ox = -span; ox <= span; ox++) {
                const wx = Math.round(cx + (pdx + ox) * cc - dy * cs);
                const wy = Math.round(cy + (pdx + ox) * cs + dy * cc);
                if (wy > 64) continue;
                const isTip = dy >= h - 1 && ox === 0;
                g.set(wx, wy, Math.round(cz - 1), isTip ? GOLD_HI : OBSIDIAN, isTip);
                g.set(wx, wy, Math.round(cz), isTip ? GOLD : OBSIDIAN_DARK);
            }
        }
    }
    // Mini gold Ø emblem on front of crown
    for (const [odx, ody] of [[-1, 1], [-1, 2], [1, 1], [1, 2], [0, 1], [0, 2]] as const) {
        const wx = Math.round(cx + odx * cc - ody * cs);
        const wy = Math.round(cy + odx * cs + ody * cc);
        g.set(wx, wy, Math.round(cz - 3.4), GOLD_HI, true);
    }

    // 8. Large sweeping curved golden ahoge (+X, y = 51..64)
    paintTube(
        g,
        [
            [0.5, 51, 0, 1.3],
            [1.0, 55, 0, 1.5],
            [3.2, 59.5, 0, 1.8],
            [6.8, 62.8, 0, 1.9],
            [10.8, 62.5, 0, 1.8],
            [13.5, 59.5, 0, 1.5],
            [13.5, 56.2, 0, 1.1],
            [11.5, 55.0, 0, 0.9],
        ],
        (t, _x, y, z) => (
            z > 0.6 ? HAIR.shadow :
            t > 0.28 && t < 0.72 && y > 60 ? HAIR.highlight :
            t > 0.2 && t < 0.78 ? HAIR.light : HAIR.base
        ),
    );

    // 9. Giant black-and-gold X-cross double battleaxe held cleanly outside twintail on screen-right (-X, y = 3..48)
    paintTube(
        g,
        [
            [-10.5, 3.0, -4.0, 1.0],
            [-13.2, 16.5, -4.2, 1.0],
            [-18.8, 34.0, -5.0, 1.0],
            [-21.8, 47.0, -5.5, 0.9],
        ],
        (t) => (
            t < 0.08 || Math.abs(t - 0.34) < 0.04 || Math.abs(t - 0.68) < 0.04 || t > 0.92
                ? GOLD
                : OBSIDIAN
        ),
    );
    // Broad sculpted double-headed axe blades centered at (-20.5, 38, -5.5) with glowing gold edges & X centerpiece
    const ax = -20.5;
    const ay = 38;
    const az = -6;
    for (let dx = -7; dx <= 7; dx++) {
        for (let dy = -8; dy <= 8; dy++) {
            const adx = Math.abs(dx);
            const ady = Math.abs(dy);
            if (adx <= 2 && ady >= 6) continue;
            if (adx === 7 && ady <= 2) continue;
            if (adx === 6 && ady >= 8) continue;
            if (adx <= 1 && ady >= 5) continue;
            const isOuterCurve = adx === 7 || (adx === 6 && ady >= 6) || (ady === 8 && adx >= 3) || (ady === 7 && adx === 3);
            const isXCross = Math.abs(adx - ady) <= 1 && adx <= 4 && ady <= 4;
            const isCutout = adx === 4 && ady <= 1;
            if (isCutout) continue;
            const col = isXCross ? GOLD_HI : isOuterCurve ? GOLD : OBSIDIAN;
            const glow = isXCross || (isOuterCurve && adx === 7);
            g.set(Math.round(ax + dx), ay + dy, az, col, glow);
            g.set(Math.round(ax + dx), ay + dy, az + 1, isOuterCurve ? '#c49028' : OBSIDIAN_DARK);
        }
    }

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/** Build the high-detail legacy-style test 3D voxel model for any mascot hero id ('fish' | 'dragon' | 'book' | 'cat' | 'axe'). */
export function buildTestHeroVoxelGeometry(heroId: string, resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    switch (heroId) {
        case 'dragon':
        case 'chatgpt-dragon':
            return buildTestDragonGeometry(resolutionScale);
        case 'book':
        case 'claude-book':
            return buildTestBookGeometry(resolutionScale);
        case 'cat':
        case 'gemini-cat':
            return buildTestCatGeometry(resolutionScale);
        case 'axe':
        case 'grok-axe':
            return buildTestAxeGeometry(resolutionScale);
        case 'fish':
        default:
            return buildTestFishGeometry(resolutionScale);
    }
}

/** Lightweight half-resolution LOD wrapper for test hero models. */
export function buildTestHeroLodGeometry(heroId: string): VoxelGeometryData {
    return buildTestHeroVoxelGeometry(heroId, 2);
}
